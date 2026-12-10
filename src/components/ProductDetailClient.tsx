'use client';

import { BIBLIAS_PERSONALIZADAS, grupoProducto, LINEAS, requiereNombrePersonalizado, subcategoriaProducto, type Linea } from '@/lib/lineas';
import { useId, useState } from 'react';
import Link from 'next/link';
import { cantidadReservadaEnCarrito, useCart } from '@/context/CartContext';
import { MAX_NOMBRE_PERSONALIZADO, normalizarNombrePersonalizado } from '@/lib/checkout';
import ProductCarousel from './ProductCarousel';
import ProductCard from './ProductCard';
import type { Producto } from '@/lib/types';
import { tienda } from '@/lib/config';
import { etiquetaVariante, nombreConVariante, tipoVariantes } from '@/lib/variantes';

import { esOferta, precioActual, precioComprable } from '@/lib/precios';
import { esStockBajo } from '@/lib/stock';
import PrecioProducto from './PrecioProducto';

export default function ProductDetailClient({ linea, producto, relacionados = [] }: { linea: Linea; producto: Producto; relacionados?: Producto[] }) {
  const { addItem, items } = useCart();
  const precio = precioActual(producto);
  const comprable = precioComprable(precio);
  const sinStock = producto.stock <= 0;
  const imagenes = producto.images?.length ? producto.images : producto.image_url ? [producto.image_url] : [];

  const selectorId = useId();
  const nombreId = useId();
  const [nombre, setNombre] = useState('');
  const personalizable = requiereNombrePersonalizado(producto);
  const subcategoria = subcategoriaProducto(producto, linea);
  const coleccion = personalizable ? BIBLIAS_PERSONALIZADAS : LINEAS[linea];
  const nombrePersonalizado = personalizable ? normalizarNombrePersonalizado(nombre) : undefined;
  const nombreInvalido = Boolean(nombre && !nombrePersonalizado);
  const [varianteId, setVarianteId] = useState('');
  const variante = producto.variantes.find((v) => v.id === varianteId);
  const requiereVariante = producto.variantes.length > 0;
  const tipo = tipoVariantes(producto.variantes);
  const indicacion = tipo === 'Talla' ? 'Selecciona una talla' : tipo === 'Color' ? 'Selecciona un color' : 'Selecciona una opción';
  const [qty, setQty] = useState(1);
  const [agregado, setAgregado] = useState(false);
  const stock = variante?.stock ?? (requiereVariante ? 0 : producto.stock);
  const maxQty = personalizable ? Math.max(0, stock - cantidadReservadaEnCarrito(items, { id: producto.id, varianteId: variante?.id })) : stock;
  const cantidad = Math.min(qty, maxQty);
  const ultimasUnidades = esStockBajo(variante?.stock ?? producto.stock);

  return (
    <div className="store-shell py-7 sm:py-10">
      <Link href={coleccion.href} className="shop-accent mb-6 inline-block text-sm font-semibold hover:underline">
        ← Volver a {coleccion.nombre}
      </Link>

      <div className="grid grid-cols-1 items-start gap-8 md:grid-cols-2">
        <ProductCarousel productoId={producto.id} images={imagenes} alt={producto.name} />

        <div className="flex flex-col md:py-6">
          <div className="shop-accent text-sm font-semibold">{grupoProducto(producto, linea)}{subcategoria ? ` · ${subcategoria}` : ''}</div>
          <h1 className="shop-display balance-text mt-2 text-3xl sm:text-4xl">{producto.name}</h1>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <PrecioProducto producto={producto} className="shop-accent text-2xl font-semibold" />
            {esOferta(producto) && <span className="shop-offer-badge rounded px-2 py-1 text-xs font-semibold" aria-hidden="true">Oferta</span>}
          </div>

          {sinStock && (
            <span className="shop-stock-badge mt-1 self-start rounded px-2 py-1 text-xs font-semibold">
              {personalizable ? 'Sin cupos' : 'Agotado'}
            </span>
          )}

          {producto.description && (
            <p className="shop-muted mt-5 whitespace-pre-wrap break-words text-sm leading-relaxed">{producto.description}</p>
          )}
          {personalizable && (
            <p className="shop-panel mt-5 rounded-lg border p-3 text-sm leading-relaxed">
              Restauramos y personalizamos la Biblia que nos envíes. <a href={tienda.whatsappUrl} target="_blank" rel="noopener noreferrer"
                className="shop-accent font-semibold underline underline-offset-4">Coordina la entrega por WhatsApp</a> antes de enviarla.
            </p>
          )}

          {requiereVariante && (
            <div className="mt-6 grid max-w-sm gap-2 text-sm font-semibold">
              <label htmlFor={selectorId}>{tipo}</label>
              <select id={selectorId} className="shop-control min-h-11 rounded-lg border px-3" value={varianteId}
                onChange={(event) => { setVarianteId(event.target.value); setQty(1); setAgregado(false); }}>
                <option value="">{indicacion}</option>
                {producto.variantes.map((v) => (
                  <option key={v.id} value={v.id} disabled={v.stock <= 0}>{etiquetaVariante(v)}{v.stock <= 0 ? ' · Agotado' : ''}</option>
                ))}
              </select>
            </div>
          )}
          {personalizable && comprable && !sinStock && (
            <div className="mt-6 grid max-w-sm gap-2 text-sm">
              <label htmlFor={nombreId} className="font-semibold">Nombre para la portada</label>
              <input id={nombreId} type="text" value={nombre} maxLength={MAX_NOMBRE_PERSONALIZADO}
                onChange={(event) => { setNombre(event.target.value); setAgregado(false); }}
                autoComplete="off" required aria-invalid={nombreInvalido} aria-describedby={`${nombreId}-ayuda`}
                className="shop-control min-h-11 w-full rounded-lg border px-3 text-base" />
              <p id={`${nombreId}-ayuda`} className={nombreInvalido ? 'shop-danger text-xs' : 'shop-muted text-xs'}>
                {nombreInvalido ? 'Escribe un nombre usando letras, espacios, guiones, apóstrofos o puntos.' :
                  'Obligatorio. Si enviarás Biblias con nombres distintos, agrega cada restauración por separado.'}
              </p>
            </div>
          )}
          {comprable && !sinStock && <p role="status" className={ultimasUnidades ? 'mt-3 text-xs font-semibold shop-danger' : 'sr-only'}>
            {ultimasUnidades ? (personalizable ? 'Últimos cupos' : 'Últimas Unidades') : ''}
          </p>}

          {comprable && !sinStock && maxQty > 0 && (
            <div className="flex items-center gap-3 mt-6">
              <span className="shop-muted text-sm">Cantidad:</span>
              <div className="flex items-center border shop-divider rounded-md">
                <button
                  onClick={() => setQty(cantidad - 1)}
                  disabled={cantidad === 1}
                  aria-label="Reducir cantidad"
                  className="w-9 h-9 flex items-center justify-center text-lg font-medium shop-control transition-colors rounded-l-md"
                >
                  −
                </button>
                <span className="w-10 text-center font-medium">{cantidad}</span>
                <button
                  onClick={() => setQty(cantidad + 1)}
                  disabled={cantidad >= maxQty}
                  aria-label="Aumentar cantidad"
                  className="w-9 h-9 flex items-center justify-center text-lg font-medium shop-control transition-colors rounded-r-md disabled:opacity-30"
                >
                  +
                </button>
              </div>
            </div>
          )}

          <div className="flex flex-col sm:flex-row gap-3 mt-4">
            <button
              disabled={!comprable || maxQty <= 0 || (personalizable && !nombrePersonalizado)}
              onClick={() => {
                addItem({
                  id: producto.id,
                  name: nombreConVariante(producto.name, variante),
                  varianteId: variante?.id,
                  nombrePersonalizado,
                  price: precio,
                  image_url: imagenes[0] || '',
                  stock
                }, cantidad);
                setQty(1);
                setAgregado(true);
                setTimeout(() => setAgregado(false), 1500);
              }}
              className="shop-button flex-1"
            >
              {!comprable ? 'No disponible para compra' : sinStock ? (personalizable ? 'Sin cupos' : 'Sin stock') : requiereVariante && !variante ? indicacion :
                agregado ? '✓ Agregado al carrito' : personalizable && !maxQty ? 'Ya agregaste todos los cupos disponibles' :
                  personalizable ? 'Agregar restauración al carrito' : 'Agregar al carrito'}
            </button>
          </div>

          {producto.instagram_url && (
            <a
              href={producto.instagram_url}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-3 text-sm shop-accent hover:underline"
            >
              Ver en Instagram
            </a>
          )}

          <div className="mt-8 pt-6 border-t shop-divider">
            <p className="shop-muted text-sm">
              ¿Dudas? Escríbenos por{' '}
              <a href={tienda.whatsappUrl} target="_blank" rel="noopener noreferrer" className="shop-accent hover:underline">
                WhatsApp
              </a>.
            </p>
          </div>
        </div>
      </div>

      {relacionados.length > 0 && (
        <div className="mt-16">
          <h2 className="shop-display text-2xl mb-6">Te puede interesar</h2>
          <div className="store-grid">
            {relacionados.map((p) => (
              <ProductCard key={p.id} producto={p} linea={linea} />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
