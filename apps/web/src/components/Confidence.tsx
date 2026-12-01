import type { ConfidenceLevel } from '@gix/core';

const BARS: Record<ConfidenceLevel, number> = { high: 3, medium: 2, low: 1, none: 0 };
export const CONF_LABEL: Record<ConfidenceLevel, string> = { high: 'élevée', medium: 'moyenne', low: 'faible', none: 'aucune donnée' };

export function Confidence({ level }: { level: ConfidenceLevel }) {
  const n = BARS[level];
  return (
    <span className="conf" role="img" aria-label={`Fiabilité ${CONF_LABEL[level]}`} title={`Fiabilité ${CONF_LABEL[level]}`}>
      {[0, 1, 2].map((i) => (
        <i key={i} className={i < n ? 'on' : ''} />
      ))}
    </span>
  );
}
