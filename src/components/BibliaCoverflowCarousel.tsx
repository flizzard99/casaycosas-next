'use client';

import Image from 'next/image';
import { useEffect, useId, useRef, type CSSProperties } from 'react';

const FOTOS = [
  { id: 'lavanda', alt: 'Tapa lavanda con motivos botánicos y el nombre Sofía en dorado' },
  { id: 'verde', alt: 'Tapa verde con bordes dorados y el nombre Elena' },
  { id: 'marfil', alt: 'Tapa marfil con flores en relieve y el nombre Isabel' },
  { id: 'canela', alt: 'Tapa color canela con detalles grabados y el nombre Lucía' },
  { id: 'azul', alt: 'Tapa azul marino con estrellas doradas y el nombre Martina' }
];

const TOTAL = FOTOS.length;
const DURACION = 300;
const ESPERA = 2700;

function distanciaRelativa(indice: number, posicion: number) {
  const distancia = ((indice - posicion) % TOTAL + TOTAL) % TOTAL;
  return distancia > TOTAL / 2 ? distancia - TOTAL : distancia;
}

export default function BibliaCoverflowCarousel() {
  const instrucciones = useId();
  const escenario = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const elemento = escenario.current;
    if (!elemento) return;
    const marco = elemento;
    const tarjetas = Array.from(marco.querySelectorAll<HTMLLIElement>('li'));
    const preferencia = window.matchMedia('(prefers-reduced-motion: reduce)');
    let posicion = 0;
    let destino = 0;
    let ancho = marco.clientWidth;
    let alto = marco.clientHeight;
    let anterior: number | null = null;
    let animacion = 0;
    let espera = 0;
    let dentro = false;
    let raton = false;
    let foco = false;
    let reproduciendo = true;
    let origen: { id: number; x: number; y: number } | null = null;
    let omitirClic = false;

    function dibujar() {
      const anchoCentro = ancho * .52;
      const anchoLateral = ancho * .122;
      const separacion = ancho * .027;
      tarjetas.forEach((tarjeta, indice) => {
        const distancia = distanciaRelativa(indice, posicion);
        const magnitud = Math.abs(distancia);
        const avance = Math.min(1, magnitud);
        const primerPaso = anchoCentro / 2 + anchoLateral / 2 + separacion;
        const offset = Math.sign(distancia) * (avance * primerPaso +
          Math.max(0, magnitud - 1) * (anchoLateral + separacion));

        tarjeta.style.width = `${anchoCentro + (anchoLateral - anchoCentro) * avance}px`;
        tarjeta.style.height = `${alto * (.92 - .24 * avance)}px`;
        tarjeta.style.transform = `translate(calc(-50% + ${offset}px), -50%)`;
        tarjeta.style.opacity = String(Math.max(0, Math.min(1, (2.48 - magnitud) / 1.15)));
        tarjeta.style.zIndex = String(Math.round(10 - magnitud * 2));
      });
    }

    function asentar() {
      const indice = ((Math.round(destino) % TOTAL) + TOTAL) % TOTAL;
      if (marco.dataset.activa === String(indice)) return;
      marco.dataset.activa = String(indice);
      tarjetas.forEach((tarjeta, i) => {
        if (i === indice) tarjeta.setAttribute('aria-current', 'true');
        else tarjeta.removeAttribute('aria-current');
      });
    }

    function programar() {
      window.clearTimeout(espera);
      if (!dentro || document.hidden || !reproduciendo || preferencia.matches || raton || foco || animacion || origen) return;
      espera = window.setTimeout(() => mover(1), ESPERA);
    }

    function cuadro(tiempo: number) {
      const lapso = anterior === null ? 0 : Math.min(tiempo - anterior, 32);
      anterior = tiempo;
      const diferencia = destino - posicion;
      const paso = lapso / DURACION;
      if (preferencia.matches || Math.abs(diferencia) <= paso) {
        posicion = destino;
        dibujar();
        asentar();
        anterior = null;
        animacion = 0;
        programar();
      } else {
        posicion += Math.sign(diferencia) * paso;
        dibujar();
        animacion = window.requestAnimationFrame(cuadro);
      }
    }

    function mover(pasos: number) {
      window.clearTimeout(espera);
      destino += pasos;
      if (preferencia.matches) {
        posicion = destino;
        dibujar();
        asentar();
      } else if (!animacion) {
        animacion = window.requestAnimationFrame(cuadro);
      }
    }

    function elegir(pasos: number) {
      reproduciendo = false;
      mover(pasos);
    }

    function iniciarGesto(evento: PointerEvent) {
      if (!evento.isPrimary || evento.button !== 0) return;
      origen = { id: evento.pointerId, x: evento.clientX, y: evento.clientY };
      omitirClic = false;
      window.clearTimeout(espera);
    }

    function terminarGesto(evento: PointerEvent) {
      if (!origen || evento.pointerId !== origen.id) return;
      const dx = evento.clientX - origen.x;
      const dy = evento.clientY - origen.y;
      origen = null;
      if (Math.abs(dx) >= 28 && Math.abs(dx) > Math.abs(dy)) {
        omitirClic = true;
        elegir(dx < 0 ? 1 : -1);
      } else programar();
    }

    function cancelarGesto() {
      origen = null;
      programar();
    }

    function seleccionar(evento: MouseEvent) {
      if (omitirClic) return;
      const elemento = evento.target as HTMLElement;
      const tarjeta = elemento.closest('li');
      if (!tarjeta) return;
      const indice = tarjetas.indexOf(tarjeta);
      if (indice < 0) return;
      elegir(distanciaRelativa(indice, destino) || 1);
    }

    function teclado(evento: KeyboardEvent) {
      if (evento.key === 'ArrowLeft' || evento.key === 'ArrowRight') {
        evento.preventDefault();
        elegir(evento.key === 'ArrowRight' ? 1 : -1);
      } else if (!preferencia.matches && (evento.key === ' ' || evento.key === 'Escape')) {
        evento.preventDefault();
        reproduciendo = evento.key === ' ' && !reproduciendo;
        foco = !reproduciendo;
        programar();
      }
    }

    const entrar = (evento: PointerEvent) => { raton = evento.pointerType === 'mouse'; programar(); };
    const salir = () => { raton = false; cancelarGesto(); };
    const enfocar = () => { foco = true; programar(); };
    const desenfocar = () => { foco = false; programar(); };

    const medidas = new ResizeObserver(([entrada]) => {
      ancho = entrada.contentRect.width;
      alto = entrada.contentRect.height;
      dibujar();
    });
    medidas.observe(marco);
    const visibilidad = new IntersectionObserver(([entrada]) => {
      dentro = entrada.isIntersecting;
      programar();
    }, { threshold: .25 });
    visibilidad.observe(marco);
    document.addEventListener('visibilitychange', programar);
    preferencia.addEventListener('change', programar);
    marco.addEventListener('pointerenter', entrar);
    marco.addEventListener('pointerleave', salir);
    marco.addEventListener('pointerdown', iniciarGesto);
    marco.addEventListener('pointerup', terminarGesto);
    marco.addEventListener('pointercancel', cancelarGesto);
    marco.addEventListener('click', seleccionar);
    marco.addEventListener('keydown', teclado);
    marco.addEventListener('focus', enfocar);
    marco.addEventListener('blur', desenfocar);
    dibujar();

    return () => {
      window.clearTimeout(espera);
      window.cancelAnimationFrame(animacion);
      medidas.disconnect();
      visibilidad.disconnect();
      document.removeEventListener('visibilitychange', programar);
      preferencia.removeEventListener('change', programar);
      marco.removeEventListener('pointerenter', entrar);
      marco.removeEventListener('pointerleave', salir);
      marco.removeEventListener('pointerdown', iniciarGesto);
      marco.removeEventListener('pointerup', terminarGesto);
      marco.removeEventListener('pointercancel', cancelarGesto);
      marco.removeEventListener('click', seleccionar);
      marco.removeEventListener('keydown', teclado);
      marco.removeEventListener('focus', enfocar);
      marco.removeEventListener('blur', desenfocar);
    };
  }, []);

  return (
    <figure className="biblia-carrusel">
      <div className="biblia-carrusel-escenario" ref={escenario} tabIndex={0} role="group" data-activa="0"
        aria-label="Galería de restauraciones" aria-describedby={instrucciones}>
        <ul aria-label="Diseños de referencia">
          {FOTOS.map((foto, indice) => (
            <li key={foto.id} aria-current={indice === 0 ? 'true' : undefined}
              style={{ '--distancia': distanciaRelativa(indice, 0) } as CSSProperties}>
              <Image src={`/biblias-personalizadas/recorte-${foto.id}.webp`} alt={foto.alt} width={480} height={780}
                unoptimized preload={indice === 0} draggable={false} />
            </li>
          ))}
        </ul>
      </div>
      <figcaption className="biblia-carrusel-caption">
        Imágenes de referencia · Desliza para explorar
        <span id={instrucciones} className="sr-only">Usa las flechas para recorrer la galería. Pulsa espacio para pausar o reanudar.</span>
      </figcaption>
    </figure>
  );
}
