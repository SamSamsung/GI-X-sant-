/**
 * Cas d'usage (mutations et lectures) partagés par l'API REST et le mode démo hors-ligne.
 * Le contrôle d'accès est fait AVANT d'appeler ces fonctions (voir access.ts).
 */
import { buildContext } from './context';
import { SCORE_META, scoreHistory } from './scoring';
import type { DataStore } from './store';
import type { BodyZone, CheckIn, ISODate, ScoreKey, WidgetPref } from './types';
import { toISODate, uid } from './util';

export function addBottle(store: DataStore, operatorId: string, now = new Date(), count = 1) {
  const p = store.profiles.find((x) => x.userId === operatorId)!;
  if (count < 0) {
    // annulation du dernier ajout du jour
    const today = toISODate(now);
    const mine = store.hydration.filter((h) => h.operatorId === operatorId && toISODate(new Date(h.at)) === today);
    const last = mine.sort((a, b) => b.at.localeCompare(a.at))[0];
    if (last) store.hydration = store.hydration.filter((h) => h.id !== last.id);
    return;
  }
  for (let i = 0; i < count; i++) store.hydration.push({ id: uid('hyd'), operatorId, at: now.toISOString(), ml: p.bottleMl, origin: 'manual' });
}

export function submitCheckIn(
  store: DataStore,
  operatorId: string,
  input: { mood?: 1 | 2 | 3 | 4 | 5; pains: Array<{ zone: BodyZone; intensity: 1 | 2 | 3 | 4 | 5 }>; noPain?: boolean },
  now = new Date(),
): CheckIn {
  const date = toISODate(now);
  store.checkins = store.checkins.filter((c) => !(c.operatorId === operatorId && c.date === date));
  const c: CheckIn = { id: uid('chk'), operatorId, date, at: now.toISOString(), mood: input.mood, pains: input.pains, noPain: input.noPain ?? input.pains.length === 0 };
  store.checkins.push(c);
  if (input.mood) {
    const s = store.sleeps.find((x) => x.operatorId === operatorId && x.date === date && !x.nap);
    if (s) s.wakeFeeling = input.mood;
  }
  for (const p of input.pains.filter((x) => x.intensity >= 3)) {
    store.events.push({
      id: uid('evt'),
      operatorId,
      at: now.toISOString(),
      kind: 'note',
      title: `Douleur ${ZONE_LABELS[p.zone].toLowerCase()} · ${p.intensity}/5`,
      addedBy: { role: 'operator', userId: operatorId },
    });
  }
  return c;
}

export function setLayout(store: DataStore, operatorId: string, layout: WidgetPref[]) {
  const p = store.profiles.find((x) => x.userId === operatorId)!;
  const known = new Set(p.layout.map((w) => w.id));
  const clean = layout.filter((w) => known.has(w.id));
  for (const w of p.layout) if (!clean.some((c) => c.id === w.id)) clean.push(w);
  p.layout = clean;
  return p.layout;
}

export function getScoreDetail(store: DataStore, operatorId: string, key: ScoreKey, now = new Date(), days = 30, date?: ISODate) {
  const ctx = buildContext(store, operatorId, now);
  const hist = scoreHistory(ctx, date ?? ctx.today, days);
  const today = hist.at(-1)!.scores[key];
  return {
    key,
    meta: SCORE_META[key],
    today,
    history: hist.map((h) => ({ date: h.date, value: h.scores[key].value, confidence: h.scores[key].confidence.level })),
  };
}

export const ZONE_LABELS: Record<BodyZone, string> = {
  head: 'Tête',
  neck: 'Nuque',
  shoulder_l: 'Épaule gauche',
  shoulder_r: 'Épaule droite',
  chest: 'Poitrine',
  upper_back: 'Haut du dos',
  lower_back: 'Bas du dos',
  elbow_l: 'Coude gauche',
  elbow_r: 'Coude droit',
  wrist_l: 'Poignet gauche',
  wrist_r: 'Poignet droit',
  hip_l: 'Hanche gauche',
  hip_r: 'Hanche droite',
  thigh_l: 'Cuisse gauche',
  thigh_r: 'Cuisse droite',
  knee_l: 'Genou gauche',
  knee_r: 'Genou droit',
  calf_l: 'Mollet gauche',
  calf_r: 'Mollet droit',
  ankle_l: 'Cheville gauche',
  ankle_r: 'Cheville droite',
};
