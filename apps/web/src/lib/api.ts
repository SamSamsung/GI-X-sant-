/**
 * Client de données. Deux implémentations du même contrat :
 *  - HttpApi : l'API REST (apps/api), contrôle d'accès côté serveur.
 *  - LocalApi : mode démo autonome, le moteur @gix/core tourne dans le navigateur.
 * Dans les deux cas, toutes les écritures passent par `command` (même moteur, mêmes droits),
 * et `subscribe` prévient l'écran quand les données changent ailleurs (Doc ↔ opérateur).
 */
import {
  buildDashboard,
  buildDemoStore,
  CommandError,
  computeAlerts,
  dispatch,
  docOverview,
  getAudit,
  getHistory,
  getDevicesView,
  computeUnread,
  getNormalizationView,
  dispatchOrg,
  getProfileView,
  getRecovery,
  getScoreDetail,
  isCompatibleStore,
  mockNutrition,
  mockRecognize,
  STORE_VERSION,
  toICS,
  toISODate,
  parseGarminActivityDetails,
  type ActivityDetails,
  type GpActivityDetailsRaw,
  type AccessLogEntry,
  type Actor,
  type Alert,
  type Command,
  type OrgCommand,
  type DashboardDTO,
  type DataStore,
  type HistoryKind,
  type NutritionResult,
  type Recognition,
  type RecognizedItem,
  type Role,
  type ScoreKey,
} from '@gix/core';

export type DemoUser = { id: string; role: Role; firstName: string; lastName: string; callsign?: string };
export type ScoreDetail = ReturnType<typeof getScoreDetail>;
export type AuditRow = ReturnType<typeof getAudit>[number];
export type DocRow = ReturnType<typeof docOverview>[number];
export type ProfileView = ReturnType<typeof getProfileView>;
export type Recovery = ReturnType<typeof getRecovery>;
export type DevicesView = ReturnType<typeof getDevicesView>;
export type Unread = ReturnType<typeof computeUnread>;
export type NormalizationView = ReturnType<typeof getNormalizationView>;
export type SyncResult = { sleeps: number; days: number; activities: number; lastSyncAt: string | null };
export type History<K extends HistoryKind> = Extract<ReturnType<typeof getHistory>, { kind: K }>;

export interface Api {
  mode: 'api' | 'local';
  me: DemoUser | null;
  /** Accès Garmin entreprise configuré sur le serveur : connexion réelle par autorisation Garmin. */
  garminEnterprise: boolean;
  sso?: boolean;
  /** URL d'autorisation Garmin (l'opérateur y est redirigé, puis revient dans l'app). */
  garminConnect(opId: string): Promise<string>;
  garminDisconnect(opId: string): Promise<void>;
  /** Reprend la session après un aller-retour chez Garmin (onglet courant uniquement). */
  resume(): DemoUser | null;
  users(): Promise<DemoUser[]>;
  login(user: DemoUser): Promise<void>;
  dashboard(opId: string): Promise<DashboardDTO>;
  score(opId: string, key: ScoreKey): Promise<ScoreDetail>;
  history<K extends HistoryKind>(opId: string, kind: K): Promise<History<K>>;
  profile(opId: string): Promise<ProfileView>;
  recovery(opId: string): Promise<Recovery>;
  devices(opId: string): Promise<DevicesView>;
  unread(opId: string): Promise<Unread>;
  normalization(): Promise<NormalizationView>;
  orgCommand(cmd: OrgCommand): Promise<unknown>;
  /** Export complet (droit d'accès / portabilité). */
  exportData(opId: string): Promise<unknown>;
  command(opId: string, cmd: Command): Promise<unknown>;
  /** Courbes et tracé d'une séance (montre connectée), chargés à la demande. */
  activityDetails(opId: string, externalId: string): Promise<ActivityDetails>;
  /** Synchro réelle d'un appareil connecté (clé Garmin côté serveur). */
  syncDevice(opId: string, deviceId: string): Promise<SyncResult>;
  myAudit(): Promise<AuditRow[]>;
  operatorAudit(opId: string): Promise<AuditRow[]>;
  accessLog(opId: string): Promise<AccessLogEntry[]>;
  docOverview(): Promise<DocRow[]>;
  alerts(opId: string): Promise<Alert[]>;
  icsUrl(opId: string): Promise<string>;
  /** Appelé quand les données changent ailleurs (autre onglet, autre rôle, serveur). */
  subscribe(cb: () => void): () => void;
  /** Agent IA repas : API Claude côté serveur si disponible, sinon simulation. */
  recognizeMeal(input: { image?: { data: string; mediaType: string }; text?: string }): Promise<Recognition>;
  mealNutrition(input: { dish?: string; items: RecognizedItem[] }): Promise<NutritionResult>;
}

