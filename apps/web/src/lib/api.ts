/**
 * Client de données. Deux implémentations du même contrat :
 *  - HttpApi : l'API REST (apps/api), contrôle d'accès côté serveur.
 *  - LocalApi : mode démo autonome, le moteur @gix/core tourne dans le navigateur (aucun serveur).
 */
import {
  addBottle,
  buildDashboard,
  buildDemoStore,
  getScoreDetail,
  setLayout,
  submitCheckIn,
  toICS,
  type DashboardDTO,
  type DataStore,
  type Role,
  type ScoreKey,
  type WidgetPref,
} from '@gix/core';

export type DemoUser = { id: string; role: Role; firstName: string; lastName: string; callsign?: string };
export type ScoreDetail = ReturnType<typeof getScoreDetail>;
export type CheckInInput = Parameters<typeof submitCheckIn>[2];

export interface Api {
  mode: 'api' | 'local';
  users(): Promise<DemoUser[]>;
  login(userId: string): Promise<void>;
  dashboard(opId: string): Promise<DashboardDTO>;
  score(opId: string, key: ScoreKey): Promise<ScoreDetail>;
  bottle(opId: string, count: number): Promise<void>;
  checkIn(opId: string, input: CheckInInput): Promise<void>;
  layout(opId: string, layout: WidgetPref[]): Promise<void>;
  icsUrl(opId: string): Promise<string>;
}

class HttpApi implements Api {
  mode = 'api' as const;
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
  async login(userId: string) { this.token = (await this.req<{ token: string }>('/auth/demo', { method: 'POST', body: JSON.stringify({ userId }) })).token; }
  dashboard(id: string) { return this.req<DashboardDTO>(`/operators/${id}/dashboard`); }
  score(id: string, key: ScoreKey) { return this.req<ScoreDetail>(`/operators/${id}/scores/${key}`); }
  async bottle(id: string, count: number) { await this.req(`/operators/${id}/hydration`, { method: 'POST', body: JSON.stringify({ count }) }); }
  async checkIn(id: string, input: CheckInInput) { await this.req(`/operators/${id}/checkins`, { method: 'POST', body: JSON.stringify(input) }); }
  async layout(id: string, layout: WidgetPref[]) { await this.req(`/operators/${id}/layout`, { method: 'PUT', body: JSON.stringify({ layout }) }); }
  async icsUrl(id: string) { return `${location.origin}/api/operators/${id}/calendar.ics?token=${encodeURIComponent(this.token)}`; }
}

const KEY = 'gix-demo-store-v1';

class LocalApi implements Api {
  mode = 'local' as const;
  private store: DataStore;
  constructor() {
    const today = new Date().toDateString();
    let s: DataStore | null = null;
    try {
      const raw = localStorage.getItem(KEY);
      const parsed = raw ? (JSON.parse(raw) as { day: string; store: DataStore }) : null;
      if (parsed?.day === today) s = parsed.store;
    } catch {
      /* stockage indisponible : on régénère */
    }
    this.store = s ?? buildDemoStore(new Date());
    this.save();
  }
  private save() {
    try {
      localStorage.setItem(KEY, JSON.stringify({ day: new Date().toDateString(), store: this.store }));
    } catch {
      /* pas de persistance : la démo fonctionne quand même */
    }
  }
  async users() { return this.store.users.map(({ id, role, firstName, lastName, callsign }) => ({ id, role, firstName, lastName, callsign })); }
  async login() {}
  async dashboard(id: string) { return buildDashboard(this.store, id, new Date()); }
  async score(id: string, key: ScoreKey) { return getScoreDetail(this.store, id, key, new Date()); }
  async bottle(id: string, count: number) { addBottle(this.store, id, new Date(), count); this.save(); }
  async checkIn(id: string, input: CheckInInput) { submitCheckIn(this.store, id, input, new Date()); this.save(); }
  async layout(id: string, layout: WidgetPref[]) { setLayout(this.store, id, layout); this.save(); }
  async icsUrl(id: string) {
    const ics = toICS(this.store.calendar.filter((c) => c.operatorId === id));
    return URL.createObjectURL(new Blob([ics], { type: 'text/calendar' }));
  }
  reset() {
    this.store = buildDemoStore(new Date());
    this.save();
  }
}



export async function createApi(): Promise<Api> {
  if (!__DEMO__) {
    try {
      const r = await fetch('/api/health', { signal: AbortSignal.timeout(1500) });
      // Un hébergement statique (Vercel, preview) peut renvoyer index.html : on exige le JSON de l'API.
      const body = r.ok && (r.headers.get('content-type') ?? '').includes('json') ? await r.json() : null;
      if (body?.ok === true) return new HttpApi();
    } catch {
      /* pas d'API : mode démo local */
    }
  }
  return new LocalApi();
}
