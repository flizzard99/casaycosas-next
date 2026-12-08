'use client';

import { createContext, useContext, useEffect, useMemo, useState, ReactNode } from 'react';
import { precioComprable } from '@/lib/precios';
import { claveArticulo, type ItemCompra } from '@/lib/checkout';

export type CartItem = ItemCompra & {
  name: string;
  price: number;
  image_url: string;
  stock?: number;
};

type CartContextType = {
  items: CartItem[];
  addItem: (item: Omit<CartItem, 'qty'>, qty?: number) => void;
  removeItem: (item: Omit<ItemCompra, 'qty'>) => void;
  updateQty: (item: Omit<ItemCompra, 'qty'>, qty: number) => void;
  clear: () => void;
  total: number;
  count: number;
  isOpen: boolean;
  hydrated: boolean;
  open: () => void;
  close: () => void;
};

export function cantidadReservadaEnCarrito(items: CartItem[], articulo: Pick<CartItem, 'id' | 'varianteId'>) {
  return items.reduce((total, item) => item.id === articulo.id && item.varianteId === articulo.varianteId ? total + item.qty : total, 0);
}

export function articulosParaCompra(items: CartItem[]): ItemCompra[] {
  return items.map(({ id, qty, varianteId, nombrePersonalizado }) => ({ id, qty, varianteId, nombrePersonalizado }));
}

const CartContext = createContext<CartContextType | null>(null);
const STORAGE_KEY = 'casaycosas_cart';

export function CartProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<CartItem[]>([]);
  const [isOpen, setIsOpen] = useState(false);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const guardados = JSON.parse(raw);
        if (Array.isArray(guardados)) setItems(guardados.filter((item) => precioComprable(item?.price)));
      }
    } catch {
      // localStorage no disponible o corrupto
    }
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
    } catch {
      // si falla el guardado, no bloqueamos la UI
    }
  }, [items, hydrated]);

  function addItem(item: Omit<CartItem, 'qty'>, qty = 1) {
    if (!precioComprable(item.price)) return;
    setItems((prev) => {
      const clave = claveArticulo(item);
      const existente = prev.find((p) => claveArticulo(p) === clave);
      const disponible = Math.max(0, (item.stock ?? Infinity) - cantidadReservadaEnCarrito(prev, item));
      if (!disponible) return prev;
      if (existente) {
        const newQty = existente.qty + Math.min(qty, disponible);
        return prev.map((p) => (claveArticulo(p) === clave ? { ...p, ...item, qty: newQty } : p));
      }
      return [...prev, { ...item, qty: Math.min(qty, disponible) }];
    });
  }

  function removeItem(item: Omit<ItemCompra, 'qty'>) {
    setItems((prev) => prev.filter((p) => claveArticulo(p) !== claveArticulo(item)));
  }

  function updateQty(item: Omit<ItemCompra, 'qty'>, qty: number) {
    if (qty <= 0) return removeItem(item);
    setItems((prev) =>
      prev.map((p) => {
        if (claveArticulo(p) !== claveArticulo(item)) return p;
        const disponible = Math.max(0, (p.stock ?? Infinity) - cantidadReservadaEnCarrito(prev, p));
        const maxStock = p.qty + disponible;
        return { ...p, qty: Math.min(qty, maxStock) };
      })
    );
  }

  function clear() {
    setItems([]);
  }

  const total = useMemo(() => items.reduce((sum, i) => sum + i.price * i.qty, 0), [items]);
  const count = useMemo(() => items.reduce((sum, i) => sum + i.qty, 0), [items]);

  return (
    <CartContext.Provider
      value={{
        items,
        hydrated,
        addItem,
        removeItem,
        updateQty,
        clear,
        total,
        count,
        isOpen,
        open: () => setIsOpen(true),
        close: () => setIsOpen(false)
      }}
    >
      {children}
    </CartContext.Provider>
  );
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error('useCart debe usarse dentro de <CartProvider>');
  return ctx;
}
