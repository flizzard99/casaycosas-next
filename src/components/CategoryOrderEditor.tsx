'use client';

import AdminIcon from './AdminIcon';
import { useState } from 'react';
import { adminFetch } from '@/lib/adminFetch';
import { grupoProducto, LINEAS, lineaProducto, nombresSubcategorias, type Linea } from '@/lib/lineas';
import type { OrdenSubcategorias, Producto } from '@/lib/types';

export default function CategoryOrderEditor({
  categorias,
  ordenInicial,
  subcategorias,
  onGuardado
}: {
  categorias: string[];
  ordenInicial: string[];
  subcategorias?: { linea: Linea; grupo: string };
  onGuardado: (nuevoOrden: string[]) => void;
}) {
  const inicial = [...ordenInicial.filter((c) => categorias.includes(c)), ...categorias.filter((c) => !ordenInicial.includes(c))];
  const [orden, setOrden] = useState<string[]>(inicial);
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
        body: JSON.stringify(subcategorias ? { subcategorias: { ...subcategorias, orden } } : { categoryOrder: orden })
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
    <div className="rounded-xl border border-verde-noche/10 bg-white p-5 shadow-sm">
      <h3 className="font-display text-lg text-verde-noche mb-1">{subcategorias ? subcategorias.grupo : 'Orden de las categorías'}</h3>
      {!subcategorias && <p className="mb-4 text-sm leading-relaxed text-verde-noche/65">Define el orden en que los clientes ven las categorías de cada sección.</p>}
      <ul className="space-y-1.5 mb-4">
        {orden.map((cat, i) => (
          <li
            key={cat}
            className="flex items-center justify-between bg-crema/60 rounded px-3 py-2 text-sm text-verde-noche"
          >
            <span>{cat}</span>
            <div className="flex gap-1">
              <button
                onClick={() => mover(i, -1)}
                disabled={guardando || i === 0}
                aria-label={`Subir ${cat}`}
                className="grid size-10 place-items-center rounded-lg border border-verde-noche/20 bg-white hover:bg-crema disabled:opacity-30"
              >
                <AdminIcon name="arriba" />
              </button>
              <button
                onClick={() => mover(i, 1)}
                disabled={guardando || i === orden.length - 1}
                aria-label={`Bajar ${cat}`}
                className="grid size-10 place-items-center rounded-lg border border-verde-noche/20 bg-white hover:bg-crema disabled:opacity-30"
              >
                <AdminIcon name="abajo" />
              </button>
            </div>
          </li>
        ))}
      </ul>
      {error && <p role="alert" className="text-sm text-red-600 mb-3">{error}</p>}
      <button
        onClick={guardar}
        disabled={guardando}
        className="inline-flex min-h-11 w-full items-center justify-center gap-2 py-2 rounded-md bg-verde-oscuro text-white text-sm font-semibold hover:bg-verde-noche disabled:opacity-60"
      >
        <AdminIcon name="guardar" /> {guardando ? 'Guardando…' : subcategorias ? 'Guardar orden de subcategorías' : 'Guardar orden'}
      </button>
      {mensaje && <p role="status" className="mt-2 text-sm text-verde-oscuro">{mensaje}</p>}
    </div>
  );
}

export function SubcategoryOrderEditor({ productos, orden, onGuardado }: {
  productos: Producto[];
  orden: OrdenSubcategorias;
  onGuardado: (linea: Linea, grupo: string, orden: string[]) => void;
}) {
  const [linea, setLinea] = useState<Linea>('matera');
  const [grupo, setGrupo] = useState<string>(LINEAS.matera.grupos[0]);
  const nombres = nombresSubcategorias(
    productos.filter(producto => lineaProducto(producto) === linea && grupoProducto(producto, linea) === grupo)
      .map(producto => producto.subcategoria),
    orden[linea]?.[grupo]
  );

  return (
    <section aria-label="Orden de subcategorías" className="space-y-3">
      <h2 className="font-display text-lg text-verde-noche">Orden de subcategorías</h2>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="grid gap-1 text-sm font-semibold">Sección
          <select value={linea} onChange={event => {
            const seleccion = event.target.value as Linea;
            setLinea(seleccion);
            setGrupo(LINEAS[seleccion].grupos[0]);
          }} className="min-h-11 rounded-lg border border-verde-noche/20 bg-white px-2">
            {Object.entries(LINEAS).map(([id, seccion]) => <option key={id} value={id}>{seccion.nombre}</option>)}
          </select>
        </label>
        <label className="grid gap-1 text-sm font-semibold">Categoría
          <select value={grupo} onChange={event => setGrupo(event.target.value)}
            className="min-h-11 rounded-lg border border-verde-noche/20 bg-white px-2">
            {LINEAS[linea].grupos.map(nombre => <option key={nombre}>{nombre}</option>)}
          </select>
        </label>
      </div>
      {nombres.length ? (
        <CategoryOrderEditor key={`${linea}:${grupo}`} categorias={nombres} ordenInicial={nombres}
          subcategorias={{ linea, grupo }} onGuardado={nuevo => onGuardado(linea, grupo, nuevo)} />
      ) : (
        <p className="rounded-lg border border-verde-noche/10 bg-white p-4 text-sm">Esta categoría aún no tiene productos con subcategoría.</p>
      )}
    </section>
  );
}
