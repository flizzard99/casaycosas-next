'use client';

import { getImageProps } from 'next/image';
import { useState, useCallback, useRef, useEffect } from 'react';
import Cropper, { type Area, type Point } from 'react-easy-crop';
import AdminIcon from './AdminIcon';
import {
  aplicarEncuadre, areaDesdeEncuadre, encuadreDesdeArea, esUrlManipulable,
  parsearEncuadre, ZOOM_MIN, ZOOM_MAX
} from '@/lib/encuadre';
import 'react-easy-crop/react-easy-crop.css';

type Props = {
  url: string;
  onCancelar: () => void;
  onGuardarEncuadre: (urlNueva: string) => void;
  onRecortar: (archivo: Blob) => Promise<void>;
};

type Modo = 'encuadrar' | 'recortar';
type Tamano = { ancho: number; alto: number };
const TAM_SALIDA = 1200;
const CENTRO = { x: 0, y: 0 };

function cargarImagen(url: string, requiereCors = false): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const imagen = new Image();
    if (requiereCors) imagen.crossOrigin = 'anonymous';
    imagen.onload = () => resolve(imagen);
    imagen.onerror = () => reject(new Error('No pudimos cargar la imagen.'));
    imagen.src = url;
  });
}

async function imagenParaRecortar(url: string) {
  try {
    return await cargarImagen(url, true);
  } catch {
    const { props } = getImageProps({ src: url, width: 2048, height: 2048, alt: '' });
    return cargarImagen(props.src).catch(() => {
      throw new Error('No pudimos acceder a la foto para generar el recorte. Puedes guardar el encuadre sin reemplazarla.');
    });
  }
}

function canvasToBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error('No pudimos generar el recorte.')), 'image/webp', 0.92);
  });
}

