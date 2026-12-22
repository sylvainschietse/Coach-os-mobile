// Recettes côté client : rangées par moment du repas, comme les programmes du coach le sont par thème et les
// newsletters par catégorie. Deux filtres en plus : le temps total et les calories d'une portion.

export type ThemeRecette = { cle: string; nom: string; accroche: string; couleur: string };

/** Dans l'ordre de la journée. La clé est celle du repas principal de la recette (`meal`). */
export const THEMES_RECETTES: readonly ThemeRecette[] = [
  { cle: 'sucre', nom: 'Petit déjeuner sucré', accroche: 'Porridges, pancakes, bowls pour bien démarrer', couleur: '#E0920F' },
  { cle: 'sale', nom: 'Petit déjeuner salé', accroche: 'Œufs, tartines, de quoi tenir jusqu’à midi', couleur: '#E5512A' },
  { cle: 'plat', nom: 'Déjeuner et dîner', accroche: 'Plats complets, du rapide au mijoté', couleur: '#2E7D4F' },
  { cle: 'collation', nom: 'Collations', accroche: 'Entre deux repas ou après la séance', couleur: '#3556A6' },
];

/** Range les recettes par moment du repas, dans l'ordre de la journée ; les moments vides sont omis. */
export function parMoment<T extends { meal: string }>(recettes: readonly T[]): { theme: ThemeRecette; recettes: T[] }[] {
  return THEMES_RECETTES.map((t) => ({ theme: t, recettes: recettes.filter((r) => r.meal === t.cle) })).filter((g) => g.recettes.length > 0);
}

export const TEMPS = [
  { cle: '', libelle: 'Tous les temps' },
  { cle: '15', libelle: '15 min ou moins' },
  { cle: '30', libelle: '30 min ou moins' },
  { cle: '45', libelle: '45 min ou moins' },
];

export const CALORIES = [
  { cle: '', libelle: 'Toutes les calories' },
  { cle: '0-300', libelle: 'Moins de 300 kcal' },
  { cle: '300-500', libelle: '300 à 500 kcal' },
  { cle: '500-700', libelle: '500 à 700 kcal' },
  { cle: '700-', libelle: 'Plus de 700 kcal' },
];

/** Temps total (min) dans la limite choisie ; une recette sans temps connu passe. */
export const dansLeTemps = (minutes: number, temps: string) => !temps || !minutes || minutes <= Number(temps);

/** Calories d'une portion dans la tranche « min-max » choisie (bornes : min incluse, max exclue). */
export function dansLesCalories(kcal: number, tranche: string): boolean {
  if (!tranche) return true;
  const [min, max] = tranche.split('-');
  return kcal >= Number(min || 0) && (!max || kcal < Number(max));
}
