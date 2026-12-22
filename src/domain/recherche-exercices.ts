// Progrès › Ma force et Fiche client › Suivi : retrouver vite un exercice parmi ceux du client, sans les faire défiler
// un par un. Règles pures : les suggestions du haut, et la recherche.
import { sansAccents } from './programmes';

export interface ExerciceSuivi {
  exerciceId: string;
  nom: string;
  points: { date: string }[];
}

/** Combien de fois chaque exercice a été ouvert sur cet appareil (par exerciceId). */
export type Consultations = Record<string, number>;

const derniere = (e: ExerciceSuivi) => e.points.reduce((d, p) => (p.date > d ? p.date : d), '');

/**
 * Les exercices proposés en premier : ceux qu'on regarde le plus souvent, puis l'ordre reçu (celui de l'écran :
 * par exemple les exercices où le client progresse le plus). Au début, rien n'est encore regardé : l'ordre reçu décide.
 */
export function suggestionsExercices<T extends ExerciceSuivi>(exercices: T[], consultations: Consultations, nombre = 4): T[] {
  // Le tri de JavaScript est stable : à égalité de consultations, l'ordre reçu est gardé.
  return [...exercices].sort((a, b) => (consultations[b.exerciceId] ?? 0) - (consultations[a.exerciceId] ?? 0)).slice(0, nombre);
}

/** Les exercices faits le plus souvent d'abord, puis les plus récents : un bon ordre quand rien n'a encore été regardé. */
export function parFrequence<T extends ExerciceSuivi>(exercices: T[]): T[] {
  return [...exercices].sort((a, b) => b.points.length - a.points.length || derniere(b).localeCompare(derniere(a)) || a.nom.localeCompare(b.nom, 'fr'));
}

/**
 * Recherche sans accents ni majuscules : chaque mot tapé doit être le début d'un mot du nom (« dév » trouve
 * « Développé couché », pas « Cercles de hanche »). Les noms qui commencent par la
 * recherche d'abord, puis les plus consultés, puis l'ordre alphabétique. Sans recherche : tous, de A à Z.
 */
export function chercherExercices<T extends ExerciceSuivi>(exercices: T[], recherche: string, consultations: Consultations = {}): T[] {
  const mots = sansAccents(recherche).split(/\s+/).filter(Boolean);
  const alpha = (a: T, b: T) => a.nom.localeCompare(b.nom, 'fr');
  if (!mots.length) return [...exercices].sort(alpha);
  const debut = (e: T) => (sansAccents(e.nom).startsWith(mots.join(' ')) ? 0 : sansAccents(e.nom).startsWith(mots[0]) ? 1 : 2);
  return exercices
    .filter((e) => {
      const motsNom = sansAccents(e.nom).split(/[^a-z0-9]+/).filter(Boolean);
      return mots.every((m) => motsNom.some((n) => n.startsWith(m)));
    })
    .sort((a, b) => debut(a) - debut(b) || (consultations[b.exerciceId] ?? 0) - (consultations[a.exerciceId] ?? 0) || alpha(a, b));
}

/** La dernière fois que l'exercice a été fait, pour l'afficher à côté du nom. */
export function derniereFois(e: ExerciceSuivi): string | undefined {
  return derniere(e) || undefined;
}
