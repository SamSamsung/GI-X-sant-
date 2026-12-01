/**
 * Agent IA repas — API Claude, côté serveur uniquement (la clé ne quitte jamais le serveur).
 * Étape 1 : reconnaissance du plat et des quantités (photo ou description).
 * Étape 2 : calcul des macros sur les aliments et quantités confirmés par l'opérateur.
 * Aucune donnée d'identité n'est envoyée : seulement la photo de l'assiette ou le texte du plat.
 */
import Anthropic from '@anthropic-ai/sdk';
import { betaZodOutputFormat } from '@anthropic-ai/sdk/helpers/beta/zod';
import { z } from 'zod';

export const MODEL = 'claude-opus-5-5';

export type ImageMediaType = 'image/jpeg' | 'image/png' | 'image/webp' | 'image/gif';

export class AiUnavailableError extends Error {}
export class AiRefusalError extends Error {}

/** Clé présente côté serveur (variable d'environnement de l'hébergeur). */
export const aiConfigured = () => Boolean(process.env.ANTHROPIC_API_KEY);

let client: Anthropic | null = null;
const getClient = () => {
  if (!aiConfigured()) throw new AiUnavailableError('ANTHROPIC_API_KEY absente');
  client ??= new Anthropic();
  return client;
};

const RecognitionSchema = z.object({
  dish: z.string().describe('Nom court du plat, en français'),
  items: z
    .array(
      z.object({
        name: z.string().describe('Aliment, en français, précis (ex. « Riz basmati cuit »)'),
        emoji: z.string().describe('Un seul emoji représentant l’aliment'),
        grams: z.number().describe('Quantité estimée en grammes (mL pour les boissons)'),
      }),
    )
    .describe('Aliments visibles, du plus important au moins important'),
  confidence: z.number().describe('Confiance globale entre 0 et 1'),
  note: z.string().describe('Remarque courte si l’image est ambiguë, sinon chaîne vide'),
});

const NutritionSchema = z.object({
  items: z.array(
    z.object({
      name: z.string(),
      emoji: z.string(),
      grams: z.number(),
      proteinG: z.number(),
      carbsG: z.number(),
      fatG: z.number(),
      kcal: z.number(),
      glycemicIndex: z.number().describe('Index glycémique estimé de 0 à 100'),
    }),
  ),
  note: z.string().describe('Hypothèse importante (cuisson, sauce…), sinon chaîne vide'),
});

export type Recognition = z.infer<typeof RecognitionSchema> & { analyzer: 'claude' };
export type Nutrition = z.infer<typeof NutritionSchema> & { analyzer: 'claude' };

const SYSTEM =
  'Tu es un diététicien du sport. Tu analyses des repas pour une application de suivi santé. ' +
  'Réponds en français. Sois réaliste sur les portions : estime les quantités à partir des repères visibles ' +
  '(taille de l’assiette, des couverts, de la main). Ne commente pas la qualité du repas.';

async function run<T extends z.ZodType>(schema: T, content: Anthropic.Beta.BetaContentBlockParam[]): Promise<z.infer<T>> {
  try {
    const response = await getClient().beta.messages.parse({
      model: MODEL,
      max_tokens: 16000,
      // Si un classifieur de sécurité refuse, le serveur relance la requête sur un modèle de repli.
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      output_config: { effort: 'medium', format: betaZodOutputFormat(schema) },
      system: SYSTEM,
      messages: [{ role: 'user', content }],
    });
    if (response.stop_reason === 'refusal') throw new AiRefusalError('Analyse refusée');
    if (!response.parsed_output) throw new Error('Réponse illisible');
    return response.parsed_output as z.infer<T>;
  } catch (e) {
    if (e instanceof Anthropic.AuthenticationError) throw new AiUnavailableError('Clé API invalide');
    throw e;
  }
}

