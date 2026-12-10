'use client';

import AdminIcon from './AdminIcon';
import { categoriasDeLinea, errorNombreCategoria, LINEAS, SUBCATEGORIAS_SUGERIDAS, claveSubcategoria, grupoProducto, lineaProducto, nombresSubcategorias, productoEnLinea, subcategoriaProducto, type Linea } from '@/lib/lineas';
import { nombreCategoria } from '@/lib/categorias';
import { useEffect, useId, useState, useRef } from 'react';
import { prepararArchivoDiseno } from '@/lib/imagenDiseno';
import type { Producto, SeccionesAdicionales, Variante } from '@/lib/types';
import { etiquetaVariante } from '@/lib/variantes';
import { adminFetch } from '@/lib/adminFetch';
import { MAX_PRODUCT_IMAGES, MAX_UPLOAD_BYTES, MAX_UPLOAD_DIRECT_BYTES } from '@/lib/uploadLimits';
import { parsearEncuadre, estilosEncuadre } from '@/lib/encuadre';
import EncuadreEditor from './EncuadreEditor';

type Props = {
  producto?: Producto | null;
  productos: Producto[];
  onGuardado: () => void;
  onCancelar: () => void;
};

type EstadoSubida = {
  id: string;
  nombre?: string;
  vistaPrevia?: string;
  estado: 'preparando' | 'subiendo' | 'error';
  error?: string;
};

const MIME_PERMITIDOS = ['image/jpeg', 'image/png', 'image/webp', 'image/avif', 'image/heic', 'image/heif'];
const ACCEPT = 'image/jpeg,image/png,image/webp,image/avif,image/heic,image/heif,.heic,.heif';

function esHeic(file: File): boolean {
  const mime = (file.type || '').toLowerCase();
  return mime === 'image/heic' || mime === 'image/heif' || /\.heic$|\.heif$/i.test(file.name);
}

function archivoValido(file: File): string | null {
  const mime = (file.type || '').toLowerCase();
  const heic = esHeic(file);
  if (!MIME_PERMITIDOS.includes(mime) && !heic) {
    return 'Formato no admitido (usa JPG, PNG, WebP, AVIF o HEIC)';
  }
  const limit = heic ? MAX_UPLOAD_DIRECT_BYTES : MAX_UPLOAD_BYTES;
  if (file.size > limit) {
    return `Supera ${Math.round(limit / 1048576)} MB`;
  }
  return null;
}

