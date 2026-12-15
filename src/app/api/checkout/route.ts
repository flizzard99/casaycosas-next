import { esVarianteId } from '@/lib/validarInventario';
import { revalidatePath } from 'next/cache';
import { NextRequest, NextResponse } from 'next/server';
import { checkAdminRateLimit } from '@/lib/adminRateLimit';
import { crearPedido, getDatosTransferencia, obtenerEnlaceDePago } from '@/lib/db';
import { crearPreferencia, esReferenciaDeCompra, MercadoPagoError, origenCheckout } from '@/lib/mercadoPago';
import { claveArticulo, normalizarNombrePersonalizado, rutaSeguimiento, type ItemCompra } from '@/lib/checkout';
import { origenTienda } from '@/lib/origenTienda';
import { revalidarCatalogo } from '@/lib/revalidarCatalogo';
import { validarDestinoChile } from '@/lib/geografiaChile';
import { programarCorreos } from '@/lib/procesarCorreos';
import { VERSION_LEGAL, VERSION_PRIVACIDAD } from '@/lib/legal';
import { registrarErrorOperacion } from '@/lib/registroOperacion';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function texto(valor: unknown, maximo: number) {
  return typeof valor === 'string' && valor.trim().length <= maximo ? valor.trim() : '';
}

export async function POST(req: NextRequest) {
  if (process.env.TIENDA_PAUSAR_COMPRAS === 'true') {
    return NextResponse.json({ error: 'Las compras están temporalmente en pausa. Tu carrito se conserva.' }, { status: 503 });
  }
  const origenSolicitud = req.headers.get('origin');
  if (origenSolicitud && origenSolicitud !== req.nextUrl.origin && origenSolicitud !== origenTienda()) {
    return NextResponse.json({ error: 'Solicitud no válida.' }, { status: 403 });
  }
  if (!req.headers.get('content-type')?.startsWith('application/json')) {
    return NextResponse.json({ error: 'Formato de solicitud inválido.' }, { status: 415 });
  }
  if (!checkAdminRateLimit(req, 15)) return NextResponse.json({ error: 'Demasiados intentos. Vuelve a intentar en un minuto.' }, { status: 429 });
  const body = await req.json().catch(() => null);
  const metodo = body?.metodoPago;
  if (metodo !== 'tarjeta' && metodo !== 'transferencia') {
    return NextResponse.json({ error: 'Selecciona cómo quieres pagar.' }, { status: 400 });
  }
  if (body?.aceptaTerminos !== true) {
    return NextResponse.json({ error: 'Debes aceptar los términos y políticas para continuar.' }, { status: 400 });
  }
  const origen = metodo === 'tarjeta' ? origenCheckout(req.nextUrl.origin) : null;
  if (metodo === 'tarjeta' && !origen) {
    return NextResponse.json({ error: 'El pago con tarjeta todavía no está disponible.' }, { status: 503 });
  }
  const nombre = texto(body?.nombre, 100);
  const email = texto(body?.email, 200);
  const telefono = texto(body?.telefono, 20);

  if (!esReferenciaDeCompra(body?.referencia) || !nombre || !/^\S+@[^\s@]+\.[^\s@]+$/.test(email) ||
      !/^\+?[0-9 ()-]{8,19}$/.test(telefono)) {
    return NextResponse.json({ error: 'Revisa los datos de contacto.' }, { status: 400 });
  }
  if (body.conEnvio !== undefined && typeof body.conEnvio !== 'boolean') {
    return NextResponse.json({ error: 'Selecciona una modalidad de entrega válida.' }, { status: 400 });
  }
  let despacho = null;
  if (body.conEnvio !== false) {
    const destino = validarDestinoChile(texto(body.region, 100), texto(body.comuna, 100));
    const direccion = texto(body.direccion, 250);
    if (!destino || !direccion) {
      return NextResponse.json({ error: 'Ingresa la dirección y una comuna válida para la región seleccionada.' }, { status: 400 });
    }
    if (body.nota !== undefined && (typeof body.nota !== 'string' || body.nota.trim().length > 500)) {
      return NextResponse.json({ error: 'La nota admite hasta 500 caracteres.' }, { status: 400 });
    }
    const nota = texto(body.nota, 500);
    despacho = { ...destino, direccion, ...(nota && { nota }) };
  }
  const articulos = body.items;
  if (!Array.isArray(articulos) || !articulos.length || articulos.length > 50 ||
      articulos.some((item) => !Number.isInteger(item?.id) || item.id < 1 || item.id > 2147483647 ||
        !Number.isInteger(item?.qty) || item.qty < 1 || item.qty > 999 ||
        (item.varianteId !== undefined && !esVarianteId(item.varianteId))) ||
      !Number.isInteger(body.total) || body.total < 1 || body.total > 2147483647) {
    return NextResponse.json({ error: 'Revisa los productos del carrito.' }, { status: 400 });
  }
  const items: ItemCompra[] = [];
  for (const { id, qty, varianteId, nombrePersonalizado: nombreSolicitado } of articulos) {
    const nombrePersonalizado = normalizarNombrePersonalizado(nombreSolicitado);
    if (nombreSolicitado !== undefined && !nombrePersonalizado) {
      return NextResponse.json({ error: 'Revisa el nombre que ingresaste para personalizar la Biblia.' }, { status: 400 });
    }
    items.push({ id, qty, varianteId, nombrePersonalizado });
  }
  if (new Set(items.map(claveArticulo)).size !== items.length) {
    return NextResponse.json({ error: 'Revisa los productos del carrito.' }, { status: 400 });
  }

  const referencia = body.referencia;
  let codigoPedido: string | undefined;
  try {
    const transferencia = metodo === 'transferencia' ? await getDatosTransferencia() : null;
    if (metodo === 'transferencia' && !transferencia) {
      return NextResponse.json({ error: 'El pago por transferencia todavía no está disponible.' }, { status: 503 });
    }
    const datosPago = transferencia ? { metodo: 'transferencia' as const, transferencia } : { metodo: 'tarjeta' as const, transferencia: null };
    const pedido = await crearPedido(items, nombre, telefono, email, {
      ...datosPago, referencia, despacho, totalEsperado: body.total,
      aceptacionLegal: { version: VERSION_LEGAL, fecha: new Date().toISOString(), avisoPrivacidad: VERSION_PRIVACIDAD }
    });
    codigoPedido = pedido.codigo_publico;
    for (const id of new Set(pedido.items.map((item) => item.producto_id))) revalidatePath(`/producto/${id}`);
    revalidarCatalogo();
    const seguimiento = rutaSeguimiento(pedido.codigo_publico, referencia);
    const url = origen ? await obtenerEnlaceDePago(pedido, referencia, () => crearPreferencia(pedido, referencia, origen),
      error => error instanceof MercadoPagoError && error.rechazoDefinitivo) : null;
    programarCorreos(pedido.id);
    return NextResponse.json({ url, seguimiento }, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (error) {
    if (error instanceof MercadoPagoError) {
      registrarErrorOperacion('preferencia', error.codigo, codigoPedido);
      if (error.rechazoDefinitivo) {
        for (const id of new Set(items.map((item) => item.id))) revalidatePath(`/producto/${id}`);
        revalidarCatalogo();
      }
      return NextResponse.json({ error: error.mensajePublico, code: error.codigo, nuevoIntento: error.rechazoDefinitivo }, { status: 503 });
    }
    const detalle = error instanceof Error ? error.message : '';
    if (/^(Stock insuficiente|Producto \d+ no encontrado|Producto sin precio de venta:|El precio de los productos cambió|La sesión de pago corresponde|Total de compra inválido|Selecciona una variante|La reserva terminó|Ingresa el nombre para personalizar|Este producto no admite personalización|Este servicio se cotiza)/.test(detalle)) {
      return NextResponse.json({ error: detalle, nuevoIntento: detalle.startsWith('La reserva terminó') }, { status: 409 });
    }
    registrarErrorOperacion('pedido', 'CHECKOUT_FALLO', codigoPedido);
    return NextResponse.json({ error: 'No pudimos continuar con el pedido. Puedes volver a intentarlo.' }, { status: 502 });
  }
}
