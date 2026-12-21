import { NextRequest, NextResponse } from 'next/server';

export function proxy(request: NextRequest) {
  const host = request.headers.get('host')?.split(':')[0].toLowerCase();
  if (process.env.TIENDA_PUBLICADA === 'true' || (host !== 'casaycosas.cl' && host !== 'www.casaycosas.cl')) {
    const response = NextResponse.next();
    if (process.env.VERCEL_ENV === 'preview' || process.env.TIENDA_PUBLICADA !== 'true' || host !== 'www.casaycosas.cl') {
      response.headers.set('X-Robots-Tag', 'noindex');
    }
    return response;
  }

  const path = request.nextUrl.pathname;
  if (['/tema-venom.css', '/oveja-logo.png', '/oveja-pastando.webp', '/oveja-lectora.webp', '/oveja-matera.webp', '/api/pagos/mercadopago'].includes(path)) {
    return NextResponse.next();
  }

  const headers = { 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex' };
  if (path.startsWith('/api/') || !['GET', 'HEAD'].includes(request.method)) {
    return NextResponse.json({ error: 'Tienda en construcción' }, { status: 503, headers });
  }

  const portada = request.nextUrl.clone();
  portada.pathname = '/construccion.html';
  portada.search = '';
  return NextResponse.rewrite(portada, { headers });
}
