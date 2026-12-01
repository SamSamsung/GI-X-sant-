import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildDemoStore, buildDashboard, DEMO_IDS, SCORE_KEYS } from './index';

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

test('VIPER : courbe capteur en g/L', () => {
  const d = buildDashboard(store, DEMO_IDS.lucas, now);
  assert.equal(d.glucose.mode, 'cgm');
});
