import { Camera } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { ScoreKey } from '@gix/core';
import type { Tab } from './components/BottomNav';
import { Sheet } from './components/Sheet';
import { createApi, type Api, type DemoUser } from './lib/api';
import { Dashboard } from './screens/Dashboard';
import { Login } from './screens/Login';
import { Placeholder } from './screens/Placeholder';
import { ScoreDetail } from './screens/ScoreDetail';

export function App() {
  const [api, setApi] = useState<Api | null>(null);
  const [user, setUser] = useState<DemoUser | null>(null);
  const [tab, setTab] = useState<Tab>('home');
  const [score, setScore] = useState<ScoreKey | null>(null);
  const [photo, setPhoto] = useState(false);

  useEffect(() => {
    createApi().then(setApi);
  }, []);
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [tab, score, user]);

  if (!api) return <div className="screen" aria-busy="true" />;
  if (!user) {
    return (
      <Login
        api={api}
        onPick={async (u) => {
          await api.login(u.id);
          setTab('home');
          setUser(u);
        }}
      />
    );
  }
  if (user.role === 'doc') {
    return (
      <div className="screen sub">
        <main className="page" style={{ maxWidth: 720 }}>
          <h1 className="screen-title">Espace Doc</h1>
          <div className="card">
            <p className="muted" style={{ margin: 0, lineHeight: 1.5 }}>
              Espace séparé, pensé pour ordinateur : liste des opérateurs triée par niveau d'alerte, ajout de blessure qui génère le Plan de retour, consignes, rendez-vous. Arrive avec le livrable 3 (l'API et les règles d'accès sont déjà en place).
            </p>
          </div>
          <button className="btn secondary" style={{ padding: '0 18px' }} onClick={() => setUser(null)}>Changer de profil</button>
        </main>
      </div>
    );
  }
  if (score) return <ScoreDetail api={api} opId={user.id} scoreKey={score} onBack={() => setScore(null)} />;
  if (tab !== 'home') return <Placeholder tab={tab} onTab={setTab} />;
  return (
    <>
      <Dashboard key={user.id} api={api} opId={user.id} onOpenScore={setScore} onSwitchProfile={() => setUser(null)} onPhoto={() => setPhoto(true)} onTab={setTab} />
      <Sheet open={photo} onClose={() => setPhoto(false)} label="Photo repas">
        <h2>Photo repas</h2>
        <p className="lead">Prends ton assiette en photo : l'agent IA détecte les aliments et les macros, tu corriges d'un tap (portion − / = / +, retirer un aliment), sans rien taper. Écran complet au livrable 3.</p>
        <button className="btn primary" onClick={() => setPhoto(false)}>
          <Camera size={18} aria-hidden /> Compris
        </button>
      </Sheet>
    </>
  );
}
