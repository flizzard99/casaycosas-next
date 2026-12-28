'use client';

import { useEffect, useMemo, useState } from 'react';
import { adminFetch } from '@/lib/adminFetch';
import type { EstadoReporte, ReporteProblema } from '@/lib/esquemaOperacion';

const endpoint = '/api/reportes';

const FILTROS = {
  abiertos: { etiqueta: 'Abiertos', estados: ['abierto'] },
  proceso: { etiqueta: 'En proceso', estados: ['en_proceso'] },
  cerrados: { etiqueta: 'Cerrados', estados: ['resuelto', 'descartado'] },
  todos: { etiqueta: 'Todos', estados: ['abierto', 'en_proceso', 'resuelto', 'descartado'] }
} as const;
type Filtro = keyof typeof FILTROS;

const ETIQUETAS_ESTADO: Record<EstadoReporte, string> = {
  abierto: 'Abierto',
  en_proceso: 'En proceso',
  resuelto: 'Resuelto',
  descartado: 'Descartado'
};

const ACCIONES: Partial<Record<EstadoReporte, { estado: EstadoReporte; texto: string }[]>> = {
  abierto: [{ estado: 'en_proceso', texto: 'Tomar' }, { estado: 'resuelto', texto: 'Resolver' }, { estado: 'descartado', texto: 'Descartar' }],
  en_proceso: [{ estado: 'resuelto', texto: 'Resolver' }, { estado: 'descartado', texto: 'Descartar' }, { estado: 'abierto', texto: 'Reabrir' }],
  resuelto: [{ estado: 'abierto', texto: 'Reabrir' }],
  descartado: [{ estado: 'abierto', texto: 'Reabrir' }]
};

function fecha(valor: string) {
  return new Date(valor).toLocaleString('es-CL', { dateStyle: 'short', timeStyle: 'short', timeZone: 'America/Santiago' });
}

export default function ReportesAdmin() {
  const [reportes, setReportes] = useState<ReporteProblema[] | null>(null);
  const [filtro, setFiltro] = useState<Filtro>('abiertos');
  const [ocupado, setOcupado] = useState<number>();
  const [error, setError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    adminFetch(endpoint, { signal: controller.signal })
      .then(async (respuesta) => {
        if (!respuesta.ok) throw new Error();
        setReportes(await respuesta.json());
      })
      .catch(() => {
        if (!controller.signal.aborted) setError('No se pudieron cargar los reportes.');
      });
    return () => controller.abort();
  }, []);

  const visibles = useMemo(
    () => (reportes ?? []).filter((r) => (FILTROS[filtro].estados as readonly string[]).includes(r.estado)),
    [reportes, filtro]
  );

  const conteo = useMemo(() => {
    const abiertos = (reportes ?? []).filter((r) => r.estado === 'abierto').length;
    return { abiertos, total: reportes?.length ?? 0 };
  }, [reportes]);

  async function cambiarEstado(id: number, estado: EstadoReporte) {
    setOcupado(id);
    setError('');
    try {
      const respuesta = await adminFetch(`${endpoint}/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ estado })
      });
      if (!respuesta.ok) throw new Error();
      const ahora = new Date().toISOString();
      setReportes((prev) => prev?.map((r) => r.id === id
        ? { ...r, estado, resuelto_at: estado === 'resuelto' || estado === 'descartado' ? ahora : null }
        : r) ?? prev);
    } catch {
      setError('No se pudo actualizar el ticket.');
    } finally {
      setOcupado(undefined);
    }
  }

  return (
    <section aria-labelledby="titulo-reportes" className="grid gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id="titulo-reportes" className="text-xl font-semibold">Reportes de problemas</h2>
          <p className="text-sm text-verde-noche/75">
            {conteo.abiertos} {conteo.abiertos === 1 ? 'abierto' : 'abiertos'} de {conteo.total} en total
          </p>
        </div>
        <div className="flex flex-wrap gap-2" role="tablist" aria-label="Filtrar reportes">
          {(Object.keys(FILTROS) as Filtro[]).map((clave) => (
            <button key={clave} type="button" role="tab" aria-selected={filtro === clave}
              onClick={() => setFiltro(clave)}
              className={`min-h-10 rounded-lg border px-3 text-sm font-semibold ${filtro === clave
                ? 'border-verde-noche bg-verde-noche text-white'
                : 'border-verde-noche/20 bg-white text-verde-noche'}`}>
              {FILTROS[clave].etiqueta}
            </button>
          ))}
        </div>
      </div>

      {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{error}</p>}
      {!reportes && !error && <p className="text-sm">Cargando reportes…</p>}
      {reportes && visibles.length === 0 && <p className="rounded-lg border border-dashed border-verde-noche/20 p-6 text-center text-sm">No hay reportes en esta lista.</p>}

      <div className="grid gap-3 xl:grid-cols-2">
        {visibles.map((reporte) => (
          <article key={reporte.id} aria-label={`Reporte ${reporte.id}`}
            className="grid gap-3 rounded-xl border border-verde-noche/10 bg-white p-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <h3 className="font-semibold">Ticket #{reporte.id}</h3>
                <p className="text-xs text-verde-noche/75">Recibido {fecha(reporte.created_at)}</p>
              </div>
              <span className="rounded-full bg-crema/60 px-2.5 py-1 text-xs font-semibold">{ETIQUETAS_ESTADO[reporte.estado]}</span>
            </div>
            <p className="whitespace-pre-wrap break-words text-sm">{reporte.descripcion}</p>
            <dl className="grid gap-1 break-words text-xs text-verde-noche/80">
              {reporte.pagina && <div><dt className="inline font-semibold">Página: </dt><dd className="inline break-all">{reporte.pagina}</dd></div>}
              {reporte.contacto && <div><dt className="inline font-semibold">Contacto: </dt><dd className="inline break-all">{reporte.contacto}</dd></div>}
              {reporte.resuelto_at && <div><dt className="inline font-semibold">Cerrado: </dt><dd className="inline">{fecha(reporte.resuelto_at)}</dd></div>}
            </dl>
            <div className="flex flex-wrap gap-2">
              {(ACCIONES[reporte.estado] ?? []).map((accion) => (
                <button key={accion.estado} type="button" disabled={ocupado === reporte.id}
                  onClick={() => cambiarEstado(reporte.id, accion.estado)}
                  className="min-h-10 rounded-lg border border-verde-noche/20 px-3 text-sm font-semibold hover:bg-crema/40 disabled:opacity-50">
                  {accion.texto}
                </button>
              ))}
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
