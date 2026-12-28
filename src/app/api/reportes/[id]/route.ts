import { NextRequest, NextResponse } from 'next/server';
import { actualizarEstadoReporte } from '@/lib/db';
import { obtenerSesionAdmin } from '@/lib/adminSession';
import { SESSION_COOKIE_NAME } from '@/lib/auth';
import { verifyCsrf } from '@/lib/csrf';
import type { EstadoReporte } from '@/lib/esquemaOperacion';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const headers = { 'Cache-Control': 'private, no-store' };
const ESTADOS: EstadoReporte[] = ['abierto', 'en_proceso', 'resuelto', 'descartado'];

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!verifyCsrf(req)) return NextResponse.json({ error: 'No autorizado.' }, { status: 403, headers });
  const sesion = await obtenerSesionAdmin(req.cookies.get(SESSION_COOKIE_NAME)?.value);
  if (!sesion) return NextResponse.json({ error: 'No autorizado.' }, { status: 403, headers });

  const id = Number((await params).id);
  const datos = await req.json().catch(() => null);
  const estado = datos?.estado as EstadoReporte;
  if (!Number.isInteger(id) || id < 1 || !ESTADOS.includes(estado)) {
    return NextResponse.json({ error: 'Datos inválidos.' }, { status: 400, headers });
  }
  try {
    const actualizado = await actualizarEstadoReporte(id, estado);
    if (!actualizado) return NextResponse.json({ error: 'Reporte no encontrado.' }, { status: 404, headers });
    return NextResponse.json({ ok: true }, { headers });
  } catch {
    return NextResponse.json({ error: 'No se pudo actualizar el reporte.' }, { status: 500, headers });
  }
}
