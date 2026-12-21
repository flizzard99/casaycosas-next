export const CATEGORIAS_SERVICIOS_BIBLIA = ['Personalización', 'Restauración'] as const;

export const SERVICIOS_BIBLIA = {
  'personalizacion-basica': {
    nombre: 'Personalización básica',
    categoria: 'Personalización',
    descripcion: 'Biblia con un diseño de portada ya preparado. Puedes agregar el nombre que quieras.',
    imagen: '/biblias-personalizadas/recorte-lavanda.webp'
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
    imagen: '/biblias-personalizadas/recorte-marfil.webp'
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
  { id: 'lavanda', nombre: 'Lavanda botánica' },
  { id: 'verde', nombre: 'Verde clásico' },
  { id: 'marfil', nombre: 'Marfil floral' },
  { id: 'canela', nombre: 'Canela grabada' },
  { id: 'azul', nombre: 'Azul noche' }
].map(portada => ({ ...portada, imagen: `/biblias-personalizadas/recorte-${portada.id}.webp` }));

export type PortadaBiblia = (typeof PORTADAS_BIBLIA)[number];

export function ofrecePortadasPredeterminadas(servicio: ServicioBiblia | undefined) {
  return servicio === 'personalizacion-basica' || servicio === 'restauracion-basica';
}
