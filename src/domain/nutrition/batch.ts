// Batch cooking : 6 menus maison composés de nos recettes, et le déroulé de la séance calculé
// à partir des fiches pas à pas (une seule personne en cuisine, les cuissons sans surveillance tournent en parallèle).
import { duree, sansSurveillance } from './fiche';
import { preparationFor, recipes, round, type Etape, type Plan, type Recipe } from './recettes';

export interface MenuBatch {
  id: string;
  nom: string;
  resume: string;
  regime: 'omnivore' | 'vegetarien' | 'vegan';
  personnes: number;
  jours: number;
  /** Repas couverts par jour et par personne (1 = dîner seul, 2 = déjeuner et dîner). */
  repasParJour: number;
  recettes: { id: string; portions: number }[];
}

export const MENUS_BATCH: MenuBatch[] = [
  {
    id: 'batch-classique',
    nom: 'Batch cooking · Le classique',
    resume: 'Trois plats mijotés réconfortants, pour les dîners de la semaine à deux.',
    regime: 'omnivore',
    personnes: 2,
    jours: 5,
    repasParJour: 1,
    recettes: [
      { id: 'spiced-carrot-lentil-soup', portions: 2 },
      { id: 'lighter-chicken-cacciatore', portions: 4 },
      { id: 'chunky-chilli', portions: 4 },
    ],
  },
  {
    id: 'batch-express',
    nom: 'Batch cooking · Express',
    resume: 'Trois recettes rapides pour une séance courte, déjeuners et dîners pour une personne.',
    regime: 'omnivore',
    personnes: 1,
    jours: 5,
    repasParJour: 2,
    recettes: [
      { id: 'kidney-bean-curry', portions: 2 },
      { id: 'chicken-korma', portions: 4 },
      { id: 'one-pot-chicken-rice', portions: 4 },
    ],
  },
  {
    id: 'batch-vegetarien',
    nom: 'Batch cooking · Végétarien',
    resume: 'Dahl, ratatouille gratinée et chili aux deux haricots : déjeuners et dîners pour une personne.',
    regime: 'vegetarien',
    personnes: 1,
    jours: 5,
    repasParJour: 2,
    recettes: [
      { id: 'baked-ratatouille-goats-cheese', portions: 3 },
      { id: 'spinach-sweet-potato-lentil-dhal', portions: 4 },
      { id: 'double-bean-roasted-pepper-chilli', portions: 3 },
    ],
  },
  {
    id: 'batch-vegan',
    nom: 'Batch cooking · Vegan',
    resume: 'Curry de légumes, mijoté de haricots et chili de patate douce, 100 % végétal.',
    regime: 'vegan',
    personnes: 1,
    jours: 5,
    repasParJour: 2,
    recettes: [
      { id: 'goan-style-vegetable-curry-kitchari', portions: 3 },
      { id: 'tomato-pepper-bean-one-pot', portions: 3 },
      { id: 'vegan-chilli', portions: 4 },
    ],
  },
  {
    id: 'batch-famille',
    nom: 'Batch cooking · Famille',
    resume: 'Quatre plats doux qui plaisent aux enfants, pour quatre dîners à quatre.',
    regime: 'omnivore',
    personnes: 4,
    jours: 4,
    repasParJour: 1,
    recettes: [
      { id: 'lighter-spaghetti-meatballs', portions: 4 },
      { id: 'chinese-chicken-curry', portions: 4 },
      { id: 'lighter-chicken-cacciatore', portions: 4 },
      { id: 'one-pot-chicken-rice', portions: 4 },
    ],
  },
  {
    id: 'batch-proteine',
    nom: 'Batch cooking · Riche en protéines',
    resume: 'Trois plats riches en protéines pour les semaines d’entraînement, déjeuners et dîners pour une personne.',
    regime: 'omnivore',
    personnes: 1,
    jours: 6,
    repasParJour: 2,
    recettes: [
      { id: 'chicken-jalfrezi', portions: 4 },
      { id: 'mexican-chicken-stew-quinoa-beans', portions: 4 },
      { id: 'spicy-beef-taco-bowl', portions: 4 },
    ],
  },
];

