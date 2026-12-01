import { LogOut, Pencil, ShieldCheck } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { AccessLogEntry, DrinkPreset } from '@gix/core';
import { BottomNav, type Tab } from '../components/BottomNav';
import { DrinkIcon, fmtVolume } from '../components/DrinkIcon';
import type { Api, AuditRow } from '../lib/api';
import { setThemeColor, timeAgo } from '../lib/ui';
import { DrinkSheet } from '../widgets/DrinkSheet';

/** Profil : mes boissons, mes actions, ce que le staff a consulté ou modifié, partage des données. */
export function Profile({ api, opId, rev, onTab, onLogout }: { api: Api; opId: string; rev: number; onTab: (t: Tab) => void; onLogout: () => void }) {
  const [tab, setTab] = useState<'mine' | 'staff'>('mine');
  const [mine, setMine] = useState<AuditRow[]>([]);
  const [staff, setStaff] = useState<AuditRow[]>([]);
  const [access, setAccess] = useState<AccessLogEntry[]>([]);
  const [drinks, setDrinks] = useState<DrinkPreset[]>([]);
  const [editDrinks, setEditDrinks] = useState(false);
  const [local, setLocal] = useState(0);

  useEffect(() => {
    setThemeColor('#F5F7F5');
    api.myAudit().then(setMine);
    api.operatorAudit(opId).then((rows) => setStaff(rows.filter((r) => r.actorId !== opId)));
    api.accessLog(opId).then(setAccess);
    api.dashboard(opId).then((d) => setDrinks(d.drinks));
  }, [api, opId, rev, local]);

  return (
    <div className="screen sub">
      <main className="page">
        <h1 className="screen-title">Profil</h1>

        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <strong className="card-title">Mes boissons</strong>
            <button className="btn sm secondary" onClick={() => setEditDrinks(true)}><Pencil size={15} aria-hidden /> Modifier</button>
          </div>
          <ul className="audit">
            {drinks.map((d) => (
              <li key={d.id} style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
                <DrinkIcon icon={d.icon} size={18} />
                <span style={{ flex: 1 }}>{d.label}{d.electrolytes && !/lectrolyte/i.test(d.label) ? ' · électrolytes' : ''}</span>
                <strong>{fmtVolume(d.ml)}</strong>
              </li>
            ))}
          </ul>
        </div>

        <div className="card">
          <div className="tabs" role="tablist">
            <button role="tab" aria-selected={tab === 'mine'} className={tab === 'mine' ? 'on' : ''} onClick={() => setTab('mine')}>Mes actions</button>
            <button role="tab" aria-selected={tab === 'staff'} className={tab === 'staff' ? 'on' : ''} onClick={() => setTab('staff')}>Le staff et mes données</button>
          </div>
          {tab === 'mine' ? (
            mine.length ? (
              <ul className="audit">
                {mine.map((a) => (
                  <li key={a.id}>
                    {a.summary}
                    <small>{timeAgo(a.at)}</small>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="w-sub">Tes ajouts et corrections apparaîtront ici.</p>
            )
          ) : (
            <>
              <p className="w-sub" style={{ marginTop: 0 }}>Ce que le staff santé a ajouté ou modifié, puis ce qu'il a consulté.</p>
              <ul className="audit">
                {staff.map((a) => (
                  <li key={a.id}>
                    {a.summary}
                    <small>{a.actorName} · {timeAgo(a.at)}</small>
                  </li>
                ))}
                {access.slice(0, 20).map((l) => (
                  <li key={l.id}>
                    {l.action}
                    <small>Consultation · {timeAgo(l.at)}</small>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>

        <div className="card">
          <strong className="card-title" style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <ShieldCheck size={16} aria-hidden /> Partage avec le staff santé
          </strong>
          <p className="muted" style={{ fontSize: 14, lineHeight: 1.5 }}>
            Tes données sont partagées avec ton médecin référent, avec ton accord. Chaque consultation et chaque modification est visible ici. Tu peux retirer ton accord à tout moment.
          </p>
        </div>

        <button className="btn secondary" style={{ width: '100%' }} onClick={onLogout}>
          <LogOut size={16} aria-hidden /> Changer de profil (démo)
        </button>
      </main>
      <div className="dock">
        <div className="dock-inner">
          <BottomNav tab="profile" onTab={onTab} />
        </div>
      </div>
      <DrinkSheet
        open={editDrinks}
        drinks={drinks}
        onClose={() => setEditDrinks(false)}
        onDrink={async (d) => {
          await api.command(opId, { type: 'drink.add', presetId: d.id });
          setEditDrinks(false);
          setLocal((x) => x + 1);
        }}
        onSavePresets={async (presets) => {
          await api.command(opId, { type: 'drinks.setPresets', presets });
          setLocal((x) => x + 1);
        }}
      />
    </div>
  );
}
