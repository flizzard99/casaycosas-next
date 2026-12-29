export const formatoCLP = new Intl.NumberFormat('es-CL', {
  style: 'currency', currency: 'CLP', maximumFractionDigits: 0
});

export function precioActual(producto: { price: number; precioOferta?: number | null }) {
  const oferta = producto.precioOferta;
  return oferta && oferta > 0 && oferta < producto.price ? oferta : producto.price;
}

export function precioComprable(precio: unknown): boolean {
  return typeof precio === 'number' && Number.isInteger(precio) && precio > 0;
}

export function esOferta(producto: { price: number; precioOferta?: number | null; remate?: boolean }) {
  return !producto.remate && precioActual(producto) < producto.price;
}

export function soloDigitosPrecio(valor: string) {
  return valor.replace(/\D/g, '').slice(0, 10).replace(/^0+(?=\d)/, '');
}

export function formatearMilesPrecio(digitos: string) {
  return digitos.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

const UNIDADES = ['cero', 'uno', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho', 'nueve', 'diez',
  'once', 'doce', 'trece', 'catorce', 'quince', 'dieciséis', 'diecisiete', 'dieciocho', 'diecinueve', 'veinte'];
const VEINTI = ['', 'veintiuno', 'veintidós', 'veintitrés', 'veinticuatro', 'veinticinco', 'veintiséis', 'veintisiete', 'veintiocho', 'veintinueve'];
const DECENAS = ['', '', 'veinte', 'treinta', 'cuarenta', 'cincuenta', 'sesenta', 'setenta', 'ochenta', 'noventa'];
const CENTENAS = ['', 'ciento', 'doscientos', 'trescientos', 'cuatrocientos', 'quinientos', 'seiscientos', 'setecientos', 'ochocientos', 'novecientos'];

function menorDeMil(n: number): string {
  const centenas = Math.floor(n / 100);
  const resto = n % 100;
  const partes: string[] = [];
  if (centenas) partes.push(n === 100 ? 'cien' : CENTENAS[centenas]);
  if (resto && resto <= 20) partes.push(UNIDADES[resto]);
  else if (resto > 20 && resto < 30) partes.push(VEINTI[resto - 20]);
  else if (resto >= 30) {
    const unidad = resto % 10;
    partes.push(unidad ? `${DECENAS[Math.floor(resto / 10)]} y ${UNIDADES[unidad]}` : DECENAS[Math.floor(resto / 10)]);
  }
  return partes.join(' ');
}

export function precioEnPalabras(monto: number): string {
  if (!Number.isSafeInteger(monto) || monto < 0) return '';
  if (monto === 0) return 'cero pesos';
  const millones = Math.floor(monto / 1_000_000);
  const miles = Math.floor((monto % 1_000_000) / 1000);
  const unidades = monto % 1000;
  const partes: string[] = [];
  if (millones) partes.push(millones === 1 ? 'un millón' : `${menorDeMil(millones).replace(/uno$/, 'ún')} millones`);
  if (miles) partes.push(miles === 1 ? 'mil' : `${menorDeMil(miles).replace(/uno$/, 'ún')} mil`);
  if (unidades) partes.push(menorDeMil(unidades));
  const texto = partes.join(' ');
  const sufijo = monto % 1_000_000 === 0 ? 'de pesos' : 'pesos';
  return `${texto.charAt(0).toUpperCase()}${texto.slice(1)} ${sufijo}`;
}