import 'server-only';
import { createHash, createHmac, randomBytes, randomInt } from 'node:crypto';
import { getPool } from './db';

export type CuentaAdmin = { email: string; verificada: boolean };
const correoValido = /^[a-z0-9.!#$%&'*+\/=^_`{|}~-]+@[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/i;

export function normalizarCorreoAdmin(input: unknown) {
  const email = typeof input === 'string' ? input.trim().toLowerCase() : '';
  return email.length <= 254 && correoValido.test(email) ? email : '';
}

export function modoAdmin() {
  return process.env.ADMIN_OWNER_EMAIL?.trim() ? 'correo' : 'clave';
}

export function correoPropietario() {
  return normalizarCorreoAdmin(process.env.ADMIN_OWNER_EMAIL);
}

let esquema: Promise<void> | undefined;

function prepararCuentas() {
  esquema ??= inicializar().catch(error => {
    esquema = undefined;
    throw error;
  });
  return esquema;
}

async function inicializar() {
  const client = await getPool().connect();
  try {
    await client.query('BEGIN');
    await client.query('SELECT pg_advisory_xact_lock(440811, 3)');
    await client.query(`
      CREATE SCHEMA IF NOT EXISTS admin_access;
      REVOKE ALL ON SCHEMA admin_access FROM PUBLIC;
      CREATE TABLE IF NOT EXISTS admin_access.accounts (
        email text PRIMARY KEY,
        invited boolean NOT NULL DEFAULT false,
        verified_at timestamptz,
        code_hash text,
        code_expires_at timestamptz,
        code_requested_at timestamptz,
        code_attempts integer NOT NULL DEFAULT 0
      );
      CREATE TABLE IF NOT EXISTS admin_access.sessions (
        token_hash text PRIMARY KEY,
        email text NOT NULL REFERENCES admin_access.accounts(email) ON DELETE CASCADE,
        expires_at timestamptz NOT NULL
      );
      CREATE INDEX IF NOT EXISTS admin_sessions_email_idx ON admin_access.sessions(email);
      CREATE INDEX IF NOT EXISTS admin_sessions_expires_idx ON admin_access.sessions(expires_at)
    `);
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

function hashCodigo(email: string, codigo: string) {
  const secreto = process.env.SESSION_SECRET;
  if (!secreto) throw new Error('SESSION_SECRET no está configurada.');
  return createHmac('sha256', secreto).update(`admin-code:${email}:${codigo}`).digest('hex');
}

function hashSesion(token: string) {
  return createHash('sha256').update(token).digest('hex');
}

export async function solicitarCodigoAdmin(email: string, propietario: string) {
  await prepararCuentas();
  const pool = getPool();
  if (email === propietario) {
    await pool.query('INSERT INTO admin_access.accounts (email) VALUES ($1) ON CONFLICT DO NOTHING', [email]);
  }
  const codigo = String(randomInt(100_000_000)).padStart(8, '0');
  const { rowCount } = await pool.query(`
    UPDATE admin_access.accounts
    SET code_hash = $3, code_expires_at = now() + interval '10 minutes', code_requested_at = now(), code_attempts = 0
    WHERE email = $1 AND (invited OR email = $2)
      AND (code_requested_at IS NULL OR code_requested_at <= now() - interval '90 seconds')
  `, [email, propietario, hashCodigo(email, codigo)]);
  return rowCount ? codigo : null;
}

export async function canjearCodigoAdmin(email: string, codigo: string, propietario: string) {
  await prepararCuentas();
  const token = randomBytes(32).toString('base64url');
  const { rowCount } = await getPool().query(`
    WITH intento AS (
      SELECT email, code_hash = $3 AS valido FROM admin_access.accounts
      WHERE email = $1 AND (invited OR email = $2) AND code_attempts < 5
        AND code_hash IS NOT NULL AND code_expires_at > now()
      FOR UPDATE
    ), verificacion AS (
      UPDATE admin_access.accounts AS cuenta
      SET code_attempts = cuenta.code_attempts + 1,
        code_hash = CASE WHEN intento.valido THEN NULL ELSE cuenta.code_hash END,
        verified_at = CASE WHEN intento.valido THEN COALESCE(cuenta.verified_at, now()) ELSE cuenta.verified_at END
      FROM intento WHERE cuenta.email = intento.email
      RETURNING cuenta.email, intento.valido
    )
    INSERT INTO admin_access.sessions (token_hash, email, expires_at)
    SELECT $4, email, now() + interval '12 hours' FROM verificacion WHERE valido
  `, [email, propietario, hashCodigo(email, codigo), hashSesion(token)]);
  return rowCount ? token : null;
}

export async function consultarSesionAdmin(token: string, propietario: string) {
  await prepararCuentas();
  const { rows } = await getPool().query<{ email: string }>(`
    SELECT cuenta.email FROM admin_access.sessions AS sesion
    JOIN admin_access.accounts AS cuenta ON cuenta.email = sesion.email
    WHERE sesion.token_hash = $1 AND sesion.expires_at > now() AND (cuenta.invited OR cuenta.email = $2)
  `, [hashSesion(token), propietario]);
  const email = rows[0]?.email;
  return email ? { email, propietario: email === propietario } : null;
}

export async function cerrarSesionAdmin(token: string) {
  await prepararCuentas();
  await getPool().query('DELETE FROM admin_access.sessions WHERE token_hash = $1', [hashSesion(token)]);
}

export async function listarCuentasAdmin(propietario: string) {
  await prepararCuentas();
  const { rows } = await getPool().query<CuentaAdmin>(`
    SELECT email, verified_at IS NOT NULL AS verificada
    FROM admin_access.accounts WHERE invited AND email <> $1 ORDER BY email
  `, [propietario]);
  return rows;
}

export async function permitirCuentaAdmin(email: string) {
  await prepararCuentas();
  await getPool().query(`
    INSERT INTO admin_access.accounts (email, invited) VALUES ($1, true)
    ON CONFLICT (email) DO UPDATE SET invited = true
  `, [email]);
}

export async function quitarCuentaAdmin(email: string) {
  await prepararCuentas();
  await getPool().query('DELETE FROM admin_access.accounts WHERE email = $1 AND invited', [email]);
}

export async function limpiarSesionesAdmin() {
  await prepararCuentas();
  await getPool().query('DELETE FROM admin_access.sessions WHERE expires_at <= now()');
}
