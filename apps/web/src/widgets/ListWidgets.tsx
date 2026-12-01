import { Award, CalendarCheck, Dumbbell, Info, Link2, MessageSquare, Plus, Target, Watch } from 'lucide-react';
import { useMemo, useState } from 'react';
import { addDays, toISODate, type CalendarItem, type DashboardDTO, type EventKind } from '@gix/core';
import { fmtTime, timeAgo } from '../lib/ui';
import { NewBadge, useUnread } from '../lib/unread';
import { isNew } from '@gix/core';

// ───────────────────────── Journal ─────────────────────────

const EVENT_ICON: Record<EventKind, typeof Info> = {
  exercise_done: Dumbbell,
  injury_added: Plus,
  injury_resolved: Award,
  plan_updated: Target,
  instruction: MessageSquare,
  checkup: CalendarCheck,
  badge: Award,
  device_paired: Watch,
  note: Info,
};

export function EventsWidget({ d }: { d: DashboardDTO }) {
  const [open, setOpen] = useState<string | null>(null);
  const u = useUnread();
  const fresh = d.events.filter((e) => u.me && isNew(e.at, e.addedBy, u.me, u.since.home)).length;
  return (
    <section className="widget" aria-label="Historique">
      <div className="w-head">
        <span className="w-title">Historique</span>
        <span className="w-sub">{fresh ? <span className="new-badge">{fresh} nouveau{fresh > 1 ? 'x' : ''}</span> : 'Toi et ton staff peuvent ajouter'}</span>
      </div>
      {d.events.length === 0 ? (
        <p className="w-sub">Rien pour l'instant.</p>
      ) : (
        <ul className="events">
          {d.events.slice(0, 6).map((e) => {
            const Icon = EVENT_ICON[e.kind];
            return (
              <li key={e.id} className={`event ${u.me && isNew(e.at, e.addedBy, u.me, u.since.home) ? 'is-new' : ''}`} style={{ borderRadius: 10, paddingLeft: 6 }}>
                <span className="dot" aria-hidden>
                  <Icon size={16} />
                </span>
                <div>
                  <div className="t">
                    {e.title} <NewBadge area="home" at={e.at} by={e.addedBy} />
                    {e.detail && (
                      <button onClick={() => setOpen(open === e.id ? null : e.id)} aria-expanded={open === e.id} aria-label="Voir le détail" style={{ marginLeft: 6, verticalAlign: 'middle', minHeight: 24, minWidth: 24 }}>
                        <Info size={14} aria-hidden />
                      </button>
                    )}
                  </div>
                  <div className="d">{timeAgo(e.at)}</div>
                  {open === e.id && e.detail && <div className="detail">{e.detail}</div>}
                </div>
                <span className={`by ${e.by === 'doc' ? 'doc' : ''}`}>{e.by === 'doc' ? 'Doc' : e.by === 'me' ? 'Toi' : 'Auto'}</span>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

// ───────────────────────── Calendrier ─────────────────────────

const KIND_LABEL: Record<CalendarItem['kind'], string> = {
  checkup: 'Check-up',
  staff: 'Séance staff',
  training: 'Entraînement',
  rehab: 'Récup',
  plan_milestone: 'Plan de retour',
};
const DOW = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];

export function CalendarWidget({ d, icsUrl }: { d: DashboardDTO; icsUrl: () => Promise<string> }) {
  const [mode, setMode] = useState<'week' | 'month'>('week');
  const [sel, setSel] = useState(d.date);
  const byDay = useMemo(() => {
    const m = new Map<string, CalendarItem[]>();
    for (const c of d.calendar) {
      const k = toISODate(new Date(c.start));
      m.set(k, [...(m.get(k) ?? []), c]);
    }
    return m;
  }, [d.calendar]);

  const todayDate = new Date(`${d.date}T12:00:00`);
  const mondayOffset = (todayDate.getDay() + 6) % 7;
  const weekStart = addDays(d.date, -mondayOffset);
  const days = mode === 'week' ? Array.from({ length: 7 }, (_, i) => addDays(weekStart, i)) : (() => {
    const first = new Date(todayDate.getFullYear(), todayDate.getMonth(), 1);
    const start = addDays(toISODate(first), -((first.getDay() + 6) % 7));
    return Array.from({ length: 42 }, (_, i) => addDays(start, i));
  })();
  const items = byDay.get(sel) ?? [];
  const sync = async () => {
    const url = await icsUrl();
    const a = document.createElement('a');
    a.href = url;
    a.download = 'gix-sante.ics';
    a.click();
  };

  return (
    <section className="widget" aria-label="Calendrier">
      <div className="w-head">
        <span className="w-title">Calendrier</span>
        <div className="seg" role="tablist">
          <button role="tab" aria-selected={mode === 'week'} className={mode === 'week' ? 'on' : ''} onClick={() => setMode('week')}>Semaine</button>
          <button role="tab" aria-selected={mode === 'month'} className={mode === 'month' ? 'on' : ''} onClick={() => setMode('month')}>Mois</button>
        </div>
      </div>
      {mode === 'month' && (
        <div className="month" aria-hidden style={{ marginBottom: 0 }}>
          {DOW.map((x, i) => <span key={i} className="w-sub" style={{ textAlign: 'center' }}>{x}</span>)}
        </div>
      )}
      <div className={mode === 'week' ? 'week' : 'month'}>
        {days.map((day, i) => {
          const n = byDay.get(day)?.length ?? 0;
          const dt = new Date(`${day}T12:00:00`);
          const out = mode === 'month' && dt.getMonth() !== todayDate.getMonth();
          return (
            <button key={day} className={`day ${day === sel ? 'sel' : ''} ${out ? 'out' : ''}`} onClick={() => setSel(day)} aria-label={`${dt.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })}, ${n} élément${n > 1 ? 's' : ''}`} aria-pressed={day === sel}>
              {mode === 'week' && <span className="dn">{DOW[i]}</span>}
              <span className="dd" style={day === d.date && day !== sel ? { textDecoration: 'underline', textUnderlineOffset: 4 } : undefined}>{dt.getDate()}</span>
              <span className="dots">{Array.from({ length: Math.min(3, n) }, (_, k) => <i key={k} />)}</span>
            </button>
          );
        })}
      </div>
      {items.length === 0 ? (
        <p className="w-sub">Journée libre.</p>
      ) : (
        <ul className="agenda">
          {items.map((c) => (
            <li key={c.id}>
              <span className="h">{fmtTime(c.start)}</span>
              <div>
                <div className="k">{KIND_LABEL[c.kind]}{c.addedBy.role === 'doc' ? ' · ajouté par le staff' : ''} <NewBadge area="agenda" at={c.createdAt} by={c.addedBy.role === 'doc' ? c.addedBy : undefined} /></div>
                <div className="ttl">{c.title}</div>
              </div>
            </li>
          ))}
        </ul>
      )}
      <div className="sync-row">
        <span style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
          <Link2 size={14} aria-hidden /> Synchronisé avec ton téléphone · rappel la veille et 1 h avant
        </span>
        <button className="link-btn" onClick={sync}>Ajouter</button>
      </div>
    </section>
  );
}
