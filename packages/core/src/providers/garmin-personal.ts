/**
 * Garmin Connect « Personal API » : la clé personnelle d'un opérateur (GCDC_…), générée dans
 * Garmin Connect → Paramètres → Personal API Key. Lecture seule, pour son propre compte.
 *
 *  - Échange : POST {base}/personalapitoken-service/personal-api/personal-api-key/token
 *    avec `Authorization: ApiKey <clé>` → corps = jeton JWT brut (valable 24 h).
 *  - Données : GET {base}/… avec `Authorization: Bearer <jeton>`.
 *  - Côté SERVEUR uniquement : la clé est un secret, et Garmin refuse les appels navigateur (CORS).
 *    En production la clé de chaque opérateur est stockée chiffrée dans la base interne.
 *
 * `fetchGarminPersonal` renvoie un `GarminPersonalPayload` (réponses brutes regroupées) ;
 * `normalizeGarminPersonal` le convertit au format interne — appelé par l'adaptateur Garmin
 * avec le type de payload `personal_api`.
 */
import type { Activity, DailyMetrics, SleepSegment, SleepSession } from '../types';
import { addDays, round, toISODate } from '../util';
import { emptyBatch, type NormalizedBatch, type ProviderContext } from './types';

export const GARMIN_PERSONAL_BASE = 'https://personal.connectapi.garmin.com';

// ── Formats natifs (sous-ensemble des champs utilisés) ──

export interface GpDailySummary {
  calendarDate: string;
  movement?: { steps?: { value?: number | null } };
  calories?: { burnedActive?: number | null; burnedResting?: number | null };
  heartRate?: { restingValue?: number | null; minValue?: number | null; maxValue?: number | null };
  intensityMinutes?: { moderate?: number | null; vigorous?: number | null };
  stress?: { avgLevel?: number | null };
  bodyBattery?: { minValue?: number | null; maxValue?: number | null };
}

export interface GpSleep {
  calendarDate?: string | null;
  sleepStartTimestampGMT?: number | null;
  sleepEndTimestampGMT?: number | null;
  deepSleepSeconds?: number | null;
  lightSleepSeconds?: number | null;
  remSleepSeconds?: number | null;
  awakeSleepSeconds?: number | null;
  sleepTimeSeconds?: number | null;
  averageRespiration?: number | null;
  restingHeartRate?: number | null;
}

export interface GpHrv {
  calendarDate: string;
  lastNightAvg?: number | null;
}

export interface GpActivity {
  activityId: number;
  activityName?: string | null;
  startTimeGMT?: string | null;
  activityType?: { typeKey?: string | null };
  duration?: number | null;
  averageHR?: number | null;
  calories?: number | null;
}

export interface GarminPersonalPayload {
  from: string;
  to: string;
  dailies: GpDailySummary[];
  sleeps: GpSleep[];
  hrv: GpHrv[];
  activities: GpActivity[];
}

const ACTIVITY_MAP: Array<[RegExp, Activity['type']]> = [
  [/run|treadmill|track/, 'run'],
  [/strength|hiit|fitness_equipment|cardio/, 'strength'],
  [/cycl|bik|spin/, 'bike'],
  [/swim/, 'swim'],
  [/hik|walk/, 'hike'],
  [/yoga|pilates|mobility|stretch|breath/, 'mobility'],
  [/box|martial|mma|combat/, 'combat'],
];
const activityType = (key = ''): Activity['type'] => ACTIVITY_MAP.find(([re]) => re.test(key))?.[1] ?? 'other';

const num = (x: number | null | undefined) => (typeof x === 'number' && Number.isFinite(x) ? x : undefined);
/** « 2026-11-29 19:04:57 » (GMT) → ISO. */
const gmt = (s: string) => new Date(`${s.replace(' ', 'T')}Z`).toISOString();

/** Charge simplifiée (TRIMP de Banister, FCmax 190 / FCrepos 55). */
function trimp(durationMin: number, avgHr: number, hrRest = 55, hrMax = 190) {
  const x = Math.max(0, Math.min(1, (avgHr - hrRest) / (hrMax - hrRest)));
  return round(durationMin * x * 0.64 * Math.exp(1.92 * x));
}

/**
 * Sans hypnogramme détaillé, les phases sont posées en cycles de ~90 min proportionnels aux totaux,
 * pour que le graphe de nuit reste lisible ; les totaux, eux, sont exactement ceux de Garmin.
 */
