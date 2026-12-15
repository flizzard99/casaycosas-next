'use client';

import { categoriasDeLinea, claveSubcategoria, grupoProducto, nombresSubcategorias, normalizarBusqueda, subcategoriaProducto, type Linea } from '@/lib/lineas';
import { compararOrdenCatalogo, compararRecientes } from '@/lib/ordenCatalogo';
import { useEffect, useMemo, useRef, useState } from 'react';
import { esOferta, precioActual } from '@/lib/precios';
import ProductCard from './ProductCard';
import type { Producto } from '@/lib/types';

const PAGE_SIZE = 8;
const CATEGORIA_OFERTAS = 'Ofertas';
const ORDENES = [
  { value: 'catalogo', label: 'Orden del catálogo' },
  { value: 'recientes', label: 'Más recientes' },
  { value: 'menor-precio', label: 'Menor precio' },
  { value: 'mayor-precio', label: 'Mayor precio' },
  { value: 'nombre', label: 'Nombre: A a Z' }
] as const;

type Filtros = {
  busqueda: string;
  categoria: string;
  subcategoria: string;
  orden: typeof ORDENES[number]['value'];
  disponibles: boolean;
  pagina: number;
};

const INICIALES: Filtros = {
  busqueda: '',
  categoria: '',
  subcategoria: '',
  orden: 'catalogo',
  disponibles: false,
  pagina: 1
};

const nombres = new Intl.Collator('es-CL', { sensitivity: 'base' });

function paginasVisibles(actual: number, total: number) {
  const paginas = new Set([1, total, actual - 1, actual, actual + 1]);
  return [...paginas].filter((pagina) => pagina >= 1 && pagina <= total).sort((a, b) => a - b);
}

