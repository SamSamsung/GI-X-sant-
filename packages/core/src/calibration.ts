/**
 * Calibration inter-montres : période d'étude de 7 jours à chaque nouvel appareil.
 *  1. Pendant 7 jours, les valeurs de l'appareil sont collectées en parallèle de la ligne de base existante.
 *  2. Ensuite on apprend, mesure par mesure, les facteurs qui ramènent l'appareil au modèle de référence
 *     (voir normalization.ts : recouvrement avec un autre capteur, ou ligne de base d'avant).
 *  3. Pendant ces 7 jours, on applique les facteurs du modèle ou de la marque, et les scores sont « provisoires ».
 */
import type { Device } from './types';

export const CALIBRATION_DAYS = 7;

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
