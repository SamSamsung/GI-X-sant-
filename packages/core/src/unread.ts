/**
 * Nouveautés : ce qui a été ajouté ou modifié par QUELQU'UN D'AUTRE (staff santé, application)
 * depuis la dernière visite de l'opérateur dans chaque rubrique. Sert au badge « Nouveau »
 * et aux compteurs de la barre du bas, remis à zéro dès qu'on ouvre la rubrique.
 */
import type { DataStore } from './store';
import type { SeenArea, TimelineEvent } from './types';

const EPOCH = '1970-01-01T00:00:00.000Z';
const RECUP_KINDS: TimelineEvent['kind'][] = ['injury_added', 'injury_resolved', 'plan_updated'];

const byOther = (addedBy: { role: string; userId?: string }, me: string) => !(addedBy.role === 'operator' && addedBy.userId === me);

export function computeUnread(store: DataStore, operatorId: string) {
  const seen = store.seen[operatorId] ?? {};
  const since = (a: SeenArea) => seen[a] ?? EPOCH;
  const events = store.events.filter((e) => e.operatorId === operatorId && byOther(e.addedBy, operatorId));
  const counts: Record<SeenArea, number> = {
    home: events.filter((e) => e.at > since('home')).length,
    recup: events.filter((e) => RECUP_KINDS.includes(e.kind) && e.at > since('recup')).length,
    agenda: store.calendar.filter((c) => c.operatorId === operatorId && c.addedBy.role === 'doc' && (c.createdAt ?? EPOCH) > since('agenda')).length,
    profile: store.audit.filter((a) => a.operatorId === operatorId && a.actorId !== operatorId && a.at > since('profile')).length,
  };
  return { counts, seenAt: { home: seen.home ?? null, recup: seen.recup ?? null, agenda: seen.agenda ?? null, profile: seen.profile ?? null } as Record<SeenArea, string | null> };
}

/** Un élément est « nouveau » s'il vient de quelqu'un d'autre et date d'après la dernière visite. */
export const isNew = (at: string | undefined, by: { role: string; userId?: string } | undefined, me: string, since: string | null | undefined) =>
  !!at && !!by && byOther(by, me) && at > (since ?? EPOCH);
