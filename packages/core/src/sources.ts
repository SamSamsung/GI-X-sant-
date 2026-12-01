/**
 * Arbitrage multi-capteurs : quand un opérateur porte plusieurs appareils (montre + bague + bracelet…),
 * chaque capteur garde ses propres mesures, et on choisit la meilleure source PAR CATÉGORIE :
 *   - sommeil (durée, phases)  : bague > bracelet > montre > téléphone
 *   - cœur (VFC, FC repos, énergie/récupération) : bague > bracelet > montre > téléphone
 *   - activité (pas, kcal, stress) : montre > téléphone > bague > bracelet
 *   - séances : union de tous les capteurs, doublons fusionnés (chevauchement ≥ 50 %)
 * Une saisie ou correction manuelle gagne toujours. L'opérateur peut forcer un appareil par catégorie.
 * Détails : docs/05-capteurs-synchronisation.md.
 */
import type { DataStore } from './store';
import { factorsFor, normalizeDaily, normalizeSleep } from './normalization';
import type { Activity, DailyMetrics, Device, DeviceKind, ISODate, SleepSession, SourceCategory, SourcePrefs } from './types';

export const DEFAULT_SOURCES: SourcePrefs = { sleep: 'auto', heart: 'auto', activity: 'auto', workouts: 'auto' };

export const CATEGORY_LABELS: Record<SourceCategory, string> = {
  sleep: 'Sommeil',
  heart: 'Cœur et récupération',
  activity: 'Pas et activité',
  workouts: 'Séances',
};

/** Priorité par type d'appareil et par catégorie (plus haut = préféré). */
export const KIND_PRIORITY: Record<SourceCategory, Partial<Record<DeviceKind, number>>> = {
  sleep: { ring: 4, band: 3, watch: 2, phone: 1 },
  heart: { ring: 4, band: 3, watch: 2, phone: 1 },
  activity: { watch: 4, phone: 3, ring: 2, band: 1 },
  workouts: { watch: 4, band: 3, phone: 2, ring: 1 },
};

const MANUAL = 100;
const FORCED = 50;

export interface ResolvedDay {
  sleep?: SleepSession;
  nap?: SleepSession;
  daily?: DailyMetrics;
  /** Appareil retenu par catégorie (« manual » pour une saisie). */
  used: Partial<Record<SourceCategory, string>>;
  /** Nombre de sources disponibles ce jour-là, par catégorie. */
  candidates: Partial<Record<SourceCategory, number>>;
}

export interface Resolution {
  days: Map<ISODate, ResolvedDay>;
  activities: Activity[];
  /** Séances fusionnées car vues par plusieurs capteurs : id gardé → ids absorbés. */
  merged: Map<string, string[]>;
}

function priority(category: SourceCategory, devices: Map<string, Device>, prefs: SourcePrefs, deviceId: string | undefined, origin: string, edited: boolean) {
  if (origin === 'manual' || edited) return MANUAL;
  if (!deviceId) return 0;
  if (prefs[category] === deviceId) return FORCED;
  const d = devices.get(deviceId);
  return d ? (KIND_PRIORITY[category][d.kind] ?? 0) + (d.active ? 0.5 : 0) : 0;
}

const pickBest = <T>(items: T[], score: (x: T) => number) => items.reduce<T | undefined>((best, x) => (best === undefined || score(x) > score(best) ? x : best), undefined);

