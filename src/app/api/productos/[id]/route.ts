import { verificarSesionAdmin } from '@/lib/adminSession';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

import { validarInventario } from '@/lib/validarInventario';
import { NextRequest, NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import { ConflictoInventario, LimiteFotosProducto, getProductoById, updateProducto, deleteProducto, parseIdOrBadRequest } from '@/lib/db';
import { SESSION_COOKIE_NAME } from '@/lib/auth';
import { verifyCsrf } from '@/lib/csrf';
import { checkAdminRateLimit } from '@/lib/adminRateLimit';
import { revalidarCatalogo } from '@/lib/revalidarCatalogo';

function isAdminRequest(req: NextRequest) {
  const token = req.cookies.get(SESSION_COOKIE_NAME)?.value;
  return verificarSesionAdmin(token);
}

function validarProducto(body: Record<string, unknown>): string[] {
  const errores: string[] = [];
  if (typeof body.name !== 'string' || !body.name.trim()) errores.push('El nombre es obligatorio');
  if (typeof body.category !== 'string' || !body.category.trim()) errores.push('La categoría es obligatoria');
  return errores;
}

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const id = parseIdOrBadRequest((await params).id);
    if (id === null) return NextResponse.json({ error: 'ID inválido' }, { status: 400 });
    const producto = await getProductoById(id);
    if (!producto || (!producto.visible && !await isAdminRequest(req))) {
      return NextResponse.json({ error: 'Producto no encontrado' }, { status: 404 });
    }
    return NextResponse.json(producto, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (e: unknown) {
    console.error('[API Error] producto GET:', e);
    return NextResponse.json({ error: 'Error interno del servidor' }, { status: 500 });
  }
}

export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!checkAdminRateLimit(req)) return NextResponse.json({ error: 'Demasiadas solicitudes' }, { status: 429 });
  if (!await isAdminRequest(req) || !verifyCsrf(req)) return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
  try {
    const body = await req.json();
    if (!body || typeof body !== 'object' || Array.isArray(body)) return NextResponse.json({ error: 'Producto inválido' }, { status: 400 });
    const errores = validarProducto(body);
    const errorInventario = validarInventario(body);
    if (errorInventario) errores.push(errorInventario);
    if (errores.length) return NextResponse.json({ error: errores.join('. ') }, { status: 400 });

    const id = parseIdOrBadRequest((await params).id);
    if (id === null) return NextResponse.json({ error: 'ID inválido' }, { status: 400 });
    const producto = await updateProducto(id, body);
    if (!producto) return NextResponse.json({ error: 'Producto no encontrado' }, { status: 404 });
    revalidarCatalogo();
    revalidatePath(`/producto/${id}`);
    return NextResponse.json(producto);
  } catch (e: unknown) {
    if (e instanceof ConflictoInventario) return NextResponse.json({ error: e.message }, { status: 409 });
    if (e instanceof LimiteFotosProducto) return NextResponse.json({ error: e.message }, { status: 400 });
    console.error('[API Error] producto PUT:', e);
    return NextResponse.json({ error: 'Error interno del servidor' }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!checkAdminRateLimit(req)) return NextResponse.json({ error: 'Demasiadas solicitudes' }, { status: 429 });
  if (!await isAdminRequest(req) || !verifyCsrf(req)) return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
  try {
    const id = parseIdOrBadRequest((await params).id);
    if (id === null) return NextResponse.json({ error: 'ID inválido' }, { status: 400 });
    const ok = await deleteProducto(id);
    if (!ok) return NextResponse.json({ error: 'Producto no encontrado' }, { status: 404 });
    revalidarCatalogo();
    revalidatePath(`/producto/${id}`);
    revalidatePath('/sitemap.xml');
    return NextResponse.json({ ok: true });
  } catch (e: unknown) {
    console.error('[API Error] producto DELETE:', e);
    return NextResponse.json({ error: 'Error interno del servidor' }, { status: 500 });
  }
}