export default function CatalogClient({ productos, linea, ordenGrupos, ordenSubcategorias, cotizaciones = false }: {
  productos: Producto[];
  linea: Linea;
  ordenGrupos: string[];
  cotizaciones?: boolean;
  ordenSubcategorias?: Record<string, string[]>;
}) {
  const categorias = useMemo(() => {
    const gruposConProductos = new Set(productos.map(producto => claveSubcategoria(grupoProducto(producto, linea))));
    const grupos = new Map(categoriasDeLinea(linea, productos)
      .map(grupo => [claveSubcategoria(grupo), grupo] as const)
      .filter(([clave]) => gruposConProductos.has(clave)));
    const ordenadas: string[] = [];
    for (const grupo of ordenGrupos) {
      const clave = claveSubcategoria(grupo);
      const nombre = grupos.get(clave);
      if (nombre) ordenadas.push(nombre);
      grupos.delete(clave);
    }
    ordenadas.push(...grupos.values());
    if (linea !== 'remate' && productos.some(esOferta)) ordenadas.unshift(CATEGORIA_OFERTAS);
    return ordenadas;
  }, [linea, ordenGrupos, productos]);
  const indice = useMemo(() => {
    const porClave = new Map(categorias.map(grupo => [claveSubcategoria(grupo), grupo]));
    return productos.map(producto => {
      const grupo = grupoProducto(producto, linea);
      return {
        producto,
        subcategoria: subcategoriaProducto(producto, linea),
        grupo: porClave.get(claveSubcategoria(grupo)) ?? grupo,
        oferta: linea !== 'remate' && esOferta(producto),
        texto: normalizarBusqueda(`${producto.name} ${producto.category} ${grupo} ${subcategoriaProducto(producto, linea)} ${producto.description || ''}`)
      };
    });
  }, [productos, linea, categorias]);
  const [filtros, setFiltros] = useState(INICIALES);
  const campoBusqueda = useRef<HTMLInputElement>(null);
  const inicioResultados = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    function leerFiltros() {
      const query = new URLSearchParams(window.location.search);
      const categoriaSolicitada = query.get('categoria') ?? '';
      const categoria = categorias.find(grupo => claveSubcategoria(grupo) === claveSubcategoria(categoriaSolicitada)) ?? '';
      const subcategoriaSolicitada = (query.get('subcategoria') ?? '').slice(0, 80);
      const claveSubcategoriaSolicitada = claveSubcategoria(subcategoriaSolicitada);
      const subcategoriaValida = claveSubcategoriaSolicitada && categoria && categoria !== CATEGORIA_OFERTAS &&
        indice.some(({ grupo, subcategoria }) => grupo === categoria && claveSubcategoria(subcategoria) === claveSubcategoriaSolicitada);
      const pagina = Number(query.get('pagina'));
      setFiltros({
        busqueda: (query.get('q') ?? '').slice(0, 120),
        categoria,
        subcategoria: subcategoriaValida ? subcategoriaSolicitada : '',
        orden: ORDENES.find(({ value }) => value === query.get('orden') && (!cotizaciones || !value.endsWith('-precio')))?.value ?? 'catalogo',
        disponibles: !cotizaciones && query.get('stock') === '1',
        pagina: Number.isSafeInteger(pagina) && pagina > 0 ? pagina : 1
      });
    }
    leerFiltros();
    window.addEventListener('popstate', leerFiltros);
    return () => window.removeEventListener('popstate', leerFiltros);
  }, [categorias, indice, cotizaciones]);

  function actualizar(cambios: Partial<Filtros>, guardarHistorial = false) {
    const siguientes = { ...filtros, pagina: 1, ...cambios };
    setFiltros(siguientes);
    const url = new URL(window.location.href);
    const parametros = {
      q: siguientes.busqueda.trim(),
      categoria: siguientes.categoria,
      subcategoria: siguientes.subcategoria,
      orden: siguientes.orden === 'catalogo' ? '' : siguientes.orden,
      stock: siguientes.disponibles ? '1' : '',
      pagina: siguientes.pagina > 1 ? String(siguientes.pagina) : ''
    };
    for (const [clave, valor] of Object.entries(parametros)) {
      if (valor) url.searchParams.set(clave, valor);
      else url.searchParams.delete(clave);
    }
    window.history[guardarHistorial ? 'pushState' : 'replaceState'](window.history.state, '', url);
  }

  const subcategorias = useMemo(() => {
    if (!filtros.categoria || filtros.categoria === CATEGORIA_OFERTAS) return [];
    return nombresSubcategorias(indice
      .filter(({ grupo, subcategoria }) => grupo === filtros.categoria && subcategoria)
      .map(({ subcategoria }) => subcategoria), ordenSubcategorias?.[filtros.categoria]);
  }, [indice, filtros.categoria, ordenSubcategorias]);

  const resultados = useMemo(() => {
    const palabras = normalizarBusqueda(filtros.busqueda).trim().split(/\s+/).filter(Boolean);
    const coincidencias = indice
      .filter(({ producto, texto, grupo, oferta, subcategoria }) =>
        (!filtros.categoria || (filtros.categoria === CATEGORIA_OFERTAS ? oferta : grupo === filtros.categoria)) &&
        (!filtros.subcategoria || claveSubcategoria(subcategoria) === claveSubcategoria(filtros.subcategoria)) &&
        (!filtros.disponibles || producto.stock > 0) &&
        palabras.every((palabra) => texto.includes(palabra)))
      .map(({ producto }) => producto);

    if (filtros.orden === 'menor-precio') return coincidencias.sort((a, b) => precioActual(a) - precioActual(b));
    if (filtros.orden === 'mayor-precio') return coincidencias.sort((a, b) => precioActual(b) - precioActual(a));
    if (filtros.orden === 'nombre') return coincidencias.sort((a, b) => nombres.compare(a.name, b.name));
    return coincidencias.sort(filtros.orden === 'recientes' ? compararRecientes : compararOrdenCatalogo);
  }, [indice, filtros]);

  const totalPaginas = Math.max(1, Math.ceil(resultados.length / PAGE_SIZE));
  const paginaActual = Math.min(filtros.pagina, totalPaginas);
  const inicio = (paginaActual - 1) * PAGE_SIZE;
  const visibles = resultados.slice(inicio, inicio + PAGE_SIZE);
  const hayFiltros = !!(filtros.busqueda || filtros.categoria || filtros.subcategoria || filtros.disponibles || filtros.orden !== 'catalogo');

  function irPagina(pagina: number) {
    if (pagina === paginaActual || pagina < 1 || pagina > totalPaginas) return;
    actualizar({ pagina }, true);
    window.requestAnimationFrame(() => inicioResultados.current?.scrollIntoView({
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start'
    }));
  }

  const paginas = paginasVisibles(paginaActual, totalPaginas);

  return (
    <section aria-label="Productos del catálogo" className="store-shell grid items-start gap-5 pb-14 pt-7 md:pb-20 lg:grid-cols-[13rem_minmax(0,1fr)] lg:grid-rows-[auto_1fr] xl:gap-7">
      <div className="shop-panel grid min-w-0 gap-3 rounded-2xl border p-4 sm:grid-cols-[2fr_1fr] lg:col-start-2 lg:row-start-1">
          <label className="grid gap-1.5 text-sm font-semibold">
            Buscar productos
            <input ref={campoBusqueda} type="search" value={filtros.busqueda} maxLength={120}
              onChange={(event) => actualizar({ busqueda: event.target.value })}
              placeholder="Nombre o descripción"
              className="shop-control min-h-11 min-w-0 rounded-lg border px-3 text-base font-normal" />
          </label>
          <label className="grid min-w-0 gap-1.5 text-sm font-semibold">
            Ordenar por
            <select value={filtros.orden} onChange={(event) => actualizar({ orden: event.target.value as Filtros['orden'] })}
              className="shop-control min-h-11 min-w-0 rounded-lg border px-3 text-base font-normal">
              {ORDENES.filter(({ value }) => !cotizaciones || !value.endsWith('-precio')).map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
      </div>
      <aside aria-label="Filtros del catálogo" className="shop-panel rounded-2xl border p-4 lg:col-start-1 lg:row-start-1 lg:row-span-2">
        <ul className="grid grid-cols-2 gap-1 lg:grid-cols-1" aria-label="Categorías">
          {['', ...categorias].map((grupo) => (
            <li key={grupo} className={grupo && filtros.categoria === grupo && subcategorias.length ? 'col-span-full' : undefined}>
              <button type="button" aria-pressed={filtros.categoria === grupo && !filtros.subcategoria}
                data-categoria-padre={filtros.categoria === grupo && filtros.subcategoria ? 'activa' : undefined}
                className="shop-chip catalog-filter-button" onClick={() => actualizar({ categoria: grupo, subcategoria: '' })}>
                {grupo || 'Todas las categorías'}
              </button>
              {grupo && filtros.categoria === grupo && subcategorias.length > 0 && (
                <ul className="my-2 ml-2 grid gap-1 border-l shop-divider pl-2" aria-label={`Subcategorías de ${grupo}`}>
                  {subcategorias.map((subcategoria) => (
                    <li key={subcategoria}>
                      <button type="button" aria-pressed={claveSubcategoria(filtros.subcategoria) === claveSubcategoria(subcategoria)}
                        className="shop-chip catalog-filter-button" onClick={() => actualizar({ subcategoria })}>{subcategoria}</button>
                    </li>
                  ))}
                </ul>
              )}
            </li>
          ))}
        </ul>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
          {!cotizaciones && <label className="flex min-h-11 items-center gap-2 text-sm font-medium">
            <input type="checkbox" checked={filtros.disponibles}
              onChange={(event) => actualizar({ disponibles: event.target.checked })}
              className="shop-checkbox size-4" />
            Solo en stock
          </label>}
          {hayFiltros && (
            <button type="button" onClick={() => { actualizar(INICIALES); campoBusqueda.current?.focus(); }}
              className="min-h-11 text-sm font-semibold underline underline-offset-4">
              Limpiar filtros
            </button>
          )}
        </div>
      </aside>

      <div className="min-w-0 lg:col-start-2 lg:row-start-2">
      <p ref={inicioResultados} role="status" className="mb-4 scroll-mt-28 shop-muted text-sm font-medium">
        {resultados.length} {resultados.length === 1 ? 'producto' : 'productos'}
        {resultados.length > 0 && ` · Mostrando ${inicio + 1}–${Math.min(inicio + PAGE_SIZE, resultados.length)}`}
      </p>
      <h2 className="sr-only">Resultados del catálogo</h2>
      {visibles.length ? (
        <div className="store-grid">
          {visibles.map((producto) => <ProductCard key={producto.id} producto={producto} linea={linea} />)}
        </div>
      ) : (
        <div className="shop-panel rounded-2xl border p-6">
          <h2 className="font-semibold">{hayFiltros ? 'No hay resultados con estos filtros' : 'Aún no hay productos disponibles'}</h2>
        </div>
      )}

      {totalPaginas > 1 && (
        <nav aria-label="Paginación del catálogo" className="mt-9 flex flex-wrap items-center justify-center gap-2">
          <button type="button" disabled={paginaActual === 1} onClick={() => irPagina(paginaActual - 1)}
            className="shop-page-button px-3">Anterior</button>
          {paginas.map((pagina, indicePagina) => (
            <span key={pagina} className="contents">
              {indicePagina > 0 && pagina - paginas[indicePagina - 1] > 1 && <span aria-hidden="true" className="px-1 shop-muted">…</span>}
              <button type="button" aria-current={pagina === paginaActual ? 'page' : undefined}
                aria-label={`Página ${pagina}`} onClick={() => irPagina(pagina)} className="shop-page-button size-11">
                {pagina}
              </button>
            </span>
          ))}
          <button type="button" disabled={paginaActual === totalPaginas} onClick={() => irPagina(paginaActual + 1)}
            className="shop-page-button px-3">Siguiente</button>
        </nav>
      )}
      </div>
    </section>
  );
}
