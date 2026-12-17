import type { Conservation, Etape, Ingredient, Recipe, Variant } from './recettes';

/** « 1 h 30 », « 45 min ». */
export function duree(min: number) {
  const m = Math.round(min);
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  return m % 60 ? `${h} h ${String(m % 60).padStart(2, '0')}` : `${h} h`;
}

/** Une étape où l’on peut s’éloigner : repos, four, ou mijotage à feu doux de 10 min et plus (remuer de temps en temps). */
export function sansSurveillance(e: Etape) {
  return e.actif === false || e.type === 'repos' || (e.type === 'four' && e.min >= 10) || (e.type === 'cuisson' && e.feu === 'doux' && e.min >= 10);
}

/** Repère affiché sous une étape : durée, feu ou four, et si on peut s’éloigner. */
export function detailEtape(e: Etape) {
  const morceaux: string[] = [];
  if (e.min > 0) morceaux.push(duree(e.min));
  if (e.feu) morceaux.push(`feu ${e.feu}`);
  if (e.four) morceaux.push(`four ${e.four} °C`);
  if (sansSurveillance(e) && e.min > 0) morceaux.push(e.type === 'cuisson' ? 'remuer de temps en temps' : 'sans surveillance');
  return morceaux.join(' · ');
}

/** Temps où l’on est aux fourneaux, et temps d’attente (repos, mijotage, four) pendant lequel on peut faire autre chose. */
export function tempsFiche(etapes: Etape[]) {
  let actif = 0,
    attente = 0;
  for (const e of etapes) {
    if (sansSurveillance(e)) attente += e.min;
    else actif += e.min;
  }
  return { actif, attente };
}

export function texteTemps(etapes: Etape[]) {
  const { actif, attente } = tempsFiche(etapes);
  return `Aux fourneaux : ${duree(actif)}` + (attente ? ` · mijotage, four ou repos : ${duree(attente)}` : '');
}

export function texteConservation(c: Conservation, cuit = true) {
  const frigo = c.frigo <= 1 ? 'À manger dans la journée' : `Se garde ${c.frigo} jours au frigo (boîte fermée${cuit ? ', refroidi en moins de 2 h' : ''})`;
  return `${frigo} · ${c.congel ? 'se congèle' : 'ne se congèle pas'}. ${c.rechauffer}`;
}

const FRACTIONS: [number, string][] = [
  [0.25, '¼'],
  [1 / 3, '⅓'],
  [0.5, '½'],
  [2 / 3, '⅔'],
  [0.75, '¾'],
];
const virgule = (x: number) => x.toLocaleString('fr-FR', { maximumFractionDigits: 1 });

/** Nombre lisible en cuisine : fractions pour les pièces et les cuillères, arrondi au gramme ou à 5 g au-delà de 100 g. */
export function nombreLisible(q: number, unite: string) {
  if (unite === 'ml' && q >= 10) return virgule(q < 100 ? Math.round(q / 5) * 5 : Math.round(q / 10) * 10);
  if (unite === 'g' || unite === 'ml') {
    if (q >= 100) return virgule(Math.round(q / 5) * 5);
    if (q >= 10) return virgule(Math.round(q));
    return virgule(Math.max(0.5, Math.round(q * 2) / 2));
  }
  const entier = Math.floor(q + 0.08),
    reste = q - entier;
  const [v, f] = FRACTIONS.reduce((m, x) => (Math.abs(reste - x[0]) < Math.abs(reste - m[0]) ? x : m));
  if (reste < 0.09) return String(Math.max(entier, 0) || '¼');
  if (Math.abs(reste - v) < 0.09) return entier ? `${entier} ${f}` : f;
  return virgule(Math.round(q * 2) / 2);
}

/** « 200 g », « ½ c. à café », « ≈ 6 ml », « selon ton goût ». */
export function quantiteTexte(i: Pick<Ingredient, 'quantity' | 'unit' | 'amountApprox'>, portions = 1) {
  if (i.quantity === null || i.quantity === undefined) return 'selon ton goût';
  if (i.unit.startsWith('c. à') && i.quantity * portions < 0.2) return 'une pincée';
  const u = i.unit === 'pièce' ? '' : ' ' + i.unit;
  return (i.amountApprox ? '≈ ' : '') + nombreLisible(i.quantity * portions, i.unit) + u;
}

/** Ingrédients à sortir pour chaque étape. Vide pour une version qui a ses propres étapes. */
export function ingredientsDesEtapes(r: Recipe, v: Variant): Ingredient[][] {
  if (v.steps || !r.etapes || v.ingredients.length !== r.variants[0].ingredients.length) return [];
  return r.etapes.map((e) => (e.ing ?? []).map((k) => v.ingredients[k]).filter(Boolean));
}

/** Gâteau, cake, muffins : ça se cuit en entier. Les étapes donnent alors les quantités du moule entier, pas d'une part. */
export function seCuitEnEntier(r: Pick<Recipe, 'meals' | 'method' | 'yield'>) {
  return r.method === 'Four' && !r.meals.includes('plat') && r.yield > 1;
}
