'use client';

import { useState } from 'react';
import { MAX_ADMIN_PASSWORD, MIN_ADMIN_PASSWORD, passwordAdminValida, type FinalidadCodigoAdmin } from '@/lib/adminPassword';
import AdminIcon from './AdminIcon';

const campo = 'min-h-11 w-full rounded-md border border-verde-noche/20 px-3 focus:outline-none focus:ring-2 focus:ring-verde';
type Flujo = 'ingreso' | FinalidadCodigoAdmin;

export default function AdminLogin({ modo, onSuccess }: { modo: 'correo' | 'clave'; onSuccess: () => void }) {
  const [flujo, setFlujo] = useState<Flujo>('ingreso');
  const [email, setEmail] = useState('');
  const [codigo, setCodigo] = useState('');
  const [enviado, setEnviado] = useState(false);
  const [password, setPassword] = useState('');
  const [confirmacion, setConfirmacion] = useState('');
  const [error, setError] = useState('');
  const [cargando, setCargando] = useState(false);
  const [mostrarPass, setMostrarPass] = useState(false);

  const configurando = modo === 'correo' && flujo !== 'ingreso';
  const guardar = configurando && enviado;

  function cambiarFlujo(siguiente: Flujo) {
    setFlujo(siguiente);
    setEnviado(false);
    setCodigo('');
    setPassword('');
    setConfirmacion('');
    setError('');
    setMostrarPass(false);
  }

  async function enviar(reenviar = false) {
    setError('');
    const finalizar = guardar && !reenviar;
    if (finalizar) {
      if (!passwordAdminValida(password)) {
        setError(`Usa entre ${MIN_ADMIN_PASSWORD} y ${MAX_ADMIN_PASSWORD} caracteres.`);
        return;
      }
      if (password !== confirmacion) {
        setError('Las contraseñas deben coincidir.');
        return;
      }
    }

    setCargando(true);
    try {
      const datos = configurando
        ? { email, finalidad: flujo, ...(finalizar ? { codigo, password } : {}) }
        : { email, password };
      const res = await fetch(configurando ? '/api/auth/codigo' : '/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(datos)
      });
      const respuesta = await res.json();
      if (!res.ok) {
        setError(respuesta.error || 'No se pudo completar la solicitud.');
        return;
      }
      if (!configurando || finalizar) onSuccess();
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
    <div className="flex min-h-screen items-center justify-center bg-crema px-4 py-8 sm:px-6">
      <form onSubmit={e => { e.preventDefault(); void enviar(); }} className="w-full max-w-sm rounded-xl bg-white p-6 shadow-md sm:p-8">
        <p className="mb-1 text-sm text-verde-noche/75">Casa y Cosas</p>
        <h1 className="mb-5 font-display text-2xl text-verde-noche">
          {flujo === 'creacion' ? 'Crear contraseña' : flujo === 'recuperacion' ? 'Restablecer contraseña' : 'Panel de administración'}
        </h1>
        <fieldset disabled={cargando} className="grid min-w-0 gap-4">
          {modo === 'correo' && (
            <label className="grid gap-1.5 text-sm font-medium">
              Correo
              <input className={campo} name="email" autoComplete="username" type="email" required maxLength={254}
                value={email} readOnly={guardar} onChange={e => setEmail(e.target.value)} />
            </label>
          )}
          {guardar && (
            <>
              <p role="status" className="text-sm text-verde-noche/80">Si tu correo puede completar esta solicitud, recibirás un código válido por 10 minutos.</p>
              <label className="grid gap-1.5 text-sm font-medium">
                Código de ocho dígitos
                <input className={`${campo} tabular-nums`} autoFocus autoComplete="one-time-code" inputMode="numeric"
                  pattern="[0-9]{8}" required maxLength={8} value={codigo} onChange={e => setCodigo(e.target.value.replace(/\D/g, ''))} />
              </label>
            </>
          )}
          {(!configurando || guardar) && (
            <div className="grid gap-1.5 text-sm font-medium">
              <label htmlFor="admin-password">{guardar ? 'Nueva contraseña' : 'Contraseña'}</label>
              <div className="relative">
                <input id="admin-password" name="password" className={`${campo} pr-12`}
                  autoComplete={guardar ? 'new-password' : 'current-password'} required maxLength={guardar ? MAX_ADMIN_PASSWORD * 2 : undefined}
                  type={mostrarPass ? 'text' : 'password'} value={password} onChange={e => setPassword(e.target.value)}
                  aria-describedby={guardar ? 'admin-password-requisitos' : undefined} />
                <button type="button" onClick={() => setMostrarPass(!mostrarPass)}
                  className="absolute right-1 top-1/2 grid size-10 -translate-y-1/2 place-items-center rounded-lg hover:bg-crema/60"
                  aria-label={mostrarPass ? 'Ocultar contraseña' : 'Mostrar contraseña'}>
                  <AdminIcon name={mostrarPass ? 'oculto' : 'visible'} />
                </button>
              </div>
              {guardar && <p id="admin-password-requisitos" className="text-xs text-verde-noche/80">Usa entre {MIN_ADMIN_PASSWORD} y {MAX_ADMIN_PASSWORD} caracteres.</p>}
            </div>
          )}
          {guardar && (
            <label className="grid gap-1.5 text-sm font-medium">
              Confirmar contraseña
              <input className={campo} name="confirmacion" type="password" autoComplete="new-password" required
                maxLength={MAX_ADMIN_PASSWORD * 2} value={confirmacion} onChange={e => setConfirmacion(e.target.value)} />
            </label>
          )}
          {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
          <button type="submit"
            className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-md bg-verde-oscuro px-3 font-semibold text-white disabled:opacity-60">
            <AdminIcon name="candado" /> {cargando ? 'Un momento…' : guardar ? 'Guardar contraseña' : configurando ? 'Enviar código' : 'Ingresar'}
          </button>
        </fieldset>
        {modo === 'correo' && (
          <div className="mt-3 flex flex-wrap gap-x-4 text-sm">
            {configurando ? (
              <>
                <button type="button" disabled={cargando} className="min-h-11 underline" onClick={() => cambiarFlujo('ingreso')}>Volver al ingreso</button>
                {guardar && <>
                  <button type="button" disabled={cargando} className="min-h-11 underline" onClick={() => cambiarFlujo(flujo)}>Cambiar correo</button>
                  <button type="button" disabled={cargando} className="min-h-11 underline" onClick={() => void enviar(true)}>Reenviar código</button>
                </>}
              </>
            ) : (
              <>
                <button type="button" disabled={cargando} className="min-h-11 underline" onClick={() => cambiarFlujo('creacion')}>Crear contraseña</button>
                <button type="button" disabled={cargando} className="min-h-11 underline" onClick={() => cambiarFlujo('recuperacion')}>¿Olvidaste tu contraseña?</button>
              </>
            )}
          </div>
        )}
      </form>
    </div>
  );
}
