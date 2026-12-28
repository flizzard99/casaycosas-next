export type HistoriaBiblia = {
  titulo: string;
  relato: string;
  imagenes: string[];
};

export const MAX_HISTORIAS_BIBLIA = 15;
export const MAX_IMAGENES_HISTORIA = 15;

export function normalizarHistoriasBiblia(valor: unknown): HistoriaBiblia[] | undefined {
  if (!Array.isArray(valor)) return undefined;
  return valor.flatMap((item: unknown) => {
    if (!item || typeof item !== 'object') return [];
    const historia = item as Record<string, unknown>;
    const fotos = Array.isArray(historia.imagenes)
      ? historia.imagenes
      : [historia.antes, historia.despues];
    const imagenes = fotos
      .filter((url): url is string => typeof url === 'string' && url.length > 0)
      .slice(0, MAX_IMAGENES_HISTORIA);
    return [{
      titulo: typeof historia.titulo === 'string' ? historia.titulo : '',
      relato: typeof historia.relato === 'string' ? historia.relato : '',
      imagenes
    }];
  });
}
