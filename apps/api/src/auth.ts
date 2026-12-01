import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import type { Actor, Role } from '@gix/core';

/**
 * Authentification — point de branchement de l'annuaire interne de l'entreprise.
 *  - GIX_AUTH=demo (défaut) : jetons signés HMAC émis par /api/auth/demo (prototype).
 *  - GIX_AUTH=proxy : l'authentification est faite en amont par le SSO interne (reverse proxy :
 *    Keycloak, ADFS, LDAP…) qui transmet l'identité dans des en-têtes de confiance
 *    (X-Auth-User, X-Auth-Role). L'API ne doit alors être joignable QUE par ce proxy.
 * Voir docs/06-integration-interne.md.
 */
const SECRET = process.env.GIX_TOKEN_SECRET ?? randomBytes(32).toString('hex');
const TTL_MS = 12 * 3600 * 1000;

const b64 = (s: string) => Buffer.from(s).toString('base64url');
const sign = (body: string) => createHmac('sha256', SECRET).update(body).digest('base64url');

export function issueToken(actor: Actor) {
  const body = b64(JSON.stringify({ ...actor, exp: Date.now() + TTL_MS }));
  return `${body}.${sign(body)}`;
}

export function verifyToken(token: string | undefined): Actor | null {
  if (!token) return null;
  const [body, sig] = token.split('.');
  if (!body || !sig) return null;
  const expected = Buffer.from(sign(body));
  const got = Buffer.from(sig);
  if (expected.length !== got.length || !timingSafeEqual(expected, got)) return null;
  const p = JSON.parse(Buffer.from(body, 'base64url').toString()) as Actor & { exp: number; role: Role };
  if (p.exp < Date.now()) return null;
  return { userId: p.userId, role: p.role };
}

export type AuthMode = 'demo' | 'proxy';
export const authMode = (): AuthMode => (process.env.GIX_AUTH === 'proxy' ? 'proxy' : 'demo');

/** Identité transmise par le SSO interne (mode proxy). */
export function actorFromProxyHeaders(headers: Record<string, string | string[] | undefined>): Actor | null {
  const user = headers[(process.env.GIX_AUTH_USER_HEADER ?? 'x-auth-user').toLowerCase()];
  const role = headers[(process.env.GIX_AUTH_ROLE_HEADER ?? 'x-auth-role').toLowerCase()];
  if (typeof user !== 'string' || typeof role !== 'string') return null;
  if (role !== 'operator' && role !== 'doc' && role !== 'chief') return null;
  return { userId: user, role };
}
