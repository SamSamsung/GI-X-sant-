/**
 * Historiques modifiables des onglets Forme, Sommeil, Douleur et Nutrition.
 * Toute donnée (montre, IA ou saisie) peut être corrigée ; la valeur d'origine est conservée
 * dans le journal des actions, et un badge « Modifié » signale la correction.
 */
import { Plus, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import {
  ACTIVITY_LABELS,
  findFood,
  FOOD_DB,
  mealItemView,
  scaleItem,
  ZONE_LABELS,
  type Activity,
  type CheckIn,
  type Command,
  type HydrationLog,
  type Meal,
  type MealItemInput,
  type SleepSession,
} from '@gix/core';
import { fmtVolume } from '../components/DrinkIcon';
import { EditedBadge, Field, fromLocalInput, Stepper, toLocalInput } from '../components/Form';
import { Sheet } from '../components/Sheet';
import { ActivityDetail } from '../components/ActivityDetail';
import { Source } from '../components/Source';
import type { Api, History as H } from '../lib/api';
import { fmtHm, fmtInt, fmtTime } from '../lib/ui';
import { MOODS, PainSheet } from '../widgets/CheckIn';
import { NewBadge } from '../lib/unread';

interface Props {
  api: Api;
  opId: string;
  rev: number;
  onChanged: () => void;
  onAddMeal?: () => void;
  onAddDrink?: () => void;
}

const dayLabel = (d: string) => {
  const today = new Date().toDateString();
  const dt = new Date(`${d}T12:00:00`);
  if (dt.toDateString() === today) return "aujourd'hui";
  if (new Date(Date.now() - 86_400_000).toDateString() === dt.toDateString()) return 'hier';
  return dt.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
};
const byWho = (e?: { by: { role: string; userId?: string }; at?: string }) =>
  e ? (
    <>
      <EditedBadge by={e.by.role === 'doc' ? 'doc' : 'operator'} />
      <NewBadge area="home" at={e.at} by={e.by} />
    </>
  ) : null;

function useHistory<K extends 'forme' | 'sommeil' | 'douleur' | 'nutrition'>(api: Api, opId: string, kind: K, rev: number) {
  const [h, setH] = useState<H<K> | null>(null);
  const load = useCallback(() => api.history(opId, kind).then(setH), [api, opId, kind]);
  useEffect(() => {
    load();
  }, [load, rev]);
  return [h, load] as const;
}

function useRun(api: Api, opId: string, after: () => void) {
  const [error, setError] = useState('');
  const run = async (cmd: Command) => {
    try {
      setError('');
      await api.command(opId, cmd);
      after();
      return true;
    } catch (e) {
      setError((e as Error).message);
      return false;
    }
  };
  return { run, error };
}

// ───────────────────────── Forme ─────────────────────────

const TYPES: Activity['type'][] = ['run', 'strength', 'combat', 'bike', 'swim', 'hike', 'mobility', 'other'];

export function HistoryForme({ api, opId, rev, onChanged }: Props) {
  const [h, reload] = useHistory(api, opId, 'forme', rev);
  const { run, error } = useRun(api, opId, () => {
    reload();
    onChanged();
  });
  const [act, setAct] = useState<Partial<Activity> & { isNew?: boolean } | null>(null);
  const [steps, setSteps] = useState<{ date: string; steps: number } | null>(null);
  if (!h) return null;

  return (
    <div className="card">
      <strong className="card-title">Historique · séances et activité</strong>
      <div className="add-row" style={{ marginTop: 10 }}>
        <button className="btn sm secondary" onClick={() => setAct({ isNew: true, type: 'strength', label: '', durationMin: 45, rpe: 6, start: new Date(Date.now() - 3_600_000).toISOString() })}>
          <Plus size={16} aria-hidden /> Ajouter une séance
        </button>
      </div>
      {h.days.map((d) => (
        <div className="hist-day" key={d.date}>
          <h3>{dayLabel(d.date)}</h3>
          <button className="hist-row" onClick={() => setSteps({ date: d.date, steps: d.steps ?? 8000 })}>
            <span>
              <span className="t">Pas {byWho(d.stepsEdited ? { by: { role: 'operator' } } : undefined)}</span>
              {d.stepsSource && !d.stepsEdited && <span className="s" style={{ display: 'block' }}>Source : {d.stepsSource}</span>}
            </span>
            <span className="v">{d.steps === null ? '—' : fmtInt(d.steps)}</span>
          </button>
          {d.activities.map((a) => (
            <button className="hist-row" key={a.id} onClick={() => setAct(a)}>
              <span>
                <span className="t">
                  <Source origin={a.origin} /> {a.label} {byWho(a.edited)}
                  {(a as { mergedFrom?: number }).mergedFrom ? <span className="edited">vue par {((a as { mergedFrom?: number }).mergedFrom ?? 0) + 1} capteurs</span> : null}
                </span>
                <span className="s">
                  {ACTIVITY_LABELS[a.type]} · {fmtTime(a.start)}
                  {a.rpe ? ` · effort ${a.rpe}/10` : a.avgHr ? ` · FC moy. ${a.avgHr}` : ''}
                </span>
              </span>
              <span className="v">{a.durationMin} min</span>
            </button>
          ))}
        </div>
      ))}

      <Sheet open={!!steps} onClose={() => setSteps(null)} label="Corriger les pas">
        {steps && (
          <>
            <h2>Pas · {dayLabel(steps.date)}</h2>
            <p className="lead">Corrige si ta montre a mal compté (oubli au poignet, vélo…).</p>
            <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 16 }}>
              <Stepper label="Pas" value={steps.steps} step={500} max={60000} onChange={(v) => setSteps({ ...steps, steps: v })} format={fmtInt} />
            </div>
            <button className="btn primary" onClick={async () => (await run({ type: 'steps.update', date: steps.date, steps: steps.steps })) && setSteps(null)}>Enregistrer</button>
          </>
        )}
      </Sheet>

      <Sheet open={!!act} onClose={() => setAct(null)} label="Séance">
        {act && (
          <>
            <h2>{act.isNew ? 'Nouvelle séance' : act.label || 'Séance'}</h2>
            {!act.isNew && act.id && (
              <>
                <ActivityDetail api={api} opId={opId} act={act as Activity} />
                <h3 style={{ margin: '20px 0 8px', fontSize: 16 }}>Corriger la séance</h3>
              </>
            )}
            {act.isNew && (
              <Field label="Début">
                <input className="input" type="datetime-local" value={toLocalInput(act.start!)} onChange={(e) => e.target.value && setAct({ ...act, start: fromLocalInput(e.target.value) })} />
              </Field>
            )}
            <Field label="Type">
              <div className="chips-row">
                {TYPES.map((t) => (
                  <button key={t} type="button" className={`chip-btn ${act.type === t ? 'on' : ''}`} onClick={() => setAct({ ...act, type: t })}>
                    {ACTIVITY_LABELS[t]}
                  </button>
                ))}
              </div>
            </Field>
            <Field label="Nom (facultatif)">
              <input className="input" value={act.label ?? ''} maxLength={60} onChange={(e) => setAct({ ...act, label: e.target.value })} placeholder={ACTIVITY_LABELS[act.type ?? 'other']} />
            </Field>
            <Field label="Durée">
              <Stepper label="Durée" value={act.durationMin ?? 45} step={5} min={5} max={600} unit="min" onChange={(v) => setAct({ ...act, durationMin: v })} />
            </Field>
            <Field label="Effort ressenti" hint="1 = très facile · 10 = maximal">
              <div className="chips-row">
                {Array.from({ length: 10 }, (_, i) => i + 1).map((r) => (
                  <button key={r} type="button" className={`chip-btn ${act.rpe === r ? 'on' : ''}`} style={{ minWidth: 40 }} onClick={() => setAct({ ...act, rpe: r })}>
                    {r}
                  </button>
                ))}
              </div>
            </Field>
            <button
              className="btn primary"
              onClick={async () => {
                const ok = act.isNew
                  ? await run({ type: 'activity.add', start: act.start!, durationMin: act.durationMin ?? 45, activityType: act.type ?? 'other', label: act.label || ACTIVITY_LABELS[act.type ?? 'other'], rpe: act.rpe ?? 5 })
                  : await run({ type: 'activity.update', id: act.id!, durationMin: act.durationMin, rpe: act.rpe, label: act.label, activityType: act.type });
                if (ok) setAct(null);
              }}
            >
              Enregistrer
            </button>
            {!act.isNew && (
              <button className="btn danger" style={{ width: '100%', marginTop: 10 }} onClick={async () => (await run({ type: 'activity.delete', id: act.id! })) && setAct(null)}>
                Supprimer la séance
              </button>
            )}
            {error && <p className="w-sub" role="alert">{error}</p>}
          </>
        )}
      </Sheet>
    </div>
  );
}

