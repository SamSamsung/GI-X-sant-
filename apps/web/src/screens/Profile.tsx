import { Bell, Download, LogOut, Pencil, ShieldCheck, Target, Trash2, User } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { computeTargets, GOALS, toISODate, type AccessLogEntry, type Goal, type PersonalInfo } from '@gix/core';
import { BottomNav, type Tab } from '../components/BottomNav';
import { DevicesCard } from '../components/DevicesCard';
import { DrinkIcon, fmtVolume } from '../components/DrinkIcon';
import { Stepper, Toggle } from '../components/Form';
import { GoalPicker, PersonalForm, TargetsCard } from '../components/ProfileForms';
import { Sheet } from '../components/Sheet';
import type { Api, AuditRow, ProfileView } from '../lib/api';
import { setThemeColor, timeAgo } from '../lib/ui';
import { DrinkSheet } from '../widgets/DrinkSheet';
import { NewBadge, useUnread } from '../lib/unread';
import { isNew } from '@gix/core';

type GoalInput = Pick<Goal, 'type' | 'pace' | 'targetWeightKg'>;

/** Profil : mon compte, mon objectif (cibles calculées), boissons, rappels, partage, mes données, journaux. */
export function Profile({ api, opId, rev, onTab, onLogout, onChanged }: { api: Api; opId: string; rev: number; onTab: (t: Tab) => void; onLogout: () => void; onChanged: () => void }) {
  const [view, setView] = useState<ProfileView | null>(null);
  const [tab, setTab] = useState<'mine' | 'staff'>('mine');
  const [autoTab, setAutoTab] = useState(false);
  const [mine, setMine] = useState<AuditRow[]>([]);
  const [staff, setStaff] = useState<AuditRow[]>([]);
  const [access, setAccess] = useState<AccessLogEntry[]>([]);
  const [editDrinks, setEditDrinks] = useState(false);
  const [editAccount, setEditAccount] = useState<PersonalInfo | null>(null);
  const [editGoal, setEditGoal] = useState<GoalInput | null>(null);
  const [confirmErase, setConfirmErase] = useState(false);
  const [msg, setMsg] = useState('');
  const [notifPerm, setNotifPerm] = useState<string>(() => (typeof Notification !== 'undefined' ? Notification.permission : 'unsupported'));
  const [local, setLocal] = useState(0);
  const unread = useUnread();
  const freshStaff = staff.filter((a) => isNew(a.at, { role: a.actorRole, userId: a.actorId }, opId, unread.since.profile)).length;
  const refresh = () => {
    setLocal((x) => x + 1);
    onChanged();
  };

  useEffect(() => {
    setThemeColor('#F5F7F5');
    api.profile(opId).then(setView);
    api.myAudit().then(setMine);
    api.operatorAudit(opId).then((rows) => setStaff(rows.filter((r) => r.actorId !== opId)));
    api.accessLog(opId).then(setAccess);
  }, [api, opId, rev, local]);

  // Aperçu en direct des cibles pendant l'édition (même formule que le serveur)
  const preview = useMemo(() => {
    if (!view) return null;
    const personal = editAccount ?? view.profile.personal;
    const goal = editGoal ?? view.profile.goal;
    return computeTargets(personal, goal, [], toISODate(new Date()), { kcal: view.plan.breakdown.trainingKcal, source: view.plan.breakdown.trainingSource });
  }, [view, editAccount, editGoal]);

  // S'il y a du nouveau côté staff, on ouvre directement cet onglet du journal
  useEffect(() => {
    if (!autoTab && freshStaff > 0) {
      setTab('staff');
      setAutoTab(true);
    }
  }, [autoTab, freshStaff]);

  if (!view || !preview) return <div className="screen sub" />;
  const p = view.profile;
  const save = async (cmd: Parameters<Api['command']>[1], ok: string) => {
    try {
      await api.command(opId, cmd);
      setMsg(ok);
      refresh();
      return true;
    } catch (e) {
      setMsg((e as Error).message);
      return false;
    }
  };
  const exportData = async () => {
    const data = await api.exportData(opId);
    const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `mes-donnees-${toISODate(new Date())}.json`;
    a.click();
    setMsg('Export prêt : fichier JSON avec toutes tes données.');
  };

  return (
    <div className="screen sub">
      <main className="page">
        <h1 className="screen-title">Profil</h1>
        {msg && <p className="note" role="status" style={{ background: 'var(--primary-soft)', borderColor: 'var(--primary)' }}>{msg}</p>}

        {/* Mon compte */}
        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <strong className="card-title" style={{ display: 'flex', gap: 8, alignItems: 'center' }}><User size={16} aria-hidden /> Mon compte</strong>
            <button className="btn sm secondary" onClick={() => setEditAccount({ ...p.personal })}><Pencil size={15} aria-hidden /> Modifier</button>
          </div>
          <ul className="audit">
            <li>{view.user.firstName} {view.user.lastName}<small>{p.personal.sex === 'M' ? 'Homme' : 'Femme'} · {view.plan.breakdown.age} ans</small></li>
            <li>{p.personal.heightCm} cm · {p.personal.weightKg.toString().replace('.', ',')} kg{p.personal.bodyFatPct !== undefined ? ` · ${p.personal.bodyFatPct.toString().replace('.', ',')} % de masse grasse` : ''}<small>IMC {view.plan.breakdown.bmi.toString().replace('.', ',')}</small></li>
            <li>{p.personal.sessionsPerWeek} séances / semaine<small>Activité hors entraînement : {({ sedentary: 'sédentaire', light: 'peu actif', active: 'actif', very_active: 'très actif' } as const)[p.personal.activityLevel]}</small></li>
          </ul>
        </div>

        {/* Mon objectif */}
        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <strong className="card-title" style={{ display: 'flex', gap: 8, alignItems: 'center' }}><Target size={16} aria-hidden /> Mon objectif</strong>
            <button className="btn sm secondary" onClick={() => setEditGoal({ type: p.goal.type, pace: p.goal.pace, targetWeightKg: p.goal.targetWeightKg })}><Pencil size={15} aria-hidden /> Changer</button>
          </div>
          <p style={{ margin: '8px 0 0', fontWeight: 600 }}>{GOALS[p.goal.type].label}{p.goal.type !== 'maintien' && p.goal.type !== 'reprise' ? ` · rythme ${p.goal.pace}` : ''}</p>
          <p className="w-sub" style={{ margin: '2px 0 0' }}>Depuis le {new Date(`${p.goal.since}T12:00:00`).toLocaleDateString('fr-FR')} · tes notes Nutrition, Sommeil et Forme s'appuient sur ces cibles.</p>
          <TargetsCard plan={view.plan} weightKg={p.personal.weightKg} goal={p.goal} />
        </div>

        <DevicesCard api={api} opId={opId} rev={rev + local} onChanged={refresh} />

        {/* Boissons */}
        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <strong className="card-title">Mes boissons</strong>
            <button className="btn sm secondary" onClick={() => setEditDrinks(true)}><Pencil size={15} aria-hidden /> Modifier</button>
          </div>
          <ul className="audit">
            {p.drinks.map((d) => (
              <li key={d.id} style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
                <DrinkIcon icon={d.icon} size={18} />
                <span style={{ flex: 1 }}>{d.label}{d.electrolytes && !/lectrolyte/i.test(d.label) ? ' · électrolytes' : ''}</span>
                <strong>{fmtVolume(d.ml)}</strong>
              </li>
            ))}
          </ul>
        </div>

        {/* Rappels */}
        <div className="card">
          <strong className="card-title" style={{ display: 'flex', gap: 8, alignItems: 'center' }}><Bell size={16} aria-hidden /> Rappels</strong>
          <p className="w-sub">Ressenti après séance, Récup du jour, rendez-vous (veille et 1 h avant), boisson par forte chaleur, photo du déjeuner, montre muette depuis 48 h. Jamais la nuit.</p>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <span style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 14 }}>
              Activés <Toggle on={p.notifications.enabled} label="Rappels activés" onChange={(enabled) => save({ type: 'notifications.update', enabled, maxPerDay: p.notifications.maxPerDay }, enabled ? 'Rappels activés.' : 'Rappels désactivés.')} />
            </span>
            <Stepper label="Rappels par jour au maximum" value={p.notifications.maxPerDay} step={1} min={1} max={6} unit="/ jour max" onChange={(maxPerDay) => save({ type: 'notifications.update', enabled: p.notifications.enabled, maxPerDay }, `Au plus ${maxPerDay} rappel${maxPerDay > 1 ? 's' : ''} par jour.`)} />
          </div>
          {notifPerm !== 'unsupported' && notifPerm !== 'granted' && (
            <button
              className="btn sm secondary"
              style={{ marginTop: 10 }}
              onClick={async () => {
                const r = await Notification.requestPermission();
                setNotifPerm(r);
              }}
            >
              Recevoir aussi les notifications du téléphone
            </button>
          )}
          {notifPerm === 'granted' && <p className="w-sub">Notifications du téléphone autorisées.</p>}
        </div>

        {/* Journaux */}
        <div className="card">
          <div className="tabs" role="tablist">
            <button role="tab" aria-selected={tab === 'mine'} className={tab === 'mine' ? 'on' : ''} onClick={() => setTab('mine')}>Mes actions</button>
            <button role="tab" aria-selected={tab === 'staff'} className={tab === 'staff' ? 'on' : ''} onClick={() => setTab('staff')}>Le staff et mes données {freshStaff > 0 && <span className="new-badge">{freshStaff}</span>}</button>
          </div>
          {tab === 'mine' ? (
            mine.length ? (
              <ul className="audit">
                {mine.slice(0, 40).map((a) => (
                  <li key={a.id}>{a.summary}<small>{timeAgo(a.at)}</small></li>
                ))}
              </ul>
            ) : (
              <p className="w-sub">Tes ajouts et corrections apparaîtront ici.</p>
            )
          ) : (
            <ul className="audit">
              {staff.map((a) => (
                <li key={a.id}>{a.summary} <NewBadge area="profile" at={a.at} by={{ role: a.actorRole, userId: a.actorId }} /><small>{a.actorName} · {timeAgo(a.at)}</small></li>
              ))}
              {access.slice(0, 20).map((l) => (
                <li key={l.id}>{l.action}<small>Consultation · {timeAgo(l.at)}</small></li>
              ))}
              {!staff.length && !access.length && <li className="w-sub">Aucune consultation pour l'instant.</li>}
            </ul>
          )}
        </div>

        {/* Partage */}
        <div className="card">
          <strong className="card-title" style={{ display: 'flex', gap: 8, alignItems: 'center' }}><ShieldCheck size={16} aria-hidden /> Partage avec le staff santé</strong>
          <p className="muted" style={{ fontSize: 14, lineHeight: 1.5 }}>
            {view.consent ? `Partagé avec ton médecin référent depuis le ${new Date(view.consent.grantedAt).toLocaleDateString('fr-FR')}.` : 'Tes données ne sont pas partagées : le staff ne voit rien.'} Chaque consultation et chaque modification apparaît ci-dessus.
          </p>
          {view.consent ? (
            <button className="btn sm danger" onClick={() => save({ type: 'consent.revoke' }, 'Partage retiré : le staff n’a plus accès à tes données.')}>Retirer mon accord</button>
          ) : (
            <button className="btn sm primary-fill" onClick={() => save({ type: 'consent.grant' }, 'Partage accordé.')}>Partager avec mon médecin</button>
          )}
        </div>

        {/* Mes données */}
        <div className="card">
          <strong className="card-title">Mes données</strong>
          <div className="add-row" style={{ marginTop: 10 }}>
            <button className="btn sm secondary" onClick={exportData}><Download size={15} aria-hidden /> Exporter (JSON)</button>
            <button className="btn sm danger" onClick={() => setConfirmErase(true)}><Trash2 size={15} aria-hidden /> Tout supprimer</button>
          </div>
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

      <Sheet open={!!editAccount} onClose={() => setEditAccount(null)} label="Mon compte">
        {editAccount && (
          <>
            <h2>Mon compte</h2>
            <p className="lead">Ces informations servent uniquement à calculer tes besoins.</p>
            <PersonalForm value={editAccount} onChange={setEditAccount} />
            <p className="w-sub">Aperçu : {preview.targets.kcal} kcal · {preview.targets.proteinG} g de protéines · sommeil {Math.floor(preview.targets.sleepMin / 60)} h {String(preview.targets.sleepMin % 60).padStart(2, '0')}</p>
            <button className="btn primary" onClick={async () => (await save({ type: 'profile.update', personal: editAccount }, 'Compte mis à jour, cibles recalculées.')) && setEditAccount(null)}>Enregistrer</button>
          </>
        )}
      </Sheet>

      <Sheet open={!!editGoal} onClose={() => setEditGoal(null)} label="Mon objectif">
        {editGoal && (
          <>
            <h2>Mon objectif</h2>
            <p className="lead">Tes apports, ton sommeil et ton nombre de pas sont recalculés en direct.</p>
            <GoalPicker value={editGoal} onChange={setEditGoal} weightKg={p.personal.weightKg} />
            <TargetsCard plan={preview} weightKg={p.personal.weightKg} goal={editGoal} />
            <button className="btn primary" style={{ marginTop: 12 }} onClick={async () => (await save({ type: 'profile.update', goal: editGoal }, `Objectif : ${GOALS[editGoal.type].label}. Cibles recalculées.`)) && setEditGoal(null)}>Valider cet objectif</button>
          </>
        )}
      </Sheet>

      <Sheet open={confirmErase} onClose={() => setConfirmErase(false)} label="Supprimer mes données">
        <h2>Tout supprimer ?</h2>
        <p className="lead">Sommeil, séances, repas, boissons, douleurs, Récupération, calendrier, appareils et partage seront effacés. Tu repartiras de l'inscription. Pense à exporter avant si tu veux garder une copie.</p>
        <button className="btn danger" style={{ width: '100%', marginBottom: 10 }} onClick={async () => { if (await save({ type: 'data.erase' }, 'Données supprimées.')) { setConfirmErase(false); onChanged(); } }}>
          Oui, tout supprimer
        </button>
        <button className="btn secondary" style={{ width: '100%' }} onClick={() => setConfirmErase(false)}>Annuler</button>
      </Sheet>

      <DrinkSheet
        open={editDrinks}
        drinks={p.drinks}
        onClose={() => setEditDrinks(false)}
        onDrink={async (d) => {
          await api.command(opId, { type: 'drink.add', presetId: d.id });
          setEditDrinks(false);
          refresh();
        }}
        onSavePresets={async (presets) => {
          await api.command(opId, { type: 'drinks.setPresets', presets });
          refresh();
        }}
      />
    </div>
  );
}