/** Étape 1 : reconnaissance (photo de l'assiette, ou description texte « riz poulet 200 g… »). */
export async function recognizeMeal(input: { image?: { data: string; mediaType: ImageMediaType }; text?: string }): Promise<Recognition> {
  const content: Anthropic.Beta.BetaContentBlockParam[] = [];
  if (input.image) content.push({ type: 'image', source: { type: 'base64', media_type: input.image.mediaType, data: input.image.data } });
  content.push({
    type: 'text',
    text: input.image
      ? 'Identifie le plat et chaque aliment visible avec sa quantité estimée en grammes.'
      : `Voici la description d’un repas : « ${input.text ?? ''} ». Décompose-le en aliments avec une quantité réaliste en grammes (garde les quantités données).`,
  });
  const r = await run(RecognitionSchema, content);
  return {
    ...r,
    items: r.items.filter((i) => i.grams > 0).map((i) => ({ ...i, grams: Math.round(i.grams) })),
    confidence: Math.max(0, Math.min(1, r.confidence)),
    analyzer: 'claude',
  };
}

/** Étape 2 : calcul des macros sur la liste confirmée par l'opérateur. */
export async function computeNutrition(input: { dish?: string; items: Array<{ name: string; emoji?: string; grams: number }> }): Promise<Nutrition> {
  const list = input.items.map((i) => `- ${i.name} : ${Math.round(i.grams)} g`).join('\n');
  const r = await run(NutritionSchema, [
    {
      type: 'text',
      text:
        `Repas${input.dish ? ` « ${input.dish} »` : ''}, quantités confirmées par l’utilisateur :\n${list}\n\n` +
        'Pour chaque aliment, garde exactement le nom et la quantité, et donne protéines, glucides, lipides (g), kcal et index glycémique. ' +
        'Utilise des valeurs de tables nutritionnelles standards (aliment cuit si c’est l’usage).',
    },
  ]);
  return {
    ...r,
    items: r.items.map((i, k) => ({
      ...i,
      emoji: input.items[k]?.emoji ?? i.emoji,
      grams: Math.round(input.items[k]?.grams ?? i.grams),
      proteinG: Math.max(0, Math.round(i.proteinG * 10) / 10),
      carbsG: Math.max(0, Math.round(i.carbsG * 10) / 10),
      fatG: Math.max(0, Math.round(i.fatG * 10) / 10),
      kcal: Math.max(0, Math.round(i.kcal)),
      glycemicIndex: Math.max(0, Math.min(100, Math.round(i.glycemicIndex))),
    })),
    analyzer: 'claude',
  };
}

/** Validation des corps de requête HTTP (taille d'image bornée, types d'image autorisés). */
export const RecognizeBody = z
  .object({
    image: z.object({ data: z.string().max(6_000_000), mediaType: z.enum(['image/jpeg', 'image/png', 'image/webp', 'image/gif']) }).optional(),
    text: z.string().max(500).optional(),
  })
  .refine((b) => b.image || b.text?.trim(), 'Photo ou description requise');

export const NutritionBody = z.object({
  dish: z.string().max(120).optional(),
  items: z.array(z.object({ name: z.string().min(1).max(80), emoji: z.string().max(8).optional(), grams: z.number().positive().max(3000) })).min(1).max(20),
});

/** Gestionnaire commun (Fastify en local, fonctions Vercel en production). */
export async function handleAi(route: 'recognize' | 'nutrition', body: unknown): Promise<{ status: number; json: unknown }> {
  if (!aiConfigured()) return { status: 503, json: { error: 'no_key', message: 'Clé API Claude non configurée sur le serveur' } };
  try {
    if (route === 'recognize') {
      const b = RecognizeBody.safeParse(body);
      if (!b.success) return { status: 400, json: { error: 'bad_request', message: b.error.issues[0]?.message } };
      return { status: 200, json: await recognizeMeal(b.data as Parameters<typeof recognizeMeal>[0]) };
    }
    const b = NutritionBody.safeParse(body);
    if (!b.success) return { status: 400, json: { error: 'bad_request', message: b.error.issues[0]?.message } };
    return { status: 200, json: await computeNutrition(b.data) };
  } catch (e) {
    if (e instanceof AiUnavailableError) return { status: 503, json: { error: 'no_key', message: e.message } };
    if (e instanceof AiRefusalError) return { status: 422, json: { error: 'refusal', message: 'Analyse impossible pour cette image' } };
    if (e instanceof Anthropic.RateLimitError) return { status: 429, json: { error: 'rate_limited', message: 'Trop de demandes, réessaie dans un instant' } };
    if (e instanceof Anthropic.APIError) return { status: 502, json: { error: 'upstream', message: `Erreur API Claude (${e.status ?? '?'})` } };
    return { status: 500, json: { error: 'internal', message: (e as Error).message } };
  }
}
