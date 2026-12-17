// lib/recipes.ts d'origine (N02, N03) : 200 recettes, variantes, filtres de préférences, proposition de semaine et courses.
// Repris tel quel ; seules les importations changent.
import raw from '@/data/nutrition/recipes.json';

import { Preferences, Target, macros as targetMacros } from './calcul';
import { applySwaps, buildGrocery, replacementOptions, proteinEquivalent, Swap } from './operations';
export type { Swap } from './operations';
export type Nutrition = { kcal: number; protein: number; carbs: number; fat: number };
export type Ingredient = {
  label: string;
  quantity: number | null;
  unit: string;
  original: string;
  descriptionFr?: string;
  animal: string;
  allergens: string[];
  foodKey: string;
  foodName: string;
  amount: number | null;
  amountUnit: string;
  amountApprox: boolean;
  proteinRef?: string;
  proteinGrams?: number | null;
  proteinApprox?: boolean;
  purchaseBasis?: string;
  optional?: boolean;
};
export type Variant = {
  id: string;
  label: string;
  diet: string;
  macros: Nutrition;
  ingredients: Ingredient[];
  notes: string[];
  presetSwaps?: Swap[];
  steps?: string[];
  adapted: boolean;
};
export type TypeEtape = 'prep' | 'cuisson' | 'four' | 'repos' | 'assemblage';
export type Etape = {
  t: string;
  type: TypeEtape;
  min: number;
  feu?: 'doux' | 'moyen' | 'vif';
  four?: number;
  actif?: boolean;
  /** Ingrédients (indices) utilisés pour la première fois à cette étape : affichés dessous avec leurs quantités. */
  ing?: number[];
};
export type Conservation = { frigo: number; congel: boolean; rechauffer: string };
export type Recipe = {
  id: string;
  name: string;
  meal: string;
  meals: string[];
  cuisine: string;
  cuisineGroup: string;
  method: string;
  prepMinutes: number;
  minutes: number;
  source: string;
  sourceName: string;
  rating: number;
  votes: number;
  checked: string;
  sourceYield: string;
  yield: number;
  summary: string;
  steps: string[];
  /** Fiche pas à pas : chaque étape avec son type, sa durée (min), le feu ou la température du four. */
  etapes?: Etape[];
  /** Combien de jours au frigo, congélation possible, comment réchauffer. */
  conservation?: Conservation;
  /** Recette tirée du guide Nutrition sportive végétale : sa page dans le PDF. */
  guidePage?: number;
  photo?: { path: string; author: string; license: string; licenseUrl: string; source: string; title: string; illustrative: boolean };
  variants: Variant[];
};
export const recipes = raw as Recipe[];
export type Slot = 'breakfast' | 'lunch' | 'dinner' | 'snack';
export const slotLabels: Record<Slot, string> = { breakfast: 'Petit déjeuner', lunch: 'Déjeuner', dinner: 'Dîner', snack: 'Collation' };
export type Meal = { swaps?: Swap[]; slot?: Slot; recipeId: string; variantId: string; portions: number };
export type Plan = Meal[][];
export const mealLabels: Record<string, string> = {
  sucre: 'Petit déjeuner sucré',
  sale: 'Petit déjeuner salé',
  collation: 'Collation',
  plat: 'Déjeuner / dîner',
};
export const round = (n: number) => Math.round(n * 10) / 10;
export const norm = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/œ/g, 'oe')
    .toLowerCase();
