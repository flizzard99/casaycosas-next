export const MIN_ADMIN_PASSWORD = 8;
export const MAX_ADMIN_PASSWORD = 128;

export const REQUISITOS_ADMIN_PASSWORD =
  `Usa entre ${MIN_ADMIN_PASSWORD} y ${MAX_ADMIN_PASSWORD} caracteres, con al menos una letra mayúscula, un número y un signo (como . , - o !).`;

export type FinalidadCodigoAdmin = 'creacion' | 'recuperacion';

export function passwordAdminValida(valor: unknown): valor is string {
  if (typeof valor !== 'string' || valor.length > MAX_ADMIN_PASSWORD * 2) return false;
  const longitud = [...valor].length;
  return longitud >= MIN_ADMIN_PASSWORD && longitud <= MAX_ADMIN_PASSWORD
    && /\p{Lu}/u.test(valor) && /\p{Nd}/u.test(valor) && /[\p{P}\p{S}]/u.test(valor);
}
