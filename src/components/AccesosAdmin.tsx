'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { adminFetch } from '@/lib/adminFetch';
import type { CuentaAdmin } from '@/lib/adminAccounts';

const endpoint = '/api/auth/cuentas';

export default function AccesosAdmin({ propietario }: { propietario: string }) {
  const [cuentas, setCuentas] = useState<CuentaAdmin[] | null>(null);
  const [email, setEmail] = useState('');
  const [quitar, setQuitar] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState('');
  const [aviso, setAviso] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    adminFetch(endpoint, { signal: controller.signal })
      .then(async respuesta => {
        if (!respuesta.ok) throw new Error();
        setCuentas(await respuesta.json());
      })
      .catch(() => {
        if (!controller.signal.aborted) setError('No se pudieron cargar las cuentas.');
      });
    return () => controller.abort();
  }, []);

  async function cambiar(metodo: 'POST' | 'DELETE', correo: string) {
    setOcupado(true);
    setError('');
    setAviso('');
    try {
      const respuesta = await adminFetch(endpoint, {
        method: metodo,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: correo })
      });
      const datos = await respuesta.json();
      if (!respuesta.ok) throw new Error(datos.error);
      setCuentas(datos);
      if (metodo === 'POST') {
        setEmail('');
        setAviso('Correo autorizado. La persona ya puede usar «Crear contraseña» en /admin.');
      } else {
        setQuitar('');
        setAviso('Acceso retirado y sesiones cerradas.');
      }
    } catch (error) {
      setError(error instanceof Error && error.message ? error.message : 'No se pudo actualizar el acceso.');
    } finally {
      setOcupado(false);
    }
  }

  function autorizar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    void cambiar('POST', email);
  }

  return (
    <section className="max-w-3xl space-y-6 rounded-xl border border-verde-noche/10 bg-white p-4 sm:p-6">
      <div>
        <h2 className="text-lg font-semibold">Cuentas del panel</h2>
        <p className="mt-1 text-sm">Cuenta propietaria <strong className="break-all">{propietario}</strong></p>
      </div>
      <form onSubmit={autorizar} className="flex flex-wrap items-end gap-3">
        <label className="grid min-w-0 flex-1 basis-52 gap-1.5 text-sm font-medium">
          Correo de la persona
          <input type="email" required maxLength={254} value={email} onChange={e => setEmail(e.target.value)}
            className="min-h-11 min-w-0 rounded-lg border border-verde-noche/20 px-3" />
        </label>
        <button type="submit" disabled={ocupado} className="min-h-11 rounded-lg bg-verde-oscuro px-4 text-sm font-semibold text-white disabled:opacity-60">
          Autorizar acceso
        </button>
      </form>
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      {aviso && <p role="status" className="text-sm">{aviso}</p>}
      {cuentas?.length ? (
        <ul className="divide-y divide-verde-noche/10 border-t border-verde-noche/10">
          {cuentas.map(cuenta => (
            <li key={cuenta.email} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
              <div className="min-w-0">
                <p className="break-all font-medium">{cuenta.email}</p>
                <p className="text-xs">{cuenta.tienePassword ? 'Cuenta activa' : cuenta.verificada ? 'Contraseña pendiente' : 'Pendiente de verificar'}</p>
              </div>
              {quitar === cuenta.email ? (
                <div className="flex flex-wrap gap-3">
                  <button type="button" disabled={ocupado} onClick={() => void cambiar('DELETE', cuenta.email)}
                    className="min-h-11 font-semibold text-red-700 underline">Confirmar retiro</button>
                  <button type="button" disabled={ocupado} onClick={() => setQuitar('')} className="min-h-11 underline">Cancelar</button>
                </div>
              ) : <button type="button" disabled={ocupado} onClick={() => setQuitar(cuenta.email)}
                className="min-h-11 font-medium underline">Retirar acceso</button>}
            </li>
          ))}
        </ul>
      ) : cuentas && <p className="text-sm">Aún no hay otras cuentas autorizadas.</p>}
    </section>
  );
}
