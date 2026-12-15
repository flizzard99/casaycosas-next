'use client';

import { useState, type FormEvent } from 'react';
import { MAX_HISTORIAS_BIBLIA, type HistoriaBiblia } from '@/lib/historiasBiblia';
import { prepararArchivoDiseno } from '@/lib/imagenDiseno';
import { solicitarDiseno } from '@/lib/solicitarDiseno';
import { MAX_UPLOAD_BYTES } from '@/lib/uploadLimits';

const tipos = ['image/jpeg', 'image/png', 'image/webp', 'image/avif'];
const fotos = { antes: 'Foto del antes', despues: 'Foto del después' } as const;
type Foto = keyof typeof fotos;
type Borrador = HistoriaBiblia & { id: number; archivos: Partial<Record<Foto, File>> };
const campo = 'min-h-11 rounded-lg border border-verde-noche/20 px-3';

export default function HistoriasBibliaEditor({ inicial, onGuardado }: {
  inicial?: HistoriaBiblia[];
  onGuardado: (historias: HistoriaBiblia[]) => void;
}) {
  const [borradores, setBorradores] = useState<Borrador[]>(() =>
    (inicial ?? []).map((historia, id) => ({ ...historia, id, archivos: {} })));
  const [siguienteId, setSiguienteId] = useState(inicial?.length ?? 0);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState('');
  const [aviso, setAviso] = useState('');

  function editar(id: number, cambios: Partial<Borrador>) {
    setAviso('');
    setBorradores(prev => prev.map(historia => historia.id === id ? { ...historia, ...cambios } : historia));
  }

  async function guardar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    setAviso('');
    setError('');
    if (borradores.some(({ titulo, relato }) => !titulo.trim() || !relato.trim())) {
      setError('Completa el título y el relato de cada historia.');
      return;
    }
    setOcupado(true);
    try {
      const historias: HistoriaBiblia[] = [];
      for (const { id, archivos: pendientes, ...historia } of borradores) {
        const archivos = { ...pendientes };
        for (const foto of ['antes', 'despues'] as const) {
          const archivo = archivos[foto];
          if (!archivo) continue;
          const imagen = await prepararArchivoDiseno(archivo);
          const data = await solicitarDiseno('/api/config/diseno/imagen', {
            method: 'POST', headers: { 'Content-Type': imagen.type }, body: imagen
          }, 'subir la foto');
          if (typeof data.url !== 'string') throw new Error('No se recibió la dirección de la foto.');
          historia[foto] = data.url;
          delete archivos[foto];
          editar(id, { [foto]: data.url, archivos: { ...archivos } });
        }
        historias.push(historia);
      }
      const data: HistoriaBiblia[] = await solicitarDiseno('/api/config/historias-biblia', {
        method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(historias)
      }, 'publicar las historias');
      onGuardado(data);
      setAviso(data.length ? 'Historias publicadas.' : 'Bloque de historias oculto.');
    } catch (error) {
      setError(error instanceof Error ? error.message : 'No se pudieron publicar las historias.');
    } finally {
      setOcupado(false);
    }
  }

  return (
    <form onSubmit={guardar} className="max-w-3xl space-y-4 rounded-xl border border-verde-noche/10 bg-white p-4 sm:p-6">
      <h2 className="text-lg font-semibold">Historias de Biblias</h2>
      <p className="text-sm text-verde-noche/80">Publica fotos del antes y después junto a su historia. Usa fotos y relatos con autorización para publicarlos.</p>
      <fieldset disabled={ocupado} className="grid min-w-0 gap-4">
        {borradores.map((historia, indice) => (
          <fieldset key={historia.id} className="grid min-w-0 gap-3 rounded-lg border border-verde-noche/15 p-3">
            <legend className="px-1 font-semibold">Historia {indice + 1}</legend>
            <label className="grid gap-1 text-sm font-medium">Título
              <input required maxLength={90} pattern=".*[^ ].*" value={historia.titulo} className={campo}
                onChange={e => editar(historia.id, { titulo: e.target.value })} />
            </label>
            <label className="grid gap-1 text-sm font-medium">Relato
              <textarea required maxLength={600} rows={3} value={historia.relato} className={`${campo} py-2`}
                onChange={e => editar(historia.id, { relato: e.target.value })} />
            </label>
            <div className="grid gap-3 sm:grid-cols-2">
              {(['antes', 'despues'] as const).map(foto => (
                <label className="grid min-w-0 gap-1 text-sm font-medium" key={foto}>
                  {fotos[foto]}
                  <input type="file" className="w-full" accept={tipos.join(',')} required={!historia[foto] && !historia.archivos[foto]}
                    onChange={e => {
                      const archivo = e.target.files?.[0];
                      e.target.value = '';
                      if (!archivo) return;
                      if (!tipos.includes(archivo.type) || archivo.size <= 0 || archivo.size > MAX_UPLOAD_BYTES) {
                        setError('Usa una imagen JPG, PNG, WebP o AVIF de hasta 25 MB.');
                        return;
                      }
                      setError('');
                      editar(historia.id, { archivos: { ...historia.archivos, [foto]: archivo } });
                    }} />
                  <span className="break-all text-xs">{historia.archivos[foto]?.name || (historia[foto] ? 'Foto guardada' : '')}</span>
                </label>
              ))}
            </div>
            <button type="button" className="min-h-10 justify-self-start text-sm font-semibold text-red-700 underline"
              onClick={() => { setAviso(''); setBorradores(prev => prev.filter(item => item.id !== historia.id)); }}>
              Quitar historia
            </button>
          </fieldset>
        ))}
        <div className="flex flex-wrap gap-3">
          <button type="button" disabled={borradores.length >= MAX_HISTORIAS_BIBLIA} className={`${campo} text-sm font-semibold disabled:opacity-50`}
            onClick={() => {
              setAviso('');
              setSiguienteId(siguienteId + 1);
              setBorradores(prev => [...prev, { id: siguienteId, titulo: '', relato: '', antes: '', despues: '', archivos: {} }]);
            }}>
            Añadir historia
          </button>
          <button type="submit" className="min-h-11 rounded-lg bg-verde-oscuro px-4 text-sm font-semibold text-white disabled:opacity-50">
            {ocupado ? 'Publicando…' : borradores.length ? 'Publicar historias' : 'Ocultar bloque'}
          </button>
        </div>
      </fieldset>
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      {aviso && <p role="status" className="text-sm text-verde-oscuro">{aviso}</p>}
    </form>
  );
}
