import { NextResponse } from 'next/server';
import { getProductosPublicos } from '@/lib/db';
import { lineaProducto } from '@/lib/lineas';
import { precioActual } from '@/lib/precios';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const productos = await getProductosPublicos();
    return NextResponse.json(
      productos.map((p) => ({
        id: p.id,
        name: p.name,
        category: p.category,
        subcategoria: p.subcategoria || '',
        image_url: p.image_url || '',
        price: precioActual(p),
        linea: lineaProducto(p)
      }))
    );
  } catch {
    return NextResponse.json({ error: 'No se pudo cargar el buscador' }, { status: 500 });
  }
}
