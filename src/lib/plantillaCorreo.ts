import { tienda } from './config';

type DatosCorreo = {
  origen: string | null;
  asunto: string;
  estado: string;
  titulo: string;
  mensaje: string;
  filas?: { etiqueta: string; valor: string }[];
  pedido?: { codigo: string; total: string };
  accion?: { texto: string; url: string };
  boletaAdjunta?: string;
};

function escapar(texto: string) {
  return texto.replace(/[&<>"']/g, signo => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[signo]!);
}

export function plantillaCorreo({ origen, asunto, estado, titulo, mensaje, filas = [], pedido, accion, boletaAdjunta }: DatosCorreo) {
  const vistaPrevia = boletaAdjunta ? 'Encontrarás tu boleta en los archivos adjuntos de este correo.' : estado;
  const html = `<!doctype html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${escapar(asunto)}</title></head>
<body style="margin:0;background:#f5f2eb;color:#272c23;font-family:Arial,Helvetica,sans-serif;-webkit-text-size-adjust:100%">
  <div style="display:none;font-size:1px;line-height:1px;max-height:0;max-width:0;opacity:0;overflow:hidden;mso-hide:all">${escapar(pedido ? `${vistaPrevia} · Pedido ${pedido.codigo}` : vistaPrevia)}</div>
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" bgcolor="#f5f2eb">
    <tr><td align="center" style="padding:24px 12px">
      <!--[if mso]><table role="presentation" width="580" align="center" cellpadding="0" cellspacing="0"><tr><td><![endif]-->
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" bgcolor="#fffcf7" style="width:100%;max-width:580px;border:1px solid #d6cebf;border-collapse:separate;border-radius:16px">
        <tr><td bgcolor="#263829" style="padding:16px 24px;border-radius:15px 15px 0 0;color:#fffdf5">
          <table role="presentation" cellspacing="0" cellpadding="0" border="0"><tr>
            ${origen ? `<td style="padding-right:12px"><img src="${escapar(origen)}/oveja-logo.png" width="38" height="40" alt="" style="display:block;border:0"></td>` : ''}
            <td style="font-size:20px;font-weight:bold;color:#fffdf5">Casa y Cosas</td>
          </tr></table>
        </td></tr>
        <tr><td style="padding:24px">
          <p style="margin:0 0 8px;color:#355040;font-size:13px;line-height:20px;font-weight:bold">${escapar(estado)}</p>
          <h1 style="margin:0 0 14px;font-size:27px;line-height:34px;color:#272c23">${escapar(titulo)}</h1>
          <p style="margin:0 0 20px;font-size:16px;line-height:24px;color:#565a4c">${escapar(mensaje)}</p>
          ${boletaAdjunta ? `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"><tr><td style="padding-bottom:24px">
            <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" bgcolor="#e7eddf"
              style="border:1px solid #a8b79d;border-left:4px solid #355040;border-radius:10px">
              <tr><td style="padding:16px">
                <p style="margin:0 0 6px;color:#355040;font-size:13px;line-height:18px;font-weight:bold">PDF adjunto</p>
                <p style="margin:0 0 6px;color:#263829;font-size:18px;line-height:24px;font-weight:bold;overflow-wrap:anywhere;word-break:break-word">${escapar(boletaAdjunta)}</p>
                <p style="margin:0;color:#355040;font-size:14px;line-height:21px">Abre o descarga tu boleta desde los archivos adjuntos de este correo.</p>
              </td></tr>
            </table>
          </td></tr></table>` : ''}
          ${pedido || filas.length ? `<table width="100%" cellspacing="0" cellpadding="0" border="0" bgcolor="#f5f2eb" style="border-radius:10px">
            ${pedido ? `<tr><th scope="col" colspan="2" align="left" style="padding:14px 14px 8px;font-size:14px;color:#355040">Pedido ${escapar(pedido.codigo)}</th></tr>` : ''}
            ${filas.map(({ etiqueta, valor }) => `<tr><th scope="row" align="left" style="padding:8px 0 8px 14px;text-align:left;font-size:14px;line-height:20px;font-weight:normal;overflow-wrap:anywhere">${escapar(etiqueta)}</th><td align="right" style="padding:8px 14px;font-size:14px;line-height:20px;overflow-wrap:anywhere">${escapar(valor)}</td></tr>`).join('')}
            ${pedido ? `<tr><th scope="row" align="left" style="padding:12px 0 14px 14px;text-align:left;font-size:14px;border-top:1px solid #d6cebf">Total del pedido</th><td align="right" style="padding:12px 14px 14px;font-size:16px;font-weight:bold;border-top:1px solid #d6cebf">${escapar(pedido.total)}</td></tr>` : ''}
          </table>` : ''}
          ${accion && boletaAdjunta ? `<p style="margin:20px 0 0;font-size:15px;line-height:22px"><a href="${escapar(accion.url)}" style="color:#355040;font-weight:bold;text-decoration:underline">${escapar(accion.texto)}</a></p>` : accion ? `<table role="presentation" cellspacing="0" cellpadding="0" border="0" style="margin-top:22px"><tr>
            <td bgcolor="#355040" style="border-radius:8px"><a href="${escapar(accion.url)}" style="display:inline-block;padding:13px 18px;color:#fffdf5;font-size:15px;font-weight:bold;text-decoration:none;">${escapar(accion.texto)}</a></td>
          </tr></table>` : ''}
          ${pedido && origen ? `<p style="margin:16px 0 0;font-size:13px;line-height:20px;color:#565a4c">También puedes buscar tu pedido con su código y tu correo en <a href="${escapar(origen)}/seguimiento" style="color:#355040;text-decoration:underline">Seguir mi pedido</a>.</p>` : ''}
        </td></tr>
        <tr><td style="border-top:1px solid #d6cebf;padding:16px 24px;color:#565a4c;font-size:13px;line-height:20px">
          ¿Necesitas ayuda? <a href="${escapar(tienda.whatsappUrl)}" style="color:#355040;text-decoration:underline">Escríbenos por WhatsApp</a>.
        </td></tr>
      </table>
      <!--[if mso]></td></tr></table><![endif]-->
    </td></tr>
  </table>
</body></html>`;

  const text = [titulo, estado, mensaje, boletaAdjunta && `PDF adjunto: ${boletaAdjunta}\nAbre o descarga tu boleta desde los archivos adjuntos de este correo.`,
    pedido && `Pedido ${pedido.codigo}`,
    ...filas.map(({ etiqueta, valor }) => `${etiqueta}: ${valor}`),
    pedido && `Total del pedido: ${pedido.total}`,
    accion && `${accion.texto}: ${accion.url}`,
    pedido && origen && `Buscar por código y correo: ${origen}/seguimiento`,
    `Ayuda por WhatsApp: ${tienda.whatsappUrl}`
  ].filter(Boolean).join('\n\n');

  return { subject: asunto, html, text };
}
