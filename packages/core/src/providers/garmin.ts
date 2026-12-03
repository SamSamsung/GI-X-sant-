/**
 * Adaptateur Garmin Health API (Garmin Connect Developer Program).
 *
 * En production :
 *  - Auth : OAuth 1.0a (Health API) / OAuth 2.0 PKCE (nouvelles intégrations), jetons stockés chiffrés.
 *  - Réception : webhooks « push » par type de résumé (dailies, sleeps, hrv, stressDetails, activities…).
 *    Le serveur répond 200 immédiatement, met le payload en file, puis le traite avec reprise (voir apps/api/src/queue.ts).
 *  - L'accès nécessite une validation partenaire Garmin : en attendant, `mockGarminPayloads` produit des
 *    payloads au format réel pour que la démo tourne sans clés.
 */
import type { Activity, ActivityStats, SleepSegment, SleepSession, SleepStage } from '../types';
import { round, toISODate, type Rng } from '../util';
import { simulateHypnogram, type SimDay } from './sim';
import { emptyBatch, type DataProviderAdapter } from './types';
import { normalizeGarminPersonal, type GarminPersonalPayload } from './garmin-personal';

// ── Formats natifs (sous-ensemble des champs utilisés) ──

interface GarminTimeRange {
  startTimeInSeconds: number;
  endTimeInSeconds: number;
}

export interface GarminDaily {
  summaryId: string;
  calendarDate: string;
  startTimeInSeconds: number;
  startTimeOffsetInSeconds: number;
  durationInSeconds: number;
  steps: number;
  activeKilocalories: number;
  restingHeartRateInBeatsPerMinute: number;
  averageStressLevel: number;
  bodyBatteryChargedValue: number;
  bodyBatteryDrainedValue: number;
  moderateIntensityDurationInSeconds: number;
  vigorousIntensityDurationInSeconds: number;
}

export interface GarminSleep {
  summaryId: string;
  calendarDate: string;
  startTimeInSeconds: number;
  startTimeOffsetInSeconds: number;
  durationInSeconds: number;
  deepSleepDurationInSeconds: number;
  lightSleepDurationInSeconds: number;
  remSleepInSeconds: number;
  awakeDurationInSeconds: number;
  sleepLevelsMap: Partial<Record<'deep' | 'light' | 'rem' | 'awake', GarminTimeRange[]>>;
  validation: 'AUTO_FINAL' | 'ENHANCED_FINAL' | 'DEVICE';
  overallSleepScore?: { value: number; qualifierKey: string };
}

export interface GarminHrv {
  summaryId: string;
  calendarDate: string;
  lastNightAvg: number;
  lastNight5MinHigh: number;
  startTimeInSeconds: number;
}

export interface GarminStressDetails {
  summaryId: string;
  calendarDate: string;
  timeOffsetBodyBatteryValues: Record<string, number>;
}

export interface GarminActivity {
  summaryId: string;
  activityId: number;
  activityType: string;
  activityName: string;
  startTimeInSeconds: number;
  durationInSeconds: number;
  averageHeartRateInBeatsPerMinute: number;
  activeKilocalories: number;
  // Champs complémentaires du Health API (présents selon la montre et le sport)
  distanceInMeters?: number;
  averageSpeedInMetersPerSecond?: number;
  maxSpeedInMetersPerSecond?: number;
  maxHeartRateInBeatsPerMinute?: number;
  totalElevationGainInMeters?: number;
  totalElevationLossInMeters?: number;
  averageRunCadenceInStepsPerMinute?: number;
  maxRunCadenceInStepsPerMinute?: number;
  averageBikeCadenceInRoundsPerMinute?: number;
  steps?: number;
}

/** Corps d'un webhook push Garmin : `{ "<summaryType>": [ ... ] }`. */
export type GarminPush = {
  dailies?: GarminDaily[];
  sleeps?: GarminSleep[];
  hrv?: GarminHrv[];
  stressDetails?: GarminStressDetails[];
  activities?: GarminActivity[];
};

const GARMIN_ACTIVITY_MAP: Record<string, Activity['type']> = {
  RUNNING: 'run',
  STRENGTH_TRAINING: 'strength',
  CYCLING: 'bike',
  LAP_SWIMMING: 'swim',
  HIKING: 'hike',
  YOGA: 'mobility',
  MIXED_MARTIAL_ARTS: 'combat',
};

const iso = (sec: number) => new Date(sec * 1000).toISOString();

