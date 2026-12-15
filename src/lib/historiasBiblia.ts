export type HistoriaBiblia = {
  titulo: string;
  relato: string;
  antes: string;
  despues: string;
};

export const MAX_HISTORIAS_BIBLIA = 6;

export const EJEMPLOS_BIBLIA: HistoriaBiblia[] = [
  {
    titulo: 'Una portada floral en lavanda',
    relato: 'Una cubierta marcada por el uso puede renovarse con una encuadernación en lavanda y detalles botánicos, conservando las páginas de la Biblia.',
    antes: '/biblias-personalizadas/antes-lavanda.webp',
    despues: '/biblias-personalizadas/recorte-lavanda.webp'
  },
  {
    titulo: 'Un nuevo acabado en verde',
    relato: 'Para una Biblia con las esquinas y el lomo desgastados, una nueva cubierta verde con detalles dorados recupera el acabado clásico.',
    antes: '/biblias-personalizadas/antes-verde.webp',
    despues: '/biblias-personalizadas/recorte-verde.webp'
  }
];
