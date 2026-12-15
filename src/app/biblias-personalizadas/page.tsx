import type { Metadata } from 'next';
import Link from 'next/link';
import BibliaCoverflowCarousel from '@/components/BibliaCoverflowCarousel';
import CartDrawer from '@/components/CartDrawer';
import Footer from '@/components/Footer';
import Header from '@/components/Header';
import CatalogClient from '@/components/CatalogClient';
import HistoriasBiblia from '@/components/HistoriasBiblia';
import { tienda } from '@/lib/config';
import { getConfig, getProductosPublicos } from '@/lib/db';
import { BIBLIAS_PERSONALIZADAS, LINEAS } from '@/lib/lineas';

import { CATEGORIAS_SERVICIOS_BIBLIA } from '@/lib/serviciosBiblia';

export const revalidate = 60;

export const metadata: Metadata = {
  title: BIBLIAS_PERSONALIZADAS.titulo,
  description: BIBLIAS_PERSONALIZADAS.descripcion,
  alternates: { canonical: BIBLIAS_PERSONALIZADAS.href },
  openGraph: { images: ['/biblias-personalizadas/biblia-lavanda.webp'] }
};

export default async function BibliasPersonalizadasPage() {
  const [productos, config] = await Promise.all([
    getProductosPublicos().then(todos => todos.filter(producto => producto.servicioBiblia)).catch(() => null),
    getConfig().catch(() => null)
  ]);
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
              <h1>Restauración <span>y personalización</span> de Biblias</h1>
              <p>{BIBLIAS_PERSONALIZADAS.descripcion}</p>
              <div className="flex flex-wrap items-center gap-4">
                <a href={consulta} target="_blank" rel="noopener noreferrer" className="shop-button">Coordinar por WhatsApp</a>
                {!!productos?.length && <Link href="#servicio" className="shop-accent text-sm font-semibold underline underline-offset-4">Ver opciones</Link>}
              </div>
            </div>
            <BibliaCoverflowCarousel />
          </div>
        </div>
        <section id="servicio" className="scroll-mt-28 pt-9 sm:pt-12" aria-labelledby="servicio-biblias">
          <h2 id="servicio-biblias" className="store-shell shop-display text-3xl sm:text-4xl">Servicios para Biblias</h2>
          {productos?.length ? (
            <CatalogClient productos={productos} linea="cristiana" ordenGrupos={[...CATEGORIAS_SERVICIOS_BIBLIA]} cotizaciones />
          ) : (
            <p className="store-shell shop-muted pb-14 pt-4">Consulta la disponibilidad de los servicios por WhatsApp.</p>
          )}
        </section>
        <HistoriasBiblia historias={config?.historiasBiblia} />
      </main>
      <Footer />
      <CartDrawer />
    </div>
  );
}
