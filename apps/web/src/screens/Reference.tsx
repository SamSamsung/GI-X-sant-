/**
 * Référentiel capteurs (Doc) : choisir le modèle de référence et régler, modèle par modèle, les facteurs
 * qui rendent toutes les mesures comparables. Exemple : modèle B mesure 20 % de sommeil en moins
 * (B = 0,8 × A) → correction ×1,25. Les changements s'appliquent aussi à l'historique.
 */
import { Minus, Plus, RefreshCw, Star } from 'lucide-react';
import { useEffect, useState } from 'react';
import { fmtFactor, type Factor, type NormMetric } from '@gix/core';
import type { Api, NormalizationView } from '../lib/api';

const SOURCE: Record<string, string> = { manual: 'Saisi (étude interne)', learned: 'Appris sur les données', default: 'A priori marque', reference: 'Référence' };

export function Reference({ api, rev, onChanged }: { api: Api; rev: number; onChanged: () => void }) {
  const [v, setV] = useState<NormalizationView | null>(null);
  const [msg, setMsg] = useState('');
  const [local, setLocal] = useState(0);
  useEffect(() => {
    api.normalization().then(setV);
  }, [api, rev, local]);
  if (!v) return <span className="spinner" aria-label="Chargement" />;
  const run = async (cmd: Parameters<Api['orgCommand']>[0], ok: string) => {
    try {
      await api.orgCommand(cmd);
      setMsg(ok);
      setLocal((x) => x + 1);
      onChanged();
    } catch (e) {
      setMsg((e as Error).message);
    }
  };
  const factorOf = (m: NormalizationView['models'][number], metric: NormMetric): Factor | undefined => m.entry?.factors[metric] ?? (m.brandDefaults as Partial<Record<NormMetric, Factor>>)[metric];

  return (
    <>
      <div className="card">
        <strong className="card-title">Principe</strong>
        <p className="muted" style={{ fontSize: 14, lineHeight: 1.55 }}>
          Toutes les mesures sont exprimées <strong>comme si elles venaient du modèle de référence</strong>. Pour chaque autre modèle : valeur convertie = valeur mesurée × facteur. Si un modèle mesure 20 % de sommeil en moins (0,8 × la référence), le facteur est <strong>× 1,25 (+25 %)</strong> : 0,8 × 1,25 = 1. Avec +20 %, on resterait 4 % en dessous.
        </p>
        <p className="muted" style={{ fontSize: 14, lineHeight: 1.55 }}>
          Ordre de priorité : facteurs personnels appris pendant la calibration (7 jours) → facteurs du modèle ci-dessous → a priori de la marque. Les données brutes ne sont jamais modifiées : un changement ici recalcule aussi l'historique.
        </p>
        <button className="btn sm secondary" onClick={() => run({ type: 'norm.learn' }, 'Facteurs recalculés sur les nuits portées en même temps qu’un modèle de référence.')}>
          <RefreshCw size={14} aria-hidden /> Recalculer sur la cohorte
        </button>
      </div>
      {msg && <p className="note" role="status" style={{ background: 'var(--primary-soft)', borderColor: 'var(--primary)' }}>{msg}</p>}

      <div className="doc-grid">
        {v.models
          .sort((a, b) => Number(b.isReference) - Number(a.isReference))
          .map((m) => (
            <div className="card" key={m.model}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                <strong className="card-title">{m.model}</strong>
                {m.isReference ? (
                  <span className="lvl ok"><Star size={12} aria-hidden /> Référence</span>
                ) : (
                  <button className="btn sm secondary" onClick={() => run({ type: 'norm.setReference', model: m.model }, `${m.model} devient la référence.`)}>Prendre comme référence</button>
                )}
              </div>
              <p className="w-sub">
                {m.operators} opérateur{m.operators > 1 ? 's' : ''} · {m.isReference ? 'aucune correction' : m.entry ? `${SOURCE[m.entry.source]}${m.entry.pairs ? ` (${m.entry.pairs} paires)` : ''}` : 'Pas encore de données communes avec la référence'}
              </p>
              {!m.isReference && (
                <ul className="audit">
                  {v.metrics.map((mt) => {
                    const f = factorOf(m, mt.id);
                    const val = f ?? { scale: 1, offset: 0 };
                    const step = mt.kind === 'offset' ? { scale: 0, offset: 1 } : { scale: 0.01, offset: 0 };
                    return (
                      <li key={mt.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                        <span>
                          {mt.label}
                          <small>{f ? (mt.kind === 'offset' ? `${fmtFactor(f, 'offset')} bpm` : `× ${f.scale.toFixed(2).replace('.', ',')} (${fmtFactor(f, 'ratio')})`) : 'aucune correction'}</small>
                        </span>
                        <span className="stepper" role="group" aria-label={`${mt.label} ${m.model}`}>
                          <button type="button" aria-label="Diminuer" onClick={() => run({ type: 'norm.setFactor', model: m.model, metric: mt.id, factor: { scale: val.scale - step.scale, offset: val.offset - step.offset } }, `${m.model} · ${mt.label} ajusté.`)}>
                            <Minus size={14} aria-hidden />
                          </button>
                          <span className="stepper-val">{mt.kind === 'offset' ? fmtFactor(val, 'offset') : fmtFactor(val, 'ratio')}</span>
                          <button type="button" aria-label="Augmenter" onClick={() => run({ type: 'norm.setFactor', model: m.model, metric: mt.id, factor: { scale: val.scale + step.scale, offset: val.offset + step.offset } }, `${m.model} · ${mt.label} ajusté.`)}>
                            <Plus size={14} aria-hidden />
                          </button>
                        </span>
                      </li>
                    );
                  })}
                </ul>
              )}
              {m.entry?.source === 'manual' && (
                <button className="btn sm secondary" onClick={() => run({ type: 'norm.resetModel', model: m.model }, `${m.model} : retour aux facteurs appris.`)}>Revenir aux facteurs appris</button>
              )}
            </div>
          ))}
      </div>
    </>
  );
}
