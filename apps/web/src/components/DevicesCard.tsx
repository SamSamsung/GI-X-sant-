/** Mes appareils : capteurs portés, calibration, conversion au référentiel, source retenue par catégorie. */
import { Circle, Plus, RefreshCw, Smartphone, Trash2, Watch } from 'lucide-react';
import { useEffect, useState } from 'react';
import { CATEGORY_LABELS, fmtFactor, type ProviderId, type SourceCategory } from '@gix/core';
import type { Api, DevicesView } from '../lib/api';
import { timeAgo } from '../lib/ui';
import { syncLinked, useSyncState } from '../lib/sync';
import { Sheet } from './Sheet';

export const BRANDS: Array<{ id: ProviderId; label: string; hint: string }> = [
  { id: 'garmin', label: 'Garmin', hint: 'Montre · Garmin Connect' },
  { id: 'apple_health', label: 'Apple Watch', hint: 'Montre · Apple Santé (app compagnon iOS)' },
  { id: 'oura', label: 'Oura Ring', hint: 'Bague · sommeil, VFC, température' },
  { id: 'whoop', label: 'WHOOP', hint: 'Bracelet · récupération, sommeil, effort' },
  { id: 'polar', label: 'Polar', hint: 'Montre · Polar Flow' },
];

const KindIcon = ({ kind }: { kind: string }) => (kind === 'ring' ? <Circle size={18} aria-hidden /> : kind === 'phone' ? <Smartphone size={18} aria-hidden /> : <Watch size={18} aria-hidden />);

