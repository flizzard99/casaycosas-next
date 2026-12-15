import { verificarSesionAdmin } from '@/lib/adminSession';
import { NextRequest, NextResponse } from 'next/server';
import { SESSION_COOKIE_NAME } from '@/lib/auth';
import { verifyCsrf } from '@/lib/csrf';
import { checkAdminRateLimit } from '@/lib/adminRateLimit';
import { enviarEmailPrueba, estadoConfiguracionCorreo } from '@/lib/email';
import { estadoConfiguracionMercadoPago } from '@/lib/mercadoPago';
import { estadoOperacion } from '@/lib/db';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function autorizado(req: NextRequest) {
  return verificarSesionAdmin(req.cookies.get(SESSION_COOKIE_NAME)?.value);
}

export async function GET(req: NextRequest) {
  if (!await autorizado(req)) return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
  return NextResponse.json({
    correo: estadoConfiguracionCorreo(),
    mercadoPago: estadoConfiguracionMercadoPago(),
    operacion: await estadoOperacion().catch(() => null),
    webhookCorreo: Boolean(process.env.RESEND_WEBHOOK_SECRET?.trim()),
    sitio: process.env.NEXT_PUBLIC_SITE_URL || null
  }, { headers: { 'Cache-Control': 'private, no-store' } });
}

export async function POST(req: NextRequest) {
  if (!checkAdminRateLimit(req, 5, 10 * 60_000)) {
    return NextResponse.json({ error: 'Demasiadas pruebas. Espera unos minutos.' }, { status: 429 });
  }
  if (!await autorizado(req) || !verifyCsrf(req)) return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
  const body = await req.json().catch(() => null);
  const destino = typeof body?.email === 'string' ? body.email.trim() : '';
  const resultado = await enviarEmailPrueba(destino);
  return resultado.ok
    ? NextResponse.json({ ok: true, id: resultado.id })
    : NextResponse.json(
      { error: resultado.detalle, code: resultado.codigo },
      { status: resultado.codigo === 'EMAIL_DESTINO_INVALIDO' ? 400 : 502 }
    );
}
