export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

import { after, NextRequest, NextResponse } from 'next/server';
import { Redis } from '@upstash/redis';
import { checkPassword, createSessionToken } from '@/lib/auth';
import { correoPropietario, iniciarSesionConPassword, limpiarSesionesAdmin, modoAdmin, normalizarCorreoAdmin } from '@/lib/adminAccounts';
import { checkAdminRateLimit } from '@/lib/adminRateLimit';
import { MAX_ADMIN_PASSWORD } from '@/lib/adminPassword';
import { responderInicioSesion } from '@/lib/adminSession';

const MAX_INTENTOS = 5;
const VENTANA_SEG = 15 * 60;

function getRedis(): Redis | null {
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) return null;
  return new Redis({ url, token });
}

async function checkRateLimit(ip: string): Promise<boolean> {
  const redis = getRedis();
  if (!redis) return true;
  try {
    const key = `rl:login:${ip}`;
    const count = (await redis.get<number>(key)) ?? 0;
    return count < MAX_INTENTOS;
  } catch {
    return true;
  }
}

async function registerFailedAttempt(ip: string) {
  const redis = getRedis();
  if (!redis) return;
  try {
    const key = `rl:login:${ip}`;
    const count = await redis.incr(key);
    if (count === 1) await redis.expire(key, VENTANA_SEG);
  } catch {
    // no-op
  }
}

async function clearAttempts(ip: string) {
  const redis = getRedis();
  if (!redis) return;
  try {
    await redis.del(`rl:login:${ip}`);
  } catch {
    // no-op
  }
}

function getClientIp(req: NextRequest): string {
  const forwarded = req.headers.get('x-forwarded-for');
  if (forwarded) return forwarded.split(',')[0].trim();
  return 'unknown';
}

export async function POST(req: NextRequest) {
  if (req.headers.get('sec-fetch-site') === 'cross-site' || !req.headers.get('content-type')?.startsWith('application/json')) {
    return NextResponse.json({ error: 'Solicitud inválida.' }, { status: 400 });
  }
  if (!checkAdminRateLimit(req, 20, 60_000)) {
    return NextResponse.json({ error: 'Demasiados intentos. Espera un momento.' }, { status: 429 });
  }
  const ip = getClientIp(req);

  const permitido = await checkRateLimit(ip);
  if (!permitido) {
    return NextResponse.json(
      { error: 'Demasiados intentos. Espera unos minutos e inténtalo de nuevo.' },
      { status: 429 }
    );
  }

  const body = await req.json().catch(() => null);

  if (modoAdmin() === 'correo') {
    const propietario = correoPropietario();
    if (!propietario || !process.env.SESSION_SECRET) {
      return NextResponse.json({ error: 'El acceso al panel aún no está disponible.' }, { status: 503 });
    }
    const email = normalizarCorreoAdmin(body?.email);
    const password = body?.password;
    const error = 'Revisa tu correo y contraseña. Si es tu primer ingreso, selecciona «Crear contraseña».';
    if (!email || typeof password !== 'string' || !password || password.length > MAX_ADMIN_PASSWORD * 2) {
      return NextResponse.json({ error }, { status: 401 });
    }
    try {
      const token = await iniciarSesionConPassword(email, password, propietario);
      if (!token) {
        await registerFailedAttempt(ip);
        return NextResponse.json({ error }, { status: 401 });
      }
      await clearAttempts(ip);
      after(async () => {
        await limpiarSesionesAdmin().catch(() => console.error('[admin] No se pudieron limpiar las sesiones vencidas.'));
      });
      return responderInicioSesion(token);
    } catch {
      return NextResponse.json({ error: 'No se pudo iniciar sesión. Intenta más tarde.' }, { status: 503 });
    }
  }

  if (!process.env.ADMIN_PASSWORD) {
    await registerFailedAttempt(ip);
    return NextResponse.json({ error: 'ADMIN_PASSWORD no configurada en el servidor' }, { status: 500 });
  }

  if (typeof body?.password !== 'string' || !checkPassword(body.password)) {
    await registerFailedAttempt(ip);
    return NextResponse.json({ error: 'Contraseña incorrecta' }, { status: 401 });
  }

  await clearAttempts(ip);
  return responderInicioSesion(createSessionToken());
}
