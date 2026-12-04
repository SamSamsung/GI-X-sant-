import { Sparkles } from 'lucide-react';
import { Area, AreaChart, ReferenceArea, ReferenceDot, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { DashboardDTO, MealPin } from '@gix/core';
import { Source } from '../components/Source';
import { C } from '../lib/theme';
import { hourOf } from '../lib/ui';

const LEVEL_LABEL = { low: 'Bas', moderate: 'Modéré', high: 'Élevé' } as const;
const fmtH = (h: number) => `${Math.floor(h)}h${h % 1 ? String(Math.round((h % 1) * 60)).padStart(2, '0') : ''}`;
const fmtGL = (v: number) => v.toFixed(2).replace('.', ',');

function MealPinShape({ cx, cy, pin }: { cx?: number; cy?: number; pin: MealPin }) {
  if (cx === undefined || cy === undefined) return <g />;
  return (
    <g transform={`translate(${cx},${cy})`} aria-label={`${pin.label} ${fmtH(hourOf(pin.at))}`}>
      <circle r={14} fill={C.surface} stroke={C.ink} strokeWidth={1.5} />
      <text textAnchor="middle" dominantBaseline="central" fontSize={14} y={1}>
        {pin.emoji}
      </text>
    </g>
  );
}

export function GlucoseWidget({ d }: { d: DashboardDTO }) {
  const g = d.glucose;
  const isCgm = g.mode === 'cgm';
  // Partie mesurée/estimée jusqu'à maintenant (v) et prévision après (vf, en pointillés) : le
  // dernier point passé porte les deux valeurs pour que les deux tracés se raccordent.
  const data = g.points.map((p, i, all) => {
    const fc = 'forecast' in p && !!p.forecast;
    const nextFc = !fc && 'forecast' in (all[i + 1] ?? {}) && !!(all[i + 1] as { forecast?: boolean }).forecast;
    return { x: hourOf(p.t), v: fc ? undefined : p.v, vf: fc || nextFc ? p.v : undefined, level: 'level' in p ? p.level : undefined, forecast: fc };
  });
  const hasForecast = data.some((p) => p.forecast);
  const yMax = isCgm ? Math.max(1.6, ...data.map((p) => (p.v ?? p.vf ?? 0) + 0.1)) : 1.08;
  const yMin = isCgm ? 0.5 : 0;
  const pinY = yMax - (isCgm ? 0.1 : 0.08);
  const nowH = new Date().getHours() + new Date().getMinutes() / 60;

  return (
    <section className="widget" aria-label="Glycémie du jour">
      <div className="w-head">
        <span className="w-title">Glycémie</span>
        {isCgm ? (
          <span className="w-sub" style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
            <Source origin="auto" /> Capteur · g/L
          </span>
        ) : (
          <span className="badge-est">
            <Sparkles size={12} aria-hidden /> Estimation
          </span>
        )}
      </div>
      {isCgm && g.mode === 'cgm' && (
        <div style={{ display: 'flex', gap: 18, marginBottom: 6 }}>
          <div>
            <div className="num" style={{ fontSize: 28, fontWeight: 600, lineHeight: 1 }}>{g.last !== undefined ? fmtGL(g.last) : '—'}</div>
            <div className="w-sub">g/L maintenant</div>
          </div>
          <div>
            <div className="num" style={{ fontSize: 28, fontWeight: 600, lineHeight: 1 }}>{g.timeInRange ?? '—'}<span style={{ fontSize: 18 }}> %</span></div>
            <div className="w-sub">dans la zone cible</div>
          </div>
        </div>
      )}
      {!isCgm && g.mode === 'estimated' && (
        <p className="w-sub" style={{ margin: '0 0 6px' }}>
          {g.meals.length
            ? `Impact estimé à partir de tes repas · pic ${g.peakForecast ? 'attendu ' : ''}${g.peakLevel ? LEVEL_LABEL[g.peakLevel].toLowerCase() : '—'}${g.peakAt ? ` vers ${fmtH(Math.round(hourOf(g.peakAt) * 4) / 4)}` : ''}`
            : 'Photographie un repas pour voir son impact estimé.'}
        </p>
      )}
      <div style={{ height: 170, marginLeft: -8, marginRight: -4 }}>
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data} margin={{ top: 18, right: 8, bottom: 0, left: 0 }}>
            <defs>
              <linearGradient id="gfill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={C.primary} stopOpacity={0.22} />
                <stop offset="100%" stopColor={C.primary} stopOpacity={0} />
              </linearGradient>
            </defs>
            {isCgm && g.mode === 'cgm' ? (
              <ReferenceArea y1={g.target[0]} y2={g.target[1]} fill={C.ink} fillOpacity={0.06} stroke="none" ifOverflow="hidden" />
            ) : (
              <>
                <ReferenceArea y1={0.65} y2={1.08} fill={C.ink} fillOpacity={0.05} stroke="none" />
              </>
            )}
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
            <YAxis
              domain={[yMin, yMax]}
              ticks={isCgm ? (g.mode === 'cgm' ? [g.target[0], g.target[1], 1.4] : []) : [0.17, 0.5, 0.85]}
              tickFormatter={(v: number) => (isCgm ? fmtGL(v).replace(/0$/, '') : v < 0.35 ? 'Bas' : v < 0.65 ? 'Modéré' : 'Élevé')}
              tick={{ fill: C.ink3, fontSize: 11 }}
              width={isCgm ? 36 : 52}
              axisLine={false}
              tickLine={false}
            />
            <Tooltip
              cursor={{ stroke: C.ink, strokeOpacity: 0.4, strokeDasharray: '3 3' }}
              content={({ active, payload }) => {
                if (!active || !payload?.length) return null;
                const p = payload[0].payload as (typeof data)[number];
                const v = p.v ?? p.vf ?? 0;
                return (
                  <div style={{ background: C.ink, color: '#fff', padding: '6px 10px', borderRadius: 10, fontSize: 12 }}>
                    <strong>{fmtH(p.x)}</strong> · {isCgm ? `${fmtGL(v)} g/L` : `${p.forecast ? 'prévision : ' : ''}impact ${LEVEL_LABEL[p.level ?? 'low'].toLowerCase()}`}
                  </div>
                );
              }}
            />
            <Area type="monotone" dataKey="v" stroke={C.primary} strokeWidth={2} fill="url(#gfill)" isAnimationActive animationDuration={1200} dot={false} activeDot={{ r: 5, fill: C.primary, stroke: '#fff', strokeWidth: 2 }} />
            {hasForecast && <Area type="monotone" dataKey="vf" stroke={C.primary} strokeWidth={2} strokeDasharray="5 4" fill="url(#gfill)" fillOpacity={0.5} isAnimationActive={false} dot={false} connectNulls={false} activeDot={{ r: 5, fill: C.primary, stroke: '#fff', strokeWidth: 2 }} />}
            <ReferenceLine x={Math.min(24, nowH)} stroke={C.ink} strokeOpacity={0.3} strokeDasharray="2 4" />
            {g.meals.map((m) => (
              <ReferenceDot key={m.id} x={hourOf(m.at)} y={pinY} r={14} ifOverflow="visible" shape={(p: { cx?: number; cy?: number }) => <MealPinShape {...p} pin={m} />} />
            ))}
          </AreaChart>
        </ResponsiveContainer>
      </div>
      {hasForecast && <p className="w-sub" style={{ margin: '4px 0 0' }}>Pointillés = prévision des prochaines heures, d'après ce que tu as mangé.</p>}
      {isCgm && g.mode === 'cgm' && <p className="w-sub" style={{ margin: '4px 0 0' }}>Zone cible {fmtGL(g.target[0])} – {fmtGL(g.target[1])} g/L · vignettes = repas photographiés</p>}
    </section>
  );
}
