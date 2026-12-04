import { useEffect, useState } from 'react';
import { ACTIVITY_LABELS, type Activity, type Command } from '@gix/core';
import { Field, fromLocalInput, Stepper, toLocalInput } from './Form';
import { Sheet } from './Sheet';

const TYPES: Activity['type'][] = ['run', 'strength', 'combat', 'bike', 'swim', 'hike', 'mobility', 'other'];

type Draft = { start: string; type: Activity['type']; label: string; durationMin: number; rpe: number };
const fresh = (): Draft => ({ start: new Date(Date.now() - 3_600_000).toISOString(), type: 'strength', label: '', durationMin: 45, rpe: 6 });

/** Saisie rapide d'une séance (quand la montre n'a rien enregistré). */
export function NewSessionSheet({ open, onClose, onSave }: { open: boolean; onClose: () => void; onSave: (cmd: Command) => Promise<void> }) {
  const [s, setS] = useState<Draft>(fresh);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    if (open) {
      setS(fresh());
      setError('');
    }
  }, [open]);

  return (
    <Sheet open={open} onClose={onClose} label="Ajouter une séance">
      <h2>Ajouter une séance</h2>
      <p className="lead">Ta montre n’a pas tout vu ? Note ta séance : elle compte dans ta charge, ta récup et ton objectif boisson.</p>
      <Field label="Début">
        <input className="input" type="datetime-local" value={toLocalInput(s.start)} onChange={(e) => e.target.value && setS({ ...s, start: fromLocalInput(e.target.value) })} />
      </Field>
      <Field label="Type">
        <div className="chips-row">
          {TYPES.map((t) => (
            <button key={t} type="button" className={`chip-btn ${s.type === t ? 'on' : ''}`} onClick={() => setS({ ...s, type: t })}>
              {ACTIVITY_LABELS[t]}
            </button>
          ))}
        </div>
      </Field>
      <Field label="Nom (facultatif)">
        <input className="input" value={s.label} maxLength={60} onChange={(e) => setS({ ...s, label: e.target.value })} placeholder={ACTIVITY_LABELS[s.type]} />
      </Field>
      <Field label="Durée">
        <Stepper label="Durée" value={s.durationMin} step={5} min={5} max={600} unit="min" onChange={(v) => setS({ ...s, durationMin: v })} />
      </Field>
      <Field label="Effort ressenti" hint="1 = très facile · 10 = maximal">
        <div className="chips-row">
          {Array.from({ length: 10 }, (_, i) => i + 1).map((r) => (
            <button key={r} type="button" className={`chip-btn ${s.rpe === r ? 'on' : ''}`} style={{ minWidth: 40 }} onClick={() => setS({ ...s, rpe: r })}>
              {r}
            </button>
          ))}
        </div>
      </Field>
      <button
        className="btn primary"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          setError('');
          try {
            await onSave({ type: 'activity.add', start: s.start, durationMin: s.durationMin, activityType: s.type, label: s.label.trim() || ACTIVITY_LABELS[s.type], rpe: s.rpe });
          } catch (e) {
            setError((e as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      >
        Enregistrer la séance
      </button>
      {error && <p className="w-sub" role="alert">{error}</p>}
    </Sheet>
  );
}
