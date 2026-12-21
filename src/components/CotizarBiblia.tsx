'use client';

import Image from 'next/image';
import type { FormEvent } from 'react';
import { tienda } from '@/lib/config';
import { ofrecePortadasPredeterminadas, PORTADAS_BIBLIA, type PortadaBiblia, type ServicioBiblia } from '@/lib/serviciosBiblia';
import { MAX_NOMBRE_PERSONALIZADO } from '@/lib/checkout';

const campo = 'shop-control min-h-11 w-full rounded-lg border px-3 text-base';

export default function CotizarBiblia({ codigo, nombre, portada, onPortada }: {
  codigo: ServicioBiblia;
  nombre: string;
  portada: PortadaBiblia | null;
  onPortada: (portada: PortadaBiblia) => void;
}) {
  const restauracion = codigo.startsWith('restauracion');
  const full = codigo.endsWith('-full');
  const elegirPortada = ofrecePortadasPredeterminadas(codigo);

  function cotizar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    const datos = new FormData(evento.currentTarget);
    const detalles = [...datos].flatMap(([etiqueta, valor]) =>
      typeof valor === 'string' && valor.trim() ? [`${etiqueta}: ${valor.trim()}`] : []);
    const mensaje = [`Hola, quiero cotizar ${nombre}.`, ...detalles,
      full && 'Adjuntaré mi imagen de portada en este chat.'
    ].filter(Boolean).join('\n');
    const destino = new URL(tienda.whatsappUrl);
    destino.searchParams.set('text', mensaje);
    window.location.assign(destino.href);
  }

  return (
    <form onSubmit={cotizar} className="mt-5 grid gap-4">
      {restauracion && <p className="shop-muted text-sm">Coordina con la tienda cómo entregar y recibir de vuelta tu Biblia.</p>}
      {elegirPortada && (
        <fieldset>
          <legend className="mb-2 font-semibold">Modelo de portada</legend>
          <p className="shop-muted mb-3 text-sm">Selecciona un diseño para verlo en la foto principal. Confirma su disponibilidad con la tienda.</p>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {PORTADAS_BIBLIA.map(opcion => (
              <label key={opcion.id} className="shop-panel grid cursor-pointer justify-items-center gap-1.5 rounded-lg border p-2 text-center text-sm has-[:checked]:border-[var(--shop-accent)]">
                <Image src={opcion.imagen} alt="" width={72} height={72} className="rounded-md object-contain" />
                {opcion.nombre}
                <input type="radio" name="Modelo de portada" value={opcion.nombre} checked={portada?.id === opcion.id} onChange={() => onPortada(opcion)} required className="shop-checkbox size-4" />
              </label>
            ))}
          </div>
          {portada && (
            <a href="#foto-portada" className="shop-accent mt-2 inline-flex min-h-11 items-center text-sm font-semibold underline underline-offset-4 md:hidden">
              Ver portada seleccionada
            </a>
          )}
        </fieldset>
      )}
      {codigo !== 'restauracion-basica' && (
        <label className="grid gap-1 text-sm font-semibold">
          Nombre para la portada
          <input name="Nombre para la portada" autoComplete="off" maxLength={MAX_NOMBRE_PERSONALIZADO} required pattern=".*[^ ].*" className={campo} />
        </label>
      )}
      {full && (
        <>
          <p className="shop-muted text-sm">Adjunta tu imagen de portada directamente en el chat de WhatsApp al enviar la solicitud.</p>
          <div className="grid gap-3 sm:grid-cols-2">
            {['Primer color de cinta', 'Segundo color de cinta'].map(etiqueta => (
              <label key={etiqueta} className="grid gap-1 text-sm font-semibold">
                {etiqueta}
                <input name={etiqueta} maxLength={40} required pattern=".*[^ ].*" className={campo} />
              </label>
            ))}
          </div>
          <label className="grid gap-1 text-sm font-semibold">
            Esquineros
            <select name="Esquineros" defaultValue="" required className={campo}>
              <option value="" disabled>Selecciona un acabado</option>
              <option>Dorados</option>
              <option>Plateados</option>
            </select>
          </label>
          <label className="grid gap-1 text-sm font-semibold">
            Versículo o frase para la contraportada
            <textarea name="Contraportada" maxLength={300} required rows={3} className={`${campo} py-2`} />
          </label>
          {restauracion && (
            <label className="flex min-h-11 items-center gap-2 text-sm font-semibold">
              <input type="checkbox" name="Página extra" value="Sí, quiero incluirla" className="shop-checkbox size-4" />
              Agregar una página extra
            </label>
          )}
        </>
      )}
      <button type="submit" className="shop-button justify-self-start">Cotizar por WhatsApp</button>
    </form>
  );
}
