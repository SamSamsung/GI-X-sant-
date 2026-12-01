/**
 * Adaptateur Oura Ring (API v2, OAuth 2.0). Transport : webhooks d'abonnement (create/update/delete
 * par type de données) puis lecture des documents sur /v2/usercollection/*.
 * Points forts de la bague : sommeil (phases par tranche de 5 min), VFC et FC nocturnes, température.
 */
import type { SleepSegment, SleepStage } from '../types';
import { round, type Rng } from '../util';
import { simulateHypnogram, type SimDay } from './sim';
import { emptyBatch, type DataProviderAdapter } from './types';

export interface OuraSleep {
  id: string;
  day: string; // jour du réveil
  type: 'long_sleep' | 'sleep' | 'late_nap' | 'rest';
  bedtime_start: string;
  bedtime_end: string;
  total_sleep_duration: number; // s
  deep_sleep_duration: number;
  light_sleep_duration: number;
  rem_sleep_duration: number;
  awake_time: number;
  average_hrv: number | null; // ms (RMSSD)
  lowest_heart_rate: number | null;
  /** Une lettre par tranche de 5 min : 1 profond, 2 léger, 3 paradoxal, 4 éveil. */
  sleep_phase_5_min: string;
}
export interface OuraReadiness {
  day: string;
  score: number | null; // 0-100
  temperature_deviation: number | null;
}
export interface OuraActivity {
  day: string;
  steps: number;
  active_calories: number;
}
export interface OuraWorkout {
  id: string;
  day: string;
  activity: string; // « running », « strength_training »…
  start_datetime: string;
  end_datetime: string;
  calories: number | null;
  intensity: 'easy' | 'moderate' | 'hard';
  source: 'manual' | 'autodetected' | 'confirmed' | 'workout_heart_rate';
}
export type OuraPull = { sleep?: OuraSleep[]; daily_readiness?: OuraReadiness[]; daily_activity?: OuraActivity[]; workout?: OuraWorkout[] };

const PHASE: Record<string, SleepStage> = { '1': 'deep', '2': 'light', '3': 'rem', '4': 'awake' };
const TYPE_MAP: Record<string, 'run' | 'strength' | 'bike' | 'swim' | 'hike' | 'mobility' | 'combat' | 'other'> = {
  running: 'run',
  strength_training: 'strength',
  cycling: 'bike',
  swimming: 'swim',
  walking: 'hike',
  hiking: 'hike',
  yoga: 'mobility',
  boxing: 'combat',
};
const INTENSITY_HR = { easy: 105, moderate: 130, hard: 150 } as const;

export const ouraAdapter: DataProviderAdapter<OuraPull> = {
  id: 'oura',
  label: 'Oura Ring',
  kinds: ['ring'],
  transport: 'webhook_push',
  auth: 'oauth2',
  normalize(_type, pull, { operatorId, device }) {
    const out = emptyBatch();
    const readiness = new Map((pull.daily_readiness ?? []).map((r) => [r.day, r]));
    for (const s of pull.sleep ?? []) {
      if (s.type === 'rest') continue;
      const t0 = new Date(s.bedtime_start).getTime();
      const segments: SleepSegment[] = [];
      [...s.sleep_phase_5_min].forEach((c, i) => {
        const stage = PHASE[c] ?? 'light';
        const start = new Date(t0 + i * 300_000).toISOString();
        const end = new Date(t0 + (i + 1) * 300_000).toISOString();
        const last = segments[segments.length - 1];
        if (last && last.stage === stage) last.end = end;
        else segments.push({ stage, start, end });
      });
      out.sleeps.push({
        id: `slp_oura_${s.id}`,
        operatorId,
        date: s.day,
        start: s.bedtime_start,
        end: s.bedtime_end,
        segments,
        totals: { deep: round(s.deep_sleep_duration / 60), light: round(s.light_sleep_duration / 60), rem: round(s.rem_sleep_duration / 60), awake: round(s.awake_time / 60) },
        avgHrv: s.average_hrv ?? undefined,
        restingHr: s.lowest_heart_rate ?? undefined,
        nap: s.type === 'late_nap' || (s.type === 'sleep' && s.total_sleep_duration < 3 * 3600),
        origin: 'auto',
        provider: 'oura',
        deviceId: device.id,
      });
    }
    for (const a of pull.daily_activity ?? []) {
      out.dailies.push({
        operatorId,
        date: a.day,
        steps: a.steps,
        activeKcal: a.active_calories,
        // Score « Readiness » 0-100 → énergie du jour
        bodyBatteryHigh: readiness.get(a.day)?.score ?? undefined,
        provider: 'oura',
        deviceId: device.id,
        origin: 'auto',
      });
    }
    for (const w of pull.workout ?? []) {
      const durationMin = round((new Date(w.end_datetime).getTime() - new Date(w.start_datetime).getTime()) / 60_000);
      out.activities.push({
        id: `act_oura_${w.id}`,
        operatorId,
        date: w.day,
        start: w.start_datetime,
        durationMin,
        type: TYPE_MAP[w.activity] ?? 'other',
        label: w.activity.replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase()),
        avgHr: INTENSITY_HR[w.intensity],
        kcal: w.calories ?? undefined,
        load: round(durationMin * ({ easy: 0.8, moderate: 1.4, hard: 2 } as const)[w.intensity]),
        provider: 'oura',
        origin: 'auto',
      });
    }
    return out;
  },
};

