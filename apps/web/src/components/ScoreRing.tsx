import { useEffect, useState } from 'react';
import { C, scoreColor, scoreZone } from '../lib/theme';
import { useCountUp } from '../lib/ui';

interface Props {
  value: number | null;
  size: number;
  stroke: number;
  delay?: number;
  provisional?: boolean;
  label?: string;
  /** Anneau blanc pour un fond rouge (ex. carte d'en-tête du détail). */
  onRed?: boolean;
  /** Valeur qui fixe la couleur si elle diffère de la note affichée (ex. protéines : rythme vs heure). */
  colorValue?: number | null;
}

/** Anneau animé : remplissage + compteur. `null` affiche « — » (jamais 0). */
export function ScoreRing({ value, size, stroke, delay = 0, provisional, label, onRed, colorValue }: Props) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const [shown, setShown] = useState(0);
  useEffect(() => {
    const t = setTimeout(() => setShown(value ?? 0), 60 + delay);
    return () => clearTimeout(t);
  }, [value, delay]);
  const n = useCountUp(value, 1200, delay);
  const big = size >= 120;
  // La couleur suit le compteur animé : le dégradé défile pendant le remplissage et quand la note baisse.
  const target = colorValue ?? value;
  const ratio = value && target !== null && target !== undefined ? target / value : 1;
  const arc = onRed ? '#fff' : scoreColor(n * ratio);
  return (
    <div style={{ position: 'relative', width: size, height: size }} role="img" aria-label={`${label ?? 'Score'} : ${value === null ? 'pas de donnée' : `${value} sur 100, ${scoreZone(target ?? value)}`}${provisional ? ', provisoire' : ''}`}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} style={{ transform: 'rotate(-90deg)' }} aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={onRed ? "rgba(255,255,255,0.25)" : C.track} strokeWidth={stroke} />
        {value !== null && (
          <circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            stroke={arc}
            strokeOpacity={provisional ? 0.5 : 1}
            strokeWidth={stroke}
            strokeLinecap="round"
            strokeDasharray={c}
            strokeDashoffset={c * (1 - shown / 100)}
            style={{ transition: 'stroke-dashoffset 1.2s cubic-bezier(0.2,0.8,0.2,1)' }}
          />
        )}
      </svg>
      <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center' }} aria-hidden>
        <span className="num" style={{ fontSize: big ? size * 0.36 : size * 0.38, fontWeight: 700, lineHeight: 1, color: onRed ? '#fff' : C.ink }}>
          {value === null ? '—' : Math.round(n)}
        </span>
      </div>
    </div>
  );
}
