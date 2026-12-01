/** Couleurs utilisées dans les SVG et graphiques (miroir des jetons CSS de styles/app.css). */
export const C = {
  bg: '#F3EEE6', // beige
  surface: '#FFFFFF',
  surface2: '#F1EBE2',
  line: '#E6DED2',
  ink: '#17120F',
  ink2: '#5B524B',
  ink3: '#6E655D',
  red: '#D7141A', // accent de marque
  redDeep: '#A50F15', // rouge pour le petit texte (contraste AA)
  track: '#ECE5DA',
  amber: '#FFC93C',
} as const;

/**
 * Couleur d'une note sur 100 : vert → jaune → orange → rouge, en dégradé continu
 * (interpolation entre paliers, pas de marches). 100 = meilleur niveau pour tous les scores.
 */
export const SCORE_STOPS: Array<[number, string]> = [
  [0, '#C8102E'], // rouge profond
  [30, '#E0301E'], // rouge
  [45, '#EF6C11'], // orange
  [60, '#F2A20A'], // orange-jaune
  [70, '#E8C000'], // jaune
  [80, '#8CBF3F'], // vert-jaune
  [90, '#2EA44F'], // vert
  [100, '#16893D'], // vert franc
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
