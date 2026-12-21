'use client';

import Image from 'next/image';
import { useEffect, useId, useRef, type CSSProperties } from 'react';
import { PORTADAS_BIBLIA } from '@/lib/serviciosBiblia';

const TOTAL = PORTADAS_BIBLIA.length;
const INICIO = Math.max(0, PORTADAS_BIBLIA.findIndex(portada => portada.id === 'eden'));
const DURACION = 300;
const ESPERA = 2700;
const ANCHO_CENTRO = 38;
const ANCHO_VECINA = 14;
const ANCHO_EXTREMO = 10;
const SEPARACION = 2.4;

function distanciaRelativa(indice: number, posicion: number) {
  const distancia = ((indice - posicion) % TOTAL + TOTAL) % TOTAL;
  return distancia > TOTAL / 2 ? distancia - TOTAL : distancia;
}

function estiloTarjeta(distancia: number): CSSProperties {
  const magnitud = Math.abs(distancia);
  const haciaVecina = Math.min(magnitud, 1);
  const haciaExtremo = Math.min(Math.max(magnitud - 1, 0), 1);
  const salida = Math.max(0, magnitud - 2);
  const pasoVecina = (ANCHO_CENTRO + ANCHO_VECINA) / 2 + SEPARACION;
  const pasoExtremo = (ANCHO_VECINA + ANCHO_EXTREMO) / 2 + SEPARACION;
  const offset = Math.sign(distancia) * (haciaVecina * pasoVecina + haciaExtremo * pasoExtremo + 8 * salida);
  const ancho = ANCHO_CENTRO + (ANCHO_VECINA - ANCHO_CENTRO) * haciaVecina +
    (ANCHO_EXTREMO - ANCHO_VECINA) * haciaExtremo - 14 * salida;

  return {
    left: `${50 + offset}%`,
    width: `${Math.max(4, ancho)}%`,
    height: `${Math.max(20, 92 - 26 * haciaVecina - 19 * haciaExtremo - 16 * salida)}%`,
    display: magnitud > 3 ? 'none' : '',
    pointerEvents: magnitud >= 2.5 ? 'none' : 'auto',
    opacity: String(Math.max(0, (1 - .08 * haciaVecina - .1 * haciaExtremo) * (1 - 2 * salida))),
    zIndex: String(Math.round(10 - magnitud * 2))
  };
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
    let posicion = INICIO;
    let destino = INICIO;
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
      tarjetas.forEach((tarjeta, indice) => {
        Object.assign(tarjeta.style, estiloTarjeta(distanciaRelativa(indice, posicion)));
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
      <div className="biblia-carrusel-escenario" ref={escenario} tabIndex={0} role="group" data-activa={INICIO}
        aria-label="Galería de portadas" aria-describedby={instrucciones}>
        <ul aria-label="Diseños de referencia">
          {PORTADAS_BIBLIA.map((portada, indice) => (
            <li key={portada.id} aria-current={indice === INICIO ? 'true' : undefined}
              style={estiloTarjeta(distanciaRelativa(indice, INICIO))}>
              <Image src={`/biblias-personalizadas/galeria-${portada.id}.webp`} alt={`Portada ${portada.nombre}`} width={420} height={600}
                unoptimized preload={indice === INICIO} draggable={false} />
            </li>
          ))}
        </ul>
      </div>
      <figcaption className="biblia-carrusel-caption">
        Portadas del muestrario · Desliza para explorar
        <span id={instrucciones} className="sr-only">Usa las flechas para recorrer la galería. Pulsa espacio para pausar o reanudar.</span>
      </figcaption>
    </figure>
  );
}
