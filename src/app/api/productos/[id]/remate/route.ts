import { verificarSesionAdmin } from '@/lib/adminSession';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

import { NextRequest, NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import { setRemate, parseIdOrBadRequest } from '@/lib/db';
import { SESSION_COOKIE_NAME } from '@/lib/auth';
import { verifyCsrf } from '@/lib/csrf';
import { checkAdminRateLimit } from '@/lib/adminRateLimit';
import { revalidarCatalogo } from '@/lib/revalidarCatalogo';

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!checkAdminRateLimit(req)) return NextResponse.json({ error: 'Demasiadas solicitudes' }, { status: 429 });
  const token = req.cookies.get(SESSION_COOKIE_NAME)?.value;
  if (!await verificarSesionAdmin(token) || !verifyCsrf(req)) {
    return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
  }
  try {
    const body = await req.json().catch(() => null);
    const remate = body?.remate;
    if (typeof remate !== 'boolean') {
      return NextResponse.json({ error: 'remate debe ser boolean' }, { status: 400 });
    }
    const id = parseIdOrBadRequest((await params).id);
    if (id === null) return NextResponse.json({ error: 'ID inválido' }, { status: 400 });
    const producto = await setRemate(id, remate);
    if (!producto) return NextResponse.json({ error: 'Producto no encontrado' }, { status: 404 });
    revalidarCatalogo();
    revalidatePath('/sitemap.xml');
    revalidatePath(`/producto/${id}`);
    return NextResponse.json(producto);
  } catch (e: unknown) {
    console.error('[API Error] remate:', e);
    return NextResponse.json({ error: 'Error interno del servidor' }, { status: 500 });
  }
}
