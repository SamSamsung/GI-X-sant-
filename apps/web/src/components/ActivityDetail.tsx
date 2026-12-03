/**
 * Détail d'une séance : tout ce que la montre a mesuré, puis (montre connectée) les courbes
 * FC / allure / altitude le long du parcours, les temps par kilomètre et le tracé.
 * Le tracé est dessiné sans fond de carte : aucune position n'est envoyée à un service de cartes.
 */
import { Award, Loader2 } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Area, AreaChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { ACTIVITY_LABELS, type Activity, type ActivityDetails } from '@gix/core';
import type { Api } from '../lib/api';
import { C } from '../lib/theme';
import { fmtInt, fmtTime } from '../lib/ui';

/** Zones cardiaques : une seule teinte, du clair (facile) au foncé (maximal). */
const ZONES = [
  { label: 'Zone 1 · très facile', color: '#CFE6E0' },
  { label: 'Zone 2 · endurance', color: '#9CCBC1' },
  { label: 'Zone 3 · tempo', color: '#5FA898' },
  { label: 'Zone 4 · seuil', color: '#2B7A6F' },
  { label: 'Zone 5 · maximale', color: '#173F39' },
];

const dec = (n: number, d = 1) => n.toFixed(d).replace('.', ',');
/** Allure / temps court : 5:07 (arrondi à la seconde AVANT de découper, pour ne jamais afficher 6:60). */
const mmss = (sec: number) => {
  const t = Math.round(sec);
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
};
/** Durée lisible : « 20 min 28 s », « 1 h 05 min ». */
const dur = (min: number) => {
  const t = Math.round(min * 60);
  if (t >= 3600) return `${Math.floor(t / 3600)} h ${String(Math.round((t % 3600) / 60)).padStart(2, '0')} min`;
  if (t < 60) return `${t} s`;
  return t % 60 ? `${Math.floor(t / 60)} min ${String(t % 60).padStart(2, '0')} s` : `${t / 60} min`;
};
const plural = (n: number, w: string) => `${n} ${w}${n > 1 ? 's' : ''}`;
const isPaceSport = (t: Activity['type']) => t === 'run' || t === 'hike';

function Tile({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="card-soft" style={{ padding: '10px 12px', minWidth: 0 }}>
      <div className="w-sub" style={{ margin: 0 }}>{label}</div>
      <div style={{ fontSize: 18, fontWeight: 700, color: C.ink, fontVariantNumeric: 'tabular-nums' }}>{value}</div>
      {sub && <div className="w-sub" style={{ margin: 0 }}>{sub}</div>}
    </div>
  );
}

