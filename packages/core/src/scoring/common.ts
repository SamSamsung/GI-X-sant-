import type { ConfidenceLevel, DataOrigin, ScoreFactor, ScoreKey, ScoreResult } from '../types';
import { clamp, round } from '../util';

export interface Component {
  id: string;
  label: string;
  weight: number;
  /** Sous-score 0-100 ; `null` = donnée manquante ; `'na'` = non applicable (sorti du calcul). */
  value: number | null | 'na';
  origin: DataOrigin;
  hint: string;
}

/** En dessous de cette couverture des pondérations, le score n'est pas affiché (« — »). */
export const MIN_COVERAGE = 0.35;
/** Niveau de référence « bon » : un facteur au-dessus fait monter le score, en dessous le fait baisser. */
const REFERENCE = 75;

/**
 * Fraîcheur des données automatiques selon l'ancienneté de la dernière synchro.
 * ≤ 30 h : 1 · ≤ 54 h : 0,7 · ≤ 78 h : 0,45 · au-delà : 0,25.
 */
export function freshnessFactor(hours: number) {
  if (hours <= 30) return 1;
  if (hours <= 54) return 0.7;
  if (hours <= 78) return 0.45;
  return 0.25;
}

export function confidenceLevel(ratio: number, hasValue: boolean): ConfidenceLevel {
  if (!hasValue) return 'none';
  if (ratio >= 0.75) return 'high';
  if (ratio >= 0.5) return 'medium';
  return 'low';
}

/**
 * Agrégation commune à tous les scores :
 *   score = Σ(wᵢ·sᵢ) / Σ(wᵢ) sur les composantes disponibles
 *   couverture = Σ(w disponibles) / Σ(w applicables)
 *   confiance = couverture × fraîcheur
 */
export function aggregate(
  key: ScoreKey,
  components: Component[],
  opts: { freshness: number; freshnessReason?: string; provisional: boolean },
): ScoreResult {
  const applicable = components.filter((c) => c.value !== 'na');
  const available = applicable.filter((c): c is Component & { value: number } => typeof c.value === 'number');
  const wTotal = applicable.reduce((a, c) => a + c.weight, 0);
  const wAvail = available.reduce((a, c) => a + c.weight, 0);
  const coverage = wTotal ? wAvail / wTotal : 0;
  const hasValue = coverage >= MIN_COVERAGE && wAvail > 0;
  const value = hasValue ? round(available.reduce((a, c) => a + c.weight * clamp(c.value), 0) / wAvail) : null;
  const ratio = round(coverage * opts.freshness, 2);
  const level = confidenceLevel(ratio, hasValue);

  const missing = applicable.filter((c) => c.value === null);
  let reason: string | undefined;
  if (opts.freshness < 1 && opts.freshnessReason) reason = opts.freshnessReason;
  else if (missing.length) reason = `Manque : ${missing.map((m) => m.label.toLowerCase()).join(', ')}`;
  if (opts.provisional) reason = reason ? `Calibration en cours · ${reason}` : 'Calibration en cours';

  const factors: ScoreFactor[] = applicable.map((c) => ({
    id: c.id,
    label: c.label,
    value: typeof c.value === 'number' ? round(clamp(c.value)) : null,
    weight: wTotal ? round(c.weight / wTotal, 2) : 0,
    impact: typeof c.value === 'number' && wAvail ? round(((clamp(c.value) - REFERENCE) * c.weight) / wAvail, 1) : 0,
    origin: c.origin,
    hint: c.hint,
  }));

  return { key, value, confidence: { level, ratio, reason }, provisional: opts.provisional, factors };
}
