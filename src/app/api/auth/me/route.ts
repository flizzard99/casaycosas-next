import { NextRequest, NextResponse } from 'next/server';
import { SESSION_COOKIE_NAME } from '@/lib/auth';
import { modoAdmin } from '@/lib/adminAccounts';
import { obtenerSesionAdmin } from '@/lib/adminSession';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const sesion = await obtenerSesionAdmin(req.cookies.get(SESSION_COOKIE_NAME)?.value);
  return NextResponse.json({ authenticated: Boolean(sesion), modo: modoAdmin(), sesion }, {
    headers: { 'Cache-Control': 'private, no-store' }
  });
}
