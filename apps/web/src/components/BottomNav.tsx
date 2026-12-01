import { CalendarDays, HeartPulse, Home, User, Users } from 'lucide-react';

export type Tab = 'home' | 'recup' | 'agenda' | 'team' | 'profile';

const ITEMS: Array<{ id: Tab; label: string; Icon: typeof Home }> = [
  { id: 'home', label: 'Accueil', Icon: Home },
  { id: 'recup', label: 'Récup', Icon: HeartPulse },
  { id: 'agenda', label: 'Agenda', Icon: CalendarDays },
  { id: 'team', label: 'Équipe', Icon: Users },
  { id: 'profile', label: 'Profil', Icon: User },
];

export function BottomNav({ tab, onTab }: { tab: Tab; onTab: (t: Tab) => void }) {
  return (
    <nav className="nav" aria-label="Navigation principale">
      {ITEMS.map(({ id, label, Icon }) => (
        <button key={id} className={tab === id ? 'on' : ''} aria-current={tab === id ? 'page' : undefined} onClick={() => onTab(id)}>
          <Icon size={20} aria-hidden />
          {label}
        </button>
      ))}
    </nav>
  );
}
