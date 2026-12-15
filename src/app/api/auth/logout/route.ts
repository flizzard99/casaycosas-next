export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

import { NextRequest, NextResponse } from 'next/server';
import { cerrarSesionAdmin } from '@/lib/adminAccounts';
import { esTokenCuenta } from '@/lib/adminSession';
import { SESSION_COOKIE_NAME, CSRF_COOKIE_NAME, verifyCsrfToken } from '@/lib/auth';

function verifyCsrfFromRequest(req: NextRequest): boolean {
  const cookie = req.cookies.get(CSRF_COOKIE_NAME)?.value;
  const header = req.headers.get('x-csrf-token');
  if (!cookie || !header) return false;
  return verifyCsrfToken(header) && header === cookie;
}

export async function POST(req: NextRequest) {
  if (!verifyCsrfFromRequest(req)) {
    return NextResponse.json({ error: 'Token CSRF inválido' }, { status: 403 });
  }
  const token = req.cookies.get(SESSION_COOKIE_NAME)?.value;
  if (esTokenCuenta(token)) {
    try {
      await cerrarSesionAdmin(token);
    } catch {
      return NextResponse.json({ error: 'No se pudo cerrar la sesión. Vuelve a intentarlo.' }, { status: 503 });
    }
  }
  const response = NextResponse.json({ ok: true });
  response.cookies.delete(SESSION_COOKIE_NAME);
  response.cookies.delete(CSRF_COOKIE_NAME);
  return response;
}