// ───────────────────────── Sommeil ─────────────────────────

export function HistorySommeil({ api, opId, rev, onChanged }: Props) {
  const [h, reload] = useHistory(api, opId, 'sommeil', rev);
  const { run, error } = useRun(api, opId, () => {
    reload();
    onChanged();
  });
  const [s, setS] = useState<(Partial<SleepSession> & { isNew?: boolean }) | null>(null);
  if (!h) return null;
  const addNew = (nap: boolean) => {
    const end = new Date();
    if (!nap) end.setHours(7, 0, 0, 0);
    const start = new Date(end.getTime() - (nap ? 25 : 7.5 * 60) * 60_000);
    setS({ isNew: true, nap, start: start.toISOString(), end: end.toISOString() });
  };
  const dur = (x: Partial<SleepSession>) => Math.round((new Date(x.end!).getTime() - new Date(x.start!).getTime()) / 60_000);

  return (
    <div className="card">
      <strong className="card-title">Historique · nuits et siestes</strong>
      <div className="add-row" style={{ marginTop: 10 }}>
        <button className="btn sm secondary" onClick={() => addNew(false)}><Plus size={16} aria-hidden /> Ajouter une nuit</button>
        <button className="btn sm secondary" onClick={() => addNew(true)}><Plus size={16} aria-hidden /> Ajouter une sieste</button>
      </div>
      {h.sessions.length === 0 && <p className="w-sub">Aucune nuit sur 14 jours.</p>}
      {h.sessions.map((x) => (
        <button className="hist-row" key={x.id} onClick={() => setS(x)}>
          <span>
            <span className="t">
              <Source origin={x.origin} /> {x.nap ? 'Sieste' : 'Nuit'} · {dayLabel(x.date)} {byWho(x.edited)}
            </span>
            <span className="s">
              {fmtTime(x.start)} → {fmtTime(x.end)}
              {x.wakeFeeling ? ` · réveil ${MOODS[x.wakeFeeling - 1].e}` : ''}
              {x.stagesUnknown ? ' · phases inconnues' : ''}
            </span>
            {(x as { sourceLabel?: string }).sourceLabel && (
              <span className="s" style={{ display: 'block' }}>
                Source : {(x as { sourceLabel?: string }).sourceLabel}
                {(x as { heartSourceLabel?: string | null }).heartSourceLabel ? ` · cœur : ${(x as { heartSourceLabel?: string }).heartSourceLabel}` : ''}
                {(x as { otherSources?: number }).otherSources ? ` · ${(x as { otherSources?: number }).otherSources} autre${(x as { otherSources?: number }).otherSources! > 1 ? 's' : ''} capteur${(x as { otherSources?: number }).otherSources! > 1 ? 's' : ''}` : ''}
                {x.normalization && Math.abs(x.normalization.sleepScale - 1) > 0.01 ? ` · brut ${fmtHm(x.normalization.rawAsleepMin)} × ${x.normalization.sleepScale.toFixed(2).replace('.', ',')}` : ''}
              </span>
            )}
          </span>
          <span className="v">{fmtHm(x.totals.deep + x.totals.light + x.totals.rem)}</span>
        </button>
      ))}

      <Sheet open={!!s} onClose={() => setS(null)} label="Sommeil">
        {s && (
          <>
            <h2>{s.isNew ? (s.nap ? 'Nouvelle sieste' : 'Nouvelle nuit') : `Corriger ${s.nap ? 'la sieste' : 'la nuit'}`}</h2>
            <p className="lead">{s.isNew ? 'Les phases ne seront pas connues : le score s’appuie sur la durée.' : 'Si la montre s’est trompée sur tes horaires, ajuste-les : les phases sont recalculées.'}</p>
            <Field label="Coucher">
              <input className="input" type="datetime-local" value={toLocalInput(s.start!)} onChange={(e) => e.target.value && setS({ ...s, start: fromLocalInput(e.target.value) })} />
            </Field>
            <Field label="Réveil" hint={`Durée : ${fmtHm(Math.max(0, dur(s)))}`}>
              <input className="input" type="datetime-local" value={toLocalInput(s.end!)} onChange={(e) => e.target.value && setS({ ...s, end: fromLocalInput(e.target.value) })} />
            </Field>
            <Field label="Ressenti au réveil (facultatif)">
              <div className="moods">
                {MOODS.map((m) => (
                  <button key={m.v} type="button" className={`mood ${s.wakeFeeling === m.v ? 'sel' : ''}`} aria-label={m.l} aria-pressed={s.wakeFeeling === m.v} onClick={() => setS({ ...s, wakeFeeling: s.wakeFeeling === m.v ? undefined : m.v })}>
                    <span aria-hidden>{m.e}</span>
                  </button>
                ))}
              </div>
            </Field>
            <button
              className="btn primary"
              onClick={async () => {
                const ok = s.isNew
                  ? await run({ type: 'sleep.add', start: s.start!, end: s.end!, nap: !!s.nap, wakeFeeling: s.wakeFeeling })
                  : await run({ type: 'sleep.update', id: s.id!, start: s.start!, end: s.end!, wakeFeeling: s.wakeFeeling ?? null });
                if (ok) setS(null);
              }}
            >
              Enregistrer
            </button>
            {!s.isNew && (
              <button className="btn danger" style={{ width: '100%', marginTop: 10 }} onClick={async () => (await run({ type: 'sleep.delete', id: s.id! })) && setS(null)}>
                Supprimer
              </button>
            )}
            {error && <p className="w-sub" role="alert">{error}</p>}
          </>
        )}
      </Sheet>
    </div>
  );
}

