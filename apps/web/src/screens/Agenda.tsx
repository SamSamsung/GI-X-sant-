/** Agenda : calendrier plein écran (semaine / mois), ajout d'entraînement, export vers le téléphone. */
import { Plus } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { DashboardDTO } from '@gix/core';
import { BottomNav, type Tab } from '../components/BottomNav';
import { Field, fromLocalInput, Stepper, toLocalInput } from '../components/Form';
import { Sheet } from '../components/Sheet';
import type { Api } from '../lib/api';
import { setThemeColor } from '../lib/ui';
import { CalendarWidget } from '../widgets/ListWidgets';
import { NewBadge } from '../lib/unread';

export function Agenda({ api, opId, rev, onTab, onChanged }: { api: Api; opId: string; rev: number; onTab: (t: Tab) => void; onChanged: () => void }) {
  const [d, setD] = useState<DashboardDTO | null>(null);
  const [add, setAdd] = useState<{ title: string; start: string; duration: number } | null>(null);
  const [local, setLocal] = useState(0);
  useEffect(() => {
    setThemeColor('#F5F7F5');
    api.dashboard(opId).then(setD);
  }, [api, opId, rev, local]);
  if (!d) return <div className="screen sub" />;
  const upcoming = d.calendar.filter((c) => c.start >= new Date().toISOString()).slice(0, 8);

  return (
    <div className="screen sub">
      <main className="page">
        <h1 className="screen-title">Agenda</h1>
        <CalendarWidget d={d} icsUrl={() => api.icsUrl(opId)} />
        <div className="card">
          <strong className="card-title">À venir</strong>
          <ul className="audit">
            {upcoming.map((c) => (
              <li key={c.id}>
                {c.title} <NewBadge area="agenda" at={c.createdAt} by={c.addedBy.role === 'doc' ? c.addedBy : undefined} />
                <small>{new Date(c.start).toLocaleString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })}{c.addedBy.role === 'doc' ? ' · ajouté par le staff' : ''}</small>
              </li>
            ))}
            {!upcoming.length && <li className="w-sub">Rien de prévu.</li>}
          </ul>
        </div>
        <button className="btn secondary" style={{ width: '100%' }} onClick={() => setAdd({ title: 'Entraînement', start: toLocalInput(new Date(new Date().setHours(18, 0, 0, 0) + 86_400_000).toISOString()), duration: 60 })}>
          <Plus size={16} aria-hidden /> Ajouter un entraînement
        </button>
      </main>
      <div className="dock">
        <div className="dock-inner">
          <BottomNav tab="agenda" onTab={onTab} />
        </div>
      </div>
      <Sheet open={!!add} onClose={() => setAdd(null)} label="Ajouter un entraînement">
        {add && (
          <>
            <h2>Nouvel entraînement</h2>
            <Field label="Intitulé">
              <input className="input" value={add.title} maxLength={60} onChange={(e) => setAdd({ ...add, title: e.target.value })} />
            </Field>
            <Field label="Date et heure">
              <input className="input" type="datetime-local" value={add.start} onChange={(e) => setAdd({ ...add, start: e.target.value })} />
            </Field>
            <Field label="Durée">
              <Stepper label="Durée" value={add.duration} step={15} min={15} max={300} unit="min" onChange={(duration) => setAdd({ ...add, duration })} />
            </Field>
            <button
              className="btn primary"
              onClick={async () => {
                await api.command(opId, { type: 'calendar.add', kind: 'training', title: add.title, start: fromLocalInput(add.start), durationMin: add.duration });
                setAdd(null);
                setLocal((x) => x + 1);
                onChanged();
              }}
            >
              Ajouter à mon agenda
            </button>
          </>
        )}
      </Sheet>
    </div>
  );
}
