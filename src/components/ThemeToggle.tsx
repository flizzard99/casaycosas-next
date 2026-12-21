'use client';

import { useSyncExternalStore } from 'react';

const PREFERENCIA = '(prefers-color-scheme: dark)';
const CLAVE = 'cyc-tema';
const EVENTO = 'cyc-cambio-tema';

function esOscuro() {
  const preferencia = document.documentElement.dataset.tiendaTema;
  return preferencia ? preferencia === 'oscuro' : window.matchMedia(PREFERENCIA).matches;
}

function observar(cambio: () => void) {
  const media = window.matchMedia(PREFERENCIA);
  function sincronizarPestana(event: StorageEvent) {
    if (event.key !== CLAVE && event.key !== null) return;
    const raiz = document.documentElement;
    if (event.newValue === 'claro' || event.newValue === 'oscuro') raiz.dataset.tiendaTema = event.newValue;
    else delete raiz.dataset.tiendaTema;
    cambio();
  }

  media.addEventListener('change', cambio);
  window.addEventListener(EVENTO, cambio);
  window.addEventListener('storage', sincronizarPestana);
  return () => {
    media.removeEventListener('change', cambio);
    window.removeEventListener(EVENTO, cambio);
    window.removeEventListener('storage', sincronizarPestana);
  };
}

function cambiarTema() {
  const tema = esOscuro() ? 'claro' : 'oscuro';
  document.documentElement.dataset.tiendaTema = tema;
  try {
    localStorage.setItem(CLAVE, tema);
  } catch {
    // La elección sigue activa en la página si no hay almacenamiento.
  }
  window.dispatchEvent(new Event(EVENTO));
}

export default function ThemeToggle() {
  const oscuro = useSyncExternalStore(observar, esOscuro, () => false);
  return (
    <button type="button" className="venom-theme" onClick={cambiarTema}
      role="switch" aria-label="Modo oscuro (Venom)" aria-checked={oscuro}>
      <span className="venom-theme-face" aria-hidden="true">
        <span className="venom-theme-dark">Modo claro</span>
        <span className="venom-theme-light">Modo oscuro</span>
      </span>
    </button>
  );
}
