/**
 * Client HTTP de la « Personal API » Garmin Connect — côté SERVEUR uniquement (fonction Vercel, API locale).
 * Fichier autonome, sans import interne : il est chargé tel quel par la fonction Vercel `api/garmin/sync.ts`.
 * Voir `garmin-personal.ts` pour le fonctionnement de la clé et la conversion au format interne.
 */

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

const pad = (n: number) => String(n).padStart(2, '0');
const toISODate = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const addDays = (s: string, n: number) => {
  const [y, m, d] = s.split('-').map(Number);
  return toISODate(new Date(y, m - 1, d + n));
};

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
