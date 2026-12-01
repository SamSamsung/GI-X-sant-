import { Award, CalendarCheck, Dumbbell, Flame, Footprints, Info, Link2, MessageSquare, Plus, Repeat, Target, Trophy, Watch } from 'lucide-react';
import { useMemo, useState } from 'react';
import { addDays, toISODate, type CalendarItem, type DashboardDTO, type EventKind } from '@gix/core';
import { fmtInt, fmtTime, timeAgo } from '../lib/ui';

// ───────────────────────── Journal ─────────────────────────

const EVENT_ICON: Record<EventKind, typeof Info> = {
  exercise_done: Dumbbell,
  injury_added: Plus,
  injury_resolved: Award,
  plan_updated: Target,
  instruction: MessageSquare,
  checkup: CalendarCheck,
  badge: Trophy,
  device_paired: Watch,
  note: Info,
};

export function EventsWidget({ d }: { d: DashboardDTO }) {
  const [open, setOpen] = useState<string | null>(null);
  return (
    <section className="widget" aria-label="Historique">
      <div className="w-head">
        <span className="w-title">Historique</span>
        <span className="w-sub">Toi et ton staff peuvent ajouter</span>
      </div>
      {d.events.length === 0 ? (
        <p className="w-sub">Rien pour l'instant.</p>
      ) : (
        <ul className="events">
          {d.events.slice(0, 6).map((e) => {
            const Icon = EVENT_ICON[e.kind];
            return (
              <li key={e.id} className="event">
                <span className="dot" aria-hidden>
                  <Icon size={16} />
                </span>
                <div>
                  <div className="t">
                    {e.title}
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
    a.download = 'performance.ics';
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
                <div className="k">{KIND_LABEL[c.kind]}{c.addedBy.role === 'doc' ? ' · ajouté par le staff' : ''}</div>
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

// ───────────────────────── Équipe ─────────────────────────

type Metric = 'steps' | 'streak' | 'regularity';

export function TeamWidget({ d }: { d: DashboardDTO }) {
  const [m, setM] = useState<Metric>('steps');
  const rows = [...d.team.rows].sort((a, b) => (m === 'steps' ? b.weekSteps - a.weekSteps : m === 'streak' ? b.streak - a.streak : b.regularity - a.regularity));
  const ch = d.team.challenge;
  return (
    <section className="widget" aria-label="Mon équipe">
      <div className="w-head">
        <span className="w-title">Mon équipe</span>
        <div className="seg" role="tablist">
          <button role="tab" aria-selected={m === 'steps'} className={m === 'steps' ? 'on' : ''} onClick={() => setM('steps')} aria-label="Pas"><Footprints size={14} aria-hidden /></button>
          <button role="tab" aria-selected={m === 'streak'} className={m === 'streak' ? 'on' : ''} onClick={() => setM('streak')} aria-label="Séries"><Flame size={14} aria-hidden /></button>
          <button role="tab" aria-selected={m === 'regularity'} className={m === 'regularity' ? 'on' : ''} onClick={() => setM('regularity')} aria-label="Régularité"><Repeat size={14} aria-hidden /></button>
        </div>
      </div>
      <div className="challenge">
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, fontSize: 13 }}>
          <strong>{ch.title}</strong>
          <span className="w-sub">{ch.endsIn} j</span>
        </div>
        <div className="bar"><span style={{ width: `${Math.min(100, (100 * ch.progress) / ch.goal)}%` }} /></div>
        <div className="w-sub" style={{ marginTop: 6 }}>{fmtInt(ch.progress)} / {fmtInt(ch.goal)} pas</div>
      </div>
      <ol className="lb">
        {rows.map((r, i) => (
          <li key={r.userId} className={r.isMe ? 'me' : ''}>
            <span className="rk">{i + 1}</span>
            <span className="avatar" aria-hidden>{r.callsign.slice(0, 2)}</span>
            <span className="nm">
              {r.callsign}
              {r.isMe && <small>Toi</small>}
            </span>
            <span className="sc">
              {m === 'steps' ? `${Math.round(r.weekSteps / 1000)}k` : m === 'streak' ? <>{r.streak}<span style={{ fontSize: 13 }}> j</span></> : <>{r.regularity}<span style={{ fontSize: 13 }}> %</span></>}
            </span>
          </li>
        ))}
      </ol>
      <p className="w-sub" style={{ margin: '8px 0 0' }}>{m === 'steps' ? 'Pas sur 7 jours' : m === 'streak' ? 'Série de jours actifs' : 'Jours actifs sur 4 semaines'} · données sport uniquement</p>
    </section>
  );
}

