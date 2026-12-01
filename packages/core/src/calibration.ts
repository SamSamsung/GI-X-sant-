/**
 * Calibration inter-montres : période d'étude de 7 jours à chaque nouvel appareil.
 *  1. Pendant 7 jours, les valeurs de l'appareil sont collectées en parallèle de la ligne de base existante.
 *  2. On estime pour chaque métrique un facteur (scale/offset) qui ramène l'appareil au référentiel interne
 *     (celui de la ligne de base personnelle de l'opérateur).
 *  3. Tant que la période n'est pas terminée, on applique des a priori par marque et les scores sont « provisoires ».
 */
import type { NormalizedBatch } from './providers/types';
import type { DataStore } from './store';
import type { CalibrationProfile, Device, ProviderId } from './types';
import { mean, round } from './util';

export const CALIBRATION_DAYS = 7;

/** A priori population (écarts typiques entre marques), utilisés avant la fin de la calibration. */
const PRIORS: Partial<Record<ProviderId, CalibrationProfile['factors']>> = {
  garmin: {},
  polar: { hrv: { scale: 1 / 1.1, offset: 0 } },
  apple_health: { hrv: { scale: 1.2, offset: 0 } }, // SDNN ponctuel → équivalent RMSSD nocturne (affiné pendant la calibration)
  whoop: { hrv: { scale: 1 / 1.1, offset: 0 } }, // RMSSD mesuré en sommeil profond, un peu plus haut
  oura: {}, // RMSSD moyen nocturne : proche du référentiel
  suunto: { hrv: { scale: 0.95, offset: 0 } },
};

export interface CalibrationStatus {
  inProgress: boolean;
  day: number; // 1..7
  total: number;
  deviceLabel: string;
}

export function calibrationStatus(device: Device | undefined, now: Date): CalibrationStatus | null {
  if (!device) return null;
  const start = new Date(device.pairedAt).getTime();
  const end = new Date(device.calibrationEndsAt).getTime();
  if (now.getTime() >= end) return { inProgress: false, day: CALIBRATION_DAYS, total: CALIBRATION_DAYS, deviceLabel: device.model };
  const day = Math.min(CALIBRATION_DAYS, Math.floor((now.getTime() - start) / 86_400_000) + 1);
  return { inProgress: true, day, total: CALIBRATION_DAYS, deviceLabel: device.model };
}

const f = (v: number | undefined, k?: { scale: number; offset: number }) =>
  v === undefined || !k ? v : round(v * k.scale + k.offset, 1);

export function applyCalibration(batch: NormalizedBatch, device: Device, profile: CalibrationProfile | undefined, now: Date): NormalizedBatch {
  const done = now.getTime() >= new Date(device.calibrationEndsAt).getTime();
  const factors = done && profile ? profile.factors : { ...(PRIORS[device.provider] ?? {}), ...(profile?.factors ?? {}) };
  return {
    ...batch,
    sleeps: batch.sleeps.map((s) => ({ ...s, avgHrv: f(s.avgHrv, factors.hrv), restingHr: f(s.restingHr, factors.restingHr) })),
    dailies: batch.dailies.map((d) => ({
      ...d,
      restingHr: f(d.restingHr, factors.restingHr),
      avgStress: f(d.avgStress, factors.stress),
      bodyBatteryHigh: f(d.bodyBatteryHigh, factors.energy),
    })),
  };
}

/**
 * Apprend les facteurs d'un nouvel appareil en comparant ses valeurs brutes de la période d'étude
 * à la ligne de base des 21 jours précédents (ancien appareil, déjà normalisé).
 */
export function learnCalibration(
  store: DataStore,
  device: Device,
  rawNewHrv: number[],
  rawNewRhr: number[],
): CalibrationProfile {
  const before = store.sleeps.filter((s) => s.operatorId === device.operatorId && s.deviceId !== device.id);
  const baseHrv = mean(before.map((s) => s.avgHrv!).filter(Number.isFinite));
  const baseRhr = mean(before.map((s) => s.restingHr!).filter(Number.isFinite));
  const factors: CalibrationProfile['factors'] = {};
  if (rawNewHrv.length >= 3 && Number.isFinite(baseHrv)) factors.hrv = { scale: round(baseHrv / mean(rawNewHrv), 3), offset: 0 };
  if (rawNewRhr.length >= 3 && Number.isFinite(baseRhr)) factors.restingHr = { scale: 1, offset: round(baseRhr - mean(rawNewRhr), 1) };
  return {
    deviceId: device.id,
    factors,
    baseline: { hrv: round(baseHrv), restingHr: round(baseRhr) },
    daysCollected: rawNewHrv.length,
  };
}
