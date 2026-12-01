import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import type { Actor, Role } from '@gix/core';

/**
 * Jetons signés HMAC (démo). En production : OIDC (ProSanté Connect / IdP de la structure)
 * + MFA pour le rôle médecin, sessions courtes, rotation des clés via un KMS HDS.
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
