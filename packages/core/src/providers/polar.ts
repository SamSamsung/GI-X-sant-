/**
 * Adaptateur Polar AccessLink (API v3) – transport « pull » après notification webhook, auth OAuth 2.0.
 * Démontre la couche d'abstraction : un second format natif converti vers le même modèle interne.
 */
import type { SleepSegment, SleepStage } from '../types';
import { round, type Rng } from '../util';
import { simulateHypnogram, type SimDay } from './sim';
import { emptyBatch, type DataProviderAdapter } from './types';

export interface PolarSleep {
  polar_user: string;
  date: string;
  sleep_start_time: string;
  sleep_end_time: string;
  light_sleep: number; // s
  deep_sleep: number;
  rem_sleep: number;
  total_interruption_duration: number;
  /** "HH:MM" → 0 éveil, 1 paradoxal, 2-3 léger, 4 profond */
  hypnogram: Record<string, number>;
}

export interface PolarNightlyRecharge {
  date: string;
  heart_rate_avg: number;
  heart_rate_variability_avg: number;
  ans_charge: number; // -10 … +10
}

export interface PolarDailyActivity {
  date: string;
  active_steps: number;
  active_calories: number;
}

export type PolarPull = {
  sleep?: PolarSleep[];
  nightly_recharge?: PolarNightlyRecharge[];
  activity?: PolarDailyActivity[];
};

const STAGE: Record<number, SleepStage> = { 0: 'awake', 1: 'rem', 2: 'light', 3: 'light', 4: 'deep' };

export const polarAdapter: DataProviderAdapter<PolarPull> = {
  id: 'polar',
  label: 'Polar',
  kinds: ['watch'],
  transport: 'pull_api',
  auth: 'oauth2',
  normalize(_type, pull, { operatorId, device }) {
    const out = emptyBatch();
    const recharge = new Map((pull.nightly_recharge ?? []).map((n) => [n.date, n]));
    for (const s of pull.sleep ?? []) {
      const start = new Date(s.sleep_start_time);
      const end = new Date(s.sleep_end_time);
      const keys = Object.keys(s.hypnogram);
      const toDate = (hhmm: string) => {
        const [h, m] = hhmm.split(':').map(Number);
        const d = new Date(start);
        d.setHours(h, m, 0, 0);
        if (d.getTime() < start.getTime() - 60_000) d.setDate(d.getDate() + 1);
        return d;
      };
      const segments: SleepSegment[] = keys.map((k, i) => ({
        stage: STAGE[s.hypnogram[k]] ?? 'light',
        start: toDate(k).toISOString(),
        end: (i + 1 < keys.length ? toDate(keys[i + 1]) : end).toISOString(),
      }));
      const n = recharge.get(s.date);
      out.sleeps.push({
        id: `slp_polar_${s.polar_user}_${s.date}`,
        operatorId,
        date: s.date,
        start: start.toISOString(),
        end: end.toISOString(),
        segments,
        totals: {
          deep: round(s.deep_sleep / 60),
          light: round(s.light_sleep / 60),
          rem: round(s.rem_sleep / 60),
          awake: round(s.total_interruption_duration / 60),
        },
        avgHrv: n?.heart_rate_variability_avg,
        restingHr: n?.heart_rate_avg ? round(n.heart_rate_avg * 0.92) : undefined,
        origin: 'auto',
        provider: 'polar',
        deviceId: device.id,
      });
    }
    for (const a of pull.activity ?? []) {
      const n = recharge.get(a.date);
      out.dailies.push({
        operatorId,
        date: a.date,
        steps: a.active_steps,
        activeKcal: a.active_calories,
        restingHr: n ? round(n.heart_rate_avg * 0.92) : undefined,
        // Pas de « stress » chez Polar ; la recharge SNA est convertie en énergie 0-100.
        bodyBatteryHigh: n ? round(50 + n.ans_charge * 4.5) : undefined,
        provider: 'polar',
        deviceId: device.id,
        origin: 'auto',
      });
    }
    return out;
  },
};

const pad = (n: number) => String(n).padStart(2, '0');

export function mockPolarPayloads(day: SimDay, r: Rng, userKey: string): PolarPull {
  const segs = simulateHypnogram(day, r);
  const hyp: Record<string, number> = {};
  const code: Record<SleepStage, number> = { awake: 0, rem: 1, light: 2, deep: 4 };
  const sum: Record<SleepStage, number> = { deep: 0, light: 0, rem: 0, awake: 0 };
  for (const s of segs) {
    const d = new Date(s.startSec * 1000);
    hyp[`${pad(d.getHours())}:${pad(d.getMinutes())}`] = code[s.stage];
    sum[s.stage] += s.endSec - s.startSec;
  }
  return {
    sleep: [
      {
        polar_user: userKey,
        date: day.date,
        sleep_start_time: new Date(segs[0].startSec * 1000).toISOString(),
        sleep_end_time: new Date(segs[segs.length - 1].endSec * 1000).toISOString(),
        light_sleep: Math.round(sum.light),
        deep_sleep: Math.round(sum.deep),
        rem_sleep: Math.round(sum.rem),
        total_interruption_duration: Math.round(sum.awake),
        hypnogram: hyp,
      },
    ],
    // Polar mesure une VFC un peu plus haute que Garmin chez le même sujet : la calibration corrige l'écart.
    nightly_recharge: [
      {
        date: day.date,
        heart_rate_avg: Math.round(day.restingHr / 0.92),
        heart_rate_variability_avg: Math.round(day.hrv * 1.12),
        ans_charge: round((day.energyHigh - 50) / 4.5, 1),
      },
    ],
    activity: [{ date: day.date, active_steps: Math.round(day.steps), active_calories: Math.round(day.activeKcal) }],
  };
}
