/**
 * API REST — rôles operator / doc / chief (v2), contrôle d'accès strict, journal des accès et des actions.
 * Toutes les écritures passent par `dispatch` (même moteur que le mode démo hors-ligne) : le Doc et
 * l'opérateur modifient les mêmes données, et chaque changement est tracé.
 * Stockage en mémoire pour le prototype. Production : PostgreSQL chiffré, TLS 1.3, hébergeur HDS (France).
 */
import cors from '@fastify/cors';
import Fastify, { type FastifyReply, type FastifyRequest } from 'fastify';
import {
  buildDashboard,
  buildDemoStore,
  canAccessOperator,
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
  ingest,
  SCORE_KEYS,
  toICS,
  uid,
  type Actor,
  type Command,
  type OrgCommand,
  type HistoryKind,
  type Permission,
  type ScoreKey,
} from '@gix/core';
import { aiConfigured, handleAi } from '@gix/ai';
import { fetchGarminActivityDetails, fetchGarminPersonal, garminKeyEnvName, GarminPersonalError } from '../../../api/_lib/garmin-personal-client';
import { actorFromProxyHeaders, authMode, issueToken, verifyToken } from './auth';
import { storeAdapterFromEnv } from './persistence';
import { RetryQueue } from './queue';
import { garminConfigFromEnv, registerGarminEnterprise } from './garmin-enterprise';
import { registerWebApp } from './static';
import { vaultFromEnv } from './vault';

// Stockage : base interne via un StoreAdapter (GIX_DATA_FILE pour l'adaptateur fichier de référence), sinon démo en mémoire
const adapter = storeAdapterFromEnv();
const store = (await adapter?.load()) ?? buildDemoStore(new Date());
let saveTimer: NodeJS.Timeout | null = null;
const persist = () => {
  if (!adapter || saveTimer) return;
  saveTimer = setTimeout(async () => {
    saveTimer = null;
    await adapter.save(store);
  }, 300);
};
/** Révision des données : les clients la consultent pour se resynchroniser (Doc ↔ opérateur). */
let revision = 1;
const app = Fastify({ logger: { level: process.env.LOG_LEVEL ?? 'info' }, bodyLimit: 8 * 1024 * 1024 });
await app.register(cors, { origin: true });

const queue = new RetryQueue((job) => {
  const { deviceId, summaryType, body } = job.payload as { deviceId: string; summaryType: string; body: unknown };
  ingest(store, deviceId, summaryType, body);
  revision++;
  persist();
});

declare module 'fastify' {
  interface FastifyRequest {
    actor?: Actor;
  }
}

app.addHook('onRequest', async (req) => {
  const h = req.headers.authorization;
  req.actor =
    authMode() === 'proxy'
      ? actorFromProxyHeaders(req.headers) ?? undefined
      : verifyToken(h?.startsWith('Bearer ') ? h.slice(7) : (req.query as Record<string, string>)?.token) ?? undefined;
});

function guard(req: FastifyRequest, reply: FastifyReply, operatorId: string, perm: Permission, action: string) {
  if (!req.actor) {
    reply.code(401).send({ error: 'Authentification requise' });
    return false;
  }
  const d = canAccessOperator(store, req.actor, operatorId, perm);
  if (!d.ok) {
    reply.code(d.status).send({ error: d.reason });
    return false;
  }
  if (d.audit) store.accessLog.push({ id: uid('log'), operatorId, actorId: req.actor.userId, actorRole: req.actor.role, action, at: new Date().toISOString() });
  return true;
}

// ── Garmin entreprise (Health API) : activé dès que les clés de l'entreprise sont configurées ──
const garminCfg = garminConfigFromEnv();
const vault = vaultFromEnv();
const garmin = garminCfg
  ? registerGarminEnterprise(app, garminCfg, { store, vault, guard, changed: () => { revision++; persist(); } })
  : null;

app.get('/api/health', async () => ({ ok: true, mode: 'api', auth: authMode(), ai: aiConfigured(), garmin: { enterprise: !!garmin }, queue: queue.stats(), garminQueue: garmin?.queue.stats() }));
app.get('/api/revision', async () => ({ revision }));

app.get('/api/demo/users', async (_req, reply) => {
  // Liste des profils : seulement en démonstration (en production, l'identité vient du SSO)
  if (authMode() !== 'demo') return reply.code(404).send({ error: 'Connexion de démonstration désactivée' });
  return store.users.map((u) => ({ id: u.id, role: u.role, firstName: u.firstName, lastName: u.lastName, callsign: u.callsign }));
});
/** Utilisateur connecté (mode proxy : identité transmise par le SSO de l'entreprise). */
app.get('/api/auth/me', async (req, reply) => {
  const u = req.actor ? store.users.find((x) => x.id === req.actor!.userId) : undefined;
  if (!u) return reply.code(401).send({ error: 'Authentification requise' });
  return { id: u.id, role: u.role, firstName: u.firstName, lastName: u.lastName, callsign: u.callsign };
});
app.post<{ Body: { userId: string } }>('/api/auth/demo', async (req, reply) => {
  if (authMode() !== 'demo') return reply.code(404).send({ error: 'Connexion de démonstration désactivée' });
  const u = store.users.find((x) => x.id === req.body?.userId);
  if (!u) return reply.code(404).send({ error: 'Utilisateur inconnu' });
  return { token: issueToken({ userId: u.id, role: u.role }), user: u };
});

