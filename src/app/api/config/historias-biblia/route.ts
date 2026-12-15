import { verificarSesionAdmin } from '@/lib/adminSession';
import { NextRequest, NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import { checkAdminRateLimit } from '@/lib/adminRateLimit';
import { SESSION_COOKIE_NAME } from '@/lib/auth';
import { verifyCsrf } from '@/lib/csrf';
import { saveHistoriasBiblia } from '@/lib/db';
import { MAX_HISTORIAS_BIBLIA } from '@/lib/historiasBiblia';
import { esImagenPublicaR2 } from '@/lib/imagenPublicaR2';
import { BIBLIAS_PERSONALIZADAS } from '@/lib/lineas';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function PUT(req: NextRequest) {
  if (!checkAdminRateLimit(req)) return NextResponse.json({ error: 'Demasiadas solicitudes.' }, { status: 429 });
  if (!await verificarSesionAdmin(req.cookies.get(SESSION_COOKIE_NAME)?.value) || !verifyCsrf(req)) {
    return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
  }
  const datos = await req.json().catch(() => null);
  if (!Array.isArray(datos) || datos.length > MAX_HISTORIAS_BIBLIA) {
    return NextResponse.json({ error: `Puedes publicar hasta ${MAX_HISTORIAS_BIBLIA} historias.` }, { status: 400 });
  }

  const historias = [];
  for (const dato of datos) {
    const { titulo, relato, antes, despues } = dato ?? {};
    if (typeof titulo !== 'string' || !titulo.trim() || titulo.length > 90 ||
        typeof relato !== 'string' || !relato.trim() || relato.length > 600 ||
        typeof antes !== 'string' || antes.length > 500 || !esImagenPublicaR2(antes) ||
        typeof despues !== 'string' || despues.length > 500 || !esImagenPublicaR2(despues)) {
      return NextResponse.json({ error: 'Cada historia necesita título, relato y sus dos fotos.' }, { status: 400 });
    }
    historias.push({ titulo: titulo.trim(), relato: relato.trim(), antes, despues });
  }

  try {
    await saveHistoriasBiblia(historias);
    revalidatePath(BIBLIAS_PERSONALIZADAS.href);
    return NextResponse.json(historias);
  } catch (error) {
    console.error('[config/historias-biblia]', error);
    return NextResponse.json({ error: 'No se pudieron guardar las historias.' }, { status: 500 });
  }
}
