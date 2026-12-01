import { Moon } from 'lucide-react';
import type { DashboardDTO, SleepStage } from '@gix/core';
import { Source } from '../components/Source';
import { C } from '../lib/theme';
import { fmtHm, fmtTime } from '../lib/ui';

const LANES: Array<{ stage: SleepStage; label: string; opacity: number }> = [
  { stage: 'awake', label: 'Éveil', opacity: 0.35 },
  { stage: 'rem', label: 'Paradoxal', opacity: 0.6 },
  { stage: 'light', label: 'Léger', opacity: 0.8 },
  { stage: 'deep', label: 'Profond', opacity: 1 },
];

/** Hypnogramme : une ligne par phase, l'identité de la phase est portée par sa position et son libellé. */
export function SleepWidget({ d }: { d: DashboardDTO }) {
  const s = d.sleep;
  if (!s) {
    return (
      <section className="widget" aria-label="Sommeil">
        <div className="w-head">
          <span className="w-title">
            <Moon size={18} aria-hidden /> Sommeil
          </span>
        </div>
        <div className="num" style={{ fontSize: 40, fontWeight: 600 }}>—</div>
        <p className="w-sub" style={{ margin: 0 }}>La nuit dernière n'est pas encore arrivée. Elle se remplira toute seule à la prochaine synchro de ta montre.</p>
      </section>
    );
  }
  const t0 = new Date(s.session.start).getTime();
  const t1 = new Date(s.session.end).getTime();
  const W = 320;
  const laneH = 22;
  const H = laneH * 4;
  const x = (iso: string) => ((new Date(iso).getTime() - t0) / (t1 - t0)) * W;
  const laneY = (st: SleepStage) => LANES.findIndex((l) => l.stage === st) * laneH;
  const tot = s.session.totals;
  const path = s.segments
    .map((seg, i) => {
      const y = laneY(seg.stage) + laneH / 2;
      return `${i ? 'L' : 'M'}${x(seg.start).toFixed(1)},${y} L${x(seg.end).toFixed(1)},${y}`;
    })
    .join(' ');

  return (
    <section className="widget" aria-label="Sommeil de la nuit">
      <div className="w-head">
        <span className="w-title">
          <Moon size={18} aria-hidden /> Sommeil
        </span>
        <span className="w-sub" style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
          <Source origin={s.origin} /> {fmtTime(s.session.start)} → {fmtTime(s.session.end)}
        </span>
      </div>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 14, marginBottom: 10 }}>
        <span className="num" style={{ fontSize: 32, fontWeight: 600, lineHeight: 1 }}>{fmtHm(s.asleepMin)}</span>
        <span className="w-sub">
          score <strong className="num" style={{ fontSize: 20, color: C.ink }}>{s.score ?? '—'}</strong>
          {s.provisional && <span className="prov" style={{ marginLeft: 6 }}>Provisoire</span>}
        </span>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '64px 1fr', gap: 6 }}>
        <div style={{ display: 'grid', gridTemplateRows: `repeat(4, ${laneH}px)` }}>
          {LANES.map((l) => (
            <span key={l.stage} className="w-sub" style={{ alignSelf: 'center', color: C.ink2 }}>{l.label}</span>
          ))}
        </div>
        <svg viewBox={`0 0 ${W} ${H}`} width="100%" height={H} preserveAspectRatio="none" role="img" aria-label={`Hypnogramme : profond ${tot.deep} min, paradoxal ${tot.rem} min, léger ${tot.light} min, éveil ${tot.awake} min`}>
          {LANES.map((l, i) => (
            <rect key={l.stage} x={0} y={i * laneH + 2} width={W} height={laneH - 4} rx={4} fill={C.ink} fillOpacity={0.04} />
          ))}
          <path d={path} fill="none" stroke={C.ink} strokeOpacity={0.3} strokeWidth={1} vectorEffect="non-scaling-stroke" />
          {s.segments.map((seg, i) => {
            const lane = LANES.find((l) => l.stage === seg.stage)!;
            return <rect key={i} x={x(seg.start)} y={laneY(seg.stage) + 4} width={Math.max(1.5, x(seg.end) - x(seg.start))} height={laneH - 8} rx={3} fill={lane.stage === 'deep' ? C.primary : C.ink} fillOpacity={lane.opacity} />;
          })}
        </svg>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 6, marginTop: 12 }}>
        {[
          ['Profond', tot.deep],
          ['Paradoxal', tot.rem],
          ['Léger', tot.light],
          ['Éveil', tot.awake],
        ].map(([l, v]) => (
          <div key={l as string}>
            <div className="num" style={{ fontSize: 16, fontWeight: 600 }}>{fmtHm(v as number).replace(' h ', 'h')}</div>
            <div className="w-sub">{l}</div>
          </div>
        ))}
      </div>
    </section>
  );
}
