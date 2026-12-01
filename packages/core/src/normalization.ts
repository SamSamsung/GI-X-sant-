/**
 * Référentiel capteurs : rendre comparables des mesures venant de modèles différents.
 *
 * On choisit un MODÈLE DE RÉFÉRENCE (ex. Garmin Forerunner 965). Chaque autre modèle reçoit, par mesure,
 * un facteur qui convertit ses valeurs « comme si » la référence les avait mesurées :
 *     valeur_référence = valeur_appareil × scale + offset
 * Exemple : un modèle B qui mesure 20 % de sommeil en moins (B = 0,8 × A) reçoit scale = 1 / 0,8 = 1,25.
 *
 * Ordre de priorité des facteurs, mesure par mesure :
 *   1. facteurs PERSONNELS de l'appareil (appris sur l'opérateur pendant ses 7 jours de calibration) ;
 *   2. facteurs du MODÈLE (table de l'organisation : saisis d'après une étude interne, ou appris sur la cohorte) ;
 *   3. a priori par MARQUE ; 4. aucun (×1).
 * Les données brutes ne sont jamais modifiées : la conversion se fait à la lecture, un facteur changé
 * s'applique donc aussi à tout l'historique.
 */
import type { DataStore } from './store';
import type { CalibrationProfile, DailyMetrics, Device, Factor, ModelFactors, NormalizationConfig, NormMetric, ProviderId, SleepSession } from './types';
import { addDays, mean, round, toISODate } from './util';

export const NORM_METRICS: Array<{ id: NormMetric; label: string; kind: 'ratio' | 'offset' }> = [
  { id: 'sleepMin', label: 'Durée de sommeil', kind: 'ratio' },
  { id: 'deepMin', label: 'Sommeil profond', kind: 'ratio' },
  { id: 'remMin', label: 'Sommeil paradoxal', kind: 'ratio' },
  { id: 'awakeMin', label: 'Éveils nocturnes', kind: 'ratio' },
  { id: 'hrv', label: 'VFC', kind: 'ratio' },
  { id: 'restingHr', label: 'FC au repos', kind: 'offset' },
  { id: 'steps', label: 'Pas', kind: 'ratio' },
  { id: 'activeKcal', label: 'Calories actives', kind: 'ratio' },
  { id: 'energy', label: 'Énergie / récupération', kind: 'ratio' },
];

/** A priori par marque (écarts typiques publiés ou observés), en attendant mieux. */
export const PROVIDER_DEFAULTS: Partial<Record<ProviderId, Partial<Record<NormMetric, Factor>>>> = {
  polar: { hrv: { scale: 1 / 1.1, offset: 0 } },
  apple_health: { hrv: { scale: 1.2, offset: 0 } }, // SDNN ponctuel → équivalent RMSSD nocturne
  whoop: { hrv: { scale: 1 / 1.1, offset: 0 } }, // RMSSD mesuré en sommeil profond
  suunto: { hrv: { scale: 0.95, offset: 0 } },
};

export const DEFAULT_NORMALIZATION: NormalizationConfig = { referenceModel: 'Garmin Forerunner 965', models: [] };

const ID: Factor = { scale: 1, offset: 0 };

export interface DeviceFactors {
  factors: Partial<Record<NormMetric, Factor>>;
  /** Origine de chaque facteur, pour l'affichage. */
  origin: Partial<Record<NormMetric, 'personnel' | 'modèle' | 'marque' | 'référence'>>;
  isReference: boolean;
}

export function factorsFor(store: DataStore, device: Device | undefined): DeviceFactors {
  const cfg = store.normalization ?? DEFAULT_NORMALIZATION;
  if (!device) return { factors: {}, origin: {}, isReference: false };
  if (device.model === cfg.referenceModel) return { factors: {}, origin: {}, isReference: true };
  const factors: Partial<Record<NormMetric, Factor>> = {};
  const origin: DeviceFactors['origin'] = {};
  const layers: Array<[DeviceFactors['origin'][NormMetric], Partial<Record<NormMetric, Factor>> | undefined]> = [
    ['marque', PROVIDER_DEFAULTS[device.provider]],
    ['modèle', cfg.models.find((m) => m.model === device.model)?.factors],
    ['personnel', store.calibrations.find((c) => c.deviceId === device.id)?.factors],
  ];
  for (const [o, f] of layers)
    for (const [k, v] of Object.entries(f ?? {}) as Array<[NormMetric, Factor]>) {
      factors[k] = v;
      origin[k] = o;
    }
  return { factors, origin, isReference: false };
}

const apply = (v: number | undefined, f?: Factor) => (v === undefined ? undefined : f ? round(v * f.scale + f.offset, 1) : v);