type OpParams = { Params: { id: string } };

app.get<OpParams>('/api/operators/:id/dashboard', async (req, reply) => {
  if (!guard(req, reply, req.params.id, 'dashboard:read', 'Consultation du tableau de bord')) return;
  return buildDashboard(store, req.params.id, new Date());
});

app.get<{ Params: { id: string; key: string } }>('/api/operators/:id/scores/:key', async (req, reply) => {
  if (!SCORE_KEYS.includes(req.params.key as ScoreKey)) return reply.code(404).send({ error: 'Score inconnu' });
  if (!guard(req, reply, req.params.id, 'score:read', `Consultation du score ${req.params.key}`)) return;
  return getScoreDetail(store, req.params.id, req.params.key as ScoreKey, new Date());
});

app.get<{ Params: { id: string; kind: string } }>('/api/operators/:id/history/:kind', async (req, reply) => {
  if (!['forme', 'sommeil', 'douleur', 'nutrition'].includes(req.params.kind)) return reply.code(404).send({ error: 'Historique inconnu' });
  if (!guard(req, reply, req.params.id, 'score:read', `Consultation de l'historique ${req.params.kind}`)) return;
  return getHistory(store, req.params.id, req.params.kind as HistoryKind, new Date());
});

app.get<OpParams>('/api/operators/:id/profile', async (req, reply) => {
  if (!guard(req, reply, req.params.id, 'dashboard:read', 'Consultation du profil')) return;
  return getProfileView(store, req.params.id, new Date());
});

app.get<OpParams>('/api/operators/:id/recovery', async (req, reply) => {
  if (!guard(req, reply, req.params.id, 'dashboard:read', 'Consultation de la Récupération')) return;
  return getRecovery(store, req.params.id, new Date());
});

/** Toutes les écritures (opérateur et Doc). */
app.post<OpParams & { Body: { command: Command } }>('/api/operators/:id/commands', async (req, reply) => {
  if (!req.actor) return reply.code(401).send({ error: 'Authentification requise' });
  try {
    const result = dispatch(store, req.actor, req.params.id, req.body.command, new Date());
    revision++;
    persist();
    return { ok: true, result, revision };
  } catch (e) {
    if (e instanceof CommandError) return reply.code(e.status).send({ error: e.message });
    throw e;
  }
});

/** Journal : mes propres actions. */
app.get('/api/me/audit', async (req, reply) => {
  if (!req.actor) return reply.code(401).send({ error: 'Authentification requise' });
  return getAudit(store, { actorId: req.actor.userId });
});

/** Journal : tout ce qui a été fait sur les données d'un opérateur (par lui ou par le staff). */
app.get<OpParams>('/api/operators/:id/audit', async (req, reply) => {
  if (!guard(req, reply, req.params.id, 'accesslog:read', 'Lecture du journal')) return;
  return getAudit(store, { operatorId: req.params.id });
});

app.get<OpParams>('/api/operators/:id/access-log', async (req, reply) => {
  if (!guard(req, reply, req.params.id, 'accesslog:read', 'Lecture du journal des accès')) return;
  return store.accessLog.filter((l) => l.operatorId === req.params.id).sort((a, b) => b.at.localeCompare(a.at));
});

app.get<OpParams>('/api/operators/:id/alerts', async (req, reply) => {
  if (!guard(req, reply, req.params.id, 'alerts:read', 'Consultation des alertes')) return;
  return computeAlerts(store, req.params.id, new Date());
});

app.get<OpParams>('/api/operators/:id/calendar.ics', async (req, reply) => {
  if (!guard(req, reply, req.params.id, 'dashboard:read', 'Synchronisation calendrier')) return;
  reply.header('content-type', 'text/calendar; charset=utf-8');
  return toICS(store.calendar.filter((c) => c.operatorId === req.params.id));
});

app.get<OpParams>('/api/operators/:id/export', async (req, reply) => {
  if (!guard(req, reply, req.params.id, 'export:read', 'Export des données')) return;
  const id = req.params.id;
  const mine = <T extends { operatorId: string }>(xs: T[]) => xs.filter((x) => x.operatorId === id);
  reply.header('content-disposition', `attachment; filename="export-${id}.json"`);
  return {
    exportedAt: new Date().toISOString(),
    profile: store.profiles.find((p) => p.userId === id),
    ...Object.fromEntries((['consents', 'devices', 'sleeps', 'dailies', 'activities', 'meals', 'hydration', 'checkins', 'injuries', 'plans', 'completions', 'events', 'calendar', 'accessLog', 'audit'] as const).map((k) => [k, mine(store[k] as Array<{ operatorId: string }>)])),
  };
});

