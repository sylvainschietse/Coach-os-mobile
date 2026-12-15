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

type ArticleListe = Pick<GroceryItem, 'key' | 'label' | 'purchase'> & { needed?: string; product?: { id: string } };

/** Les rayons d'un supermarché, dans l'ordre où on les traverse en général. Le placard (à vérifier chez soi) vient à part. */
export const RAYONS = ['Fruits et légumes', 'Viandes, poissons et œufs', 'Frais : crèmerie et tofu', 'Surgelés', 'Épicerie'] as const;
export type Rayon = (typeof RAYONS)[number];
export const ICONES_RAYON: Record<Rayon | 'Placard', string> = {
  'Fruits et légumes': '🥕',
  'Viandes, poissons et œufs': '🍗',
  'Frais : crèmerie et tofu': '🧀',
  Surgelés: '❄️',
  Épicerie: '🥫',
  Placard: '🧂',
};
const SURGELE = /surgel|congel|frozen/;
const EPICERIE =
  /conserve|boite|bocal|en pot|coulis|concentre|seche|sechee|\bsecs?\b|moulu|poudre|\bpates?\b|\briz\b|quinoa|boulgour|semoule|couscous|freekeh|flocons|nouilles|farine|chapelure|lentilles|pois chiches|haricots (rouges|noirs|blancs|frits)|legumineuses|graines|noix|amandes|cacahuete|noisette|fruits a coque|chocolat|cacao|sirop|sauce|\bcoco\b|whey|proteine|\bpain|brioche|wrap|tortilla|biscuit|cereale|muesli|granola|dattes|goji|olives?\b|assaisonnement|capres|anis|gochujang|sambal|safran|\beau\b|\bjus\b/;
const VIANDE = /poulet|dinde|boeuf|\bveau\b|porc|agneau|jambon|lardon|bacon|chorizo|saucisse|steak|saumon|thon|cabillaud|colin|merlu|eglefin|truite|crevette|poisson|fruits de mer|moules|calamar|\boeufs?\b/;
const FRAIS = /\blait\b|yaourt|fromage|cheese|feta|parmesan|mozzarella|cheddar|ricotta|halloumi|creme|beurre|margarine|skyr|tofu|tempeh|seitan|boisson (au |a l'|d')?(soja|avoine|amande)|houmous/;

/** Rayon d'un article, d'après son nom : de quoi suivre la liste dans l'ordre du magasin. */
export function rayonDe(i: Pick<GroceryItem, 'label'>): Rayon {
  const t = sansAccents(i.label.replace(/œ/gi, 'oe'));
  if (SURGELE.test(t)) return 'Surgelés';
  if (/bouillon|vinaigre|huile|sucre|miel|epice/.test(t) || EPICERIE.test(t)) return 'Épicerie';
  if (VIANDE.test(t)) return 'Viandes, poissons et œufs';
  if (FRAIS.test(t)) return 'Frais : crèmerie et tofu';
  return 'Fruits et légumes';
}

/** Les articles rangés par rayon (rayons vides retirés), puis le placard. */
export function parRayon<T extends ArticleListe>(items: T[]): { rayon: Rayon | 'Placard'; articles: T[] }[] {
  const { aAcheter, placard } = separerPlacard(items);
  const groupes = RAYONS.map((rayon) => ({ rayon: rayon as Rayon | 'Placard', articles: aAcheter.filter((i) => rayonDe(i) === rayon) }));
  return [...groupes, { rayon: 'Placard' as const, articles: placard }].filter((g) => g.articles.length);
}

/** Ce que demandent les recettes, quand ça apporte quelque chose à côté de l'achat (décimales à la française). */
export function besoinUtile(i: { needed?: string; purchase: string }): string {
  if (!i.needed || i.needed === i.purchase || /^0 /.test(i.needed) || !/\d/.test(i.needed)) return '';
  return i.needed.replace(/(\d)\.(\d)/g, '$1,$2');
}

/**
 * Texte de la liste à envoyer par WhatsApp ou SMS : une case ☐ par article, rangé par rayon, avec la quantité à acheter
 * et, quand elle diffère, la quantité nécessaire pour les recettes. Les articles déjà dans le panier sont laissés de côté,
 * sauf s'ils le sont tous : la liste entière part alors, pour la garder ou la passer à quelqu'un d'autre.
 * Les *astérisques* mettent en gras dans WhatsApp ; dans un SMS ils restent discrets.
 */
export function texteListeCourses(items: ArticleListe[], cochees: string[], semaine: string): string {
  const pris = new Set(cochees);
  const restants = items.filter((i) => !pris.has(i.key));
  const liste = restants.length ? restants : items;
  const ligne = (i: ArticleListe) => {
    const besoin = besoinUtile(i) ? ` (pour les recettes : ${besoinUtile(i)})` : '';
    return `☐ ${i.label} : *${i.purchase}*${besoin}`;
  };
  const blocs = parRayon(liste).flatMap((g) => [
    '',
    `${ICONES_RAYON[g.rayon]} *${g.rayon === 'Placard' ? 'Placard : à vérifier chez toi' : g.rayon}*`,
    ...g.articles.map(ligne),
  ]);
  const titre = `🛒 *Liste de courses · semaine du ${dateCourte(semaine)}*`;
  const reste = restants.length && restants.length < items.length ? ` (${restants.length} article${restants.length > 1 ? 's' : ''} restant${restants.length > 1 ? 's' : ''})` : '';
  return [titre + reste, ...blocs].join('\n');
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

/** Les autres personnes qui mangent les mêmes repas : chacune une portion normale de recette (un enfant, une demi). */
export interface Foyer {
  adultes: number;
  enfants: number;
}
export const FOYER_SEUL: Foyer = { adultes: 0, enfants: 0 };
export const portionsFoyer = (f: Foyer) => f.adultes + f.enfants / 2;

/** Lit le foyer enregistré sur le téléphone ; valeurs bornées de 0 à 8. */
export function lireFoyer(brut: string | null): Foyer {
  try {
    const v = JSON.parse(brut || '{}') as Partial<Record<keyof Foyer, unknown>>;
    const borne = (x: unknown) => (typeof x === 'number' && Number.isInteger(x) ? Math.min(8, Math.max(0, x)) : 0);
    return { adultes: borne(v.adultes), enfants: borne(v.enfants) };
  } catch {
    return FOYER_SEUL;
  }
}

/** « Pour toi + 1 adulte et 2 enfants ». */
export function texteFoyer(f: Foyer): string {
  const parts = [f.adultes && `${f.adultes} adulte${f.adultes > 1 ? 's' : ''}`, f.enfants && `${f.enfants} enfant${f.enfants > 1 ? 's' : ''}`].filter(Boolean);
  return parts.length ? `Pour toi + ${parts.join(' et ')}` : 'Pour toi seul';
}

/** Part du plat cuit qui revient au client quand il cuisine pour tout le foyer, en %. */
export function partDuPlat(mesPortions: number, autres: number): number {
  return autres > 0 ? Math.round((mesPortions / (mesPortions + autres)) * 100) : 100;
}
