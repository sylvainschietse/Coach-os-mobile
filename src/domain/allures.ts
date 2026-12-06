// Allures de course calculées à partir de la VMA (vitesse maximale aérobie) : zones d'entraînement, allure au km,
// temps prévus sur 5 km, 10 km, semi et marathon, et VMA estimée à partir du chrono d'une course récente.
//
// Ce qui est prouvé : on tient une part de sa VMA d'autant plus petite que l'effort est long ; les zones basses
// (on peut parler) doivent faire la plus grande partie de l'entraînement (Stöggl et Sperlich 2015 ; Oliveira 2024).
// Ce qui relève de l'avis d'entraîneur : les bornes exactes de chaque zone en % de VMA et la table durée → % de VMA
// ci-dessous (repères d'entraîneurs français, à ajuster selon le niveau). Pures, sans écran ni base.

export interface ZoneAllure {
  id: string;
  nom: string;
  /** À quoi sert la zone, en une phrase. */
  usage: string;
  /** Bornes en % de la VMA. */
  min: number;
  max: number;
  couleur: string;
}

export const ZONES_ALLURE: ZoneAllure[] = [
  { id: 'recup', nom: 'Récupération', usage: 'Footing très lent, retour au calme, lendemain de course.', min: 60, max: 65, couleur: '#6B7280' },
  { id: 'endurance', nom: 'Endurance fondamentale', usage: 'La plupart des sorties : tu peux parler en courant.', min: 65, max: 75, couleur: '#13773F' },
  { id: 'marathon', nom: 'Allure marathon', usage: 'Sorties longues avec des blocs à l’allure du marathon.', min: 75, max: 80, couleur: '#0E7490' },
  { id: 'seuil', nom: 'Seuil', usage: 'Entre l’allure semi et l’allure 10 km : blocs de 8 à 20 min.', min: 85, max: 90, couleur: '#D9850A' },
  { id: 'vma-longue', nom: 'VMA longue', usage: 'Fractions de 3 à 6 min.', min: 90, max: 95, couleur: '#D9252B' },
  { id: 'vma', nom: 'VMA', usage: 'Fractions de 1 à 3 min.', min: 95, max: 100, couleur: '#B91C1C' },
  { id: 'vma-courte', nom: 'VMA courte', usage: '30/30, 15/15, 200 m : vite mais court.', min: 100, max: 105, couleur: '#7F1D1D' },
];

/** Part de la VMA tenue selon la durée de l'effort (minutes → %). Repères d'entraîneurs, interpolés entre deux points. */
const PART_VMA: [number, number][] = [
  [6, 100],
  [10, 97],
  [15, 95],
  [20, 93],
  [30, 90],
  [45, 88],
  [60, 86],
  [90, 83],
  [120, 81],
  [180, 77],
  [240, 74],
  [300, 71],
];

/** % de VMA qu'on peut tenir pendant `minutes`. */
export function partVma(minutes: number): number {
  if (!(minutes > 0)) return PART_VMA[0][1];
  if (minutes <= PART_VMA[0][0]) return PART_VMA[0][1];
  for (let i = 1; i < PART_VMA.length; i++) {
    const [t1, p1] = PART_VMA[i];
    if (minutes <= t1) {
      const [t0, p0] = PART_VMA[i - 1];
      return p0 + ((p1 - p0) * (minutes - t0)) / (t1 - t0);
    }
  }
  return PART_VMA[PART_VMA.length - 1][1];
}

/** VMA plausible : de 6 à 26 km/h. */
export const vmaValide = (vma: number | undefined): vma is number => typeof vma === 'number' && Number.isFinite(vma) && vma >= 6 && vma <= 26;

/** Secondes par km à une vitesse en km/h. */
export const secondesAuKm = (kmh: number) => 3600 / kmh;

