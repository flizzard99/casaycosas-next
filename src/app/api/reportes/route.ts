import { NextRequest, NextResponse } from 'next/server';
import { crearReporteProblema, listarReportesProblema } from '@/lib/db';
import { obtenerSesionAdmin } from '@/lib/adminSession';
import { SESSION_COOKIE_NAME } from '@/lib/auth';
import { checkAdminRateLimit } from '@/lib/adminRateLimit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const headers = { 'Cache-Control': 'private, no-store' };

function texto(valor: unknown, max: number) {
  return typeof valor === 'string' ? valor.trim().slice(0, max) : '';
}

export async function POST(req: NextRequest) {
  if (!checkAdminRateLimit(req, 5, 10 * 60_000)) {
    return NextResponse.json({ error: 'Ya recibimos varios reportes. Intenta nuevamente en unos minutos.' }, { status: 429, headers });
  }
  const datos = await req.json().catch(() => null);
  if (!datos || typeof datos !== 'object') return NextResponse.json({ error: 'Solicitud inválida.' }, { status: 400, headers });
  if (texto(datos.website, 200)) return NextResponse.json({ ok: true }, { headers });

  const descripcion = texto(datos.descripcion, 2000);
  const contacto = texto(datos.contacto, 200);
  const pagina = texto(datos.pagina, 300);
  if (descripcion.length < 10) return NextResponse.json({ error: 'Describe el problema con al menos 10 caracteres.' }, { status: 400, headers });
  if (contacto && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contacto)) {
    return NextResponse.json({ error: 'Revisa el correo de contacto.' }, { status: 400, headers });
  }

  try {
    const id = await crearReporteProblema({ descripcion, contacto: contacto || null, pagina: pagina || null });
    return NextResponse.json({ ok: true, id }, { status: 201, headers });
  } catch {
    return NextResponse.json({ error: 'No pudimos enviar el reporte. Intenta nuevamente.' }, { status: 500, headers });
  }
}

export async function GET(req: NextRequest) {
  const sesion = await obtenerSesionAdmin(req.cookies.get(SESSION_COOKIE_NAME)?.value);
  if (!sesion) return NextResponse.json({ error: 'No autorizado.' }, { status: 403, headers });
  try {
    return NextResponse.json(await listarReportesProblema(), { headers });
  } catch {
    return NextResponse.json({ error: 'No se pudieron cargar los reportes.' }, { status: 500, headers });
  }
}
