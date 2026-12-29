'use client';

import { formatoCLP, formatearMilesPrecio, precioEnPalabras, soloDigitosPrecio } from '@/lib/precios';

export default function CampoPrecio({ label, valor, onChange, required = false, placeholder }: {
  label: string;
  valor: string;
  onChange: (digitos: string) => void;
  required?: boolean;
  placeholder?: string;
}) {
  const monto = valor ? Number(valor) : 0;
  return (
    <div className="grid gap-1 text-sm font-medium">
      <label className="grid gap-1">
        {label}
        <input type="text" inputMode="numeric" required={required} value={formatearMilesPrecio(valor)} placeholder={placeholder}
          onChange={(event) => onChange(soloDigitosPrecio(event.target.value))}
          className="min-h-11 min-w-0 rounded-lg border border-verde-noche/20 px-3 tabular-nums" />
      </label>
      {monto > 0 && (
        <p className="text-xs font-normal text-verde-noche/80" aria-live="polite">
          Se mostrará como <strong className="font-semibold text-verde-oscuro">{formatoCLP.format(monto)}</strong> · {precioEnPalabras(monto)}
        </p>
      )}
    </div>
  );
}
