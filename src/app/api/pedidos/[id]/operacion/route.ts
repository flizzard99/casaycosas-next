import { verificarSesionAdmin } from '@/lib/adminSession';
import { NextRequest, NextResponse } from 'next/server';
import { SESSION_COOKIE_NAME } from '@/lib/auth';
import { checkAdminRateLimit } from '@/lib/adminRateLimit';
import { verifyCsrf } from '@/lib/csrf';
import { encolarBoletaPedido, liberarCorreoConfirmacion, reencolarCorreo, registrarDocumentoPedido } from '@/lib/db';
import { programarCorreos } from '@/lib/procesarCorreos';
import { registrarErrorOperacion } from '@/lib/registroOperacion';
import { leerBoletaPdf } from '@/lib/boletaPdf';

export const runtime = 'nodejs';

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!checkAdminRateLimit(req)) return NextResponse.json({ error: 'Demasiadas solicitudes.' }, { status: 429 });
  if (!await verificarSesionAdmin(req.cookies.get(SESSION_COOKIE_NAME)?.value) || !verifyCsrf(req)) {
    return NextResponse.json({ error: 'No autorizado.' }, { status: 401 });
  }

  const { id } = await params;
  if (!/^[1-9]\d{0,9}$/.test(id) || Number(id) > 2147483647) {
    return NextResponse.json({ error: 'Pedido inválido.' }, { status: 400 });
  }
  try {
    if (req.headers.get('content-type')?.split(';')[0] === 'application/pdf') {
      const boleta = await leerBoletaPdf(req);
      if (boleta.error) return NextResponse.json({ error: boleta.error }, { status: boleta.status });
      if (!await encolarBoletaPedido(Number(id), boleta.archivo)) {
        return NextResponse.json({ error: 'El pedido ya tiene una boleta en su historial o aún no admite el envío.' }, { status: 409 });
      }
      programarCorreos(Number(id));
      return NextResponse.json({ ok: true });
    }
    const body = await req.json().catch(() => null);
    if (body?.accion === 'reenviar' && Number.isInteger(body.correoId) && body.correoId > 0 && body.correoId <= 2147483647) {
      if (!await reencolarCorreo(Number(id), body.correoId)) {
        return NextResponse.json({ error: 'El correo ya está en cola o ya no admite reenvío.' }, { status: 409 });
      }
      programarCorreos(Number(id));
      return NextResponse.json({ ok: true });
    }
    if (body?.accion === 'liberar') {
      if (!await liberarCorreoConfirmacion(Number(id))) {
        return NextResponse.json({ error: 'El correo de confirmación ya no está en espera.' }, { status: 409 });
      }
      programarCorreos(Number(id));
      return NextResponse.json({ ok: true });
    }
    if (body?.accion === 'documento') {
      const { tipo, folio, fecha } = body;
      const dia = typeof fecha === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(fecha) ? new Date(fecha) : null;
      if ((tipo === 'boleta' || tipo === 'factura' || tipo === 'nota_credito') &&
        typeof folio === 'string' && /^[1-9]\d{0,17}$/.test(folio) &&
        dia && Number.isFinite(dia.getTime()) && dia.toISOString().slice(0, 10) === fecha) {
        if (!await registrarDocumentoPedido(Number(id), { tipo, folio, fecha })) {
          return NextResponse.json({ error: 'El documento ya existe o el pedido no admite este registro.' }, { status: 409 });
        }
        return NextResponse.json({ ok: true });
      }
    }
  } catch {
    registrarErrorOperacion('administracion', 'PEDIDO_OPERACION_FALLO');
    return NextResponse.json({ error: 'No se pudo guardar el cambio.' }, { status: 500 });
  }
  return NextResponse.json({ error: 'Revisa los datos ingresados.' }, { status: 400 });
}
