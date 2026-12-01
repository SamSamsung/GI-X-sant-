/**
 * Objectifs personnalisés : à partir du profil (âge, sexe, taille, poids, masse grasse, activité),
 * de l'objectif (maintien, prise de masse, sèche…) et de l'entraînement réel des 14 derniers jours,
 * on calcule les cibles quotidiennes qui servent à noter Nutrition, Sommeil et Forme.
 * Toutes les formules sont détaillées dans docs/04-calculs.md.
 */
import type { Activity, Goal, GoalPace, GoalType, ISODate, PersonalInfo, Targets } from './types';
import { addDays, clamp, round } from './util';

export const GOALS: Record<GoalType, { label: string; short: string; description: string }> = {
  maintien: { label: 'Maintien & performance', short: 'Maintien', description: 'Garder ton poids et ta forme, être opérationnel tous les jours.' },
  prise_de_masse: { label: 'Prise de masse', short: 'Prise de masse', description: 'Gagner du muscle avec un léger surplus calorique et beaucoup de protéines.' },
  seche: { label: 'Sèche', short: 'Sèche', description: 'Perdre du gras en gardant le muscle : déficit modéré, protéines hautes.' },
  recomposition: { label: 'Recomposition', short: 'Recompo', description: 'Perdre un peu de gras et prendre du muscle en même temps, à poids presque stable.' },
  endurance: { label: 'Endurance', short: 'Endurance', description: 'Courir, marcher chargé plus longtemps : plus de glucides, récupération soignée.' },
  reprise: { label: 'Reprise après blessure', short: 'Reprise', description: 'Cicatriser et reconstruire : protéines hautes, sommeil prioritaire, activité progressive.' },
};

export const PACES: Record<GoalPace, string> = { douce: 'Douce', standard: 'Standard', rapide: 'Rapide' };

export const ACTIVITY_LEVELS: Record<PersonalInfo['activityLevel'], { label: string; hint: string; pal: number }> = {
  sedentary: { label: 'Sédentaire', hint: 'Bureau, peu de marche', pal: 1.2 },
  light: { label: 'Peu actif', hint: 'Bureau + déplacements à pied', pal: 1.375 },
  active: { label: 'Actif', hint: 'Debout une bonne partie de la journée', pal: 1.5 },
  very_active: { label: 'Très actif', hint: 'Terrain, port de charge, gardes', pal: 1.65 },
};

/** Paramètres par objectif : ajustement calorique (selon le rythme), protéines, lipides, pas. */
const PARAMS: Record<GoalType, { kcal: Record<GoalPace, number>; proteinPerKg: number; fatPerKg: number; steps: number; extraSleep: number }> = {
  maintien: { kcal: { douce: 1, standard: 1, rapide: 1 }, proteinPerKg: 1.6, fatPerKg: 1.0, steps: 10000, extraSleep: 0 },
  prise_de_masse: { kcal: { douce: 1.05, standard: 1.1, rapide: 1.15 }, proteinPerKg: 1.8, fatPerKg: 1.0, steps: 8000, extraSleep: 30 },
  seche: { kcal: { douce: 0.88, standard: 0.8, rapide: 0.75 }, proteinPerKg: 2.2, fatPerKg: 0.8, steps: 12000, extraSleep: 0 },
  recomposition: { kcal: { douce: 0.97, standard: 0.95, rapide: 0.92 }, proteinPerKg: 2.0, fatPerKg: 0.9, steps: 10000, extraSleep: 0 },
  endurance: { kcal: { douce: 1.03, standard: 1.05, rapide: 1.08 }, proteinPerKg: 1.6, fatPerKg: 1.0, steps: 10000, extraSleep: 30 },
  reprise: { kcal: { douce: 1, standard: 1, rapide: 1 }, proteinPerKg: 2.0, fatPerKg: 1.0, steps: 7000, extraSleep: 30 },
};

/** Fenêtre d'énergie idéale (apport / objectif) pour la note Nutrition, selon l'objectif. */
export const KCAL_WINDOW: Record<GoalType, [number, number]> = {
  maintien: [0.9, 1.1],
  prise_de_masse: [0.95, 1.15],
  seche: [0.88, 1.03],
  recomposition: [0.9, 1.05],
  endurance: [0.92, 1.12],
  reprise: [0.92, 1.1],
};

export const ageOn = (birthDate: ISODate, today: ISODate) => {
  const [by, bm, bd] = birthDate.split('-').map(Number);
  const [ty, tm, td] = today.split('-').map(Number);
  return ty - by - (tm < bm || (tm === bm && td < bd) ? 1 : 0);
};

export interface TargetsPlan {
  targets: Targets;
  breakdown: {
    age: number;
    bmi: number;
    leanMassKg: number | null;
    bmr: number;
    bmrFormula: 'Mifflin-St Jeor' | 'Katch-McArdle';
    pal: number;
    baseKcal: number; // BMR × PAL
    trainingKcal: number; // moyenne quotidienne de l'entraînement
    trainingSource: 'montre' | 'séances déclarées';
    tdee: number;
    goalFactor: number;
    deficitCapped: boolean;
    proteinPerKg: number;
    proteinBasis: 'poids' | 'masse maigre';
    fatPerKg: number;
    carbsPerKg: number;
    sleepBaseMin: number;
    sleepExtraMin: number;
    sleepOverridden: boolean;
  };
}