export default function EncuadreEditor({ url, onCancelar, onGuardarEncuadre, onRecortar }: Props) {
  const { url: original, encuadre } = parsearEncuadre(url);
  const [modo, setModo] = useState<Modo>('encuadrar');
  const [crop, setCrop] = useState<Point>(CENTRO);
  const [zoom, setZoom] = useState(encuadre?.zoom ?? ZOOM_MIN);
  const [recortando, setRecortando] = useState(false);
  const [error, setError] = useState('');
  const [errorCarga, setErrorCarga] = useState('');
  const [tamano, setTamano] = useState<Tamano>();
  const [listo, setListo] = useState(false);
  const areaActual = useRef<Area>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const zoomId = 'zoom-slider';

  useEffect(() => {
    const dialogo = dialogRef.current;
    dialogo?.showModal();
    return () => dialogo?.close();
  }, []);

  useEffect(() => {
    let activo = true;
    cargarImagen(original).then((imagen) => {
      if (activo) setTamano({ ancho: imagen.naturalWidth, alto: imagen.naturalHeight });
    }).catch(() => {
      if (activo) setErrorCarga('No pudimos cargar la foto. Cierra el editor e inténtalo nuevamente.');
    });
    return () => { activo = false; };
  }, [original]);

  const registrarArea = useCallback((area: Area) => {
    if (!(area.width > 0 && area.height > 0)) return;
    areaActual.current = area;
    setListo(true);
  }, []);

  function guardarEncuadre() {
    if (!areaActual.current || !esUrlManipulable(original)) return;
    const ajuste = encuadreDesdeArea(areaActual.current);
    const centrado = Math.abs(ajuste.focalX - 0.5) < 0.00001 && Math.abs(ajuste.focalY - 0.5) < 0.00001;
    onGuardarEncuadre(centrado && ajuste.zoom < 1.00001 ? original : aplicarEncuadre(original, ajuste));
  }

  function restablecer() {
    setCrop(CENTRO);
    setZoom(ZOOM_MIN);
    setError('');
  }

  async function recortar() {
    const area = areaActual.current;
    if (!area || recortando) return;
    setRecortando(true);
    setError('');
    try {
      const imagen = await imagenParaRecortar(original);
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = TAM_SALIDA;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Este navegador no pudo preparar el recorte.');
      ctx.drawImage(imagen,
        imagen.naturalWidth * area.x / 100, imagen.naturalHeight * area.y / 100,
        imagen.naturalWidth * area.width / 100, imagen.naturalHeight * area.height / 100,
        0, 0, TAM_SALIDA, TAM_SALIDA);
      await onRecortar(await canvasToBlob(canvas));
    } catch (error) {
      setError(error instanceof Error ? error.message : 'No pudimos guardar el recorte.');
    } finally {
      setRecortando(false);
    }
  }

  return (
    <dialog ref={dialogRef} aria-labelledby="encuadre-titulo" className="m-auto max-h-[94dvh] w-[min(94vw,37rem)] max-w-none overflow-y-auto rounded-xl bg-white p-0 text-verde-noche shadow-xl backdrop:bg-black/65"
      onCancel={(event) => { event.preventDefault(); if (!recortando) onCancelar(); }}
      onClick={(event) => { if (event.target === event.currentTarget && !recortando) onCancelar(); }}>
      <div className="p-4 sm:p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <h2 id="encuadre-titulo" className="font-display text-xl">Encuadrar imagen</h2>
          <span className="rounded-full bg-crema/60 px-2.5 py-1 text-xs font-semibold">Cuadrado 1:1</span>
        </div>

        <div role="group" aria-label="Modo de edición" className="mb-4 grid grid-cols-2 gap-1 rounded-lg bg-crema/60 p-1">
          {(['encuadrar', 'recortar'] as const).map((opcion) => (
            <button key={opcion} type="button" aria-pressed={modo === opcion} disabled={recortando}
              onClick={() => { setModo(opcion); setError(''); }}
              className="inline-flex min-h-10 items-center justify-center gap-2 rounded-md px-2 text-sm font-semibold hover:bg-white aria-pressed:bg-verde-oscuro aria-pressed:text-white">
              <AdminIcon name={opcion} /> {opcion === 'encuadrar' ? 'Encuadrar' : 'Recortar'}
            </button>
          ))}
        </div>

        <div className="relative mx-auto mb-4 aspect-square w-[min(100%,56dvh)] overflow-hidden rounded-lg bg-crema"
          inert={recortando}>
          {errorCarga ? <p role="alert" className="grid h-full place-items-center px-6 text-center text-sm text-red-800">{errorCarga}</p>
            : tamano ? (
              <Cropper image={original} crop={crop} zoom={zoom} aspect={1} minZoom={ZOOM_MIN} maxZoom={ZOOM_MAX}
                objectFit={tamano.ancho < tamano.alto ? 'horizontal-cover' : 'vertical-cover'}
                initialCroppedAreaPercentages={encuadre ? areaDesdeEncuadre(encuadre, tamano.ancho, tamano.alto) : undefined}
                onCropChange={setCrop} onZoomChange={setZoom} onCropAreaChange={registrarArea} restrictPosition showGrid disableAutomaticStylesInjection
                mediaProps={{ alt: 'Vista previa del encuadre' }} />
            ) : <p role="status" className="grid h-full place-items-center text-sm">Cargando foto…</p>}
        </div>

        <div className="mb-3 flex items-center gap-3">
          <label htmlFor={zoomId} className="inline-flex shrink-0 items-center gap-1 text-sm"><AdminIcon name="zoom" /> Zoom</label>
          <input id={zoomId} type="range" min={ZOOM_MIN} max={ZOOM_MAX} step={0.01} value={zoom} disabled={!listo || recortando}
            onChange={(event) => setZoom(Number(event.target.value))} className="min-w-0 flex-1 accent-verde" />
          <output htmlFor={zoomId} className="w-12 text-right text-sm tabular-nums">{zoom.toFixed(2)}×</output>
        </div>

        <p className="mb-4 text-sm leading-relaxed text-verde-noche/75">
          {modo === 'encuadrar'
            ? 'Arrastra la foto para moverla. El área dentro de la cuadrícula es la que verán los clientes. El archivo original se conserva.'
            : 'El área seleccionada se guardará como una nueva foto de 1200 × 1200 px. El cambio se aplica al guardar el producto.'}
        </p>
        {error && <p role="alert" className="mb-3 text-sm text-red-800">{error}</p>}
        {!esUrlManipulable(original) && modo === 'encuadrar' && (
          <p role="status" className="mb-3 text-sm text-verde-noche/75">Para guardar un encuadre, esta foto debe tener una dirección web o ser un archivo de la tienda.</p>
        )}

        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={modo === 'encuadrar' ? guardarEncuadre : recortar}
            disabled={!listo || recortando || Boolean(errorCarga) || (modo === 'encuadrar' && !esUrlManipulable(original))}
            className="inline-flex min-h-11 min-w-40 flex-1 items-center justify-center gap-2 rounded-lg bg-verde-oscuro px-3 text-sm font-semibold text-white disabled:opacity-50">
            <AdminIcon name={modo === 'encuadrar' ? 'guardar' : 'recortar'} />
            {modo === 'encuadrar' ? 'Guardar encuadre' : recortando ? 'Guardando recorte…' : 'Recortar y reemplazar'}
          </button>
          <button type="button" onClick={restablecer} disabled={!listo || recortando}
            className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-lg border border-verde-noche/20 px-3 text-sm font-semibold hover:bg-crema/60 disabled:opacity-50">
            <AdminIcon name="recargar" /> Restablecer
          </button>
          <button type="button" onClick={onCancelar} disabled={recortando}
            className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-lg border border-verde-noche/20 px-3 text-sm font-semibold hover:bg-crema/60 disabled:opacity-50">
            <AdminIcon name="cerrar" /> Cancelar
          </button>
        </div>
      </div>
    </dialog>
  );
}
