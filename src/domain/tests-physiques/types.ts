// Tests physiques standardisés : chaque test a sa fiche (ce qu'il mesure, matériel, déroulé pas à pas, conseils,
// sécurité), ses cases à remplir et son calcul. Les protocoles sont des tests publiés et connus (Léger, Cooper,
// Ruffier, McGill…) ; les textes sont écrits pour CoachGo.

export type FamilleTest = 'cardio' | 'puissance' | 'morpho' | 'renfo' | 'force' | 'equilibre' | 'vitesse';

export interface FamilleInfo {
  id: FamilleTest;
  libelle: string;
  emoji: string;
  /** Couleur de la famille : bandeau de la fiche, pastilles. */
  couleur: string;
  clair: string;
  resume: string;
}

export const FAMILLES_TEST: FamilleInfo[] = [
  { id: 'cardio', libelle: 'Cardio', emoji: '❤️', couleur: '#D9252B', clair: '#FEF1F1', resume: 'Endurance, VMA, VO2max, récupération du cœur' },
  { id: 'puissance', libelle: 'Puissance', emoji: '⚡', couleur: '#D9850A', clair: '#FFF5E5', resume: 'Sauts et lancers : l’explosivité' },
  { id: 'morpho', libelle: 'Corps et mobilité', emoji: '📏', couleur: '#6B4BC9', clair: '#EFEAFF', resume: 'Masse grasse, mesures, souplesse, amplitudes' },
  { id: 'renfo', libelle: 'Renforcement', emoji: '💪', couleur: '#2553D8', clair: '#EEF3FF', resume: 'Endurance musculaire et gainage' },
  { id: 'force', libelle: 'Force maximale', emoji: '🏋️', couleur: '#111216', clair: '#EDEFF2', resume: '1RM estimé et équilibre de force' },
  { id: 'equilibre', libelle: 'Équilibre', emoji: '🧘', couleur: '#13773F', clair: '#E8F6EE', resume: 'Équilibre, proprioception, risque de chute' },
  { id: 'vitesse', libelle: 'Vitesse et agilité', emoji: '🏃', couleur: '#0E7490', clair: '#E6F6FA', resume: 'Sprints, changements de direction' },
];

export const familleTest = (id: FamilleTest) => FAMILLES_TEST.find((f) => f.id === id)!;

export type TypeChamp = 'nombre' | 'temps' | 'choix';

export interface ChampTest {
  id: string;
  libelle: string;
  /** nombre : une valeur ; temps : en secondes, saisi « 1:30 » ou « 90 » ; choix : une des options. */
  type?: TypeChamp;
  unite?: string;
  aide?: string;
  options?: string[];
  /** Bornes de saisie raisonnables : au-delà, la case passe en rouge. */
  min?: number;
  max?: number;
  /** Côté gauche et droit : deux cases, et l'écart entre les deux. */
  cotes?: boolean;
  facultatif?: boolean;
}

export type Sexe = 'homme' | 'femme';

/** Ce que les calculs savent du client (pris dans son profil, modifiable dans la fiche). */
export interface ProfilTest {
  sexe?: Sexe;
  age?: number;
  poids?: number;
  taille?: number;
}

/** Valeurs saisies : nombre (secondes pour un temps) ou texte pour un choix. Côtés : `<id>G` et `<id>D`. */
export type Valeurs = Record<string, number | string | undefined>;

export type Niveau = 'excellent' | 'bon' | 'moyen' | 'faible' | 'alerte';

export interface Resultat {
  libelle: string;
  valeur: number;
  unite?: string;
  /** Nombre de décimales à l'affichage. */
  decimales?: number;
  /** Le résultat mis en avant (le grand chiffre de la fiche). */
  principal?: boolean;
  niveau?: Niveau;
  /** Ce que veut dire le résultat, en une phrase. */
  repere?: string;
}

