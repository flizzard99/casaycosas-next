export const ENVIO_CHILE = { servicio: 'Blue Express', precio: 4000 };
export const TRANSFERENCIA_RESERVA_HORAS = 2;
export const MARGEN_CONFIRMACION_TARJETA_MINUTOS = 5;

export type MetodoPago = 'tarjeta' | 'transferencia';

export const MAX_NOMBRE_PERSONALIZADO = 60;
export type ItemCompra = { id: number; qty: number; varianteId?: string; nombrePersonalizado?: string };

export function normalizarNombrePersonalizado(valor: unknown) {
  if (typeof valor !== 'string' || valor.length > MAX_NOMBRE_PERSONALIZADO ||
      !/^[\p{L}\p{M} '\u2019.\-]+$/u.test(valor) || !/\p{L}/u.test(valor)) return undefined;
  return valor.normalize('NFC').trim().replace(/ +/g, ' ');
}

export function claveArticulo({ id, varianteId, nombrePersonalizado }: Omit<ItemCompra, 'qty'>) {
  return JSON.stringify([id, varianteId ?? '', nombrePersonalizado ?? '']);
}

export type DatosTransferencia = {
  titular: string;
  rut: string;
  banco: string;
  tipoCuenta: string;
  numeroCuenta: string;
  correo?: string;
};

export const CAMPOS_TRANSFERENCIA = [
  { clave: 'titular', etiqueta: 'Titular', maxLength: 120 },
  { clave: 'rut', etiqueta: 'RUT', maxLength: 16 },
  { clave: 'banco', etiqueta: 'Banco', maxLength: 80 },
  { clave: 'tipoCuenta', etiqueta: 'Tipo de cuenta', maxLength: 50 },
  { clave: 'numeroCuenta', etiqueta: 'Número de cuenta', maxLength: 30 },
  { clave: 'correo', etiqueta: 'Correo para comprobantes', maxLength: 200 }
] as const;

export function formatearRut(valor: string) {
  const limpio = valor.toUpperCase().replace(/[^0-9K]/g, '');
  const digitoK = limpio.endsWith('K');
  const rut = limpio.replace(/K/g, '').slice(0, digitoK ? 8 : 9) + (digitoK ? 'K' : '');
  if (rut.length < 2) return rut;
  const cuerpo = rut.slice(0, -1).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${cuerpo}-${rut.at(-1)}`;
}

export function normalizarRut(valor: unknown): string | null {
  if (typeof valor !== 'string' || valor.length > 16) return null;
  const coincidencia = /^(\d{1,8})([0-9K])$/.exec(valor.replace(/[.\s-]/g, '').toUpperCase());
  if (!coincidencia || Number(coincidencia[1]) === 0) return null;
  const [, cuerpo, digito] = coincidencia;
  const suma = [...cuerpo].reverse().reduce((total, numero, i) => total + Number(numero) * (2 + i % 6), 0);
  const esperado = (11 - suma % 11) % 11;
  if (digito !== (esperado === 10 ? 'K' : String(esperado))) return null;
  return formatearRut(`${Number(cuerpo)}${digito}`);
}

export function rutaSeguimiento(codigo: string | number, referencia?: string | null) {
  return `/mi-pedido/${encodeURIComponent(String(codigo))}${referencia ? `?ref=${encodeURIComponent(referencia)}` : ''}`;
}

export function retornoMercadoPago(parametros: Record<string, string | string[] | undefined>) {
  const pagoId = [parametros.payment_id, parametros.collection_id]
    .find((valor): valor is string => typeof valor === 'string' && /^\d{1,30}$/.test(valor));
  const resultado = parametros.mp_result;
  const estado = parametros.status ?? parametros.collection_status;
  const regreso = Boolean(pagoId || resultado === 'success' || resultado === 'pending' || resultado === 'failure' ||
    estado === 'approved' || estado === 'pending' || estado === 'in_process' || estado === 'rejected');
  return { regreso, pagoId };
}
