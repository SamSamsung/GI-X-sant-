/**
 * Adaptateur WHOOP (API Developer v2, OAuth 2.0). Transport : webhooks (recovery.updated,
 * sleep.updated, workout.updated) puis lecture des ressources /v2/recovery, /v2/activity/sleep,
 * /v2/activity/workout, /v2/cycle. Bracelet sans écran : sommeil, récupération (VFC), effort (strain).
 * Pas de compteur de pas dans l'API : l'activité quotidienne vient d'un autre capteur.
 */
import { round, type Rng } from '../util';
import type { SimDay } from './sim';
import { emptyBatch, type DataProviderAdapter } from './types';

export interface WhoopSleep {
  id: string;
  start: string;
  end: string;
  nap: boolean;
  score_state: 'SCORED' | 'PENDING_SCORE' | 'UNSCORABLE';
  score?: {
    stage_summary: {
      total_in_bed_time_milli: number;
      total_awake_time_milli: number;
      total_light_sleep_time_milli: number;
      total_slow_wave_sleep_time_milli: number;
      total_rem_sleep_time_milli: number;
    };
    sleep_performance_percentage: number;
  };
}
export interface WhoopRecovery {
  cycle_id: number;
  sleep_id: string;
  score_state: 'SCORED' | 'PENDING_SCORE' | 'UNSCORABLE';
  score?: { recovery_score: number; resting_heart_rate: number; hrv_rmssd_milli: number; spo2_percentage?: number; skin_temp_celsius?: number };
}
export interface WhoopWorkout {
  id: string;
  start: string;
  end: string;
  sport_name: string;
  score_state: 'SCORED' | 'PENDING_SCORE' | 'UNSCORABLE';
  score?: { strain: number; average_heart_rate: number; max_heart_rate: number; kilojoule: number };
}
export type WhoopPull = { sleep?: WhoopSleep[]; recovery?: WhoopRecovery[]; workout?: WhoopWorkout[] };

const SPORT: Record<string, 'run' | 'strength' | 'bike' | 'swim' | 'hike' | 'mobility' | 'combat' | 'other'> = {
  running: 'run',
  weightlifting: 'strength',
  'functional-fitness': 'strength',
  cycling: 'bike',
  swimming: 'swim',
  hiking: 'hike',
  rucking: 'hike',
  yoga: 'mobility',
  boxing: 'combat',
  'martial-arts': 'combat',
};

const localDate = (iso: string) => {
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export const whoopAdapter: DataProviderAdapter<WhoopPull> = {
  id: 'whoop',
  label: 'WHOOP',
  kinds: ['band'],
  transport: 'webhook_push',
  auth: 'oauth2',
  normalize(_type, pull, { operatorId, device }) {
    const out = emptyBatch();
    const rec = new Map((pull.recovery ?? []).filter((r) => r.score).map((r) => [r.sleep_id, r.score!]));
    for (const s of pull.sleep ?? []) {
      if (s.score_state !== 'SCORED' || !s.score) continue; // pas encore calculé : WHOOP renverra un webhook
      const st = s.score.stage_summary;
      const r = rec.get(s.id);
      const date = localDate(s.end);
      out.sleeps.push({
        id: `slp_whoop_${s.id}`,
        operatorId,
        date,
        start: s.start,
        end: s.end,
        segments: [], // WHOOP ne fournit que les totaux par phase
        totals: {
          deep: round(st.total_slow_wave_sleep_time_milli / 60000),
          light: round(st.total_light_sleep_time_milli / 60000),
          rem: round(st.total_rem_sleep_time_milli / 60000),
          awake: round(st.total_awake_time_milli / 60000),
        },
        avgHrv: r?.hrv_rmssd_milli,
        restingHr: r?.resting_heart_rate,
        nap: s.nap,
        origin: 'auto',
        provider: 'whoop',
        deviceId: device.id,
      });
      if (r && !s.nap)
        out.dailies.push({ operatorId, date, restingHr: r.resting_heart_rate, bodyBatteryHigh: r.recovery_score, provider: 'whoop', deviceId: device.id, origin: 'auto' });
    }
    for (const w of pull.workout ?? []) {
      if (!w.score) continue;
      const durationMin = round((new Date(w.end).getTime() - new Date(w.start).getTime()) / 60_000);
      out.activities.push({
        id: `act_whoop_${w.id}`,
        operatorId,
        date: localDate(w.start),
        start: w.start,
        durationMin,
        type: SPORT[w.sport_name] ?? 'other',
        label: w.sport_name.replace(/-/g, ' ').replace(/^./, (c) => c.toUpperCase()),
        avgHr: w.score.average_heart_rate,
        kcal: round(w.score.kilojoule / 4.184),
        // Strain WHOOP (0-21, logarithmique) → charge interne : exponentielle calée sur le TRIMP
        load: round(4 * Math.exp(w.score.strain / 5.5)),
        provider: 'whoop',
        origin: 'auto',
      });
    }
    return out;
  },
};

const WHOOP_SPORT: Record<string, string> = { run: 'running', strength: 'weightlifting', combat: 'martial-arts', hike: 'rucking', bike: 'cycling', swim: 'swimming', mobility: 'yoga', other: 'activity' };

export function mockWhoopPayloads(day: SimDay, r: Rng, userKey: string): WhoopPull {
  const prev = new Date(`${day.date}T00:00:00`).getTime() - 86_400_000;
  const start = prev + day.sleep.bedtime * 3_600_000;
  const asleep = day.sleep.durationMin * 60_000;
  const awake = day.sleep.awakeMin * 60_000;
  const end = start + asleep + awake;
  const id = `${userKey}-${day.date}`;
  return {
    sleep: [
      {
        id,
        start: new Date(start).toISOString(),
        end: new Date(end).toISOString(),
        nap: false,
        score_state: 'SCORED',
        score: {
          stage_summary: {
            total_in_bed_time_milli: asleep + awake,
            total_awake_time_milli: awake,
            total_slow_wave_sleep_time_milli: Math.round(asleep * day.sleep.deepPct),
            total_rem_sleep_time_milli: Math.round(asleep * day.sleep.remPct),
            total_light_sleep_time_milli: Math.round(asleep * (1 - day.sleep.deepPct - day.sleep.remPct)),
          },
          sleep_performance_percentage: Math.round(Math.min(100, (day.sleep.durationMin / 480) * 100)),
        },
      },
    ],
    recovery: [{ cycle_id: Math.round(r.next() * 1e6), sleep_id: id, score_state: 'SCORED', score: { recovery_score: Math.round(day.energyHigh), resting_heart_rate: Math.round(day.restingHr), hrv_rmssd_milli: round(day.hrv * 1.1, 1) } }],
    workout: day.activities.map((a, i) => {
      const s = new Date(`${day.date}T00:00:00`).getTime() + a.startHour * 3_600_000;
      return {
        id: `${id}-w${i}`,
        start: new Date(s).toISOString(),
        end: new Date(s + a.durationMin * 60_000).toISOString(),
        sport_name: WHOOP_SPORT[a.type] ?? 'activity',
        score_state: 'SCORED',
        score: { strain: round(Math.min(21, 5.5 * Math.log(Math.max(1, (a.durationMin * ((a.avgHr ?? 130) - 55)) / 100))), 1), average_heart_rate: a.avgHr ?? 130, max_heart_rate: (a.avgHr ?? 130) + 25, kilojoule: Math.round((a.kcal ?? 400) * 4.184) },
      };
    }),
  };
}
