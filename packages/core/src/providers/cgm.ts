/**
 * Capteurs de glycémie en continu (FreeStyle Libre via LibreView/LibreLinkUp, Dexcom via API partenaire).
 * Valeurs natives en mg/dL, converties en g/L (÷ 100).
 */
import type { Meal } from '../types';
import { atTime, round, type Rng } from '../util';
import { emptyBatch, type DataProviderAdapter } from './types';

export interface LibreGlucoseItem {
  FactoryTimestamp: string; // ISO UTC
  ValueInMgPerDl: number;
  TrendArrow?: number;
}
export type LibrePull = { glucoseMeasurementHistory: LibreGlucoseItem[]; date: string };

export const libreAdapter: DataProviderAdapter<LibrePull> = {
  id: 'freestyle_libre',
  label: 'FreeStyle Libre',
  kinds: ['cgm'],
  transport: 'pull_api',
  auth: 'partner_api',
  normalize(_type, pull, { operatorId }) {
    const out = emptyBatch();
    out.glucose.push({
      operatorId,
      date: pull.date,
      provider: 'freestyle_libre',
      samples: pull.glucoseMeasurementHistory.map((g) => ({ t: g.FactoryTimestamp, gL: round(g.ValueInMgPerDl / 100, 2) })),
    });
    return out;
  },
};

/** Charge glycémique d'un repas (somme IG × glucides / 100). */
export function mealGlycemicLoad(meal: Meal) {
  return meal.items
    .filter((i) => !i.removed)
    .reduce((acc, i) => acc + (i.glycemicIndex * i.base.carbsG * i.portion) / 100, 0);
}

/** Mock Libre : courbe toutes les 15 min avec réponses post-prandiales réalistes. */
export function mockLibrePayload(date: string, meals: Meal[], r: Rng, untilHour = 24): LibrePull {
  const items: LibreGlucoseItem[] = [];
  for (let m = 0; m < untilHour * 60; m += 15) {
    const t = atTime(date, 0, m);
    let mg = 88 + 6 * Math.sin((m / 1440) * Math.PI * 2 - 1.2) + r.normal(0, 2.2);
    // phénomène de l'aube
    if (m > 300 && m < 480) mg += 6 * Math.sin(((m - 300) / 180) * Math.PI);
    for (const meal of meals) {
      const dt = (t.getTime() - new Date(meal.at).getTime()) / 60000;
      if (dt < 0 || dt > 210) continue;
      const gl = mealGlycemicLoad(meal);
      mg += gl * 1.25 * (dt / 40) * Math.exp(1 - dt / 40);
    }
    items.push({ FactoryTimestamp: t.toISOString(), ValueInMgPerDl: Math.round(mg) });
  }
  return { date, glucoseMeasurementHistory: items };
}
