import { useEffect } from 'react';
import { BottomNav, type Tab } from '../components/BottomNav';
import { setThemeColor } from '../lib/ui';

const COPY: Record<Exclude<Tab, 'home'>, { title: string; text: string }> = {
  recup: { title: 'Récup', text: 'Plan de retour, séances guidées et validation d’un tap avec ressenti. Arrive avec le livrable 3.' },
  agenda: { title: 'Agenda', text: 'Vue plein écran du calendrier (le widget du tableau de bord est déjà fonctionnel). Livrable 3.' },
  team: { title: 'Équipe', text: 'Défis et classements détaillés (le widget du tableau de bord est déjà fonctionnel). Livrable 3.' },
  profile: { title: 'Profil', text: 'Montres et capteurs, gourde, notifications (3/jour max), consentement, journal des accès du staff, export et suppression de tes données. Livrable 3.' },
};

export function Placeholder({ tab, onTab }: { tab: Exclude<Tab, 'home'>; onTab: (t: Tab) => void }) {
  useEffect(() => {
    setThemeColor('#F5F7F5');
  }, []);
  return (
    <div className="screen sub">
      <main className="page">
        <h1 className="screen-title">{COPY[tab].title}</h1>
        <div className="card">
          <p className="muted" style={{ margin: 0, lineHeight: 1.5 }}>{COPY[tab].text}</p>
        </div>
      </main>
      <div className="dock">
        <div className="dock-inner">
          <BottomNav tab={tab} onTab={onTab} />
        </div>
      </div>
    </div>
  );
}
