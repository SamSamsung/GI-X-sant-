import { Sparkles } from 'lucide-react';
import { Area, AreaChart, ReferenceArea, ReferenceDot, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { DashboardDTO, MealPin } from '@gix/core';
import { Source } from '../components/Source';
import { C } from '../lib/theme';
import { hourOf } from '../lib/ui';

const fmtH = (h: number) => `${Math.floor(h)}h${h % 1 ? String(Math.round((h % 1) * 60)).padStart(2, '0') : ''}`;
const fmtGL = (v: number) => v.toFixed(2).replace('.', ',');

const HIGH = '#D2574A';
const LOW = '#E8A94A';

/** Verdict de la journée : pastille sobre (point de couleur + mot), conseil court si besoin. */
const STATUS = {
  smooth: { label: 'Stable', dot: C.primary, tip: null },
  waves: { label: 'Variable', dot: LOW, tip: 'Astuce : féculents complets plutôt que raffinés.' },
  spiky: { label: 'Pic élevé', dot: HIGH, tip: 'Astuce : légumes d’abord, puis 10 min de marche.' },
} as const;

/** Repas proches (< 30 min) regroupés en une seule vignette. */
function groupMeals(meals: MealPin[]) {
  const out: Array<{ id: string; x: number; emojis: string[]; label: string }> = [];
  for (const m of [...meals].sort((a, b) => a.at.localeCompare(b.at))) {
    const x = hourOf(m.at);
    const last = out.at(-1);
    if (last && x - last.x < 0.5) {
      last.emojis.push(m.emoji);
      last.label += `, ${m.label}`;
    } else out.push({ id: m.id, x, emojis: [m.emoji], label: m.label });
  }
  return out;
}

function MealTag({ cx, cy, emojis, label }: { cx?: number; cy?: number; emojis: string[]; label: string }) {
  if (cx === undefined || cy === undefined) return <g />;
  const w = 24 + (emojis.length > 1 ? 14 : 0);
  return (
    <g transform={`translate(${cx},${cy})`} aria-label={label}>
      <rect x={-w / 2} y={-12} width={w} height={24} rx={12} fill={C.surface} stroke={C.line} />
      <text x={emojis.length > 1 ? -6 : 0} textAnchor="middle" dominantBaseline="central" fontSize={13} y={1}>
        {emojis[0]}
      </text>
      {emojis.length > 1 && (
        <text x={10} textAnchor="middle" dominantBaseline="central" fontSize={10} fontWeight={600} fill={C.ink3} y={1}>
          +{emojis.length - 1}
        </text>
      )}
    </g>
  );
}

export function GlucoseWidget({ d }: { d: DashboardDTO }) {
  const g = d.glucose;
  const isCgm = g.mode === 'cgm';
  const low = g.mode === 'cgm' ? g.target[0] : g.zones.low;
  const high = g.mode === 'cgm' ? g.target[1] : g.zones.high;

  // Trait plein jusqu'à maintenant (v), pointillés pour la prévision (vf) ; raccord sur le dernier point passé.
  const data = g.points.map((p, i, all) => {
    const fc = 'forecast' in p && !!p.forecast;
    const nxt = all[i + 1] as { forecast?: boolean } | undefined;
    return { x: hourOf(p.t), v: fc ? undefined : p.v, vf: fc || nxt?.forecast ? p.v : undefined, forecast: fc };
  });
  const hasForecast = data.some((p) => p.forecast);
  const vals = g.points.map((p) => p.v);
  const yMax = Math.max(1.7, ...vals.map((v) => v + 0.25));
  const yMin = Math.min(0.55, ...vals.map((v) => v - 0.05));
  const tagY = yMax - 0.1;
  const nowH = new Date().getHours() + new Date().getMinutes() / 60;
  const meals = groupMeals(g.meals);

  // Le trait change de couleur selon la zone : dégradé vertical calé sur les valeurs de chaque tracé
  // (un dégradé sur un trait parfaitement plat ne s'affiche pas en SVG → couleur pleine dans ce cas).
  const grad = (key: 'v' | 'vf') => {
    const vs = data.map((p) => p[key]).filter((v): v is number => v !== undefined);
    if (!vs.length) return { stroke: C.primary, stops: null };
    const hi = Math.max(...vs);
    const lo = Math.min(...vs);
    if (hi - lo < 0.02) return { stroke: hi > high ? HIGH : lo < low ? LOW : C.primary, stops: null };
    const off = (y: number) => `${Math.max(0, Math.min(100, ((hi - y) / (hi - lo)) * 100))}%`;
    if (hi <= high && lo >= low) return { stroke: C.primary, stops: null };
    return { stroke: `url(#gs-${key})`, stops: { hi: hi > high ? off(high) : '0%', lo: lo < low ? off(low) : '100%' } };
  };
  const sPast = grad('v');
  const sFc = grad('vf');

  const est = g.mode === 'estimated' && g.meals.length && g.peakValue !== undefined ? g : null;
  const status = est ? STATUS[est.smoothness] : null;
  const peak = est ? g.points.find((p) => p.t === est.peakAt) : undefined;

  return (
    <section className="widget glu" aria-label="Glycémie du jour">
      <div className="w-head">
        <span className="w-title">Glycémie</span>
        {isCgm ? (
          <span className="w-sub" style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
            <Source origin="auto" /> Capteur
          </span>
        ) : (
          <span className="badge-est">
            <Sparkles size={12} aria-hidden /> Estimation
          </span>
        )}
      </div>

      {g.mode === 'cgm' && (
        <div className="glu-top">
          <div>
            <span className="glu-num">{g.last !== undefined ? fmtGL(g.last) : '—'}</span>
            <span className="glu-unit">g/L</span>
          </div>
          <span className="glu-pill">
            <i style={{ background: C.primary }} /> {g.timeInRange ?? '—'} % dans la cible
          </span>
        </div>
      )}
      {est && status && (
        <div className="glu-top">
          <div>
            <span className="glu-num">{fmtGL(est.peakValue!)}</span>
            <span className="glu-unit">g/L</span>
            <div className="glu-cap">pic {est.peakForecast ? 'attendu ' : ''}{est.peakAt ? `vers ${fmtH(Math.round(hourOf(est.peakAt) * 4) / 4)}` : ''}</div>
          </div>
          <span className="glu-pill">
            <i style={{ background: status.dot }} /> {status.label}
          </span>
        </div>
      )}
      {g.mode === 'estimated' && !g.meals.length && <p className="w-sub" style={{ margin: '0 0 4px' }}>Ajoute un repas pour voir son effet sur ta courbe.</p>}

      <div style={{ height: 168, marginLeft: -6, marginRight: -6 }}>
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data} margin={{ top: 14, right: 10, bottom: 0, left: 0 }}>
            <defs>
              {([['v', sPast], ['vf', sFc]] as const).map(([k, gr]) =>
                gr.stops ? (
                  <linearGradient key={k} id={`gs-${k}`} x1="0" y1="0" x2="0" y2="1">
                    <stop offset={gr.stops.hi} stopColor={HIGH} />
                    <stop offset={gr.stops.hi} stopColor={C.primary} />
                    <stop offset={gr.stops.lo} stopColor={C.primary} />
                    <stop offset={gr.stops.lo} stopColor={LOW} />
                  </linearGradient>
                ) : null,
              )}
              <linearGradient id="gfill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={C.primary} stopOpacity={0.16} />
                <stop offset="100%" stopColor={C.primary} stopOpacity={0} />
              </linearGradient>
            </defs>
            <ReferenceArea y1={low} y2={high} fill={C.primarySoft} fillOpacity={0.55} stroke="none" ifOverflow="hidden" />
            <ReferenceLine y={high} stroke={C.line} strokeDasharray="3 4" />
            <ReferenceLine y={low} stroke={C.line} strokeDasharray="3 4" />
            <XAxis
              dataKey="x"
              type="number"
              domain={[isCgm ? 0 : 6, 24]}
              ticks={isCgm ? [0, 6, 12, 18, 24] : [6, 12, 18, 24]}
              tickFormatter={(h) => `${h}h`}
              tick={{ fill: C.ink3, fontSize: 11 }}
              axisLine={false}
              tickLine={false}
            />
            <YAxis domain={[yMin, yMax]} ticks={[low, high]} tickFormatter={(v: number) => fmtGL(v)} tick={{ fill: C.ink3, fontSize: 11 }} width={34} axisLine={false} tickLine={false} />
            <Tooltip
              cursor={{ stroke: C.ink, strokeOpacity: 0.25 }}
              content={({ active, payload }) => {
                if (!active || !payload?.length) return null;
                const p = payload[0].payload as (typeof data)[number];
                const v = p.v ?? p.vf ?? 0;
                return (
                  <div className="glu-tip">
                    <strong>{fmtGL(v)} g/L</strong> · {fmtH(p.x)}
                    {p.forecast ? ' · prévision' : ''}
                  </div>
                );
              }}
            />
            <Area type="monotone" dataKey="v" stroke={sPast.stroke} strokeWidth={2.5} strokeLinecap="round" fill="url(#gfill)" isAnimationActive animationDuration={900} dot={false} activeDot={{ r: 4, fill: C.surface, stroke: C.ink, strokeWidth: 2 }} />
            {hasForecast && (
              <Area type="monotone" dataKey="vf" stroke={sFc.stroke} strokeWidth={2.5} strokeDasharray="0.1 4.5" strokeLinecap="round" fill="url(#gfill)" fillOpacity={0.6} isAnimationActive={false} dot={false} activeDot={{ r: 4, fill: C.surface, stroke: C.ink, strokeWidth: 2 }} />
            )}
            {nowH < 24 && <ReferenceLine x={nowH} stroke={C.ink} strokeOpacity={0.18} />}
            {peak && <ReferenceDot x={hourOf(peak.t)} y={peak.v} r={4} fill={C.surface} stroke={peak.v > high ? HIGH : C.primary} strokeWidth={2} />}
            {meals.map((m) => (
              <ReferenceDot key={m.id} x={m.x} y={tagY} r={12} ifOverflow="visible" shape={(p: { cx?: number; cy?: number }) => <MealTag {...p} emojis={m.emojis} label={m.label} />} />
            ))}
          </AreaChart>
        </ResponsiveContainer>
      </div>

      <div className="glu-foot">
        <span>
          <i className="glu-band" /> Cible {fmtGL(low)} – {fmtGL(high)}
        </span>
        {hasForecast && (
          <span>
            <i className="glu-dash" /> Prévision
          </span>
        )}
      </div>
      {status?.tip && <p className="glu-tip-line">{status.tip}</p>}
    </section>
  );
}