export interface MomentSeance {
  /** Minute de début depuis le début de la séance. */
  debut: number;
  min: number;
  recette?: string;
  texte: string;
  detail: string;
  /** Sans surveillance : on peut passer à autre chose. */
  attente: boolean;
}

export interface Seance {
  dureeTotale: number;
  /** Tous les légumes et aromates à préparer d’un coup, quantités cumulées. */
  aCouper: { libelle: string; quantite: string }[];
  moments: MomentSeance[];
  rangement: { jour: number; recette: string; portions: number; ou: 'frigo' | 'congelateur' }[];
  fours: number[];
  /** Deux passages au four en même temps à des températures différentes : à éviter. */
  conflitsFour: string[];
}

const recette = (id: string) => {
  const r = recipes.find((x) => x.id === id);
  if (!r) throw Error(`Recette inconnue : ${id}`);
  return r;
};

const ACOUPER = /chopp|slic|dic|grat|crush|cut into|peel|shred|halved|quartered|wedges|florets|finely|roughly|bashed/i;

function quantiteLisible(q: number, unit: string) {
  if (unit === 'g' && q >= 1000) return round(q / 1000).toLocaleString('fr-FR') + ' kg';
  if (unit === 'g' && q >= 100) return Math.round(q / 10) * 10 + ' g';
  const n = Math.max(1, Math.round(q));
  return n + ' ' + (unit === 'pièce' && n > 1 ? 'pièces' : unit);
}

const PAS_LEGUME =
  /\bcans?\b|\btins?\b|stock|beef|chicken|pork|lamb|turkey|mince|fish|salmon|cod|prawn|bacon|prosciutto|ham\b|cheese|feta|parmesan|chocolate|bread|tortilla/i;

function quantitesACouper(choix: { r: Recipe; portions: number }[]) {
  const tot = new Map<string, { q: number; unit: string; approx: boolean }>();
  for (const { r, portions } of choix)
    for (const i of r.variants[0].ingredients) {
      if (!ACOUPER.test(i.original) || PAS_LEGUME.test(i.original) || i.quantity === null) continue;
      const cle = (i.foodName || i.label) + '|' + i.unit;
      const t = tot.get(cle) || { q: 0, unit: i.unit, approx: false };
      t.q += i.quantity * portions;
      t.approx ||= !!i.amountApprox;
      tot.set(cle, t);
    }
  return [...tot.entries()]
    .map(([cle, t]) => ({
      libelle: cle.split('|')[0],
      quantite: (t.approx ? '≈ ' : '') + quantiteLisible(t.q, t.unit),
      tri: t.unit === 'g' ? t.q : 0,
    }))
    .sort((a, b) => b.tri - a.tri || a.libelle.localeCompare(b.libelle))
    .map(({ libelle, quantite }) => ({ libelle, quantite }));
}

/** Détail court d’une étape pour la séance. */
function detail(e: Etape) {
  return [e.feu ? `feu ${e.feu}` : '', e.four ? `four ${e.four} °C` : ''].filter(Boolean).join(' · ');
}

/**
 * Déroulé de la séance :
 * 1. mise en place de toutes les recettes (épluchage et découpe d’un coup) ;
 * 2. cuissons, en commençant par la plus longue ; pendant une étape sans surveillance (mijotage, four, repos),
 *    on avance la recette suivante. Une seule paire de mains : deux étapes actives ne se chevauchent jamais ;
 * 3. refroidir, portionner, étiqueter : frigo pour les premiers jours, congélateur pour la suite.
 */
