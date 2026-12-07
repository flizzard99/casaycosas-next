import { Resend, type WebhookEventPayload } from 'resend';
import { guardarEntregaCorreo } from '@/lib/db';
import { registrarErrorOperacion } from '@/lib/registroOperacion';

export const runtime = 'nodejs';

export async function POST(req: Request) {
  const webhookSecret = process.env.RESEND_WEBHOOK_SECRET?.trim();
  const apiKey = process.env.RESEND_API_KEY?.trim();
  if (!webhookSecret || !apiKey) return new Response(null, { status: 503 });
  const id = req.headers.get('svix-id');
  const signature = req.headers.get('svix-signature');
  const timestamp = req.headers.get('svix-timestamp');
  if (!id || !signature || !timestamp) return new Response(null, { status: 401 });

  let evento: WebhookEventPayload;
  try {
    evento = new Resend(apiKey).webhooks.verify({
      payload: await req.text(), headers: { id, signature, timestamp }, webhookSecret
    });
  } catch {
    return new Response(null, { status: 401 });
  }

  try {
    switch (evento.type) {
      case 'email.sent':
        await guardarEntregaCorreo(evento.data.email_id, 'aceptado', evento.created_at);
        break;
      case 'email.delivered':
        await guardarEntregaCorreo(evento.data.email_id, 'entregado', evento.created_at);
        break;
      case 'email.bounced':
      case 'email.failed':
      case 'email.suppressed':
        await guardarEntregaCorreo(evento.data.email_id, 'rebotado', evento.created_at);
        break;
    }
    return new Response(null, { status: 204 });
  } catch {
    registrarErrorOperacion('webhook-correo', 'ENTREGA_CORREO_FALLO');
    return new Response(null, { status: 503 });
  }
}
