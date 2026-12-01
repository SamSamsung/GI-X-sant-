/** Formulaires « Mon compte » et « Mon objectif », partagés par le Profil et l'inscription. */
import { ACTIVITY_LEVELS, ageOn, GOALS, PACES, toISODate, type Diet, type Goal, type GoalType, type PersonalInfo, type TargetsPlan } from '@gix/core';
import { Field, Stepper, Toggle } from './Form';
import { fmtHm, fmtInt } from '../lib/ui';

const DIETS: Record<Diet, string> = { omnivore: 'Omnivore', vegetarien: 'Végétarien', vegan: 'Végan', sans_porc: 'Sans porc', halal: 'Halal' };
const fmtKg = (v: number) => `${v.toFixed(1).replace('.', ',')}`;

export function PersonalForm({ value: p, onChange }: { value: PersonalInfo; onChange: (p: PersonalInfo) => void }) {
  const set = (patch: Partial<PersonalInfo>) => onChange({ ...p, ...patch });
  const age = ageOn(p.birthDate, toISODate(new Date()));
  return (
    <>
      <Field label="Sexe" hint="Sert au calcul du métabolisme de base.">
        <div className="chips-row">
          {(['M', 'F'] as const).map((s) => (
            <button key={s} type="button" className={`chip-btn ${p.sex === s ? 'on' : ''}`} onClick={() => set({ sex: s })}>
              {s === 'M' ? 'Homme' : 'Femme'}
            </button>
          ))}
        </div>
      </Field>
      <Field label={`Date de naissance · ${age} ans`}>
        <input className="input" type="date" value={p.birthDate} max={toISODate(new Date())} onChange={(e) => e.target.value && set({ birthDate: e.target.value })} />
      </Field>
      <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
        <Field label="Taille">
          <Stepper label="Taille" value={p.heightCm} step={1} min={140} max={220} unit="cm" onChange={(heightCm) => set({ heightCm })} />
        </Field>
        <Field label="Poids">
          <Stepper label="Poids" value={p.weightKg} step={0.5} min={40} max={180} unit="kg" format={fmtKg} onChange={(weightKg) => set({ weightKg })} />
        </Field>
      </div>
      <Field label="Masse grasse (facultatif)" hint="Si tu la connais (balance, pli cutané), le calcul utilise ta masse maigre : plus précis.">
        <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
          <Toggle on={p.bodyFatPct !== undefined} label="Je connais ma masse grasse" onChange={(on) => set({ bodyFatPct: on ? 18 : undefined })} />
          {p.bodyFatPct !== undefined && <Stepper label="Masse grasse" value={p.bodyFatPct} step={0.5} min={4} max={50} unit="%" format={fmtKg} onChange={(bodyFatPct) => set({ bodyFatPct })} />}
        </div>
      </Field>
      <Field label="Activité hors entraînement">
        <div style={{ display: 'grid', gap: 6 }}>
          {(Object.entries(ACTIVITY_LEVELS) as Array<[PersonalInfo['activityLevel'], (typeof ACTIVITY_LEVELS)['active']]>).map(([k, a]) => (
            <button key={k} type="button" className={`hist-row ${p.activityLevel === k ? 'sel' : ''}`} onClick={() => set({ activityLevel: k })} aria-pressed={p.activityLevel === k}>
              <span>
                <span className="t">{a.label}</span>
                <span className="s">{a.hint}</span>
              </span>
              <span className="v">×{a.pal.toFixed(2).replace('.', ',')}</span>
            </button>
          ))}
        </div>
      </Field>
      <Field label="Séances d'entraînement par semaine">
        <Stepper label="Séances par semaine" value={p.sessionsPerWeek} step={1} min={0} max={14} unit="/ sem." onChange={(sessionsPerWeek) => set({ sessionsPerWeek })} />
      </Field>
      <Field label="Besoin de sommeil" hint="Automatique : selon ton âge et ta charge. Tu peux le fixer toi-même.">
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
          <span style={{ fontSize: 13 }}>Automatique</span>
          <Toggle on={p.sleepNeedMin === undefined} label="Besoin de sommeil automatique" onChange={(auto) => set({ sleepNeedMin: auto ? undefined : 480 })} />
          {p.sleepNeedMin !== undefined && <Stepper label="Besoin de sommeil" value={p.sleepNeedMin} step={15} min={360} max={660} format={fmtHm} onChange={(sleepNeedMin) => set({ sleepNeedMin })} />}
        </div>
      </Field>
      <Field label="Alimentation">
        <div className="chips-row">
          {(Object.keys(DIETS) as Diet[]).map((d) => (
            <button key={d} type="button" className={`chip-btn ${p.diet === d ? 'on' : ''}`} onClick={() => set({ diet: d })}>
              {DIETS[d]}
            </button>
          ))}
        </div>
      </Field>
    </>
  );
}

type GoalInput = Pick<Goal, 'type' | 'pace' | 'targetWeightKg'>;

