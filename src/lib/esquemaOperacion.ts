export type EventoCorreo = 'creado' | 'confirmado' | 'cancelado' | 'despachado' | 'boleta';
export type EstadoCorreo = 'pendiente' | 'aceptado' | 'entregado' | 'rebotado' | 'fallido' | 'omitido';
export type CorreoPedido = { id: number; evento: EventoCorreo; estado: EstadoCorreo; intentos: number; error: string | null; retenido?: boolean };
export type DocumentoPedido = { tipo: 'boleta' | 'factura' | 'nota_credito'; folio: string; fecha: string };
export type EstadoReporte = 'abierto' | 'en_proceso' | 'resuelto' | 'descartado';
export type ReporteProblema = {
  id: number; created_at: string; descripcion: string; contacto: string | null;
  pagina: string | null; estado: EstadoReporte; resuelto_at: string | null;
};

export const esquemaOperacion = `
  ALTER TABLE public.pedidos ADD COLUMN IF NOT EXISTS documentos_tributarios JSONB NOT NULL DEFAULT '[]'::jsonb;
  CREATE TABLE IF NOT EXISTS public.correo_pedidos (
    id SERIAL PRIMARY KEY,
    pedido_id INTEGER NOT NULL REFERENCES public.pedidos(id) ON DELETE CASCADE,
    evento TEXT NOT NULL CONSTRAINT correo_pedidos_evento_valido CHECK (evento IN ('creado', 'confirmado', 'cancelado', 'despachado', 'boleta')),
    estado TEXT NOT NULL DEFAULT 'pendiente' CHECK (estado IN ('pendiente', 'aceptado', 'fallido', 'omitido')),
    intentos INTEGER NOT NULL DEFAULT 0,
    generacion INTEGER NOT NULL DEFAULT 0,
    proximo_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    proveedor_id TEXT,
    error TEXT,
    UNIQUE (pedido_id, evento)
  );
  ALTER TABLE public.correo_pedidos ADD COLUMN IF NOT EXISTS boleta_pdf BYTEA;
  DO $correo$
  BEGIN
    IF NOT EXISTS (
      SELECT 1 FROM pg_constraint
      WHERE conrelid = 'public.correo_pedidos'::regclass AND conname = 'correo_pedidos_evento_valido'
    ) THEN
      ALTER TABLE public.correo_pedidos
        DROP CONSTRAINT IF EXISTS correo_pedidos_evento_check,
        ADD CONSTRAINT correo_pedidos_evento_valido CHECK (evento IN ('creado', 'confirmado', 'cancelado', 'despachado', 'boleta'));
    END IF;
  END $correo$;
  ALTER TABLE public.correo_pedidos ENABLE ROW LEVEL SECURITY;
  CREATE INDEX IF NOT EXISTS correo_pedidos_pendientes_idx ON public.correo_pedidos(proximo_at) WHERE estado = 'pendiente';
  CREATE TABLE IF NOT EXISTS public.correo_entregas (
    proveedor_id TEXT PRIMARY KEY,
    estado TEXT NOT NULL CHECK (estado IN ('aceptado', 'entregado', 'rebotado')),
    evento_at TIMESTAMPTZ NOT NULL,
    registrado_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  );
  ALTER TABLE public.correo_entregas ENABLE ROW LEVEL SECURITY;
  CREATE TABLE IF NOT EXISTS public.operacion_tienda (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    ultimo_mantenimiento TIMESTAMPTZ NOT NULL
  );
  ALTER TABLE public.operacion_tienda ENABLE ROW LEVEL SECURITY;
  CREATE TABLE IF NOT EXISTS public.reportes_problemas (
    id SERIAL PRIMARY KEY,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    descripcion TEXT NOT NULL CHECK (char_length(descripcion) BETWEEN 1 AND 2000),
    contacto TEXT,
    pagina TEXT,
    estado TEXT NOT NULL DEFAULT 'abierto' CHECK (estado IN ('abierto', 'en_proceso', 'resuelto', 'descartado')),
    resuelto_at TIMESTAMPTZ
  );
  ALTER TABLE public.reportes_problemas ENABLE ROW LEVEL SECURITY;

  CREATE OR REPLACE FUNCTION public.registrar_correo_pedido() RETURNS trigger
    LANGUAGE plpgsql SET search_path = '' AS $operacion$
  DECLARE aviso text;
  BEGIN
    IF NULLIF(NEW.cliente_email, '') IS NULL OR NEW.eliminado_at IS NOT NULL THEN
      RETURN NEW;
    END IF;
    IF TG_OP = 'INSERT' THEN
      IF NEW.metodo_pago = 'transferencia' THEN aviso := 'creado'; END IF;
    ELSIF NEW.pago_url IS NOT NULL AND OLD.pago_url IS NULL THEN aviso := 'creado';
    ELSIF NEW.estado = 'confirmado' AND OLD.estado IS DISTINCT FROM NEW.estado THEN aviso := 'confirmado';
    ELSIF NEW.estado = 'cancelado' AND OLD.estado IS DISTINCT FROM NEW.estado
      AND (NEW.metodo_pago = 'transferencia' OR NEW.pago_referencia IS NULL) THEN aviso := 'cancelado';
    ELSIF NEW.despachado_at IS NOT NULL AND OLD.despachado_at IS NULL THEN aviso := 'despachado';
    END IF;
    IF aviso IS NOT NULL THEN
      INSERT INTO public.correo_pedidos (pedido_id, evento, proximo_at)
        VALUES (NEW.id, aviso, CASE
          WHEN aviso = 'confirmado' AND COALESCE(NEW.metodo_pago, CASE WHEN NEW.pago_referencia IS NOT NULL THEN 'tarjeta' END) = 'tarjeta'
          THEN 'infinity'::timestamptz ELSE NOW() END)
        ON CONFLICT (pedido_id, evento) DO NOTHING;
    END IF;
    RETURN NEW;
  END;
  $operacion$;
  CREATE OR REPLACE TRIGGER pedidos_registrar_correo
    AFTER INSERT OR UPDATE OF pago_url, estado, despachado_at ON public.pedidos
    FOR EACH ROW EXECUTE FUNCTION public.registrar_correo_pedido();
`;
