import 'server-only';
import { createHash, createHmac, randomBytes, randomInt, scrypt, timingSafeEqual } from 'node:crypto';
import { getPool } from './db';
import type { FinalidadCodigoAdmin } from './adminPassword';

export type CuentaAdmin = { email: string; verificada: boolean; tienePassword: boolean };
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
      ALTER TABLE admin_access.accounts
        ADD COLUMN IF NOT EXISTS password_hash text,
        ADD COLUMN IF NOT EXISTS password_attempts integer NOT NULL DEFAULT 0,
        ADD COLUMN IF NOT EXISTS password_window_at timestamptz;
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

function hashCodigo(email: string, codigo: string, finalidad: FinalidadCodigoAdmin) {
  const secreto = process.env.SESSION_SECRET;
  if (!secreto) throw new Error('SESSION_SECRET no está configurada.');
  return createHmac('sha256', secreto).update(`admin-code:${finalidad}:${email}:${codigo}`).digest('hex');
}

function hashSesion(token: string) {
  return createHash('sha256').update(token).digest('hex');
}

export async function solicitarCodigoAdmin(email: string, propietario: string, finalidad: FinalidadCodigoAdmin) {
  await prepararCuentas();
  const pool = getPool();
  if (email === propietario && finalidad === 'creacion') {
    await pool.query('INSERT INTO admin_access.accounts (email) VALUES ($1) ON CONFLICT DO NOTHING', [email]);
  }
  const codigo = String(randomInt(100_000_000)).padStart(8, '0');
  const { rowCount } = await pool.query(`
    UPDATE admin_access.accounts
    SET code_hash = $3, code_expires_at = now() + interval '10 minutes', code_requested_at = now(), code_attempts = 0
    WHERE email = $1 AND (invited OR email = $2)
      AND (password_hash IS NULL) = $4
      AND (code_requested_at IS NULL OR code_requested_at <= now() - interval '90 seconds')
  `, [email, propietario, hashCodigo(email, codigo, finalidad), finalidad === 'creacion']);
  return rowCount ? codigo : null;
}

const OPCIONES_SCRYPT = { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 };
const HASH_SIMULADO = `scrypt-v1:${'0'.repeat(32)}:${'0'.repeat(64)}`;

function derivarPassword(password: string, sal: string): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(password, Buffer.from(sal, 'hex'), 32, OPCIONES_SCRYPT, (error, resultado) => {
      if (error) reject(error);
      else resolve(resultado);
    });
  });
}

export async function iniciarSesionConPassword(email: string, password: string, propietario: string) {
  await prepararCuentas();
  const pool = getPool();
  const { rows } = await pool.query<{ password_hash: string }>(`
    UPDATE admin_access.accounts
    SET password_attempts = CASE WHEN password_window_at > now() - interval '15 minutes'
        THEN password_attempts + 1 ELSE 1 END,
      password_window_at = CASE WHEN password_window_at > now() - interval '15 minutes'
        THEN password_window_at ELSE now() END
    WHERE email = $1 AND (invited OR email = $2) AND password_hash IS NOT NULL
      AND (password_window_at IS NULL OR password_window_at <= now() - interval '15 minutes' OR password_attempts < 8)
    RETURNING password_hash
  `, [email, propietario]);
  const hash = rows[0]?.password_hash;
  const [, sal, esperado] = (hash ?? HASH_SIMULADO).split(':');
  const actual = await derivarPassword(password, sal);
  if (!timingSafeEqual(actual, Buffer.from(esperado, 'hex')) || !hash) return null;

  const token = randomBytes(32).toString('base64url');
  const { rowCount } = await pool.query(`
    WITH cuenta AS (
      UPDATE admin_access.accounts SET password_attempts = 0, password_window_at = NULL
      WHERE email = $1 AND (invited OR email = $2) AND password_hash = $3
      RETURNING email
    )
    INSERT INTO admin_access.sessions (token_hash, email, expires_at)
    SELECT $4, email, now() + interval '12 hours' FROM cuenta
  `, [email, propietario, hash, hashSesion(token)]);
  return rowCount ? token : null;
}

export async function guardarPasswordAdmin(email: string, codigo: string, password: string, propietario: string, finalidad: FinalidadCodigoAdmin) {
  await prepararCuentas();
  const client = await getPool().connect();
  try {
    await client.query('BEGIN');
    const { rows } = await client.query<{ code_hash: string }>(`
      SELECT code_hash FROM admin_access.accounts
      WHERE email = $1 AND (invited OR email = $2) AND (password_hash IS NULL) = $3
        AND code_attempts < 5 AND code_hash IS NOT NULL AND code_expires_at > now()
      FOR UPDATE
    `, [email, propietario, finalidad === 'creacion']);
    const hash = rows[0]?.code_hash;
    const valido = hash && timingSafeEqual(Buffer.from(hash, 'hex'), Buffer.from(hashCodigo(email, codigo, finalidad), 'hex'));
    if (!valido) {
      if (hash) await client.query('UPDATE admin_access.accounts SET code_attempts = code_attempts + 1 WHERE email = $1', [email]);
      await client.query('COMMIT');
      return null;
    }

    const sal = randomBytes(16).toString('hex');
    const passwordHash = `scrypt-v1:${sal}:${(await derivarPassword(password, sal)).toString('hex')}`;
    await client.query(`
      UPDATE admin_access.accounts SET password_hash = $2, verified_at = COALESCE(verified_at, now()),
        code_hash = NULL, code_expires_at = NULL, code_attempts = 0, code_requested_at = NULL,
        password_attempts = 0, password_window_at = NULL
      WHERE email = $1
    `, [email, passwordHash]);
    await client.query('DELETE FROM admin_access.sessions WHERE email = $1', [email]);
    const token = randomBytes(32).toString('base64url');
    await client.query(`
      INSERT INTO admin_access.sessions (token_hash, email, expires_at)
      VALUES ($1, $2, now() + interval '12 hours')
    `, [hashSesion(token), email]);
    await client.query('COMMIT');
    return token;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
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
    SELECT email, verified_at IS NOT NULL AS verificada, password_hash IS NOT NULL AS "tienePassword"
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
