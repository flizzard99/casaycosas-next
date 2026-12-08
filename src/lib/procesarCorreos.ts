import { after } from 'next/server';
import { rutaSeguimiento } from './checkout';
import { finalizarCorreo, obtenerItemsCorreo, tomarCorreosPendientes } from './db';
import { enviarEmailCambioEstado, enviarEmailPedidoCreado, enviarEmailPedidoDespachado } from './email';
import { origenTienda } from './origenTienda';
import { registrarErrorOperacion } from './registroOperacion';

export async function procesarCorreos(pedidoId?: number) {
  const origen = origenTienda();
  const correos = await tomarCorreosPendientes(pedidoId);

  await Promise.all(correos.map(async ({ id, pedido, evento, intento, generacion, boleta_pdf }) => {
    const finalizar = (resultado: Parameters<typeof finalizarCorreo>[3]) => finalizarCorreo(id, intento, generacion, resultado);
    if (pedido.eliminado_at || !pedido.cliente_email ||
      (evento === 'creado' && ['expirado', 'cancelado'].includes(pedido.estado)) ||
      (evento === 'confirmado' && pedido.pago_estado === 'revision') ||
      (evento === 'boleta' && (!boleta_pdf || pedido.estado !== 'confirmado' || pedido.pago_estado === 'revision')) ||
      (evento === 'despachado' && pedido.pago_estado === 'revision')) {
      await finalizar({ omitir: true });
      return;
    }

    let resultado: Awaited<ReturnType<typeof enviarEmailPedidoCreado>> | undefined;
    if (origen) {
      const url = origen + rutaSeguimiento(pedido.codigo_publico, pedido.pago_referencia);
      const clave = `pedido-${pedido.codigo_publico}-${evento}${generacion ? `-${generacion}` : ''}`;
      if (evento === 'creado') {
        const items = await obtenerItemsCorreo(pedido);
        resultado = await enviarEmailPedidoCreado({ ...pedido, items }, url, clave);
      } else if (evento === 'despachado') {
        resultado = await enviarEmailPedidoDespachado(pedido, url, clave);
      } else {
        resultado = await enviarEmailCambioEstado({ ...pedido, estado: evento === 'boleta' ? 'confirmado' : evento }, url, clave, boleta_pdf ?? undefined);
      }
    }

    const error = resultado?.ok === false ? resultado.codigo : !origen ? 'ORIGEN_AUSENTE' : 'RESEND_ID_AUSENTE';
    const estado = await finalizar(resultado?.ok && resultado.id ? { proveedorId: resultado.id } : { error });
    if (estado === 'fallido') registrarErrorOperacion('correo', error, pedido.codigo_publico, evento);
  }));
}

export function programarCorreos(pedidoId: number) {
  after(async () => {
    try {
      await procesarCorreos(pedidoId);
    } catch {
      registrarErrorOperacion('correo', 'COLA_CORREO_FALLO');
    }
  });
}
