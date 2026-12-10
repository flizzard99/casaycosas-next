'use client';

import Image from 'next/image';
import { useEffect, useId, useRef } from 'react';

const FOTOS = [
  { src: '/biblias-personalizadas/biblia-lavanda.webp', alt: 'Tapa lavanda con motivos botánicos y el nombre Sofía en dorado' },
  { src: '/biblias-personalizadas/biblia-verde.webp', alt: 'Tapa verde con bordes dorados y el nombre Elena' },
  { src: '/biblias-personalizadas/biblia-marfil.webp', alt: 'Tapa marfil con flores en relieve y el nombre Isabel' },
  { src: '/biblias-personalizadas/biblia-canela.webp', alt: 'Tapa color canela con detalles grabados y el nombre Lucía' },
  { src: '/biblias-personalizadas/biblia-azul.webp', alt: 'Tapa azul marino con estrellas doradas y el nombre Martina' }
];
const IMAGENES = FOTOS.map(foto => foto.src);

export default function BibliaMuslinParade() {
  const instruccionesId = useId();
  const escenario = useRef<HTMLDivElement>(null);
  const lienzo = useRef<HTMLCanvasElement>(null);
  const fotos = useRef<HTMLUListElement>(null);

  useEffect(() => {
    const marco = escenario.current;
    const canvas = lienzo.current;
    if (!marco || !canvas || !window.ResizeObserver) return;
    const preferencia = window.matchMedia('(prefers-reduced-motion: reduce)');
    let limpiar: (() => void) | undefined;
    let version = 0;

    const actualizar = async () => {
      const revision = ++version;
      limpiar?.();
      limpiar = undefined;
      delete marco.dataset.animada;
      if (preferencia.matches) return;
      try {
        const { iniciarMuslinParade } = await import('@/lib/muslinParade');
        if (revision !== version || preferencia.matches) return;
        limpiar = iniciarMuslinParade(marco, canvas, IMAGENES, listo => {
          if (listo) marco.dataset.animada = 'true';
          else delete marco.dataset.animada;
        });
      } catch {
        delete marco.dataset.animada;
      }
    };

    void actualizar();
    preferencia.addEventListener('change', actualizar);
    return () => {
      version++;
      limpiar?.();
      preferencia.removeEventListener('change', actualizar);
    };
  }, []);

  return (
    <figure className="biblia-muslin">
      <div className="biblia-muslin-escenario" ref={escenario} tabIndex={0} role="group"
        aria-label="Galería de restauraciones" aria-describedby={instruccionesId}
        onKeyDown={event => {
          const lista = fotos.current;
          if (event.currentTarget.dataset.animada || !lista ||
            (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight')) return;
          event.preventDefault();
          lista.scrollBy({ left: lista.clientWidth * .75 * (event.key === 'ArrowRight' ? 1 : -1) });
        }}>
        <ul ref={fotos} className="biblia-muslin-fotos" aria-label="Diseños de referencia">
          {FOTOS.map((foto, indice) => (
            <li key={foto.src}>
              <Image src={foto.src} alt={foto.alt} width={512} height={774}
                unoptimized preload={indice === 0} draggable={false} />
            </li>
          ))}
        </ul>
        <canvas ref={lienzo} aria-hidden="true" />
      </div>
      <figcaption className="biblia-muslin-caption">
        Imágenes de referencia · Desliza para explorar
        <span id={instruccionesId} className="sr-only">
          Usa las flechas para recorrer la galería y la barra espaciadora para pausar o reanudar la animación.
        </span>
      </figcaption>
    </figure>
  );
}
