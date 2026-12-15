import { after, NextRequest, NextResponse } from 'next/server';
import { canjearCodigoAdmin, correoPropietario, limpiarSesionesAdmin, normalizarCorreoAdmin, solicitarCodigoAdmin } from '@/lib/adminAccounts';
import { checkAdminRateLimit } from '@/lib/adminRateLimit';
import { responderInicioSesion } from '@/lib/adminSession';
import { enviarCodigoAdmin, estadoConfiguracionCorreo } from '@/lib/email';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  const propietario = correoPropietario();
  if (!propietario || !process.env.SESSION_SECRET || !estadoConfiguracionCorreo().configurado) {
    return NextResponse.json({ error: 'El acceso por correo aún no está disponible.' }, { status: 503 });
  }
  if (req.headers.get('sec-fetch-site') === 'cross-site' || !req.headers.get('content-type')?.startsWith('application/json')) {
    return NextResponse.json({ error: 'Solicitud inválida.' }, { status: 400 });
  }
  if (!checkAdminRateLimit(req, 25, 60_000)) {
    return NextResponse.json({ error: 'Demasiadas solicitudes. Espera un momento.' }, { status: 429 });
  }
  const body = await req.json().catch(() => null);
  const email = normalizarCorreoAdmin(body?.email);
  if (!email) return NextResponse.json({ error: 'Ingresa un correo válido.' }, { status: 400 });

  try {
    if (body.codigo !== undefined) {
      if (typeof body.codigo !== 'string' || !/^\d{8}$/.test(body.codigo)) {
        return NextResponse.json({ error: 'Ingresa el código de ocho dígitos.' }, { status: 400 });
      }
      const token = await canjearCodigoAdmin(email, body.codigo, propietario);
      if (!token) {
        return NextResponse.json({ error: 'Código inválido o vencido. Puedes pedir uno nuevo.' }, { status: 401 });
      }
      after(async () => {
        await limpiarSesionesAdmin().catch(() => console.error('[admin] No se pudieron limpiar las sesiones vencidas.'));
      });
      return responderInicioSesion(token);
    }
    after(async () => {
      try {
        const codigo = await solicitarCodigoAdmin(email, propietario);
        if (codigo) await enviarCodigoAdmin(email, codigo);
      } catch {
        console.error('[admin] No se pudo emitir el código de acceso.');
      }
    });
    return NextResponse.json({ ok: true }, { status: 202, headers: { 'Cache-Control': 'no-store' } });
  } catch {
    return NextResponse.json({ error: 'El acceso por correo no está disponible. Intenta más tarde.' }, { status: 503 });
  }
}
