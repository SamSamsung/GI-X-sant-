import { Minus, Plus } from 'lucide-react';
import type { ReactNode } from 'react';
import { haptic } from '../lib/ui';

/** Réglage d'une quantité au doigt : − / valeur / +, sans clavier. */
export function Stepper({ value, onChange, step, min = 0, max = 100000, unit, label, format }: { value: number; onChange: (v: number) => void; step: number; min?: number; max?: number; unit?: string; label: string; format?: (v: number) => string }) {
  const set = (v: number) => {
    haptic(6);
    onChange(Math.max(min, Math.min(max, Math.round(v * 100) / 100)));
  };
  return (
    <div className="stepper" role="group" aria-label={label}>
      <button type="button" onClick={() => set(value - step)} aria-label={`Moins (${label})`} disabled={value <= min}>
        <Minus size={16} aria-hidden />
      </button>
      <span className="stepper-val" aria-live="polite">
        {format ? format(value) : value}
        {unit && <small> {unit}</small>}
      </span>
      <button type="button" onClick={() => set(value + step)} aria-label={`Plus (${label})`} disabled={value >= max}>
        <Plus size={16} aria-hidden />
      </button>
    </div>
  );
}

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return (
    <label className="field">
      <span className="field-label">{label}</span>
      {children}
      {hint && <span className="field-hint">{hint}</span>}
    </label>
  );
}

export function Toggle({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return <button type="button" className={`toggle ${on ? 'on' : ''}`} role="switch" aria-checked={on} aria-label={label} onClick={() => onChange(!on)} />;
}

/** Badge « Modifié » : la donnée a été corrigée (la valeur d'origine est conservée dans le journal). */
export function EditedBadge({ by }: { by?: 'doc' | 'operator' }) {
  return <span className="edited">{by === 'doc' ? 'Modifié par le staff' : 'Modifié'}</span>;
}

export const toLocalInput = (iso: string) => {
  const d = new Date(iso);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
};
export const fromLocalInput = (v: string) => new Date(v).toISOString();
