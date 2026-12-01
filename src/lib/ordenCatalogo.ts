import type { Producto } from './types';

export function compararRecientes(a: Producto, b: Producto) {
  return Date.parse(b.created_at) - Date.parse(a.created_at) || b.id - a.id;
}

export function compararOrdenCatalogo(a: Producto, b: Producto) {
  return (a.ordenCatalogo ?? Infinity) - (b.ordenCatalogo ?? Infinity) || compararRecientes(a, b);
}
