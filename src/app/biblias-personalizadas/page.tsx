import type { Metadata } from 'next';
import Link from 'next/link';
import BibliaCoverflowCarousel from '@/components/BibliaCoverflowCarousel';
import CartDrawer from '@/components/CartDrawer';
import Footer from '@/components/Footer';
import Header from '@/components/Header';
import ProductCard from '@/components/ProductCard';
import { tienda } from '@/lib/config';
import { getProductosPublicos } from '@/lib/db';
import { BIBLIAS_PERSONALIZADAS, LINEAS, requiereNombrePersonalizado } from '@/lib/lineas';

export const revalidate = 60;

export const metadata: Metadata = {
  title: BIBLIAS_PERSONALIZADAS.titulo,
  description: BIBLIAS_PERSONALIZADAS.descripcion,
  alternates: { canonical: BIBLIAS_PERSONALIZADAS.href },
  openGraph: { images: ['/biblias-personalizadas/biblia-lavanda.webp'] }
};

export default async function BibliasPersonalizadasPage() {
  const productos = await getProductosPublicos()
    .then(todos => todos.filter(requiereNombrePersonalizado))
    .catch(() => null);
  const mensaje = 'Hola, quiero consultar por la restauración y personalización de mi Biblia.';
  const consulta = `${tienda.whatsappUrl}?text=${encodeURIComponent(mensaje)}`;

  return (
    <div className="shop" data-linea="cristiana">
      <Header linea="cristiana" />
      <main id="contenido" tabIndex={-1}>
        <div className="biblia-personalizada-hero">
          <div className="store-shell biblia-personalizada-layout">
            <div className="biblia-personalizada-intro">
              <Link href={LINEAS.cristiana.href} className="shop-accent text-sm font-semibold underline underline-offset-4">← Sección Cristiana</Link>
              <h1>{BIBLIAS_PERSONALIZADAS.titulo}</h1>
              <p>{BIBLIAS_PERSONALIZADAS.descripcion}</p>
              <div className="flex flex-wrap items-center gap-4">
                <a href={consulta} target="_blank" rel="noopener noreferrer" className="shop-button">Coordinar por WhatsApp</a>
                {!!productos?.length && <Link href="#servicio" className="shop-accent text-sm font-semibold underline underline-offset-4">Ver servicio</Link>}
              </div>
            </div>
            <BibliaCoverflowCarousel />
          </div>
        </div>
        <section id="servicio" className="store-shell scroll-mt-32 py-10 sm:py-16" aria-labelledby="servicio-biblias">
          <h2 id="servicio-biblias" className="shop-display mb-4 text-3xl sm:text-4xl">El servicio de restauración</h2>
          <p className="shop-muted mb-6 max-w-xl text-sm leading-relaxed">
            Antes de enviar tu Biblia, escríbenos para revisar qué necesita, cómo entregarla y cómo recibirla de vuelta.
          </p>
          {productos?.length ? (
            <div className="store-grid">
              {productos.map(producto => <ProductCard key={producto.id} producto={producto} linea="cristiana" />)}
            </div>
          ) : (
            <div className="shop-panel rounded-xl border p-5 sm:p-6">
              <p className="shop-muted mb-3">{productos ? 'Consulta la disponibilidad del servicio por WhatsApp.' : 'No pudimos cargar la disponibilidad del servicio.'}</p>
              <a href={consulta} target="_blank" rel="noopener noreferrer" className="shop-accent font-semibold underline underline-offset-4">
                Consultar por WhatsApp
              </a>
            </div>
          )}
        </section>
      </main>
      <Footer />
      <CartDrawer />
    </div>
  );
}