export function resolveSources(store: DataStore, operatorId: string): Resolution {
  const profile = store.profiles.find((p) => p.userId === operatorId);
  const prefs = { ...DEFAULT_SOURCES, ...(profile?.sources ?? {}) };
  const devices = new Map(store.devices.filter((d) => d.operatorId === operatorId).map((d) => [d.id, d]));
  const days = new Map<ISODate, ResolvedDay>();
  const day = (d: ISODate) => {
    let x = days.get(d);
    if (!x) days.set(d, (x = { used: {}, candidates: {} }));
    return x;
  };
  const src = (deviceId: string | undefined, origin: string, edited: boolean) => (origin === 'manual' || edited ? 'manual' : deviceId ?? 'manual');

  // ── Sommeil (+ cœur nocturne) ──
  // Conversion au modèle de référence AVANT l'arbitrage : on compare des valeurs comparables
  const factors = new Map([...devices.values()].map((d) => [d.id, factorsFor(store, d)]));
  const sleeps = store.sleeps.filter((s) => s.operatorId === operatorId).map((s) => (s.deviceId && factors.has(s.deviceId) ? normalizeSleep(s, factors.get(s.deviceId)!) : s));
  const byDate = new Map<string, SleepSession[]>();
  for (const s of sleeps) {
    const k = `${s.date}|${s.nap ? 'nap' : 'night'}`;
    byDate.set(k, [...(byDate.get(k) ?? []), s]);
  }
  for (const [k, list] of byDate) {
    const [date, kind] = k.split('|');
    const r = day(date);
    const best = pickBest(list, (s) => priority('sleep', devices, prefs, s.deviceId, s.origin, !!s.edited))!;
    if (kind === 'nap') {
      r.nap = best;
      continue;
    }
    // VFC / FC repos : peuvent venir d'un autre capteur que la durée et les phases
    const withHeart = list.filter((s) => s.avgHrv !== undefined || s.restingHr !== undefined);
    const heart = pickBest(withHeart, (s) => priority('heart', devices, prefs, s.deviceId, 'auto', false));
    r.sleep = heart && heart !== best ? { ...best, avgHrv: heart.avgHrv ?? best.avgHrv, restingHr: heart.restingHr ?? best.restingHr } : best;
    r.used.sleep = src(best.deviceId, best.origin, !!best.edited);
    if (heart) r.used.heart = src(heart.deviceId, heart.origin, false);
    r.candidates.sleep = list.length;
  }

  // ── Journées : fusion champ par champ ──
  const dailies = store.dailies.filter((d) => d.operatorId === operatorId).map((d) => (d.deviceId && factors.has(d.deviceId) ? normalizeDaily(d, factors.get(d.deviceId)!) : d));
  const dByDate = new Map<string, DailyMetrics[]>();
  for (const d of dailies) dByDate.set(d.date, [...(dByDate.get(d.date) ?? []), d]);
  for (const [date, list] of dByDate) {
    const r = day(date);
    const field = <K extends keyof DailyMetrics>(key: K, category: SourceCategory) => {
      const has = list.filter((d) => d[key] !== undefined);
      const best = pickBest(has, (d) => priority(category, devices, prefs, d.deviceId, d.origin, !!d.edited && key === 'steps'));
      return best ? { value: best[key], from: best } : undefined;
    };
    const steps = field('steps', 'activity');
    const kcal = field('activeKcal', 'activity');
    const stress = field('avgStress', 'activity');
    const energyHigh = field('bodyBatteryHigh', 'heart');
    const energyLow = field('bodyBatteryLow', 'heart');
    const rhr = field('restingHr', 'heart');
    const temp = list.find((d) => d.ambientTempC !== undefined)?.ambientTempC;
    const intensity = field('intensityMinutes', 'activity');
    const base = steps?.from ?? list[0];
    r.daily = {
      operatorId,
      date,
      steps: steps?.value as number | undefined,
      activeKcal: kcal?.value as number | undefined,
      avgStress: stress?.value as number | undefined,
      bodyBatteryHigh: energyHigh?.value as number | undefined,
      bodyBatteryLow: energyLow?.value as number | undefined,
      restingHr: rhr?.value as number | undefined,
      intensityMinutes: intensity?.value as number | undefined,
      ambientTempC: temp,
      provider: base.provider,
      deviceId: base.deviceId,
      origin: base.origin,
      edited: list.find((d) => d.edited)?.edited,
    };
    if (steps) r.used.activity = src(steps.from.deviceId, steps.from.origin, !!steps.from.edited);
    if (!r.used.heart && (energyHigh || rhr)) r.used.heart = src((energyHigh ?? rhr)!.from.deviceId, 'auto', false);
    r.candidates.activity = list.filter((d) => d.steps !== undefined).length;
  }

  // ── Séances : union + fusion des doublons ──
  const acts = store.activities
    .filter((a) => a.operatorId === operatorId)
    .map((a) => ({ a, p: priority('workouts', devices, prefs, deviceOf(a, devices), a.origin, !!a.edited), s: new Date(a.start).getTime(), e: new Date(a.start).getTime() + a.durationMin * 60_000 }))
    .sort((x, y) => y.p - x.p || x.s - y.s);
  const kept: typeof acts = [];
  const merged = new Map<string, string[]>();
  for (const x of acts) {
    const dup = kept.find((k) => {
      const overlap = Math.min(k.e, x.e) - Math.max(k.s, x.s);
      return overlap > 0 && overlap >= 0.5 * Math.min(k.e - k.s, x.e - x.s);
    });
    if (dup) merged.set(dup.a.id, [...(merged.get(dup.a.id) ?? []), x.a.id]);
    else kept.push(x);
  }
  return { days, activities: kept.map((k) => k.a).sort((a, b) => a.start.localeCompare(b.start)), merged };
}

/** Les séances n'ont pas de deviceId : on le retrouve par la marque (un appareil actif par marque). */
function deviceOf(a: Activity, devices: Map<string, Device>) {
  const same = [...devices.values()].filter((d) => d.provider === a.provider);
  return (same.find((d) => d.active) ?? same[0])?.id;
}
