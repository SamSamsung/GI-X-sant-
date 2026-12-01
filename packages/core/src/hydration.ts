/**
 * Hydratation : on ne demande JAMAIS un chiffre à l'opérateur.
 * Besoin estimé automatiquement (poids, activité, température, sudation estimée)
 * + bouton « + Boisson » avec des boissons personnalisables (Ma gourde 1 L, un verre…).
 */
import type { OpContext } from './context';
import type { ISODate } from './types';
import { round } from './util';

export interface HydrationEstimate {
  date: ISODate;
  /** Besoin total estimé (boissons + eau des aliments), en mL. */
  needMl: number;
  /** Part à boire (~80 % du besoin, le reste vient des aliments). */
  drinkTargetMl: number;
  drunkMl: number;
  /** Nombre de boissons notées aujourd'hui, dont avec électrolytes. */
  drinks: number;
  electrolytes: number;
  /** Sudation estimée liée à l'activité et à la chaleur. */
  sweatMl: number;
  ambientTempC?: number;
  hot: boolean;
}

export function estimateHydration(ctx: OpContext, date: ISODate): HydrationEstimate {
  const { profile } = ctx;
  const daily = ctx.dailies.get(date);
  const acts = ctx.activities.get(date) ?? [];
  const base = 35 * profile.personal.weightKg;
  // ~1 L de sueur pour ~700 kcal d'effort, majoré par la chaleur.
  const temp = daily?.ambientTempC;
  const heat = temp !== undefined && temp > 24 ? 1 + (temp - 24) * 0.04 : 1;
  const effortKcal = acts.reduce((a, x) => a + (x.kcal ?? x.durationMin * 8), 0);
  const sweatMl = round(((effortKcal / 700) * 1000 * heat) / 50) * 50;
  const heatExtra = temp !== undefined && temp > 26 ? (temp - 26) * 70 : 0;
  const needMl = round((base + sweatMl + heatExtra) / 50) * 50;
  const logs = ctx.hydration.get(date) ?? [];
  const drunkMl = logs.reduce((a, l) => a + l.ml, 0);
  return {
    date,
    needMl,
    drinkTargetMl: round((needMl * 0.8) / 50) * 50,
    drunkMl,
    drinks: logs.length,
    electrolytes: logs.filter((l) => l.electrolytes).length,
    sweatMl,
    ambientTempC: temp,
    hot: (temp ?? 0) >= 27,
  };
}
