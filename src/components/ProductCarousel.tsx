'use client';

import Image from 'next/image';
import { esImagenPortadaBiblia } from '@/lib/serviciosBiblia';
import { estilosEncuadre, parsearEncuadre } from '@/lib/encuadre';
import { useState, useRef, useCallback } from 'react';
import ProductImagePlaceholder from './ProductImagePlaceholder';

const marco = 'product-photo-square rounded-xl border shop-divider shop-image-surface';

function FotoAmpliada({ src, alt }: { src: string; alt: string }) {
  const [estado, setEstado] = useState<'cargando' | 'lista' | 'error'>('cargando');

  return (
    <>
      {estado !== 'error' && (
        <Image src={src} alt={alt} fill unoptimized className="object-contain"
          onLoad={() => setEstado('lista')} onError={() => setEstado('error')} />
      )}
      {estado !== 'lista' && (
        <p role="status" className="pointer-events-none absolute inset-0 grid place-items-center px-4 text-center text-sm shop-muted">
          {estado === 'cargando' ? 'Cargando foto…' : 'No pudimos cargar la foto ampliada. Cierra el visor y vuelve a intentarlo.'}
        </p>
      )}
    </>
  );
}

export default function ProductCarousel({ productoId, images, alt, muestra }: {
  productoId: number;
  images: string[];
  alt: string;
  muestra?: { src: string; titulo: string; ampliada: string };
}) {
  const [indice, setIndice] = useState(0);
  const [ampliada, setAmpliada] = useState(false);
  const total = muestra ? 1 : images.length;
  const touchStartX = useRef(0);
  const deslizo = useRef(false);
  const visor = useRef<HTMLDialogElement>(null);

  const anterior = useCallback(() => {
    setIndice((i) => (i - 1 + total) % total);
  }, [total]);

  const siguiente = useCallback(() => {
    setIndice((i) => (i + 1) % total);
  }, [total]);

  function handleTouchStart(e: React.TouchEvent) {
    touchStartX.current = e.touches[0].clientX;
    deslizo.current = false;
  }

  function handleTouchEnd(e: React.TouchEvent) {
    const delta = e.changedTouches[0].clientX - touchStartX.current;
    if (total > 1 && Math.abs(delta) > 50) {
      deslizo.current = true;
      delta > 0 ? anterior() : siguiente();
    }
  }

  function handleKeyDown(e: React.KeyboardEvent) {
    if (total <= 1 || (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight')) return;
    e.preventDefault();
    if (e.key === 'ArrowLeft') anterior();
    else siguiente();
  }

  function abrirVisor() {
    if (deslizo.current || !visor.current || visor.current.open) return;
    visor.current.showModal();
    setAmpliada(true);
  }

  if (total === 0) {
    return (
      <div className={marco}>
        <ProductImagePlaceholder />
      </div>
    );
  }

  const { url, encuadre } = parsearEncuadre(muestra?.src ?? images[indice]);

  const tituloFoto = muestra?.titulo ?? `${alt} — foto ${indice + 1}`;
  const srcAmpliada = muestra?.ampliada ?? `/api/productos/${productoId}/foto-sellada/${indice}`;

  return (
    <>
    <div
      className={`${marco} product-watermark`}
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
      onKeyDown={handleKeyDown}
      tabIndex={0}
      role="region"
      aria-label={`Galería de fotos de ${alt}`}
      aria-roledescription="carrusel"
    >
      <button type="button" aria-label={`Ampliar ${tituloFoto}`} aria-haspopup="dialog"
        onPointerDown={() => { deslizo.current = false; }} onClick={abrirVisor}
        className="absolute inset-0 cursor-zoom-in focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-4">
        <Image
          src={url}
          alt=""
          fill
          style={muestra || (!encuadre && esImagenPortadaBiblia(url)) ? { objectFit: 'contain' } : estilosEncuadre(encuadre)}
          sizes="(min-width: 1024px) 500px, (min-width: 768px) 50vw, 100vw"
          loading="eager"
          fetchPriority={indice === 0 ? 'high' : undefined}
        />
        <span aria-hidden="true" className="shop-panel absolute right-2 top-2 grid size-9 place-items-center rounded-full border text-xl">⤢</span>
      </button>

      {total > 1 && (
        <>
          <button
            onClick={anterior}
            aria-label="Foto anterior"
            className="absolute left-2 top-1/2 -translate-y-1/2 shop-panel border hover:opacity-90 w-11 h-11 rounded-full flex items-center justify-center text-sm font-semibold"
          >
            ‹
          </button>
          <button
            onClick={siguiente}
            aria-label="Foto siguiente"
            className="absolute right-2 top-1/2 -translate-y-1/2 shop-panel border hover:opacity-90 w-11 h-11 rounded-full flex items-center justify-center text-sm font-semibold"
          >
            ›
          </button>
          <div className="absolute bottom-3 left-1/2 -translate-x-1/2 rounded-full shop-stock-badge px-3 py-1 text-xs" aria-live="polite">
            {indice + 1} / {total}
          </div>
        </>
      )}
    </div>
    <dialog ref={visor} aria-label={`Fotos ampliadas de ${alt}`} onClose={() => { deslizo.current = false; setAmpliada(false); }}
      onKeyDown={handleKeyDown} onClick={(event) => { if (event.target === event.currentTarget) visor.current?.close(); }}
      className="product-lightbox shop-panel fixed inset-0 m-auto h-[min(90dvh,56rem)] max-h-none w-[min(94vw,74rem)] max-w-none overflow-hidden rounded-xl border p-0">
      <div className="flex h-full flex-col">
        <div className="flex items-center justify-between gap-3 border-b shop-divider px-4 py-2">
          <p className="min-w-0 truncate text-sm font-semibold">{muestra?.titulo ?? alt}</p>
          <button type="button" autoFocus onClick={() => visor.current?.close()} aria-label="Cerrar imagen ampliada"
            className="shop-control grid size-10 shrink-0 place-items-center rounded-full border text-2xl">×</button>
        </div>
        <div className="relative min-h-0 flex-1 overflow-hidden shop-image-surface"
          onTouchStart={handleTouchStart} onTouchEnd={handleTouchEnd}>
          {ampliada && <FotoAmpliada key={srcAmpliada} src={srcAmpliada} alt={tituloFoto} />}
        </div>
        {total > 1 && (
          <div className="flex items-center justify-center gap-4 border-t shop-divider px-4 py-2">
            <button type="button" onClick={anterior} aria-label="Foto anterior ampliada" className="shop-control grid size-10 place-items-center rounded-full border">‹</button>
            <p aria-live="polite" className="text-sm tabular-nums">{indice + 1} / {total}</p>
            <button type="button" onClick={siguiente} aria-label="Foto siguiente ampliada" className="shop-control grid size-10 place-items-center rounded-full border">›</button>
          </div>
        )}
      </div>
    </dialog>
    </>
  );
}
