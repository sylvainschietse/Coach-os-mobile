// Suivi de la course à pied : ce qui a été couru (séances notées et sorties de la montre), volume par semaine,
// alerte quand une sortie dépasse de plus de 10 % la plus longue du mois d'avant (Frandsen et al., BJSM 2025),
// et chronos qui laissent penser que la VMA a monté.
import type { Activite } from './activites';
import { allureLisible, vmaDepuisCourse } from './allures';
import { ajouterJours, jourParis } from './entrainement';
import type { RealisationLue } from './entrainement-etat';

export interface SortieCourse {
  /** AAAA-MM-JJ, heure de Paris. */
  jour: string;
  dureeS: number;
  distanceM?: number;
  source: 'seance' | 'montre';
  titre: string;
}

export const COURSE = /course|footing|jogging|running|fractionn|sortie longue|\bvma\b|seuil/i;

/** « 45:00 », « 1:05:30 » ou un nombre de secondes ; null si illisible. */
export function lireDuree(texte: string): number | null {
  const t = texte.trim().replace(',', '.');
  if (!t) return null;
  if (t.includes(':')) {
    const morceaux = t.split(':');
    if (morceaux.length > 3 || morceaux.some((m) => !/^\d{1,3}$/.test(m))) return null;
    const n = morceaux.map(Number);
    if (n.slice(1).some((x) => x > 59)) return null;
    return n.reduce((total, x) => total * 60 + x, 0);
  }
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

/** Allure au km d'une série (durée en s, distance en m) ; rien sous 2:00 /km ou au-dessus de 20:00 /km (saisie probablement fausse). */
export function allureDeSerie(dureeS: number | undefined, distanceM: number | undefined): number | null {
  if (!dureeS || !distanceM || dureeS <= 0 || distanceM <= 0) return null;
  const s = dureeS / (distanceM / 1000);
  return s >= 120 && s <= 1200 ? s : null;
}

/** Compare une allure réelle à la cible du coach (allures en s/km : `rapide` < `lent`), avec 5 s de marge. */
export function comparerAllure(reelle: number, cible: { rapide: number; lent: number }): 'trop-vite' | 'dans-la-cible' | 'trop-lent' {
  if (reelle < cible.rapide - 5) return 'trop-vite';
  if (reelle > cible.lent + 5) return 'trop-lent';
  return 'dans-la-cible';
}

/** Séances notées (exercices de course) et sorties de la montre ; un jour avec une sortie montre ne compte pas deux fois. */
export function sortiesCourse(realisations: RealisationLue[], activites: Activite[]): SortieCourse[] {
  const montre: SortieCourse[] = activites
    .filter((a) => (a.sport === 'course' || a.sport === 'trail') && a.dureeS > 0)
    .map((a) => ({ jour: jourParis(a.debut), dureeS: a.dureeS, distanceM: a.distanceM, source: 'montre', titre: a.titre || 'Course' }));
  const joursMontre = new Set(montre.map((m) => m.jour));
  const seances: SortieCourse[] = [];
  for (const r of realisations) {
    let dureeS = 0;
    let distanceM = 0;
    for (const s of r.series) {
      if (!COURSE.test(r.noms[s.ligneId] ?? '')) continue;
      dureeS += Number(s.valeurs.duree) || 0;
      distanceM += Number(s.valeurs.distance) || 0;
    }
    const jour = jourParis(r.fin);
    if (dureeS > 0 && !joursMontre.has(jour)) seances.push({ jour, dureeS, distanceM: distanceM || undefined, source: 'seance', titre: r.seanceTitre });
  }
  return [...montre, ...seances].sort((a, b) => b.jour.localeCompare(a.jour));
}

/** Lundi de la semaine d'un jour AAAA-MM-JJ. */
export function lundiDe(jour: string): string {
  const d = new Date(`${jour}T12:00:00Z`).getUTCDay();
  return ajouterJours(jour, -((d + 6) % 7));
}

export interface SemaineCourse {
  lundi: string;
  minutes: number;
  km: number;
  sorties: number;
}

/** Les `n` dernières semaines (lundi → dimanche), la plus ancienne d'abord, semaines vides comprises. */
export function volumeParSemaine(sorties: SortieCourse[], jour: string, n = 8): SemaineCourse[] {
  const derniere = lundiDe(jour);
  const semaines = Array.from({ length: n }, (_, i) => ({ lundi: ajouterJours(derniere, -7 * (n - 1 - i)), minutes: 0, km: 0, sorties: 0 }));
  for (const s of sorties) {
    const w = semaines.find((x) => x.lundi === lundiDe(s.jour));
    if (!w) continue;
    w.minutes += s.dureeS / 60;
    w.km += (s.distanceM ?? 0) / 1000;
    w.sorties += 1;
  }
  return semaines.map((w) => ({ ...w, minutes: Math.round(w.minutes), km: Math.round(w.km * 10) / 10 }));
}

export interface AlerteSortie {
  sortie: SortieCourse;
  /** Plus longue sortie des 30 jours d'avant (même mesure). */
  avant: number;
  mesure: 'km' | 'min';
  hausse: number;
}

/**
 * Sorties des 14 derniers jours plus longues de plus de 10 % que la plus longue des 30 jours d'avant.
 * La distance sert quand elle est connue des deux côtés, sinon la durée.
 */
export function alertesSortieLongue(sorties: SortieCourse[], jour: string): AlerteSortie[] {
  const alertes: AlerteSortie[] = [];
  const debut = ajouterJours(jour, -13);
  for (const s of sorties.filter((x) => x.jour >= debut && x.jour <= jour)) {
    const fenetre = sorties.filter((x) => x.jour < s.jour && x.jour >= ajouterJours(s.jour, -30));
    if (!fenetre.length) continue;
    const parKm = !!s.distanceM && fenetre.every((x) => !!x.distanceM);
    const valeur = parKm ? s.distanceM! / 1000 : s.dureeS / 60;
    const avant = Math.max(...fenetre.map((x) => (parKm ? x.distanceM! / 1000 : x.dureeS / 60)));
    if (avant > 0 && valeur > avant * 1.1) alertes.push({ sortie: s, avant: Math.round(avant * 10) / 10, mesure: parKm ? 'km' : 'min', hausse: Math.round((valeur / avant - 1) * 100) });
  }
  return alertes;
}

export interface ChronoPrometteur {
  sortie: SortieCourse;
  vma: number;
  allure: string;
}

/**
 * Courses d'au moins 3 km des 60 derniers jours dont le chrono donne une VMA plus haute que la VMA actuelle :
 * courir aussi vite prouve une VMA au moins égale (une sortie facile donne une VMA trop basse, elle est ignorée).
 */
export function chronosPrometteurs(sorties: SortieCourse[], vmaActuelle: number | undefined, depuis: string, jour: string): ChronoPrometteur[] {
  return sorties
    .filter((s) => s.jour > depuis && s.jour >= ajouterJours(jour, -60) && (s.distanceM ?? 0) >= 3000)
    .map((s) => ({ sortie: s, vma: vmaDepuisCourse(s.distanceM!, s.dureeS) }))
    .filter((x): x is { sortie: SortieCourse; vma: number } => !!x.vma && (!vmaActuelle || x.vma >= vmaActuelle + 0.2))
    .sort((a, b) => b.vma - a.vma)
    .slice(0, 3)
    .map((x) => ({ ...x, allure: allureLisible(x.sortie.dureeS / (x.sortie.distanceM! / 1000)) }));
}

/** Sortie de la montre du jour, pour remplir une ligne de course d'un seul bloc (footing, sortie longue). */
export function sortieMontreDuJour(activites: Activite[], jour: string): Activite | undefined {
  return activites
    .filter((a) => (a.sport === 'course' || a.sport === 'trail') && a.dureeS > 0 && jourParis(a.debut) === jour)
    .sort((a, b) => b.dureeS - a.dureeS)[0];
}
