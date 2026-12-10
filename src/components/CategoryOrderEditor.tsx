'use client';

import AdminIcon from './AdminIcon';
import { useState } from 'react';
import { adminFetch } from '@/lib/adminFetch';
import { categoriasDeLinea, claveSubcategoria, grupoProducto, LINEAS, productoEnLinea, subcategoriaProducto, nombresSubcategorias, type Linea } from '@/lib/lineas';
import type { Config, OrdenSubcategorias, Producto } from '@/lib/types';

function OrderListEditor({
  categorias,
  ordenInicial,
  linea,
  grupo,
  onGuardado
}: {
  categorias: readonly string[];
  ordenInicial: string[];
  linea: Linea;
  grupo?: string;
  onGuardado: (nuevoOrden: string[]) => void;
}) {
  const [orden, setOrden] = useState(() => [...new Set([...ordenInicial.filter(c => categorias.includes(c)), ...categorias])]);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState('');
  const [mensaje, setMensaje] = useState('');

  function mover(index: number, direccion: -1 | 1) {
    const destino = index + direccion;
    if (destino < 0 || destino >= orden.length) return;
    const copia = [...orden];
    [copia[index], copia[destino]] = [copia[destino], copia[index]];
    setOrden(copia);
    setMensaje('');
  }

  async function guardar() {
    setGuardando(true);
    setError('');
    setMensaje('');
    try {
      const res = await adminFetch('/api/config', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(grupo ? { subcategorias: { linea, grupo, orden } } : { categorias: { linea, orden } })
      });
      if (!res.ok) {
        let msg = 'Error al guardar el orden';
        try {
          const data = await res.json();
          msg = data.error || msg;
        } catch {
          // respuesta vacía o no-JSON
        }
        throw new Error(msg);
      }
      onGuardado(orden);
      setMensaje('Orden guardado.');
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Error de conexión';
      setError(message);
    } finally {
      setGuardando(false);
    }
  }

  return (
    <section aria-label={grupo ? 'Orden de subcategorías' : 'Orden de categorías'}
      className="flex min-w-0 flex-col rounded-2xl border border-verde-noche/15 bg-white shadow-sm">
      <header className="border-b border-verde-noche/10 px-4 py-4 sm:px-5">
        <h2 className="text-base font-semibold leading-6 text-verde-noche">{grupo ? 'Subcategorías' : 'Categorías'}</h2>
        <p className="mt-0.5 truncate text-sm leading-5 text-verde-noche/75">{grupo ?? LINEAS[linea].nombre}</p>
      </header>
      <div className="flex-1 px-4 py-4 sm:px-5">
        {orden.length ? <ol className="divide-y divide-verde-noche/10 rounded-xl border border-verde-noche/10">
          {orden.map((cat, i) => (
            <li
              key={cat}
              className="flex min-h-14 items-center justify-between gap-3 px-3 py-2 text-sm text-verde-noche"
            >
              <span className="min-w-0 break-words font-medium">{cat}</span>
              <div className="flex shrink-0 divide-x divide-verde-noche/15 rounded-lg border border-verde-noche/15 bg-white">
                <button
                  type="button"
                  onClick={() => mover(i, -1)}
                  disabled={guardando || i === 0}
                  aria-label={`Subir ${cat}`}
                  className="grid size-10 place-items-center rounded-l-lg enabled:hover:bg-crema/50 disabled:opacity-30"
                >
                  <AdminIcon name="arriba" />
                </button>
                <button
                  type="button"
                  onClick={() => mover(i, 1)}
                  disabled={guardando || i === orden.length - 1}
                  aria-label={`Bajar ${cat}`}
                  className="grid size-10 place-items-center rounded-r-lg enabled:hover:bg-crema/50 disabled:opacity-30"
                >
                  <AdminIcon name="abajo" />
                </button>
              </div>
            </li>
          ))}
        </ol> : (
          <p className="rounded-xl border border-dashed border-verde-noche/20 px-4 py-5 text-sm text-verde-noche/75">
            Esta categoría aún no tiene productos con subcategoría.
          </p>
        )}
        {error && <p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}
        {mensaje && <p role="status" className="mt-3 text-sm text-verde-oscuro">{mensaje}</p>}
      </div>
      <footer className="rounded-b-2xl border-t border-verde-noche/10 bg-crema/15 px-4 py-3 sm:px-5">
        <button type="button" onClick={guardar} disabled={guardando || !orden.length}
          className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-verde-oscuro px-3 py-2 text-sm font-semibold text-white enabled:hover:bg-verde-noche disabled:opacity-45">
          <AdminIcon name="guardar" /> {guardando ? 'Guardando…' : grupo ? 'Guardar orden de subcategorías' : 'Guardar orden de categorías'}
        </button>
      </footer>
    </section>
  );
}

export default function CategoryOrderEditor({
  productos, ordenAnterior, ordenCategorias, ordenSubcategorias, onGuardarCategorias, onGuardarSubcategorias
}: {
  productos: Producto[];
  ordenAnterior: string[];
  ordenCategorias: Config['ordenCategorias'];
  ordenSubcategorias: OrdenSubcategorias;
  onGuardarCategorias: (linea: Linea, orden: string[]) => void;
  onGuardarSubcategorias: (linea: Linea, grupo: string, orden: string[]) => void;
}) {
  const [linea, setLinea] = useState<Linea>('matera');
  const [grupo, setGrupo] = useState<string>(LINEAS.matera.grupos[0]);
  const categorias = categoriasDeLinea(linea, productos);
  const nombres = nombresSubcategorias(
    productos.filter(producto => productoEnLinea(producto, linea) && claveSubcategoria(grupoProducto(producto, linea)) === claveSubcategoria(grupo))
      .map(producto => subcategoriaProducto(producto, linea)),
    ordenSubcategorias[linea]?.[grupo]
  );
  const claseSelector = 'min-h-11 w-full min-w-0 rounded-lg border border-verde-noche/20 bg-white px-3 text-sm font-normal';

  return (
    <div className="max-w-6xl space-y-4 text-verde-noche sm:space-y-5">
      <div className="grid gap-4 rounded-2xl border border-verde-noche/15 bg-crema/25 py-4 sm:grid-cols-2 lg:gap-5">
        <label className="grid min-w-0 gap-1.5 px-4 text-sm font-semibold sm:px-5">Sección de la tienda
          <select value={linea} onChange={event => {
            const seleccion = event.target.value as Linea;
            setLinea(seleccion);
            setGrupo(LINEAS[seleccion].grupos[0]);
          }} className={claseSelector}>
            {Object.entries(LINEAS).map(([id, seccion]) => <option key={id} value={id}>{seccion.nombre}</option>)}
          </select>
        </label>
        <label className="grid min-w-0 gap-1.5 px-4 text-sm font-semibold sm:px-5">Categoría para ordenar subcategorías
          <select value={grupo} onChange={event => setGrupo(event.target.value)} className={claseSelector}>
            {categorias.map(nombre => <option key={nombre}>{nombre}</option>)}
          </select>
        </label>
      </div>
      <div className="grid gap-4 lg:grid-cols-2 lg:gap-5">
        <OrderListEditor key={`categorias-${linea}`} linea={linea} categorias={categorias}
          ordenInicial={ordenCategorias?.[linea] ?? ordenAnterior} onGuardado={orden => onGuardarCategorias(linea, orden)} />
        <OrderListEditor key={`subcategorias-${linea}:${grupo}`} linea={linea} grupo={grupo} categorias={nombres} ordenInicial={nombres}
          onGuardado={orden => onGuardarSubcategorias(linea, grupo, orden)} />
      </div>
    </div>
  );
}