function approxSegments(startMs: number, endMs: number, t: Record<'deep' | 'light' | 'rem' | 'awake', number>): SleepSegment[] {
  const total = t.deep + t.light + t.rem + t.awake;
  if (total <= 0 || endMs <= startMs) return [];
  const cycles = Math.max(1, Math.round((endMs - startMs) / 5_400_000));
  const k = (endMs - startMs) / (total * 60_000);
  const out: SleepSegment[] = [];
  let at = startMs;
  const push = (stage: SleepSegment['stage'], min: number) => {
    if (min <= 0) return;
    const end = at + min * 60_000 * k;
    out.push({ stage, start: new Date(at).toISOString(), end: new Date(end).toISOString() });
    at = end;
  };
  for (let c = 0; c < cycles; c++) {
    // Sommeil profond surtout en début de nuit, paradoxal surtout en fin de nuit
    const w = (cycles - c) / ((cycles * (cycles + 1)) / 2);
    const r = (c + 1) / ((cycles * (cycles + 1)) / 2);
    push('light', (t.light / cycles) * 0.5);
    push('deep', t.deep * w);
    push('light', (t.light / cycles) * 0.5);
    push('rem', t.rem * r);
    push('awake', t.awake / cycles);
  }
  out[out.length - 1].end = new Date(endMs).toISOString();
  return out;
}

export function normalizeGarminPersonal(p: GarminPersonalPayload, { operatorId, device }: ProviderContext): NormalizedBatch {
  const out = emptyBatch();
  if (!p || typeof p !== 'object') return out;
  p = { ...p, dailies: Array.isArray(p.dailies) ? p.dailies : [], sleeps: Array.isArray(p.sleeps) ? p.sleeps : [], hrv: Array.isArray(p.hrv) ? p.hrv : [], activities: Array.isArray(p.activities) ? p.activities : [] };
  const hrvByDate = new Map(p.hrv.filter((h) => num(h.lastNightAvg)).map((h) => [h.calendarDate, h.lastNightAvg!]));
  const rhrByDate = new Map(p.dailies.filter((d) => num(d.heartRate?.restingValue)).map((d) => [d.calendarDate, d.heartRate!.restingValue!]));

  for (const d of p.dailies) {
    const steps = num(d.movement?.steps?.value);
    const activeKcal = num(d.calories?.burnedActive);
    const restingHr = num(d.heartRate?.restingValue);
    // Journée sans montre portée : rien à enregistrer
    if (steps === undefined && activeKcal === undefined && restingHr === undefined) continue;
    const stress = num(d.stress?.avgLevel);
    const mod = num(d.intensityMinutes?.moderate) ?? 0;
    const vig = num(d.intensityMinutes?.vigorous) ?? 0;
    const daily: DailyMetrics = {
      operatorId,
      date: d.calendarDate,
      steps,
      activeKcal,
      restingHr,
      avgStress: stress !== undefined && stress >= 0 ? stress : undefined,
      bodyBatteryHigh: num(d.bodyBattery?.maxValue),
      bodyBatteryLow: num(d.bodyBattery?.minValue),
      intensityMinutes: mod + 2 * vig,
      provider: 'garmin',
      deviceId: device.id,
      origin: 'auto',
    };
    out.dailies.push(daily);
  }

  for (const s of p.sleeps) {
    const start = num(s.sleepStartTimestampGMT);
    const end = num(s.sleepEndTimestampGMT);
    if (!s.calendarDate || start === undefined || end === undefined || !num(s.sleepTimeSeconds)) continue;
    const totals = {
      deep: round((s.deepSleepSeconds ?? 0) / 60),
      light: round((s.lightSleepSeconds ?? 0) / 60),
      rem: round((s.remSleepSeconds ?? 0) / 60),
      awake: round((s.awakeSleepSeconds ?? 0) / 60),
    };
    const session: SleepSession = {
      id: `slp_gp_${device.id}_${s.calendarDate}`,
      operatorId,
      date: s.calendarDate,
      start: new Date(start).toISOString(),
      end: new Date(end).toISOString(),
      segments: approxSegments(start, end, totals),
      totals,
      avgHrv: hrvByDate.get(s.calendarDate),
      restingHr: num(s.restingHeartRate) ?? rhrByDate.get(s.calendarDate),
      origin: 'auto',
      provider: 'garmin',
      deviceId: device.id,
      // Montre sans phases (pas de profond/paradoxal mesuré) : la composante « phases » est inconnue
      stagesUnknown: totals.deep + totals.rem === 0 ? true : undefined,
    };
    out.sleeps.push(session);
  }

  for (const a of p.activities) {
    if (!a.startTimeGMT || !num(a.duration)) continue;
    const start = gmt(a.startTimeGMT);
    const durationMin = round(a.duration! / 60);
    const avgHr = num(a.averageHR);
    out.activities.push({
      id: `act_gp_${a.activityId}`,
      operatorId,
      date: toISODate(new Date(start)),
      start,
      durationMin,
      type: activityType(a.activityType?.typeKey ?? ''),
      label: a.activityName?.trim() || 'Séance',
      avgHr: avgHr !== undefined ? Math.round(avgHr) : undefined,
      kcal: num(a.calories) !== undefined ? Math.round(a.calories!) : undefined,
      load: avgHr !== undefined ? trimp(durationMin, avgHr) : round(durationMin / 2),
      provider: 'garmin',
      origin: 'auto',
    });
  }
  return out;
}