// ───────────────────────── Douleur ─────────────────────────

export function HistoryDouleur({ api, opId, rev, onChanged }: Props) {
  const [h, reload] = useHistory(api, opId, 'douleur', rev);
  const { run } = useRun(api, opId, () => {
    reload();
    onChanged();
  });
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<CheckIn | null>(null);
  if (!h) return null;

  return (
    <div className="card">
      <strong className="card-title">Historique · douleurs</strong>
      <div className="add-row" style={{ marginTop: 10 }}>
        <button className="btn sm primary-fill" onClick={() => setAdding(true)}><Plus size={16} aria-hidden /> Ajouter une douleur</button>
      </div>
      {h.injuries.filter((i) => i.status === 'active').map((i) => (
        <div className="hist-row" key={i.id} style={{ background: 'var(--amber-soft)' }}>
          <span>
            <span className="t">Récupération en cours · {i.label}</span>
            <span className="s">Depuis le {new Date(`${i.occurredOn}T12:00:00`).toLocaleDateString('fr-FR')} · ajoutée par {i.addedBy.role === 'doc' ? 'le staff' : 'toi'}</span>
          </span>
          <span className="v">{i.severity}/3</span>
        </div>
      ))}
      {h.entries.length === 0 && <p className="w-sub">Aucune douleur signalée sur 14 jours.</p>}
      {h.entries.map((c) => (
        <button className="hist-row" key={c.id} onClick={() => setEditing(c)}>
          <span>
            <span className="t">
              {c.pains.length ? c.pains.map((p) => `${ZONE_LABELS[p.zone]} ${p.intensity}/5`).join(' · ') : 'Rien à signaler'} {byWho(c.edited)} <NewBadge area="home" at={c.at} by={c.addedBy} />
            </span>
            <span className="s">
              {dayLabel(c.date)} · {fmtTime(c.at)} ·{' '}
              {c.context === 'post_session' && c.activityId ? `après « ${h.activities[c.activityId] ?? 'séance'} »` : c.addedBy?.role === 'doc' ? 'ajoutée par le staff' : 'signalée'}
              {c.mood ? ` · ${MOODS[c.mood - 1].e}` : ''}
            </span>
          </span>
          <span className="v">{c.pains.length ? `${Math.max(...c.pains.map((p) => p.intensity))}/5` : '—'}</span>
        </button>
      ))}

      <PainSheet
        open={adding}
        title="Ajouter une douleur"
        lead="Touche la zone puis choisis l’intensité. Tu peux en ajouter plusieurs."
        onClose={() => setAdding(false)}
        onSubmit={async (pains) => {
          if (await run({ type: 'pain.add', pains })) setAdding(false);
        }}
      />
      <PainSheet
        open={!!editing}
        title="Modifier l’entrée"
        lead="Change l’intensité, ajoute ou retire une zone."
        initial={editing?.pains}
        submitLabel="Enregistrer"
        onClose={() => setEditing(null)}
        onSubmit={async (pains) => {
          if (editing && (await run({ type: 'checkin.update', id: editing.id, pains }))) setEditing(null);
        }}
        onDelete={async () => {
          if (editing && (await run({ type: 'checkin.delete', id: editing.id }))) setEditing(null);
        }}
      />
    </div>
  );
}