/** « 5:07 » : allure au km. */
export function allureLisible(secondes: number): string {
  const s = Math.round(secondes);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** « 48:12 » ou « 1 h 42 min ». */
export function dureeCourse(secondes: number): string {
  const s = Math.round(secondes);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (h) return `${h} h ${String(m).padStart(2, '0')}`;
  return `${m}:${String(s % 60).padStart(2, '0')}`;
}

/** Allure au km pour une fourchette en % de VMA : la borne haute donne l'allure la plus rapide. */
export function fourchetteAllure(vma: number, min: number, max: number) {
  const lent = secondesAuKm((vma * min) / 100);
  const rapide = secondesAuKm((vma * max) / 100);
  return { rapide, lent, texte: min === max ? `${allureLisible(lent)} /km` : `${allureLisible(rapide)}–${allureLisible(lent)} /km` };
}

/** Les zones d'un client, avec son allure au km et sa vitesse. */
export function zonesDe(vma: number) {
  return ZONES_ALLURE.map((z) => ({
    ...z,
    allure: fourchetteAllure(vma, z.min, z.max).texte,
    vitesse: `${String(Math.round(((vma * z.min) / 100) * 10) / 10).replace('.', ',')}–${String(Math.round(((vma * z.max) / 100) * 10) / 10).replace('.', ',')} km/h`,
  }));
}

/** VMA estimée à partir d'une course faite à fond : vitesse moyenne ÷ part de VMA tenue sur cette durée. */
export function vmaDepuisCourse(distanceM: number, tempsS: number): number | undefined {
  if (!(distanceM > 0) || !(tempsS > 0)) return undefined;
  const vitesse = (distanceM / tempsS) * 3.6;
  const vma = vitesse / (partVma(tempsS / 60) / 100);
  return vmaValide(vma) ? Math.round(vma * 10) / 10 : undefined;
}

/** Temps prévu sur une distance avec cette VMA (la part tenue dépend du temps, d'où quelques allers-retours). */
export function tempsPrevu(vma: number, distanceM: number): number {
  let t = distanceM / (vma / 3.6);
  for (let i = 0; i < 40; i++) t = distanceM / (((vma * partVma(t / 60)) / 100) / 3.6);
  return t;
}

export const DISTANCES_COURSE = [
  { id: '5km', nom: '5 km', metres: 5000 },
  { id: '10km', nom: '10 km', metres: 10000 },
  { id: 'semi', nom: 'Semi-marathon', metres: 21097 },
  { id: 'marathon', nom: 'Marathon', metres: 42195 },
];

/** Temps prévus et allure de course sur les 4 distances classiques. Une estimation, pas une promesse. */
export function previsions(vma: number) {
  return DISTANCES_COURSE.map((d) => {
    const t = tempsPrevu(vma, d.metres);
    return { ...d, temps: t, tempsTexte: dureeCourse(t), allure: `${allureLisible(t / (d.metres / 1000))} /km` };
  });
}

/**
 * Un « % VMA » écrit dans une séance (« 65–75 % VMA », « 90 % de VMA ») devient l'allure du client.
 * Rien si le texte n'en contient pas ou si la VMA manque.
 */
export function allureDansTexte(texte: string | undefined, vma: number | undefined) {
  if (!texte || !vmaValide(vma)) return null;
  const m = /(\d{2,3})(?:[,.]\d)?\s*(?:%\s*)?(?:[-–]|à)\s*(\d{2,3})(?:[,.]\d)?\s*%\s*(?:de\s+(?:la\s+|sa\s+|ta\s+)?)?VMA\b|(\d{2,3})(?:[,.]\d)?\s*%\s*(?:de\s+(?:la\s+|sa\s+|ta\s+)?)?VMA\b/i.exec(texte);
  if (!m) return null;
  const a = Number(m[1] ?? m[3]);
  const b = Number(m[2] ?? m[3]);
  const min = Math.min(a, b);
  const max = Math.max(a, b);
  if (min < 40 || max > 130) return null;
  return { min, max, ...fourchetteAllure(vma, min, max) };
}
