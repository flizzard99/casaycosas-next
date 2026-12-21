import { getProductoById } from '@/lib/db';
import { parsearEncuadre } from '@/lib/encuadre';
import { generarFotoSellada } from '@/lib/fotoSellada';
import { ofrecePortadasPredeterminadas, PORTADAS_BIBLIA } from '@/lib/serviciosBiblia';
import { MAX_PRODUCT_IMAGES } from '@/lib/uploadLimits';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(_: Request, { params }: { params: Promise<{ id: string; index: string }> }) {
  const { id, index } = await params;
  const portada = PORTADAS_BIBLIA.find(opcion => index === `portada-${opcion.id}`);
  const indiceValido = /^(0|[1-9]\d*)$/.test(index) && Number(index) < MAX_PRODUCT_IMAGES;
  if (!/^[1-9]\d{0,9}$/.test(id) || Number(id) > 2147483647 || (!portada && !indiceValido)) {
    return new Response(null, { status: 404 });
  }

  try {
    const producto = await getProductoById(Number(id));
    if (!producto?.visible || producto.id !== Number(id)) return new Response(null, { status: 404 });

    const imagenes = producto.images?.length ? producto.images : [producto.image_url];
    if (portada && !ofrecePortadasPredeterminadas(producto.servicioBiblia)) return new Response(null, { status: 404 });
    const imagen = portada?.imagen ?? imagenes[Number(index)];
    if (!imagen) return new Response(null, { status: 404 });

    const archivo = await generarFotoSellada(parsearEncuadre(imagen).url);
    return new Response(new Uint8Array(archivo), {
      headers: {
        'Content-Type': 'image/webp',
        'Cache-Control': 'public, max-age=0, s-maxage=300',
      },
    });
  } catch {
    return new Response(null, { status: 502 });
  }
}
