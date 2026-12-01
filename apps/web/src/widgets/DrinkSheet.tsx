import { Pencil, Plus, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { DrinkPreset } from '@gix/core';
import { DrinkIcon, fmtVolume } from '../components/DrinkIcon';
import { Field, Stepper, Toggle } from '../components/Form';
import { Sheet } from '../components/Sheet';
import { haptic } from '../lib/ui';

const ICONS: DrinkPreset['icon'][] = ['bottle', 'glass', 'electrolytes', 'cup'];

/** « + Boisson » : 1 tap sur une boisson enregistrée. Les boissons sont personnalisables (nom, volume, électrolytes). */
export function DrinkSheet({ open, drinks, onClose, onDrink, onSavePresets }: { open: boolean; drinks: DrinkPreset[]; onClose: () => void; onDrink: (d: DrinkPreset) => void; onSavePresets: (d: DrinkPreset[]) => Promise<void> }) {
  const [edit, setEdit] = useState(false);
  const [draft, setDraft] = useState<DrinkPreset[]>(drinks);
  useEffect(() => {
    setDraft(drinks);
    if (!open) setEdit(false);
  }, [drinks, open]);
  const patch = (i: number, p: Partial<DrinkPreset>) => setDraft(draft.map((d, k) => (k === i ? { ...d, ...p } : d)));

  return (
    <Sheet open={open} onClose={onClose} label="Ajouter une boisson">
      {!edit ? (
        <>
          <h2>Qu'as-tu bu ?</h2>
          <p className="lead">Un tap suffit. Les volumes sont réglables dans « Personnaliser ».</p>
          <div className="drink-grid">
            {drinks.map((d) => (
              <button
                key={d.id}
                className="drink-btn"
                onClick={() => {
                  haptic([10, 30, 14]);
                  onDrink(d);
                }}
              >
                <span className="ic"><DrinkIcon icon={d.icon} /></span>
                <span>
                  <strong>{d.label}</strong>
                  <small>{d.electrolytes ? 'Avec électrolytes' : 'Eau'}</small>
                </span>
                <span className="vol">{fmtVolume(d.ml)}</span>
              </button>
            ))}
          </div>
          <button className="btn secondary" style={{ width: '100%' }} onClick={() => setEdit(true)}>
            <Pencil size={16} aria-hidden /> Personnaliser mes boissons
          </button>
        </>
      ) : (
        <>
          <h2>Mes boissons</h2>
          <p className="lead">Nomme tes contenants une fois pour toutes, par exemple « Ma gourde : 1 L ».</p>
          {draft.map((d, i) => (
            <div key={d.id || i} className="card-soft" style={{ marginBottom: 10 }}>
              <Field label="Nom">
                <input className="input" value={d.label} maxLength={40} onChange={(e) => patch(i, { label: e.target.value })} />
              </Field>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <Stepper label={`Volume ${d.label}`} value={d.ml} step={d.ml >= 500 ? 50 : 25} min={25} max={3000} onChange={(ml) => patch(i, { ml })} format={fmtVolume} />
                <span style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 13 }}>
                  Électrolytes <Toggle on={d.electrolytes} label={`Électrolytes ${d.label}`} onChange={(electrolytes) => patch(i, { electrolytes })} />
                </span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 10 }}>
                <div className="chips-row" role="radiogroup" aria-label="Icône">
                  {ICONS.map((ic) => (
                    <button key={ic} type="button" role="radio" aria-checked={d.icon === ic} aria-label={ic} className={`chip-btn ${d.icon === ic ? 'on' : ''}`} onClick={() => patch(i, { icon: ic })}>
                      <DrinkIcon icon={ic} size={16} />
                    </button>
                  ))}
                </div>
                <button className="btn sm danger" onClick={() => setDraft(draft.filter((_, k) => k !== i))} disabled={draft.length <= 1} aria-label={`Supprimer ${d.label}`}>
                  <Trash2 size={16} aria-hidden />
                </button>
              </div>
            </div>
          ))}
          {draft.length < 8 && (
            <button className="btn secondary" style={{ width: '100%', marginBottom: 10 }} onClick={() => setDraft([...draft, { id: '', label: 'Nouvelle boisson', ml: 330, electrolytes: false, icon: 'cup' }])}>
              <Plus size={16} aria-hidden /> Ajouter une boisson
            </button>
          )}
          <button
            className="btn primary"
            onClick={async () => {
              await onSavePresets(draft);
              setEdit(false);
            }}
          >
            Enregistrer
          </button>
        </>
      )}
    </Sheet>
  );
}
