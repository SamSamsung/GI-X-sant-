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
import { computeTargets, type TargetsPlan } from './goals';
import type { ReturnPhase, Targets } from './types';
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
  /** Cibles du jour calculées depuis le profil, l'objectif et l'entraînement réel. */
  targets: Targets;
  plan: TargetsPlan;
}

/** Statut d'une phase du Plan de retour, recalculé chaque jour (les dates peuvent être modifiées par le Doc). */
export const phaseStatus = (p: ReturnPhase, today: string): ReturnPhase['status'] => (p.targetDate <= today ? 'done' : p.startDate <= today ? 'current' : 'upcoming');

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
  const today = toISODate(now);
  const plans = mine(store.plans);
  for (const pl of plans) for (const ph of pl.phases) ph.status = phaseStatus(ph, today);
  const plan = computeTargets(profile.personal, profile.goal, mine(store.activities), today);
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
    plans,
    targets: plan.targets,
    plan,
    lastWatchSync: watchSyncs.sort().at(-1) ?? null,
    hasCgm: devices.some((d) => d.kind === 'cgm' && d.active),
  };
}
