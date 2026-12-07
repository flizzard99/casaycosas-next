# Lanzamiento y operación de Casa y Cosas

## Preparar integraciones

1. En Vercel, configurar una base de desarrollo separada para Preview, credenciales de prueba de Mercado Pago y `MP_SANDBOX=true`. Usar un comprador de prueba y una URL HTTPS accesible para los webhooks. Verificar que el entorno de pruebas sirve `X-Robots-Tag: noindex`.
2. En Resend, verificar el dominio del remitente, configurar `RESEND_API_KEY` y `RESEND_FROM`, y registrar el webhook `/api/correo/resend` para `email.sent`, `email.delivered`, `email.bounced`, `email.failed` y `email.suppressed`. Guardar el secreto de firma en Vercel como `RESEND_WEBHOOK_SECRET`. Probar desde **Administración → Pedidos → Estado de pagos y correos** y comprobar recepción en el buzón.
3. Habilitar `pg_cron` y `pg_net` en Supabase. Generar un secreto aleatorio de al menos 32 caracteres, guardarlo en Vercel como `CRON_SECRET` y en Vault como `casaycosas_operacion_token`. Guardar la URL HTTPS completa de `/api/operacion` en Vault como `casaycosas_operacion_url`. Usar el dominio de Vercel durante la preparación. Ejecutar [el script de Supabase Cron](../scripts/supabase-operacion.sql) y verificar el último mantenimiento en el panel después de cinco minutos. Cada entorno que procese ventas requiere su propio trabajo programado.
4. Configurar una comprobación autenticada de `GET /api/operacion` con el mismo secreto y un aviso a los dueños por HTTP 503. Se considera degradado si han pasado 15 minutos sin mantenimiento o hay correos fallidos o rebotados. Revisar el resultado HTTP de la solicitud de Cron además del estado de la tarea SQL.

## Revisar la operación

- **Productos.** En Administración, filtrar por **Pendientes de revisión**. Revisar en cada ficha categoría, oferta, variantes, stock y fotos. Registrar la revisión después de corregirla o decidir que queda agotada, sin venta u oculta. Los cambios en la ficha reinician su revisión. Las ventas ordinarias no cambian la revisión por sí solas.
- **Pedidos.** Para tarjeta, conciliar el código y monto con Mercado Pago. Para transferencia, verificar el abono en la cuenta antes de confirmar. Revisar pagos tardíos, con montos distintos o duplicados con el proveedor antes de preparar el pedido.
- **Facturación manual.** Contabilidad confirma el tratamiento de tarjeta y transferencia y el procedimiento para boletas, facturas y notas de crédito. Emitir en la herramienta tributaria aprobada y registrar tipo, folio y fecha en **Correos y documentos tributarios**. Conciliar con el pedido y conservar el documento según el procedimiento tributario.
- **Despacho y devoluciones.** Confirmar la cobertura de Blue Express, tarifa, plazos, responsable y contacto de posventa. Cargar el código de seguimiento al entregar al transportista. Coordinar la entrega sin envío por WhatsApp. Para un reembolso, verificar el pago original, registrar la devolución en el medio acordado y emitir la nota de crédito cuando corresponda.
- **Privacidad.** Validar el domicilio, el canal y los plazos con los dueños y contabilidad. Seguir el [procedimiento de privacidad](operacion-privacidad.md). Verificar RLS y roles de Supabase, y restaurar un respaldo en una base aislada antes de aprobar la apertura. Ejecutar anonimización o supresión únicamente con plazos y excepciones aprobados.

## Aceptación y apertura

1. Probar tarjeta con despacho y transferencia sin despacho. Verificar precio final, aviso de confirmación, seguimiento por código y correo en otro navegador, despacho o entrega y devolución. Cubrir rechazo, abandono, pago tardío, eventos duplicados, fallo de envío y reintento. Confirmar que las reservas se liberan una sola vez.
2. Validar DNS y TLS de `casaycosas.cl` y `www.casaycosas.cl`. Confirmar la redirección del dominio raíz a `www`, usar `https://www.casaycosas.cl` como `NEXT_PUBLIC_SITE_URL`, y revisar el sitemap y los enlaces de Resend y Mercado Pago. Cambiar la URL de mantenimiento a la nueva URL cuando esté activa.
3. Con el catálogo completo revisado y la aprobación de los dueños, activar `TIENDA_PUBLICADA=true` y desplegar con credenciales de producción. Completar una venta controlada de bajo monto y conciliar cobro, correo, panel y documento tributario. Ante un fallo crítico, activar `TIENDA_PAUSAR_COMPRAS=true` y desplegar. Mantener el acceso al seguimiento y los webhooks mientras se concilian los pedidos ya ingresados.
4. Registrar durante la primera semana los pagos en revisión, reservas, avisos fallidos, despachos y documentos pendientes. Elegir una integración DTE después de validar el procedimiento manual.
