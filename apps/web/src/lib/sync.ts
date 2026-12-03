/**
 * Synchro réelle des appareils connectés (ex. Garmin Connect, clé personnelle côté serveur).
 * Lancée à l'ouverture de l'app, à chaque retour au premier plan, toutes les 5 min tant qu'elle est ouverte, et à la demande
 * (bouton « Synchroniser »). Une seule synchro à la fois par opérateur.
 */
import { useEffect, useSyncExternalStore } from 'react';
import type { Api, SyncResult } from './api';

export type SyncState = { running: boolean; error: string | null; last: SyncResult | null; at: string | null };

const IDLE: SyncState = { running: false, error: null, last: null, at: null };
const states = new Map<string, SyncState>();
const inflight = new Map<string, Promise<boolean>>();
const listeners = new Set<() => void>();
const set = (opId: string, patch: Partial<SyncState>) => {
  states.set(opId, { ...(states.get(opId) ?? IDLE), ...patch });
  listeners.forEach((l) => l());
};

/** Synchro automatique toutes les 5 min tant que l'app est ouverte… */
const EVERY_MS = 5 * 60_000;
/** … et dès que l'app revient au premier plan (téléphone déverrouillé, onglet réaffiché), au plus une fois par minute. */
const FOREGROUND_MS = 60_000;

/** Synchronise tous les appareils connectés de l'opérateur (`force` : true = tout de suite, nombre = âge minimal de la dernière synchro en ms). Renvoie `true` si des données ont été reçues. */
export function syncLinked(api: Api, opId: string, force: boolean | number = false): Promise<boolean> {
  const running = inflight.get(opId);
  if (running) return running;
  const p = (async () => {
    const view = await api.devices(opId).catch(() => null);
    // Seule la clé personnelle se « tire » ; en accès entreprise, c'est Garmin qui envoie les données au serveur
    const linked = view?.devices.filter((d) => d.active && d.link === 'garmin_personal') ?? [];
    const minAge = force === true ? 0 : typeof force === 'number' ? force : EVERY_MS;
    const due = linked.filter((d) => !d.lastSyncAt || Date.now() - new Date(d.lastSyncAt).getTime() >= minAge);
    if (!due.length) return false;
    set(opId, { running: true, error: null });
    try {
      for (const d of due) {
        const last = await api.syncDevice(opId, d.id);
        set(opId, { last, at: new Date().toISOString() });
      }
      set(opId, { running: false });
      return true;
    } catch (e) {
      set(opId, { running: false, error: e instanceof Error ? e.message : 'Synchro impossible' });
      return false;
    }
  })().finally(() => inflight.delete(opId));
  inflight.set(opId, p);
  return p;
}

export function useSyncState(opId: string): SyncState {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => states.get(opId) ?? IDLE,
  );
}

/** À l'ouverture, au retour au premier plan et toutes les 5 min : synchro des appareils connectés, puis rafraîchissement de l'écran. */
export function useAutoSync(api: Api | null, opId: string | null, onSynced: () => void) {
  useEffect(() => {
    if (!api || !opId) return;
    let alive = true;
    const run = (minAge?: number) => syncLinked(api, opId, minAge ?? false).then((ok) => ok && alive && onSynced());
    // À l'ouverture : synchro dès qu'elle date de plus d'une minute (une séance qui vient de finir apparaît tout de suite)
    run(FOREGROUND_MS);
    const t = setInterval(() => run(), EVERY_MS);
    const onVisible = () => document.visibilityState === 'visible' && run(FOREGROUND_MS);
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', onVisible);
    return () => {
      alive = false;
      clearInterval(t);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', onVisible);
    };
    // onSynced change à chaque rendu : volontairement hors dépendances
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [api, opId]);
}
