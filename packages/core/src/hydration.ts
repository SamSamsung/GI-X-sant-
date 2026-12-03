/**
 * Hydratation : on ne demande JAMAIS un chiffre à l'opérateur.
 * Besoin estimé automatiquement (poids, activité, température, sudation estimée)
 * + bouton « + Boisson » avec des boissons personnalisables (Ma gourde 1 L, un verre…).
 */
import type { OpContext } from './context';
import type { ISODate } from './types';
import { round } from './util';

/** Eau perdue pendant une séance. */
export interface SweatLoss {
  activityId: string;
  label: string;
  ml: number;
  /** `watch` : estimation de la montre (ex. Garmin « eau perdue ») ; `estimated` : calculée ici (effort + chaleur). */
  source: 'watch' | 'estimated';
}

export interface HydrationEstimate {
  date: ISODate;
  /** Besoin total estimé (boissons + eau des aliments), en mL. */
  needMl: number;
  /** À boire : 80 % du besoin de base (le reste vient des aliments) + 100 % de l'eau perdue en séance. */
  drinkTargetMl: number;
  /** Part de base à boire, hors séances. */
  baseDrinkMl: number;
  drunkMl: number;
  /** Nombre de boissons notées aujourd'hui, dont avec électrolytes. */
  drinks: number;
  electrolytes: number;
  /** Eau perdue pendant les séances du jour (somme de `sessions`). */
  sweatMl: number;
  /** Détail par séance. */
  sessions: SweatLoss[];
  ambientTempC?: number;
  hot: boolean;
}

const r50 = (x: number) => round(x / 50) * 50;

/** Estimation de secours : ~1 L de sueur pour ~700 kcal d'effort, majoré de 4 % par °C au-delà de 24 °C. */
export function estimateSweatMl(kcal: number, tempC?: number): number {
  const heat = tempC !== undefined && tempC > 24 ? 1 + (tempC - 24) * 0.04 : 1;
  return (kcal / 700) * 1000 * heat;
}

export function estimateHydration(ctx: OpContext, date: ISODate): HydrationEstimate {
  const { profile } = ctx;
  const daily = ctx.dailies.get(date);
  const acts = ctx.activities.get(date) ?? [];
  const temp = daily?.ambientTempC;
  const base = 35 * profile.personal.weightKg;
  const heatExtra = temp !== undefined && temp > 26 ? (temp - 26) * 70 : 0;
  // Eau perdue par séance : la valeur de la montre quand elle existe, sinon notre estimation
  const sessions: SweatLoss[] = acts.map((a) => {
    const watch = a.stats?.waterMl;
    return watch && watch > 0
      ? { activityId: a.id, label: a.label, ml: round(watch), source: 'watch' as const }
      : { activityId: a.id, label: a.label, ml: round(estimateSweatMl(a.kcal ?? a.durationMin * 8, temp)), source: 'estimated' as const };
  });
  const sweat = sessions.reduce((t, x) => t + x.ml, 0);
  const sweatMl = r50(sweat);
  // Les aliments couvrent ~20 % du besoin de base, mais pas l'eau perdue en séance : elle se boit en entier
  const baseDrinkMl = r50((base + heatExtra) * 0.8);
  const logs = ctx.hydration.get(date) ?? [];
  const drunkMl = logs.reduce((a, l) => a + l.ml, 0);
  return {
    date,
    needMl: r50(base + heatExtra + sweat),
    drinkTargetMl: r50((base + heatExtra) * 0.8 + sweat),
    baseDrinkMl,
    drunkMl,
    drinks: logs.length,
    electrolytes: logs.filter((l) => l.electrolytes).length,
    sweatMl,
    sessions,
    ambientTempC: temp,
    hot: (temp ?? 0) >= 27,
  };
}
