import { providers } from './providers';
import type { NormalizedBatch } from './providers/types';
import type {
  AccessLogEntry,
  AuditEntry,
  Activity,
  Alert,
  CalendarItem,
  CalibrationProfile,
  NormalizationConfig,
  SeenArea,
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

export interface DataStore {
  version: number;
  generatedAt: string;
  users: User[];
  profiles: OperatorProfile[];
  consents: Consent[];
  devices: Device[];
  calibrations: CalibrationProfile[];
  /** Référentiel capteurs de l'organisation (modèle de référence + facteurs par modèle). */
  normalization: NormalizationConfig;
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
  audit: AuditEntry[];
  /** Dernière consultation de chaque rubrique, par utilisateur (nouveautés). */
  seen: Record<string, Partial<Record<SeenArea, string>>>;
}

/** À incrémenter à chaque changement de structure : les données locales d'une version antérieure sont alors régénérées. */
export const STORE_VERSION = 5;

/** Vérifie qu'un store chargé (navigateur, fichier) a bien la structure attendue. */
export function isCompatibleStore(s: unknown): s is DataStore {
  const x = s as DataStore | null;
  return !!x && x.version === STORE_VERSION && !!x.seen && Array.isArray(x.profiles) && x.profiles.every((p) => p && typeof p === 'object' && 'personal' in p && 'goal' in p);
}

export const emptyStore = (): DataStore => ({
  version: STORE_VERSION,
  generatedAt: new Date().toISOString(),
  users: [],
  profiles: [],
  consents: [],
  devices: [],
  calibrations: [],
  normalization: { referenceModel: 'Garmin Forerunner 965', models: [] },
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
  audit: [],
  seen: {},
});

const upsert = <T>(arr: T[], item: T, key: (x: T) => string) => {
  const k = key(item);
  const i = arr.findIndex((x) => key(x) === k);
  if (i >= 0) arr[i] = item;
  else arr.push(item);
};

/** Fusionne un lot normalisé dans le store (idempotent : un webhook rejoué ne crée pas de doublon). */
export function mergeBatch(store: DataStore, batch: NormalizedBatch) {
  // Une entrée par capteur : plusieurs appareils peuvent couvrir la même nuit / le même jour,
  // l'arbitrage (sources.ts) choisit ensuite la meilleure source par catégorie de données.
  batch.sleeps.forEach((s) => upsert(store.sleeps, s, (x) => `${x.operatorId}|${x.date}|${x.nap ? 'nap' : 'night'}|${x.deviceId ?? x.provider}`));
  batch.dailies.forEach((d) => upsert(store.dailies, d, (x) => `${x.operatorId}|${x.date}|${x.deviceId ?? x.provider}`));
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
  // Les valeurs sont stockées BRUTES : la conversion au modèle de référence se fait à la lecture
  const batch = raw;
  mergeBatch(store, batch);
  device.lastSyncAt = now.toISOString();
  return batch;
}

export const findUser = (s: DataStore, id: string) => s.users.find((u) => u.id === id);
export const findProfile = (s: DataStore, id: string) => s.profiles.find((p) => p.userId === id);
