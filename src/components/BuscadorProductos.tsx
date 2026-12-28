'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { LINEAS, normalizarBusqueda, type Linea } from '@/lib/lineas';
import { formatoCLP } from '@/lib/precios';

type ProductoBusqueda = {
  id: number;
  name: string;
  category: string;
  subcategoria: string;
  image_url: string;
  price: number;
  linea: Linea;
};

const MAX_RESULTADOS = 8;

export default function BuscadorProductos() {
  const [abierto, setAbierto] = useState(false);
  const [consulta, setConsulta] = useState('');
  const [productos, setProductos] = useState<ProductoBusqueda[] | null>(null);
  const [error, setError] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    function atajo(event: KeyboardEvent) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setAbierto(true);
      }
      if (event.key === 'Escape') setAbierto(false);
    }
    window.addEventListener('keydown', atajo);
    return () => window.removeEventListener('keydown', atajo);
  }, []);

  useEffect(() => {
    if (!abierto) return;
    inputRef.current?.focus();
    if (productos || error) return;
    fetch('/api/busqueda')
      .then((res) => {
        if (!res.ok) throw new Error('Error al cargar');
        return res.json() as Promise<ProductoBusqueda[]>;
      })
      .then(setProductos)
      .catch(() => setError(true));
  }, [abierto, productos, error]);

  const resultados = useMemo(() => {
    const termino = normalizarBusqueda(consulta);
    if (!termino || !productos) return [];
    return productos
      .filter((p) => normalizarBusqueda(`${p.name} ${p.category} ${p.subcategoria}`).includes(termino))
      .slice(0, MAX_RESULTADOS);
  }, [consulta, productos]);

  function cerrar() {
    setAbierto(false);
    setConsulta('');
  }

  return (
    <>
      <button type="button" className="shop-icon-button" onClick={() => setAbierto(true)}
        aria-label="Buscar productos" aria-haspopup="dialog" aria-expanded={abierto}>
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="w-5 h-5">
          <circle cx="11" cy="11" r="7" />
          <path d="m20 20-3.5-3.5" strokeLinecap="round" />
        </svg>
      </button>

      {abierto && (
        <div className="buscador-overlay" onMouseDown={(e) => { if (e.target === e.currentTarget) cerrar(); }}>
          <div role="dialog" aria-modal="true" aria-label="Buscar productos" className="buscador-panel shop-panel">
            <div className="buscador-campo">
              <input ref={inputRef} type="search" value={consulta} onChange={(e) => setConsulta(e.target.value)}
                placeholder="Busca un producto, por ejemplo: mate, biblia…"
                aria-label="Buscar productos" autoComplete="off" className="buscador-input" />
              <button type="button" onClick={cerrar} className="shop-icon-button" aria-label="Cerrar búsqueda">✕</button>
            </div>

            <div className="buscador-resultados">
              {error && <p className="buscador-aviso">No pudimos cargar los productos. Intenta nuevamente.</p>}
              {!error && !productos && <p className="buscador-aviso">Cargando productos…</p>}
              {productos && !consulta.trim() && <p className="buscador-aviso">Escribe el nombre de lo que buscas.</p>}
              {productos && consulta.trim() && resultados.length === 0 && (
                <p className="buscador-aviso">No encontramos productos para “{consulta}”.</p>
              )}
              {resultados.map((p) => (
                <Link key={p.id} href={`/producto/${p.id}`} prefetch={false} onClick={cerrar} className="buscador-resultado">
                  {p.image_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={p.image_url} alt="" loading="lazy" className="buscador-miniatura" />
                  ) : (
                    <span className="buscador-miniatura" aria-hidden="true" />
                  )}
                  <span className="buscador-texto">
                    <span className="buscador-nombre">{p.name}</span>
                    <span className="buscador-meta">{LINEAS[p.linea].nombre} · {p.category}</span>
                  </span>
                  <span className="buscador-precio">{formatoCLP.format(p.price)}</span>
                </Link>
              ))}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
