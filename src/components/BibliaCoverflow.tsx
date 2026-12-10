'use client';

import Image from 'next/image';
import { useCallback, useEffect, useId, useRef, useState, type CSSProperties, type PointerEvent } from 'react';

const FOTOS = [
  { src: '/biblias-personalizadas/biblia-lavanda.webp', titulo: 'Lavanda botánica', alt: 'Biblia lavanda con motivos botánicos y el nombre Sofía en dorado' },
  { src: '/biblias-personalizadas/biblia-verde.webp', titulo: 'Verde clásico', alt: 'Biblia verde con bordes dorados y el nombre Elena' },
  { src: '/biblias-personalizadas/biblia-marfil.webp', titulo: 'Marfil floral', alt: 'Biblia marfil con flores en relieve y el nombre Isabel' },
  { src: '/biblias-personalizadas/biblia-canela.webp', titulo: 'Canela grabada', alt: 'Biblia color canela con detalles grabados y el nombre Lucía' },
  { src: '/biblias-personalizadas/biblia-azul.webp', titulo: 'Azul noche', alt: 'Biblia azul marino con estrellas doradas y el nombre Martina' }
];

const DURACION = 600;
const INTERVALO_REPRODUCCION = 2500;

function indiceFoto(indice: number) {
  return (indice + FOTOS.length) % FOTOS.length;
}

export default function BibliaCoverflow() {
  const galeriaId = useId();
  const [actual, setActual] = useState(0);
  const [reproduciendo, setReproduciendo] = useState(false);
  const [sobreGaleria, setSobreGaleria] = useState(false);
  const [movimientoReducido, setMovimientoReducido] = useState(false);
  const origen = useRef<{ x: number; y: number } | null>(null);
  const omitirClic = useRef(false);
  const control = useRef<HTMLButtonElement>(null);
  const desbloqueo = useRef<number | null>(null);

  useEffect(() => {
    const preferencia = window.matchMedia('(prefers-reduced-motion: reduce)');
    const actualizar = () => setMovimientoReducido(preferencia.matches);
    actualizar();
    preferencia.addEventListener('change', actualizar);
    return () => preferencia.removeEventListener('change', actualizar);
  }, []);

  useEffect(() => () => {
    if (desbloqueo.current !== null) window.clearTimeout(desbloqueo.current);
  }, []);

  const mover = useCallback((siguiente: (indice: number) => number) => {
    if (!movimientoReducido) {
      if (desbloqueo.current !== null) return;
      desbloqueo.current = window.setTimeout(() => { desbloqueo.current = null; }, DURACION);
    }
    setActual(siguiente);
  }, [movimientoReducido]);

  useEffect(() => {
    if (!reproduciendo || sobreGaleria || movimientoReducido) return;
    const reloj = window.setInterval(() => {
      if (!document.hidden) mover(indice => indiceFoto(indice + 1));
    }, INTERVALO_REPRODUCCION);
    return () => window.clearInterval(reloj);
  }, [reproduciendo, sobreGaleria, movimientoReducido, mover]);

  function seleccionar(indice: number) {
    setReproduciendo(false);
    mover(() => indiceFoto(indice));
  }

  function terminarDeslizamiento(event: PointerEvent<HTMLDivElement>) {
    if (!origen.current) return;
    const dx = event.clientX - origen.current.x;
    const dy = event.clientY - origen.current.y;
    origen.current = null;
    if (Math.abs(dx) < 32 || Math.abs(dx) <= Math.abs(dy)) return;
    omitirClic.current = true;
    seleccionar(actual + (dx < 0 ? 1 : -1));
  }

  return (
    <section
      aria-label="Galería de personalización"
      aria-roledescription="carrusel"
      className="biblia-coverflow"
      onPointerEnter={event => { if (event.pointerType === 'mouse') setSobreGaleria(true); }}
      onPointerLeave={event => { if (event.pointerType === 'mouse') setSobreGaleria(false); origen.current = null; }}
      onFocusCapture={event => { if (event.target !== control.current) setReproduciendo(false); }}
      onKeyDown={event => {
        if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
        event.preventDefault();
        seleccionar(actual + (event.key === 'ArrowRight' ? 1 : -1));
      }}
    >
      <div className="biblia-coverflow-stage"
        onPointerDown={event => {
          if (!event.isPrimary || event.button !== 0) return;
          origen.current = { x: event.clientX, y: event.clientY };
          omitirClic.current = false;
        }}
        onPointerUp={terminarDeslizamiento}
        onPointerCancel={() => { origen.current = null; }}
        onClickCapture={event => {
          if (!omitirClic.current || !event.detail) return;
          event.stopPropagation();
          omitirClic.current = false;
        }}>
        <div className="biblia-coverflow-escena" style={{ '--movimiento': `${DURACION}ms` } as CSSProperties}>
          {FOTOS.map((foto, indice) => {
            const mitad = Math.floor(FOTOS.length / 2);
            const distancia = indiceFoto(indice - actual + mitad) - mitad;
            const distanciaAbsoluta = Math.abs(distancia);
            return (
              <button type="button" key={foto.src} className="biblia-coverflow-foto"
                style={{ '--distancia': distancia, '--distancia-absoluta': distanciaAbsoluta } as CSSProperties}
                aria-label={foto.titulo} aria-describedby={`${galeriaId}-${indice}`} aria-current={distancia === 0 ? 'true' : undefined}
                onClick={() => seleccionar(distancia === 0 ? actual + 1 : indice)}>
                <Image src={foto.src} alt="" fill sizes="(max-width: 500px) 56vw, 21.5rem"
                  preload={indice === 0} loading={indice === 0 ? undefined : 'eager'} draggable={false} />
                <span id={`${galeriaId}-${indice}`} className="sr-only">{foto.alt}</span>
              </button>
            );
          })}
        </div>
      </div>
      <div className="biblia-coverflow-controles">
        <button type="button" onClick={() => seleccionar(actual - 1)} aria-label="Imagen anterior">
          <span aria-hidden="true">←</span>
        </button>
        <p aria-live={reproduciendo && !movimientoReducido ? 'off' : 'polite'}>
          <strong>{FOTOS[actual].titulo}</strong>
          <span>Imagen de referencia · {actual + 1} de {FOTOS.length}</span>
        </p>
        <button type="button" onClick={() => seleccionar(actual + 1)} aria-label="Imagen siguiente">
          <span aria-hidden="true">→</span>
        </button>
        <button ref={control} type="button" className="biblia-coverflow-reproducir" hidden={movimientoReducido}
          aria-label={reproduciendo ? 'Pausar galería' : 'Reproducir galería'}
          onClick={() => setReproduciendo(valor => !valor)}>
          <span aria-hidden="true">{reproduciendo ? 'Ⅱ' : '▸'}</span>
        </button>
      </div>
    </section>
  );
}
