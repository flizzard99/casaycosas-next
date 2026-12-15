'use client';

import AdminIcon from './AdminIcon';
import { useState } from 'react';

export default function AdminLogin({ modo, onSuccess }: { modo: 'correo' | 'clave'; onSuccess: () => void }) {
  const [email, setEmail] = useState('');
  const [codigo, setCodigo] = useState('');
  const [enviado, setEnviado] = useState(false);
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [cargando, setCargando] = useState(false);
  const [mostrarPass, setMostrarPass] = useState(false);

  async function enviar(reenviar = false) {
    setError('');
    setCargando(true);
    try {
      const validarCodigo = modo === 'correo' && enviado && !reenviar;
      const datos = modo === 'clave' ? { password } : validarCodigo ? { email, codigo } : { email };
      const res = await fetch(modo === 'correo' ? '/api/auth/codigo' : '/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(datos)
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'No se pudo iniciar sesión');
        return;
      }
      if (modo === 'clave' || validarCodigo) onSuccess();
      else {
        setCodigo('');
        setEnviado(true);
      }
    } catch {
      setError('Error de conexión. Intenta de nuevo.');
    } finally {
      setCargando(false);
    }
  }

  return (
    <div className="min-h-screen bg-crema flex items-center justify-center px-6">
      <form onSubmit={e => { e.preventDefault(); void enviar(); }} className="bg-white rounded-lg shadow-md p-8 w-full max-w-sm">
        <h1 className="font-display text-2xl text-verde-noche mb-1">Panel de administración</h1>
        <p className="text-sm text-verde-noche/60 mb-6">Casa y Cosas</p>
        {modo === 'correo' ? (
          <div className="mb-4 grid gap-3">
            <label className="grid gap-1.5 text-sm font-medium">
              Correo
              <input autoComplete="email" type="email" required maxLength={254} value={email} readOnly={enviado}
                onChange={e => setEmail(e.target.value)} className="min-h-11 rounded-md border border-verde-noche/20 px-3" />
            </label>
            {enviado ? (
              <>
                <p role="status" className="text-sm text-verde-noche/80">Si tu correo tiene acceso, recibirás un código válido por 10 minutos.</p>
                <label className="grid gap-1.5 text-sm font-medium">
                  Código de ocho dígitos
                  <input autoFocus autoComplete="one-time-code" inputMode="numeric" pattern="[0-9]{8}" required maxLength={8}
                    value={codigo} onChange={e => setCodigo(e.target.value.replace(/\D/g, ''))}
                    className="min-h-11 rounded-md border border-verde-noche/20 px-3 tabular-nums" />
                </label>
              </>
            ) : <p className="text-sm text-verde-noche/80">Ingresa con un correo autorizado por la tienda.</p>}
          </div>
        ) : <>
        <label htmlFor="admin-password" className="block text-sm font-medium text-verde-noche mb-1.5">Contraseña</label>
        <div className="relative mb-4">
          <input
            id="admin-password"
            name="password"
            autoComplete="current-password"
            required
            aria-invalid={!!error}
            aria-describedby={error ? 'admin-login-error' : undefined}
            type={mostrarPass ? 'text' : 'password'}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="w-full px-4 py-2.5 pr-12 rounded-md border border-verde-noche/20 focus:outline-none focus:ring-2 focus:ring-verde"
            autoFocus
          />
          <button
            type="button"
            onClick={() => setMostrarPass((v) => !v)}
            className="absolute right-1 top-1/2 grid size-10 -translate-y-1/2 place-items-center rounded-lg hover:bg-crema/60"
            aria-label={mostrarPass ? 'Ocultar contraseña' : 'Mostrar contraseña'}
          >
            <AdminIcon name={mostrarPass ? 'oculto' : 'visible'} className="size-5" />
          </button>
        </div>
        </>}
        {error && <p id="admin-login-error" role="alert" className="text-sm text-red-600 mb-4">{error}</p>}
        <button
          type="submit"
          disabled={cargando}
          className="inline-flex w-full items-center justify-center gap-2 bg-verde-oscuro text-white font-semibold py-2.5 rounded-md hover:bg-verde-oscuro disabled:opacity-60"
        >
          <AdminIcon name="candado" /> {cargando ? 'Un momento…' : modo === 'correo' && !enviado ? 'Enviar código' : 'Ingresar'}
        </button>
        {modo === 'correo' && enviado && (
          <div className="mt-3 flex flex-wrap justify-between gap-2 text-sm">
            <button type="button" disabled={cargando} className="min-h-10 underline" onClick={() => {
              setEnviado(false);
              setCodigo('');
              setError('');
            }}>Cambiar correo</button>
            <button type="button" disabled={cargando} className="min-h-10 underline" onClick={() => void enviar(true)}>Reenviar código</button>
          </div>
        )}
      </form>
    </div>
  );
}
