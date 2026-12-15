import { NextRequest, NextResponse } from 'next/server';
import { listarCuentasAdmin, normalizarCorreoAdmin, permitirCuentaAdmin, quitarCuentaAdmin } from '@/lib/adminAccounts';
import { obtenerSesionAdmin } from '@/lib/adminSession';
import { SESSION_COOKIE_NAME } from '@/lib/auth';
import { verifyCsrf } from '@/lib/csrf';
import { checkAdminRateLimit } from '@/lib/adminRateLimit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const headers = { 'Cache-Control': 'private, no-store' };

export async function GET(req: NextRequest) {
  const sesion = await obtenerSesionAdmin(req.cookies.get(SESSION_COOKIE_NAME)?.value);
  if (!sesion?.propietario || !sesion.email) return NextResponse.json({ error: 'No autorizado.' }, { status: 403, headers });
  try {
    return NextResponse.json(await listarCuentasAdmin(sesion.email), { headers });
  } catch {
    return NextResponse.json({ error: 'No se pudieron cargar las cuentas.' }, { status: 500, headers });
  }
}

async function cambiar(req: NextRequest, accion: (email: string) => Promise<void>) {
  if (!verifyCsrf(req)) return NextResponse.json({ error: 'No autorizado.' }, { status: 403, headers });
  const sesion = await obtenerSesionAdmin(req.cookies.get(SESSION_COOKIE_NAME)?.value);
  if (!sesion?.propietario || !sesion.email) return NextResponse.json({ error: 'No autorizado.' }, { status: 403, headers });
  if (!checkAdminRateLimit(req, 20, 60_000)) return NextResponse.json({ error: 'Espera un momento.' }, { status: 429, headers });
  const datos = await req.json().catch(() => null);
  const email = normalizarCorreoAdmin(datos?.email);
  if (!email || email === sesion.email) return NextResponse.json({ error: 'Ingresa el correo de otra persona.' }, { status: 400, headers });
  try {
    await accion(email);
    return NextResponse.json(await listarCuentasAdmin(sesion.email), { headers });
  } catch {
    return NextResponse.json({ error: 'No se pudo actualizar el acceso.' }, { status: 500, headers });
  }
}

export async function POST(req: NextRequest) {
  return cambiar(req, permitirCuentaAdmin);
}

export async function DELETE(req: NextRequest) {
  return cambiar(req, quitarCuentaAdmin);
}
