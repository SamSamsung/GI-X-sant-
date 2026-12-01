import { Check, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { ACTIVITY_LABELS, ZONE_LABELS, type BodyZone, type DashboardDTO, type PainReport } from '@gix/core';
import { BodyMap } from '../components/BodyMap';
import { Sheet } from '../components/Sheet';
import { fmtTime, haptic } from '../lib/ui';

/** Échelle de ressenti, du plus bas (batterie à plat) au plus haut (biceps). */
export const MOODS = [
  { v: 1, e: '🪫', l: 'À plat' },
  { v: 2, e: '😮‍💨', l: 'Entamé' },
  { v: 3, e: '😐', l: 'RAS' },
  { v: 4, e: '👊', l: 'Opérationnel' },
  { v: 5, e: '💪', l: 'Au max' },
] as const;

export type Mood = 1 | 2 | 3 | 4 | 5;

/**
 * « Comment tu te sens ? » : apparaît dès qu'une séance est terminée (montre ou saisie),
 * tant que le ressenti n'est pas noté, pendant 12 h au maximum. Sans séance, la carte n'apparaît pas.
 */
export function CheckInCard({ d, onStart }: { d: DashboardDTO; onStart: (m: Mood) => void }) {
  const s = d.pendingSession;
  if (!s) return null;
  return (
    <section className="widget" aria-label="Ressenti après la séance">
      <div className="w-head">
        <span className="w-title">Comment tu te sens après ta séance ?</span>
      </div>
      <p className="w-sub" style={{ margin: '-6px 0 10px' }}>
        {s.label} · {ACTIVITY_LABELS[s.type as keyof typeof ACTIVITY_LABELS] ?? 'Séance'} · {s.durationMin} min · terminée à {fmtTime(s.endedAt)}
      </p>
      <div className="moods">
        {MOODS.map((m) => (
          <button key={m.v} className="mood" onClick={() => { haptic(10); onStart(m.v); }} aria-label={m.l}>
            <span aria-hidden>{m.e}</span>
            <small>{m.l}</small>
          </button>
        ))}
      </div>
    </section>
  );
}

type Pains = Partial<Record<BodyZone, PainReport['intensity']>>;

/**
 * Sélecteur de douleurs (silhouette + intensité 1-5).
 * Mode « check-in » : propose aussi « Rien à signaler ». Mode « douleur » : ajout depuis l'onglet Douleur.
 */
export function PainSheet({
  open,
  title,
  lead,
  mood,
  initial,
  allowNone,
  submitLabel = 'Valider',
  onClose,
  onSubmit,
  onDelete,
}: {
  onDelete?: () => Promise<void>;
  open: boolean;
  title: string;
  lead: string;
  mood?: Mood | null;
  initial?: PainReport[];
  allowNone?: boolean;
  submitLabel?: string;
  onClose: () => void;
  onSubmit: (pains: PainReport[], noPain: boolean) => Promise<void>;
}) {
  const [pains, setPains] = useState<Pains>({});
  const [active, setActive] = useState<BodyZone | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (open) setPains(Object.fromEntries((initial ?? []).map((p) => [p.zone, p.intensity])));
    setActive(null);
  }, [open, initial]);

  const list = Object.entries(pains) as Array<[BodyZone, PainReport['intensity']]>;
  const submit = async (noPain: boolean) => {
    setBusy(true);
    haptic([12, 40, 18]);
    try {
      await onSubmit(noPain ? [] : list.map(([zone, intensity]) => ({ zone, intensity })), noPain);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet open={open} onClose={onClose} label={title}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <h2>{title}</h2>
        {mood && <span style={{ fontSize: 28 }} aria-label={`Humeur : ${MOODS.find((x) => x.v === mood)?.l ?? ''}`}>{MOODS.find((x) => x.v === mood)?.e}</span>}
      </div>
      <p className="lead">{lead}</p>
      {allowNone && (
        <button className="btn primary" disabled={busy} onClick={() => submit(true)} style={{ marginBottom: 14 }}>
          <Check size={18} aria-hidden /> Rien à signaler
        </button>
      )}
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
            {([1, 2, 3, 4, 5] as const).map((i) => (
              <button
                key={i}
                role="radio"
                aria-checked={pains[active] === i}
                className={pains[active] === i ? 'sel' : ''}
                onClick={() => {
                  haptic(8);
                  setPains({ ...pains, [active]: i });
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
        <div className="pain-list" style={{ marginTop: 12 }}>
          {list.map(([z, i]) => (
            <span key={z} className="pain-chip">
              {ZONE_LABELS[z]} · {i}/5
              <button
                aria-label={`Retirer ${ZONE_LABELS[z]}`}
                onClick={() => {
                  const p = { ...pains };
                  delete p[z];
                  setPains(p);
                }}
                style={{ minHeight: 24, minWidth: 24 }}
              >
                <X size={14} aria-hidden />
              </button>
            </span>
          ))}
        </div>
      )}
      {(list.length > 0 || !allowNone) && (
        <button className="btn primary" disabled={busy || (!allowNone && list.length === 0 && !(initial && initial.length))} onClick={() => submit(false)}>
          {submitLabel}
        </button>
      )}
      {onDelete && (
        <button className="btn danger" style={{ width: '100%', marginTop: 10 }} disabled={busy} onClick={onDelete}>
          Supprimer cette entrée
        </button>
      )}
    </Sheet>
  );
}
