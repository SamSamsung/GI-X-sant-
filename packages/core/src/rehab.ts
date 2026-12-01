/**
 * Récupération : génération automatique d'un « Plan de retour » à l'ajout d'une blessure
 * (par le médecin ou par l'opérateur). Le médecin peut ensuite modifier phases, dates et exercices.
 */
import type { Author, BodyZone, CalendarItem, Exercise, Injury, ISODate, ReturnPhase, ReturnPlan } from './types';
import { addDays, atTime } from './util';

type ZoneGroup = 'knee' | 'ankle' | 'shoulder' | 'back' | 'hip' | 'wrist' | 'generic';

export const zoneGroup = (z: BodyZone): ZoneGroup => {
  if (z.startsWith('knee') || z.startsWith('thigh')) return 'knee';
  if (z.startsWith('ankle') || z.startsWith('calf')) return 'ankle';
  if (z.startsWith('shoulder') || z.startsWith('elbow')) return 'shoulder';
  if (z.includes('back') || z === 'neck') return 'back';
  if (z.startsWith('hip')) return 'hip';
  if (z.startsWith('wrist')) return 'wrist';
  return 'generic';
};

export const EXERCISES: Exercise[] = [
  // Genou
  { id: 'ex_quad_set', name: 'Contractions quadriceps', zone: 'knee_l', sets: 3, reps: 10, holdSec: 5, cue: 'Jambe tendue, écrase le coussin sous le genou.', animation: 'quad_set' },
  { id: 'ex_heel_slide', name: 'Glissés de talon', zone: 'knee_l', sets: 3, reps: 12, cue: 'Plie doucement, sans forcer la douleur.', animation: 'heel_slide' },
  { id: 'ex_slr', name: 'Élévations jambe tendue', zone: 'knee_l', sets: 3, reps: 12, cue: 'Verrouille le genou, monte à 45°.', animation: 'slr' },
  { id: 'ex_bridge', name: 'Pont fessier', zone: 'global', sets: 3, reps: 12, cue: 'Bassin haut, gainage serré.', animation: 'bridge' },
  { id: 'ex_mini_squat', name: 'Mini-squats', zone: 'knee_l', sets: 3, reps: 10, cue: 'Genoux dans l’axe des pieds, 45° max.', animation: 'mini_squat' },
  { id: 'ex_balance', name: 'Équilibre unipodal', zone: 'knee_l', sets: 3, holdSec: 30, cue: 'Regard fixe, genou légèrement fléchi.', animation: 'balance' },
  { id: 'ex_step_up', name: 'Montées de marche', zone: 'knee_l', sets: 3, reps: 10, cue: 'Pousse par le talon, contrôle la descente.', animation: 'step_up' },
  { id: 'ex_band_walk', name: 'Pas chassés élastique', zone: 'global', sets: 3, reps: 12, cue: 'Reste bas, tension constante.', animation: 'band_walk' },
  { id: 'ex_jog', name: 'Footing en ligne droite', zone: 'global', sets: 1, holdSec: 900, cue: 'Allure facile, surface plane.', animation: 'jog' },
  { id: 'ex_hops', name: 'Sauts contrôlés', zone: 'knee_l', sets: 3, reps: 8, cue: 'Réception silencieuse, genou stable.', animation: 'hops' },
  // Cheville
  { id: 'ex_alphabet', name: 'Alphabet de cheville', zone: 'ankle_l', sets: 2, reps: 1, cue: 'Trace les lettres avec le gros orteil.', animation: 'alphabet' },
  { id: 'ex_calf_raise', name: 'Montées sur pointes', zone: 'ankle_l', sets: 3, reps: 15, cue: 'Monte vite, descends lentement.', animation: 'calf_raise' },
  // Épaule
  { id: 'ex_pendulum', name: 'Pendulaire', zone: 'shoulder_l', sets: 3, holdSec: 30, cue: 'Bras relâché, petits cercles.', animation: 'pendulum' },
  { id: 'ex_ext_rot', name: 'Rotation externe élastique', zone: 'shoulder_l', sets: 3, reps: 12, cue: 'Coude collé au corps.', animation: 'ext_rot' },
  { id: 'ex_wall_slide', name: 'Glissés au mur', zone: 'shoulder_l', sets: 3, reps: 10, cue: 'Avant-bras au mur, monte sans hausser les épaules.', animation: 'wall_slide' },
  // Dos
  { id: 'ex_cat_cow', name: 'Chat-vache', zone: 'lower_back', sets: 2, reps: 10, cue: 'Respire avec le mouvement.', animation: 'cat_cow' },
  { id: 'ex_bird_dog', name: 'Bird-dog', zone: 'lower_back', sets: 3, reps: 10, cue: 'Bassin immobile, allonge-toi.', animation: 'bird_dog' },
  { id: 'ex_dead_bug', name: 'Dead bug', zone: 'lower_back', sets: 3, reps: 10, cue: 'Bas du dos plaqué au sol.', animation: 'dead_bug' },
];

