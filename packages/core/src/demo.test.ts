import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildDemoStore, buildDashboard, CommandError, computeAlerts, dispatch, docOverview, getAudit, getHistory, mockNutrition, mockRecognize, DEMO_IDS, SCORE_KEYS } from './index';

const now = new Date();
now.setHours(13, 10, 0, 0);
const store = buildDemoStore(now);

test('les 3 profils produisent un tableau de bord', () => {
  for (const id of [DEMO_IDS.lucas, DEMO_IDS.karim, DEMO_IDS.thomas]) {
    const d = buildDashboard(store, id, now);
    const line = SCORE_KEYS.map((k) => `${k}=${d.scores[k].value ?? '—'}(${d.scores[k].confidence.level}${d.scores[k].provisional ? ',prov' : ''})${d.scores[k].trend.dir}`).join(' ');
    console.log(d.operator.callsign, line, '| streak', d.streak.days, '| glucose', d.glucose.mode, '| sync h', d.sync.hoursSince, '| calib', JSON.stringify(d.calibration));
    for (const k of SCORE_KEYS) {
      const v = d.scores[k].value;
      assert.ok(v === null || (v >= 0 && v <= 100));
    }
  }
});

test('GHOST : pas de sync depuis 3 jours → confiance faible, aucune valeur 0 inventée', () => {
  const d = buildDashboard(store, DEMO_IDS.thomas, now);
  assert.ok(d.sync.hoursSince > 48);
  assert.equal(d.scores.nutrition.value, null);
  assert.equal(d.scores.douleur.value, null);
  assert.equal(d.sleep, null);
});

test('ATLAS : calibration jour 5/7 et scores provisoires', () => {
  const d = buildDashboard(store, DEMO_IDS.karim, now);
  assert.equal(d.calibration?.inProgress, true);
  assert.equal(d.calibration?.day, 5);
  assert.equal(d.scores.sommeil.provisional, true);
  assert.equal(d.glucose.mode, 'estimated');
});

test('pas de capteur : glycémie estimée à partir des repas', () => {
  const d = buildDashboard(store, DEMO_IDS.lucas, now);
  assert.equal(d.glucose.mode, 'estimated');
});

test('séance du matin terminée sans ressenti → carte « Comment tu te sens ? »', () => {
  const d = buildDashboard(store, DEMO_IDS.lucas, now);
  assert.ok(d.pendingSession, 'une séance doit attendre son ressenti');
  dispatch(store, { userId: DEMO_IDS.lucas, role: 'operator' }, DEMO_IDS.lucas, { type: 'checkin.submit', activityId: d.pendingSession!.activityId, mood: 4, pains: [], noPain: true }, now);
  assert.equal(buildDashboard(store, DEMO_IDS.lucas, now).pendingSession, null);
});

test('boissons personnalisables et journal des actions', () => {
  const op = { userId: DEMO_IDS.lucas, role: 'operator' as const };
  const before = buildDashboard(store, DEMO_IDS.lucas, now).intake.hydration.drunkMl;
  dispatch(store, op, DEMO_IDS.lucas, { type: 'drink.add', presetId: 'drink_bottle' }, new Date(now.getTime() + 60_000));
  assert.equal(buildDashboard(store, DEMO_IDS.lucas, now).intake.hydration.drunkMl, before + 1000);
  assert.match(getAudit(store, { actorId: DEMO_IDS.lucas })[0].summary, /Ma gourde/);
});

test('contrôle d’accès : un opérateur ne modifie pas les données d’un autre, le Doc oui (et c’est tracé)', () => {
  assert.throws(() => dispatch(store, { userId: DEMO_IDS.lucas, role: 'operator' }, DEMO_IDS.karim, { type: 'pain.add', pains: [{ zone: 'knee_l', intensity: 2 }] }, now), CommandError);
  dispatch(store, { userId: DEMO_IDS.doc, role: 'doc' }, DEMO_IDS.karim, { type: 'pain.add', pains: [{ zone: 'knee_l', intensity: 2 }] }, now);
  const a = getAudit(store, { operatorId: DEMO_IDS.karim })[0];
  assert.equal(a.actorRole, 'doc');
});

test('correction d’une nuit : durée recalculée, valeur d’origine conservée', () => {
  const h = getHistory(store, DEMO_IDS.lucas, 'sommeil', now) as { sessions: Array<{ id: string; start: string; end: string; totals: Record<string, number> }> };
  const s = structuredClone(h.sessions[0]);
  const start = new Date(new Date(s.start).getTime() - 3_600_000).toISOString();
  const res = dispatch(store, { userId: DEMO_IDS.lucas, role: 'operator' }, DEMO_IDS.lucas, { type: 'sleep.update', id: s.id, start, end: s.end }, now) as { edited: { original: { start: string } }; totals: Record<string, number> };
  assert.equal(res.edited.original.start, s.start);
  assert.ok(res.totals.light + res.totals.deep + res.totals.rem > s.totals.light + s.totals.deep + s.totals.rem);
});

test('repas en 2 étapes (simulation) puis ajout à l’historique', () => {
  const rec = mockRecognize({ seed: 'x' });
  const nut = mockNutrition(rec.items);
  assert.ok(nut.items.every((i) => i.kcal > 0));
  dispatch(store, { userId: DEMO_IDS.karim, role: 'operator' }, DEMO_IDS.karim, { type: 'meal.add', label: rec.dish, items: nut.items, source: 'photo', analyzer: 'mock' }, now);
  const n = getHistory(store, DEMO_IDS.karim, 'nutrition', now) as { days: Array<{ meals: unknown[] }> };
  assert.ok(n.days[0].meals.length >= 1);
});

test('espace Doc : GHOST en tête avec une alerte « à traiter »', () => {
  const rows = docOverview(store, DEMO_IDS.doc, now);
  assert.equal(rows[0].operator.id, DEMO_IDS.thomas);
  assert.equal(computeAlerts(store, DEMO_IDS.thomas, now)[0].level, 'act');
});
