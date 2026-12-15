'use client';

import { useEffect, useState } from 'react';
import dynamic from 'next/dynamic';
import AdminLogin from '@/components/AdminLogin';

const AdminDashboard = dynamic(() => import('@/components/AdminDashboard'), { ssr: false });

export default function AdminPageClient() {
  const [acceso, setAcceso] = useState<{
    authenticated: boolean;
    modo: 'correo' | 'clave';
    sesion: { email: string | null; propietario: boolean } | null;
  } | null>(null);

  function verificarSesion() {
    fetch('/api/auth/me')
      .then((response) => response.json())
      .then(setAcceso)
      .catch(() => setAcceso({ authenticated: false, modo: 'correo', sesion: null }));
  }

  useEffect(() => {
    verificarSesion();
  }, []);

  if (acceso === null) {
    return (
      <div className="min-h-screen bg-crema flex items-center justify-center">
        <p className="text-sm text-verde-noche/60">Cargando…</p>
      </div>
    );
  }

  if (!acceso.authenticated || !acceso.sesion) {
    return <AdminLogin modo={acceso.modo} onSuccess={verificarSesion} />;
  }

  return <AdminDashboard sesion={acceso.sesion} onLogout={verificarSesion} />;
}
