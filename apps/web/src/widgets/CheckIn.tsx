import { Check, X } from 'lucide-react';
import { useState } from 'react';
import { ZONE_LABELS, type BodyZone, type DashboardDTO } from '@gix/core';
import { BodyMap } from '../components/BodyMap';
import { Sheet } from '../components/Sheet';
import type { CheckInInput } from '../lib/api';
import { haptic } from '../lib/ui';

export const MOODS = [
  { v: 1, e: '😫', l: 'HS' },
  { v: 2, e: '😕', l: 'Bof' },
  { v: 3, e: '😐', l: 'Correct' },
  { v: 4, e: '🙂', l: 'Bien' },
  { v: 5, e: '😄', l: 'Au top' },
] as const;

type Mood = 1 | 2 | 3 | 4 | 5;

/** Carte facultative du matin. Un tap sur un emoji ouvre l'étape « Une douleur ? ». */
export function CheckInCard({ d, onStart }: { d: DashboardDTO; onStart: (m: Mood) => void }) {
  if (d.checkin.doneToday) {
    return (
      <section className="widget" aria-label="Check-in du matin">
        <div className="checkin-done">
          <span className="ok-dot"><Check size={16} aria-hidden /></span>
          Check-in fait. Tes scores en tiennent compte.
        </div>
      </section>
    );
  }
  return (
    <section className="widget" aria-label="Check-in du matin, facultatif">
      <div className="w-head">
        <span className="w-title">Comment tu te sens ?</span>
        <span className="w-sub">Facultatif · 10 s</span>
      </div>
      <div className="moods">
        {MOODS.map((m) => (
          <button key={m.v} className="mood" onClick={() => { haptic(10); onStart(m.v); }} aria-label={m.l}>
            <span aria-hidden>{m.e}</span>
          </button>
        ))}
      </div>
    </section>
  );
}

export function CheckInSheet({ mood, onClose, onSubmit }: { mood: Mood | null; onClose: () => void; onSubmit: (input: CheckInInput) => Promise<void> }) {
  const [pains, setPains] = useState<Partial<Record<BodyZone, 1 | 2 | 3 | 4 | 5>>>({});
  const [active, setActive] = useState<BodyZone | null>(null);
  const [m, setM] = useState<Mood | null>(mood);
  const [busy, setBusy] = useState(false);
  if (mood !== null && m === null) setM(mood);

  const submit = async (noPain: boolean) => {
    setBusy(true);
    haptic([12, 40, 18]);
    await onSubmit({
      mood: m ?? undefined,
      pains: noPain ? [] : (Object.entries(pains) as Array<[BodyZone, 1 | 2 | 3 | 4 | 5]>).map(([zone, intensity]) => ({ zone, intensity })),
      noPain,
    });
    setBusy(false);
    setPains({});
    setActive(null);
    setM(null);
  };
  const close = () => {
    setPains({});
    setActive(null);
    setM(null);
    onClose();
  };
  const list = Object.entries(pains) as Array<[BodyZone, number]>;

  return (
    <Sheet open={mood !== null} onClose={close} label="Check-in">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <h2>Une douleur ?</h2>
        <span style={{ fontSize: 28 }} aria-label={`Humeur : ${MOODS.find((x) => x.v === m)?.l ?? ''}`}>{MOODS.find((x) => x.v === m)?.e}</span>
      </div>
      <p className="lead">Touche une zone puis choisis l'intensité. Sinon, valide directement.</p>
      <button className="btn primary" disabled={busy} onClick={() => submit(true)} style={{ marginBottom: 14 }}>
        <Check size={18} aria-hidden /> Non, rien à signaler
      </button>
      <div className="body-wrap">
        <BodyMap selected={pains} active={active} onTap={(z) => { haptic(6); setActive(z); }} labels={ZONE_LABELS} />
        <div style={{ display: 'flex', gap: 8, marginTop: 6 }}>
          {(['upper_back', 'lower_back'] as const).map((z) => (
            <button key={z} className={`pain-chip ${active === z ? 'on' : pains[z] ? 'has' : ''}`} onClick={() => setActive(z)}>
              {ZONE_LABELS[z]}
            </button>
          ))}
        </div>
      </div>
      {active && (
        <>
          <p style={{ margin: '14px 0 0', fontWeight: 600 }}>{ZONE_LABELS[active]} · intensité</p>
          <div className="intensity" role="radiogroup" aria-label={`Intensité ${ZONE_LABELS[active]}`}>
            {[1, 2, 3, 4, 5].map((i) => (
              <button
                key={i}
                role="radio"
                aria-checked={pains[active] === i}
                className={pains[active] === i ? 'sel' : ''}
                onClick={() => {
                  haptic(8);
                  setPains({ ...pains, [active]: i as 1 | 2 | 3 | 4 | 5 });
                  setActive(null);
                }}
              >
                {i}
              </button>
            ))}
          </div>
        </>
      )}
      {list.length > 0 && (
        <>
          <div className="pain-list" style={{ marginTop: 12 }}>
            {list.map(([z, i]) => (
              <span key={z} className="pain-chip">
                {ZONE_LABELS[z]} · {i}/5
                <button aria-label={`Retirer ${ZONE_LABELS[z]}`} onClick={() => { const p = { ...pains }; delete p[z]; setPains(p); }} style={{ minHeight: 24, minWidth: 24 }}>
                  <X size={14} aria-hidden />
                </button>
              </span>
            ))}
          </div>
          <button className="btn primary" disabled={busy} onClick={() => submit(false)}>
            Valider le check-in
          </button>
        </>
      )}
    </Sheet>
  );
}
