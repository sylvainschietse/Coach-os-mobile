// Options de « Ma semaine » choisies avant « Proposer mes 7 jours » : goût du petit-déjeuner et des collations,
// style de la semaine. Gardées sur le téléphone ; les régimes « sans … » restent dans le profil (Mes objectifs).
import type { Preferences } from './calcul';

export type OptionsSemaine = Pick<Preferences, 'petitDej' | 'collation' | 'style'>;

export const GOUTS: { cle: Preferences['petitDej']; libelle: string }[] = [
  { cle: 'les2', libelle: 'Les 2' },
  { cle: 'sucre', libelle: 'Sucré' },
  { cle: 'sale', libelle: 'Salé' },
];
export const STYLES: { cle: Preferences['style']; libelle: string; detail: string }[] = [
  { cle: 'varie', libelle: 'Varié', detail: 'Un repas différent à chaque fois : plus de choix, plus de cuisine et une liste de courses plus longue.' },
  {
    cle: 'economique',
    libelle: 'Économique',
    detail: 'Quelques recettes cuisinées plusieurs fois dans la semaine : les mêmes ingrédients servent souvent, la liste de courses est plus courte.',
  },
  {
    cle: 'antigaspi',
    libelle: 'Anti-gaspi',
    detail: 'Un dîner différent chaque soir, cuisiné en double : les restes font le déjeuner du lendemain. Moins de cuisine, rien ne se perd.',
  },
];

const parmi = <T extends string>(v: unknown, liste: { cle: T }[], defaut: T): T => (liste.some((o) => o.cle === v) ? (v as T) : defaut);

/** Les options gardées sur le téléphone, ou celles du profil quand il n'y a rien (ou un contenu illisible). */
export function lireOptionsSemaine(brut: string | null, p: Partial<OptionsSemaine> = {}): OptionsSemaine {
  let o: Record<string, unknown> = {};
  try {
    const lu = JSON.parse(brut || '{}');
    if (lu && typeof lu === 'object') o = lu;
  } catch {
    // Contenu illisible : on garde le profil.
  }
  return {
    petitDej: parmi(o.petitDej, GOUTS, p.petitDej ?? 'les2'),
    collation: parmi(o.collation, GOUTS, p.collation ?? 'les2'),
    style: parmi(o.style, STYLES, p.style ?? 'economique'),
  };
}
