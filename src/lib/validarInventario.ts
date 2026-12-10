import { categoriaDefinida, errorNombreCategoria, LINEAS, normalizarBusqueda, type Linea } from './lineas';
import type { SeccionesAdicionales, Variante } from './types';

export const esVarianteId = (id: unknown): id is string =>
  typeof id === 'string' && /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(id);

const entero = (valor: unknown, maximo: number): valor is number =>
  typeof valor === 'number' && Number.isInteger(valor) && valor >= 0 && valor <= maximo;

const textoOpcional = (valor: unknown) => valor === undefined || (typeof valor === 'string' && valor.trim().length <= 40);

export function validarInventario(data: Record<string, unknown>) {
  if (data.lineaCategoria !== undefined) {
    if (typeof data.lineaCategoria !== 'string' || !Object.hasOwn(LINEAS, data.lineaCategoria) ||
      typeof data.category !== 'string') return 'Selecciona la sección de la categoría.';
    const nombre = data.category.trim().replace(/\s+/g, ' ');
    const error = errorNombreCategoria(nombre, data.lineaCategoria as Linea);
    if (error) return error;
    data.category = categoriaDefinida(nombre)?.grupo ?? nombre;
  }
  if (data.seccionesAdicionales !== undefined) {
    const entradas = data.seccionesAdicionales;
    if (!entradas || typeof entradas !== 'object' || Array.isArray(entradas)) return 'Revisa las secciones adicionales.';
    const secciones: SeccionesAdicionales = {};
    for (const [linea, grupo] of Object.entries(entradas)) {
      if (!Object.hasOwn(LINEAS, linea) || linea === data.lineaCategoria ||
        !grupo || typeof grupo.categoria !== 'string' || typeof grupo.subcategoria !== 'string' || grupo.subcategoria.trim().length > 80) {
        return 'Revisa las categorías y subcategorías de las secciones adicionales.';
      }
      const categoria = grupo.categoria.trim().replace(/\s+/g, ' ');
      const error = errorNombreCategoria(categoria, linea as Linea);
      if (error) return error;
      secciones[linea as Linea] = { categoria: categoriaDefinida(categoria)?.grupo ?? categoria, subcategoria: grupo.subcategoria.trim() };
    }
    data.seccionesAdicionales = secciones;
  }
  const precio = data.price ?? 0;
  const oferta = data.precioOferta;
  if (!entero(precio, 2147483647)) return 'El precio normal debe ser un entero válido en CLP.';
  if (oferta != null && (!entero(oferta, 2147483647) || oferta === 0 || oferta >= precio)) {
    return 'El precio de oferta debe ser mayor que cero y menor que el precio normal.';
  }
  if (!entero(data.stock ?? 0, 1000000)) return 'Ingresa un stock válido.';
  if (data.subcategoria !== undefined && (typeof data.subcategoria !== 'string' || data.subcategoria.trim().length > 80)) {
    return 'La subcategoría no puede superar 80 caracteres.';
  }
  if (typeof data.subcategoria === 'string') data.subcategoria = data.subcategoria.trim();
  if (data.ordenCatalogo != null && (!entero(data.ordenCatalogo, 1000000) || data.ordenCatalogo === 0)) {
    return 'La posición debe ser un entero entre 1 y 1.000.000.';
  }
  if (data.variantes !== undefined) {
    const variantes = data.variantes;
    if (!Array.isArray(variantes) || variantes.length > 30 ||
      variantes.some((v) => !esVarianteId(v?.id) || !textoOpcional(v.color) || !textoOpcional(v.talla) ||
        !(v.color?.trim() || v.talla?.trim()) || !entero(v.stock, 1000000))) {
      return 'Ingresa un color o una talla y el stock de cada variante (máximo 30 variantes).';
    }
    const opciones = variantes.map((v: Variante) => JSON.stringify([
      normalizarBusqueda(v.color ?? ''), normalizarBusqueda(v.talla ?? '')
    ]));
    if (new Set(variantes.map((v) => v.id)).size !== variantes.length ||
        new Set(opciones).size !== variantes.length) {
      return 'Cada variante debe tener un color, una talla o una combinación distinta.';
    }
    data.variantes = variantes.map(({ id, color, talla, stock }: Variante) => ({
      id, color: color?.trim() || undefined, talla: talla?.trim() || undefined, stock
    }));
  }
  return null;
}
