'use client';

import Image from 'next/image';
import { useState, type FormEvent } from 'react';
import { MAX_HISTORIAS_BIBLIA, MAX_IMAGENES_HISTORIA, type HistoriaBiblia } from '@/lib/historiasBiblia';
import { prepararArchivoDiseno } from '@/lib/imagenDiseno';
import { solicitarDiseno } from '@/lib/solicitarDiseno';
import { MAX_UPLOAD_BYTES } from '@/lib/uploadLimits';

const tipos = ['image/jpeg', 'image/png', 'image/webp', 'image/avif'];
const campo = 'min-h-11 rounded-lg border border-verde-noche/20 px-3';
const botonFoto = 'min-h-9 rounded-md border border-verde-noche/20 bg-white px-2 text-xs font-semibold hover:bg-crema/40 disabled:opacity-40';

type Borrador = HistoriaBiblia & { key: string };

function firma(historias: HistoriaBiblia[]) {
  return JSON.stringify(historias.map(({ titulo, relato, imagenes }) => ({ titulo, relato, imagenes })));
}

function mover<T>(lista: T[], posicion: number, paso: number) {
  const destino = posicion + paso;
  if (destino < 0 || destino >= lista.length) return lista;
  const copia = [...lista];
  [copia[posicion], copia[destino]] = [copia[destino], copia[posicion]];
  return copia;
}

