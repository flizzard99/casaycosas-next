import type { FinalidadCodigoAdmin } from './adminPassword';
import type { Pedido } from './db';
import { origenTienda } from './origenTienda';
import { plantillaCorreo } from './plantillaCorreo';

type EmailArgs = { from: string; to: string; subject: string; html: string; text: string;
  attachments?: { content: string; filename: string; contentType: string }[] };
type ResendResponse = { data?: { id: string } | null; error?: { message?: string; name?: string; statusCode?: number } | null };
type EmailResult = { ok: true; id?: string } | { ok: false; codigo: string; detalle: string };

let resendClient: { emails: { send: (args: EmailArgs, options?: { idempotencyKey?: string }) => Promise<ResendResponse> } } | null = null;

function configuracionCorreo(): { key: string; from: string } | { error: EmailResult & { ok: false } } {
  const key = process.env.RESEND_API_KEY?.trim();
  const from = process.env.RESEND_FROM?.trim();
  if (!key) return { error: { ok: false, codigo: 'RESEND_API_KEY_AUSENTE', detalle: 'Falta RESEND_API_KEY.' } };
  if (!from || !/@[A-Z0-9.-]+\.[A-Z]{2,}>?$/i.test(from)) {
    return { error: { ok: false, codigo: 'RESEND_FROM_INVALIDO', detalle: 'Falta un remitente válido en RESEND_FROM.' } };
  }
  return { key, from };
}

export function estadoConfiguracionCorreo() {
  const configuracion = configuracionCorreo();
  return 'error' in configuracion
    ? { configurado: false, codigo: configuracion.error.codigo, detalle: configuracion.error.detalle }
    : { configurado: true, remitente: configuracion.from };
}

function getResend(key: string) {
  if (resendClient) return resendClient;
  const { Resend } = require('resend');
  resendClient = new Resend(key);
  return resendClient!;
}

const formatoCLP = new Intl.NumberFormat('es-CL', { style: 'currency', currency: 'CLP', maximumFractionDigits: 0 });

function resumenPedido(pedido: Pedido) {
  return { codigo: pedido.codigo_publico, total: formatoCLP.format(pedido.total) };
}

async function enviar(args: Omit<EmailArgs, 'from'>, evento: string, idempotencyKey?: string): Promise<EmailResult> {
  const configuracion = configuracionCorreo();
  if ('error' in configuracion) {
    console.error(`[email] ${evento}: ${configuracion.error.codigo}`);
    return configuracion.error;
  }
  try {
    const respuesta = await getResend(configuracion.key).emails.send({ ...args, from: configuracion.from }, { idempotencyKey });
    if (respuesta.error) {
      const detalle = respuesta.error.message || respuesta.error.name || 'Resend rechazó el correo.';
      console.error(`[email] ${evento}: RESEND_RECHAZADO`, { status: respuesta.error.statusCode });
      return { ok: false, codigo: 'RESEND_RECHAZADO', detalle };
    }
    return { ok: true, id: respuesta.data?.id };
  } catch (error) {
    const detalle = error instanceof Error ? error.message : 'No fue posible conectar con Resend.';
    console.error(`[email] ${evento}: RESEND_NO_DISPONIBLE`);
    return { ok: false, codigo: 'RESEND_NO_DISPONIBLE', detalle };
  }
}

export async function enviarEmailPedidoCreado(pedido: Pedido, estadoUrl: string, clave?: string): Promise<EmailResult> {
  if (!pedido.cliente_email) return { ok: false, codigo: 'EMAIL_CLIENTE_AUSENTE', detalle: 'El pedido no tiene correo.' };
  const filas = pedido.items.map(item => ({
    etiqueta: `${item.qty} × ${item.nombre}`, valor: formatoCLP.format(item.precio * item.qty)
  }));
  if (pedido.costo_envio) filas.push({ etiqueta: 'Envío Blue Express', valor: formatoCLP.format(pedido.costo_envio) });
  if (pedido.sin_envio) filas.push({ etiqueta: 'Entrega', valor: 'Sin envío' });

  const transferencia = pedido.metodo_pago === 'transferencia';
  const plantilla = plantillaCorreo({
    origen: origenTienda(),
    asunto: `Recibimos tu pedido ${pedido.codigo_publico} · Casa y Cosas`,
    estado: transferencia ? 'Pendiente de transferencia' : 'Pedido recibido',
    titulo: 'Recibimos tu pedido',
    mensaje: transferencia
      ? 'Tu pedido quedó reservado. Consulta los datos bancarios y el plazo para realizar la transferencia.'
      : 'Tu pedido quedó registrado. Consulta su estado o continúa el pago si está pendiente.',
    filas,
    pedido: resumenPedido(pedido),
    accion: { texto: transferencia ? 'Ver datos de transferencia' : 'Ver mi pedido', url: estadoUrl }
  });
  return enviar({ to: pedido.cliente_email, ...plantilla }, 'pedido-creado', clave ?? `pedido-${pedido.codigo_publico}-creado`);
}

