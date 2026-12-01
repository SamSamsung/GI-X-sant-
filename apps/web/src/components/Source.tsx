import { PenLine, Sparkles, Watch } from 'lucide-react';
import type { DataOrigin } from '@gix/core';

const META: Record<DataOrigin, { label: string; Icon: typeof Watch }> = {
  auto: { label: 'Auto · montre', Icon: Watch },
  estimated: { label: 'Estimée · IA', Icon: Sparkles },
  manual: { label: 'Saisie', Icon: PenLine },
};

/** Petite icône de provenance affichée à côté de chaque donnée. */
export function Source({ origin }: { origin: DataOrigin }) {
  const { label, Icon } = META[origin];
  return (
    <span className="src" title={label} aria-label={label} role="img">
      <Icon size={12} strokeWidth={2.4} aria-hidden />
    </span>
  );
}

export const originLabel = (o: DataOrigin) => META[o].label;
