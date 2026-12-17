// Capture d'écran de l'appli d'une balance (Renpho Health, Withings…) : ce que la lecture par l'IA renvoie, et comment
// on en tire des mesures à proposer au client. Règles pures, sans écran ni base.
import { CHAMPS_MENSURATIONS, formaterNombre, type ChampMensuration } from './suivi';

/** Réponse de la fonction lire-balance : null pour une mesure absente de la capture. */
export interface LectureCapture {
  date?: string | null;
  poidsKg?: number | null;
  masseGrassePct?: number | null;
  masseMaigreKg?: number | null;
  muscleSquelettiquePct?: number | null;
  graisseViscerale?: number | null;
  graisseSousCutaneePct?: number | null;
  /** Renpho affiche l'eau en % : convertie en kg avec le poids. */
  eauCorporellePct?: number | null;
  eauCorporelleKg?: number | null;
  masseOsseuseKg?: number | null;
  proteinesPct?: number | null;
  metabolismeBaseKcal?: number | null;
  ageMetabolique?: number | null;
  remarque?: string | null;
}

const DIRECTS: ChampMensuration[] = [
  'poidsKg',
  'masseGrassePct',
  'masseMaigreKg',
  'muscleSquelettiquePct',
  'graisseViscerale',
  'graisseSousCutaneePct',
  'eauCorporelleKg',
  'masseOsseuseKg',
  'proteinesPct',
  'metabolismeBaseKcal',
  'ageMetabolique',
];

const dateValide = (d: string | null | undefined, aujourdhui: string) =>
  !!d && /^\d{4}-\d{2}-\d{2}$/.test(d) && Number.isFinite(Date.parse(`${d}T12:00:00Z`)) && d <= aujourdhui && d >= '2015-01-01';

/**
 * Valeurs à mettre dans le formulaire de saisie (au format du clavier français), et la date de la pesée si elle est lisible
 * et plausible. Une valeur hors des bornes de la saisie est laissée vide : le client la notera lui-même.
 */
export function saisieDepuisCapture(l: LectureCapture, aujourdhui: string): { valeurs: Partial<Record<ChampMensuration, string>>; date?: string; lues: number } {
  const brutes: Partial<Record<ChampMensuration, number>> = {};
  for (const cle of DIRECTS) {
    const v = l[cle as keyof LectureCapture];
    if (typeof v === 'number' && Number.isFinite(v)) brutes[cle] = v;
  }
  if (brutes.eauCorporelleKg === undefined && typeof l.eauCorporellePct === 'number' && brutes.poidsKg !== undefined)
    brutes.eauCorporelleKg = (l.eauCorporellePct * brutes.poidsKg) / 100;

  const valeurs: Partial<Record<ChampMensuration, string>> = {};
  for (const c of CHAMPS_MENSURATIONS) {
    const v = brutes[c.cle];
    if (v === undefined || v < c.min || v > c.max) continue;
    valeurs[c.cle] = formaterNombre(c.cle === 'metabolismeBaseKcal' || c.cle === 'ageMetabolique' ? Math.round(v) : v);
  }
  return { valeurs, date: dateValide(l.date, aujourdhui) ? l.date! : undefined, lues: Object.keys(valeurs).length };
}
