import { MAX_BOLETA_PDF_BYTES } from './uploadLimits';

export async function leerBoletaPdf(req: Request) {
  if (req.headers.get('content-type')?.split(';')[0] !== 'application/pdf') {
    return { error: 'Selecciona una boleta en formato PDF.', status: 415 } as const;
  }
  const demasiadoGrande = { error: 'La boleta en PDF debe pesar como máximo 2 MB.', status: 413 } as const;
  if (Number(req.headers.get('content-length')) > MAX_BOLETA_PDF_BYTES) return demasiadoGrande;

  const cuerpo = await req.arrayBuffer().catch(() => null);
  if (cuerpo && cuerpo.byteLength > MAX_BOLETA_PDF_BYTES) return demasiadoGrande;
  const archivo = cuerpo && Buffer.from(cuerpo);
  if (!archivo || !/^%PDF-[12]\.\d/.test(archivo.subarray(0, 8).toString('latin1')) ||
    !archivo.subarray(-1024).toString('latin1').trimEnd().endsWith('%%EOF')) {
    return { error: 'El archivo no parece un PDF válido. Revisa la boleta e inténtalo de nuevo.', status: 400 } as const;
  }
  return { archivo };
}
