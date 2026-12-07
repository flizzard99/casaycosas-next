export function registrarErrorOperacion(etapa: string, codigo: string, pedido?: string, evento?: string) {
  process.stderr.write(`${JSON.stringify({ nivel: 'error', etapa, codigo, pedido, evento })}\n`);
}
