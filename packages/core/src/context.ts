import type { DataStore } from './store';
import type {
  Activity,
  CheckIn,
  DailyMetrics,
  ExerciseCompletion,
  GlucoseTrace,
  HydrationLog,
  Injury,
  ISODate,
  Meal,
  OperatorProfile,
  ReturnPlan,
  SleepSession,
} from './types';
import { toISODate } from './util';

/** Vue indexée des données d'un opérateur, construite une fois par requête. */
export interface OpContext {
  store: DataStore;
  operatorId: string;
  profile: OperatorProfile;
  now: Date;
  today: ISODate;
  sleeps: Map<ISODate, SleepSession>;
  naps: Map<ISODate, SleepSession>;
  dailies: Map<ISODate, DailyMetrics>;
  activities: Map<ISODate, Activity[]>;
  meals: Map<ISODate, Meal[]>;
  hydration: Map<ISODate, HydrationLog[]>;
  glucose: Map<ISODate, GlucoseTrace>;
  checkins: CheckIn[]; // triés du plus récent au plus ancien
  completions: ExerciseCompletion[];
  injuries: Injury[];
  plans: ReturnPlan[];
  lastWatchSync: string | null;
  hasCgm: boolean;
}

const group = <T>(xs: T[], key: (x: T) => string) => {
  const m = new Map<string, T[]>();
  for (const x of xs) {
    const k = key(x);
    const arr = m.get(k);
    if (arr) arr.push(x);
    else m.set(k, [x]);
  }
  return m;
};

export function buildContext(store: DataStore, operatorId: string, now = new Date()): OpContext {
  const profile = store.profiles.find((p) => p.userId === operatorId);
  if (!profile) throw new Error(`Profil introuvable : ${operatorId}`);
  const mine = <T extends { operatorId: string }>(xs: T[]) => xs.filter((x) => x.operatorId === operatorId);
  const sleeps = mine(store.sleeps);
  const devices = mine(store.devices);
  const watchSyncs = devices.filter((d) => d.kind === 'watch' && d.lastSyncAt).map((d) => d.lastSyncAt!);
  return {
    store,
    operatorId,
    profile,
    now,
    today: toISODate(now),
    sleeps: new Map(sleeps.filter((s) => !s.nap).map((s) => [s.date, s])),
    naps: new Map(sleeps.filter((s) => s.nap).map((s) => [s.date, s])),
    dailies: new Map(mine(store.dailies).map((d) => [d.date, d])),
    activities: group(mine(store.activities), (a) => a.date),
    meals: group(
      mine(store.meals).sort((a, b) => a.at.localeCompare(b.at)),
      (m) => m.date,
    ),
    hydration: group(mine(store.hydration), (h) => toISODate(new Date(h.at))),
    glucose: new Map(mine(store.glucose).map((g) => [g.date, g])),
    checkins: mine(store.checkins).sort((a, b) => b.at.localeCompare(a.at)),
    completions: mine(store.completions),
    injuries: mine(store.injuries),
    plans: mine(store.plans),
    lastWatchSync: watchSyncs.sort().at(-1) ?? null,
    hasCgm: devices.some((d) => d.kind === 'cgm' && d.active),
  };
}