export const proteinRich = (v: Variant) => v.macros.protein * 4 >= v.macros.kcal * 0.2 && v.macros.protein >= 10;
const variantCache = new Map<string, Variant>();
export function variantOf(m: Meal) {
  const r = recipes.find((r) => r.id === m.recipeId),
    v = r?.variants.find((v) => v.id === m.variantId);
  if (!r || !v) return;
  if (!m.swaps?.length) return v;
  const key = m.recipeId + '|' + m.variantId + '|' + JSON.stringify(m.swaps);
  if (variantCache.has(key)) return variantCache.get(key);
  try {
    const result = applySwaps(r, v, m.swaps);
    if (variantCache.size > 1000) variantCache.clear();
    variantCache.set(key, result);
    return result;
  } catch {
    return undefined;
  }
}
const optionCache = new Map<string, Variant[]>();
export function recipeOptions(r: Recipe): Variant[] {
  if (optionCache.has(r.id)) return optionCache.get(r.id)!;
  const list = [...r.variants],
    base = r.variants[0];
  for (const foodId of ['tofu', 'tempeh']) {
    const swaps: Swap[] = base.ingredients.flatMap((i, index) =>
      replacementOptions(i, r).some((f) => f.id === foodId) ? [{ ingredientIndex: index, foodId, grams: proteinEquivalent(i, foodId).grams }] : [],
    );
    if (swaps.length) {
      try {
        const v = applySwaps(r, base, swaps);
        if (v.diet !== 'omnivore')
          list.push({ ...v, presetSwaps: swaps, label: 'Alternative ' + foodId + ' · ' + (v.diet === 'vegan' ? 'vegan' : 'végétarienne') });
      } catch {}
    }
  }
  optionCache.set(r.id, list);
  return list;
}
/**
 * Une recette de viande ou de poisson servie dans une version végétarienne ou vegan (variante adaptée ou tofu, tempeh à la
 * place) garde son nom d'origine, « Bol de saumon… » : cette ligne dit ce qui a été remplacé, pour qu'on ne croie pas
 * à du poisson dans une semaine végétarienne. `null` quand la recette n'a pas été adaptée.
 */
