import { adminFetch } from './adminFetch';

export async function solicitarDiseno(url: string, opciones: RequestInit, accion: string) {
  let respuesta: Response;
  try {
    respuesta = await adminFetch(url, { ...opciones, signal: AbortSignal.timeout(30_000) });
  } catch {
    throw new Error(`No se pudo conectar para ${accion}. Revisa tu conexión y vuelve a guardar.`);
  }
  const data = await respuesta.json().catch(() => null);
  if (!respuesta.ok || !data) {
    if (respuesta.status === 401) throw new Error('Tu sesión expiró. Vuelve a iniciar sesión para guardar el diseño.');
    if (respuesta.status === 413) throw new Error('La imagen supera el tamaño permitido. Usa un archivo más liviano.');
    throw new Error(data?.error || `No se pudo ${accion}. Vuelve a intentarlo.`);
  }
  return data;
}