export function GoalPicker({ value: g, onChange, weightKg }: { value: GoalInput; onChange: (g: GoalInput) => void; weightKg: number }) {
  const hasPace = g.type !== 'maintien' && g.type !== 'reprise';
  const hasTarget = g.type === 'prise_de_masse' || g.type === 'seche';
  return (
    <>
      <div style={{ display: 'grid', gap: 6, marginBottom: 12 }}>
        {(Object.entries(GOALS) as Array<[GoalType, (typeof GOALS)['maintien']]>).map(([k, info]) => (
          <button key={k} type="button" className={`hist-row ${g.type === k ? 'sel' : ''}`} aria-pressed={g.type === k} onClick={() => onChange({ ...g, type: k, targetWeightKg: k === 'prise_de_masse' || k === 'seche' ? g.targetWeightKg : undefined })}>
            <span>
              <span className="t">{info.label}</span>
              <span className="s">{info.description}</span>
            </span>
          </button>
        ))}
      </div>
      {hasPace && (
        <Field label="Rythme">
          <div className="chips-row">
            {(Object.keys(PACES) as Array<keyof typeof PACES>).map((p) => (
              <button key={p} type="button" className={`chip-btn ${g.pace === p ? 'on' : ''}`} onClick={() => onChange({ ...g, pace: p })}>
                {PACES[p]}
              </button>
            ))}
          </div>
        </Field>
      )}
      {hasTarget && (
        <Field label="Poids visé (facultatif)">
          <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
            <Toggle on={g.targetWeightKg !== undefined} label="Poids visé" onChange={(on) => onChange({ ...g, targetWeightKg: on ? weightKg + (g.type === 'seche' ? -4 : 3) : undefined })} />
            {g.targetWeightKg !== undefined && <Stepper label="Poids visé" value={g.targetWeightKg} step={0.5} min={40} max={180} unit="kg" format={fmtKg} onChange={(targetWeightKg) => onChange({ ...g, targetWeightKg })} />}
          </div>
        </Field>
      )}
    </>
  );
}

/** Cibles calculées et leur explication (« comment c'est calculé »). */
export function TargetsCard({ plan, weightKg, goal }: { plan: TargetsPlan; weightKg: number; goal: GoalInput }) {
  const t = plan.targets;
  const b = plan.breakdown;
  const weeks = goal.targetWeightKg !== undefined ? Math.abs(goal.targetWeightKg - weightKg) / (Math.abs(t.kcal - b.tdee) * 7 / 7700 || 1) : null;
  return (
    <>
      <div className="macro-grid" style={{ gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' }}>
        <div className="macro"><strong>{fmtInt(t.kcal)}</strong><small>kcal / jour</small></div>
        <div className="macro"><strong>{t.proteinG} g</strong><small>protéines ({b.proteinPerKg.toString().replace('.', ',')} g/kg)</small></div>
        <div className="macro"><strong>{t.carbsG} g</strong><small>glucides ({b.carbsPerKg.toString().replace('.', ',')} g/kg)</small></div>
        <div className="macro"><strong>{t.fatG} g</strong><small>lipides ({b.fatPerKg.toString().replace('.', ',')} g/kg)</small></div>
        <div className="macro"><strong>{fmtHm(t.sleepMin)}</strong><small>de sommeil</small></div>
        <div className="macro"><strong>{fmtInt(t.steps)}</strong><small>pas / jour</small></div>
        <div className="macro"><strong>{t.sessionsPerWeek}</strong><small>séances / semaine</small></div>
        <div className="macro"><strong>{(t.waterBaseMl / 1000).toFixed(1).replace('.', ',')} L</strong><small>d'eau de base (+ effort, chaleur)</small></div>
      </div>
      <details>
        <summary style={{ cursor: 'pointer', fontWeight: 600, fontSize: 14 }}>Comment c'est calculé</summary>
        <ul className="audit" style={{ fontSize: 13 }}>
          <li>
            Métabolisme de base ({b.bmrFormula}) : <strong>{fmtInt(b.bmr)} kcal</strong>
            <small>{b.leanMassKg !== null ? `370 + 21,6 × masse maigre (${b.leanMassKg.toString().replace('.', ',')} kg)` : `10 × poids + 6,25 × taille − 5 × âge (${b.age} ans) ${'± constante selon le sexe'}`} · IMC {b.bmi.toString().replace('.', ',')}</small>
          </li>
          <li>
            Dépense de base : {fmtInt(b.bmr)} × {b.pal.toString().replace('.', ',')} = <strong>{fmtInt(b.baseKcal)} kcal</strong>
            <small>Facteur d'activité hors entraînement</small>
          </li>
          <li>
            Entraînement : <strong>+{fmtInt(b.trainingKcal)} kcal/j</strong>
            <small>{b.trainingSource === 'montre' ? 'Moyenne réelle des 14 derniers jours (montre et séances saisies)' : 'Estimé : 450 kcal par séance déclarée'}</small>
          </li>
          <li>
            Dépense totale : <strong>{fmtInt(b.tdee)} kcal</strong> · objectif ×{b.goalFactor.toString().replace('.', ',')} → <strong>{fmtInt(t.kcal)} kcal</strong>
            <small>{b.deficitCapped ? 'Écart plafonné (déficit 750 kcal max, surplus 500 kcal max).' : 'Ajustement selon l’objectif et le rythme.'}</small>
          </li>
          <li>
            Protéines {b.proteinPerKg.toString().replace('.', ',')} g/kg ({b.proteinBasis === 'masse maigre' ? '2,5 g/kg de masse maigre' : 'du poids'}), lipides ≥ 20 % de l'énergie, glucides = le reste
          </li>
          <li>
            Sommeil : {fmtHm(b.sleepBaseMin)} selon l'âge{b.sleepExtraMin ? ` + ${b.sleepExtraMin} min (charge ou objectif)` : ''}{b.sleepOverridden ? ' · fixé par toi' : ''}
          </li>
          {weeks !== null && Number.isFinite(weeks) && weeks > 0 && (
            <li>
              Poids visé {fmtKg(goal.targetWeightKg!)} kg : environ <strong>{Math.round(weeks)} semaines</strong> à ce rythme
              <small>Repère : 7 700 kcal ≈ 1 kg de masse grasse</small>
            </li>
          )}
        </ul>
      </details>
    </>
  );
}