/** Variante végétarienne ou vegan d'une recette de viande ou de poisson (remplacement par tofu, tempeh, adaptation). */
export const estConvertie = (r: Recipe, v: Variant) => v.diet !== 'omnivore' && !!r.variants[0]?.ingredients.some((i) => i.animal === 'meat');
export function versionVegetale(r: Recipe, m: Pick<Meal, 'variantId' | 'swaps'>, v: Variant): string | null {
  const base = r.variants[0];
  if (!estConvertie(r, v)) return null;
  const version = v.diet === 'vegan' ? 'Version vegan' : 'Version végétarienne';
  const remplaces = (m.swaps ?? []).flatMap((s) => {
    const avant = base.ingredients[s.ingredientIndex]?.label,
      apres = v.ingredients[s.ingredientIndex]?.label;
    return avant && apres ? [`${apres.split(',')[0].toLowerCase()} à la place de : ${avant.split(',')[0].toLowerCase()}`] : [];
  });
  return remplaces.length ? `${version} : ${remplaces.join(' ; ')}` : `${version} de la recette, sans viande ni poisson`;
}
export function multiply(n: Nutrition, p: number): Nutrition {
  return { kcal: n.kcal * p, protein: n.protein * p, carbs: n.carbs * p, fat: n.fat * p };
}
export const zero = (): Nutrition => ({ kcal: 0, protein: 0, carbs: 0, fat: 0 });
export function total(day: Meal[]): Nutrition {
  return day.reduce((a, m) => {
    const v = variantOf(m);
    if (v) {
      const n = multiply(v.macros, m.portions);
      for (const k of Object.keys(a) as (keyof Nutrition)[]) a[k] += n[k];
    }
    return a;
  }, zero());
}
const aliases: Record<string, string[]> = {
  lait: ['lait', 'lactose', 'milk', 'yaourt', 'yogurt', 'yoghurt', 'fromage', 'whey', 'beurre', 'cream'],
  oeuf: ['oeuf', 'egg', 'mayonnaise'],
  gluten: ['gluten', 'ble', 'wheat', 'bread', 'flour', 'pasta', 'oat', 'avoine'],
  soja: ['soja', 'soy', 'soya', 'tofu', 'edamame', 'miso'],
  arachide: ['arachide', 'cacahuete', 'peanut'],
  noix: ['noix', 'amande', 'almond', 'walnut', 'pecan', 'hazelnut', 'cashew', 'fruits a coque'],
  sesame: ['sesame', 'tahini'],
  poisson: ['poisson', 'fish', 'saumon', 'salmon', 'thon', 'tuna', 'cabillaud', 'cod', 'haddock', 'anchovies'],
  crevette: ['crevette', 'prawn', 'shrimp'],
  celeri: ['celeri', 'celery'],
  moutarde: ['moutarde', 'mustard'],
  sulfite: ['sulfite', 'wine', 'vinegar'],
  poulet: ['poulet', 'chicken'],
  dinde: ['dinde', 'turkey'],
  boeuf: ['boeuf', 'beef'],
  porc: ['porc', 'pork', 'bacon', 'ham'],
  agneau: ['agneau', 'lamb'],
  banane: ['banane', 'banana'],
  champignon: ['champignon', 'mushroom'],
  tomate: ['tomate', 'tomato'],
  coriandre: ['coriandre', 'coriander'],
  avocat: ['avocat', 'avocado'],
  courgette: ['courgette', 'zucchini'],
  brocoli: ['brocoli', 'broccoli'],
};
const allergyTag: Record<string, string> = {
  lait: 'Lait',
  oeuf: 'Œuf',
  gluten: 'Gluten',
  soja: 'Soja',
  arachide: 'Arachide',
  noix: 'Fruits à coque',
  sesame: 'Sésame',
  poisson: 'Poisson',
  crevette: 'Crustacés',
  celeri: 'Céleri',
  moutarde: 'Moutarde',
  sulfite: 'Sulfites',
};
// Ces filtres tournent sur les 200 recettes à chaque affichage : on garde les expressions et les textes déjà préparés.
const motifs = new Map<string, RegExp>();
const word = (text: string, term: string) => {
  let m = motifs.get(term);
  if (!m) motifs.set(term, (m = new RegExp('(^|[^a-z])' + term.replace(/[^a-z ]/g, '') + 's?($|[^a-z])')));
  return m.test(text);
};
const textesNormes = new Map<string, string>();
const normeMemo = (s: string) => {
  let n = textesNormes.get(s);
  if (n === undefined) {
    if (textesNormes.size > 5000) textesNormes.clear();
    textesNormes.set(s, (n = norm(s)));
  }
  return n;
};
const ingredientsNormes = new WeakMap<Variant, string>();
const ingredientsDe = (v: Variant) => {
  let h = ingredientsNormes.get(v);
  if (h === undefined) ingredientsNormes.set(v, (h = norm(v.ingredients.map((i) => i.label + ' ' + i.original).join(' '))));
  return h;
};
export function excluded(v: Variant, text: string, isAllergy = false): boolean {
  const t = normeMemo(text),
    hay = ingredientsDe(v);
  for (const [key, terms] of Object.entries(aliases)) {
    if (!terms.some((s) => word(t, s))) continue;
    if (isAllergy && allergyTag[key]) {
      if (v.ingredients.some((i) => i.allergens.includes(allergyTag[key]))) return true;
    } else if (terms.some((s) => word(hay, s))) return true;
  }
  const custom = t
    .split(/[,;\n]/)
    .map((s) => s.trim())
    .filter((s) => s.length > 2 && s.length < 35 && !s.includes(' '));
  return custom.some((s) => word(hay, s));
}
const seasonal: Record<string, number[]> = {
  strawberry: [4, 5, 6, 7, 8, 9],
  strawberries: [4, 5, 6, 7, 8, 9],
  tomato: [6, 7, 8, 9, 10],
  tomatoes: [6, 7, 8, 9, 10],
  courgette: [5, 6, 7, 8, 9, 10],
  asparagus: [4, 5, 6],
  aubergine: [6, 7, 8, 9, 10],
  raspberries: [6, 7, 8, 9],
  blueberries: [6, 7, 8, 9],
  squash: [9, 10, 11, 12, 1, 2, 3],
  leek: [9, 10, 11, 12, 1, 2, 3, 4],
  leeks: [9, 10, 11, 12, 1, 2, 3, 4],
};
export function inSeason(v: Variant, month: number) {
  return v.ingredients.every((i) => {
    const t = normeMemo(i.original);
    if (/frozen|canned|tin|dried|puree|passata|juice/.test(t)) return true;
    return Object.entries(seasonal).every(([k, months]) => !word(t, k) || months.includes(month));
  });
}
export function dietFits(v: Variant, diet: string) {
  if (diet === 'vegetalien' || diet === 'vegan') return v.diet === 'vegan';
  if (diet === 'vegetarien') return ['vegan', 'vegetarien'].includes(v.diet);
  if (diet === 'pescetarien')
    return !v.ingredients.some(
      (i) => i.animal === 'meat' && /\b(chicken|turkey|beef|lamb|pork|ham|bacon|chorizo|duck|gelatine|gelatin)\b/i.test(i.original),
    );
  return true;
}
/** Régimes « sans … » : repérés dans les allergènes et les ingrédients des recettes. Un repère, pas une certification. */
export const REGIMES_SANS: { cle: Preferences['sans'][number]; libelle: string }[] = [
  { cle: 'gluten', libelle: 'Sans gluten' },
  { cle: 'lactose', libelle: 'Sans lactose' },
  { cle: 'arachide', libelle: 'Sans arachide' },
  { cle: 'fruitsCoque', libelle: 'Sans fruits à coque' },
  { cle: 'oeuf', libelle: 'Sans œuf' },
  { cle: 'soja', libelle: 'Sans soja' },
  { cle: 'poisson', libelle: 'Sans poisson ni fruits de mer' },
  { cle: 'fodmap', libelle: 'Pauvre en FODMAP' },
];
const allergenesSans: Record<string, string[]> = {
  gluten: ['Gluten'],
  lactose: ['Lait'],
  arachide: ['Arachide'],
  fruitsCoque: ['Fruits à coque'],
  oeuf: ['Œuf'],
  soja: ['Soja'],
  poisson: ['Poisson', 'Crustacés', 'Mollusques'],
};
// Aliments riches en FODMAP selon les repères de l'université Monash (ail, oignon, blé, légumineuses, certains fruits,
// lactose, miel…). La liste sert à écarter les recettes qui en contiennent ; elle ne remplace pas un diététicien.
const FODMAP =
  /\b(garlic|ail|onions?|oignons?|shallots?|echalotes?|leeks?|poireaux?|wheat|ble|flour|farine|bread|pain|pasta|pates|spaghetti|linguine|penne|noodles?|couscous|bulgur|barley|orge|rye|seigle|tortillas?|wraps?|pittas?|pitas?|naan|beans?|haricots?|lentils?|lentilles?|chickpeas?|pois chiches?|hummus|houmous|peas|petits pois|edamame|apples?|pommes?|pears?|poires?|mangoe?s?|watermelon|pasteque|cherr(y|ies)|cerises?|peach(es)?|peches?|plums?|prunes?|apricots?|abricots?|dates?|dattes?|raisins|sultanas|figs?|figues?|honey|miel|agave|milk|lait|yogh?urt|yaourts?|cream|creme|ricotta|cottage|mascarpone|mushrooms?|champignons?|cauliflower|chou-fleur|asparagus|asperges?|artichokes?|artichauts?|cashews?|cajou|pistachios?|pistaches?|celery|celeri|sweetcorn|mais|inulin|sorbitol|filo|phyllo|pastry|pate filo|pate feuilletee|pate brisee|blackberr(y|ies)|mures?|black forest|foret noire|mixed berries|dried fruits?|fruits secs)\b/;
