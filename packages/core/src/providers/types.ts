import type { Activity, DailyMetrics, Device, GlucoseTrace, ProviderId, SleepSession } from '../types';

/** Lot de données converti au format interne par un adaptateur. */
export interface NormalizedBatch {
  sleeps: SleepSession[];
  dailies: DailyMetrics[];
  activities: Activity[];
  glucose: GlucoseTrace[];
}

export const emptyBatch = (): NormalizedBatch => ({ sleeps: [], dailies: [], activities: [], glucose: [] });

export interface ProviderContext {
  operatorId: string;
  device: Device;
}

/**
 * Couche d'abstraction « fournisseur de données ».
 * Chaque marque implémente `normalize` pour convertir ses payloads natifs (webhook push ou pull)
 * vers le format interne. Ajouter une marque = ajouter un adaptateur, rien d'autre ne change.
 */
export interface DataProviderAdapter<TPayload = unknown> {
  id: ProviderId;
  label: string;
  kinds: Array<'watch' | 'ring' | 'band' | 'phone' | 'cgm'>;
  /** Mode d'intégration réel côté serveur. */
  transport: 'webhook_push' | 'pull_api' | 'on_device_sdk';
  auth: 'oauth1' | 'oauth2' | 'healthkit' | 'health_connect' | 'partner_api';
  normalize(payloadType: string, payload: TPayload, ctx: ProviderContext): NormalizedBatch;
}