export interface ProtocoleTest {
  id: string;
  nom: string;
  famille: FamilleTest;
  /** Ce que le test mesure, en une phrase. */
  objectif: string;
  /** Durée du test sur place, en minutes. */
  duree: number;
  niveau: 'tous' | 'débutant' | 'confirmé' | 'sportif' | 'senior' | 'enfant';
  materiel: string[];
  /** Les étapes, dans l'ordre. */
  deroule: string[];
  conseils?: string[];
  securite?: string[];
  champs: ChampTest[];
  /** Les profils dont le calcul a besoin (sexe, âge, poids, taille). */
  besoin?: (keyof ProfilTest)[];
  calcul?: (v: Valeurs, p: ProfilTest) => Resultat[];
  /** Le sens du progrès pour le résultat principal. */
  mieux: 'haut' | 'bas';
  /** Chrono intégré : compte à rebours (secondes) ou chronomètre libre. */
  chrono?: { type: 'rebours'; secondes: number } | { type: 'libre' };
  /** Test à bips (palier par palier) : vitesse de départ, gain par palier, durée d'un palier, distance de la navette. */
  bips?: { depart: number; gain: number; palier: number; navette?: number; fractionne?: { effort: number; repos: number } };
  /** Métronome intégré, en battements par minute (step tests, pompes en cadence). */
  metronome?: number;
  /** Source du protocole ou de la formule. */
  source?: string;
}

// --- Petites aides de calcul -----------------------------------------------------------------------------------

export const num = (v: Valeurs, id: string): number | undefined => {
  const x = v[id];
  return typeof x === 'number' && Number.isFinite(x) ? x : undefined;
};

export const arrondir = (x: number, d = 1) => Math.round(x * 10 ** d) / 10 ** d;

/** Niveau selon des seuils croissants : [faible, moyen, bon, excellent] (sens « plus c'est haut, mieux c'est »). */
export function seuils(x: number, s: [number, number, number], sens: 'haut' | 'bas' = 'haut'): Niveau {
  const [a, b, c] = s;
  if (sens === 'haut') return x >= c ? 'excellent' : x >= b ? 'bon' : x >= a ? 'moyen' : 'faible';
  return x <= a ? 'excellent' : x <= b ? 'bon' : x <= c ? 'moyen' : 'faible';
}

export const LIBELLE_NIVEAU: Record<Niveau, string> = {
  excellent: 'Excellent',
  bon: 'Bon',
  moyen: 'Moyen',
  faible: 'À travailler',
  alerte: 'À surveiller',
};

/** Écart gauche / droite en % du meilleur côté (indice de symétrie). */
export function asymetrie(g: number | undefined, d: number | undefined): Resultat | undefined {
  if (g === undefined || d === undefined || Math.max(g, d) <= 0) return undefined;
  const ecart = (Math.abs(g - d) / Math.max(g, d)) * 100;
  return {
    libelle: 'Écart gauche / droite',
    valeur: arrondir(ecart, 0),
    unite: '%',
    decimales: 0,
    niveau: ecart <= 10 ? 'bon' : ecart <= 15 ? 'moyen' : 'alerte',
    repere: ecart <= 10 ? 'Côtés équilibrés (moins de 10 %).' : 'Écart de plus de 10 % : travailler le côté le plus faible.',
  };
}

/** Densité corporelle → % de masse grasse (formule de Siri). */
export const siri = (densite: number) => 495 / densite - 450;

export function niveauMasseGrasse(pct: number, sexe?: Sexe): Pick<Resultat, 'niveau' | 'repere'> {
  const [a, b, c] = sexe === 'femme' ? [21, 25, 32] : [14, 18, 25];
  if (pct < a) return { niveau: 'excellent', repere: 'Masse grasse basse (profil athlétique).' };
  if (pct < b) return { niveau: 'bon', repere: 'Masse grasse dans la zone saine et sportive.' };
  if (pct < c) return { niveau: 'moyen', repere: 'Masse grasse dans la moyenne.' };
  return { niveau: 'faible', repere: 'Masse grasse élevée : un levier pour la santé.' };
}

/** VO2max (ml/kg/min) → niveau, selon le sexe et l'âge (repères généraux ACSM, arrondis). */
export function niveauVo2(vo2: number, p: ProfilTest): Pick<Resultat, 'niveau' | 'repere'> {
  const age = p.age ?? 35;
  const baseH = age < 30 ? 42 : age < 40 ? 40 : age < 50 ? 37 : age < 60 ? 34 : 30;
  const base = p.sexe === 'femme' ? baseH - 6 : baseH;
  const n = seuils(vo2, [base - 6, base, base + 8]);
  const textes: Record<Niveau, string> = {
    excellent: 'Capacité aérobie très au-dessus de la moyenne de son âge.',
    bon: 'Capacité aérobie au-dessus de la moyenne de son âge.',
    moyen: 'Capacité aérobie dans la moyenne de son âge.',
    faible: 'Capacité aérobie sous la moyenne de son âge : belle marge de progrès.',
    alerte: '',
  };
  return { niveau: n, repere: textes[n] };
}
