export function esImagenPublicaR2(valor: string) {
  try {
    const imagen = new URL(valor);
    const origenR2 = new URL(process.env.R2_PUBLIC_URL || 'https://images.casaycosas.qzz.io');
    return imagen.protocol === 'https:' && imagen.origin === origenR2.origin && imagen.pathname.startsWith('/product-images/');
  } catch {
    return false;
  }
}
