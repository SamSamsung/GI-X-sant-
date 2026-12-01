/**
 * Adaptateur Apple Santé (Apple Watch). Il n'existe pas d'API cloud : les données sont lues sur
 * l'iPhone par une petite application compagnon iOS (HealthKit, « background delivery »), qui les
 * envoie au serveur interne au format ci-dessous (échantillons HealthKit sérialisés).
 * Même principe sous Android avec Health Connect (montres Samsung, Pixel, bagues Galaxy / Ultrahuman…).
 */
import type { SleepSegment, SleepStage } from '../types';
import { round, type Rng } from '../util';
import { simulateHypnogram, type SimDay } from './sim';
import { emptyBatch, type DataProviderAdapter } from './types';

/** Échantillon HealthKit simplifié (type + valeur + intervalle). */
export interface HKSample {
  type:
    | 'HKCategoryTypeIdentifierSleepAnalysis'
    | 'HKQuantityTypeIdentifierHeartRateVariabilitySDNN'
    | 'HKQuantityTypeIdentifierRestingHeartRate'
    | 'HKQuantityTypeIdentifierStepCount'
    | 'HKQuantityTypeIdentifierActiveEnergyBurned';
  /** Pour le sommeil : asleepCore, asleepDeep, asleepREM, awake, inBed. */
  value: number | 'inBed' | 'awake' | 'asleepCore' | 'asleepDeep' | 'asleepREM';
  unit?: 'ms' | 'count/min' | 'count' | 'kcal';
  startDate: string;
  endDate: string;
}
export interface HKWorkout {
  uuid: string;
  activityType: 'HKWorkoutActivityTypeRunning' | 'HKWorkoutActivityTypeTraditionalStrengthTraining' | 'HKWorkoutActivityTypeCycling' | 'HKWorkoutActivityTypeHiking' | 'HKWorkoutActivityTypeMartialArts' | 'HKWorkoutActivityTypeYoga' | 'HKWorkoutActivityTypeOther';
  startDate: string;
  endDate: string;
  totalEnergyBurned: number; // kcal
  averageHeartRate?: number;
}
export type HealthKitBatch = { day: string; samples: HKSample[]; workouts: HKWorkout[] };

const SLEEP: Record<string, SleepStage | null> = { asleepCore: 'light', asleepDeep: 'deep', asleepREM: 'rem', awake: 'awake', inBed: null };
const WORKOUT: Record<string, 'run' | 'strength' | 'bike' | 'hike' | 'combat' | 'mobility' | 'other'> = {
  HKWorkoutActivityTypeRunning: 'run',
  HKWorkoutActivityTypeTraditionalStrengthTraining: 'strength',
  HKWorkoutActivityTypeCycling: 'bike',
  HKWorkoutActivityTypeHiking: 'hike',
  HKWorkoutActivityTypeMartialArts: 'combat',
  HKWorkoutActivityTypeYoga: 'mobility',
  HKWorkoutActivityTypeOther: 'other',
};
const LABEL: Record<string, string> = { run: 'Course', strength: 'Renforcement', bike: 'Vélo', hike: 'Marche', combat: 'Combat', mobility: 'Mobilité', other: 'Séance' };

