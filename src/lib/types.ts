import type { HistoriaBiblia } from './historiasBiblia';
import type { ServicioBiblia } from './serviciosBiblia';
import type { Linea } from './lineas';

export type Variante = { id: string; color?: string; talla?: string; stock: number };
export type SeccionesAdicionales = Partial<Record<Linea, { categoria: string; subcategoria: string }>>;

export type Producto = {
  servicioBiblia?: ServicioBiblia;
  id: number;
  name: string;
  description: string;
  category: string;
  lineaCategoria?: Linea;
  seccionesAdicionales?: SeccionesAdicionales;
  subcategoria: string;
  ordenCatalogo?: number | null;
  image_url: string;
  instagram_url: string;
  visible: boolean;
  remate: boolean;
  price: number;
  precioOferta: number | null;
  variantes: Variante[];
  stock: number;
  images: string[];
    created_at: string;
    updated_at?: string;
    catalogoRevisadoAt?: string | null;
};

export type ProductoInput = {
  name: string;
  description?: string;
  category: string;
  lineaCategoria?: Linea;
  seccionesAdicionales?: SeccionesAdicionales;
  subcategoria?: string;
  ordenCatalogo?: number | null;
  image_url?: string;
  instagram_url?: string;
  price?: number;
  precioOferta?: number | null;
  variantes?: Variante[];
  version?: string;
  stock?: number;
  images?: string[];
};

export type FeaturedConfig = {
  productIds: number[];
  title: string;
};

export type DisenoSeccion = { imagen?: string; fondo?: string; titulo?: string; descripcion?: string };
export type OrdenSubcategorias = Partial<Record<Linea, Record<string, string[]>>>;

export type Config = {
  categoryOrder: string[];
  ordenCategorias?: Partial<Record<Linea, string[]>>;
  ordenSubcategorias?: OrdenSubcategorias;
  featured: FeaturedConfig;
  featuredByLine: Partial<Record<Linea, FeaturedConfig>>;
  diseno: Partial<Record<Linea, DisenoSeccion>>;
  historiasBiblia?: HistoriaBiblia[];
};
