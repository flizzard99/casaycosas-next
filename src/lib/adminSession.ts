import 'server-only';
import { NextResponse } from 'next/server';
import { createCsrfToken, CSRF_COOKIE_NAME, SESSION_COOKIE_NAME, verifySessionToken } from './auth';
import { consultarSesionAdmin, correoPropietario, modoAdmin } from './adminAccounts';

export function esTokenCuenta(token: string | undefined | null): token is string {
  return typeof token === 'string' && /^[a-zA-Z0-9_-]{43}$/.test(token);
}

export async function obtenerSesionAdmin(token: string | undefined | null) {
  if (modoAdmin() === 'clave') {
    return verifySessionToken(token) ? { email: null, propietario: false } : null;
  }
  const propietario = correoPropietario();
  if (!propietario || !esTokenCuenta(token)) return null;
  try {
    return await consultarSesionAdmin(token, propietario);
  } catch {
    console.error('[admin] No se pudo verificar la sesión.');
    return null;
  }
}

export async function verificarSesionAdmin(token: string | undefined | null) {
  return Boolean(await obtenerSesionAdmin(token));
}

export function responderInicioSesion(token: string) {
  const response = NextResponse.json({ ok: true }, { headers: { 'Cache-Control': 'no-store' } });
  const options = {
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict' as const,
    path: '/',
    maxAge: 60 * 60 * 12
  };
  response.cookies.set(SESSION_COOKIE_NAME, token, { ...options, httpOnly: true });
  response.cookies.set(CSRF_COOKIE_NAME, createCsrfToken(), { ...options, httpOnly: false });
  return response;
}
