import type { MetadataRoute } from 'next';

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://casaycosas-next.vercel.app';

export default function robots(): MetadataRoute.Robots {
  if (process.env.VERCEL_ENV === 'preview' || process.env.TIENDA_PUBLICADA !== 'true') {
    return { rules: { userAgent: '*', disallow: '/' } };
  }
  return {
    rules: {
      userAgent: '*',
      allow: '/',
      disallow: ['/admin', '/api']
    },
    sitemap: `${siteUrl}/sitemap.xml`
  };
}
