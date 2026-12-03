import { useEffect, useRef, useState } from 'react';

/** Retour haptique léger sur les validations (Android/Chrome ; ignoré ailleurs). */
export const haptic = (pattern: number | number[] = 12) => {
  try {
    navigator.vibrate?.(pattern);
  } catch {
    /* non supporté */
  }
};

const reduced = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Compteur qui défile jusqu'à la valeur cible. */
export function useCountUp(target: number | null, duration = 1100, delay = 0) {
  const [v, setV] = useState(0);
  const from = useRef(0);
  useEffect(() => {
    if (target === null) return;
    if (reduced()) {
      setV(target);
      return;
    }
    let raf = 0;
    const start = performance.now() + delay;
    const a = from.current;
    const tick = (t: number) => {
      const k = Math.min(1, Math.max(0, (t - start) / duration));
      const e = 1 - Math.pow(1 - k, 3);
      const val = a + (target - a) * e;
      setV(val);
      if (k < 1) raf = requestAnimationFrame(tick);
      else from.current = target;
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, duration, delay]);
  return v;
}

export const fmtInt = (n: number) => Math.round(n).toLocaleString('fr-FR');
export const fmtL = (ml: number) => (Math.abs(ml) < 1000 ? `${Math.round(ml)} mL` : `${(ml / 1000).toFixed(1).replace('.', ',')} L`);
export const fmtHm = (min: number) => `${Math.floor(min / 60)} h ${String(Math.round(min % 60)).padStart(2, '0')}`;
export const fmtTime = (iso: string) => new Date(iso).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
export const hourOf = (iso: string) => {
  const d = new Date(iso);
  return d.getHours() + d.getMinutes() / 60;
};

export function timeAgo(iso: string, now = new Date()) {
  const min = (now.getTime() - new Date(iso).getTime()) / 60000;
  if (min < 1) return "à l'instant";
  if (min < 60) return `il y a ${Math.round(min)} min`;
  const h = min / 60;
  if (h < 24) return `il y a ${Math.round(h)} h`;
  const d = Math.round(h / 24);
  if (d === 1) return 'hier';
  return `il y a ${d} j`;
}

export function setThemeColor(color: string) {
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', color);
}