export default function ProductForm({ producto, productos, onGuardado, onCancelar }: Props) {
  const esEdicion = !!producto;
  const [name, setName] = useState(producto?.name || '');
  const [description, setDescription] = useState(producto?.description || '');
  const [category, setCategory] = useState(producto?.category || '');
  const lineaInicial = producto ? producto.lineaCategoria ?? lineaProducto(producto) : 'matera';
  const [linea, setLinea] = useState<Linea>(lineaInicial);
  const [seccionesAdicionales, setSeccionesAdicionales] = useState<SeccionesAdicionales>(producto?.seccionesAdicionales ?? {});
  const [nuevaCategoria, setNuevaCategoria] = useState<string | null>(null);
  const [subcategoria, setSubcategoria] = useState(producto?.subcategoria || '');
  const [nuevaSubcategoria, setNuevaSubcategoria] = useState<string | null>(null);
  const referenciaCategoria = useRef<HTMLInputElement>(null);
  const subcategoriaAnterior = useRef<{ seleccionada: string; nueva: string | null } | null>(null);
  const campoCategoriaId = useId();
  const ayudaCategoriaId = useId();
  const creandoCategoria = nuevaCategoria !== null;
  const [posicion, setPosicion] = useState(producto?.ordenCatalogo?.toString() ?? '');
  const lineaAnterior = producto && lineaProducto(producto);
  const categoriaAnterior = producto && lineaAnterior ? grupoProducto(producto, lineaAnterior) : '';
  const grupos = categoriasDeLinea(linea, productos);
  const categoriaIngresada = (nuevaCategoria ?? category).trim().replace(/\s+/g, ' ');
  const categoriaExistente = grupos.find(grupo => claveSubcategoria(grupo) === claveSubcategoria(categoriaIngresada));
  const categoriaFinal = categoriaExistente ?? categoriaIngresada;
  const errorCategoria = creandoCategoria && categoriaIngresada ? errorNombreCategoria(categoriaFinal, linea) : undefined;
  const categoriaCatalogo = nuevaCategoria === null && category === producto?.category && linea === lineaInicial && !producto.lineaCategoria
    ? categoriaAnterior : categoriaFinal;
  const existentes = nombresSubcategorias([
    ...(categoriaFinal === producto?.category && linea === lineaInicial ? [producto.subcategoria] : []),
    ...productos.filter((p) => productoEnLinea(p, linea) &&
        claveSubcategoria(grupoProducto(p, linea)) === claveSubcategoria(categoriaCatalogo))
      .map((p) => subcategoriaProducto(p, linea))
  ]);
  const sugeridas = (SUBCATEGORIAS_SUGERIDAS[categoriaCatalogo] ?? []).filter((sugerencia) =>
    !existentes.some((nombre) => claveSubcategoria(nombre) === claveSubcategoria(sugerencia))
  );
  const subcategoriaElegida = existentes.find((nombre) => claveSubcategoria(nombre) === claveSubcategoria(subcategoria)) ?? subcategoria;
  const [precioOferta, setPrecioOferta] = useState(producto?.precioOferta?.toString() ?? '');
  const [variantes, setVariantes] = useState(producto?.variantes ?? []);
  const [price, setPrice] = useState(producto?.price?.toString() || '0');
  const [stock, setStock] = useState(producto?.stock?.toString() || '0');
  const [instagramUrl, setInstagramUrl] = useState(producto?.instagram_url || '');
  const [imagenes, setImagenes] = useState<string[]>(producto?.images || []);
  const [subidas, setSubidas] = useState<EstadoSubida[]>([]);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState('');
  const [dragOver, setDragOver] = useState(false);
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);
  const [editandoEncuadre, setEditandoEncuadre] = useState<number | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const vistasSubidas = useRef(new Map<string, string>());
  const subidasAbortables = useRef(new Map<string, AbortController>());

  const subiendo = subidas.some((s) => s.estado === 'preparando' || s.estado === 'subiendo');
  const totalPendientes = imagenes.length + subidas.filter((s) => s.estado !== 'error').length;
  const alLimite = totalPendientes >= MAX_PRODUCT_IMAGES;

  useEffect(() => {
    if (creandoCategoria) referenciaCategoria.current?.focus();
  }, [creandoCategoria]);

  useEffect(() => {
    const vistas = vistasSubidas.current;
    const controladores = subidasAbortables.current;
    return () => {
      for (const url of vistas.values()) URL.revokeObjectURL(url);
      for (const controller of controladores.values()) controller.abort();
      vistas.clear();
      controladores.clear();
    };
  }, []);

  function liberarSubida(id: string) {
    const vista = vistasSubidas.current.get(id);
    if (vista) URL.revokeObjectURL(vista);
    vistasSubidas.current.delete(id);
    subidasAbortables.current.delete(id);
  }

  async function subirArchivo(file: File): Promise<void> {
    const id = crypto.randomUUID();
    const errValidacion = archivoValido(file);
    if (errValidacion) {
      setSubidas((prev) => [...prev, { id, nombre: file.name, estado: 'error', error: errValidacion }]);
      return;
    }
    const vistaPrevia = URL.createObjectURL(file);
    const controller = new AbortController();
    vistasSubidas.current.set(id, vistaPrevia);
    subidasAbortables.current.set(id, controller);
    setSubidas((prev) => [...prev, { id, nombre: file.name, vistaPrevia, estado: 'preparando' }]);
    try {
      const imagen = await prepararArchivoDiseno(file);
      if (controller.signal.aborted) return;
      setSubidas((prev) => prev.map((s) => s.id === id ? { ...s, estado: 'subiendo' } : s));
      const res = await adminFetch('/api/upload', {
        method: 'POST',
        headers: { 'Content-Type': imagen.type || (file.name.toLowerCase().endsWith('.heif') ? 'image/heif' : 'image/heic') },
        body: imagen,
        signal: controller.signal
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || typeof data?.url !== 'string') throw new Error(data?.error || 'No pudimos subir la imagen.');
      if (controller.signal.aborted) return;
      setImagenes((prev) => [...prev, data.url]);
      setSubidas((prev) => prev.filter((s) => s.id !== id));
      liberarSubida(id);
    } catch (err: unknown) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      const message = err instanceof Error ? err.message : 'Error al subir la imagen';
      setSubidas((prev) => prev.map((s) => (s.id === id ? { ...s, estado: 'error', error: message } : s)));
    } finally {
      subidasAbortables.current.delete(id);
    }
  }

  function procesarArchivos(files: FileList | File[]) {
    const arr = Array.from(files);
    if (!arr.length) return;
    const espacioDisponible = MAX_PRODUCT_IMAGES - totalPendientes;
    if (espacioDisponible <= 0) {
      setError(`Máximo ${MAX_PRODUCT_IMAGES} imágenes por producto.`);
      return;
    }
    arr.slice(0, espacioDisponible).forEach((file) => subirArchivo(file));
    if (arr.length > espacioDisponible) {
      setError(`Solo se agregaron ${espacioDisponible} imagen(es); máximo ${MAX_PRODUCT_IMAGES} por producto.`);
    } else {
      setError('');
    }
  }

  function handleInputChange(e: React.ChangeEvent<HTMLInputElement>) {
    if (e.target.files?.length) procesarArchivos(e.target.files);
    e.target.value = '';
  }

  function handleDrop(e: React.DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setDragOver(false);
    if (e.dataTransfer.files?.length) procesarArchivos(e.dataTransfer.files);
  }

  function handleQuitarImagen(index: number) {
    setImagenes((prev) => prev.filter((_, i) => i !== index));
  }

  function handleGuardarEncuadre(urlNueva: string) {
    if (editandoEncuadre === null) return;
    setImagenes((prev) => prev.map((u, i) => (i === editandoEncuadre ? urlNueva : u)));
    setEditandoEncuadre(null);
  }

  async function handleRecortar(archivo: Blob) {
    if (editandoEncuadre === null) return;
    const res = await adminFetch('/api/upload', {
      method: 'POST',
      headers: { 'Content-Type': archivo.type || 'image/webp' },
      body: archivo
    });
    const data = await res.json().catch(() => null);
    if (!res.ok || typeof data?.url !== 'string') throw new Error(data?.error || 'No pudimos subir el recorte.');
    handleGuardarEncuadre(data.url);
  }

  function quitarSubida(id: string) {
    subidasAbortables.current.get(id)?.abort();
    liberarSubida(id);
    setSubidas((prev) => prev.filter((s) => s.id !== id));
  }

  function moverImagen(index: number, dir: -1 | 1) {
    const nuevoIndex = index + dir;
    if (nuevoIndex < 0 || nuevoIndex >= imagenes.length) return;
    setImagenes((prev) => {
      const copia = [...prev];
      [copia[index], copia[nuevoIndex]] = [copia[nuevoIndex], copia[index]];
      return copia;
    });
  }

  function handleDragStart(i: number) {
    setDragIndex(i);
  }
  function handleDragOver(e: React.DragEvent<HTMLDivElement>, i: number) {
    e.preventDefault();
    if (dragIndex === null || dragIndex === i) return;
    setDragOverIndex(i);
  }
  function handleDropReorder(i: number) {
    if (dragIndex === null || dragIndex === i) return;
    setImagenes((prev) => {
      const copia = [...prev];
      const [movido] = copia.splice(dragIndex, 1);
      copia.splice(i, 0, movido);
      return copia;
    });
    setDragIndex(null);
    setDragOverIndex(null);
  }
  function handleDragEnd() {
    setDragIndex(null);
    setDragOverIndex(null);
  }

  function editarVariante(id: string, cambios: Partial<Omit<Variante, 'id'>>) {
    setVariantes((prev) => prev.map((variante) => variante.id === id ? { ...variante, ...cambios } : variante));
  }

  function alternarCreacionCategoria() {
    if (creandoCategoria) {
      setNuevaCategoria(null);
      setSubcategoria(subcategoriaAnterior.current?.seleccionada ?? '');
      setNuevaSubcategoria(subcategoriaAnterior.current?.nueva ?? null);
      subcategoriaAnterior.current = null;
    } else {
      subcategoriaAnterior.current = { seleccionada: subcategoria, nueva: nuevaSubcategoria };
      setNuevaCategoria('');
      setSubcategoria('');
      setNuevaSubcategoria(null);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    if (!name.trim() || !categoriaFinal.trim()) {
      setError('El nombre y la categoría son obligatorios.');
      return;
    }
    if (errorCategoria) {
      referenciaCategoria.current?.focus();
      return;
    }
    if (subiendo) {
      setError('Espera que terminen de subir las imágenes.');
      return;
    }
    const nombreSubcategoria = (nuevaSubcategoria ?? subcategoriaElegida).trim().replace(/\s+/g, ' ');
    if (nuevaSubcategoria !== null && !nombreSubcategoria) {
      setError('Escribe el nombre de la nueva subcategoría.');
      return;
    }
    setGuardando(true);
    try {
      const body = {
        name: name.trim(),
        description,
        category: categoriaFinal.trim(),
        lineaCategoria: nuevaCategoria !== null || linea !== lineaInicial || categoriaFinal !== producto?.category ? linea : undefined,
        seccionesAdicionales: Object.fromEntries(Object.entries(seccionesAdicionales).filter(([seccion]) => seccion !== linea)),
        subcategoria: [...existentes, ...sugeridas].find((nombre) => claveSubcategoria(nombre) === claveSubcategoria(nombreSubcategoria)) ?? nombreSubcategoria,
        ordenCatalogo: posicion === '' ? null : Number(posicion),
        price: Number(price),
        stock: variantes.length ? 0 : Number(stock),
        precioOferta: precioOferta === '' ? null : Number(precioOferta),
        variantes,
        version: producto?.updated_at,
        instagram_url: instagramUrl,
        image_url: imagenes[0] || '',
        images: imagenes
      };
      const url = esEdicion ? `/api/productos/${producto!.id}` : '/api/productos';
      const method = esEdicion ? 'PUT' : 'POST';
      const res = await adminFetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Error al guardar el producto');
      onGuardado();
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Error al guardar el producto';
      setError(message);
    } finally {
      setGuardando(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 p-2 sm:items-center sm:p-6">
      <form
        onSubmit={handleSubmit}
        onInvalidCapture={event => {
          const panel = (event.target as HTMLElement).closest('details');
          if (panel) panel.open = true;
        }}
        className="flex max-h-[calc(100dvh-1rem)] w-full max-w-2xl min-w-0 flex-col overflow-hidden rounded-2xl bg-white text-verde-noche shadow-xl sm:max-h-[calc(100dvh-3rem)]"
      >
        <header className="shrink-0 border-b border-verde-noche/10 px-4 py-3.5 sm:px-6">
          <h2 className="font-display text-xl">{esEdicion ? 'Editar producto' : 'Nuevo producto'}</h2>
        </header>
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain bg-[#f7f7f2] px-4 py-4 sm:px-6">
          <section aria-label="Datos del producto" className="grid min-w-0 gap-3 rounded-xl border border-verde-noche/15 bg-white p-3 sm:p-4">
            <label className="grid min-w-0 gap-1.5 text-sm font-medium">Nombre
              <input value={name} onChange={e => setName(e.target.value)} required
                className="min-h-11 min-w-0 rounded-lg border border-verde-noche/20 px-3 text-sm" />
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="grid gap-1 text-sm font-medium">
                Precio normal (CLP)
                <input type="text" inputMode="numeric" pattern="[0-9]+" maxLength={10} required value={price} onChange={(event) => setPrice(event.target.value)}
                  className="min-h-11 min-w-0 rounded-lg border border-verde-noche/20 px-3" />
              </label>
              <label className="grid gap-1 text-sm font-medium">
                Precio oferta (CLP)
                <input type="text" inputMode="numeric" pattern="[0-9]+" maxLength={10} value={precioOferta}
                  onChange={(event) => setPrecioOferta(event.target.value)} placeholder="Sin oferta"
                  className="min-h-11 min-w-0 rounded-lg border border-verde-noche/20 px-3" />
              </label>
            </div>
            <label className="grid min-w-0 gap-1.5 text-sm font-medium">Descripción
              <textarea value={description} onChange={e => setDescription(e.target.value)} rows={2}
                className="min-w-0 resize-y rounded-lg border border-verde-noche/20 px-3 py-2 text-sm" />
            </label>
          </section>

          <section aria-label="Clasificación del producto" className="grid min-w-0 gap-3 rounded-xl border border-verde-noche/15 bg-white p-3 sm:p-4">
            <h3 className="text-sm font-semibold">Clasificación</h3>
            <div className="grid items-end gap-3 sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
              <label className="grid min-w-0 gap-1.5 text-sm font-medium">Sección del producto
                <select value={linea} onChange={event => {
                  setLinea(event.target.value as Linea);
                  setCategory('');
                  setSubcategoria('');
                  setNuevaSubcategoria(null);
                  subcategoriaAnterior.current = null;
                }} className="min-h-11 min-w-0 rounded-lg border border-verde-noche/20 bg-white px-3">
                  {Object.entries(LINEAS).map(([id, seccion]) => <option key={id} value={id}>{seccion.nombre}</option>)}
                </select>
              </label>
              <div className="grid min-w-0 gap-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label htmlFor={campoCategoriaId} className="text-sm font-medium">
                    {creandoCategoria ? 'Nombre de la nueva categoría' : 'Categoría'}
                  </label>
                  <button type="button" aria-expanded={creandoCategoria} onClick={alternarCreacionCategoria}
                    className="inline-flex min-h-8 items-center gap-1 text-xs font-semibold text-verde-oscuro hover:underline">
                    <AdminIcon name={creandoCategoria ? 'cerrar' : 'mas'} className="size-4" />
                    {creandoCategoria ? 'Cancelar nueva categoría' : 'Nueva categoría'}
                  </button>
                </div>
                {creandoCategoria ? (
                  <div className="grid min-w-0 gap-2 rounded-lg border border-verde/30 bg-sage/15 p-3">
                    <input id={campoCategoriaId} ref={referenciaCategoria} value={nuevaCategoria} onChange={event => {
                      const nombre = event.target.value;
                      if (claveSubcategoria(nombre) !== claveSubcategoria(nuevaCategoria)) {
                        setSubcategoria('');
                        setNuevaSubcategoria(null);
                      }
                      setNuevaCategoria(nombre);
                    }} placeholder="Ej. Canastas" maxLength={80} required aria-invalid={Boolean(errorCategoria)}
                      aria-describedby={ayudaCategoriaId} className="min-h-11 min-w-0 rounded-lg border border-verde-noche/20 bg-white px-3 text-sm" />
                    <p id={ayudaCategoriaId} aria-live="polite" className={errorCategoria ? 'text-xs text-red-700' : 'text-xs text-verde-noche/80'}>
                      {errorCategoria || (categoriaExistente
                        ? `Se usará la categoría existente «${categoriaExistente}» de ${LINEAS[linea].nombre}.`
                        : `La categoría se creará en ${LINEAS[linea].nombre} cuando guardes el producto.`)}
                    </p>
                  </div>
                ) : (
                  <select id={campoCategoriaId} value={category} required onChange={event => {
                    setCategory(event.target.value);
                    setSubcategoria('');
                    setNuevaSubcategoria(null);
                  }} className="min-h-11 min-w-0 rounded-lg border border-verde-noche/20 bg-white px-3 text-sm">
                    <option value="">Elige una categoría</option>
                    {category && !grupos.includes(category) && <option value={category}>{categoriaAnterior || nombreCategoria(category)} · Categoría actual</option>}
                    {grupos.map(grupo => <option key={grupo} value={grupo}>{grupo}</option>)}
                  </select>
                )}
              </div>
            </div>
            <div className="grid gap-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label htmlFor={`${campoCategoriaId}-subcategoria`} className="text-sm font-medium">Subcategoría (opcional)</label>
                {categoriaFinal && <button type="button" aria-expanded={nuevaSubcategoria !== null}
                  onClick={() => setNuevaSubcategoria(nuevaSubcategoria === null ? '' : null)}
                  className="inline-flex min-h-8 items-center gap-1 text-xs font-semibold text-verde-oscuro hover:underline">
                  <AdminIcon name={nuevaSubcategoria === null ? 'mas' : 'cerrar'} className="size-4" />
                  {nuevaSubcategoria === null ? 'Nueva subcategoría' : 'Cancelar nueva subcategoría'}
                </button>}
              </div>
              <select value={subcategoriaElegida} disabled={!categoriaFinal}
                id={`${campoCategoriaId}-subcategoria`}
                onChange={(event) => { setSubcategoria(event.target.value); setNuevaSubcategoria(null); }}
                className="min-h-11 min-w-0 rounded-lg border border-verde-noche/20 bg-white px-3 text-sm disabled:bg-verde-noche/5">
                <option value="">{categoriaFinal ? 'Sin subcategoría' : 'Elige primero una categoría'}</option>
                {existentes.length > 0 && <optgroup label="Ya creadas">
                  {existentes.map((opcion) => <option key={opcion} value={opcion}>{opcion}</option>)}
                </optgroup>}
                {sugeridas.length > 0 && <optgroup label="Sugeridas">
                  {sugeridas.map((opcion) => <option key={opcion} value={opcion}>{opcion}</option>)}
                </optgroup>}
              </select>
              {nuevaSubcategoria !== null && <label className="grid gap-1 text-sm">
                Nombre de la nueva subcategoría
                <input value={nuevaSubcategoria} onChange={(event) => setNuevaSubcategoria(event.target.value)} maxLength={80} required
                  className="min-h-11 rounded-lg border border-verde-noche/20 px-3" />
              </label>}
            </div>
            {linea === 'remate' && categoriaFinal && (categoriaFinal !== producto?.category || linea !== lineaInicial) && (
              <p className="mb-3 text-xs text-verde-noche/75">Esta categoría asigna el producto a {LINEAS.remate.nombre} al guardar.</p>
            )}
            <details className="rounded-lg border border-verde-noche/15 px-3 py-2">
              <summary className="cursor-pointer text-sm font-semibold">Secciones adicionales</summary>
              <p className="my-2 text-xs text-verde-noche/75">Selecciona una categoría para mostrar este producto en otra sección. El precio y el stock se comparten.</p>
              <div className="grid gap-3 sm:grid-cols-2">
                {(Object.keys(LINEAS) as Linea[]).filter(seccion => seccion !== linea).map(seccion => {
                  const asignacion = seccionesAdicionales[seccion];
                  const categorias = categoriasDeLinea(seccion, productos);
                  const sugerencias = asignacion && SUBCATEGORIAS_SUGERIDAS[asignacion.categoria];
                  const opciones = asignacion?.categoria
                    ? nombresSubcategorias([
                      ...productos.filter(p => productoEnLinea(p, seccion) &&
                        claveSubcategoria(grupoProducto(p, seccion)) === claveSubcategoria(asignacion.categoria))
                        .map(p => subcategoriaProducto(p, seccion)),
                      ...(Array.isArray(sugerencias) ? sugerencias : []),
                      asignacion.subcategoria
                    ])
                    : [];
                  return (
                    <div key={seccion} className="grid min-w-0 content-start gap-2">
                      <label className="grid gap-1 text-sm font-medium">Categoría en {LINEAS[seccion].nombre}
                        <select value={asignacion?.categoria ?? ''} onChange={event => {
                          const categoria = event.target.value;
                          setSeccionesAdicionales(prev => ({ ...prev, [seccion]: categoria ? { categoria, subcategoria: '' } : undefined }));
                        }} className="min-h-11 min-w-0 rounded-lg border border-verde-noche/20 bg-white px-3 text-sm">
                          <option value="">No mostrar</option>
                          {asignacion && !categorias.includes(asignacion.categoria) && <option>{asignacion.categoria}</option>}
                          {categorias.map(grupo => <option key={grupo}>{grupo}</option>)}
                        </select>
                      </label>
                      {asignacion && opciones.length > 0 && (
                        <label className="grid gap-1 text-sm font-medium">Subcategoría en {LINEAS[seccion].nombre}
                          <select value={asignacion.subcategoria} onChange={event => {
                            const subcategoria = event.target.value;
                            setSeccionesAdicionales(prev => ({ ...prev, [seccion]: { ...asignacion, subcategoria } }));
                          }} className="min-h-11 min-w-0 rounded-lg border border-verde-noche/20 bg-white px-3 text-sm">
                            <option value="">Sin subcategoría</option>
                            {opciones.map(opcion => <option key={opcion}>{opcion}</option>)}
                          </select>
                        </label>
                      )}
                    </div>
                  );
                })}
              </div>
            </details>
          </section>

          <details className="group rounded-xl border border-verde-noche/15 bg-white">
            <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 px-4 py-2 text-sm font-semibold [&::-webkit-details-marker]:hidden">
              Fotos
              <span className="flex items-center gap-2 text-xs font-medium text-verde-noche/75">
                {imagenes.length} / {MAX_PRODUCT_IMAGES}<AdminIcon name="abajo" className="size-4 group-open:rotate-180" />
              </span>
            </summary>
            <div className="min-w-0 border-t border-verde-noche/10 p-4">
              <div
                onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
                onDragLeave={() => setDragOver(false)}
                onDrop={handleDrop}
                className={`border-2 border-dashed rounded-lg p-4 text-center transition-colors mb-3 ${
                  dragOver ? 'border-verde bg-verde/5' : 'border-verde-noche/20 hover:border-verde-noche/40'
                } ${alLimite || subiendo ? 'opacity-50 pointer-events-none' : ''}`}
              >
                <button type="button" disabled={alLimite || subiendo} onClick={() => inputRef.current?.click()}
                  className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-verde-noche/20 bg-white px-3 text-sm font-semibold hover:bg-crema/60">
                  <AdminIcon name="subir" /> {alLimite ? 'Límite de imágenes alcanzado' : 'Subir imágenes'}
                </button>
                <p className="mt-2 text-xs text-verde-noche/70">Arrastra fotos aquí o selecciónalas. JPG, PNG, WebP y AVIF hasta 25 MB. HEIC hasta 4 MB.</p>
                <input
                  ref={inputRef}
                  type="file"
                  accept={ACCEPT}
                  multiple
                  onChange={handleInputChange}
                  className="hidden"
                />
              </div>

              {imagenes.length > 0 && (
                <p className="mb-2 text-xs text-verde-noche/70">La primera foto es la portada. Arrastra para cambiar el orden.</p>
              )}

              <div className="mb-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
                {imagenes.map((url, i) => {
                  const { url: urlLimpia, encuadre } = parsearEncuadre(url);
                  return (
                    <div
                      key={`${url}-${i}`}
                      draggable
                      onDragStart={() => handleDragStart(i)}
                      onDragOver={(e) => handleDragOver(e, i)}
                      onDrop={() => handleDropReorder(i)}
                      onDragEnd={handleDragEnd}
                      className={`min-w-0 overflow-hidden rounded-lg border border-verde-noche/15 ${dragOverIndex === i && dragIndex !== null ? 'ring-2 ring-verde-oscuro' : ''}`}
                    >
                      <div className="relative aspect-square overflow-hidden bg-crema">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={urlLimpia} alt="" className="h-full w-full pointer-events-none" style={estilosEncuadre(encuadre)} />
                        {i === 0 && <span className="absolute left-1 top-1 rounded bg-verde-noche px-1.5 py-1 text-[10px] font-semibold text-white">Portada</span>}
                        {encuadre && <span title="Encuadre aplicado" className="absolute right-1 top-1 rounded bg-verde-noche p-1 text-white"><AdminIcon name="encuadrar" className="size-4" /></span>}
                      </div>
                      <div className="flex justify-between bg-white">
                        <button type="button" onClick={() => moverImagen(i, -1)} disabled={i === 0}
                          aria-label={`Mover foto ${i + 1} a la izquierda`} className="grid min-h-11 min-w-0 flex-1 place-items-center hover:bg-crema/60 disabled:opacity-30">
                          <AdminIcon name="izquierda" />
                        </button>
                        <button type="button" onClick={() => moverImagen(i, 1)} disabled={i === imagenes.length - 1}
                          aria-label={`Mover foto ${i + 1} a la derecha`} className="grid min-h-11 min-w-0 flex-1 place-items-center hover:bg-crema/60 disabled:opacity-30">
                          <AdminIcon name="derecha" />
                        </button>
                        <button type="button" onClick={() => setEditandoEncuadre(i)}
                          aria-label={`Encuadrar foto ${i + 1}`} title="Encuadrar" className="grid min-h-11 min-w-0 flex-1 place-items-center hover:bg-crema/60">
                          <AdminIcon name="encuadrar" />
                        </button>
                        <button type="button" onClick={() => handleQuitarImagen(i)}
                          aria-label={`Quitar foto ${i + 1}`} title="Quitar foto" className="grid min-h-11 min-w-0 flex-1 place-items-center text-red-800 hover:bg-red-100">
                          <AdminIcon name="papelera" />
                        </button>
                      </div>
                    </div>
                  );
              })}

                {subidas.filter((s) => s.estado === 'preparando' || s.estado === 'subiendo').map((s) => (
                  <div key={s.id} className="relative aspect-square w-full overflow-hidden rounded-lg border border-verde-noche/15 bg-crema">
                    {s.vistaPrevia && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={s.vistaPrevia} alt="" className="h-full w-full object-cover opacity-45" />
                    )}
                    <div className="absolute inset-x-0 bottom-0 h-1 overflow-hidden bg-white/70">
                      <div className="h-full w-full animate-pulse bg-verde" />
                    </div>
                    <div className="absolute inset-0 grid place-content-center gap-1 bg-white/30 p-2 text-center backdrop-blur-[1px]">
                      <span className="mx-auto" role="status"><AdminIcon name="subir" /></span>
                      <span className="text-xs font-semibold">{s.estado === 'preparando' ? 'Preparando…' : 'Subiendo…'}</span>
                      <span className="max-w-full truncate text-[10px] text-verde-noche/65">{s.nombre}</span>
                    </div>
                    <button type="button" onClick={() => quitarSubida(s.id)}
                      className="absolute right-1 top-1 grid size-9 place-items-center rounded-lg bg-white/90 text-verde-noche hover:bg-white"
                      aria-label={`Cancelar subida de ${s.nombre ?? 'imagen'}`}>
                      <AdminIcon name="cerrar" />
                    </button>
                  </div>
                ))}

                {subidas.filter((s) => s.estado === 'error').map((s) => (
                  <div key={s.id} className="relative flex aspect-square w-full items-center justify-center overflow-hidden rounded-lg border border-red-200 bg-red-50 p-2 text-center">
                    {s.vistaPrevia && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={s.vistaPrevia} alt="" className="absolute inset-0 h-full w-full object-cover opacity-15" />
                    )}
                    <span className="relative text-[10px] leading-tight text-red-700">{s.error}</span>
                    <button
                      type="button"
                      onClick={() => quitarSubida(s.id)}
                      className="absolute right-1 top-1 grid size-9 place-items-center rounded-lg bg-white text-red-800 hover:bg-red-100"
                      aria-label="Quitar error"
                    ><AdminIcon name="cerrar" /></button>
                  </div>
                ))}
              </div>
            </div>
          </details>

          <details className="group rounded-xl border border-verde-noche/15 bg-white">
            <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 px-4 py-2 text-sm font-semibold [&::-webkit-details-marker]:hidden">
              Inventario
              <span className="flex items-center gap-2 text-xs font-medium text-verde-noche/75">
                {variantes.length ? `${variantes.length} ${variantes.length === 1 ? "variante" : "variantes"}` : `${stock} en stock`}<AdminIcon name="abajo" className="size-4 group-open:rotate-180" />
              </span>
            </summary>
            <div className="min-w-0 border-t border-verde-noche/10 p-4">
              <div className="min-w-0">
                {!variantes.length ? (
                  <label className="mb-2 grid max-w-40 gap-1 text-sm">
                    Stock general
                    <input type="number" min="0" max="1000000" step="1" required value={stock} onChange={(event) => setStock(event.target.value)}
                      className="min-h-10 min-w-0 rounded-lg border border-verde-noche/20 px-3" />
                  </label>
                ) : (
                  <>
                    <p className="mb-2 text-sm">Stock total: {variantes.reduce((total, v) => total + v.stock, 0)}</p>
                    <p className="mb-3 text-xs text-verde-noche/75">Completa el color, la talla o ambos. Cada variante tiene su propio stock.</p>
                    {variantes.map((variante, i) => (
                      <div key={variante.id} className="mb-2 grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_3.5rem] items-end gap-2 rounded border border-verde-noche/10 p-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_5rem_auto]">
                        <label className="grid gap-1 text-sm">Color {i + 1}
                          <input maxLength={40} value={variante.color ?? ''} placeholder="Ej. Negro"
                            onChange={(event) => editarVariante(variante.id, { color: event.target.value })}
                            className="min-h-10 min-w-0 rounded-lg border border-verde-noche/20 px-2" />
                        </label>
                        <label className="grid gap-1 text-sm">Talla {i + 1}
                          <input maxLength={40} value={variante.talla ?? ''} placeholder="Ej. M"
                            onChange={(event) => editarVariante(variante.id, { talla: event.target.value })}
                            className="min-h-10 min-w-0 rounded-lg border border-verde-noche/20 px-2" />
                        </label>
                        <label className="grid gap-1 text-sm">Stock
                          <input type="number" required min="0" max="1000000" step="1" value={variante.stock}
                            onChange={(event) => editarVariante(variante.id, { stock: Number(event.target.value) })}
                            className="min-h-10 min-w-0 rounded-lg border border-verde-noche/20 px-2" />
                        </label>
                        <button type="button" className="col-start-3 grid size-10 place-items-center justify-self-end rounded border border-red-200 text-red-700 sm:col-start-auto"
                          aria-label={`Quitar variante ${etiquetaVariante(variante) || i + 1}`}
                          onClick={() => {
                            if (variantes.length === 1) setStock(String(variante.stock));
                            setVariantes((prev) => prev.filter((v) => v.id !== variante.id));
                          }}>
                          <AdminIcon name="papelera" />
                        </button>
                      </div>
                    ))}
                  </>
                )}
                <button type="button" disabled={variantes.length >= 30}
                  onClick={() => setVariantes((prev) => [...prev, { id: crypto.randomUUID(), stock: prev.length ? 0 : Number(stock) }])}
                  className="inline-flex min-h-10 items-center gap-1 rounded-lg border border-verde-noche/20 px-3 text-sm font-semibold disabled:opacity-50">
                  <AdminIcon name="mas" /> Agregar variante
                </button>
              </div>
            </div>
          </details>

          <details className="group rounded-xl border border-verde-noche/15 bg-white">
            <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 px-4 py-2 text-sm font-semibold [&::-webkit-details-marker]:hidden">
              Opciones avanzadas
              <span className="flex items-center gap-2 text-xs font-medium text-verde-noche/75">
                <AdminIcon name="abajo" className="size-4 group-open:rotate-180" />
              </span>
            </summary>
            <div className="min-w-0 border-t border-verde-noche/10 p-4">
              <label className="mb-4 grid gap-1 text-sm font-medium">
                Posición en el catálogo
                <input type="text" inputMode="numeric" pattern="[0-9]+" maxLength={7} value={posicion}
                  onChange={(event) => setPosicion(event.target.value)} placeholder="Automática"
                  className="min-h-11 w-full max-w-40 rounded-lg border border-verde-noche/20 px-3" />
                <span className="text-xs font-normal text-verde-noche/75">Los números menores aparecen primero. Deja el campo vacío para usar la fecha de creación.</span>
              </label>
              <label className="grid gap-1 text-sm font-medium">Instagram (opcional)
                <input value={instagramUrl} onChange={e => setInstagramUrl(e.target.value)}
                  placeholder="https://instagram.com/..."
                  className="min-h-11 min-w-0 rounded-lg border border-verde-noche/20 px-3 text-sm" />
              </label>
            </div>
          </details>
        </div>

        <footer className="shrink-0 border-t border-verde-noche/10 bg-white px-4 py-3 sm:px-6">
          {error && <p role="alert" className="mb-2 text-sm text-red-700">{error}</p>}
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={onCancelar}
              className="inline-flex min-h-11 flex-1 items-center justify-center rounded-lg border border-verde-noche/20 px-4 text-sm font-semibold hover:bg-crema/30 sm:flex-none"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={guardando || subiendo}
              className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-lg bg-verde-oscuro px-4 text-sm font-semibold text-white hover:bg-verde-noche disabled:opacity-60 sm:flex-none"
            >
              <AdminIcon name="guardar" /> {guardando ? 'Guardando…' : subiendo ? 'Subiendo fotos…' : 'Guardar'}
            </button>
          </div>
        </footer>
      </form>

      {editandoEncuadre !== null && imagenes[editandoEncuadre] && (
        <EncuadreEditor
          key={imagenes[editandoEncuadre]}
          url={imagenes[editandoEncuadre]}
          onCancelar={() => setEditandoEncuadre(null)}
          onGuardarEncuadre={handleGuardarEncuadre}
          onRecortar={handleRecortar}
        />
      )}
    </div>
  );
}
