import 'server-only';

export function origenTienda() {
  try {
    const preview = process.env.VERCEL_ENV === 'preview' && process.env.VERCEL_URL;
    const url = new URL(preview ? `https://${preview}` : process.env.NEXT_PUBLIC_SITE_URL || 'https://www.casaycosas.cl');
    return url.protocol === 'https:' ? url.origin : null;
  } catch {
    return null;
  }
}
