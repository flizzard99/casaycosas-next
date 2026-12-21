export const CATEGORIAS_SERVICIOS_BIBLIA = ['Personalización', 'Restauración'] as const;

export const SERVICIOS_BIBLIA = {
  'personalizacion-basica': {
    nombre: 'Personalización básica',
    categoria: 'Personalización',
    descripcion: 'Biblia con un diseño de portada ya preparado. Puedes agregar el nombre que quieras.',
    imagen: '/biblias-personalizadas/galeria-spring-garden.webp'
  },
  'personalizacion-full': {
    nombre: 'Personalización full',
    categoria: 'Personalización',
    descripcion: 'Elige la imagen de portada, el nombre, dos colores de cinta, esquineros dorados o plateados y un versículo o frase para la contraportada. Incluye separadores con dije.',
    imagen: '/biblias-personalizadas/recorte-verde.webp'
  },
  'restauracion-basica': {
    nombre: 'Restauración básica',
    categoria: 'Restauración',
    descripcion: 'Cambiamos la portada de tu Biblia. Elige entre los modelos de portada ya creados.',
    imagen: '/biblias-personalizadas/galeria-cuero-cafe.webp'
  },
  'restauracion-full': {
    nombre: 'Restauración full',
    categoria: 'Restauración',
    descripcion: 'Restauramos tu Biblia e incluimos todas las opciones de Personalización full. También puedes pedir una página extra.',
    imagen: '/biblias-personalizadas/recorte-canela.webp'
  }
} as const;

export type ServicioBiblia = keyof typeof SERVICIOS_BIBLIA;

export const PORTADAS_BIBLIA = [
  { id: 'cuero-bicolor', nombre: 'Cuero Bicolor' },
  { id: 'cuero-cafe', nombre: 'Cuero Café' },
  { id: 'cuero-negro', nombre: 'Cuero Negro' },
  { id: 'glass', nombre: 'Glass' },
  { id: 'kingfisher', nombre: 'Kingfisher' },
  { id: 'leon-2', nombre: 'León 2' },
  { id: 'leon-3', nombre: 'León 3' },
  { id: 'eden', nombre: 'Edén' },
  { id: 'leon-vidrio', nombre: 'León Vidrio' },
  { id: 'spring-garden', nombre: 'Spring Garden' },
  { id: 'the-gardener', nombre: 'The Gardener' }
].map(portada => ({ ...portada, imagen: `/biblias-personalizadas/galeria-${portada.id}.webp` }));

export type PortadaBiblia = (typeof PORTADAS_BIBLIA)[number];

export function ofrecePortadasPredeterminadas(servicio: ServicioBiblia | undefined) {
  return servicio === 'personalizacion-basica' || servicio === 'restauracion-basica';
}

export function esImagenPortadaBiblia(url: string) {
  return PORTADAS_BIBLIA.some(portada => portada.imagen === url);
}
