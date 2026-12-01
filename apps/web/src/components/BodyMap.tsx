import type { BodyZone } from '@gix/core';
import { C } from '../lib/theme';

type Shape = { zone: BodyZone; kind: 'c'; cx: number; cy: number; r: number } | { zone: BodyZone; kind: 'r'; x: number; y: number; w: number; h: number };

// Vue de face : le côté gauche de l'opérateur est à droite de l'image.
const SHAPES: Shape[] = [
  { zone: 'head', kind: 'c', cx: 100, cy: 38, r: 24 },
  { zone: 'neck', kind: 'r', x: 89, y: 63, w: 22, h: 16 },
  { zone: 'shoulder_r', kind: 'c', cx: 60, cy: 96, r: 15 },
  { zone: 'shoulder_l', kind: 'c', cx: 140, cy: 96, r: 15 },
  { zone: 'chest', kind: 'r', x: 74, y: 86, w: 52, h: 58 },
  { zone: 'elbow_r', kind: 'c', cx: 48, cy: 156, r: 11 },
  { zone: 'elbow_l', kind: 'c', cx: 152, cy: 156, r: 11 },
  { zone: 'wrist_r', kind: 'c', cx: 40, cy: 206, r: 10 },
  { zone: 'wrist_l', kind: 'c', cx: 160, cy: 206, r: 10 },
  { zone: 'hip_r', kind: 'c', cx: 82, cy: 196, r: 14 },
  { zone: 'hip_l', kind: 'c', cx: 118, cy: 196, r: 14 },
  { zone: 'thigh_r', kind: 'r', x: 70, y: 214, w: 25, h: 62 },
  { zone: 'thigh_l', kind: 'r', x: 105, y: 214, w: 25, h: 62 },
  { zone: 'knee_r', kind: 'c', cx: 82, cy: 292, r: 13 },
  { zone: 'knee_l', kind: 'c', cx: 118, cy: 292, r: 13 },
  { zone: 'calf_r', kind: 'r', x: 72, y: 308, w: 21, h: 54 },
  { zone: 'calf_l', kind: 'r', x: 107, y: 308, w: 21, h: 54 },
  { zone: 'ankle_r', kind: 'c', cx: 82, cy: 376, r: 10 },
  { zone: 'ankle_l', kind: 'c', cx: 118, cy: 376, r: 10 },
];

interface Props {
  selected: Partial<Record<BodyZone, number>>;
  active?: BodyZone | null;
  onTap: (z: BodyZone) => void;
  labels: Record<BodyZone, string>;
}

export function BodyMap({ selected, active, onTap, labels }: Props) {
  const fill = (z: BodyZone) => {
    const i = selected[z];
    if (z === active) return C.ink;
    if (i) return `rgba(215, 20, 26, ${0.35 + i * 0.13})`;
    return '#ddd3c6';
  };
  return (
    <svg viewBox="0 0 200 400" width="100%" style={{ maxWidth: 220 }} role="group" aria-label="Silhouette : touche une zone douloureuse">
      {/* silhouette de fond */}
      <g fill="#ece5da">
        <rect x="68" y="78" width="64" height="130" rx="26" />
        <rect x="40" y="88" width="22" height="126" rx="11" transform="rotate(8 51 150)" />
        <rect x="138" y="88" width="22" height="126" rx="11" transform="rotate(-8 149 150)" />
        <rect x="70" y="190" width="27" height="196" rx="13" />
        <rect x="103" y="190" width="27" height="196" rx="13" />
      </g>
      {SHAPES.map((s) => {
        const common = {
          key: s.zone,
          className: 'zone',
          fill: fill(s.zone),
          stroke: '#ffffff',
          strokeWidth: 2,
          role: 'button',
          tabIndex: 0,
          'aria-label': `${labels[s.zone]}${selected[s.zone] ? `, intensité ${selected[s.zone]}` : ''}`,
          onClick: () => onTap(s.zone),
          onKeyDown: (e: React.KeyboardEvent) => (e.key === 'Enter' || e.key === ' ') && onTap(s.zone),
        };
        return s.kind === 'c' ? <circle {...common} cx={s.cx} cy={s.cy} r={s.r} /> : <rect {...common} x={s.x} y={s.y} width={s.w} height={s.h} rx={10} />;
      })}
      <text x="18" y="396" fill={C.ink3} fontSize="11" fontFamily="Inter">D</text>
      <text x="176" y="396" fill={C.ink3} fontSize="11" fontFamily="Inter">G</text>
    </svg>
  );
}
