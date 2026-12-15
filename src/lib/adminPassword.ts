export const MIN_ADMIN_PASSWORD = 15;
export const MAX_ADMIN_PASSWORD = 128;

export type FinalidadCodigoAdmin = 'creacion' | 'recuperacion';

export function passwordAdminValida(valor: unknown): valor is string {
  if (typeof valor !== 'string' || valor.length > MAX_ADMIN_PASSWORD * 2 || !valor.trim()) return false;
  const longitud = [...valor].length;
  return longitud >= MIN_ADMIN_PASSWORD && longitud <= MAX_ADMIN_PASSWORD;
}