const SANS_LACTOSE = /\b(lactose[- ]free|sans lactose|almond|amande|oat milk|soy|soja|coconut|coco|rice milk)\b/;
const fodmapsDe = new WeakMap<Variant, boolean>();
export function richeEnFodmap(v: Variant) {
  let r = fodmapsDe.get(v);
  if (r === undefined) {
    r = v.ingredients.some((i) => {
      if (i.optional) return false;
      const t = normeMemo(i.label + ' ' + i.original);
      // Laits végétaux, beurre de cacahuète, oignon nouveau (partie verte), pain au levain, tomates cerises : repères bas en FODMAP.
      const s = t.replace(/\b(lait|milk|yogh?urt|yaourt|creme|cream)s? (d'|de |of )?(amande|almond|avoine|oat|soja|soy|coco|coconut|riz|rice)/g, '').replace(/peanut butter|beurre de cacahuete|spring onions?|oignons? nouveaux?|sourdough|levain|green beans?|haricots? verts?|maple|erable|pommes? de terre|potato(es)?|cider vinegar|vinaigre de cidre|sans gluten|gluten[- ]free|lactose[- ]free|sans lactose|buckwheat|sarrasin|rice (noodles?|flour)|farine de riz|nouilles? de riz|coconut cream|creme de coco|cherry tomato(es)?|tomates? cerises?/g, '');
      return FODMAP.test(s) && !(/\b(milk|lait|yogh?urt|yaourt)\b/.test(s) && SANS_LACTOSE.test(t));
    });
    fodmapsDe.set(v, r);
  }
  return r;
}
export function sansFits(v: Variant, sans: readonly string[] = []) {
  return sans.every((k) =>
    k === 'fodmap' ? !richeEnFodmap(v) : !v.ingredients.some((i) => !i.optional && (allergenesSans[k] || []).some((a) => i.allergens.includes(a))),
  );
}
/** Le goût d'une recette du matin ou d'une collation : salée (œufs, tartinades, dips) ou sucrée. */
const SALE = /\b(dip|guacamole|houmous|hummus|bruschettas?|tartinade|pate|omelette|frittatas?|oeufs?)\b/;
export function goutDe(r: Recipe): 'sucre' | 'sale' {
  if (r.meals.includes('sale')) return 'sale';
  if (r.meals.includes('sucre')) return 'sucre';
  return SALE.test(normeMemo(r.name + ' ' + r.id.replace(/-/g, ' '))) ? 'sale' : 'sucre';
}
export function compatible(r: Recipe, v: Variant, p: Preferences, month = new Date().getMonth() + 1) {
  return (
    dietFits(v, p.regime) &&
    sansFits(v, p.sans) &&
    !excluded(v, p.exclut) &&
    !excluded(v, p.allergies, true) &&
    (!p.saison || inSeason(v, month)) &&
    (r.prepMinutes || r.minutes) <= p.preparation &&
    (p.budget !== 'economique' || !/\b(salmon|prawns|shrimp|beef|lamb|pine nuts)\b/i.test(v.ingredients.map((i) => i.original).join(' ')))
  );
}
export function preferred(v: Variant, p: Preferences) {
  const h = ingredientsDe(v),
    t = normeMemo(p.aime);
  return Object.values(aliases).reduce((n, terms) => n + (terms.some((s) => word(t, s)) && terms.some((s) => word(h, s)) ? 1 : 0), 0);
}
export function monday(date = new Date()) {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
}
export function weekShift(s: string, n: number) {
  const d = new Date(s + 'T12:00:00Z');
  d.setUTCDate(d.getUTCDate() + 7 * n);
  return d.toISOString().slice(0, 10);
}
export function dateAt(s: string, d: number) {
  const t = new Date(s + 'T12:00:00Z');
  t.setUTCDate(t.getUTCDate() + d);
  return t.toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'Europe/Paris' });
}
export function targetNutrition(t: Target): Nutrition {
  const m = targetMacros(t);
  return { kcal: t.calories, protein: m.proteines, carbs: m.glucides, fat: m.lipides };
}
/** autres : portions à ajouter à chaque repas pour le reste du foyer (1 par adulte, ½ par enfant). */
export function grocery(plan: Plan, formats: Record<string, number> = {}, autres = 0) {
  return buildGrocery(
    plan
      .flatMap((day) =>
        day.map((m) => ({ variant: variantOf(m)!, portions: m.portions + autres, recipe: recipes.find((r) => r.id === m.recipeId)?.name || 'Recette' })),
      )
      .filter((x) => !!x.variant),
    formats,
  );
}
export function generateWeek(p: Preferences, t: Target, week: string): { plan: Plan; note: string } {
  const month = new Date(week + 'T12:00:00Z').getUTCMonth() + 1;
  const pool = recipes.flatMap((r) =>
    recipeOptions(r)
      .filter((v) => compatible(r, v, p, month))
      .map((v) => ({ recipeId: r.id, variantId: v.id, portions: 1, recipe: r, variant: v, like: preferred(v, p), convertie: estConvertie(r, v) })),
  );
  const slots =
    p.repas === 1 ? ['plat'] : p.repas === 2 ? ['plat', 'plat'] : ['breakfast', 'plat', 'plat', ...Array(Math.max(0, p.repas - 3)).fill('collation')];
  // Petit-déjeuner et collations : sucrés, salés ou les deux, comme choisi dans les options de la semaine.
  const auGout = (r: Recipe, choix: Preferences['petitDej'] = 'les2') => choix === 'les2' || goutDe(r) === choix;
  const groups = slots.map((s) =>
    pool.filter((x) =>
      s === 'breakfast'
        ? x.recipe.meals.some((m) => ['sucre', 'sale'].includes(m)) && auGout(x.recipe, p.petitDej)
        : x.recipe.meals.includes(s) && (s !== 'collation' || auGout(x.recipe, p.collation)),
    ),
  );
  if (groups.some((g) => !g.length))
    throw Error(
      'Pas assez de recettes compatibles pour chaque repas. Élargis tes options (petit-déjeuner, collation, régimes « sans… ») ou ajoute des recettes manuellement.',
    );
  const style = p.style ?? 'economique';
  // Anti-gaspi : le dîner est cuisiné en double et ses restes font le déjeuner du lendemain.
  const iDejeuner = slots.indexOf('plat'),
    iDiner = slots.lastIndexOf('plat'),
    restes = style === 'antigaspi' && iDiner > iDejeuner;
  const target = targetNutrition(t);
  let state = Date.now() % 2147483647;
  const random = () => {
      state = (state * 16807) % 2147483647;
      return state / 2147483647;
    },
    used = new Map<string, number>();
  type Candidat = (typeof pool)[number];
  // Macros d'une portion de chaque candidat (remplacements prévus compris), calculées une fois.
  const macros1 = new Map<Candidat, number[]>();
  const cles = ['kcal', 'protein', 'carbs', 'fat'] as const,
    cibles = cles.map((k) => target[k]),
    echelles = cles.map((k) => Math.max(target[k], k === 'kcal' ? 100 : 15)),
    poids = cles.map((k) => (k === 'kcal' ? 2 : 1));
  const macrosDe = (x: Candidat) => {
    let m = macros1.get(x);
    if (!m) {
      const n = total([{ recipeId: x.recipeId, variantId: x.variantId, portions: 1, ...(x.variant.presetSwaps ? { swaps: x.variant.presetSwaps } : {}) }]);
      macros1.set(x, (m = cles.map((k) => n[k])));
    }
    return m;
  };
  const ecart = (c: number[][], q: number[]) => {
    let s = 0;
    for (let k = 0; k < 4; k++) {
      let n = 0;
      for (let i = 0; i < c.length; i++) n += c[i][k] * q[i];
      s += Math.pow((n - cibles[k]) / echelles[k], 2) * poids[k];
    }
    return s;
  };
  // Économique : peu de recettes pour la semaine, cuisinées plusieurs fois (même petit-déjeuner, mêmes plats) :
  // une liste de courses plus courte, comme le batch cooking. Varié : une recette différente à chaque repas, autant
  // que possible. Anti-gaspi : un dîner différent chaque soir, dont les restes font le déjeuner du lendemain.
  const nbPlats = slots.filter((s) => s === 'plat').length;
  const taille: Record<string, number> =
    style === 'varie'
      ? { breakfast: 7, collation: 7 * Math.max(1, slots.filter((s) => s === 'collation').length), plat: 7 * nbPlats }
      : style === 'antigaspi' && restes
        ? { breakfast: 2, collation: 2, plat: 8 }
        : { breakfast: 2, collation: 2, plat: nbPlats >= 2 ? 5 : 4 };
  const semaine = () => {
    used.clear();
    const menus = new Map<string, Candidat[]>();
    for (const type of new Set(slots)) {
      const choix: Candidat[] = [];
      // Les recettes végétariennes d'origine passent avant celles de viande ou de poisson converties (tofu, tempeh) :
      // une recette convertie ne sert qu'à compléter quand il n'y en a pas assez, jusqu'au minimum utile du style.
      const minimum = style === 'economique' ? Math.min(taille[type], type === 'plat' ? 3 : 2) : taille[type];
      for (const { x } of groups[slots.indexOf(type)]
        .map((x) => ({ x, r: random() + x.like * 0.4 - (x.convertie ? 10 : 0) }))
        .sort((a, b) => b.r - a.r))
        if (choix.length < (x.convertie ? minimum : taille[type]) && !choix.some((c) => c.recipeId === x.recipeId)) choix.push(x);
      menus.set(type, choix);
    }
    // Chaque recette au plus autant de fois qu'il faut pour couvrir la semaine, pour garder un peu de variété.
    const plafond = (type: string) => Math.ceil((7 * slots.filter((s) => s === type).length) / menus.get(type)!.length);
    const plan: Plan = [];
    let valeurSemaine = 0,
      dinerVeille: Candidat | null = null;
    for (let d = 0; d < 7; d++) {
      const ranked = slots.map((type, s) => {
        if (restes && s === iDejeuner && dinerVeille) return [dinerVeille];
        const menu = menus.get(type)!,
          libres = menu.filter((x) => (used.get(x.recipeId) || 0) < plafond(type));
        // Varié : toutes les recettes restent possibles, une recette déjà servie coûte plus cher (voir plus bas).
        return style === 'varie' ? menu : libres.length ? libres : menu;
      });
      let bestChoisis: Candidat[] = [];
      let best: Meal[] = [],
        bestScore = Infinity,
        bestEcart = 0;
      for (let attempt = 0; attempt < (style === 'varie' ? 90 : 35); attempt++) {
        const pris = new Set<string>();
        // Pas deux fois la même recette le même jour.
        const choisis = ranked.map((g) => {
          const restants = g.filter((y) => !pris.has(y.recipeId)),
            liste = restants.length ? restants : g,
            x = liste[Math.floor(random() * liste.length)];
          pris.add(x.recipeId);
          return x;
        });
        const c = choisis.map(macrosDe),
          q = choisis.map(() => 1);
        for (let pass = 0; pass < 3; pass++)
          for (let s = 0; s < q.length; s++) {
            let current = ecart(c, q),
              choix = q[s];
            for (let v = 0.5; v <= 2.5; v += 0.125) {
              q[s] = v;
              const n = ecart(c, q);
              if (n < current) {
                current = n;
                choix = v;
              }
            }
            q[s] = choix;
          }
        const e = ecart(c, q),
          value = e + choisis.reduce((v, x) => v + (used.get(x.recipeId) || 0) * (style === 'varie' ? 0.15 : 0.025), 0);
        if (value < bestScore) {
          bestScore = value;
          bestEcart = e;
          bestChoisis = choisis;
          let dayMain = 0;
          best = choisis.map((x, index) => ({
            recipeId: x.recipeId,
            variantId: x.variantId,
            portions: q[index],
            ...(x.variant.presetSwaps ? { swaps: x.variant.presetSwaps } : {}),
            slot: (slots[index] === 'breakfast'
              ? 'breakfast'
              : slots[index] === 'collation'
                ? 'snack'
                : slots.length === 1 || dayMain++ > 0
                  ? 'dinner'
                  : 'lunch') as Slot,
          }));
        }
      }
      plan.push(best);
      if (restes) dinerVeille = bestChoisis[iDiner];
      valeurSemaine += bestEcart;
      for (const m of best) used.set(m.recipeId, (used.get(m.recipeId) || 0) + 1);
    }
    return { plan, valeur: valeurSemaine };
  };
  // Plusieurs jeux de recettes essayés : on garde la semaine la plus proche des objectifs.
  let { plan, valeur } = semaine();
  for (let essai = 1; essai < 12; essai++) {
    const autre = semaine();
    if (autre.valeur < valeur) ({ plan, valeur } = autre);
  }
  const gap = Math.max(...plan.map((day) => Math.abs(total(day).kcal - target.kcal) / target.kcal));
  return {
    plan,
    note:
      (style === 'varie'
        ? 'Semaine variée : une recette différente à chaque repas autant que possible. '
        : restes
          ? 'Semaine anti-gaspi : cuisine le dîner en double, les restes font le déjeuner du lendemain. '
          : 'Semaine économique : peu de recettes, cuisinées plusieurs fois, pour une liste de courses plus courte. ') +
      'Proposition automatique à relire. Les portions cherchent à rapprocher calories et macros ; aucune égalité exacte n’est garantie.' +
      (gap > 0.15 ? ' Certains jours restent à plus de 15 % de l’objectif calorique : ajuste les repas.' : ''),
  };
}
/** Quantité de liquide arrondie comme on la mesure : 5 ml près en dessous de 100 ml, 10 ml au-dessus. */
export const mlLisible = (ml: number) => (ml < 10 ? Math.max(1, Math.round(ml)) : ml < 100 ? Math.round(ml / 5) * 5 : Math.round(ml / 10) * 10);
export function preparationFor(r: Recipe, v: Variant, portions = 1): string[] {
  let steps = [...(v.steps || r.steps)];
  const base = r.variants[0];
  if (v.adapted && !v.steps) {
    for (let i = 0; i < base.ingredients.length; i++) {
      const from = base.ingredients[i],
        to = v.ingredients[i];
      if (!to || from.original === to.original) continue;
      const english = from.original.toLowerCase();
      const token = /chicken/.test(english)
        ? 'poulet'
        : /turkey/.test(english)
          ? 'dinde'
          : /beef/.test(english)
            ? 'bœuf'
            : /salmon/.test(english)
              ? 'saumon'
              : /cod|haddock/.test(english)
                ? 'cabillaud|poisson'
                : /prawn|shrimp/.test(english)
                  ? 'crevettes?'
                  : /egg/.test(english)
                    ? 'œufs?'
                    : /yog/.test(english)
                      ? 'yaourt'
                      : /milk/.test(english)
                        ? 'lait'
                        : '';
      if (token) {
        const replacement = to.label.replace(/\s*\([^)]*\)/g, '');
        steps = steps.map((s) => {
          if (/egg/.test(english) && /tofu/.test(to.original) && /pocher|logements|creux|casser|omelette|battre les|battre l’œuf|brouiller/i.test(s))
            return 'Émietter le tofu et le faire revenir 5 à 8 min avec un peu de l’huile prévue. Le répartir avec les légumes ou la sauce déjà préparés ; cette version ne se poche pas et ne forme pas une omelette.';
          if (/milk/.test(english)) s = s.replace(/du lait/gi, 'de la boisson au soja').replace(/le lait/gi, 'la boisson au soja');
          s = s.replace(new RegExp(token, 'gi'), replacement);
          // Les repères de cuisson de la viande ou du poisson ne valent pas pour l’alternative.
          if (!/egg|yog|milk/.test(english)) s = s.replace(/\s*\((?:[^()]*°C[^()]*|plus de rose|jus clair)\)/g, '');
          return s;
        });
      }
    }
    if (v.id.endsWith('-protein'))
      steps.push(
        'Après cuisson éventuelle et tiédissement, incorporer la poudre protéinée indiquée dans les ingrédients. Ajouter un peu d’eau progressivement si nécessaire et ajuster l’arôme à ton goût.',
      );
  }
  return steps.map((s) =>
    s.replace(/\{(\d+(?:\.\d+)?)ml\}/g, (_, amount) => mlLisible((Number(amount) * portions) / r.yield).toLocaleString('fr-FR') + ' ml'),
  );
}