export const garminAdapter: DataProviderAdapter<GarminPush | GarminPersonalPayload> = {
  id: 'garmin',
  label: 'Garmin',
  kinds: ['watch'],
  transport: 'webhook_push',
  auth: 'oauth1',
  normalize(type, payload, ctx) {
    // Clé personnelle Garmin Connect (synchro réelle, tirée par le serveur)
    if (type === 'personal_api') return normalizeGarminPersonal(payload as GarminPersonalPayload, ctx);
    const push = payload as GarminPush;
    const { operatorId, device } = ctx;
    const out = emptyBatch();
    const hrvByDate = new Map((push.hrv ?? []).map((h) => [h.calendarDate, h.lastNightAvg]));
    const bbByDate = new Map(
      (push.stressDetails ?? []).map((s) => {
        const v = Object.values(s.timeOffsetBodyBatteryValues ?? {}).filter((x) => typeof x === 'number');
        return [s.calendarDate, v.length ? { high: Math.max(...v), low: Math.min(...v) } : undefined];
      }),
    );
    const rhrByDate = new Map((push.dailies ?? []).map((d) => [d.calendarDate, d.restingHeartRateInBeatsPerMinute]));

    for (const s of push.sleeps ?? []) {
      const segments: SleepSegment[] = [];
      for (const [stage, ranges] of Object.entries(s.sleepLevelsMap ?? {}) as Array<[SleepStage, GarminTimeRange[]]>) {
        for (const r of ranges ?? []) segments.push({ stage, start: iso(r.startTimeInSeconds), end: iso(r.endTimeInSeconds) });
      }
      segments.sort((a, b) => a.start.localeCompare(b.start));
      const session: SleepSession = {
        id: `slp_${s.summaryId}`,
        operatorId,
        date: s.calendarDate,
        start: iso(s.startTimeInSeconds),
        end: iso(s.startTimeInSeconds + s.durationInSeconds + (s.awakeDurationInSeconds ?? 0)),
        segments,
        totals: {
          deep: round((s.deepSleepDurationInSeconds ?? 0) / 60),
          light: round((s.lightSleepDurationInSeconds ?? 0) / 60),
          rem: round((s.remSleepInSeconds ?? 0) / 60),
          awake: round((s.awakeDurationInSeconds ?? 0) / 60),
        },
        avgHrv: hrvByDate.get(s.calendarDate),
        restingHr: rhrByDate.get(s.calendarDate),
        origin: 'auto',
        provider: 'garmin',
        deviceId: device.id,
      };
      out.sleeps.push(session);
    }
    for (const d of push.dailies ?? []) {
      const bb = bbByDate.get(d.calendarDate);
      out.dailies.push({
        operatorId,
        date: d.calendarDate,
        steps: d.steps,
        activeKcal: d.activeKilocalories,
        restingHr: d.restingHeartRateInBeatsPerMinute,
        avgStress: typeof d.averageStressLevel === 'number' && d.averageStressLevel >= 0 ? d.averageStressLevel : undefined,
        bodyBatteryHigh: bb?.high,
        bodyBatteryLow: bb?.low,
        intensityMinutes: round(((d.moderateIntensityDurationInSeconds ?? 0) + 2 * (d.vigorousIntensityDurationInSeconds ?? 0)) / 60),
        provider: 'garmin',
        deviceId: device.id,
        origin: 'auto',
      });
    }
    for (const a of push.activities ?? []) {
      const type = GARMIN_ACTIVITY_MAP[a.activityType] ?? 'other';
      const durationMin = round(a.durationInSeconds / 60);
      out.activities.push({
        id: `act_${a.summaryId}`,
        operatorId,
        date: toISODate(new Date(a.startTimeInSeconds * 1000)),
        start: iso(a.startTimeInSeconds),
        durationMin,
        type,
        label: a.activityName,
        avgHr: a.averageHeartRateInBeatsPerMinute,
        kcal: a.activeKilocalories,
        load: a.averageHeartRateInBeatsPerMinute ? trimp(durationMin, a.averageHeartRateInBeatsPerMinute) : round(durationMin / 2),
        provider: 'garmin',
        origin: 'auto',
        stats: pushStats(a),
      });
    }
    return out;
  },
};

/** Mesures détaillées d'une séance reçue par webhook (on garde ce qui est présent). */
function pushStats(a: GarminActivity): ActivityStats {
  const r = (x: number | undefined, k = 1) => (typeof x === 'number' && Number.isFinite(x) ? Math.round(x * k) / k : undefined);
  const st: ActivityStats = {
    externalId: String(a.activityId ?? a.summaryId),
    end: iso(a.startTimeInSeconds + a.durationInSeconds),
    distanceM: r(a.distanceInMeters),
    avgSpeedMs: r(a.averageSpeedInMetersPerSecond, 1000),
    maxSpeedMs: r(a.maxSpeedInMetersPerSecond, 1000),
    maxHr: r(a.maxHeartRateInBeatsPerMinute),
    elevGainM: r(a.totalElevationGainInMeters),
    elevLossM: r(a.totalElevationLossInMeters),
    avgCadence: r(a.averageRunCadenceInStepsPerMinute ?? a.averageBikeCadenceInRoundsPerMinute),
    maxCadence: r(a.maxRunCadenceInStepsPerMinute),
    steps: r(a.steps),
  };
  for (const k of Object.keys(st) as Array<keyof ActivityStats>) if (st[k] === undefined) delete st[k];
  return st;
}