// ── Référentiel capteurs & appareils ──
app.get('/api/normalization', async (req, reply) => {
  if (!req.actor) return reply.code(401).send({ error: 'Authentification requise' });
  return getNormalizationView(store);
});
app.post<{ Body: { command: OrgCommand } }>('/api/normalization/commands', async (req, reply) => {
  if (!req.actor) return reply.code(401).send({ error: 'Authentification requise' });
  try {
    const result = dispatchOrg(store, req.actor, req.body.command, new Date());
    revision++;
    persist();
    return { ok: true, result, revision };
  } catch (e) {
    if (e instanceof CommandError) return reply.code(e.status).send({ error: e.message });
    throw e;
  }
});
app.get<OpParams>('/api/operators/:id/unread', async (req, reply) => {
  if (!req.actor || req.actor.userId !== req.params.id) return reply.code(403).send({ error: 'Accès limité à tes propres nouveautés' });
  return computeUnread(store, req.params.id);
});
app.get<OpParams>('/api/operators/:id/devices', async (req, reply) => {
  if (!guard(req, reply, req.params.id, 'dashboard:read', 'Consultation des appareils')) return;
  return getDevicesView(store, req.params.id, new Date());
});

// ── Espace Doc ──
app.get('/api/doc/overview', async (req, reply) => {
  if (req.actor?.role !== 'doc') return reply.code(403).send({ error: 'Réservé au staff santé' });
  return docOverview(store, req.actor.userId, new Date());
});

// ── Agent IA repas (API Claude) ──
for (const step of ['recognize', 'nutrition'] as const) {
  app.post(`/api/ai/${step}`, async (req, reply) => {
    if (!req.actor) return reply.code(401).send({ error: 'Authentification requise' });
    const out = await handleAi(step, req.body);
    return reply.code(out.status).send(out.json);
  });
}

// ── Synchro réelle Garmin Connect (clé personnelle de l'opérateur, jamais envoyée au navigateur) ──
app.post<{ Params: { id: string; deviceId: string }; Querystring: { days?: string } }>('/api/operators/:id/devices/:deviceId/sync', async (req, reply) => {
  if (!guard(req, reply, req.params.id, 'history:write', 'Synchronisation de la montre')) return;
  const device = store.devices.find((d) => d.id === req.params.deviceId && d.operatorId === req.params.id && d.active);
  if (!device || device.link !== 'garmin_personal') return reply.code(404).send({ error: 'Appareil sans connexion réelle' });
  const key = process.env[garminKeyEnvName(req.params.id)];
  if (!key) return reply.code(404).send({ error: 'Aucune clé Garmin configurée pour cet opérateur' });
  try {
    const payload = await fetchGarminPersonal(key, { days: Number(req.query.days ?? 30) || 30 });
    const result = dispatch(store, req.actor!, req.params.id, { type: 'device.sync', id: device.id, payloadType: 'personal_api', payload }, new Date());
    revision++;
    persist();
    return { result };
  } catch (e) {
    if (e instanceof CommandError) return reply.code(e.status).send({ error: e.message });
    return reply.code(e instanceof GarminPersonalError ? e.status : 502).send({ error: (e as Error).message });
  }
});

/** Courbes et tracé d'une séance (clé personnelle Garmin), à la demande ; rien n'est stocké. */
app.get<{ Params: { id: string; garminId: string } }>('/api/operators/:id/activities/:garminId/details', async (req, reply) => {
  if (!guard(req, reply, req.params.id, 'score:read', 'Consultation du détail d\'une séance')) return;
  const key = process.env[garminKeyEnvName(req.params.id)];
  if (!key) return reply.code(404).send({ error: 'Détail non disponible pour cette montre' });
  try {
    return await fetchGarminActivityDetails(key, req.params.garminId);
  } catch (e) {
    return reply.code(e instanceof GarminPersonalError ? e.status : 502).send({ error: (e as Error).message });
  }
});

// ── Webhooks fournisseurs ──
app.post<{ Params: { provider: string; summaryType: string }; Body: unknown; Querystring: { deviceId: string } }>('/api/webhooks/:provider/:summaryType', async (req, reply) => {
  const jobId = queue.push(`${req.params.provider}:${req.params.summaryType}`, { deviceId: req.query.deviceId, summaryType: req.params.summaryType, body: req.body });
  return reply.code(200).send({ accepted: jobId });
});

// ── Chef (v2) : réservé, non implémenté ──
app.get('/api/chief/teams/:teamId/trends', async (req, reply) => {
  if (req.actor?.role !== 'chief') return reply.code(403).send({ error: 'Réservé au rôle chef' });
  return reply.code(501).send({ error: 'Prévu en v2 : tendances agrégées (groupes ≥ 5), jamais de détail individuel' });
});

// Hébergement autonome : le serveur sert aussi l'application web (GIX_WEB_DIR, ex. apps/web/dist)
if (process.env.GIX_WEB_DIR) registerWebApp(app, process.env.GIX_WEB_DIR);

const port = Number(process.env.PORT ?? 8787);
await app.listen({ port, host: '0.0.0.0' });
