/** Récup : Plan de retour (phases, dates), séance guidée du jour, validation d'un tap avec ressenti. */
import { Activity, Check, Pause, Play, Plus } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { toISODate, ZONE_LABELS, type BodyZone, type Exercise } from '@gix/core';
import { BodyMap } from '../components/BodyMap';
import { BottomNav, type Tab } from '../components/BottomNav';
import { Field } from '../components/Form';
import { Sheet } from '../components/Sheet';
import type { Api, Recovery } from '../lib/api';
import { haptic, setThemeColor, timeAgo } from '../lib/ui';
import { NewBadge, useUnread } from '../lib/unread';
import { isNew } from '@gix/core';

const fmtDate = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });

function HoldTimer({ seconds }: { seconds: number }) {
  const [left, setLeft] = useState(seconds);
  const [on, setOn] = useState(false);
  const t = useRef<ReturnType<typeof setInterval> | null>(null);
  useEffect(() => {
    if (!on) return;
    t.current = setInterval(() => setLeft((l) => {
      if (l <= 1) {
        haptic([20, 60, 20]);
        setOn(false);
        return seconds;
      }
      return l - 1;
    }), 1000);
    return () => {
      if (t.current) clearInterval(t.current);
    };
  }, [on, seconds]);
  return (
    <button className="btn sm secondary" onClick={() => setOn(!on)} aria-label={on ? 'Pause' : 'Démarrer le minuteur'}>
      {on ? <Pause size={15} aria-hidden /> : <Play size={15} aria-hidden />} {left >= 60 ? `${Math.floor(left / 60)} min ${String(left % 60).padStart(2, '0')}` : `${left} s`}
    </button>
  );
}

function ExerciseCard({ ex, done, onValidate }: { ex: Exercise; done: boolean; onValidate: (pain: 0 | 1 | 2 | 3 | 4 | 5) => void }) {
  const [asking, setAsking] = useState(false);
  return (
    <div className="exo">
      <div style={{ display: 'flex', gap: 12 }}>
        <span className="exo-anim" aria-hidden><Activity size={28} /></span>
        <div style={{ flex: 1, minWidth: 0 }}>
          <strong>{ex.name}</strong>
          <div className="w-sub">
            {ex.sets} série{ex.sets > 1 ? 's' : ''}
            {ex.reps ? ` × ${ex.reps} répétitions` : ''}
            {ex.holdSec && !ex.reps ? ` × ${ex.holdSec >= 60 ? `${ex.holdSec / 60} min` : `${ex.holdSec} s`}` : ex.holdSec ? ` · tenir ${ex.holdSec} s` : ''}
          </div>
          <p style={{ margin: '6px 0 0', fontSize: 14 }}>{ex.cue}</p>
        </div>
      </div>
      <div style={{ display: 'flex', gap: 8, marginTop: 10, flexWrap: 'wrap', alignItems: 'center' }}>
        {ex.holdSec && <HoldTimer seconds={ex.holdSec} />}
        {done ? (
          <span className="edited" style={{ fontSize: 13, padding: '6px 10px' }}><Check size={13} aria-hidden /> Validé aujourd'hui</span>
        ) : asking ? (
          <div style={{ width: '100%' }}>
            <p className="w-sub" style={{ margin: '4px 0 6px' }}>Douleur pendant l'exercice ? (0 = aucune)</p>
            <div className="chips-row">
              {([0, 1, 2, 3, 4, 5] as const).map((p) => (
                <button key={p} className="chip-btn" style={{ minWidth: 44 }} onClick={() => { haptic([10, 30, 14]); onValidate(p); setAsking(false); }}>{p}</button>
              ))}
            </div>
          </div>
        ) : (
          <button className="btn sm primary-fill" onClick={() => setAsking(true)}><Check size={15} aria-hidden /> Valider</button>
        )}
      </div>
    </div>
  );
}