export async function enviarEmailCambioEstado(pedido: Pedido, estadoUrl: string, clave?: string, boleta?: Buffer): Promise<EmailResult> {
  if (!pedido.cliente_email) return { ok: false, codigo: 'EMAIL_CLIENTE_AUSENTE', detalle: 'El pedido no tiene correo.' };
  const confirmado = pedido.estado === 'confirmado';
  const titulo = confirmado ? 'Pago confirmado' : 'Pedido cancelado';
  const adjuntos = confirmado && boleta ? [{
    filename: `boleta-${pedido.codigo_publico}.pdf`,
    content: boleta.toString('base64'),
    contentType: 'application/pdf'
  }] : undefined;
  const mensaje = confirmado
    ? pedido.sin_envio
      ? 'Recibimos tu pago. Escríbenos por WhatsApp para coordinar la entrega.'
      : 'Recibimos tu pago. Prepararemos tu pedido y actualizaremos su seguimiento al despacharlo.'
    : 'Cancelamos tu pedido. Si alcanzaste a realizar un pago o tienes dudas, escríbenos por WhatsApp con el código del pedido.';
  const plantilla = plantillaCorreo({
    origen: origenTienda(),
    asunto: `${adjuntos ? 'Tu boleta en PDF · Pago confirmado' : titulo} · Pedido ${pedido.codigo_publico}`,
    estado: adjuntos ? 'Pago confirmado' : confirmado ? 'Pago recibido' : 'Compra cancelada',
    titulo: adjuntos ? 'Tu boleta de compra' : titulo,
    mensaje: adjuntos ? 'Gracias por comprar en Casa y Cosas.' : mensaje,
    boletaAdjunta: adjuntos?.[0].filename,
    pedido: resumenPedido(pedido),
    accion: { texto: 'Ver mi pedido', url: estadoUrl }
  });
  return enviar({ to: pedido.cliente_email, ...plantilla, attachments: adjuntos }, 'cambio-estado', clave ?? `pedido-${pedido.codigo_publico}-${pedido.estado}`);
}

export async function enviarEmailPedidoDespachado(pedido: Pedido, estadoUrl: string, clave?: string): Promise<EmailResult> {
  if (!pedido.cliente_email) return { ok: false, codigo: 'EMAIL_CLIENTE_AUSENTE', detalle: 'El pedido no tiene correo.' };
  const plantilla = plantillaCorreo({
    origen: origenTienda(),
    asunto: `Tu pedido ${pedido.codigo_publico} fue despachado`,
    estado: 'Pedido despachado',
    titulo: 'Tu pedido va en camino',
    mensaje: 'Entregamos tu pedido al transportista. Desde el enlace puedes consultar el seguimiento.',
    filas: pedido.codigo_despacho ? [{ etiqueta: 'Código de seguimiento', valor: pedido.codigo_despacho }] : [],
    pedido: resumenPedido(pedido),
    accion: { texto: 'Ver seguimiento', url: estadoUrl }
  });
  return enviar({ to: pedido.cliente_email, ...plantilla }, 'pedido-despachado', clave ?? `pedido-${pedido.codigo_publico}-despachado`);
}

export async function enviarEmailPrueba(destino: string): Promise<EmailResult> {
  if (!/^\S+@[^\s@]+\.[^\s@]+$/.test(destino) || destino.length > 200) {
    return { ok: false, codigo: 'EMAIL_DESTINO_INVALIDO', detalle: 'Ingresa un correo de destino válido.' };
  }
  const plantilla = plantillaCorreo({
    origen: origenTienda(),
    asunto: 'Prueba de correo · Casa y Cosas',
    estado: 'Prueba desde administración',
    titulo: 'El correo de prueba llegó',
    mensaje: 'Así se verá el diseño de los avisos de Casa y Cosas. Este mensaje se generó desde el panel de administración.'
  });
  return enviar({ to: destino, ...plantilla }, 'prueba-admin');
}

export function enviarCodigoAdmin(destino: string, codigo: string, finalidad: FinalidadCodigoAdmin) {
  const accion = finalidad === 'creacion' ? 'crear' : 'restablecer';
  const texto = `Ingresa este código para ${accion} tu contraseña del panel de Casa y Cosas. Vence en 10 minutos y se puede usar una sola vez.`;
  return enviar({
    to: destino,
    subject: `Código para ${accion} tu contraseña en Casa y Cosas`,
    html: `<p>${texto}</p><p style="font-size:28px;font-weight:bold;letter-spacing:4px">${codigo}</p><p>Si no solicitaste acceso, puedes ignorar este correo.</p>`,
    text: `${texto}\n\n${codigo}\n\nSi no solicitaste acceso, puedes ignorar este correo.`
  }, 'codigo-admin');
}