/** Charge d'entraînement simplifiée (TRIMP de Banister, FCmax 190 / FCrepos 55 par défaut). */
export function trimp(durationMin: number, avgHr: number, hrRest = 55, hrMax = 190) {
  const x = Math.max(0, Math.min(1, (avgHr - hrRest) / (hrMax - hrRest)));
  return round(durationMin * x * 0.64 * Math.exp(1.92 * x));
}

const ACTIVITY_TO_GARMIN: Record<Activity['type'], string> = {
  run: 'RUNNING',
  strength: 'STRENGTH_TRAINING',
  bike: 'CYCLING',
  swim: 'LAP_SWIMMING',
  hike: 'HIKING',
  mobility: 'YOGA',
  combat: 'MIXED_MARTIAL_ARTS',
  other: 'OTHER',
};

/** Mock Garmin : produit un push au format réel à partir d'une journée simulée. */
export function mockGarminPayloads(day: SimDay, r: Rng, userKey: string): GarminPush {
  const segs = simulateHypnogram(day, r);
  const offset = -new Date().getTimezoneOffset() * 60;
  const levels: GarminSleep['sleepLevelsMap'] = { deep: [], light: [], rem: [], awake: [] };
  const sum: Record<SleepStage, number> = { deep: 0, light: 0, rem: 0, awake: 0 };
  for (const s of segs) {
    levels[s.stage]!.push({ startTimeInSeconds: Math.round(s.startSec), endTimeInSeconds: Math.round(s.endSec) });
    sum[s.stage] += s.endSec - s.startSec;
  }
  const sleepStart = Math.round(segs[0].startSec);
  const dayStart = Math.round(new Date(`${day.date}T00:00:00`).getTime() / 1000);
  const bb: Record<string, number> = {};
  for (let h = 0; h <= 22; h += 2) {
    const k = h / 22;
    bb[String(h * 3600)] = Math.round(day.energyHigh - (day.energyHigh - day.energyLow) * Math.pow(k, 1.2));
  }
  const id = `${userKey}-${day.date}`;
  return {
    sleeps: [
      {
        summaryId: `sleep-${id}`,
        calendarDate: day.date,
        startTimeInSeconds: sleepStart,
        startTimeOffsetInSeconds: offset,
        durationInSeconds: Math.round(sum.deep + sum.light + sum.rem),
        deepSleepDurationInSeconds: Math.round(sum.deep),
        lightSleepDurationInSeconds: Math.round(sum.light),
        remSleepInSeconds: Math.round(sum.rem),
        awakeDurationInSeconds: Math.round(sum.awake),
        sleepLevelsMap: levels,
        validation: 'ENHANCED_FINAL',
      },
    ],
    hrv: [
      {
        summaryId: `hrv-${id}`,
        calendarDate: day.date,
        lastNightAvg: Math.round(day.hrv),
        lastNight5MinHigh: Math.round(day.hrv * 1.35),
        startTimeInSeconds: sleepStart,
      },
    ],
    stressDetails: [{ summaryId: `stress-${id}`, calendarDate: day.date, timeOffsetBodyBatteryValues: bb }],
    dailies: [
      {
        summaryId: `daily-${id}`,
        calendarDate: day.date,
        startTimeInSeconds: dayStart,
        startTimeOffsetInSeconds: offset,
        durationInSeconds: 86400,
        steps: Math.round(day.steps),
        activeKilocalories: Math.round(day.activeKcal),
        restingHeartRateInBeatsPerMinute: Math.round(day.restingHr),
        averageStressLevel: Math.round(day.stress),
        bodyBatteryChargedValue: Math.round(day.energyHigh - day.energyLow),
        bodyBatteryDrainedValue: Math.round(day.energyHigh - day.energyLow + 5),
        moderateIntensityDurationInSeconds: day.activities.reduce((a, x) => a + x.durationMin * 30, 0),
        vigorousIntensityDurationInSeconds: day.activities.reduce((a, x) => a + x.durationMin * 20, 0),
      },
    ],
    activities: day.activities.map((a, i) => ({
      summaryId: `act-${id}-${i}`,
      activityId: Math.abs(Math.round(r.next() * 1e10)),
      activityType: ACTIVITY_TO_GARMIN[a.type],
      activityName: a.label,
      startTimeInSeconds: dayStart + Math.round(a.startHour * 3600),
      durationInSeconds: a.durationMin * 60,
      averageHeartRateInBeatsPerMinute: a.avgHr ?? 130,
      activeKilocalories: a.kcal ?? 300,
    })),
  };
}
