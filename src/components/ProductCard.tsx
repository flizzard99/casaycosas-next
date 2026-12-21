'use client';

import { grupoProducto, lineaProducto, requiereNombrePersonalizado, subcategoriaProducto, type Linea } from '@/lib/lineas';
import { tipoVariantes } from '@/lib/variantes';
import Image from 'next/image';
import { esImagenPortadaBiblia } from '@/lib/serviciosBiblia';
import Link from 'next/link';
import { useState } from 'react';
import { useCart } from '@/context/CartContext';
import type { Producto } from '@/lib/types';
import { parsearEncuadre, estilosEncuadre } from '@/lib/encuadre';

import { precioActual, precioComprable } from '@/lib/precios';
import { esStockBajo } from '@/lib/stock';
import PrecioProducto from './PrecioProducto';
import ProductImagePlaceholder from './ProductImagePlaceholder';

export default function ProductCard({ producto, linea = lineaProducto(producto) }: { producto: Producto; linea?: Linea }) {
  const { addItem } = useCart();
  const imagen = producto.images?.[0] || producto.image_url;
  const { url: imagenLimpia, encuadre } = parsearEncuadre(imagen);
  const subcategoria = subcategoriaProducto(producto, linea);
  const personalizable = requiereNombrePersonalizado(producto);
  const sinStock = producto.stock <= 0;
  const tieneVarias = (producto.images?.length || 0) > 1;
  const precio = precioActual(producto);
  const comprable = precioComprable(precio);
  const enOferta = precio < producto.price;

  const [qty, setQty] = useState(1);
  const [agregado, setAgregado] = useState(false);

  const maxQty = producto.stock || 1;

  return (
    <article className="shop-panel flex flex-col overflow-hidden rounded-xl border">
      <Link href={`/producto/${producto.id}`} prefetch={false} className="group block" tabIndex={-1} aria-hidden="true">
        <div className={`product-photo-square shop-image-surface ${imagen ? 'product-watermark product-watermark--card' : ''}`}>
          {imagen ? (
            <Image
              src={imagenLimpia}
              alt=""
              fill
              className="group-hover:opacity-90"
              style={!encuadre && esImagenPortadaBiblia(imagenLimpia) ? { objectFit: 'contain' } : estilosEncuadre(encuadre)}
              sizes="(min-width: 1280px) 288px, (min-width: 1024px) 25vw, (min-width: 640px) 33vw, 50vw"
            />
          ) : (
            <ProductImagePlaceholder />
          )}
          {sinStock && !producto.servicioBiblia && (
            <div className="absolute left-2 top-2 rounded-md shop-stock-badge px-2 py-1">
              <span className="text-xs font-semibold uppercase tracking-wide">{personalizable ? 'Sin cupos' : 'Agotado'}</span>
            </div>
          )}
          {tieneVarias && !sinStock && (
            <span className="absolute top-2 right-2 shop-panel text-[10px] font-semibold px-1.5 py-0.5 rounded">
              {producto.images.length} fotos
            </span>
          )}
        </div>
      </Link>
      <div className="p-4 flex flex-col flex-1">
        <Link href={`/producto/${producto.id}`} prefetch={false}>
          <div className="shop-muted text-xs font-medium">{grupoProducto(producto, linea)}{subcategoria ? ` · ${subcategoria}` : ''}</div>
          <h3 className="mt-1 text-sm font-semibold leading-snug hover:underline sm:text-base">{producto.name}</h3>
        </Link>
        {producto.servicioBiblia ? (
          <>
            <p className="shop-muted mt-2 flex-1 text-sm leading-relaxed">{producto.description}</p>
            <Link href={`/producto/${producto.id}`} prefetch={false} className="shop-button mt-4 px-2 py-2 text-xs">Ver opciones</Link>
          </>
        ) : <>
          <div className="mt-2 flex flex-1 flex-wrap content-start items-baseline gap-x-2 gap-y-1">
            <PrecioProducto producto={producto} className="text-base font-semibold shop-accent" />
            {enOferta && <span className="shop-offer-badge rounded px-1.5 text-xs font-semibold" aria-hidden="true">Oferta</span>}
          </div>
          {comprable && esStockBajo(producto.stock) && <p className="mt-2 text-xs font-semibold shop-danger">{personalizable ? 'Últimos cupos' : 'Últimas Unidades'}</p>}
          {comprable && !sinStock && !producto.variantes.length && !personalizable && (
            <div className="flex items-center justify-center gap-2 mt-3">
                <button
                  onClick={() => setQty((q) => Math.max(1, q - 1))}
                  disabled={qty === 1}
                  aria-label="Reducir cantidad"
                  className="w-9 h-9 shop-control rounded border text-sm font-medium transition-colors"
                >
                  −
                </button>
                <span className="text-sm w-5 text-center font-medium" aria-live="polite">{qty}</span>
                <button
                  onClick={() => setQty((q) => Math.min(maxQty, q + 1))}
                  disabled={qty >= maxQty}
                  aria-label="Aumentar cantidad"
                  className="w-9 h-9 shop-control rounded border text-sm font-medium transition-colors disabled:opacity-30"
                >
                  +
                </button>
              </div>
            )}
            {(personalizable || producto.variantes.length > 0) && comprable && !sinStock ? (
              <Link href={`/producto/${producto.id}`} prefetch={false} className="shop-button mt-3 px-2 py-2 text-xs">
                {personalizable ? 'Ver restauración' : `Elegir ${tipoVariantes(producto.variantes).toLowerCase()}`}
              </Link>
            ) : (
            <button
              disabled={!comprable || sinStock}
              onClick={() => {
                addItem({ id: producto.id, name: producto.name, price: precio, image_url: imagenLimpia, stock: producto.stock }, qty);
                setQty(1);
                setAgregado(true);
                setTimeout(() => setAgregado(false), 1500);
              }}
              className="shop-button mt-3 px-2 py-2 text-xs"
            >
              {!comprable ? 'No disponible para compra' : sinStock ? 'Sin stock' : agregado ? '✓ Agregado' : 'Agregar al carrito'}
            </button>
            )}
        </>}
      </div>
    </article>
  );
}