/** Moyenne quotidienne de dépense d'entraînement sur 14 jours (montre), sinon estimée depuis les séances visées. */
function trainingKcalPerDay(activities: Activity[], today: ISODate, sessionsPerWeek: number): { kcal: number; source: 'montre' | 'séances déclarées' } {
  const from = addDays(today, -14);
  const recent = activities.filter((a) => a.date >= from && a.date < today);
  if (recent.length >= 3) {
    const total = recent.reduce((s, a) => s + (a.kcal ?? a.durationMin * (a.rpe ? a.rpe * 1.2 : 8)), 0);
    return { kcal: round(total / 14), source: 'montre' };
  }
  return { kcal: round((sessionsPerWeek * 450) / 7), source: 'séances déclarées' };
}

export function computeTargets(personal: PersonalInfo, goal: Pick<Goal, 'type' | 'pace'>, activities: Activity[], today: ISODate, trainingOverride?: { kcal: number; source: 'montre' | 'séances déclarées' }): TargetsPlan {
  const age = ageOn(personal.birthDate, today);
  const w = personal.weightKg;
  const h = personal.heightCm;
  const lean = personal.bodyFatPct !== undefined ? w * (1 - personal.bodyFatPct / 100) : null;
  // Métabolisme de base
  const bmr =
    lean !== null
      ? 370 + 21.6 * lean // Katch-McArdle (utilise la masse maigre)
      : 10 * w + 6.25 * h - 5 * age + (personal.sex === 'M' ? 5 : -161); // Mifflin-St Jeor
  const pal = ACTIVITY_LEVELS[personal.activityLevel].pal;
  const training = trainingOverride ?? trainingKcalPerDay(activities, today, personal.sessionsPerWeek);
  const tdee = bmr * pal + training.kcal;

  const p = PARAMS[goal.type];
  let factor = p.kcal[goal.pace];
  let kcal = tdee * factor;
  // Un déficit ne dépasse jamais 750 kcal/j, un surplus jamais 500 kcal/j
  let capped = false;
  if (tdee - kcal > 750) {
    kcal = tdee - 750;
    capped = true;
  }
  if (kcal - tdee > 500) {
    kcal = tdee + 500;
    capped = true;
  }
  factor = kcal / tdee;

  // Protéines : en sèche, sur la masse maigre si elle est connue (2,5 g/kg de masse maigre ≈ 2,1 g/kg de poids à 15 % de gras)
  const proteinBasis = goal.type === 'seche' && lean !== null ? 'masse maigre' : 'poids';
  const proteinG = round((proteinBasis === 'masse maigre' ? lean! * 2.5 : w * p.proteinPerKg) / 5) * 5;
  // Lipides : g/kg selon l'objectif, jamais sous 20 % de l'énergie
  let fatG = Math.max(w * p.fatPerKg, (0.2 * kcal) / 9);
  // Glucides : le reste, au moins 2 g/kg (on rogne les lipides jusqu'au plancher de 20 % si besoin)
  let carbsG = (kcal - proteinG * 4 - fatG * 9) / 4;
  if (carbsG < 2 * w) {
    fatG = Math.max((0.2 * kcal) / 9, (kcal - proteinG * 4 - 2 * w * 4) / 9);
    carbsG = (kcal - proteinG * 4 - fatG * 9) / 4;
  }

  // Sommeil : besoin de base selon l'âge, + 30 min pour une grosse charge ou un objectif exigeant
  const sleepBase = age < 18 ? 540 : age <= 25 ? 510 : age < 65 ? 480 : 450;
  const sleepExtra = Math.min(60, (personal.sessionsPerWeek >= 5 ? 30 : 0) + p.extraSleep);
  const sleepMin = personal.sleepNeedMin ?? sleepBase + sleepExtra;

  return {
    targets: {
      kcal: round(kcal / 10) * 10,
      proteinG,
      fatG: round(fatG),
      carbsG: round(Math.max(0, carbsG)),
      sleepMin: clamp(sleepMin, 360, 660),
      steps: p.steps,
      sessionsPerWeek: personal.sessionsPerWeek,
      waterBaseMl: round((35 * w) / 50) * 50,
    },
    breakdown: {
      age,
      bmi: round(w / (h / 100) ** 2, 1),
      leanMassKg: lean !== null ? round(lean, 1) : null,
      bmr: round(bmr),
      bmrFormula: lean !== null ? 'Katch-McArdle' : 'Mifflin-St Jeor',
      pal,
      baseKcal: round(bmr * pal),
      trainingKcal: training.kcal,
      trainingSource: training.source,
      tdee: round(tdee),
      goalFactor: round(factor, 2),
      deficitCapped: capped,
      proteinPerKg: round(proteinG / w, 1),
      proteinBasis,
      fatPerKg: round(fatG / w, 1),
      carbsPerKg: round(Math.max(0, carbsG) / w, 1),
      sleepBaseMin: sleepBase,
      sleepExtraMin: personal.sleepNeedMin ? 0 : sleepExtra,
      sleepOverridden: personal.sleepNeedMin !== undefined,
    },
  };
}

export const DEFAULT_PERSONAL: PersonalInfo = {
  sex: 'M',
  birthDate: '1995-01-01',
  heightCm: 178,
  weightKg: 78,
  activityLevel: 'active',
  sessionsPerWeek: 4,
  diet: 'omnivore',
};
