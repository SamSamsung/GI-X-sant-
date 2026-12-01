/**
 * Fonction Vercel : étape « nutrition » de l'agent IA repas (API Claude).
 * La clé ANTHROPIC_API_KEY se règle dans Vercel → Settings → Environment Variables.
 */
import { handleAi } from '../../packages/ai/src/index';

type Req = { method?: string; body?: unknown };
type Res = { status: (code: number) => Res; json: (body: unknown) => void; setHeader: (k: string, v: string) => void };

export default async function handler(req: Req, res: Res) {
  res.setHeader('cache-control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ error: 'method_not_allowed' });
  const out = await handleAi('nutrition', typeof req.body === 'string' ? JSON.parse(req.body) : req.body);
  res.status(out.status).json(out.json);
}