const BY_GROUP: Record<ZoneGroup, string[][]> = {
  // [phase1, phase2, phase3, phase4]
  knee: [
    ['ex_quad_set', 'ex_heel_slide'],
    ['ex_slr', 'ex_bridge', 'ex_heel_slide'],
    ['ex_mini_squat', 'ex_balance', 'ex_step_up'],
    ['ex_band_walk', 'ex_jog', 'ex_hops'],
  ],
  ankle: [['ex_alphabet'], ['ex_alphabet', 'ex_calf_raise'], ['ex_calf_raise', 'ex_balance'], ['ex_jog', 'ex_hops']],
  shoulder: [['ex_pendulum'], ['ex_wall_slide', 'ex_pendulum'], ['ex_ext_rot', 'ex_wall_slide'], ['ex_ext_rot']],
  back: [['ex_cat_cow'], ['ex_cat_cow', 'ex_bird_dog'], ['ex_bird_dog', 'ex_dead_bug'], ['ex_dead_bug', 'ex_bridge']],
  hip: [['ex_bridge'], ['ex_bridge', 'ex_band_walk'], ['ex_band_walk', 'ex_balance'], ['ex_jog']],
  wrist: [['ex_pendulum'], ['ex_wall_slide'], ['ex_ext_rot'], ['ex_ext_rot']],
  generic: [['ex_bridge'], ['ex_bird_dog'], ['ex_dead_bug'], ['ex_jog']],
};

/** Durée des phases (jours) selon la sévérité : légère / modérée / sévère. */
const DURATIONS: Record<1 | 2 | 3, [number, number, number, number]> = {
  1: [2, 5, 7, 7],
  2: [5, 9, 14, 14],
  3: [10, 18, 24, 21],
};

const PHASES = [
  { name: 'Protéger', goal: 'Calmer la zone, garder le mouvement sans douleur.' },
  { name: 'Remobiliser', goal: 'Retrouver toute l’amplitude et réactiver les muscles.' },
  { name: 'Renforcer', goal: 'Reconstruire la force et la stabilité.' },
  { name: 'Retour terrain', goal: 'Reprendre course, sauts et gestes métier.' },
];

export function generateReturnPlan(injury: Injury, createdBy: Author, today: ISODate, now = new Date()): ReturnPlan {
  const group = zoneGroup(injury.zone);
  const durations = DURATIONS[injury.severity];
  let cursor = injury.occurredOn;
  const phases: ReturnPhase[] = PHASES.map((p, i) => {
    const startDate = cursor;
    const targetDate = addDays(cursor, durations[i]);
    cursor = targetDate;
    return {
      id: `${injury.id}_ph${i + 1}`,
      name: p.name,
      goal: p.goal,
      startDate,
      targetDate,
      exerciseIds: BY_GROUP[group][i],
      status: targetDate <= today ? 'done' : startDate <= today ? 'current' : 'upcoming',
    };
  });
  return { id: `plan_${injury.id}`, injuryId: injury.id, operatorId: injury.operatorId, phases, createdBy, updatedAt: now.toISOString() };
}

/** Jalons du plan ajoutés au calendrier (début de chaque phase + séance du jour). */
export function planCalendarItems(plan: ReturnPlan, today: ISODate): CalendarItem[] {
  const items: CalendarItem[] = plan.phases.map((p) => ({
    id: `cal_${p.id}`,
    operatorId: plan.operatorId,
    kind: 'plan_milestone',
    title: `Plan de retour · ${p.name}`,
    start: atTime(p.startDate, 8).toISOString(),
    end: atTime(p.startDate, 8, 15).toISOString(),
    addedBy: { role: 'system' },
    synced: true,
    createdAt: plan.updatedAt,
  }));
  const current = plan.phases.find((p) => p.status === 'current');
  if (current) {
    for (let i = 0; i < 7; i++) {
      const d = addDays(today, i);
      if (d > current.targetDate) break;
      items.push({
        id: `cal_${plan.id}_rehab_${d}`,
        operatorId: plan.operatorId,
        kind: 'rehab',
        title: `Récup · ${current.exerciseIds.length} exercices`,
        start: atTime(d, 18).toISOString(),
        end: atTime(d, 18, 20).toISOString(),
        addedBy: { role: 'system' },
        synced: true,
        createdAt: plan.updatedAt,
      });
    }
  }
  return items;
}

export const findExercise = (id: string) => EXERCISES.find((e) => e.id === id);
