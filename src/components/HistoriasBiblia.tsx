'use client';

import Image from 'next/image';
import { useEffect, useId, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import type { HistoriaBiblia } from '@/lib/historiasBiblia';

const INTERVALO_AUTOMATICO_MS = 3000;

export default function HistoriasBiblia({ historias }: { historias?: HistoriaBiblia[] }) {
  const carrusel = useRef<HTMLUListElement>(null);
  const dialogo = useRef<HTMLDialogElement>(null);
  const origen = useRef<HTMLButtonElement | null>(null);
  const pausado = useRef(false);
  const [activa, setActiva] = useState<HistoriaBiblia | null>(null);
  const [indice, setIndice] = useState(0);
  const tituloDialogo = useId();

  useEffect(() => {
    const lista = carrusel.current;
    if (!lista || (historias?.length ?? 0) < 2 || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const avanzar = setInterval(() => {
      if (pausado.current || dialogo.current?.open) return;
      const [primera, segunda] = lista.children;
      if (!(primera instanceof HTMLElement)) return;
      const paso = segunda instanceof HTMLElement ? segunda.offsetLeft - primera.offsetLeft : primera.offsetWidth;
      const alFinal = lista.scrollLeft + lista.clientWidth >= lista.scrollWidth - 4;
      lista.scrollTo({ left: alFinal ? 0 : lista.scrollLeft + paso });
    }, INTERVALO_AUTOMATICO_MS);
    return () => clearInterval(avanzar);
  }, [historias?.length]);

  function ajustarRealce(evento?: PointerEvent<HTMLUListElement>) {
    if (evento && (evento.pointerType !== 'mouse' || window.matchMedia('(prefers-reduced-motion: reduce)').matches)) return;
    for (const item of carrusel.current?.children ?? []) {
      if (!(item instanceof HTMLElement)) continue;
      const rect = item.getBoundingClientRect();
      const distancia = evento ? Math.max(0, 1 - Math.abs(evento.clientX - rect.left - rect.width / 2) / rect.width) : 0;
      const realce = distancia * distancia * (3 - 2 * distancia);
      item.style.setProperty('--historia-realce', String(realce));
    }
  }

  function desplazar(direccion: number) {
    const lista = carrusel.current;
    const ancho = lista?.firstElementChild?.clientWidth ?? 0;
    lista?.scrollBy({ left: direccion * (ancho + 24) });
  }

  function abrir(historia: HistoriaBiblia, boton: HTMLButtonElement) {
    origen.current = boton;
    setActiva(historia);
    setIndice(0);
    ajustarRealce();
    dialogo.current?.showModal();
  }

  function moverVisor(paso: number) {
    if (!activa) return;
    const total = activa.imagenes.length;
    setIndice(actual => (actual + paso + total) % total);
  }

  function teclas(evento: KeyboardEvent<HTMLDialogElement>) {
    if (evento.key === 'ArrowRight') moverVisor(1);
    if (evento.key === 'ArrowLeft') moverVisor(-1);
  }

  if (!historias?.length) return null;

  return (
    <section className="biblia-historias" aria-labelledby="historias-biblias">
      <div className="store-shell py-10 sm:py-16">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 id="historias-biblias" className="shop-display text-3xl sm:text-4xl">Historias de Biblias</h2>
            <p className="shop-muted mt-2 text-sm">Cada restauración, contada con sus fotos.</p>
          </div>
          {historias.length > 1 && <div className="biblia-historia-controles flex gap-2" data-varias={historias.length > 2}>
            <button type="button" aria-label="Historia anterior" className="shop-page-button size-11" onClick={() => desplazar(-1)}>‹</button>
            <button type="button" aria-label="Historia siguiente" className="shop-page-button size-11" onClick={() => desplazar(1)}>›</button>
          </div>}
        </div>
        <ul ref={carrusel} className="biblia-historia-lista" onPointerMove={ajustarRealce}
          onPointerEnter={() => { pausado.current = true; }}
          onPointerLeave={() => { pausado.current = false; ajustarRealce(); }}
          onFocus={() => { pausado.current = true; }}
          onBlur={() => { pausado.current = false; }}>
          {historias.map((historia, posicion) => (
            <li key={`${posicion}-${historia.titulo}`}>
              <article className="biblia-historia">
                <button type="button" className="biblia-historia-portada" aria-haspopup="dialog"
                  aria-label={`Ver fotos de: ${historia.titulo}`} onClick={evento => abrir(historia, evento.currentTarget)}>
                  <Image src={historia.imagenes[0]} alt="" fill sizes="(max-width: 640px) 80vw, 360px" />
                  {historia.imagenes.length > 1 && <span className="biblia-historia-contador">{historia.imagenes.length} fotos</span>}
                </button>
                <div className="biblia-historia-texto">
                  <h3 className="text-lg font-semibold">{historia.titulo}</h3>
                  <p className="biblia-historia-resumen mt-2 text-sm leading-relaxed">{historia.relato}</p>
                  <button type="button" className="mt-3 min-h-11 text-sm font-semibold underline underline-offset-4"
                    aria-haspopup="dialog" aria-label={`Ver historia: ${historia.titulo}`} onClick={evento => abrir(historia, evento.currentTarget)}>
                    Ver historia <span aria-hidden="true">→</span>
                  </button>
                </div>
              </article>
            </li>
          ))}
        </ul>
        <dialog ref={dialogo} className="biblia-historia-dialogo" aria-labelledby={tituloDialogo}
          onKeyDown={teclas}
          onClick={evento => { if (evento.target === evento.currentTarget) dialogo.current?.close(); }}
          onClose={() => { setActiva(null); origen.current?.focus(); }}>
          <div className="p-4 sm:p-7">
            <div className="mb-4 flex items-start justify-between gap-3">
              <h3 id={tituloDialogo} className="shop-display my-auto text-2xl sm:text-3xl">{activa?.titulo}</h3>
              <button type="button" className="shop-page-button size-11 shrink-0" aria-label="Cerrar historia" onClick={() => dialogo.current?.close()}>×</button>
            </div>
            {activa && <>
              <div className="biblia-visor">
                <div className="biblia-visor-marco">
                  <Image key={activa.imagenes[indice]} src={activa.imagenes[indice]} alt={`${activa.titulo}, foto ${indice + 1} de ${activa.imagenes.length}`}
                    fill sizes="(max-width: 680px) 90vw, 560px" priority />
                  {activa.imagenes.length > 1 && <>
                    <button type="button" aria-label="Foto anterior" className="biblia-visor-flecha biblia-visor-flecha--izquierda" onClick={() => moverVisor(-1)}>‹</button>
                    <button type="button" aria-label="Foto siguiente" className="biblia-visor-flecha biblia-visor-flecha--derecha" onClick={() => moverVisor(1)}>›</button>
                  </>}
                </div>
                <div className="biblia-visor-barra">
                  <span className="text-sm font-semibold" aria-live="polite">{indice + 1} / {activa.imagenes.length}</span>
                  {activa.imagenes.length > 1 && (
                    <ul className="biblia-visor-miniaturas" aria-label="Miniaturas de las fotos">
                      {activa.imagenes.map((url, posicion) => (
                        <li key={`${posicion}-${url}`}>
                          <button type="button" aria-label={`Ver foto ${posicion + 1}`} aria-current={posicion === indice ? 'true' : undefined}
                            onClick={() => setIndice(posicion)}>
                            <Image src={url} alt="" fill sizes="64px" />
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
              <p className="mt-4 whitespace-pre-line text-sm leading-relaxed">{activa.relato}</p>
            </>}
          </div>
        </dialog>
      </div>
    </section>
  );
}
