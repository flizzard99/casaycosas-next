'use client';

import { useEffect, useState, type FormEvent } from 'react';

export default function ReportarProblema() {
  const [abierto, setAbierto] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [aviso, setAviso] = useState<{ texto: string; error?: boolean }>();

  useEffect(() => {
    if (!abierto) return;
    function cerrarConEsc(event: KeyboardEvent) {
      if (event.key === 'Escape') setAbierto(false);
    }
    window.addEventListener('keydown', cerrarConEsc);
    return () => window.removeEventListener('keydown', cerrarConEsc);
  }, [abierto]);

  function abrir() {
    setAviso(undefined);
    setAbierto(true);
  }

  async function enviar(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formulario = event.currentTarget;
    const datos = new FormData(formulario);
    setEnviando(true);
    setAviso(undefined);
    try {
      const respuesta = await fetch('/api/reportes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          descripcion: datos.get('descripcion'),
          contacto: datos.get('contacto'),
          website: datos.get('website'),
          pagina: `${window.location.pathname}${window.location.search}`
        })
      });
      const resultado = await respuesta.json().catch(() => ({}));
      if (!respuesta.ok) throw new Error(resultado.error || 'No pudimos enviar el reporte.');
      formulario.reset();
      setAviso({ texto: '¡Gracias! Recibimos tu reporte y lo revisaremos.' });
      setTimeout(() => setAbierto(false), 2200);
    } catch (error) {
      setAviso({ texto: error instanceof Error ? error.message : 'No pudimos enviar el reporte.', error: true });
    } finally {
      setEnviando(false);
    }
  }

  return (
    <>
      <button type="button" className="shop-footer-link" onClick={abrir}>Reportar un problema</button>

      {abierto && (
        <div className="overlay-tienda" onMouseDown={(e) => { if (e.target === e.currentTarget) setAbierto(false); }}>
          <div role="dialog" aria-modal="true" aria-labelledby="reporte-titulo" className="panel-tienda shop-panel">
            <div className="buscador-campo">
              <h2 id="reporte-titulo" className="flex-1 font-semibold">Reportar un problema</h2>
              <button type="button" onClick={() => setAbierto(false)} className="shop-icon-button" aria-label="Cerrar">✕</button>
            </div>
            <form className="reporte-form" onSubmit={enviar}>
              <label>¿Qué problema encontraste?
                <textarea name="descripcion" required minLength={10} maxLength={2000} disabled={enviando}
                  placeholder="Cuéntanos qué pasó, en qué página estabas y qué esperabas que ocurriera." />
              </label>
              <label>Correo de contacto (opcional)
                <input type="email" name="contacto" maxLength={200} disabled={enviando} placeholder="tu@correo.cl" />
              </label>
              <div className="reporte-trampa" aria-hidden="true">
                <label>No completar<input type="text" name="website" tabIndex={-1} autoComplete="off" /></label>
              </div>
              {aviso && <p role="status" data-error={aviso.error ? 'true' : undefined} className="reporte-aviso">{aviso.texto}</p>}
              <div className="reporte-acciones">
                <button type="button" onClick={() => setAbierto(false)}>Cancelar</button>
                <button type="submit" disabled={enviando}>{enviando ? 'Enviando…' : 'Enviar reporte'}</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
