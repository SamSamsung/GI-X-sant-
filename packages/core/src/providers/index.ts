import type { ProviderId } from '../types';
import { libreAdapter } from './cgm';
import { garminAdapter } from './garmin';
import { polarAdapter } from './polar';
import { appleHealthAdapter } from './apple';
import { ouraAdapter } from './oura';
import { whoopAdapter } from './whoop';
import type { DataProviderAdapter } from './types';

/**
 * Registre des adaptateurs. Garmin, Polar, Apple Santé, Oura, WHOOP et Libre sont implémentés ; Health Connect, Suunto et Dexcom sont déclarés
 * (métadonnées d'intégration) mais leur `normalize` reste à écrire : même contrat que Garmin/Polar.
 */
const notYet = (id: ProviderId, label: string, kinds: DataProviderAdapter['kinds'], transport: DataProviderAdapter['transport'], auth: DataProviderAdapter['auth']): DataProviderAdapter => ({
  id,
  label,
  kinds,
  transport,
  auth,
  normalize() {
    throw new Error(`Adaptateur ${label} non implémenté dans le prototype`);
  },
});

export const providers: Record<string, DataProviderAdapter<any>> = {
  garmin: garminAdapter,
  polar: polarAdapter,
  freestyle_libre: libreAdapter,
  apple_health: appleHealthAdapter,
  oura: ouraAdapter,
  whoop: whoopAdapter,
  health_connect: notYet('health_connect', 'Health Connect', ['watch', 'ring', 'phone'], 'on_device_sdk', 'health_connect'),
  suunto: notYet('suunto', 'Suunto', ['watch'], 'webhook_push', 'oauth2'),
  dexcom: notYet('dexcom', 'Dexcom', ['cgm'], 'pull_api', 'oauth2'),
};

export * from './types';
export * from './garmin';
export * from './garmin-personal';
export * from './polar';
export * from './cgm';
export * from './sim';
export * from './oura';
export * from './whoop';
export * from './apple';