export function seanceBatch(menu: MenuBatch): Seance {
  const choix = menu.recettes.map((x) => ({ r: recette(x.id), portions: x.portions }));
  const chaines = choix.map(({ r, portions }) => {
    const textes = preparationFor(r, r.variants[0], portions);
    const etapes = (r.etapes || []).map((e, i) => ({ ...e, t: textes[i] }));
    const premiereCuisson = etapes.findIndex((e) => e.type !== 'prep');
    const coupe = premiereCuisson < 0 ? etapes.length : premiereCuisson;
    const reste = etapes.slice(coupe);
    const longueur = reste.reduce((s, e) => s + e.min, 0);
    return { r, mise: etapes.slice(0, coupe), reste, longueur };
  });
  chaines.sort((a, b) => b.longueur - a.longueur);

  const moments: MomentSeance[] = [];
  let t = 0;
  const fours = [...new Set(chaines.flatMap((c) => [...c.mise, ...c.reste].filter((e) => e.four).map((e) => e.four!)))].sort((a, b) => b - a);
  for (const c of chaines)
    for (const e of c.mise) {
      moments.push({ debut: t, min: e.min, recette: c.r.name, texte: e.t, detail: detail(e), attente: false });
      t += e.min;
    }

  // Ordonnancement : une seule personne pour les étapes actives ; les étapes sans surveillance tournent seules.
  const pret = chaines.map(() => t);
  const prochaine = chaines.map(() => 0);
  let mains = t;
  for (;;) {
    let choisi = -1,
      debutChoisi = Infinity;
    chaines.forEach((c, i) => {
      if (prochaine[i] >= c.reste.length) return;
      const debut = Math.max(pret[i], mains);
      if (debut < debutChoisi) {
        choisi = i;
        debutChoisi = debut;
      }
    });
    if (choisi < 0) break;
    const c = chaines[choisi],
      e = c.reste[prochaine[choisi]++];
    const attente = sansSurveillance(e);
    moments.push({ debut: debutChoisi, min: e.min, recette: c.r.name, texte: e.t, detail: detail(e), attente });
    pret[choisi] = debutChoisi + e.min;
    if (!attente) mains = debutChoisi + e.min;
  }
  const finCuisson = Math.max(mains, ...pret);
  moments.push({
    debut: finCuisson,
    min: 15,
    texte:
      'Répartir chaque plat en portions dans des boîtes fermées et les laisser tiédir à découvert, au maximum 2 h hors du frigo. Étiqueter chaque boîte (nom du plat, date) puis ranger : frigo pour les premiers jours, congélateur pour la suite.',
    detail: '',
    attente: false,
  });
  const auFour = moments.filter((m) => m.detail.includes('four '));
  const conflitsFour: string[] = [];
  for (const a of auFour)
    for (const b of auFour) {
      const ta = Number(a.detail.match(/four (\d+)/)![1]),
        tb = Number(b.detail.match(/four (\d+)/)![1]);
      if (a !== b && ta < tb && a.debut < b.debut + b.min && b.debut < a.debut + a.min) conflitsFour.push(`${a.recette} (${ta} °C) et ${b.recette} (${tb} °C)`);
    }
  return {
    dureeTotale: finCuisson + 15,
    conflitsFour,
    aCouper: quantitesACouper(choix),
    moments,
    rangement: rangement(menu),
    fours,
  };
}

/**
 * Qui mange quoi, quel jour, et où ranger chaque boîte. Les plats qui se gardent le moins longtemps passent en premier ;
 * une portion prévue au-delà de sa durée au frigo va au congélateur (à sortir la veille au frigo).
 */
export function rangement(menu: MenuBatch) {
  const parJour = menu.personnes * menu.repasParJour;
  const file = menu.recettes
    .map((x) => ({ r: recette(x.id), reste: x.portions }))
    .sort((a, b) => a.r.conservation!.frigo - b.r.conservation!.frigo || Number(a.r.conservation!.congel) - Number(b.r.conservation!.congel));
  const sortie: Seance['rangement'] = [];
  for (let jour = 1; jour <= menu.jours; jour++) {
    let besoin = parJour;
    while (besoin > 0 && file.some((f) => f.reste > 0)) {
      const f = file.find((x) => x.reste > 0)!;
      const n = Math.min(besoin, f.reste);
      f.reste -= n;
      besoin -= n;
      sortie.push({ jour, recette: f.r.name, portions: n, ou: jour <= f.r.conservation!.frigo ? 'frigo' : 'congelateur' });
    }
  }
  return sortie;
}

/** Le menu sous forme de plan, pour réutiliser la liste de courses habituelle. */
export function planDuMenu(menu: MenuBatch): Plan {
  return [menu.recettes.map((x) => ({ recipeId: x.id, variantId: recette(x.id).variants[0].id, portions: x.portions }))];
}

export function heure(min: number) {
  const m = Math.round(min);
  return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`;
}

export function texteDuree(min: number) {
  return duree(Math.ceil(min / 5) * 5);
}
