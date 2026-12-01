import { CupSoda, GlassWater, Milk, Zap } from 'lucide-react';
import type { DrinkPreset } from '@gix/core';

export function DrinkIcon({ icon, size = 20 }: { icon: DrinkPreset['icon']; size?: number }) {
  const I = icon === 'bottle' ? Milk : icon === 'glass' ? GlassWater : icon === 'electrolytes' ? Zap : CupSoda;
  return <I size={size} aria-hidden />;
}

export const fmtVolume = (ml: number) => (ml >= 1000 ? `${(ml / 1000).toFixed(ml % 1000 ? 2 : 0).replace('.', ',').replace(/,?0+$/, '')} L` : `${ml} mL`);
