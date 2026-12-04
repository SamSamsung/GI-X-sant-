import { Sparkles } from 'lucide-react';
import { Area, AreaChart, ReferenceArea, ReferenceDot, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { DashboardDTO, MealPin } from '@gix/core';
import { Source } from '../components/Source';
import { C } from '../lib/theme';
import { hourOf } from '../lib/ui';

const fmtH = (h: number) => `${Math.floor(h)}h${h % 1 ? String(Math.round((h % 1) * 60)).padStart(2, '0') : ''}`;
const fmtGL = (v: number) => v.toFixed(2).replace('.', ',');

const SMOOTH = {
  smooth: { label: 'Courbe lisse', tone: 'var(--primary-deep)', tip: 'Bravo : pas de pic ni de creux, ton énergie reste stable.' },
  waves: { label: 'Quelques vagues', tone: '#9a6412', tip: 'Pour lisser : légumes et protéines en premier, féculents complets plutôt que raffinés.' },
  spiky: { label: 'Pic marqué', tone: '#b03a2e', tip: 'Un pic puis un creux donnent fatigue et fringale. Commence par les légumes, garde les protéines, et marche 10 min après le repas.' },
} as const;

function MealPinShape({ cx, cy, pin }: { cx?: number; cy?: number; pin: MealPin }) {
  if (cx === undefined || cy === undefined) return <g />;
  return (
    <g transform={`translate(${cx},${cy})`} aria-label={`${pin.label} ${fmtH(hourOf(pin.at))}`}>
      <circle r={13} fill={C.surface} stroke={C.ink} strokeWidth={1.5} />
      <text textAnchor="middle" dominantBaseline="central" fontSize={13} y={1}>
        {pin.emoji}
      </text>
    </g>
  );
}

export function GlucoseWidget({ d }: { d: DashboardDTO }) {
  const g = d.glucose;
  const isCgm = g.mode === 'cgm';
  const low = g.mode === 'cgm' ? g.target[0] : g.zones.low;
  const high = g.mode === 'cgm' ? g.target[1] : g.zones.high;
  // Partie jusqu'à maintenant (v) et prévision après (vf, en pointillés) : le dernier point passé
  // porte les deux valeurs pour que les deux tracés se raccordent.
  const data = g.points.map((p, i, all) => {
    const fc = 'forecast' in p && !!p.forecast;
    const nxt = all[i + 1] as { forecast?: boolean } | undefined;
    return { x: hourOf(p.t), v: fc ? undefined : p.v, vf: fc || (!fc && nxt?.forecast) ? p.v : undefined, forecast: fc };
  });
  const hasForecast = data.some((p) => p.forecast);
  const vals = g.points.map((p) => p.v);
  const yMax = Math.max(1.8, ...vals.map((v) => v + 0.15));
  const yMin = Math.min(0.5, ...vals.map((v) => v - 0.1));
  const pinY = yMax - 0.12;
  const nowH = new Date().getHours() + new Date().getMinutes() / 60;
  const sm = g.mode === 'estimated' && g.meals.length ? SMOOTH[g.smoothness] : null;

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
            <Sparkles size={12} aria-hidden /> Estimation · g/L
          </span>
        )}
      </div>

      {g.mode === 'cgm' && (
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

      {g.mode === 'estimated' &&
        (g.meals.length && g.peakValue !== undefined ? (
          <div style={{ display: 'flex', gap: 18, alignItems: 'flex-end', marginBottom: 6 }}>
            <div>
              <div className="num" style={{ fontSize: 28, fontWeight: 600, lineHeight: 1 }}>≈ {fmtGL(g.peakValue)}</div>
              <div className="w-sub">
                g/L pic {g.peakForecast ? 'attendu ' : ''}
                {g.peakAt ? `vers ${fmtH(Math.round(hourOf(g.peakAt) * 4) / 4)}` : ''}
              </div>
            </div>
            {sm && (
              <div>
                <div style={{ fontSize: 17, fontWeight: 600, color: sm.tone, lineHeight: 1.2 }}>{sm.label}</div>
                <div className="w-sub">objectif : rester entre {fmtGL(low)} et {fmtGL(high)}</div>
              </div>
            )}
          </div>
        ) : (
          <p className="w-sub" style={{ margin: '0 0 6px' }}>Photographie un repas pour voir son effet estimé sur ta glycémie.</p>
        ))}

      <div style={{ height: 190, marginLeft: -8, marginRight: -4 }}>
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data} margin={{ top: 18, right: 44, bottom: 0, left: 0 }}>
            <defs>
              <linearGradient id="gfill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={C.primary} stopOpacity={0.22} />
                <stop offset="100%" stopColor={C.primary} stopOpacity={0} />
              </linearGradient>
            </defs>
            {/* Zones : haut (au-dessus de la cible), cible, bas */}
            <ReferenceArea y1={high} y2={yMax} fill="#c0392b" fillOpacity={0.07} stroke="none" ifOverflow="hidden" label={{ value: 'Haut', position: 'right', fill: C.ink3, fontSize: 11 }} />
            <ReferenceArea y1={low} y2={high} fill={C.primary} fillOpacity={0.08} stroke="none" ifOverflow="hidden" label={{ value: 'Cible', position: 'right', fill: C.ink3, fontSize: 11 }} />
            <ReferenceArea y1={yMin} y2={low} fill="#b7791f" fillOpacity={0.08} stroke="none" ifOverflow="hidden" label={{ value: 'Bas', position: 'right', fill: C.ink3, fontSize: 11 }} />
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
              ticks={[low, 1, high, ...(yMax >= 1.85 ? [1.8] : [])]}
              tickFormatter={(v: number) => fmtGL(v)}
              tick={{ fill: C.ink3, fontSize: 11 }}
              width={38}
              axisLine={false}
              tickLine={false}
            />
            <Tooltip
              cursor={{ stroke: C.ink, strokeOpacity: 0.4, strokeDasharray: '3 3' }}
              content={({ active, payload }) => {
                if (!active || !payload?.length) return null;
                const p = payload[0].payload as (typeof data)[number];
                const v = p.v ?? p.vf ?? 0;
                const zone = v > high ? 'haut' : v < low ? 'bas' : 'dans la cible';
                return (
                  <div style={{ background: C.ink, color: '#fff', padding: '6px 10px', borderRadius: 10, fontSize: 12 }}>
                    <strong>{fmtH(p.x)}</strong> · {isCgm ? '' : p.forecast ? 'prévision ≈ ' : '≈ '}
                    {fmtGL(v)} g/L · {zone}
                  </div>
                );
              }}
            />
            <Area type="monotone" dataKey="v" stroke={C.primary} strokeWidth={2} fill="url(#gfill)" isAnimationActive animationDuration={1200} dot={false} activeDot={{ r: 5, fill: C.primary, stroke: '#fff', strokeWidth: 2 }} />
            {hasForecast && <Area type="monotone" dataKey="vf" stroke={C.primary} strokeWidth={2} strokeDasharray="5 4" fill="url(#gfill)" fillOpacity={0.5} isAnimationActive={false} dot={false} activeDot={{ r: 5, fill: C.primary, stroke: '#fff', strokeWidth: 2 }} />}
            <ReferenceLine x={Math.min(24, nowH)} stroke={C.ink} strokeOpacity={0.3} strokeDasharray="2 4" />
            {g.meals.map((m) => (
              <ReferenceDot key={m.id} x={hourOf(m.at)} y={pinY} r={13} ifOverflow="visible" shape={(p: { cx?: number; cy?: number }) => <MealPinShape {...p} pin={m} />} />
            ))}
          </AreaChart>
        </ResponsiveContainer>
      </div>

      {g.mode === 'estimated' && (
        <p className="w-sub" style={{ margin: '6px 0 0' }}>
          <strong>Le but : une courbe la plus lisse possible.</strong> {sm ? sm.tip : 'Les pics au-dessus de 1,40 g/L puis les creux fatiguent et donnent faim.'}
          {hasForecast ? ' Pointillés = prévision des prochaines heures.' : ''} Valeurs estimées d'après tes repas, sans capteur.
        </p>
      )}
      {g.mode === 'cgm' && <p className="w-sub" style={{ margin: '4px 0 0' }}>Zone cible {fmtGL(low)} – {fmtGL(high)} g/L · vignettes = repas photographiés</p>}
    </section>
  );
}