// ── Client HTTP (serveur uniquement) ──

type Fetch = typeof fetch;
const tokens = new Map<string, { token: string; exp: number }>();

function jwtExp(token: string): number {
  try {
    const part = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    const json = typeof atob === 'function' ? atob(part.padEnd(part.length + ((4 - (part.length % 4)) % 4), '=')) : '';
    return Number(JSON.parse(json).exp) * 1000 || 0;
  } catch {
    return 0;
  }
}

export class GarminPersonalError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

/** Jeton d'accès (mis en cache tant qu'il reste plus d'une heure de validité). */
async function accessToken(apiKey: string, base: string, f: Fetch): Promise<string> {
  const cacheKey = `${base}|${apiKey.slice(-12)}`;
  const c = tokens.get(cacheKey);
  if (c && c.exp - Date.now() > 3_600_000) return c.token;
  let res: Response | null = null;
  // Garmin (Cloudflare) renvoie parfois un 504 ponctuel : 3 essais
  for (let i = 0; i < 3; i++) {
    res = await f(`${base}/personalapitoken-service/personal-api/personal-api-key/token`, { method: 'POST', headers: { Accept: '*/*', Authorization: `ApiKey ${apiKey}` } });
    if (res.status < 500) break;
    await new Promise((r) => setTimeout(r, 800 * (i + 1)));
  }
  if (!res || !res.ok) throw new GarminPersonalError(res?.status === 401 || res?.status === 403 ? 401 : 502, `Garmin a refusé la clé (HTTP ${res?.status ?? '?'})`);
  const token = (await res.text()).trim();
  tokens.set(cacheKey, { token, exp: jwtExp(token) || Date.now() + 23 * 3_600_000 });
  return token;
}

/**
 * Récupère `days` jours de données (résumés quotidiens, nuits, VFC, séances).
 * Les nuits sont lues jour par jour (l'endpoint par plage ne renvoie pas toujours les nuits récentes).
 */
export async function fetchGarminPersonal(apiKey: string, opts: { days?: number; today?: string; base?: string; fetch?: Fetch } = {}): Promise<GarminPersonalPayload> {
  const f = opts.fetch ?? fetch;
  const base = opts.base ?? GARMIN_PERSONAL_BASE;
  const days = Math.max(1, Math.min(opts.days ?? 30, 90));
  const to = opts.today ?? toISODate(new Date());
  const from = addDays(to, -(days - 1));
  const token = await accessToken(apiKey, base, f);

  const get = async <T>(path: string, fallback: T): Promise<T> => {
    for (let i = 0; i < 2; i++) {
      const res = await f(`${base}${path}`, { headers: { Accept: 'application/json', Authorization: `Bearer ${token}` } });
      if (res.status === 401) {
        tokens.clear();
        throw new GarminPersonalError(401, 'Jeton Garmin expiré ou révoqué');
      }
      if (res.status === 204 || res.status === 404) return fallback;
      if (res.ok) return ((await res.json()) as T) ?? fallback;
      if (res.status < 500) return fallback;
    }
    return fallback;
  };

  const sleepDays = Array.from({ length: Math.min(days, 14) }, (_, i) => addDays(to, -i));
  const [dailies, hrv, activities, ...sleeps] = await Promise.all([
    get<{ data?: GpDailySummary[] }>(`/usersummary-service/v2/dailysummaries?startDate=${from}&endDate=${to}`, {}),
    get<{ hrvSummaries?: GpHrv[] } | GpHrv[]>(`/hrv-service/hrv/daily/${from}/${to}`, []),
    get<GpActivity[]>(`/activitylist-service/activities/search/activities?start=0&limit=100&startDate=${from}&endDate=${to}`, []),
    ...sleepDays.map((d) => get<GpSleep | { dailySleepDTO?: GpSleep }>(`/sleep-service/sleep/dailySleep?date=${d}`, {})),
  ]);

  return {
    from,
    to,
    dailies: dailies.data ?? [],
    hrv: Array.isArray(hrv) ? hrv : (hrv.hrvSummaries ?? []),
    activities: Array.isArray(activities) ? activities : [],
    sleeps: sleeps.map((s) => ('dailySleepDTO' in s && s.dailySleepDTO ? s.dailySleepDTO : (s as GpSleep))).filter((s) => !!s.calendarDate),
  };
}

/**
 * Nom de la variable d'environnement qui porte la clé d'un opérateur : `op_zev` → `GARMIN_KEY_OP_ZEV`.
 * Prototype : variable d'environnement du serveur (jamais dans le dépôt). Production : coffre / base interne chiffrée.
 */
export const garminKeyEnvName = (operatorId: string) => `GARMIN_KEY_${operatorId.toUpperCase().replace(/[^A-Z0-9]/g, '_')}`;
