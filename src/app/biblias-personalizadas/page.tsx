import type { Metadata } from 'next';
import Link from 'next/link';
import BibliaCoverflowCarousel from '@/components/BibliaCoverflowCarousel';
import CartDrawer from '@/components/CartDrawer';
import Footer from '@/components/Footer';
import Header from '@/components/Header';
import ProductCard from '@/components/ProductCard';
import { tienda } from '@/lib/config';
import { getProductosPublicos } from '@/lib/db';
import { BIBLIAS_PERSONALIZADAS, LINEAS } from '@/lib/lineas';

import { CATEGORIAS_SERVICIOS_BIBLIA, SERVICIOS_BIBLIA } from '@/lib/serviciosBiblia';

export const revalidate = 60;

export const metadata: Metadata = {
  title: BIBLIAS_PERSONALIZADAS.titulo,
  description: BIBLIAS_PERSONALIZADAS.descripcion,
  alternates: { canonical: BIBLIAS_PERSONALIZADAS.href },
  openGraph: { images: ['/biblias-personalizadas/biblia-lavanda.webp'] }
};

export default async function BibliasPersonalizadasPage() {
  const productos = await getProductosPublicos()
    .then(todos => todos.filter(producto => producto.servicioBiblia))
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
              <h1>{BIBLIAS_PERSONALIZADAS.titulo.replace(' y ', ' y ')}</h1>
              <p>{BIBLIAS_PERSONALIZADAS.descripcion}</p>
              <div className="flex flex-wrap items-center gap-4">
                <a href={consulta} target="_blank" rel="noopener noreferrer" className="shop-button">Coordinar por WhatsApp</a>
                {!!productos?.length && <Link href="#servicio" className="shop-accent text-sm font-semibold underline underline-offset-4">Ver opciones</Link>}
              </div>
            </div>
            <BibliaCoverflowCarousel />
          </div>
        </div>
        <section id="servicio" className="store-shell scroll-mt-32 py-10 sm:py-16" aria-labelledby="servicio-biblias">
          <h2 id="servicio-biblias" className="sr-only">Servicios para Biblias</h2>
          <nav aria-label="Categorías de servicios" className="mb-7 flex flex-wrap gap-3">
            {CATEGORIAS_SERVICIOS_BIBLIA.map((categoria, indice) => (
              <Link key={categoria} href={indice === 0 ? '#personalizacion' : '#restauracion'}
                className="shop-control inline-flex min-h-11 items-center rounded-lg border px-3 text-sm font-semibold">{categoria}</Link>
            ))}
          </nav>
          {CATEGORIAS_SERVICIOS_BIBLIA.map((categoria, indice) => {
            const id = indice === 0 ? 'personalizacion' : 'restauracion';
            const opciones = productos?.filter(p => p.servicioBiblia && SERVICIOS_BIBLIA[p.servicioBiblia].categoria === categoria)
              .sort((a, b) => (a.servicioBiblia ?? '').localeCompare(b.servicioBiblia ?? '')) ?? [];
            return (
              <section key={categoria} id={id} aria-labelledby={`titulo-${id}`} className="mb-12 scroll-mt-32 last:mb-0">
                <h3 id={`titulo-${id}`} className="shop-display mb-4 text-3xl sm:text-4xl">{categoria}</h3>
                {opciones.length ? (
                  <div className="grid max-w-3xl grid-cols-1 gap-4 min-[420px]:grid-cols-2">
                    {opciones.map(producto => <ProductCard key={producto.id} producto={producto} linea="cristiana" />)}
                  </div>
                ) : <p className="shop-muted text-sm">Consulta la disponibilidad de este servicio por WhatsApp.</p>}
              </section>
            );
          })}
        </section>
      </main>
      <Footer />
      <CartDrawer />
    </div>
  );
}
