import { applyCalibration } from './calibration';
import { providers } from './providers';
import type { NormalizedBatch } from './providers/types';
import type {
  AccessLogEntry,
  Activity,
  Alert,
  CalendarItem,
  CalibrationProfile,
  CheckIn,
  Consent,
  DailyMetrics,
  Device,
  Exercise,
  ExerciseCompletion,
  GlucoseTrace,
  HydrationLog,
  Injury,
  Meal,
  OperatorProfile,
  ReturnPlan,
  SleepSession,
  TimelineEvent,
  User,
} from './types';

/** Coéquipier affiché dans « Mon équipe » : uniquement des données sport, jamais médicales. */
export interface TeamMate {
  userId: string;
  name: string;
  callsign: string;
  weekSteps: number;
  streak: number;
  regularity: number; // % de jours actifs sur 28 j
}

export interface DataStore {
  version: number;
  generatedAt: string;
  users: User[];
  profiles: OperatorProfile[];
  consents: Consent[];
  devices: Device[];
  calibrations: CalibrationProfile[];
  sleeps: SleepSession[];
  dailies: DailyMetrics[];
  activities: Activity[];
  glucose: GlucoseTrace[];
  meals: Meal[];
  hydration: HydrationLog[];
  checkins: CheckIn[];
  injuries: Injury[];
  plans: ReturnPlan[];
  exercises: Exercise[];
  completions: ExerciseCompletion[];
  events: TimelineEvent[];
  calendar: CalendarItem[];
  alerts: Alert[];
  accessLog: AccessLogEntry[];
  teamExtras: TeamMate[];
}

export const STORE_VERSION = 1;

export const emptyStore = (): DataStore => ({
  version: STORE_VERSION,
  generatedAt: new Date().toISOString(),
  users: [],
  profiles: [],
  consents: [],
  devices: [],
  calibrations: [],
  sleeps: [],
  dailies: [],
  activities: [],
  glucose: [],
  meals: [],
  hydration: [],
  checkins: [],
  injuries: [],
  plans: [],
  exercises: [],
  completions: [],
  events: [],
  calendar: [],
  alerts: [],
  accessLog: [],
  teamExtras: [],
});

const upsert = <T>(arr: T[], item: T, key: (x: T) => string) => {
  const k = key(item);
  const i = arr.findIndex((x) => key(x) === k);
  if (i >= 0) arr[i] = item;
  else arr.push(item);
};

/** Fusionne un lot normalisé dans le store (idempotent : un webhook rejoué ne crée pas de doublon). */
export function mergeBatch(store: DataStore, batch: NormalizedBatch) {
  batch.sleeps.forEach((s) => upsert(store.sleeps, s, (x) => `${x.operatorId}|${x.date}|${x.nap ? 'nap' : 'night'}`));
  batch.dailies.forEach((d) =>
    upsert(store.dailies, d, (x) => `${x.operatorId}|${x.date}`),
  );
  batch.activities.forEach((a) => upsert(store.activities, a, (x) => x.id));
  batch.glucose.forEach((g) => upsert(store.glucose, g, (x) => `${x.operatorId}|${x.date}`));
}

/**
 * Point d'entrée unique de l'ingestion : payload natif → adaptateur → calibration → store.
 * Utilisé par le worker de webhooks de l'API et par le générateur de démo.
 */
export function ingest(store: DataStore, deviceId: string, payloadType: string, payload: unknown, now = new Date()) {
  const device = store.devices.find((d) => d.id === deviceId);
  if (!device) throw new Error(`Appareil inconnu : ${deviceId}`);
  const adapter = providers[device.provider];
  if (!adapter) throw new Error(`Aucun adaptateur pour ${device.provider}`);
  const raw = adapter.normalize(payloadType, payload, { operatorId: device.operatorId, device });
  const calib = store.calibrations.find((c) => c.deviceId === device.id);
  const batch = applyCalibration(raw, device, calib, now);
  mergeBatch(store, batch);
  device.lastSyncAt = now.toISOString();
  return batch;
}

export const findUser = (s: DataStore, id: string) => s.users.find((u) => u.id === id);
export const findProfile = (s: DataStore, id: string) => s.profiles.find((p) => p.userId === id);