function MiniChart({ data, dataKey, label, unit, fmt, reversed }: { data: ActivityDetails['points']; dataKey: 'hr' | 'pace' | 'elev'; label: string; unit: string; fmt: (v: number) => string; reversed?: boolean }) {
  const vals = data.map((p) => p[dataKey]).filter((v): v is number => v !== undefined);
  if (vals.length < 5) return null;
  // Allure : on coupe les valeurs extrêmes (arrêts, départ) pour garder une échelle lisible
  const sorted = [...vals].sort((a, b) => a - b);
  const lo = dataKey === 'pace' ? sorted[Math.floor(sorted.length * 0.03)] : sorted[0];
  const hi = dataKey === 'pace' ? sorted[Math.ceil(sorted.length * 0.97) - 1] : sorted.at(-1)!;
  const pad = Math.max(1, (hi - lo) * 0.12);
  const id = `g-${dataKey}`;
  return (
    <div style={{ marginTop: 12 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
        <strong style={{ fontSize: 14 }}>{label}</strong>
        <span className="w-sub" style={{ margin: 0 }}>{unit}</span>
      </div>
      <div style={{ height: 110, marginLeft: -8, marginRight: -4 }}>
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data} syncId="seance" margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
            <defs>
              <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={C.primary} stopOpacity={0.2} />
                <stop offset="100%" stopColor={C.primary} stopOpacity={0} />
              </linearGradient>
            </defs>
            <XAxis dataKey="km" type="number" domain={['dataMin', 'dataMax']} tickFormatter={(v: number) => `${dec(v, v < 10 ? 1 : 0)} km`} tick={{ fill: C.ink3, fontSize: 11 }} axisLine={false} tickLine={false} tickCount={4} />
            <YAxis domain={[lo - pad, hi + pad]} reversed={reversed} allowDataOverflow tickFormatter={(v: number) => fmt(v)} tick={{ fill: C.ink3, fontSize: 11 }} width={40} axisLine={false} tickLine={false} tickCount={3} />
            <Tooltip
              cursor={{ stroke: C.ink, strokeOpacity: 0.4, strokeDasharray: '3 3' }}
              content={({ active, payload }) => {
                if (!active || !payload?.length) return null;
                const p = payload[0].payload as ActivityDetails['points'][number];
                const v = p[dataKey];
                return (
                  <div style={{ background: C.ink, color: '#fff', padding: '6px 10px', borderRadius: 10, fontSize: 12 }}>
                    <strong>{dec(p.km, 2)} km</strong> · {mmss(p.min * 60)} · {v === undefined ? '—' : `${fmt(v)} ${unit}`}
                  </div>
                );
              }}
            />
            <Area type="monotone" dataKey={dataKey} stroke={C.primary} strokeWidth={2} fill={`url(#${id})`} baseValue={reversed ? 'dataMax' : 'dataMin'} dot={false} connectNulls isAnimationActive={false} activeDot={{ r: 5, fill: C.primary, stroke: '#fff', strokeWidth: 2 }} />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

/** Tracé sans fond de carte (projection simple, nord en haut). */
function Route({ route }: { route: Array<[number, number]> }) {
  const d = useMemo(() => {
    if (route.length < 2) return null;
    const lat0 = route.reduce((a, p) => a + p[0], 0) / route.length;
    const k = Math.cos((lat0 * Math.PI) / 180);
    const xs = route.map((p) => p[1] * k);
    const ys = route.map((p) => -p[0]);
    const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    const W = 320;
    const H = 180;
    const s = Math.min((W - 24) / Math.max(1e-9, x1 - x0), (H - 24) / Math.max(1e-9, y1 - y0));
    const ox = (W - (x1 - x0) * s) / 2;
    const oy = (H - (y1 - y0) * s) / 2;
    const pts = xs.map((x, i) => [ox + (x - x0) * s, oy + (ys[i] - y0) * s] as const);
    return { W, H, path: pts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' '), a: pts[0], b: pts.at(-1)! };
  }, [route]);
  if (!d) return null;
  return (
    <div style={{ marginTop: 14 }}>
      <strong style={{ fontSize: 14 }}>Tracé</strong>
      <svg viewBox={`0 0 ${d.W} ${d.H}`} role="img" aria-label="Tracé de la séance, du point de départ au point d'arrivée" style={{ width: '100%', height: 'auto', display: 'block', background: C.surface2, borderRadius: 14, marginTop: 6 }}>
        <path d={d.path} fill="none" stroke={C.primary} strokeWidth={3} strokeLinejoin="round" strokeLinecap="round" />
        <circle cx={d.a[0]} cy={d.a[1]} r={6} fill={C.primary} stroke="#fff" strokeWidth={2} />
        <circle cx={d.b[0]} cy={d.b[1]} r={6} fill={C.ink} stroke="#fff" strokeWidth={2} />
      </svg>
      <p className="w-sub" style={{ margin: '4px 0 0', display: 'flex', gap: 12, alignItems: 'center' }}>
        <span><span aria-hidden style={{ display: 'inline-block', width: 10, height: 10, borderRadius: 5, background: C.primary, marginRight: 4 }} />Départ</span>
        <span><span aria-hidden style={{ display: 'inline-block', width: 10, height: 10, borderRadius: 5, background: C.ink, marginRight: 4 }} />Arrivée</span>
        <span>Sans fond de carte : ta position n'est envoyée à aucun service.</span>
      </p>
    </div>
  );
}

export function ActivityDetail({ api, opId, act }: { api: Api; opId: string; act: Activity }) {
  const st = act.stats ?? {};
  const [details, setDetails] = useState<ActivityDetails | null>(null);
  const [state, setState] = useState<'idle' | 'loading' | 'error'>('idle');
  const [err, setErr] = useState('');
  useEffect(() => {
    setDetails(null);
    if (!st.hasDetails || !st.externalId) return;
    let alive = true;
    setState('loading');
    api
      .activityDetails(opId, st.externalId)
      .then((d) => alive && (setDetails(d), setState('idle')))
      .catch((e) => alive && (setErr((e as Error).message), setState('error')));
    return () => {
      alive = false;
    };
  }, [api, opId, st.externalId, st.hasDetails]);

  const km = st.distanceM !== undefined ? st.distanceM / 1000 : undefined;
  // Durée exacte quand la montre donne l'heure de fin (la durée enregistrée est arrondie à la minute)
  const totalMin = st.end ? (new Date(st.end).getTime() - new Date(act.start).getTime()) / 60_000 : act.durationMin;
  const moving = st.movingMin ?? totalMin;
  const paceSec = km && km > 0.2 ? (moving * 60) / km : undefined;
  const kmh = st.avgSpeedMs !== undefined ? st.avgSpeedMs * 3.6 : km && moving ? km / (moving / 60) : undefined;
  const zones = st.hrZonesMin;
  const zTotal = zones ? zones.reduce((a, b) => a + b, 0) : 0;
  const date = new Date(act.start).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });

  const tiles: Array<{ label: string; value: string; sub?: string }> = [];
  if (km !== undefined) tiles.push({ label: 'Distance', value: `${dec(km, 2)} km` });
  tiles.push({ label: 'Durée', value: dur(totalMin), sub: st.movingMin !== undefined && Math.abs(st.movingMin - totalMin) >= 0.5 ? `${dur(st.movingMin)} en mouvement` : undefined });
  if (paceSec && isPaceSport(act.type)) tiles.push({ label: 'Allure moyenne', value: `${mmss(paceSec)} /km`, sub: st.fastest1kSec ? `meilleur km ${mmss(st.fastest1kSec)}` : undefined });
  if (kmh && !isPaceSport(act.type)) tiles.push({ label: 'Vitesse moyenne', value: `${dec(kmh)} km/h`, sub: st.maxSpeedMs ? `max ${dec(st.maxSpeedMs * 3.6)} km/h` : undefined });
  if (act.avgHr) tiles.push({ label: 'FC moyenne', value: `${act.avgHr} bpm`, sub: st.maxHr ? `max ${st.maxHr} bpm` : undefined });
  if (st.elevGainM !== undefined) tiles.push({ label: 'Dénivelé', value: `+${st.elevGainM} m`, sub: `${st.elevLossM !== undefined ? `−${st.elevLossM} m` : ''}${st.minElevM !== undefined && st.maxElevM !== undefined ? ` · alt. ${st.minElevM}–${st.maxElevM} m` : ''}`.replace(/^ · /, '') || undefined });
  if (act.kcal) tiles.push({ label: 'Calories actives', value: `${fmtInt(act.kcal)} kcal` });
  if (st.avgCadence) tiles.push({ label: act.type === 'bike' ? 'Cadence (tr/min)' : 'Cadence (pas/min)', value: `${st.avgCadence}`, sub: st.maxCadence ? `max ${st.maxCadence}` : undefined });
  if (st.strideCm) tiles.push({ label: 'Longueur de foulée', value: `${dec(st.strideCm / 100, 2)} m` });
  if (st.steps) tiles.push({ label: 'Pas', value: fmtInt(st.steps) });
  if (st.intensityMin) tiles.push({ label: 'Minutes intenses', value: `${st.intensityMin.moderate + 2 * st.intensityMin.vigorous}`, sub: `${plural(st.intensityMin.vigorous, 'vigoureuse')} · ${plural(st.intensityMin.moderate, 'modérée')} (les vigoureuses comptent double)` });
  tiles.push({ label: 'Charge', value: `${act.load}`, sub: act.rpe ? `effort ressenti ${act.rpe}/10` : 'calculée sur la FC' });
  if (st.waterMl) tiles.push({ label: 'Eau perdue (est. montre)', value: `${fmtInt(st.waterMl)} mL`, sub: 'ajoutée à ton objectif boisson du jour' });
  if (st.laps) tiles.push({ label: 'Tours', value: `${st.laps}` });

  return (
    <div>
      <p className="w-sub" style={{ marginTop: 0, textTransform: 'none' }}>
        {ACTIVITY_LABELS[act.type]} · {date} · {fmtTime(act.start)}{st.end ? ` → ${fmtTime(st.end)}` : ''}
        {st.location ? ` · ${st.location}` : ''}
      </p>
      {st.pr && (
        <p className="edited" style={{ display: 'inline-flex', gap: 6, alignItems: 'center', marginTop: 0 }}>
          <Award size={14} aria-hidden /> Record personnel
        </p>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(140px, 1fr))', gap: 8 }}>
        {tiles.map((t) => <Tile key={t.label} {...t} />)}
      </div>

      {zones && zTotal > 0 && (
        <div style={{ marginTop: 14 }}>
          <strong style={{ fontSize: 14 }}>Temps par zone cardiaque</strong>
          <div role="img" aria-label={zones.map((z, i) => `${ZONES[i].label} ${dec(z)} min`).join(', ')} style={{ display: 'flex', gap: 2, height: 12, marginTop: 8, borderRadius: 6, overflow: 'hidden' }}>
            {zones.map((z, i) => (z > 0 ? <div key={i} title={`${ZONES[i].label} · ${dec(z)} min`} style={{ flex: z, background: ZONES[i].color }} /> : null))}
          </div>
          <div style={{ display: 'grid', gap: 4, marginTop: 8 }}>
            {zones.map((z, i) => (
              <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13 }}>
                <span aria-hidden style={{ width: 10, height: 10, borderRadius: 3, background: ZONES[i].color, flex: '0 0 auto' }} />
                <span style={{ flex: 1, color: z > 0 ? C.ink : C.ink3 }}>{ZONES[i].label}</span>
                <span style={{ fontVariantNumeric: 'tabular-nums', color: z > 0 ? C.ink : C.ink3 }}>{dur(z)} · {Math.round((100 * z) / zTotal)} %</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {state === 'loading' && (
        <p className="w-sub" style={{ display: 'flex', gap: 6, alignItems: 'center' }}><Loader2 size={14} className="spin" aria-hidden /> Chargement des courbes et du tracé…</p>
      )}
      {state === 'error' && <p className="w-sub" role="alert">Courbes indisponibles : {err}</p>}
      {details && (
        <>
          <MiniChart data={details.points} dataKey="hr" label="Fréquence cardiaque" unit="bpm" fmt={(v) => `${Math.round(v)}`} />
          {isPaceSport(act.type) && <MiniChart data={details.points} dataKey="pace" label="Allure" unit="/km" fmt={(v) => mmss(v)} reversed />}
          <MiniChart data={details.points} dataKey="elev" label="Altitude" unit="m" fmt={(v) => `${Math.round(v)}`} />

          {details.splits.length > 0 && (
            <div style={{ marginTop: 14 }}>
              <strong style={{ fontSize: 14 }}>Temps par kilomètre</strong>
              <table style={{ width: '100%', borderCollapse: 'collapse', marginTop: 6, fontSize: 13, fontVariantNumeric: 'tabular-nums' }}>
                <thead>
                  <tr style={{ color: C.ink3, textAlign: 'right' }}>
                    <th style={{ textAlign: 'left', fontWeight: 500, padding: '4px 0' }}>Km</th>
                    <th style={{ fontWeight: 500 }}>Temps</th>
                    <th style={{ fontWeight: 500 }}>Allure</th>
                    <th style={{ fontWeight: 500 }}>FC</th>
                    <th style={{ fontWeight: 500 }}>Alt.</th>
                  </tr>
                </thead>
                <tbody>
                  {details.splits.map((s) => {
                    const best = Math.min(...details.splits.filter((x) => x.distM >= 900).map((x) => x.paceSec));
                    return (
                      <tr key={s.km} style={{ borderTop: `1px solid ${C.line}`, textAlign: 'right' }}>
                        <td style={{ textAlign: 'left', padding: '6px 0' }}>{s.distM < 1000 ? `${dec((s.km - 1) + s.distM / 1000, 2)}` : s.km}</td>
                        <td>{mmss(s.sec)}</td>
                        <td style={{ fontWeight: s.paceSec === best && s.distM >= 900 ? 700 : 400 }}>{mmss(s.paceSec)}</td>
                        <td>{s.hr ?? '—'}</td>
                        <td>{s.elevDeltaM === undefined ? '—' : `${s.elevDeltaM > 0 ? '+' : s.elevDeltaM < 0 ? '−' : ''}${Math.abs(s.elevDeltaM)} m`}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              <p className="w-sub" style={{ margin: '4px 0 0' }}>En gras : ton kilomètre le plus rapide. Alt. = variation d'altitude sur le kilomètre.</p>
            </div>
          )}
          <Route route={details.route} />
        </>
      )}
      {!st.hasDetails && act.origin === 'auto' && <p className="w-sub">Courbes et tracé disponibles pour les montres connectées en direct.</p>}
    </div>
  );
}
