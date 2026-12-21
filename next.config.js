/** @type {import('next').NextConfig} */
const origenesImagenes = require('./src/lib/origenesImagenes.json');
const securityHeaders = [
  { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains; preload' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'X-Frame-Options', value: 'DENY' },
  {
    key: 'Permissions-Policy',
    value: 'camera=(), microphone=(), geolocation=(), browsing-topics=()'
  },
  {
    key: 'Content-Security-Policy',
    value:
      [
        "default-src 'self'",
        "img-src 'self' https://*.supabase.co https://images.casaycosas.qzz.io https://acdn-us.mitiendanube.com https://cdn.sd.com.py https://cdn11.bigcommerce.com https://fimgs.net https://mates.cl https://tangofoodsusa.com https://www.google.com https://www.mundobiblia.com https://www.schwarzenbach.ch data: blob:",
        "script-src 'self' 'unsafe-inline'",
        "style-src 'self' 'unsafe-inline'",
        "font-src 'self' data:",
        "connect-src 'self' https://*.supabase.co https://*.r2.cloudflarestorage.com https://images.casaycosas.qzz.io wss://*.supabase.co",
        "frame-ancestors 'none'",
        "base-uri 'self'",
        "form-action 'self'",
        "object-src 'none'"
      ].join('; ')
  }
];

const nextConfig = {
  ...(process.env.TIENDA_PUBLICADA !== 'true' && {
    env: { NEXT_PUBLIC_SITE_URL: 'https://casaycosas-next.vercel.app' }
  }),
  images: {
    formats: ['image/avif', 'image/webp'],
    minimumCacheTTL: 86400,
    remotePatterns: origenesImagenes.map(hostname => ({ protocol: 'https', hostname }))
  },
  outputFileTracingIncludes: {
    '/api/productos/*/foto-sellada/*': ['./public/*.{png,jpg,jpeg,webp,avif}', './public/biblias-personalizadas/{recorte,portada,galeria}-*.webp']
  },
  poweredByHeader: false,
  compiler: {
    removeConsole: process.env.NODE_ENV === 'production'
  },
  async headers() {
    return [
      {
        source: '/:path*',
        headers: securityHeaders
      },
      ...['/mi-pedido/:path*', '/pedido/:path*', '/api/pedido/:path*', '/seguimiento'].map((source) => ({
        source,
        headers: [
          { key: 'Referrer-Policy', value: 'no-referrer' },
          { key: 'Cache-Control', value: 'private, no-store' }
        ]
      }))
    ];
  }
};

module.exports = nextConfig;
