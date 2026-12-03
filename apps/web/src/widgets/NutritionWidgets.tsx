import { Droplet, Flame, Sun } from 'lucide-react';
import type { DashboardDTO } from '@gix/core';
import { ScoreRing } from '../components/ScoreRing';
import { Source } from '../components/Source';
import { fmtInt, fmtL } from '../lib/ui';

export function ProteinWidget({ d }: { d: DashboardDTO }) {
  const pct = d.intake.proteinPct;
  return (
    <section className="widget" aria-label="Objectif protéines">
      <div className="big-circle">
        <ScoreRing value={pct === null ? null : Math.min(100, pct)} colorValue={pct === null ? null : Math.min(100, pct / d.intake.dayFraction)} size={112} stroke={10} label="Protéines" />
        <div>
          <div className="num" style={{ fontSize: 40, fontWeight: 600, lineHeight: 1 }}>
            {pct === null ? '—' : `${pct} %`}
          </div>
          <div className="kicker">des protéines</div>
          <div className="w-sub" style={{ display: 'flex', gap: 6, alignItems: 'center', marginTop: 4 }}>
            <Source origin="estimated" />
            {pct === null ? 'Aucun repas photographié aujourd’hui' : `${fmtInt(d.intake.totals.proteinG)} g sur ${d.intake.targets.proteinG} g`}
          </div>
        </div>
      </div>
    </section>
  );
}

function Bar({ label, value, target, unit, frac, icon }: { label: string; value: number | null; target: number; unit: string; frac: number; icon?: React.ReactNode }) {
  const pct = value === null ? 0 : Math.min(100, (100 * value) / target);
  return (
    <div className="bar-row">
      <span className="lbl">{icon}{label}</span>
      <div className="bar" role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={target} aria-valuenow={value ?? 0}>
        <span style={{ width: `${pct}%` }} />
        {frac < 1 && <i className="tick" style={{ left: `${frac * 100}%` }} title="Objectif à cette heure-ci" />}
      </div>
      <span className="val">
        {value === null ? '—' : fmtInt(value)}
        <small> / {fmtInt(target)} {unit}</small>
      </span>
    </div>
  );
}

export function IntakeWidget({ d, bump }: { d: DashboardDTO; bump: boolean }) {
  const { totals, targets, dayFraction, hydration: h, meals } = d.intake;
  const hasMeals = meals.length > 0;
  return (
    <section className="widget" aria-label="Apports du jour">
      <div className="w-head">
        <span className="w-title">Apports du jour</span>
        <span className="w-sub" style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
          <Source origin="estimated" /> {meals.length} repas
        </span>
      </div>
      <div className="bars">
        <Bar label="Protéines" value={hasMeals ? totals.proteinG : null} target={targets.proteinG} unit="g" frac={dayFraction} />
        <Bar label="Glucides" value={hasMeals ? totals.carbsG : null} target={targets.carbsG} unit="g" frac={dayFraction} />
        <Bar label="Lipides" value={hasMeals ? totals.fatG : null} target={targets.fatG} unit="g" frac={dayFraction} />
        <Bar label="Énergie" value={hasMeals ? totals.kcal : null} target={targets.kcal} unit="kcal" frac={dayFraction} icon={<Flame size={13} aria-hidden />} />
        <div className={bump ? 'bump' : ''}>
          <Bar label="Hydratation" value={h.drunkMl} target={h.drinkTargetMl} unit="mL" frac={dayFraction} icon={<Droplet size={13} aria-hidden />} />
        </div>
      </div>
      <p className="w-sub" style={{ margin: '10px 0 0', display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
        <Source origin="estimated" />
        À boire aujourd'hui {fmtInt(h.drinkTargetMl)} mL : {fmtInt(h.baseDrinkMl)} mL de base
        {h.sweatMl > 0 && ` + ${fmtInt(h.sweatMl)} mL perdus en séance`}
        {h.ambientTempC !== undefined ? ` (${Math.round(h.ambientTempC)} °C)` : ''}
        {h.hot && (
          <span className="pill amber" style={{ padding: '2px 8px' }}>
            <Sun size={12} aria-hidden /> Forte chaleur
          </span>
        )}
      </p>
      {h.sessions.length > 0 && (
        <ul className="w-sub" style={{ margin: '6px 0 0', paddingLeft: 18 }}>
          {h.sessions.map((x) => (
            <li key={x.activityId}>
              {x.label} : {x.ml} mL perdus ({x.source === 'watch' ? 'estimation de la montre' : 'estimé sur l’effort'})
            </li>
          ))}
        </ul>
      )}
      <p className="w-sub" style={{ margin: '8px 0 0' }}>
        {h.drinks} boisson{h.drinks > 1 ? 's' : ''}{h.electrolytes ? ` dont ${h.electrolytes} avec électrolytes` : ''} · trait noir = objectif à cette heure-ci · « + Boisson » et « Photo repas » sont sous ton pouce
      </p>
    </section>
  );
}