export function DevicesCard({ api, opId, rev, onChanged }: { api: Api; opId: string; rev: number; onChanged: () => void }) {
  const [v, setV] = useState<DevicesView | null>(null);
  const [adding, setAdding] = useState(false);
  const [local, setLocal] = useState(0);
  const sync = useSyncState(opId);
  const [err, setErr] = useState('');
  useEffect(() => {
    api.devices(opId).then(setV);
  }, [api, opId, rev, local]);
  if (!v) return null;
  /** Accès entreprise : redirection vers l'autorisation Garmin (retour automatique dans l'app). */
  const connectGarmin = async () => {
    try {
      location.href = await api.garminConnect(opId);
    } catch (e) {
      setErr((e as Error).message);
    }
  };
  const disconnectGarmin = async () => {
    if (!confirm('Déconnecter ta montre Garmin ? Garmin arrêtera d’envoyer tes données ; ton historique reste dans l’app.')) return;
    try {
      await api.garminDisconnect(opId);
      setLocal((x) => x + 1);
      onChanged();
    } catch (e) {
      setErr((e as Error).message);
    }
  };
  const syncNow = async () => {
    await syncLinked(api, opId, true);
    setLocal((x) => x + 1);
    onChanged();
  };
  const run = async (cmd: Parameters<Api['command']>[1]) => {
    await api.command(opId, cmd);
    setLocal((x) => x + 1);
    onChanged();
  };
  const active = v.devices.filter((d) => d.active);
  const retired = v.devices.filter((d) => !d.active);

  return (
    <div className="card">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <strong className="card-title" style={{ display: 'flex', gap: 8, alignItems: 'center' }}><Watch size={16} aria-hidden /> Mes appareils</strong>
        <button className="btn sm secondary" onClick={() => setAdding(true)}><Plus size={15} aria-hidden /> Ajouter</button>
      </div>
      <p className="w-sub">Toutes les valeurs sont converties au modèle de référence ({v.referenceModel}) pour rester comparables, quel que soit l'appareil.</p>

      {active.map((d) => (
        <div key={d.id} className="card-soft" style={{ marginBottom: 8 }}>
          <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
            <span className="exo-anim" style={{ width: 40, height: 40 }}><KindIcon kind={d.kind} /></span>
            <div style={{ flex: 1, minWidth: 0 }}>
              <strong style={{ fontSize: 14 }}>{d.model}</strong>
              <div className="w-sub">
                {d.link && sync.running ? 'Synchronisation…' : d.lastSyncAt ? `Synchro ${timeAgo(d.lastSyncAt)}` : 'En attente de synchro'}
                {d.link === 'garmin_personal' ? ' · connexion Garmin Connect réelle' : d.link === 'garmin_health' ? ' · Garmin connecté (envoi automatique)' : ''}
                {d.calibration?.inProgress ? ` · calibration ${d.calibration.day}/${d.calibration.total}` : d.isReference ? ' · modèle de référence' : d.personal ? ` · calibré (${d.personal.method === 'overlap' ? `${d.personal.pairs} nuits en commun` : 'ligne de base'})` : ''}
              </div>
            </div>
          </div>
          {d.roles.length > 0 && <div className="chips-row" style={{ marginTop: 8 }}>{d.roles.map((r) => <span key={r} className="edited">{r}</span>)}</div>}
          {!d.isReference && d.factors.length > 0 && (
            <p className="w-sub" style={{ margin: '8px 0 0' }}>
              Corrections : {d.factors.map((f) => `${f.label} ${fmtFactor(f.factor, f.kind)}`).join(' · ')}
            </p>
          )}
          {d.link === 'garmin_personal' && sync.error && <p className="w-sub" role="alert" style={{ margin: '8px 0 0', color: '#a5352e' }}>Synchro impossible : {sync.error}</p>}
          {d.link === 'garmin_personal' && !sync.error && sync.last && (
            <p className="w-sub" style={{ margin: '8px 0 0' }}>
              Reçu : {sync.last.days} jour{sync.last.days > 1 ? 's' : ''} d'activité · {sync.last.sleeps} nuit{sync.last.sleeps > 1 ? 's' : ''} · {sync.last.activities} séance{sync.last.activities > 1 ? 's' : ''}
            </p>
          )}
          <div className="add-row" style={{ margin: '8px 0 0' }}>
            {d.link === 'garmin_personal' && <button className="btn sm" disabled={sync.running} onClick={syncNow}><RefreshCw size={14} aria-hidden className={sync.running ? 'spin' : undefined} /> {sync.running ? 'Synchro…' : 'Synchroniser'}</button>}
            {!d.isReference && <button className="btn sm secondary" onClick={() => run({ type: 'device.recalibrate', id: d.id })}><RefreshCw size={14} aria-hidden /> Recalibrer</button>}
            {d.link === 'garmin_health'
              ? <button className="btn sm danger" onClick={disconnectGarmin}><Trash2 size={14} aria-hidden /> Déconnecter</button>
              : <button className="btn sm danger" onClick={() => run({ type: 'device.remove', id: d.id })}><Trash2 size={14} aria-hidden /> Retirer</button>}
          </div>
        </div>
      ))}
      {!active.length && <p className="w-sub">Aucun appareil connecté.</p>}
      {err && <p className="w-sub" role="alert" style={{ color: '#a5352e' }}>{err}</p>}
      {retired.length > 0 && <p className="w-sub">Anciens appareils (historique conservé) : {retired.map((d) => d.model).join(', ')}</p>}

      {active.length > 1 && (
        <>
          <strong style={{ display: 'block', margin: '12px 0 6px', fontSize: 14 }}>Source utilisée par catégorie</strong>
          <p className="w-sub" style={{ marginTop: 0 }}>Automatique : bague puis bracelet puis montre pour le sommeil et le cœur, montre d'abord pour les pas. Les séances vues par plusieurs appareils sont fusionnées.</p>
          {(Object.keys(CATEGORY_LABELS) as SourceCategory[]).map((c) => (
            <div key={c} style={{ marginBottom: 8 }}>
              <div className="w-sub" style={{ fontWeight: 600 }}>{CATEGORY_LABELS[c]}</div>
              <div className="chips-row">
                <button className={`chip-btn ${v.sources[c] === 'auto' ? 'on' : ''}`} onClick={() => run({ type: 'sources.set', category: c, source: 'auto' })}>Automatique</button>
                {active.map((d) => (
                  <button key={d.id} className={`chip-btn ${v.sources[c] === d.id ? 'on' : ''}`} onClick={() => run({ type: 'sources.set', category: c, source: d.id })}>{d.model}</button>
                ))}
              </div>
            </div>
          ))}
        </>
      )}

      <Sheet open={adding} onClose={() => setAdding(false)} label="Ajouter un appareil">
        <h2>Ajouter un appareil</h2>
        <p className="lead">7 jours de calibration démarrent : si tu portes l'ancien en même temps, la conversion est apprise nuit par nuit. {api.garminEnterprise ? 'Garmin : tu te connectes sur le site de Garmin et tu choisis ce que tu partages. Les autres marques restent simulées.' : 'Connexion simulée dans ce prototype, en attendant les accès officiels des marques.'}</p>
        <div style={{ display: 'grid', gap: 6 }}>
          {BRANDS.map((b) => (
            <button key={b.id} className="hist-row" onClick={async () => { if (b.id === 'garmin' && api.garminEnterprise) return connectGarmin(); await run({ type: 'device.pair', provider: b.id }); setAdding(false); }}>
              <span>
                <span className="t">{b.label}</span>
                <span className="s">{b.hint}</span>
              </span>
              <Plus size={16} aria-hidden />
            </button>
          ))}
        </div>
      </Sheet>
    </div>
  );
}
