/** Couleurs utilisées dans les SVG et graphiques (miroir des jetons CSS de styles/app.css). Style « santé » sobre. */
export const C = {
  bg: '#F5F7F5',
  surface: '#FFFFFF',
  surface2: '#F0F3F1',
  line: '#E2E8E4',
  ink: '#1D2A2E',
  ink2: '#4A585D',
  ink3: '#5D6B70',
  primary: '#2B7A6F', // vert sauge / teal, couleur de marque
  primaryDeep: '#1F5F56',
  primarySoft: '#E2EFEB',
  track: '#E8EDEA',
  amber: '#F4B740',
} as const;

/**
 * Couleur d'une note sur 100 : vert → jaune → orange → rouge, en dégradé continu
 * (interpolation entre paliers, pas de marches). 100 = meilleur niveau pour tous les scores.
 */
export const SCORE_STOPS: Array<[number, string]> = [
  [0, '#C0443C'], // rouge
  [30, '#D2574A'], // rouge doux
  [45, '#E28A48'], // orange
  [60, '#E8A94A'], // orange-jaune
  [70, '#DDBB4A'], // jaune
  [80, '#93B95F'], // vert-jaune
  [90, '#4E9E72'], // vert
  [100, '#2F8A5F'], // vert franc
];

const hex = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));

export function scoreColor(v: number): string {
  const x = Math.max(0, Math.min(100, v));
  let i = 0;
  while (i < SCORE_STOPS.length - 2 && x > SCORE_STOPS[i + 1][0]) i++;
  const [x0, c0] = SCORE_STOPS[i];
  const [x1, c1] = SCORE_STOPS[i + 1];
  const t = (x - x0) / (x1 - x0 || 1);
  const a = hex(c0);
  const b = hex(c1);
  return `rgb(${a.map((av, k) => Math.round(av + (b[k] - av) * t)).join(',')})`;
}

/** Libellé de la zone de couleur, pour ne pas porter l'information par la couleur seule. */
export const scoreZone = (v: number) => (v >= 80 ? 'zone verte' : v >= 65 ? 'zone jaune' : v >= 45 ? 'zone orange' : 'zone rouge');
