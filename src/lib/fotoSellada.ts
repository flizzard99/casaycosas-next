import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import sharp from 'sharp';
import origenesImagenes from './origenesImagenes.json';

const LIMITE_BYTES = 12 * 1024 * 1024;
const SELLO = join(process.cwd(), 'public', 'oveja-logo.png');
const RASTER = /^\/(?:biblias-personalizadas\/)?[\w.-]+\.(?:png|jpe?g|webp|avif)$/i;

async function cargarOriginal(src: string) {
  if (src.startsWith('/')) {
    const url = new URL(src, 'https://local.invalid');
    if (url.origin !== 'https://local.invalid' || !RASTER.test(url.pathname)) throw new Error('Archivo no permitido');
    return readFile(join(process.cwd(), 'public', url.pathname));
  }

  const url = new URL(src);
  const permitido = origenesImagenes.some(origen => origen.startsWith('**.')
    ? url.hostname.endsWith(origen.slice(2))
    : url.hostname === origen);
  if (!permitido || url.protocol !== 'https:' || url.port || url.username || url.password) {
    throw new Error('Origen no permitido');
  }

  const res = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(7000), cache: 'no-store' });
  if (!res.ok || !res.body || Number(res.headers.get('content-length')) > LIMITE_BYTES) {
    await res.body?.cancel();
    throw new Error('No se pudo cargar la foto');
  }

  const lector = res.body.getReader();
  const partes: Uint8Array[] = [];
  let total = 0;
  while (true) {
    const { done, value } = await lector.read();
    if (done) return Buffer.concat(partes, total);
    total += value.byteLength;
    if (total > LIMITE_BYTES) {
      await lector.cancel();
      throw new Error('La foto supera el límite de tamaño');
    }
    partes.push(value);
  }
}

export async function generarFotoSellada(src: string) {
  const original = await cargarOriginal(src);
  const { data, info } = await sharp(original, { limitInputPixels: 30_000_000 })
    .rotate()
    .resize({ width: 1800, height: 1800, fit: 'inside', withoutEnlargement: true })
    .toColourspace('srgb')
    .raw()
    .toBuffer({ resolveWithObject: true });

  const lado = Math.min(info.width, info.height);
  const margen = Math.floor(lado * 0.018);
  const tamano = Math.max(1, Math.min(136, Math.round(lado * 0.12)));
  const sello = await sharp(SELLO).resize(tamano, tamano, { fit: 'inside' }).png().toBuffer({ resolveWithObject: true });

  return sharp(data, { raw: { width: info.width, height: info.height, channels: info.channels } })
    .composite([{
      input: sello.data,
      left: info.width - sello.info.width - margen,
      top: info.height - sello.info.height - margen,
    }])
    .webp({ quality: 87, effort: 3 })
    .toBuffer();
}
