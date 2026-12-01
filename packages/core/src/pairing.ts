import { mockHealthKitBatch } from './providers/apple';
import type { SimDay } from './providers/sim';
import type { Rng } from './util';

/** Première synchro simulée d'une Apple Watch (lot HealthKit envoyé par l'app compagnon iOS). */
export const mockAppleHealthFirst = (day: SimDay, r: Rng, key: string) => mockHealthKitBatch(day, r, key);