// ───────────────────────── Nutrition ─────────────────────────

export function HistoryNutrition({ api, opId, rev, onChanged, onAddMeal, onAddDrink }: Props) {
  const [h, reload] = useHistory(api, opId, 'nutrition', rev);
  const { run, error } = useRun(api, opId, () => {
    reload();
    onChanged();
  });
  const [meal, setMeal] = useState<{ m: Meal; label: string; items: MealItemInput[] } | null>(null);
  const [adding, setAdding] = useState<{ name: string; grams: number; busy?: boolean } | null>(null);
  const [addError, setAddError] = useState('');
  const openMeal = (m: Meal) => {
    setAdding(null);
    setAddError('');
    setMeal({ m, label: m.label, items: m.items.map(mealItemView) });
  };
  /** Ajoute un plat au repas en cours d'édition : macros calculées comme à la saisie (IA, sinon référentiel). */
  const addDish = async () => {
    if (!meal || !adding?.name.trim()) return;
    const name = adding.name.trim();
    setAdding({ ...adding, busy: true });
    setAddError('');
    try {
      const n = await api.mealNutrition({ dish: meal.label, items: [{ name, emoji: findFood(name)?.[1].emoji ?? '🍽️', grams: adding.grams }] });
      const it = n.items[0];
      if (!it) throw new Error('Aliment non reconnu');
      setMeal({ ...meal, items: [...meal.items, { ...it, emoji: it.emoji ?? findFood(name)?.[1].emoji ?? '🍽️' }] });
      setAdding(null);
    } catch (e) {
      setAddError((e as Error).message);
      setAdding({ ...adding, busy: false });
    }
  };
  const [drink, setDrink] = useState<HydrationLog | null>(null);
  if (!h) return null;
  const kcal = (m: Meal) => Math.round(m.items.filter((i) => !i.removed).reduce((a, i) => a + i.base.kcal * i.portion, 0));

  return (
    <div className="card">
      <strong className="card-title">Historique · repas et boissons</strong>
      <div className="add-row" style={{ marginTop: 10 }}>
        {onAddMeal && <button className="btn sm primary-fill" onClick={onAddMeal}><Plus size={16} aria-hidden /> Ajouter un plat</button>}
        {onAddDrink && <button className="btn sm secondary" onClick={onAddDrink}><Plus size={16} aria-hidden /> Boisson</button>}
      </div>
      {h.days.filter((d) => d.meals.length || d.drinks.length).map((d) => (
        <div className="hist-day" key={d.date}>
          <h3>{dayLabel(d.date)}</h3>
          {d.meals.map((m) => (
            <button className="hist-row" key={m.id} onClick={() => openMeal(m)}>
              <span>
                <span className="t">
                  <Source origin={m.origin} /> {m.label} {byWho(m.edited)} <NewBadge area="home" at={m.at} by={m.addedBy} />
                </span>
                <span className="s">
                  {fmtTime(m.at)} · {m.items.filter((i) => !i.removed).map((i) => i.name).join(', ')}
                </span>
              </span>
              <span className="v">{kcal(m)} kcal</span>
            </button>
          ))}
          {d.drinks.map((x) => (
            <button className="hist-row" key={x.id} onClick={() => setDrink(x)}>
              <span>
                <span className="t">{x.label ?? 'Boisson'} {x.electrolytes ? '· électrolytes' : ''} {byWho(x.edited)}</span>
                <span className="s">{fmtTime(x.at)}</span>
              </span>
              <span className="v">{fmtVolume(x.ml)}</span>
            </button>
          ))}
        </div>
      ))}

      <Sheet open={!!meal} onClose={() => setMeal(null)} label="Modifier le repas">
        {meal && (
          <>
            <h2>Modifier le repas</h2>
            <p className="lead">Ajuste les quantités ou ajoute un plat : les apports sont recalculés.</p>
            <Field label="Nom">
              <input className="input" value={meal.label} maxLength={80} onChange={(e) => setMeal({ ...meal, label: e.target.value })} />
            </Field>
            {meal.items.map((it, k) => (
              <div className="item-row" key={it.id ?? k} style={{ opacity: it.removed ? 0.45 : 1 }}>
                <span style={{ fontSize: 14 }}>
                  {it.emoji} {it.name}
                  <small className="w-sub" style={{ display: 'block' }}>{it.kcal} kcal · P {it.proteinG} g</small>
                </span>
                <Stepper label={`Quantité ${it.name}`} value={it.grams} step={it.grams >= 100 ? 25 : 10} min={5} max={2000} unit="g" onChange={(g) => setMeal({ ...meal, items: meal.items.map((x, j) => (j === k ? scaleItem(x, g) : x)) })} />
                <button className="btn sm danger" style={{ padding: 0, width: 36 }} aria-label={it.removed ? `Remettre ${it.name}` : `Retirer ${it.name}`} onClick={() => setMeal({ ...meal, items: meal.items.map((x, j) => (j === k ? { ...x, removed: !x.removed } : x)) })}>
                  <Trash2 size={15} aria-hidden />
                </button>
              </div>
            ))}
            {adding ? (
              <div className="card" style={{ marginTop: 12 }}>
                <Field label="Plat à ajouter">
                  <input className="input" autoFocus value={adding.name} maxLength={60} placeholder="ex. yaourt, pain, frites…" onChange={(e) => setAdding({ ...adding, name: e.target.value })} />
                </Field>
                <div className="chips-row" style={{ marginBottom: 10 }}>
                  {Object.values(FOOD_DB).filter((f) => !adding.name.trim() || f.name.toLowerCase().includes(adding.name.trim().toLowerCase())).slice(0, 10).map((f) => (
                    <button key={f.name} className="chip-btn" onClick={() => setAdding({ ...adding, name: f.name })}>
                      {f.emoji} {f.name}
                    </button>
                  ))}
                </div>
                <div style={{ display: 'flex', gap: 10, alignItems: 'center', justifyContent: 'space-between' }}>
                  <Stepper label="Quantité du plat ajouté" value={adding.grams} step={adding.grams >= 100 ? 25 : 10} min={5} max={2000} unit="g" onChange={(g) => setAdding({ ...adding, grams: g })} />
                  <button className="btn sm primary" disabled={!adding.name.trim() || adding.busy} onClick={addDish}>
                    {adding.busy ? 'Calcul…' : 'Ajouter'}
                  </button>
                </div>
                <button className="btn sm secondary" style={{ marginTop: 8 }} onClick={() => setAdding(null)}>Annuler</button>
                {addError && <p className="w-sub" role="alert">{addError}</p>}
              </div>
            ) : (
              <button className="btn sm secondary" style={{ marginTop: 10 }} onClick={() => setAdding({ name: '', grams: 100 })}>
                <Plus size={16} aria-hidden /> Ajouter un plat
              </button>
            )}
            {(() => {
              const t = meal.items.filter((i) => !i.removed).reduce((a, i) => ({ k: a.k + i.kcal, p: a.p + i.proteinG, c: a.c + i.carbsG, f: a.f + i.fatG }), { k: 0, p: 0, c: 0, f: 0 });
              return (
                <p className="w-sub" style={{ margin: '12px 0 0' }} aria-live="polite">
                  Total : <strong>{fmtInt(t.k)} kcal</strong> · protéines {Math.round(t.p)} g · glucides {Math.round(t.c)} g · lipides {Math.round(t.f)} g
                </p>
              );
            })()}
            <button className="btn primary" style={{ marginTop: 14 }} disabled={!!adding?.busy || !meal.items.some((i) => !i.removed)} onClick={async () => (await run({ type: 'meal.update', id: meal.m.id, label: meal.label, items: meal.items })) && setMeal(null)}>
              Enregistrer
            </button>
            <button className="btn danger" style={{ width: '100%', marginTop: 10 }} onClick={async () => (await run({ type: 'meal.delete', id: meal.m.id })) && setMeal(null)}>
              Supprimer le repas
            </button>
            {error && <p className="w-sub" role="alert">{error}</p>}
          </>
        )}
      </Sheet>

      <Sheet open={!!drink} onClose={() => setDrink(null)} label="Modifier la boisson">
        {drink && (
          <>
            <h2>{drink.label ?? 'Boisson'}</h2>
            <p className="lead">Corrige le volume réellement bu.</p>
            <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 16 }}>
              <Stepper label="Volume" value={drink.ml} step={50} min={25} max={3000} format={fmtVolume} onChange={(ml) => setDrink({ ...drink, ml })} />
            </div>
            <button className="btn primary" onClick={async () => (await run({ type: 'drink.update', id: drink.id, ml: drink.ml })) && setDrink(null)}>Enregistrer</button>
            <button className="btn danger" style={{ width: '100%', marginTop: 10 }} onClick={async () => (await run({ type: 'drink.delete', id: drink.id })) && setDrink(null)}>Supprimer</button>
          </>
        )}
      </Sheet>
    </div>
  );
}
