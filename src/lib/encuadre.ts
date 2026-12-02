import type { CSSProperties } from 'react';

export type Encuadre = {
  focalX: number;
  focalY: number;
  zoom: number;
};

type AreaVisible = { x: number; y: number; width: number; height: number };
const ORIGEN_LOCAL = 'https://encuadre.invalid';

export const ZOOM_MIN = 1;
export const ZOOM_MAX = 2.5;
export const PARAM_NAME = 'cyc-crop';

const RE_ENCUADRE = /^(\d+(?:\.\d+)?),(\d+(?:\.\d+)?),(\d+(?:\.\d+)?)$/;

export function clampZoom(z: number): number {
  if (!Number.isFinite(z)) return 1;
  return Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, z));
}

export function clampFocal(v: number): number {
  if (!Number.isFinite(v)) return 0.5;
  return Math.min(1, Math.max(0, v));
}

export function esUrlManipulable(url: string): boolean {
  return /^(https?:\/\/|\/(?![\/\\]))/i.test(url);
}

function serializarUrl(original: string, url: URL) {
  return original.startsWith('/') ? url.pathname + url.search + url.hash : url.toString();
}

export function encuadreDesdeArea({ x, y, width, height }: AreaVisible): Encuadre {
  return {
    focalX: width >= 99.999999 ? 0.5 : clampFocal(x / (100 - width)),
    focalY: height >= 99.999999 ? 0.5 : clampFocal(y / (100 - height)),
    zoom: clampZoom(100 / Math.max(width, height)),
  };
}

export function areaDesdeEncuadre(e: Encuadre, ancho: number, alto: number): AreaVisible {
  const lado = Math.min(ancho, alto) / e.zoom;
  const width = 100 * lado / ancho;
  const height = 100 * lado / alto;
  return { x: (100 - width) * e.focalX, y: (100 - height) * e.focalY, width, height };
}

export function parsearEncuadre(url: string): { url: string; encuadre: Encuadre | null } {
  if (!esUrlManipulable(url)) return { url, encuadre: null };
  try {
    const u = new URL(url, ORIGEN_LOCAL);
    const raw = u.searchParams.get(PARAM_NAME);
    if (!raw) return { url, encuadre: null };
    const m = raw.match(RE_ENCUADRE);
    if (!m) return { url, encuadre: null };
    const focalX = clampFocal(parseFloat(m[1]));
    const focalY = clampFocal(parseFloat(m[2]));
    const zoom = clampZoom(parseFloat(m[3]));
    u.searchParams.delete(PARAM_NAME);
    return { url: serializarUrl(url, u), encuadre: { focalX, focalY, zoom } };
  } catch {
    return { url, encuadre: null };
  }
}

export function aplicarEncuadre(url: string, e: Encuadre): string {
  if (!esUrlManipulable(url)) return url;
  const valor = `${clampFocal(e.focalX).toFixed(6)},${clampFocal(e.focalY).toFixed(6)},${clampZoom(e.zoom).toFixed(6)}`;
  try {
    const u = new URL(url, ORIGEN_LOCAL);
    u.searchParams.set(PARAM_NAME, valor);
    return serializarUrl(url, u);
  } catch {
    return url;
  }
}

export function estilosEncuadre(e: Encuadre | null): CSSProperties {
  if (!e) return { objectFit: 'cover', objectPosition: 'center' };
  const px = `${(e.focalX * 100).toFixed(4)}%`;
  const py = `${(e.focalY * 100).toFixed(4)}%`;
  return {
    objectFit: 'cover',
    objectPosition: `${px} ${py}`,
    transform: `scale(${e.zoom})`,
    transformOrigin: `${px} ${py}`,
  };
}
