import { useEffect, useState } from 'react';
import type { ScoreKey } from '@gix/core';
import type { Tab } from './components/BottomNav';
import { DrinkSheet } from './widgets/DrinkSheet';
import { createApi, type Api, type DemoUser } from './lib/api';
import { Dashboard } from './screens/Dashboard';
import { DocSpace } from './screens/Doc';
import { Login } from './screens/Login';
import { MealFlow } from './screens/MealFlow';
import { Placeholder } from './screens/Placeholder';
import { Profile } from './screens/Profile';
import { ScoreDetail } from './screens/ScoreDetail';
import type { DrinkPreset } from '@gix/core';

export function App() {
  const [api, setApi] = useState<Api | null>(null);
  const [user, setUser] = useState<DemoUser | null>(null);
  const [tab, setTab] = useState<Tab>('home');
  const [score, setScore] = useState<ScoreKey | null>(null);
  const [meal, setMeal] = useState(false);
  const [drinks, setDrinks] = useState<DrinkPreset[] | null>(null);
  /** Révision locale : incrémentée à chaque changement (ici ou ailleurs) pour recharger les écrans. */
  const [rev, setRev] = useState(0);
  const bump = () => setRev((r) => r + 1);

  useEffect(() => {
    createApi().then(setApi);
  }, []);
  // Synchronisation Doc ↔ opérateur : autre onglet, autre appareil (API), autre rôle.
  useEffect(() => (api ? api.subscribe(bump) : undefined), [api]);
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [tab, score, user]);

  if (!api) return <div className="screen" aria-busy="true" />;
  if (!user) {
    return (
      <Login
        api={api}
        onPick={async (u) => {
          await api.login(u);
          setTab('home');
          setScore(null);
          setUser(u);
        }}
      />
    );
  }
  const logout = () => setUser(null);
  if (user.role === 'doc') return <DocSpace api={api} me={user} rev={rev} onLogout={logout} />;

  const openDrinks = async () => setDrinks((await api.dashboard(user.id)).drinks);
  const overlays = (
    <>
      {meal && <MealFlow api={api} opId={user.id} onClose={() => setMeal(false)} onSaved={bump} />}
      <DrinkSheet
        open={!!drinks}
        drinks={drinks ?? []}
        onClose={() => setDrinks(null)}
        onDrink={async (d) => {
          await api.command(user.id, { type: 'drink.add', presetId: d.id });
          setDrinks(null);
          bump();
        }}
        onSavePresets={async (presets) => {
          await api.command(user.id, { type: 'drinks.setPresets', presets });
          await openDrinks();
          bump();
        }}
      />
    </>
  );

  if (score)
    return (
      <>
        <ScoreDetail api={api} opId={user.id} scoreKey={score} rev={rev} onChanged={bump} onBack={() => setScore(null)} onAddMeal={() => setMeal(true)} onAddDrink={openDrinks} />
        {overlays}
      </>
    );
  if (tab === 'profile') return <Profile api={api} opId={user.id} rev={rev} onTab={setTab} onLogout={logout} />;
  if (tab !== 'home') return <Placeholder tab={tab} onTab={setTab} />;
  return (
    <>
      <Dashboard api={api} opId={user.id} rev={rev} onOpenScore={setScore} onSwitchProfile={logout} onPhoto={() => setMeal(true)} onTab={setTab} />
      {overlays}
    </>
  );
}
