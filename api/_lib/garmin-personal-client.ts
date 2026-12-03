/**
 * Client HTTP de la « Personal API » Garmin Connect — côté SERVEUR uniquement
 * (fonction Vercel `api/garmin/sync.ts` et API locale `apps/api`).
 * Volontairement hors de packages/core (module ES) : ce fichier n'a que des imports de types,
 * il se charge donc tel quel dans une fonction Vercel. Format et conversion : packages/core/src/providers/garmin-personal.ts.
 */
import type { GarminPersonalPayload, GpActivity, GpDailySummary, GpHrv, GpSleep } from '../../packages/core/src/providers/garmin-personal';

export const GARMIN_PERSONAL_BASE = 'https://personal.connectapi.garmin.com';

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

/**
 * Courbes (FC, allure, cadence, altitude) et tracé d'UNE séance, à la demande.
 * Réponse Garmin brute ; la conversion se fait dans l'app (parseGarminActivityDetails).
 */
export async function fetchGarminActivityDetails(apiKey: string, activityId: string, opts: { base?: string; fetch?: Fetch } = {}): Promise<unknown> {
  if (!/^\d{1,20}$/.test(activityId)) throw new GarminPersonalError(400, 'Identifiant de séance invalide');
  const f = opts.fetch ?? fetch;
  const base = opts.base ?? GARMIN_PERSONAL_BASE;
  const token = await accessToken(apiKey, base, f);
  const res = await f(`${base}/activity-service/activity/${activityId}/details?maxChartSize=400&maxPolylineSize=400`, { headers: { Accept: 'application/json', Authorization: `Bearer ${token}` } });
  if (res.status === 401) {
    tokens.clear();
    throw new GarminPersonalError(401, 'Jeton Garmin expiré ou révoqué');
  }
  if (res.status === 404) throw new GarminPersonalError(404, 'Séance introuvable chez Garmin');
  if (!res.ok) throw new GarminPersonalError(502, `Garmin indisponible (HTTP ${res.status})`);
  return res.json();
}
