'use client';

import Image from 'next/image';
import { useId, useRef, useState, type PointerEvent } from 'react';
import { EJEMPLOS_BIBLIA, type HistoriaBiblia } from '@/lib/historiasBiblia';

function Comparacion({ historia, ampliada = false }: { historia: HistoriaBiblia; ampliada?: boolean }) {
  return (
    <div className="biblia-historia-fotos">
      {([['Antes', historia.antes], ['Después', historia.despues]] as const).map(([etapa, src]) => (
        <figure key={etapa}>
          <div className="biblia-historia-foto">
            <Image src={src} alt={`Biblia ${etapa.toLowerCase()} de la intervención`} fill
              sizes={ampliada ? '(max-width: 680px) 42vw, 290px' : '(max-width: 640px) 40vw, 240px'} />
          </div>
          <figcaption>{etapa}</figcaption>
        </figure>
      ))}
    </div>
  );
}

export default function HistoriasBiblia({ historias = EJEMPLOS_BIBLIA }: { historias?: HistoriaBiblia[] }) {
  const ejemplos = historias === EJEMPLOS_BIBLIA;
  const carrusel = useRef<HTMLUListElement>(null);
  const dialogo = useRef<HTMLDialogElement>(null);
  const origen = useRef<HTMLButtonElement | null>(null);
  const [activa, setActiva] = useState<HistoriaBiblia | null>(null);
  const tituloDialogo = useId();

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
    ajustarRealce();
    dialogo.current?.showModal();
  }

  if (!historias.length) return null;

  return (
    <section className="biblia-historias" aria-labelledby="historias-biblias">
      <div className="store-shell py-10 sm:py-16">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 id="historias-biblias" className="shop-display text-3xl sm:text-4xl">Historias de Biblias</h2>
            {ejemplos && <p className="shop-muted mt-2 text-sm">Ejemplos ilustrativos de antes y después.</p>}
          </div>
          {historias.length > 1 && <div className="biblia-historia-controles flex gap-2" data-varias={historias.length > 2}>
            <button type="button" aria-label="Historia anterior" className="shop-page-button size-11" onClick={() => desplazar(-1)}>←</button>
            <button type="button" aria-label="Historia siguiente" className="shop-page-button size-11" onClick={() => desplazar(1)}>→</button>
          </div>}
        </div>
        <ul ref={carrusel} className="biblia-historia-lista" onPointerMove={ajustarRealce} onPointerLeave={() => ajustarRealce()}>
          {historias.map((historia, indice) => (
            <li key={indice}>
              <article className="biblia-historia">
                <Comparacion historia={historia} />
                <div>
                  <h3 className="text-lg font-semibold">{historia.titulo}</h3>
                  <p className="biblia-historia-resumen mt-2 text-sm leading-relaxed">{historia.relato}</p>
                  <button type="button" className="mt-3 min-h-11 text-sm font-semibold underline underline-offset-4"
                    aria-haspopup="dialog" aria-label={`Ver historia: ${historia.titulo}`} onClick={evento => abrir(historia, evento.currentTarget)}>
                    Ver historia <span aria-hidden="true">↗</span>
                  </button>
                </div>
              </article>
            </li>
          ))}
        </ul>
        <dialog ref={dialogo} className="biblia-historia-dialogo" aria-labelledby={tituloDialogo}
          onClick={evento => { if (evento.target === evento.currentTarget) dialogo.current?.close(); }}
          onClose={() => { setActiva(null); origen.current?.focus(); }}>
          <div className="p-4 sm:p-7">
            <div className="mb-4 flex items-start justify-between gap-3">
              <h3 id={tituloDialogo} className="shop-display my-auto text-2xl sm:text-3xl">{activa?.titulo}</h3>
              <button type="button" className="shop-page-button size-11 shrink-0" aria-label="Cerrar historia" onClick={() => dialogo.current?.close()}>×</button>
            </div>
            {activa && <>
              <Comparacion historia={activa} ampliada />
              <p className="mt-4 whitespace-pre-line text-sm leading-relaxed">{activa.relato}</p>
            </>}
          </div>
        </dialog>
      </div>
    </section>
  );
}
