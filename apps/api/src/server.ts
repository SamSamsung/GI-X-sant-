/**
 * API REST — rôles operator / doc / chief (v2), contrôle d'accès strict, journal des accès médecin.
 * Stockage en mémoire pour le prototype (données fictives régénérées au démarrage).
 * Production : PostgreSQL chiffré au repos (TDE + chiffrement applicatif des champs santé), TLS 1.3,
 * hébergeur certifié HDS en France. Voir docs/.
 */
import cors from '@fastify/cors';
import Fastify, { type FastifyReply, type FastifyRequest } from 'fastify';
import {
  addBottle,
  buildDashboard,
  buildDemoStore,
  canAccessOperator,
  getScoreDetail,
  ingest,
  SCORE_KEYS,
  setLayout,
  submitCheckIn,
  toICS,
  uid,
  type Actor,
  type Permission,
  type ScoreKey,
} from '@gix/core';
import { issueToken, verifyToken } from './auth';
import { RetryQueue } from './queue';

const store = buildDemoStore(new Date());
const app = Fastify({ logger: { level: process.env.LOG_LEVEL ?? 'info' } });
await app.register(cors, { origin: true });

// ── Webhooks fournisseurs → file avec reprise ──
const queue = new RetryQueue((job) => {
  const { deviceId, summaryType, body } = job.payload as { deviceId: string; summaryType: string; body: unknown };
  ingest(store, deviceId, summaryType, body);
});

// ── Authentification ──
declare module 'fastify' {
  interface FastifyRequest {
    actor?: Actor;
  }
}

