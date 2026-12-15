import { after, NextRequest, NextResponse } from 'next/server';
import { guardarPasswordAdmin, correoPropietario, limpiarSesionesAdmin, normalizarCorreoAdmin, solicitarCodigoAdmin } from '@/lib/adminAccounts';
import { MIN_ADMIN_PASSWORD, MAX_ADMIN_PASSWORD, passwordAdminValida } from '@/lib/adminPassword';
import { checkAdminRateLimit } from '@/lib/adminRateLimit';
import { responderInicioSesion } from '@/lib/adminSession';
import { enviarCodigoAdmin, estadoConfiguracionCorreo } from '@/lib/email';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  const propietario = correoPropietario();
  if (!propietario || !process.env.SESSION_SECRET) {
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
  const finalidad = body?.finalidad;
  if (finalidad !== 'creacion' && finalidad !== 'recuperacion') {
    return NextResponse.json({ error: 'Elige si quieres crear o recuperar tu contraseña.' }, { status: 400 });
  }

  try {
    if (body.codigo !== undefined) {
      if (typeof body.codigo !== 'string' || !/^\d{8}$/.test(body.codigo)) {
        return NextResponse.json({ error: 'Ingresa el código de ocho dígitos.' }, { status: 400 });
      }
      if (!passwordAdminValida(body.password)) {
        return NextResponse.json({ error: `Usa entre ${MIN_ADMIN_PASSWORD} y ${MAX_ADMIN_PASSWORD} caracteres para la contraseña.` }, { status: 400 });
      }
      const token = await guardarPasswordAdmin(email, body.codigo, body.password, propietario, finalidad);
      if (!token) {
        return NextResponse.json({ error: 'Código inválido o vencido. Puedes pedir uno nuevo.' }, { status: 401 });
      }
      after(async () => {
        await limpiarSesionesAdmin().catch(() => console.error('[admin] No se pudieron limpiar las sesiones vencidas.'));
      });
      return responderInicioSesion(token);
    }
    if (!estadoConfiguracionCorreo().configurado) {
      return NextResponse.json({ error: 'El envío de códigos aún no está disponible.' }, { status: 503 });
    }
    after(async () => {
      try {
        const codigo = await solicitarCodigoAdmin(email, propietario, finalidad);
        if (codigo) await enviarCodigoAdmin(email, codigo, finalidad);
      } catch {
        console.error('[admin] No se pudo emitir el código de acceso.');
      }
    });
    return NextResponse.json({ ok: true }, { status: 202, headers: { 'Cache-Control': 'no-store' } });
  } catch {
    return NextResponse.json({ error: 'El acceso por correo no está disponible. Intenta más tarde.' }, { status: 503 });
  }
}