/** Nuit convertie au référentiel : chaque phase par son facteur (ou celui de la durée totale). */
export function normalizeSleep(s: SleepSession, df: DeviceFactors): SleepSession {
  if (df.isReference || !Object.keys(df.factors).length || s.origin === 'manual') return s;
  const f = df.factors;
  const total = f.sleepMin ?? ID;
  const deep = Math.round((s.totals.deep * (f.deepMin ?? total).scale));
  const rem = Math.round((s.totals.rem * (f.remMin ?? total).scale));
  const rawAsleep = s.totals.deep + s.totals.light + s.totals.rem;
  const asleep = Math.round(rawAsleep * total.scale + total.offset);
  const light = Math.max(0, asleep - deep - rem);
  const awake = Math.round(s.totals.awake * (f.awakeMin ?? ID).scale);
  return {
    ...s,
    totals: { deep, rem, light, awake },
    avgHrv: apply(s.avgHrv, f.hrv),
    restingHr: apply(s.restingHr, f.restingHr),
    normalization: { rawAsleepMin: rawAsleep, sleepScale: total.scale },
  };
}

export function normalizeDaily(d: DailyMetrics, df: DeviceFactors): DailyMetrics {
  if (df.isReference || !Object.keys(df.factors).length || d.origin === 'manual') return d;
  const f = df.factors;
  return {
    ...d,
    steps: d.steps === undefined ? undefined : Math.round(apply(d.steps, f.steps)!),
    activeKcal: d.activeKcal === undefined ? undefined : Math.round(apply(d.activeKcal, f.activeKcal)!),
    restingHr: apply(d.restingHr, f.restingHr),
    bodyBatteryHigh: d.bodyBatteryHigh === undefined ? undefined : Math.min(100, apply(d.bodyBatteryHigh, f.energy)!),
  };
}

// ───────────────────────── Apprentissage ─────────────────────────

type Pair = { ref: number; dev: number };

/** Valeurs d'une mesure, par jour, pour un appareil (brutes). */
function series(store: DataStore, device: Device, metric: NormMetric): Map<string, number> {
  const out = new Map<string, number>();
  if (['sleepMin', 'deepMin', 'remMin', 'awakeMin', 'hrv'].includes(metric) || metric === 'restingHr') {
    for (const s of store.sleeps.filter((x) => x.deviceId === device.id && !x.nap)) {
      const v =
        metric === 'sleepMin' ? s.totals.deep + s.totals.light + s.totals.rem
        : metric === 'deepMin' ? s.totals.deep
        : metric === 'remMin' ? s.totals.rem
        : metric === 'awakeMin' ? s.totals.awake
        : metric === 'hrv' ? s.avgHrv
        : s.restingHr;
      if (v !== undefined) out.set(s.date, v);
    }
  }
  if (['steps', 'activeKcal', 'energy'].includes(metric) || (metric === 'restingHr' && !out.size)) {
    for (const d of store.dailies.filter((x) => x.deviceId === device.id)) {
      const v = metric === 'steps' ? d.steps : metric === 'activeKcal' ? d.activeKcal : metric === 'energy' ? d.bodyBatteryHigh : d.restingHr;
      if (v !== undefined) out.set(d.date, v);
    }
  }
  return out;
}

/** Même série, convertie au référentiel avec les facteurs actuels de l'appareil. */
function normalizedSeries(store: DataStore, device: Device, metric: NormMetric) {
  const df = factorsFor(store, device);
  const f = df.isReference ? undefined : df.factors[metric] ?? (['deepMin', 'remMin'].includes(metric) ? df.factors.sleepMin : undefined);
  const s = series(store, device, metric);
  return new Map([...s].map(([d, v]) => [d, f ? v * f.scale + f.offset : v]));
}

function factorFrom(pairs: Pair[], kind: 'ratio' | 'offset'): Factor | null {
  const ok = pairs.filter((p) => Number.isFinite(p.ref) && Number.isFinite(p.dev) && p.dev > 0);
  if (ok.length < 3) return null;
  if (kind === 'offset') return { scale: 1, offset: round(mean(ok.map((p) => p.ref - p.dev)), 1) };
  // Rapport des moyennes : robuste aux nuits isolées, sans biais de petites valeurs
  return { scale: round(mean(ok.map((p) => p.ref)) / mean(ok.map((p) => p.dev)), 3), offset: 0 };
}

/**
 * Facteurs personnels d'un appareil. Méthode préférée : jours où il a été porté EN MÊME TEMPS qu'un autre
 * capteur (comparaison directe). À défaut, comparaison à la ligne de base des 28 jours précédant l'appairage.
 */