app.addHook('onRequest', async (req) => {
  const h = req.headers.authorization;
  req.actor = verifyToken(h?.startsWith('Bearer ') ? h.slice(7) : (req.query as Record<string, string>)?.token) ?? undefined;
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

app.get('/api/health', async () => ({ ok: true, mode: 'api', queue: queue.stats() }));

/** Connexion de démonstration : choix d'un profil. */
app.get('/api/demo/users', async () => store.users.map((u) => ({ id: u.id, role: u.role, firstName: u.firstName, lastName: u.lastName, callsign: u.callsign })));
app.post<{ Body: { userId: string } }>('/api/auth/demo', async (req, reply) => {
  const u = store.users.find((x) => x.id === req.body?.userId);
  if (!u) return reply.code(404).send({ error: 'Utilisateur inconnu' });
  return { token: issueToken({ userId: u.id, role: u.role }), user: u };
});

// ── Opérateur ──
type OpParams = { Params: { id: string } };

app.get<OpParams>('/api/operators/:id/dashboard', async (req, reply) => {
  if (!guard(req, reply, req.params.id, 'dashboard:read', 'Consultation du tableau de bord')) return;
  return buildDashboard(store, req.params.id, new Date());
});

app.get<{ Params: { id: string; key: string }; Querystring: { days?: string } }>('/api/operators/:id/scores/:key', async (req, reply) => {
  if (!SCORE_KEYS.includes(req.params.key as ScoreKey)) return reply.code(404).send({ error: 'Score inconnu' });
  if (!guard(req, reply, req.params.id, 'score:read', `Consultation du score ${req.params.key}`)) return;
  return getScoreDetail(store, req.params.id, req.params.key as ScoreKey, new Date(), Math.min(90, Number(req.query.days ?? 30)));
});

app.post<OpParams & { Body: { count?: number } }>('/api/operators/:id/hydration', async (req, reply) => {
  if (!guard(req, reply, req.params.id, 'hydration:write', 'Ajout hydratation')) return;
  addBottle(store, req.params.id, new Date(), req.body?.count ?? 1);
  return buildDashboard(store, req.params.id).intake.hydration;
});

app.post<OpParams & { Body: Parameters<typeof submitCheckIn>[2] }>('/api/operators/:id/checkins', async (req, reply) => {
  if (!guard(req, reply, req.params.id, 'checkin:write', 'Check-in')) return;
  return submitCheckIn(store, req.params.id, req.body);
});

app.put<OpParams & { Body: { layout: Parameters<typeof setLayout>[2] } }>('/api/operators/:id/layout', async (req, reply) => {
  if (!guard(req, reply, req.params.id, 'layout:write', 'Réglage des modules')) return;
  return setLayout(store, req.params.id, req.body.layout);
});

/** Flux ICS privé (abonnement Google / Apple / Outlook). */
app.get<OpParams>('/api/operators/:id/calendar.ics', async (req, reply) => {
  if (!guard(req, reply, req.params.id, 'dashboard:read', 'Synchronisation calendrier')) return;
  reply.header('content-type', 'text/calendar; charset=utf-8');
  return toICS(store.calendar.filter((c) => c.operatorId === req.params.id));
});

/** Journal des accès du médecin, consultable par l'opérateur (transparence RGPD). */
app.get<OpParams>('/api/operators/:id/access-log', async (req, reply) => {
  if (!guard(req, reply, req.params.id, 'accesslog:read', 'Lecture du journal')) return;
  return store.accessLog.filter((l) => l.operatorId === req.params.id).sort((a, b) => b.at.localeCompare(a.at));
});

/** Droit d'accès / portabilité : export complet JSON. */
app.get<OpParams>('/api/operators/:id/export', async (req, reply) => {
  if (!guard(req, reply, req.params.id, 'export:read', 'Export des données')) return;
  const id = req.params.id;
  const mine = <T extends { operatorId: string }>(xs: T[]) => xs.filter((x) => x.operatorId === id);
  reply.header('content-disposition', `attachment; filename="export-${id}.json"`);
  return {
    exportedAt: new Date().toISOString(),
    profile: store.profiles.find((p) => p.userId === id),
    consents: mine(store.consents),
    devices: mine(store.devices),
    sleeps: mine(store.sleeps),
    dailies: mine(store.dailies),
    activities: mine(store.activities),
    glucose: mine(store.glucose),
    meals: mine(store.meals),
    hydration: mine(store.hydration),
    checkins: mine(store.checkins),
    injuries: mine(store.injuries),
    plans: mine(store.plans),
    completions: mine(store.completions),
    events: mine(store.events),
    calendar: mine(store.calendar),
    accessLog: mine(store.accessLog),
  };
});

/** Révocation du consentement : le médecin perd l'accès immédiatement. */
app.post<OpParams>('/api/operators/:id/consent/revoke', async (req, reply) => {
  if (!guard(req, reply, req.params.id, 'consent:write', 'Révocation du consentement')) return;
  for (const c of store.consents) if (c.operatorId === req.params.id && !c.revokedAt) c.revokedAt = new Date().toISOString();
  return { revoked: true };
});

// ── Webhooks fournisseurs ──
app.post<{ Params: { provider: string; summaryType: string }; Body: unknown; Querystring: { deviceId: string } }>(
  '/api/webhooks/:provider/:summaryType',
  async (req, reply) => {
    // Production : vérification de signature / IP Garmin, puis résolution userAccessToken → device.
    const jobId = queue.push(`${req.params.provider}:${req.params.summaryType}`, { deviceId: req.query.deviceId, summaryType: req.params.summaryType, body: req.body });
    return reply.code(200).send({ accepted: jobId });
  },
);

// ── Chef (v2) : endpoints réservés, non implémentés ──
app.get('/api/chief/teams/:teamId/trends', async (req, reply) => {
  if (req.actor?.role !== 'chief') return reply.code(403).send({ error: 'Réservé au rôle chef' });
  return reply.code(501).send({ error: 'Prévu en v2 : tendances agrégées (groupes ≥ 5), jamais de détail individuel' });
});

const port = Number(process.env.PORT ?? 8787);
await app.listen({ port, host: '0.0.0.0' });