export const appleHealthAdapter: DataProviderAdapter<HealthKitBatch> = {
  id: 'apple_health',
  label: 'Apple Santé',
  kinds: ['watch', 'phone'],
  transport: 'on_device_sdk',
  auth: 'healthkit',
  normalize(_type, batch, { operatorId, device }) {
    const out = emptyBatch();
    const sleep = batch.samples.filter((s) => s.type === 'HKCategoryTypeIdentifierSleepAnalysis' && SLEEP[String(s.value)]);
    if (sleep.length) {
      const segments: SleepSegment[] = sleep.map((s) => ({ stage: SLEEP[String(s.value)]!, start: s.startDate, end: s.endDate })).sort((a, b) => a.start.localeCompare(b.start));
      const totals: Record<SleepStage, number> = { deep: 0, light: 0, rem: 0, awake: 0 };
      for (const g of segments) totals[g.stage] += (new Date(g.end).getTime() - new Date(g.start).getTime()) / 60000;
      const hrv = batch.samples.filter((s) => s.type === 'HKQuantityTypeIdentifierHeartRateVariabilitySDNN').map((s) => Number(s.value));
      const rhr = batch.samples.find((s) => s.type === 'HKQuantityTypeIdentifierRestingHeartRate');
      out.sleeps.push({
        id: `slp_apple_${operatorId}_${batch.day}`,
        operatorId,
        date: batch.day,
        start: segments[0].start,
        end: segments[segments.length - 1].end,
        segments,
        totals: { deep: round(totals.deep), light: round(totals.light), rem: round(totals.rem), awake: round(totals.awake) },
        // SDNN (Apple) : converti vers le référentiel interne par la calibration
        avgHrv: hrv.length ? round(hrv.reduce((a, b) => a + b, 0) / hrv.length, 1) : undefined,
        restingHr: rhr ? Number(rhr.value) : undefined,
        origin: 'auto',
        provider: 'apple_health',
        deviceId: device.id,
      });
    }
    const sum = (t: HKSample['type']) => batch.samples.filter((s) => s.type === t).reduce((a, s) => a + Number(s.value), 0);
    const rhr = batch.samples.find((s) => s.type === 'HKQuantityTypeIdentifierRestingHeartRate');
    out.dailies.push({
      operatorId,
      date: batch.day,
      steps: round(sum('HKQuantityTypeIdentifierStepCount')),
      activeKcal: round(sum('HKQuantityTypeIdentifierActiveEnergyBurned')),
      restingHr: rhr ? Number(rhr.value) : undefined,
      provider: 'apple_health',
      deviceId: device.id,
      origin: 'auto',
    });
    for (const w of batch.workouts) {
      const type = WORKOUT[w.activityType] ?? 'other';
      const durationMin = round((new Date(w.endDate).getTime() - new Date(w.startDate).getTime()) / 60000);
      const x = Math.max(0, Math.min(1, ((w.averageHeartRate ?? 125) - 55) / 135));
      out.activities.push({
        id: `act_apple_${w.uuid}`,
        operatorId,
        date: batch.day,
        start: w.startDate,
        durationMin,
        type,
        label: LABEL[type],
        avgHr: w.averageHeartRate,
        kcal: round(w.totalEnergyBurned),
        load: round(durationMin * x * 0.64 * Math.exp(1.92 * x)),
        provider: 'apple_health',
        origin: 'auto',
      });
    }
    return out;
  },
};

const HK_TYPE: Record<string, HKWorkout['activityType']> = {
  run: 'HKWorkoutActivityTypeRunning',
  strength: 'HKWorkoutActivityTypeTraditionalStrengthTraining',
  bike: 'HKWorkoutActivityTypeCycling',
  hike: 'HKWorkoutActivityTypeHiking',
  combat: 'HKWorkoutActivityTypeMartialArts',
  mobility: 'HKWorkoutActivityTypeYoga',
};

export function mockHealthKitBatch(day: SimDay, r: Rng, userKey: string): HealthKitBatch {
  const segs = simulateHypnogram(day, r);
  const name: Record<SleepStage, HKSample['value']> = { deep: 'asleepDeep', light: 'asleepCore', rem: 'asleepREM', awake: 'awake' };
  const dayStart = new Date(`${day.date}T00:00:00`).getTime();
  const samples: HKSample[] = segs.map((s) => ({ type: 'HKCategoryTypeIdentifierSleepAnalysis', value: name[s.stage], startDate: new Date(s.startSec * 1000).toISOString(), endDate: new Date(s.endSec * 1000).toISOString() }));
  for (let i = 0; i < 4; i++) samples.push({ type: 'HKQuantityTypeIdentifierHeartRateVariabilitySDNN', value: round(day.hrv / 1.2 * r.range(0.85, 1.15), 1), unit: 'ms', startDate: new Date(segs[0].startSec * 1000 + i * 5_400_000).toISOString(), endDate: new Date(segs[0].startSec * 1000 + i * 5_400_000 + 60_000).toISOString() });
  samples.push({ type: 'HKQuantityTypeIdentifierRestingHeartRate', value: Math.round(day.restingHr + 1), unit: 'count/min', startDate: new Date(dayStart).toISOString(), endDate: new Date(dayStart + 86_399_000).toISOString() });
  for (let h = 7; h < 22; h += 3) samples.push({ type: 'HKQuantityTypeIdentifierStepCount', value: Math.round(day.steps / 5), unit: 'count', startDate: new Date(dayStart + h * 3_600_000).toISOString(), endDate: new Date(dayStart + (h + 3) * 3_600_000).toISOString() });
  samples.push({ type: 'HKQuantityTypeIdentifierActiveEnergyBurned', value: Math.round(day.activeKcal), unit: 'kcal', startDate: new Date(dayStart).toISOString(), endDate: new Date(dayStart + 86_399_000).toISOString() });
  return {
    day: day.date,
    samples,
    workouts: day.activities.map((a, i) => ({
      uuid: `${userKey}-${day.date}-${i}`,
      activityType: HK_TYPE[a.type] ?? 'HKWorkoutActivityTypeOther',
      startDate: new Date(dayStart + a.startHour * 3_600_000).toISOString(),
      endDate: new Date(dayStart + (a.startHour * 60 + a.durationMin) * 60_000).toISOString(),
      totalEnergyBurned: a.kcal ?? 300,
      averageHeartRate: a.avgHr,
    })),
  };
}
