import type { Activity, SleepStage } from '../types';
import type { Rng } from '../util';
import { atTime } from '../util';

/** Journée « physiologique » simulée, que chaque mock fournisseur traduit dans son format natif. */
export interface SimDay {
  date: string; // jour du réveil
  sleep: {
    bedtime: number; // heure décimale la veille (ex. 23.25)
    durationMin: number;
    deepPct: number;
    remPct: number;
    awakeMin: number;
  };
  hrv: number;
  restingHr: number;
  steps: number;
  activeKcal: number;
  stress: number;
  energyHigh: number;
  energyLow: number;
  ambientTempC: number;
  activities: Array<Pick<Activity, 'type' | 'label' | 'durationMin' | 'avgHr' | 'kcal' | 'load'> & { startHour: number }>;
}

export interface SimSegment {
  stage: SleepStage;
  startSec: number; // epoch seconds
  endSec: number;
}

/**
 * Hypnogramme réaliste : cycles de ~90 min, profond surtout en début de nuit,
 * paradoxal qui s'allonge vers le matin, micro-réveils.
 */
export function simulateHypnogram(day: SimDay, r: Rng): SimSegment[] {
  const prev = new Date(atTime(day.date, 0).getTime() - 86_400_000);
  const startMs = prev.getTime() + day.sleep.bedtime * 3_600_000;
  const total = day.sleep.durationMin;
  const deepBudget = total * day.sleep.deepPct;
  const remBudget = total * day.sleep.remPct;
  const awakeBudget = day.sleep.awakeMin;
  const cycles = Math.max(3, Math.round(total / 92));
  const segs: SimSegment[] = [];
  let t = startMs / 1000;
  const push = (stage: SleepStage, min: number) => {
    if (min < 1) return;
    const last = segs[segs.length - 1];
    if (last && last.stage === stage) {
      last.endSec += min * 60;
    } else segs.push({ stage, startSec: t, endSec: t + min * 60 });
    t += min * 60;
  };
  push('awake', Math.min(12, awakeBudget * 0.35));
  for (let c = 0; c < cycles; c++) {
    const w = (cycles - c) / ((cycles * (cycles + 1)) / 2); // poids décroissant pour le profond
    const wr = (c + 1) / ((cycles * (cycles + 1)) / 2); // croissant pour le paradoxal
    const deep = deepBudget * w * r.range(0.85, 1.15);
    const rem = remBudget * wr * r.range(0.85, 1.15);
    const cycleLen = total / cycles;
    const light = Math.max(8, cycleLen - deep - rem);
    push('light', light * 0.55);
    push('deep', deep);
    push('light', light * 0.45);
    push('rem', rem);
    if (c < cycles - 1 && r.chance(0.45)) push('awake', r.range(1, (awakeBudget * 0.65) / cycles + 2));
  }
  push('awake', r.range(2, 6));
  return segs;
}