/** Appel aux fonctions IA (Vercel ou API locale). Repli sur la simulation si indisponible. */
async function aiCall<T>(path: string, body: unknown, token: string | null, fallback: () => T): Promise<T> {
  try {
    const r = await fetch(`/api/ai/${path}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(65_000),
    });
    const ct = r.headers.get('content-type') ?? '';
    if (r.ok && ct.includes('json')) return (await r.json()) as T;
    if (ct.includes('json')) {
      const err = (await r.json()) as { error?: string; message?: string };
      // Pas de clé configurée → simulation ; vraie erreur (refus, quota…) → on la remonte.
      if (err.error !== 'no_key') throw new Error(err.message ?? 'Analyse impossible');
    }
  } catch (e) {
    if (e instanceof Error && !(e instanceof TypeError) && e.name !== 'TimeoutError' && e.name !== 'AbortError') throw e;
  }
  return fallback();
}

const SESSION_KEY = 'gix-session';

class HttpApi implements Api {
  mode = 'api' as const;
  me: DemoUser | null = null;
  /** Identité fournie par le SSO de l'entreprise (pas de choix de profil, pas de déconnexion locale). */
  sso = false;
  constructor(public garminEnterprise = false) {}
  async garminConnect(id: string) { return (await this.req<{ url: string }>(`/operators/${id}/garmin/connect`, { method: 'POST', body: '{}' })).url; }
  async garminDisconnect(id: string) { await this.req(`/operators/${id}/garmin`, { method: 'DELETE', body: '{}' }); }
  private token = '';
  private async req<T>(path: string, init?: RequestInit): Promise<T> {
    const r = await fetch(`/api${path}`, {
      ...init,
      headers: { 'content-type': 'application/json', ...(this.token ? { authorization: `Bearer ${this.token}` } : {}) },
    });
    if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error ?? r.statusText);
    return r.json() as Promise<T>;
  }
  users() { return this.req<DemoUser[]>('/demo/users'); }
  async login(u: DemoUser) {
    this.token = (await this.req<{ token: string }>('/auth/demo', { method: 'POST', body: JSON.stringify({ userId: u.id }) })).token;
    this.me = u;
    try {
      sessionStorage.setItem(SESSION_KEY, JSON.stringify({ token: this.token, me: u }));
    } catch {
      /* stockage indisponible : il faudra rechoisir le profil au retour */
    }
  }
  resume() {
    try {
      const s = JSON.parse(sessionStorage.getItem(SESSION_KEY) ?? 'null') as { token: string; me: DemoUser } | null;
      if (!s?.token) return null;
      this.token = s.token;
      this.me = s.me;
      return s.me;
    } catch {
      return null;
    }
  }
  dashboard(id: string) { return this.req<DashboardDTO>(`/operators/${id}/dashboard`); }
  score(id: string, key: ScoreKey) { return this.req<ScoreDetail>(`/operators/${id}/scores/${key}`); }
  history<K extends HistoryKind>(id: string, kind: K) { return this.req<History<K>>(`/operators/${id}/history/${kind}`); }
  profile(id: string) { return this.req<ProfileView>(`/operators/${id}/profile`); }
  recovery(id: string) { return this.req<Recovery>(`/operators/${id}/recovery`); }
  devices(id: string) { return this.req<DevicesView>(`/operators/${id}/devices`); }
  unread(id: string) { return this.req<Unread>(`/operators/${id}/unread`); }
  normalization() { return this.req<NormalizationView>('/normalization'); }
  async orgCommand(command: OrgCommand) { return (await this.req<{ result: unknown }>('/normalization/commands', { method: 'POST', body: JSON.stringify({ command }) })).result; }
  exportData(id: string) { return this.req<unknown>(`/operators/${id}/export`); }
  async command(id: string, command: Command) { return (await this.req<{ result: unknown }>(`/operators/${id}/commands`, { method: 'POST', body: JSON.stringify({ command }) })).result; }
  async activityDetails(id: string, ext: string) { return parseGarminActivityDetails(await this.req<GpActivityDetailsRaw>(`/operators/${id}/activities/${encodeURIComponent(ext)}/details`)); }
  async syncDevice(id: string, deviceId: string) { return (await this.req<{ result: SyncResult }>(`/operators/${id}/devices/${deviceId}/sync`, { method: 'POST', body: '{}' })).result; }
  myAudit() { return this.req<AuditRow[]>('/me/audit'); }
  operatorAudit(id: string) { return this.req<AuditRow[]>(`/operators/${id}/audit`); }
  accessLog(id: string) { return this.req<AccessLogEntry[]>(`/operators/${id}/access-log`); }
  docOverview() { return this.req<DocRow[]>('/doc/overview'); }
  alerts(id: string) { return this.req<Alert[]>(`/operators/${id}/alerts`); }
  async icsUrl(id: string) { return `${location.origin}/api/operators/${id}/calendar.ics?token=${encodeURIComponent(this.token)}`; }
  subscribe(cb: () => void) {
    let last = -1;
    const t = setInterval(async () => {
      try {
        const { revision } = await this.req<{ revision: number }>('/revision');
        if (last >= 0 && revision !== last) cb();
        last = revision;
      } catch {
        /* réseau indisponible : on réessaiera */
      }
    }, 5000);
    return () => clearInterval(t);
  }
  recognizeMeal(input: Parameters<Api['recognizeMeal']>[0]) { return aiCall('recognize', input, this.token, () => mockRecognize({ text: input.text, seed: input.image?.data.slice(-64) })); }
  mealNutrition(input: Parameters<Api['mealNutrition']>[0]) { return aiCall('nutrition', input, this.token, () => mockNutrition(input.items)); }
}

const KEY = `gix-demo-store-v${STORE_VERSION}`;

class LocalApi implements Api {
  mode = 'local' as const;
  garminEnterprise = false;
  resume() { return null; }
  async garminConnect(): Promise<string> { throw new Error('Connexion Garmin entreprise disponible uniquement avec le serveur'); }
  async garminDisconnect() { throw new Error('Connexion Garmin entreprise disponible uniquement avec le serveur'); }
  me: DemoUser | null = null;
  private store: DataStore;
  private channel: BroadcastChannel | null = null;
  constructor() {
    this.store = this.load() ?? buildDemoStore(new Date());
    this.save(false);
    try {
      this.channel = new BroadcastChannel('gix-sync');
    } catch {
      this.channel = null;
    }
  }
  private load(): DataStore | null {
    try {
      const raw = localStorage.getItem(KEY);
      const parsed = raw ? (JSON.parse(raw) as { day: string; store: DataStore }) : null;
      // Données d'une ancienne version (structure différente) ou d'un autre jour : on régénère
      return parsed?.day === new Date().toDateString() && isCompatibleStore(parsed.store) ? parsed.store : null;
    } catch {
      return null;
    }
  }
  private save(broadcast = true) {
    try {
      localStorage.setItem(KEY, JSON.stringify({ day: new Date().toDateString(), store: this.store }));
    } catch {
      /* pas de persistance : la démo fonctionne quand même */
    }
    if (broadcast) this.channel?.postMessage('changed');
  }
  private get actor(): Actor {
    if (!this.me) throw new CommandError(401, 'Authentification requise');
    return { userId: this.me.id, role: this.me.role };
  }
  async users() { return this.store.users.map(({ id, role, firstName, lastName, callsign }) => ({ id, role, firstName, lastName, callsign })); }
  async login(u: DemoUser) { this.me = u; }
  async dashboard(id: string) { return buildDashboard(this.store, id, new Date()); }
  async score(id: string, key: ScoreKey) { return getScoreDetail(this.store, id, key, new Date()); }
  async history<K extends HistoryKind>(id: string, kind: K) { return structuredClone(getHistory(this.store, id, kind, new Date())) as History<K>; }
  async profile(id: string) { return structuredClone(getProfileView(this.store, id, new Date())); }
  async recovery(id: string) { return structuredClone(getRecovery(this.store, id, new Date())); }
  async devices(id: string) { return structuredClone(getDevicesView(this.store, id, new Date())); }
  async unread(id: string) { return structuredClone(computeUnread(this.store, id)); }
  async normalization() { return structuredClone(getNormalizationView(this.store)); }
  async orgCommand(cmd: OrgCommand) {
    const r = dispatchOrg(this.store, this.actor, cmd, new Date());
    this.save();
    return structuredClone(r);
  }
  async exportData(id: string) {
    const s = this.store;
    const mine = <T extends { operatorId: string }>(xs: T[]) => xs.filter((x) => x.operatorId === id);
    return {
      exportedAt: new Date().toISOString(),
      profile: s.profiles.find((p) => p.userId === id),
      ...Object.fromEntries((['consents', 'devices', 'sleeps', 'dailies', 'activities', 'meals', 'hydration', 'checkins', 'injuries', 'plans', 'completions', 'events', 'calendar', 'accessLog', 'audit'] as const).map((k) => [k, mine(s[k] as Array<{ operatorId: string }>)])),
    };
  }
  async command(id: string, cmd: Command) {
    const result = dispatch(this.store, this.actor, id, cmd, new Date());
    this.save();
    return structuredClone(result);
  }
  async activityDetails(id: string, ext: string) {
    const r = await fetch(`/api/garmin/activity?operatorId=${encodeURIComponent(id)}&activityId=${encodeURIComponent(ext)}`, { signal: AbortSignal.timeout(30_000) });
    if (!(r.headers.get('content-type') ?? '').includes('json')) throw new Error('Détail indisponible hors connexion');
    const body = await r.json();
    if (!r.ok) throw new Error(body?.error ?? `Détail indisponible (HTTP ${r.status})`);
    return parseGarminActivityDetails(body as GpActivityDetailsRaw);
  }
  /** Le serveur (fonction Vercel) tire les données Garmin avec la clé ; le moteur local les ingère. */
  async syncDevice(id: string, deviceId: string) {
    const r = await fetch(`/api/garmin/sync?operatorId=${encodeURIComponent(id)}&days=30&today=${toISODate(new Date())}`, { signal: AbortSignal.timeout(65_000) });
    const ct = r.headers.get('content-type') ?? '';
    if (!ct.includes('json')) throw new Error('Serveur de synchronisation injoignable');
    const body = await r.json();
    if (!r.ok) throw new Error(body?.error ?? `Synchro impossible (HTTP ${r.status})`);
    return (await this.command(id, { type: 'device.sync', id: deviceId, payloadType: 'personal_api', payload: body })) as SyncResult;
  }
  async myAudit() { return getAudit(this.store, { actorId: this.actor.userId }); }
  async operatorAudit(id: string) { return getAudit(this.store, { operatorId: id }); }
  async accessLog(id: string) { return this.store.accessLog.filter((l) => l.operatorId === id).sort((a, b) => b.at.localeCompare(a.at)); }
  async docOverview() { return docOverview(this.store, this.actor.userId, new Date()); }
  async alerts(id: string) { return computeAlerts(this.store, id, new Date()); }
  async icsUrl(id: string) {
    const ics = toICS(this.store.calendar.filter((c) => c.operatorId === id));
    return URL.createObjectURL(new Blob([ics], { type: 'text/calendar' }));
  }
  subscribe(cb: () => void) {
    const reload = () => {
      const s = this.load();
      if (s) this.store = s;
      cb();
    };
    const onStorage = (e: StorageEvent) => e.key === KEY && reload();
    this.channel?.addEventListener('message', reload);
    window.addEventListener('storage', onStorage);
    return () => {
      this.channel?.removeEventListener('message', reload);
      window.removeEventListener('storage', onStorage);
    };
  }
  recognizeMeal(input: Parameters<Api['recognizeMeal']>[0]) { return aiCall('recognize', input, null, () => mockRecognize({ text: input.text, seed: input.image?.data.slice(-64) })); }
  mealNutrition(input: Parameters<Api['mealNutrition']>[0]) { return aiCall('nutrition', input, null, () => mockNutrition(input.items)); }
}

declare const __DEMO__: boolean;

export async function createApi(): Promise<Api> {
  if (!__DEMO__) {
    try {
      const r = await fetch('/api/health', { signal: AbortSignal.timeout(1500) });
      // Un hébergement statique (Vercel, preview) peut renvoyer index.html : on exige le JSON de l'API.
      const body = r.ok && (r.headers.get('content-type') ?? '').includes('json') ? await r.json() : null;
      if (body?.ok === true) {
        const api = new HttpApi(body.garmin?.enterprise === true);
        // Production : l'identité vient du SSO de l'entreprise, pas d'écran de choix de profil
        if (body.auth === 'proxy') {
          const me = await fetch('/api/auth/me').then((x) => (x.ok ? (x.json() as Promise<DemoUser>) : null)).catch(() => null);
          if (me) api.me = me;
          api.sso = true;
        }
        return api;
      }
    } catch {
      /* pas d'API : mode démo local */
    }
  }
  return new LocalApi();
}

/** Réduit une photo avant envoi (≤ 1280 px, JPEG) : plus rapide, moins coûteux, sous la limite de 4,5 Mo. */
export async function compressImage(file: File): Promise<{ data: string; mediaType: 'image/jpeg'; preview: string }> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = () => reject(new Error('Image illisible'));
      i.src = url;
    });
    const k = Math.min(1, 1280 / Math.max(img.width, img.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(img.width * k);
    canvas.height = Math.round(img.height * k);
    canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height);
    const preview = canvas.toDataURL('image/jpeg', 0.82);
    return { data: preview.split(',')[1], mediaType: 'image/jpeg', preview };
  } finally {
    URL.revokeObjectURL(url);
  }
}