export function learnPersonal(store: DataStore, device: Device, now = new Date()): CalibrationProfile | null {
  const others = store.devices.filter((d) => d.operatorId === device.operatorId && d.id !== device.id && d.kind !== 'cgm');
  const factors: CalibrationProfile['factors'] = {};
  let method: CalibrationProfile['method'] = 'overlap';
  let pairsUsed = 0;
  for (const m of NORM_METRICS) {
    const mine = series(store, device, m.id);
    if (!mine.size) continue;
    // 1. Recouvrement avec d'autres capteurs (déjà convertis au référentiel)
    let pairs: Pair[] = [];
    for (const o of others) {
      const ref = normalizedSeries(store, o, m.id);
      for (const [d, v] of mine) if (ref.has(d)) pairs.push({ ref: ref.get(d)!, dev: v });
    }
    let f = factorFrom(pairs, m.kind);
    // 2. Ligne de base d'avant l'appairage
    if (!f) {
      const paired = device.pairedAt.slice(0, 10);
      const before: number[] = [];
      for (const o of others) for (const [d, v] of normalizedSeries(store, o, m.id)) if (d < paired && d >= addDays(paired, -28)) before.push(v);
      const after = [...mine].filter(([d]) => d >= paired).map(([, v]) => v);
      if (before.length >= 5 && after.length >= 3) {
        pairs = after.map((v) => ({ ref: mean(before), dev: v }));
        f = factorFrom(pairs, m.kind);
        if (f) method = 'baseline';
      }
    }
    // On ne garde que les écarts significatifs (> 2 % ou > 1 unité d'offset)
    if (f && (Math.abs(f.scale - 1) > 0.02 || Math.abs(f.offset) >= 1)) {
      factors[m.id] = f;
      pairsUsed = Math.max(pairsUsed, pairs.length);
    }
  }
  if (!pairsUsed && !Object.keys(factors).length && !others.length) return null;
  return { deviceId: device.id, factors, method, pairs: pairsUsed, learnedAt: now.toISOString() };
}

/** Facteurs par modèle appris sur toute la cohorte (paires « même jour » avec un capteur déjà au référentiel). */
export function learnModels(store: DataStore, now = new Date()): ModelFactors[] {
  const cfg = store.normalization ?? DEFAULT_NORMALIZATION;
  const byModel = new Map<string, Device[]>();
  for (const d of store.devices.filter((x) => x.kind !== 'cgm' && x.model !== cfg.referenceModel)) byModel.set(d.model, [...(byModel.get(d.model) ?? []), d]);
  const out: ModelFactors[] = [];
  for (const [model, devices] of byModel) {
    const existing = cfg.models.find((m) => m.model === model);
    if (existing?.source === 'manual') continue; // une valeur saisie (étude interne) n'est jamais écrasée
    const factors: ModelFactors['factors'] = {};
    let n = 0;
    for (const m of NORM_METRICS) {
      const pairs: Pair[] = [];
      for (const dev of devices) {
        const mine = series(store, dev, m.id);
        const refs = store.devices.filter((o) => o.operatorId === dev.operatorId && o.model === cfg.referenceModel);
        for (const r of refs) {
          const ref = series(store, r, m.id);
          for (const [d, v] of mine) if (ref.has(d)) pairs.push({ ref: ref.get(d)!, dev: v });
        }
      }
      const f = factorFrom(pairs, m.kind);
      if (f && pairs.length >= 5) {
        factors[m.id] = f;
        n = Math.max(n, pairs.length);
      }
    }
    if (n) out.push({ model, provider: devices[0].provider, factors, source: 'learned', pairs: n, updatedAt: now.toISOString() });
  }
  return out;
}

/** À la fin des 7 jours de calibration, apprend les facteurs personnels s'ils n'existent pas encore. */
export function ensureCalibrations(store: DataStore, operatorId: string, now = new Date()) {
  const ref = (store.normalization ?? DEFAULT_NORMALIZATION).referenceModel;
  for (const d of store.devices.filter((x) => x.operatorId === operatorId && x.active && x.kind !== 'cgm' && x.model !== ref)) {
    if (now.getTime() < new Date(d.calibrationEndsAt).getTime()) continue;
    if (store.calibrations.some((c) => c.deviceId === d.id)) continue;
    const p = learnPersonal(store, d, now);
    if (p) store.calibrations.push(p);
  }
}

export const fmtFactor = (f: Factor, kind: 'ratio' | 'offset') =>
  kind === 'offset' ? `${f.offset >= 0 ? '+' : '−'}${Math.abs(f.offset).toString().replace('.', ',')}` : `${f.scale >= 1 ? '+' : '−'}${Math.abs(Math.round((f.scale - 1) * 100))} %`;

export { toISODate };
