import { useEffect, useState, type ReactNode } from 'react';
import type { ScoreKey } from '@gix/core';
import type { Tab } from './components/BottomNav';
import { DrinkSheet } from './widgets/DrinkSheet';
import { createApi, type Api, type DemoUser, type Unread } from './lib/api';
import { UnreadContext } from './lib/unread';
import { useAutoSync } from './lib/sync';
import type { SeenArea } from '@gix/core';
import { Dashboard } from './screens/Dashboard';
import { DocSpace } from './screens/Doc';
import { Login } from './screens/Login';
import { MealFlow } from './screens/MealFlow';
import { Agenda } from './screens/Agenda';
import { Onboarding } from './screens/Onboarding';
import { Recup } from './screens/Recup';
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
  const [needsOnboarding, setNeedsOnboarding] = useState<boolean | null>(null);
  const [unread, setUnread] = useState<Unread | null>(null);
  const [since, setSince] = useState<Record<SeenArea, string | null>>({ home: null, recup: null, agenda: null, profile: null });
  const [homeOpened, setHomeOpened] = useState<string | null>(null);
  const bump = () => setRev((r) => r + 1);

  /** Retour de l'autorisation Garmin (?garmin=connected|refused|error) : message, puis URL nettoyée. */
  const [garminMsg, setGarminMsg] = useState<string | null>(null);
  useEffect(() => {
    createApi().then((a) => {
      const q = new URLSearchParams(location.search);
      const g = q.get('garmin');
      if (g) {
        setGarminMsg(g === 'connected' ? 'Montre Garmin connectée. Tes données arrivent à chaque synchro de la montre (et l’historique récent dans les minutes qui suivent).' : g === 'refused' ? 'Connexion Garmin annulée.' : `Connexion Garmin impossible : ${q.get('reason') ?? 'erreur inconnue'}`);
        history.replaceState(null, '', location.pathname);
        const me = a.resume();
        if (me) setUser(me);
      }
      if (a.me) setUser(a.me);
      setApi(a);
    });
  }, []);
  // Synchronisation Doc ↔ opérateur : autre onglet, autre appareil (API), autre rôle.
  useEffect(() => (api ? api.subscribe(bump) : undefined), [api]);
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [tab, score, user]);
  // Nouveautés : compteurs à jour à chaque changement (ici ou chez le Doc)
  useEffect(() => {
    if (!api || !user || user.role !== 'operator' || needsOnboarding !== false) return;
    api.unread(user.id).then(setUnread);
  }, [api, user, rev, needsOnboarding]);
  // À l'arrivée sur l'accueil : on fige la dernière visite (pour garder « Nouveau » affiché) puis on marque comme vu
  useEffect(() => {
    if (!api || !user || !unread || homeOpened === user.id) return;
    setHomeOpened(user.id);
    setSince((x) => ({ ...x, home: unread.seenAt.home }));
    api.command(user.id, { type: 'seen.mark', area: 'home' }).then(() => api.unread(user.id).then(setUnread));
  }, [api, user, unread, homeOpened]);

  // Opérateur jamais inscrit (ou données supprimées) → parcours d'inscription
  useEffect(() => {
    if (!api || !user || user.role !== 'operator') return setNeedsOnboarding(false);
    api.profile(user.id).then((v) => setNeedsOnboarding(!v.profile.onboardedAt));
  }, [api, user, rev]);

  // Appareils connectés pour de vrai (Garmin Connect) : synchro à l'ouverture, au retour au premier plan et toutes les 5 min
  useAutoSync(api, user?.role === 'operator' && needsOnboarding === false ? user.id : null, bump);

  if (!api) return <div className="screen" aria-busy="true" />;
  if (!user) {
    return (
      <Login
        api={api}
        onPick={async (u) => {
          await api.login(u);
          setTab('home');
          setScore(null);
          setNeedsOnboarding(null);
          setUnread(null);
          setHomeOpened(null);
          setUser(u);
        }}
      />
    );
  }
  // Avec le SSO de l'entreprise, la session est gérée par le SSO : on recharge simplement l'app
  const logout = () => (api.sso ? location.reload() : setUser(null));
  if (user.role === 'doc') return <DocSpace api={api} me={user} rev={rev} onLogout={logout} />;
  if (needsOnboarding === null) return <div className="screen" aria-busy="true" />;
  if (needsOnboarding) return <Onboarding api={api} user={user} onDone={() => { setTab('home'); bump(); }} />;

  const openDrinks = async () => setDrinks((await api.dashboard(user.id)).drinks);
  /** Ouvrir un onglet : sa dernière visite est figée pour l'affichage, puis il est marqué comme vu (le compteur s'efface). */
  const goTab = (t: Tab) => {
    const area: SeenArea = t;
    if (unread) setSince((x) => ({ ...x, [area]: unread.seenAt[area] }));
    if (t !== tab || (unread?.counts[area] ?? 0) > 0) api.command(user.id, { type: 'seen.mark', area }).then(() => api.unread(user.id).then(setUnread));
    setTab(t);
  };
  const ctx = { me: user.id, counts: unread?.counts ?? { home: 0, recup: 0, agenda: 0, profile: 0 }, since };
  const wrap = (node: ReactNode) => <UnreadContext.Provider value={ctx}>{node}</UnreadContext.Provider>;
  const overlays = (
    <>
      {garminMsg && (
        <div className="toast" role="status" style={{ whiteSpace: 'normal', width: 'min(92vw, 420px)' }}>
          <span style={{ flex: 1 }}>{garminMsg}</span>
          <button onClick={() => setGarminMsg(null)}>OK</button>
        </div>
      )}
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
    return wrap(
      <>
        <ScoreDetail api={api} opId={user.id} scoreKey={score} rev={rev} onChanged={bump} onBack={() => setScore(null)} onAddMeal={() => setMeal(true)} onAddDrink={openDrinks} />
        {overlays}
      </>
    );
  if (tab === 'profile') return wrap(<Profile api={api} opId={user.id} rev={rev} onTab={goTab} onLogout={logout} onChanged={bump} />);
  if (tab === 'recup') return wrap(<Recup api={api} opId={user.id} rev={rev} onTab={goTab} onChanged={bump} />);
  if (tab === 'agenda') return wrap(<Agenda api={api} opId={user.id} rev={rev} onTab={goTab} onChanged={bump} />);
  return wrap(
    <>
      <Dashboard api={api} opId={user.id} rev={rev} onOpenScore={setScore} onSwitchProfile={logout} onPhoto={() => setMeal(true)} onTab={goTab} />
      {overlays}
    </>
  );
}
