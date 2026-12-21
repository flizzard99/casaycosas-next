'use client';

import { useState } from 'react';
import { ofrecePortadasPredeterminadas, type PortadaBiblia, type ServicioBiblia } from '@/lib/serviciosBiblia';
import type { Producto } from '@/lib/types';
import CotizarBiblia from './CotizarBiblia';
import ProductCarousel from './ProductCarousel';

export default function DetalleServicioBiblia({ producto, servicio }: { producto: Producto; servicio: ServicioBiblia }) {
  const [portada, setPortada] = useState<PortadaBiblia | null>(null);
  const muestra = portada ? {
    src: portada.imagen,
    titulo: portada.nombre,
    ampliada: `/api/productos/${producto.id}/foto-sellada/portada-${portada.id}`
  } : undefined;

  return (
    <div className="grid items-start gap-8 md:grid-cols-2">
      <div id="foto-portada" className="min-w-0 scroll-mt-28">
        <ProductCarousel productoId={producto.id} images={producto.images} alt={producto.name} muestra={muestra} />
        {ofrecePortadasPredeterminadas(servicio) && (
          <p aria-live="polite" className={portada ? "shop-muted mt-2 text-sm" : "sr-only"}>{portada?.nombre}</p>
        )}
      </div>
      <div className="min-w-0">
        <p className="shop-accent text-sm font-semibold">{producto.category}</p>
        <h1 className="shop-display my-3 text-3xl sm:text-4xl">{producto.name}</h1>
        <p className="shop-muted leading-relaxed">{producto.description}</p>
        <CotizarBiblia codigo={servicio} nombre={producto.name} portada={portada} onPortada={setPortada} />
      </div>
    </div>
  );
}
