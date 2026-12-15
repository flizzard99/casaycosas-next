import { verificarSesionAdmin } from '@/lib/adminSession';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

import { NextRequest, NextResponse } from 'next/server';
import { confirmarPedido, parseIdOrBadRequest } from '@/lib/db';
import { SESSION_COOKIE_NAME } from '@/lib/auth';
import { verifyCsrf } from '@/lib/csrf';
import { checkAdminRateLimit } from '@/lib/adminRateLimit';
import { programarCorreos } from '@/lib/procesarCorreos';
import { leerBoletaPdf } from '@/lib/boletaPdf';

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!checkAdminRateLimit(req)) return NextResponse.json({ error: 'Demasiadas solicitudes' }, { status: 429 });
  const token = req.cookies.get(SESSION_COOKIE_NAME)?.value;
  if (!await verificarSesionAdmin(token) || !verifyCsrf(req)) {
    return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
  }
  try {
    const id = parseIdOrBadRequest((await params).id);
    if (id === null) return NextResponse.json({ error: 'ID inválido' }, { status: 400 });
    const adjuntaBoleta = req.headers.get('content-type')?.split(';')[0] === 'application/pdf';
    const boleta = adjuntaBoleta ? await leerBoletaPdf(req) : undefined;
    if (boleta?.error) return NextResponse.json({ error: boleta.error }, { status: boleta.status });
    const pedido = await confirmarPedido(id, boleta?.archivo);
    if (!pedido) return NextResponse.json({ error: 'Pedido no encontrado o ya procesado' }, { status: 404 });
    programarCorreos(pedido.id);
    return NextResponse.json(pedido);
  } catch (e: unknown) {
    console.error('[API Error] confirmar:', e);
    return NextResponse.json({ error: 'Error interno del servidor' }, { status: 500 });
  }
}
