import { createHash, timingSafeEqual } from 'node:crypto';
import { revalidatePath } from 'next/cache';
import { estadoOperacion, liberarReservasVencidas, registrarMantenimiento } from '@/lib/db';
import { procesarCorreos } from '@/lib/procesarCorreos';
import { revalidarCatalogo } from '@/lib/revalidarCatalogo';
import { registrarErrorOperacion } from '@/lib/registroOperacion';

export const runtime = 'nodejs';
export const maxDuration = 60;

function verificar(req: Request) {
  const secreto = process.env.CRON_SECRET?.trim();
  if (!secreto) return 503;
  const huella = (valor: string) => createHash('sha256').update(valor).digest();
  return timingSafeEqual(huella(req.headers.get('authorization') ?? ''), huella(`Bearer ${secreto}`)) ? null : 401;
}

export async function GET(req: Request) {
  const noAutorizado = verificar(req);
  if (noAutorizado) return new Response(null, { status: noAutorizado });
  try {
    const estado = await estadoOperacion();
    const ultimo = estado.ultimo_mantenimiento;
    const ok = ultimo && Date.now() - new Date(ultimo).getTime() < 15 * 60_000 && !estado.correos_fallidos;
    return Response.json(estado, { status: ok ? 200 : 503, headers: { 'Cache-Control': 'no-store' } });
  } catch {
    return new Response(null, { status: 503 });
  }
}

export async function POST(req: Request) {
  const noAutorizado = verificar(req);
  if (noAutorizado) return new Response(null, { status: noAutorizado });

  try {
    const liberados = await liberarReservasVencidas();
    for (const id of liberados) revalidatePath(`/producto/${id}`);
    if (liberados.length) revalidarCatalogo();
    await procesarCorreos();
    await registrarMantenimiento();
    const { correos_fallidos } = await estadoOperacion();
    return Response.json({ liberados: liberados.length, correos_fallidos }, { headers: { 'Cache-Control': 'no-store' } });
  } catch {
    registrarErrorOperacion('mantenimiento', 'MANTENIMIENTO_FALLO');
    return new Response(null, { status: 503 });
  }
}
