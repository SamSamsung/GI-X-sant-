import { ArrowDownRight, ArrowRight, ArrowUpRight } from 'lucide-react';
import { SCORE_META, type DashboardDTO, type ScoreKey } from '@gix/core';
import { Confidence, CONF_LABEL } from '../components/Confidence';
import { ScoreRing } from '../components/ScoreRing';
import { haptic } from '../lib/ui';

const TrendIcon = ({ dir }: { dir: 'up' | 'down' | 'flat' }) =>
  dir === 'up' ? <ArrowUpRight size={14} strokeWidth={2.6} aria-hidden /> : dir === 'down' ? <ArrowDownRight size={14} strokeWidth={2.6} aria-hidden /> : <ArrowRight size={14} strokeWidth={2.6} aria-hidden />;

const trendWord = { up: 'en hausse', down: 'en baisse', flat: 'stable' };

function Trend({ s }: { s: DashboardDTO['scores'][ScoreKey] }) {
  if (s.value === null) return <span className="ring-trend" style={{ opacity: 0.7 }}>—</span>;
  return (
    <span className="ring-trend" aria-label={`Tendance 7 jours ${trendWord[s.trend.dir]}${s.trend.delta !== null ? ` de ${Math.abs(s.trend.delta)} points` : ''}`}>
      <TrendIcon dir={s.trend.dir} />
      {s.trend.delta !== null && s.trend.dir !== 'flat' ? Math.abs(s.trend.delta) : ''}
    </span>
  );
}

export function ScoresWidget({ d, onOpen }: { d: DashboardDTO; onOpen: (k: ScoreKey) => void }) {
  const hero = d.scores.sante;
  const others: ScoreKey[] = ['forme', 'sommeil', 'douleur', 'nutrition'];
  const open = (k: ScoreKey) => {
    haptic(8);
    onOpen(k);
  };
  const weakest = (['sante', ...others] as ScoreKey[]).map((k) => d.scores[k]).find((s) => s.confidence.level === 'low' || s.confidence.level === 'none');
  return (
    <section className="widget flush" aria-label="Scores du jour">
      <div className="hero">
        <button className="ring-btn" onClick={() => open('sante')} aria-label={`Score Santé ${hero.value ?? 'non disponible'}, ouvrir le détail`}>
          <ScoreRing value={hero.value} size={164} stroke={10} provisional={hero.provisional} label="Santé" />
          <span className="ring-meta" style={{ marginTop: 6 }}>
            <span className="ring-label" style={{ fontSize: 15, fontWeight: 600, color: 'var(--ink)' }}>Santé</span>
            <Trend s={hero} />
            <Confidence level={hero.confidence.level} />
            {hero.provisional && <span className="prov">Provisoire</span>}
          </span>
        </button>
      </div>
      <div className="rings-row">
        {others.map((k, i) => {
          const s = d.scores[k];
          return (
            <button key={k} className="ring-btn" onClick={() => open(k)} aria-label={`Score ${SCORE_META[k].label} ${s.value ?? 'non disponible'}, ouvrir le détail`}>
              <ScoreRing value={s.value} size={68} stroke={5} delay={120 * (i + 1)} provisional={s.provisional} label={SCORE_META[k].label} />
              <span className="ring-label">{SCORE_META[k].label}</span>
              <span className="ring-meta">
                <Trend s={s} />
                {s.provisional ? <span className="prov">Prov.</span> : <Confidence level={s.confidence.level} />}
              </span>
            </button>
          );
        })}
      </div>
      {weakest?.confidence.reason && (
        <p className="reliability">
          Fiabilité {CONF_LABEL[weakest.confidence.level]} · {weakest.confidence.reason}
        </p>
      )}
    </section>
  );
}
