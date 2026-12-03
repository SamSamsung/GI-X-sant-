/**
 * Synchro réelle des appareils connectés (ex. Garmin Connect, clé personnelle côté serveur).
 * Lancée à l'ouverture de l'app puis toutes les 15 min tant qu'elle est ouverte, et à la demande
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

const EVERY_MS = 15 * 60_000;

/** Synchronise tous les appareils connectés de l'opérateur (`force` ignore le délai minimal). Renvoie `true` si des données ont été reçues. */
export function syncLinked(api: Api, opId: string, force = false): Promise<boolean> {
  const running = inflight.get(opId);
  if (running) return running;
  const p = (async () => {
    const view = await api.devices(opId).catch(() => null);
    const linked = view?.devices.filter((d) => d.active && d.link) ?? [];
    const due = linked.filter((d) => force || !d.lastSyncAt || Date.now() - new Date(d.lastSyncAt).getTime() > EVERY_MS);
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

/** À l'ouverture puis toutes les 15 min : synchro des appareils connectés, puis rafraîchissement de l'écran. */
export function useAutoSync(api: Api | null, opId: string | null, onSynced: () => void) {
  useEffect(() => {
    if (!api || !opId) return;
    let alive = true;
    const run = () => syncLinked(api, opId).then((ok) => ok && alive && onSynced());
    run();
    const t = setInterval(run, EVERY_MS);
    return () => {
      alive = false;
      clearInterval(t);
    };
    // onSynced change à chaque rendu : volontairement hors dépendances
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [api, opId]);
}
