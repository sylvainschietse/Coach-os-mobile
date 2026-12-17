// Retour du coach sur une photo d'assiette : le client envoie la photo analysée dans la messagerie, le coach
// y répond d'un geste. Rien de nouveau en base : c'est un message avec photo, reconnu à son début de texte.
import type { Message } from './messagerie';

/** Début du texte d'une assiette envoyée au coach : c'est ce qui la distingue d'une photo ordinaire. */
export const MARQUE_ASSIETTE = '🍽️ Mon assiette';

export type AlimentAssiette = { nom: string; quantiteG: number };

/** « 🍽️ Mon assiette au déjeuner : poulet (150 g), riz (120 g). Environ 620 kcal. » */
export function texteAssiette(au: string | undefined, aliments: AlimentAssiette[], kcal: number): string {
  const liste = aliments.map((a) => `${a.nom} (${Math.round(a.quantiteG)} g)`).join(', ');
  const debut = au ? `${MARQUE_ASSIETTE} ${au}` : MARQUE_ASSIETTE;
  const corps = liste ? ` : ${liste}.` : '.';
  return `${debut}${corps}${kcal > 0 ? ` Environ ${Math.round(kcal)} kcal.` : ''}`;
}

export const estAssiette = (m: Message) => m.auteur === 'client' && !!m.pieceChemin && !!m.texte?.startsWith(MARQUE_ASSIETTE);

/** Réponses du coach en un geste. Il peut toujours écrire autre chose dans le champ du bas. */
export const REPONSES_RAPIDES = [
  'Belle assiette, bien équilibrée 👍',
  'Ajoute une portion de légumes 🥦',
  'Il manque un peu de protéines 💪',
  'Portion un peu grosse, réduis les féculents',
  'Pense à boire de l’eau avec 💧',
] as const;

/** Le texte envoyé au client quand le coach choisit une réponse rapide. */
export const texteRetour = (reponse: string) => `Retour sur ton assiette : ${reponse}`;

/**
 * Assiettes encore sans retour du coach : aucune réponse du coach ne les suit dans le fil.
 * Le fil est trié du plus ancien au plus récent.
 */
export function assiettesSansRetour(fil: Message[]): Set<string> {
  const ids = new Set<string>();
  for (const m of fil) {
    if (m.auteur === 'coach') ids.clear();
    else if (estAssiette(m)) ids.add(m.id);
  }
  return ids;
}