export default function HistoriasBibliaEditor({ inicial, onGuardado }: {
  inicial?: HistoriaBiblia[];
  onGuardado: (historias: HistoriaBiblia[]) => void;
}) {
  const aBorradores = (lista: HistoriaBiblia[]): Borrador[] =>
    lista.map(historia => ({ ...historia, imagenes: [...historia.imagenes], key: crypto.randomUUID() }));

  const [borradores, setBorradores] = useState<Borrador[]>(() => aBorradores(inicial ?? []));
  const [publicadas, setPublicadas] = useState(() => firma(inicial ?? []));
  const [subiendo, setSubiendo] = useState<{ key: string; hechas: number; total: number }>();
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState('');
  const [aviso, setAviso] = useState('');

  const bloqueado = ocupado || Boolean(subiendo);
  const sinPublicar = firma(borradores) !== publicadas;

  function editar(key: string, cambios: Partial<HistoriaBiblia>) {
    setAviso('');
    setBorradores(prev => prev.map(historia => historia.key === key ? { ...historia, ...cambios } : historia));
  }

  function agregarHistoria() {
    setAviso('');
    setBorradores(prev => [...prev, { key: crypto.randomUUID(), titulo: '', relato: '', imagenes: [] }]);
  }

  function quitarHistoria(key: string, titulo: string) {
    if (!confirm(`¿Quitar la historia${titulo.trim() ? ` "${titulo.trim()}"` : ''}? Se borrará al publicar los cambios.`)) return;
    setAviso('');
    setBorradores(prev => prev.filter(historia => historia.key !== key));
  }

  function moverHistoria(posicion: number, paso: number) {
    setAviso('');
    setBorradores(prev => mover(prev, posicion, paso));
  }

  function quitarFoto(key: string, indice: number) {
    if (!confirm('¿Quitar esta foto de la historia? Se borrará al publicar los cambios.')) return;
    setAviso('');
    setBorradores(prev => prev.map(historia => historia.key === key
      ? { ...historia, imagenes: historia.imagenes.filter((_, i) => i !== indice) }
      : historia));
  }

  function moverFoto(key: string, indice: number, paso: number) {
    setAviso('');
    setBorradores(prev => prev.map(historia => historia.key === key
      ? { ...historia, imagenes: mover(historia.imagenes, indice, paso) }
      : historia));
  }

  async function subirFotos(key: string, archivos: File[], reemplazar?: number) {
    const validos = archivos.filter(archivo => tipos.includes(archivo.type) && archivo.size > 0 && archivo.size <= MAX_UPLOAD_BYTES);
    if (validos.length !== archivos.length) {
      setError('Usa imágenes JPG, PNG, WebP o AVIF de hasta 25 MB. Las que no cumplen se omitieron.');
    }
    const actual = borradores.find(historia => historia.key === key)?.imagenes.length ?? 0;
    const cupo = reemplazar !== undefined ? 1 : MAX_IMAGENES_HISTORIA - actual;
    const lote = validos.slice(0, Math.max(0, cupo));
    if (validos.length > lote.length && reemplazar === undefined) {
      setError(`Cada historia admite hasta ${MAX_IMAGENES_HISTORIA} fotos.`);
    }
    if (!lote.length) return;

    setAviso('');
    setSubiendo({ key, hechas: 0, total: lote.length });
    try {
      for (const [posicion, archivo] of lote.entries()) {
        const imagen = await prepararArchivoDiseno(archivo);
        const data = await solicitarDiseno('/api/config/diseno/imagen', {
          method: 'POST', headers: { 'Content-Type': imagen.type }, body: imagen
        }, 'subir la foto');
        if (typeof data.url !== 'string') throw new Error('No se recibió la dirección de la foto.');
        const url: string = data.url;
        setBorradores(prev => prev.map(historia => {
          if (historia.key !== key) return historia;
          if (reemplazar !== undefined) {
            return { ...historia, imagenes: historia.imagenes.map((actualUrl, i) => i === reemplazar ? url : actualUrl) };
          }
          return { ...historia, imagenes: [...historia.imagenes, url].slice(0, MAX_IMAGENES_HISTORIA) };
        }));
        setSubiendo({ key, hechas: posicion + 1, total: lote.length });
      }
      setError('');
    } catch (error) {
      setError(error instanceof Error ? error.message : 'No se pudo subir la foto.');
    } finally {
      setSubiendo(undefined);
    }
  }

  async function guardar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    setAviso('');
    setError('');
    const incompleta = borradores.findIndex(({ titulo, relato, imagenes }) => !titulo.trim() || !relato.trim() || imagenes.length === 0);
    if (incompleta >= 0) {
      setError(`La historia ${incompleta + 1} necesita título, relato y al menos una foto.`);
      return;
    }
    setOcupado(true);
    try {
      const historias: HistoriaBiblia[] = borradores.map(({ titulo, relato, imagenes }) => ({
        titulo: titulo.trim(), relato: relato.trim(), imagenes
      }));
      const data: HistoriaBiblia[] = await solicitarDiseno('/api/config/historias-biblia', {
        method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(historias)
      }, 'publicar las historias');
      onGuardado(data);
      setBorradores(aBorradores(data));
      setPublicadas(firma(data));
      setAviso(data.length ? 'Historias publicadas en Personalizaciones.' : 'Bloque de historias oculto.');
    } catch (error) {
      setError(error instanceof Error ? error.message : 'No se pudieron publicar las historias.');
    } finally {
      setOcupado(false);
    }
  }

  const sinHistorias = borradores.length === 0;

  return (
    <form onSubmit={guardar} className="max-w-4xl space-y-5 rounded-2xl border border-verde-noche/10 bg-white p-4 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-xl font-semibold">Historias de Biblias</h2>
          <p className="mt-1 text-sm text-verde-noche/80">
            Cada historia tiene un título, un relato y hasta {MAX_IMAGENES_HISTORIA} fotos en formato 1:1. Úsalas solo con autorización del cliente.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
          <span className="rounded-full bg-crema/60 px-3 py-1">{borradores.length} de {MAX_HISTORIAS_BIBLIA} historias</span>
          <span className={`rounded-full px-3 py-1 ${sinPublicar ? 'bg-amber-100 text-amber-900' : 'bg-verde-oscuro/10 text-verde-oscuro'}`}>
            {sinPublicar ? 'Cambios sin publicar' : 'Todo publicado'}
          </span>
        </div>
      </div>

      {sinHistorias && (
        <p className="rounded-xl border border-dashed border-verde-noche/25 p-6 text-center text-sm text-verde-noche/80">
          Aún no hay historias. Agrega la primera para mostrarla en Personalizaciones.
        </p>
      )}

      <fieldset disabled={bloqueado} className="grid min-w-0 gap-4">
        {borradores.map((historia, posicion) => (
          <article key={historia.key} aria-label={`Historia ${posicion + 1}`}
            className="grid min-w-0 gap-4 rounded-xl border border-verde-noche/15 bg-[#fbfaf6] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-semibold">Historia {posicion + 1}</h3>
              <div className="flex flex-wrap gap-2">
                <button type="button" aria-label="Subir historia" disabled={posicion === 0} onClick={() => moverHistoria(posicion, -1)} className={botonFoto}>Subir</button>
                <button type="button" aria-label="Bajar historia" disabled={posicion === borradores.length - 1} onClick={() => moverHistoria(posicion, 1)} className={botonFoto}>Bajar</button>
                <button type="button" onClick={() => quitarHistoria(historia.key, historia.titulo)}
                  className="min-h-9 rounded-md border border-red-300 bg-white px-3 text-xs font-semibold text-red-700 hover:bg-red-50">
                  Eliminar historia
                </button>
              </div>
            </div>

            <label className="grid gap-1 text-sm font-medium">Título
              <input required maxLength={90} value={historia.titulo} className={campo} placeholder="Ej.: Biblia restaurada en cuero café"
                onChange={e => editar(historia.key, { titulo: e.target.value })} />
            </label>
            <label className="grid gap-1 text-sm font-medium">
              <span className="flex justify-between gap-2">Relato <span className="text-xs font-normal text-verde-noche/70">{historia.relato.length}/600</span></span>
              <textarea required maxLength={600} rows={4} value={historia.relato} className={`${campo} py-2`}
                onChange={e => editar(historia.key, { relato: e.target.value })} />
            </label>

            <div className="grid gap-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-sm font-semibold">Fotos ({historia.imagenes.length}/{MAX_IMAGENES_HISTORIA})</h4>
                <label className={`inline-flex min-h-10 cursor-pointer items-center rounded-lg border border-dashed border-verde-oscuro px-3 text-sm font-semibold text-verde-oscuro hover:bg-verde-oscuro/5 ${historia.imagenes.length >= MAX_IMAGENES_HISTORIA || bloqueado ? 'pointer-events-none opacity-50' : ''}`}>
                  + Agregar fotos
                  <input type="file" multiple accept={tipos.join(',')} className="sr-only"
                    onChange={e => {
                      const archivos = Array.from(e.target.files ?? []);
                      e.target.value = '';
                      if (archivos.length) void subirFotos(historia.key, archivos);
                    }} />
                </label>
              </div>

              {historia.imagenes.length > 0 && (
                <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
                  {historia.imagenes.map((url, indice) => (
                    <li key={url} className="grid gap-1.5 rounded-lg border border-verde-noche/15 bg-white p-1.5">
                      <div className="relative aspect-square overflow-hidden rounded-md bg-crema/40">
                        <Image src={url} alt={`Foto ${indice + 1} de ${historia.titulo || 'la historia'}`} fill sizes="200px" className="object-cover" />
                        <span className="absolute left-1.5 top-1.5 rounded bg-black/65 px-1.5 py-0.5 text-[11px] font-bold text-white">{indice + 1}</span>
                      </div>
                      <div className="flex flex-wrap justify-center gap-1">
                        <button type="button" aria-label={`Mover foto ${indice + 1} a la izquierda`} disabled={indice === 0} onClick={() => moverFoto(historia.key, indice, -1)} className={botonFoto}>←</button>
                        <button type="button" aria-label={`Mover foto ${indice + 1} a la derecha`} disabled={indice === historia.imagenes.length - 1} onClick={() => moverFoto(historia.key, indice, 1)} className={botonFoto}>→</button>
                        <label className={`${botonFoto} cursor-pointer leading-7`}>
                          Cambiar
                          <input type="file" accept={tipos.join(',')} className="sr-only"
                            onChange={e => {
                              const archivo = e.target.files?.[0];
                              e.target.value = '';
                              if (archivo) void subirFotos(historia.key, [archivo], indice);
                            }} />
                        </label>
                        <button type="button" aria-label={`Quitar foto ${indice + 1}`} onClick={() => quitarFoto(historia.key, indice)}
                          className={`${botonFoto} text-red-700`}>Quitar</button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}

              {subiendo?.key === historia.key && (
                <p role="status" className="text-sm text-verde-oscuro">Subiendo foto {subiendo.hechas + 1} de {subiendo.total}…</p>
              )}
              {historia.imagenes.length === 0 && subiendo?.key !== historia.key && (
                <p className="text-xs text-verde-noche/70">Agrega al menos una foto. JPG, PNG, WebP o AVIF, hasta 25 MB cada una.</p>
              )}
            </div>
          </article>
        ))}

        <div className="flex flex-wrap items-center gap-3 border-t border-verde-noche/10 pt-4">
          <button type="button" disabled={borradores.length >= MAX_HISTORIAS_BIBLIA} onClick={agregarHistoria}
            className={`${campo} text-sm font-semibold disabled:opacity-50`}>
            + Añadir historia
          </button>
          <button type="submit" disabled={!sinPublicar}
            className="min-h-11 rounded-lg bg-verde-oscuro px-5 text-sm font-semibold text-white disabled:opacity-50">
            {ocupado ? 'Publicando…' : sinHistorias ? 'Ocultar bloque' : 'Publicar cambios'}
          </button>
          {!sinPublicar && !ocupado && <span className="text-xs text-verde-noche/70">No hay cambios nuevos.</span>}
        </div>
      </fieldset>

      {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{error}</p>}
      {aviso && <p role="status" className="text-sm text-verde-oscuro">{aviso}</p>}
    </form>
  );
}
