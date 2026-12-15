import { verificarSesionAdmin } from '@/lib/adminSession';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

import { NextRequest, NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import { agregarImagenes, LimiteFotosProducto, parseIdOrBadRequest } from '@/lib/db';
import { MAX_PRODUCT_IMAGES } from '@/lib/uploadLimits';
import { SESSION_COOKIE_NAME } from '@/lib/auth';
import { verifyCsrf } from '@/lib/csrf';
import { checkAdminRateLimit } from '@/lib/adminRateLimit';

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!checkAdminRateLimit(req)) return NextResponse.json({ error: 'Demasiadas solicitudes' }, { status: 429 });
  const token = req.cookies.get(SESSION_COOKIE_NAME)?.value;
  if (!await verificarSesionAdmin(token) || !verifyCsrf(req)) {
    return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
  }
  try {
    const { images } = await req.json();
    if (!Array.isArray(images) || !images.length) {
      return NextResponse.json({ error: 'images debe ser un array no vacío' }, { status: 400 });
    }
    if (images.length > MAX_PRODUCT_IMAGES) throw new LimiteFotosProducto();
    const id = parseIdOrBadRequest((await params).id);
    if (id === null) return NextResponse.json({ error: 'ID inválido' }, { status: 400 });
    const producto = await agregarImagenes(id, images);
    if (!producto) return NextResponse.json({ error: 'Producto no encontrado' }, { status: 404 });
    revalidatePath(`/producto/${id}`, 'page');
    return NextResponse.json(producto);
  } catch (e: unknown) {
    if (e instanceof LimiteFotosProducto) return NextResponse.json({ error: e.message }, { status: 400 });
    console.error('[API Error] images:', e);
    return NextResponse.json({ error: 'Error interno del servidor' }, { status: 500 });
  }
}
