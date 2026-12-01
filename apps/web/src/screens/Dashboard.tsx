import { Award, Camera, Flame, Moon, Plus, RefreshCw, SlidersHorizontal, Sparkles, Trophy, Watch } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import type { DashboardDTO, ScoreKey, WidgetId, WidgetPref } from '@gix/core';
import { BottomNav, type Tab } from '../components/BottomNav';
import { Sheet } from '../components/Sheet';
import type { Api } from '../lib/api';
import { haptic, setThemeColor, timeAgo } from '../lib/ui';
import { CheckInCard, CheckInSheet } from '../widgets/CheckIn';
import { CustomizeSheet } from '../widgets/CustomizeSheet';
import { GlucoseWidget } from '../widgets/GlucoseWidget';
import { CalendarWidget, EventsWidget, TeamWidget } from '../widgets/ListWidgets';
import { IntakeWidget, ProteinWidget } from '../widgets/NutritionWidgets';
import { ScoresWidget } from '../widgets/ScoresWidget';
import { SleepWidget } from '../widgets/SleepWidget';

interface Props {
  api: Api;
  opId: string;
  onOpenScore: (k: ScoreKey) => void;
  onSwitchProfile: () => void;
  onPhoto: () => void;
  onTab: (t: Tab) => void;
}

const BADGE_ICON = { flame: Flame, beef: Award, moon: Moon } as Record<string, typeof Flame>;

