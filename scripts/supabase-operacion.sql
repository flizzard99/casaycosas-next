-- Ejecutar en el SQL Editor de Supabase. Crear antes los secretos en Vault.
DO $configuracion$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM vault.decrypted_secrets
    WHERE name = 'casaycosas_operacion_url' AND decrypted_secret ~ '^https://[^/]+/api/operacion$'
  ) OR NOT EXISTS (
    SELECT 1 FROM vault.decrypted_secrets
    WHERE name = 'casaycosas_operacion_token' AND length(trim(decrypted_secret)) >= 32
  ) THEN
    RAISE EXCEPTION 'Configura la URL HTTPS y el token de mantenimiento en Supabase Vault.';
  END IF;
END;
$configuracion$;

SELECT cron.schedule('casaycosas-operacion', '*/5 * * * *', $trabajo$
  SELECT net.http_post(
    url := (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'casaycosas_operacion_url'),
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || (SELECT trim(decrypted_secret) FROM vault.decrypted_secrets WHERE name = 'casaycosas_operacion_token')
    ),
    timeout_milliseconds := 55000
  );
$trabajo$);
