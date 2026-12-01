import { CalendarDays, HeartPulse, Home, User } from 'lucide-react';
import type { SeenArea } from '@gix/core';
import { useUnread } from '../lib/unread';

export type Tab = 'home' | 'recup' | 'agenda' | 'profile';

const ITEMS: Array<{ id: Tab; label: string; Icon: typeof Home }> = [
  { id: 'home', label: 'Accueil', Icon: Home },
  { id: 'recup', label: 'Récup', Icon: HeartPulse },
  { id: 'agenda', label: 'Agenda', Icon: CalendarDays },
  { id: 'profile', label: 'Profil', Icon: User },
];

const AREA: Record<Tab, SeenArea> = { home: 'home', recup: 'recup', agenda: 'agenda', profile: 'profile' };

export function BottomNav({ tab, onTab }: { tab: Tab; onTab: (t: Tab) => void }) {
  const { counts } = useUnread();
  return (
    <nav className="nav" aria-label="Navigation principale">
      {ITEMS.map(({ id, label, Icon }) => (
        <button key={id} className={tab === id ? 'on' : ''} aria-current={tab === id ? 'page' : undefined} onClick={() => onTab(id)} aria-label={counts[AREA[id]] && tab !== id ? `${label}, ${counts[AREA[id]]} nouveauté${counts[AREA[id]] > 1 ? 's' : ''}` : label}>
          <Icon size={20} aria-hidden />
          {label}
          {tab !== id && counts[AREA[id]] > 0 && <span className="nav-badge" aria-hidden>{counts[AREA[id]] > 9 ? '9+' : counts[AREA[id]]}</span>}
        </button>
      ))}
    </nav>
  );
}