export function Recup({ api, opId, rev, onTab, onChanged }: { api: Api; opId: string; rev: number; onTab: (t: Tab) => void; onChanged: () => void }) {
  const [r, setR] = useState<Recovery | null>(null);
  const [report, setReport] = useState<{ zone: BodyZone | null; severity: 1 | 2 | 3; label: string } | null>(null);
  const [local, setLocal] = useState(0);
  const unread = useUnread();
  useEffect(() => {
    setThemeColor('#F5F7F5');
    api.recovery(opId).then(setR);
  }, [api, opId, rev, local]);
  const run = async (cmd: Parameters<Api['command']>[1]) => {
    await api.command(opId, cmd);
    setLocal((x) => x + 1);
    onChanged();
  };
  if (!r) return <div className="screen sub" />;
  const active = r.plans.filter((p) => p.injury?.status === 'active');
  const doneToday = new Set(r.completionsToday.map((c) => c.exerciseId));
  const names: Record<string, string> = Object.fromEntries(r.plans.flatMap((p) => p.phases.flatMap((ph) => ph.exercises.map((e) => [e.id, e.name]))));

  return (
    <div className="screen sub">
      <main className="page">
        <h1 className="screen-title">Récup</h1>
        {r.recentChanges.some((e) => isNew(e.at, e.addedBy, opId, unread.since.recup)) && (
          <div className="card is-new">
            <strong className="card-title">Du nouveau dans ta Récupération</strong>
            <ul className="audit">
              {r.recentChanges.filter((e) => isNew(e.at, e.addedBy, opId, unread.since.recup)).map((e) => (
                <li key={e.id}>{e.title} <NewBadge area="recup" at={e.at} by={e.addedBy} /><small>{e.addedBy.role === 'doc' ? 'Par le staff' : 'Automatique'} · {timeAgo(e.at)}</small></li>
              ))}
            </ul>
          </div>
        )}
        {active.length === 0 && (
          <div className="card">
            <strong className="card-title">Aucune Récupération en cours</strong>
            <p className="muted" style={{ fontSize: 14 }}>Si tu te blesses, signale-le ici : un Plan de retour (phases, exercices guidés, dates) est créé tout de suite, et ton médecin peut l'ajuster.</p>
          </div>
        )}
        {active.map((plan) => {
          const current = plan.phases.find((p) => p.status === 'current');
          return (
            <div key={plan.id}>
              <div className="card">
                <strong className="card-title">{plan.injury.label}</strong>
                <p className="w-sub" style={{ margin: '2px 0 12px' }}>Depuis le {fmtDate(plan.injury.occurredOn)} · ajoutée par {plan.injury.addedBy.role === 'doc' ? 'le staff' : 'toi'} · sévérité {plan.injury.severity}/3</p>
                {plan.phases.map((ph) => (
                  <div key={ph.id} className={`phase ${ph.status}`}>
                    <span className="dot" aria-hidden>{ph.status === 'done' && <Check size={13} />}</span>
                    <div>
                      <strong style={{ fontSize: 14 }}>{ph.name}</strong> <span className="w-sub">{fmtDate(ph.startDate)} → {fmtDate(ph.targetDate)}</span>
                      <div className="w-sub">{ph.goal}</div>
                    </div>
                  </div>
                ))}
              </div>
              {current && (
                <div className="card">
                  <strong className="card-title">Séance du jour · {current.name}</strong>
                  <p className="w-sub" style={{ margin: '2px 0 10px' }}>{doneToday.size ? `${[...doneToday].filter((id) => current.exerciseIds.includes(id)).length}/${current.exercises.length} validés` : `${current.exercises.length} exercices · environ ${current.exercises.reduce((s, e) => s + e.sets * 2, 0)} min`}</p>
                  {current.exercises.map((ex) => (
                    <ExerciseCard key={ex.id} ex={ex} done={doneToday.has(ex.id)} onValidate={(painAfter) => run({ type: 'exercise.complete', exerciseId: ex.id, painAfter })} />
                  ))}
                </div>
              )}
            </div>
          );
        })}

        {r.completions14.length > 0 && (
          <div className="card">
            <strong className="card-title">Exercices validés · 14 jours</strong>
            <ul className="audit">
              {r.completions14.slice(0, 12).map((c) => (
                <li key={c.id}>{names[c.exerciseId] ?? 'Exercice'} · douleur {c.painAfter}/5<small>{timeAgo(c.at)}</small></li>
              ))}
            </ul>
          </div>
        )}

        <button className="btn secondary" style={{ width: '100%' }} onClick={() => setReport({ zone: null, severity: 2, label: '' })}>
          <Plus size={16} aria-hidden /> Signaler une blessure
        </button>
      </main>
      <div className="dock">
        <div className="dock-inner">
          <BottomNav tab="recup" onTab={onTab} />
        </div>
      </div>

      <Sheet open={!!report} onClose={() => setReport(null)} label="Signaler une blessure">
        {report && (
          <>
            <h2>Signaler une blessure</h2>
            <p className="lead">Touche la zone. Un Plan de retour est généré tout de suite, et ton médecin est prévenu.</p>
            <div className="body-wrap">
              <BodyMap selected={report.zone ? { [report.zone]: 4 } : {}} active={null} onTap={(zone) => setReport({ ...report, zone })} labels={ZONE_LABELS} />
            </div>
            {report.zone && <p style={{ fontWeight: 600 }}>{ZONE_LABELS[report.zone]}</p>}
            <Field label="Gravité ressentie">
              <div className="chips-row">
                {([1, 2, 3] as const).map((s) => (
                  <button key={s} type="button" className={`chip-btn ${report.severity === s ? 'on' : ''}`} onClick={() => setReport({ ...report, severity: s })}>
                    {s === 1 ? 'Légère' : s === 2 ? 'Modérée' : 'Sévère'}
                  </button>
                ))}
              </div>
            </Field>
            <button
              className="btn primary"
              disabled={!report.zone}
              onClick={async () => {
                await run({ type: 'injury.add', zone: report.zone!, label: '', severity: report.severity, occurredOn: toISODate(new Date()) });
                setReport(null);
              }}
            >
              Créer mon Plan de retour
            </button>
          </>
        )}
      </Sheet>
    </div>
  );
}