export function Dashboard({ api, opId, onOpenScore, onSwitchProfile, onPhoto, onTab }: Props) {
  const [d, setD] = useState<DashboardDTO | null>(null);
  const [checkMood, setCheckMood] = useState<1 | 2 | 3 | 4 | 5 | null>(null);
  const [customize, setCustomize] = useState(false);
  const [badges, setBadges] = useState(false);
  const [toast, setToast] = useState<{ text: string; undo?: () => void } | null>(null);
  const [bump, setBump] = useState(false);

  const load = useCallback(() => api.dashboard(opId).then(setD), [api, opId]);
  useEffect(() => {
    setThemeColor('#F5F7F5');
    load();
  }, [load]);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3500);
    return () => clearTimeout(t);
  }, [toast]);

  const addBottle = async () => {
    haptic([10, 30, 14]);
    await api.bottle(opId, 1);
    await load();
    setBump(true);
    setTimeout(() => setBump(false), 400);
    setToast({
      text: '+1 gourde, bien joué',
      undo: async () => {
        await api.bottle(opId, -1);
        load();
        setToast(null);
      },
    });
  };

  if (!d) {
    return <div className="screen" aria-busy="true" />;
  }

  const earned = d.badges.filter((b) => b.earnedAt);
  const dateLabel = new Date(`${d.date}T12:00:00`).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
  const staleDays = Math.floor(d.sync.hoursSince / 24);

  const render = (id: WidgetId) => {
    switch (id) {
      case 'scores':
        return <ScoresWidget key={id} d={d} onOpen={onOpenScore} />;
      case 'checkin':
        return <CheckInCard key={id} d={d} onStart={setCheckMood} />;
      case 'glucose':
        return <GlucoseWidget key={id} d={d} />;
      case 'sleep':
        return <SleepWidget key={id} d={d} />;
      case 'protein':
        return <ProteinWidget key={id} d={d} />;
      case 'intake':
        return <IntakeWidget key={id} d={d} bump={bump} />;
      case 'events':
        return <EventsWidget key={id} d={d} />;
      case 'calendar':
        return <CalendarWidget key={id} d={d} icsUrl={() => api.icsUrl(opId)} />;
      case 'team':
        return <TeamWidget key={id} d={d} />;
    }
  };

  return (
    <div className="screen">
      <main className="page">
        <header className="topbar">
          <div className="hello">
            <small>{dateLabel}</small>
          </div>
          <div className="chips">
            <button className="chip" onClick={() => setBadges(true)} aria-label={`Série de ${d.streak.days} jours, ${earned.length} badges. Voir les badges`}>
              <Flame size={16} className="streak-flame" aria-hidden />
              <span className="num">{d.streak.days}</span>
              <span style={{ opacity: 0.85 }}>j</span>
              <Trophy size={15} aria-hidden style={{ marginLeft: 4 }} />
              <span className="num" style={{ fontSize: 16 }}>{earned.length}</span>
            </button>
            <button className="chip icon" onClick={() => setCustomize(true)} aria-label="Personnaliser les modules">
              <SlidersHorizontal size={16} aria-hidden />
            </button>
            <button className="chip icon me" onClick={onSwitchProfile} aria-label="Changer de profil (démo)">
              {(d.operator.callsign ?? d.operator.firstName).slice(0, 2)}
            </button>
          </div>
        </header>
        <h1 className="greet">Bonjour {d.operator.firstName}</h1>

        <div className="statusline">
          <span className="pill">
            <Watch size={13} aria-hidden />
            {d.sync.lastWatchSync ? `Sync ${timeAgo(d.sync.lastWatchSync)}` : 'Aucune montre'}
          </span>
          {d.streak.days === 0 && (
            <span className="pill">
              <Sparkles size={13} aria-hidden /> Nouvelle série à lancer aujourd'hui
            </span>
          )}
        </div>

        {d.sync.stale && (
          <div className="note" role="status">
            <span className="ico" aria-hidden><RefreshCw size={15} /></span>
            <div>
              <strong>Ta montre ne s'est pas synchronisée depuis {staleDays >= 1 ? `${staleDays} jour${staleDays > 1 ? 's' : ''}` : 'hier'}.</strong>
              <br />
              Ouvre l'app de ta montre, ça repart tout seul. En attendant, tes scores utilisent les dernières données reçues.
            </div>
          </div>
        )}

        {d.calibration?.inProgress && (
          <div className="calib" role="status">
            <Watch size={22} aria-hidden />
            <div style={{ flex: 1 }}>
              <strong>Calibration en cours : jour {d.calibration.day}/{d.calibration.total}</strong>
              <div>{d.calibration.deviceLabel} apprend ta ligne de base. Sommeil et Physique sont provisoires.</div>
              <div className="calib-dots" aria-hidden>
                {Array.from({ length: d.calibration.total }, (_, i) => <i key={i} className={i < d.calibration!.day ? 'on' : ''} />)}
              </div>
            </div>
          </div>
        )}

        {d.layout.filter((w) => w.visible).map((w) => render(w.id))}

        <button className="btn soft" style={{ width: '100%', marginTop: 4 }} onClick={() => setCustomize(true)}>
          <SlidersHorizontal size={16} aria-hidden /> Personnaliser mes modules
        </button>
      </main>

      <div className="dock">
        <div className="dock-inner">
          <div className="quick">
            <button className={`btn light ${bump ? 'bump' : ''}`} onClick={addBottle} aria-label={`Ajouter une gourde de ${d.intake.hydration.bottleMl} mL`}>
              <Plus size={18} aria-hidden /> 1 gourde
            </button>
            <button className="btn primary-fill" onClick={() => { haptic(10); onPhoto(); }}>
              <Camera size={18} aria-hidden /> Photo repas
            </button>
          </div>
          <BottomNav tab="home" onTab={onTab} />
        </div>
      </div>

      {toast && (
        <div className="toast" role="status">
          {toast.text}
          {toast.undo && <button onClick={toast.undo}>Annuler</button>}
        </div>
      )}

      <CheckInSheet
        mood={checkMood}
        onClose={() => setCheckMood(null)}
        onSubmit={async (input) => {
          await api.checkIn(opId, input);
          setCheckMood(null);
          await load();
          setToast({ text: 'Check-in enregistré 💪' });
        }}
      />
      <CustomizeSheet
        open={customize}
        layout={d.layout}
        onClose={() => setCustomize(false)}
        onSave={async (l: WidgetPref[]) => {
          await api.layout(opId, l);
          setCustomize(false);
          await load();
        }}
      />
      <Sheet open={badges} onClose={() => setBadges(false)} label="Série et badges">
        <h2>Série & badges</h2>
        <p className="lead">
          Série actuelle <strong>{d.streak.days} j</strong> · record {d.streak.best} j. Chaque jour où ta montre synchronise, où tu fais un check-in, photographies un repas ou valides un exercice compte.
        </p>
        <div style={{ display: 'grid', gap: 8 }}>
          {d.badges.map((b) => {
            const Icon = BADGE_ICON[b.icon] ?? Award;
            return (
              <div key={b.id} className="card-soft" style={{ display: 'grid', gridTemplateColumns: '44px 1fr auto', gap: 12, alignItems: 'center', marginBottom: 0, opacity: b.earnedAt ? 1 : 0.85 }}>
                <span style={{ width: 44, height: 44, borderRadius: '50%', display: 'grid', placeItems: 'center', background: b.earnedAt ? 'var(--primary)' : 'var(--track)', color: b.earnedAt ? '#fff' : 'var(--ink-2)' }}>
                  <Icon size={20} aria-hidden />
                </span>
                <div>
                  <div style={{ fontWeight: 600 }}>{b.label}</div>
                  {b.progress !== undefined && (
                    <div className="impact" style={{ marginTop: 6 }}>
                      <span style={{ left: 0, width: `${b.progress * 100}%`, background: 'var(--primary)' }} />
                    </div>
                  )}
                </div>
                <span style={{ fontSize: 12, color: 'var(--ink-2)' }}>{b.earnedAt ? 'Obtenu' : `${Math.round((b.progress ?? 0) * 100)} %`}</span>
              </div>
            );
          })}
        </div>
      </Sheet>
    </div>
  );
}
