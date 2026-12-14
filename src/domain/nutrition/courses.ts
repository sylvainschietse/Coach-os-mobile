// Liste de courses à emporter au magasin : ce que le client a déjà mis dans son panier, et le texte qu'il envoie par message.
import type { GroceryItem } from './operations';

/** Ne garde que les articles cochés encore présents dans la liste (une recette retirée fait disparaître ses articles). */
export function cocheesValides(items: Pick<GroceryItem, 'key'>[], cochees: string[]): string[] {
  const cles = new Set(items.map((i) => i.key));
  return [...new Set(cochees)].filter((c) => cles.has(c));
}

/** Lit la valeur enregistrée sur le téléphone : une liste de clés, sinon rien. */
export function lireCochees(brut: string | null): string[] {
  try {
    const v: unknown = JSON.parse(brut || '[]');
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

const dateCourte = (semaine: string) =>
  new Date(semaine + 'T12:00:00Z').toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', timeZone: 'UTC' });

/**
 * Texte de la liste à envoyer par WhatsApp ou SMS. Les articles déjà dans le panier sont laissés de côté, sauf s'ils le
 * sont tous : la liste entière part alors, pour la garder ou la passer à quelqu'un d'autre.
 */
export function texteListeCourses(items: (Pick<GroceryItem, 'key' | 'label' | 'purchase'> & { product?: { id: string } })[], cochees: string[], semaine: string): string {
  const pris = new Set(cochees);
  const restants = items.filter((i) => !pris.has(i.key));
  const { aAcheter, placard } = separerPlacard(restants.length ? restants : items);
  const ligne = (i: Pick<GroceryItem, 'label' | 'purchase'>) => `- ${i.label} : ${i.purchase}`;
  const lignes = [...aAcheter.map(ligne), ...(placard.length ? ['', 'À vérifier dans le placard :', ...placard.map(ligne)] : [])];
  const titre = `Liste de courses · semaine du ${dateCourte(semaine)}`;
  const reste = restants.length && restants.length < items.length ? ` (${restants.length} article${restants.length > 1 ? 's' : ''} restant${restants.length > 1 ? 's' : ''})` : '';
  return [titre + reste, '', ...lignes].join('\n');
}

const sansAccents = (t: string) => t.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
// Ce qu'on a en général déjà chez soi et qui dure des mois : épices, herbes séchées, huiles, vinaigres, sauces, sucre, farine…
const PLACARD =
  /\b(sel|poivre noir|poivre blanc|poivre moulu|epices?|cumin|curcuma|paprika|cannelle|muscade|gingembre (en )?poudre|piment (en )?poudre|poudre de piment|curry en poudre|garam masala|cardamome|clous? de girofle|coriandre (en )?poudre|coriandre moulue|herbes de provence|origan seche|thym seche|basilic seche|romarin seche|feuilles? de laurier|laurier|extrait de vanille|gousses? de vanille|extrait|seche ou moulue?|levure chimique|bicarbonate|farine|fecule|maizena|sucre|miel|sirop d'erable|sirop dore|sirop d'agave|sauce ponzu|sauce hoisin|sauce teriyaki|pate de korma|pate de tikka|huiles?|vinaigre|sauce soja|sauce de poisson|sauce worcestershire|sauce piquante|tabasco|sriracha|ketchup|moutarde|mirin|cubes? de bouillon|bouillon de legumes|bouillon de poulet|bouillon en poudre|poudre de bouillon|concentre de bouillon|pate de curry|pate de chipotle|harissa|tahini|graines de sesame|cacao en poudre)\b/;
const PRODUITS_PLACARD = /^(spice:|oil$|vinegar|salt|soySauce|honey|sugar|flour|bakingPowder|stock)/;

/** Produit de placard : à vérifier chez soi plutôt qu'à acheter chaque semaine. */
export function estPlacard(i: Pick<GroceryItem, 'label'> & { product?: { id: string } }): boolean {
  return PLACARD.test(sansAccents(i.label)) || (!!i.product && PRODUITS_PLACARD.test(i.product.id));
}

/** Les articles à acheter d'abord, puis ceux du placard. */
export function separerPlacard<T extends Pick<GroceryItem, 'label'> & { product?: { id: string } }>(items: T[]): { aAcheter: T[]; placard: T[] } {
  const placard = items.filter(estPlacard);
  return { aAcheter: items.filter((i) => !placard.includes(i)), placard };
}
