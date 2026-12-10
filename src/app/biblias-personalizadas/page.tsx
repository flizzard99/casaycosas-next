import type { Metadata } from 'next';
import Link from 'next/link';
import BibliaCoverflow from '@/components/BibliaCoverflow';
import CartDrawer from '@/components/CartDrawer';
import Footer from '@/components/Footer';
import Header from '@/components/Header';
import ProductCard from '@/components/ProductCard';
import { tienda } from '@/lib/config';
import { getProductosPublicos } from '@/lib/db';
import { BIBLIAS_PERSONALIZADAS, LINEAS, requiereNombrePersonalizado } from '@/lib/lineas';

export const revalidate = 60;

export const metadata: Metadata = {
  title: BIBLIAS_PERSONALIZADAS.nombre,
  description: BIBLIAS_PERSONALIZADAS.descripcion,
  alternates: { canonical: BIBLIAS_PERSONALIZADAS.href },
  openGraph: { images: ['/biblias-personalizadas/biblia-lavanda.webp'] }
};

export default async function BibliasPersonalizadasPage() {
  const productos = await getProductosPublicos()
    .then(todos => todos.filter(requiereNombrePersonalizado))
    .catch(() => null);

  return (
    <div className="shop" data-linea="cristiana">
      <Header linea="cristiana" />
      <main id="contenido" tabIndex={-1}>
        <div className="biblia-personalizada-hero">
          <div className="store-shell biblia-personalizada-layout">
            <div className="biblia-personalizada-intro">
              <Link href={LINEAS.cristiana.href} className="shop-accent text-sm font-semibold underline underline-offset-4">← Sección Cristiana</Link>
              <h1>{BIBLIAS_PERSONALIZADAS.nombre}</h1>
              <p>{BIBLIAS_PERSONALIZADAS.descripcion}</p>
              <Link href="#modelos" className="shop-button">Ver modelos <span aria-hidden="true">↓</span></Link>
            </div>
            <BibliaCoverflow />
          </div>
        </div>
        <section id="modelos" className="store-shell scroll-mt-32 py-10 sm:py-16" aria-labelledby="modelos-biblias">
          <h2 id="modelos-biblias" className="shop-display mb-5 text-3xl sm:text-4xl">Modelos para personalizar</h2>
          {productos?.length ? (
            <div className="store-grid">
              {productos.map(producto => <ProductCard key={producto.id} producto={producto} />)}
            </div>
          ) : (
            <div className="shop-panel rounded-xl border p-5 sm:p-6">
              <p className="shop-muted mb-3">{productos ? 'Por ahora no hay modelos publicados.' : 'No pudimos cargar los modelos en este momento.'}</p>
              <a href={tienda.whatsappUrl} target="_blank" rel="noopener noreferrer" className="shop-accent font-semibold underline underline-offset-4">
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
