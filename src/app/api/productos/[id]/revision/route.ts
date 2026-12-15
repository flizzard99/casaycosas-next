import { verificarSesionAdmin } from '@/lib/adminSession';
import { NextRequest, NextResponse } from 'next/server';
import { SESSION_COOKIE_NAME } from '@/lib/auth';
import { checkAdminRateLimit } from '@/lib/adminRateLimit';
import { verifyCsrf } from '@/lib/csrf';
import { revisarFichaCatalogo } from '@/lib/db';

export const runtime = 'nodejs';

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!checkAdminRateLimit(req)) return NextResponse.json({ error: 'Demasiadas solicitudes.' }, { status: 429 });
  if (!await verificarSesionAdmin(req.cookies.get(SESSION_COOKIE_NAME)?.value) || !verifyCsrf(req)) {
    return NextResponse.json({ error: 'No autorizado.' }, { status: 401 });
  }
  const { id } = await params;
  const { version } = await req.json().catch(() => ({})) ?? {};
  if (!/^[1-9]\d{0,9}$/.test(id) || Number(id) > 2147483647 || typeof version !== 'string' ||
    !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(version) || !Number.isFinite(Date.parse(version))) {
    return NextResponse.json({ error: 'Producto o versión inválida.' }, { status: 400 });
  }
  try {
    const producto = await revisarFichaCatalogo(Number(id), version);
    if (producto) return NextResponse.json(producto);
    return NextResponse.json({ error: 'Actualiza el producto y comprueba que tenga foto si está disponible para la venta.' }, { status: 409 });
  } catch {
    return NextResponse.json({ error: 'No se pudo registrar la revisión.' }, { status: 500 });
  }
}