export function mockOuraPayloads(day: SimDay, r: Rng, userKey: string): OuraPull {
  // La bague voit le sommeil un peu différemment de la montre (phases, horaires)
  const segs = simulateHypnogram({ ...day, sleep: { ...day.sleep, durationMin: day.sleep.durationMin + r.normal(8, 6), deepPct: day.sleep.deepPct * r.range(0.95, 1.12) } }, r);
  const code: Record<SleepStage, string> = { deep: '1', light: '2', rem: '3', awake: '4' };
  let phases = '';
  const sum: Record<SleepStage, number> = { deep: 0, light: 0, rem: 0, awake: 0 };
  for (const s of segs) {
    const n = Math.max(1, Math.round((s.endSec - s.startSec) / 300));
    phases += code[s.stage].repeat(n);
    sum[s.stage] += n * 300;
  }
  const start = new Date(segs[0].startSec * 1000).toISOString();
  const end = new Date(segs[0].startSec * 1000 + phases.length * 300_000).toISOString();
  const runs = day.activities.filter((a) => a.type === 'run');
  return {
    sleep: [
      {
        id: `${userKey}-${day.date}`,
        day: day.date,
        type: 'long_sleep',
        bedtime_start: start,
        bedtime_end: end,
        total_sleep_duration: sum.deep + sum.light + sum.rem,
        deep_sleep_duration: sum.deep,
        light_sleep_duration: sum.light,
        rem_sleep_duration: sum.rem,
        awake_time: sum.awake,
        average_hrv: Math.round(day.hrv * r.range(0.97, 1.05)),
        lowest_heart_rate: Math.round(day.restingHr - 1),
        sleep_phase_5_min: phases,
      },
    ],
    daily_readiness: [{ day: day.date, score: Math.round(Math.min(100, day.energyHigh * r.range(0.95, 1.03))), temperature_deviation: round(r.normal(0, 0.2), 2) }],
    // La bague sous-compte un peu les pas (main moins mobile)
    daily_activity: [{ day: day.date, steps: Math.round(day.steps * 0.9), active_calories: Math.round(day.activeKcal * 0.85) }],
    // Les courses sont souvent auto-détectées par la bague : doublons de la montre à fusionner
    workout: runs.map((a, i) => {
      const s = new Date(`${day.date}T00:00:00`).getTime() + (a.startHour * 60 + 2) * 60_000;
      return {
        id: `${userKey}-${day.date}-w${i}`,
        day: day.date,
        activity: 'running',
        start_datetime: new Date(s).toISOString(),
        end_datetime: new Date(s + (a.durationMin - 4) * 60_000).toISOString(),
        calories: Math.round((a.kcal ?? 500) * 0.9),
        intensity: 'hard',
        source: 'autodetected',
      };
    }),
  };
}
