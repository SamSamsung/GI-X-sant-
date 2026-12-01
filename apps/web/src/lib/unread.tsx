/** Nouveautés : compteurs de la barre du bas et badge « Nouveau » sur ce que le staff a ajouté. */
import { createContext, useContext } from 'react';
import { isNew, type SeenArea } from '@gix/core';

export interface UnreadState {
  me: string;
  counts: Record<SeenArea, number>;
  /** Dernière visite AVANT l'ouverture en cours : ce qui est plus récent reste marqué « Nouveau » pendant la visite. */
  since: Record<SeenArea, string | null>;
}

const EMPTY: UnreadState = { me: '', counts: { home: 0, recup: 0, agenda: 0, profile: 0 }, since: { home: null, recup: null, agenda: null, profile: null } };
export const UnreadContext = createContext<UnreadState>(EMPTY);
export const useUnread = () => useContext(UnreadContext);

/** Badge rouge « Nouveau » si l'élément vient de quelqu'un d'autre depuis la dernière visite de la rubrique. */
export function NewBadge({ area, at, by }: { area: SeenArea; at?: string; by?: { role: string; userId?: string } }) {
  const u = useUnread();
  if (!u.me || !isNew(at, by, u.me, u.since[area])) return null;
  return <span className="new-badge">Nouveau</span>;
}
export const useIsNew = (area: SeenArea, at?: string, by?: { role: string; userId?: string }) => {
  const u = useUnread();
  return !!u.me && isNew(at, by, u.me, u.since[area]);
};
