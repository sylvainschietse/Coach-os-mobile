// Vitamines, minéraux et fibres d'une journée du journal alimentaire, comparés aux repères de l'Anses.
// Règles pures, sans écran ni base : la table par code Ciqual est passée en paramètre.
//
// Seuls les aliments choisis dans la table Ciqual sont détaillés. Un produit scanné, une recette personnelle, une photo
// ou une saisie à la main n'ont que les calories et les macros : ils sont comptés à part (« non détaillés »), et la
// part des calories détaillées s'affiche pour que personne ne prenne un total partiel pour un manque.
import type { Entry } from './personnel';

export type CleMicro = 'fibres' | 'sucres' | 'ags' | 'sel' | 'calcium' | 'fer' | 'magnesium' | 'potassium' | 'zinc' | 'vitD' | 'vitC' | 'b9' | 'b12';
export type Sexe = '' | 'homme' | 'femme';

/** La table embarquée : valeurs pour 100 g, dans l'ordre de `colonnes` ; null = non mesuré dans Ciqual. */
export interface TableMicros {
  colonnes: CleMicro[];
  aliments: Record<string, (number | null)[]>;
}

export interface DefinitionMicro {
  cle: CleMicro;
  libelle: string;
  unite: 'g' | 'mg' | 'µg';
  /** atteindre : un repère à atteindre ; limiter : un plafond à ne pas dépasser. */
  sens: 'atteindre' | 'limiter';
  /** Ce que ça apporte, en une phrase simple pour le client. */
  role: string;
}

/**
 * Repères pour un adulte. Vitamines et minéraux : références nutritionnelles de l'Anses (avis de mars 2021, RNP ou AS
 * selon le nutriment) ; fibres : 30 g (Anses) ; sucres : moins de 100 g de sucres totaux (Anses, 2016) ; sel : moins
 * de 5 g (OMS) ; AG saturés : au plus 12 % des calories (Anses). Le fer suit la valeur des femmes aux règles normales ;
 * en cas de règles abondantes, le repère monte à 16 mg : c'est au professionnel de l'ajuster.
 */
const REPERES: Record<CleMicro, { homme: number; femme: number } | 'ags'> = {
  fibres: { homme: 30, femme: 30 },
  calcium: { homme: 950, femme: 950 },
  fer: { homme: 11, femme: 11 },
  magnesium: { homme: 420, femme: 360 },
  potassium: { homme: 3500, femme: 3500 },
  zinc: { homme: 11.7, femme: 8.9 },
  vitD: { homme: 15, femme: 15 },
  vitC: { homme: 110, femme: 110 },
  b9: { homme: 330, femme: 330 },
  b12: { homme: 4, femme: 4 },
  sucres: { homme: 100, femme: 100 },
  sel: { homme: 5, femme: 5 },
  ags: 'ags',
};

export const MICRONUTRIMENTS: DefinitionMicro[] = [
  { cle: 'fibres', libelle: 'Fibres', unite: 'g', sens: 'atteindre', role: 'Transit, satiété, sucre sanguin plus stable.' },
  { cle: 'calcium', libelle: 'Calcium', unite: 'mg', sens: 'atteindre', role: 'Os, dents et contraction musculaire.' },
  { cle: 'fer', libelle: 'Fer', unite: 'mg', sens: 'atteindre', role: 'Transport de l’oxygène : moins de fatigue.' },
  { cle: 'magnesium', libelle: 'Magnésium', unite: 'mg', sens: 'atteindre', role: 'Muscles, nerfs, récupération.' },
  { cle: 'potassium', libelle: 'Potassium', unite: 'mg', sens: 'atteindre', role: 'Muscles, cœur, équilibre de l’eau.' },
  { cle: 'zinc', libelle: 'Zinc', unite: 'mg', sens: 'atteindre', role: 'Immunité, peau, cicatrisation.' },
  { cle: 'vitD', libelle: 'Vitamine D', unite: 'µg', sens: 'atteindre', role: 'Os et muscles ; vient surtout du soleil.' },
  { cle: 'vitC', libelle: 'Vitamine C', unite: 'mg', sens: 'atteindre', role: 'Immunité, absorption du fer.' },
  { cle: 'b9', libelle: 'Vitamine B9 (folates)', unite: 'µg', sens: 'atteindre', role: 'Renouvellement des cellules, grossesse.' },
  { cle: 'b12', libelle: 'Vitamine B12', unite: 'µg', sens: 'atteindre', role: 'Nerfs et globules rouges ; à surveiller si végan.' },
  { cle: 'sucres', libelle: 'Sucres', unite: 'g', sens: 'limiter', role: 'Sucres totaux, fruits et produits laitiers compris.' },
  { cle: 'ags', libelle: 'Graisses saturées', unite: 'g', sens: 'limiter', role: 'Beurre, fromage, charcuterie, viennoiseries.' },
  { cle: 'sel', libelle: 'Sel', unite: 'g', sens: 'limiter', role: 'Tension artérielle ; pain, fromage, plats préparés.' },
];

/** Repère du jour ; pour les graisses saturées, 12 % des calories (9 kcal par gramme) de la cible du jour ou, à défaut, du mangé. */
export function repere(cle: CleMicro, sexe: Sexe, kcal: number): number | null {
  const r = REPERES[cle];
  if (r === 'ags') return kcal > 0 ? Math.round(((kcal * 0.12) / 9) * 10) / 10 : null;
  return sexe === 'homme' ? r.homme : r.femme;
}

export interface TotauxMicros {
  valeurs: Record<CleMicro, number>;
  /** Pour chaque nutriment, le nombre d'aliments détaillés où Ciqual ne l'a pas mesuré : le total est alors un minimum. */
  inconnus: Record<CleMicro, number>;
  kcalTotal: number;
  kcalDetaillees: number;
  /** Les aliments du jour qui n'ont pas de détail (scan, photo, recette, saisie à la main, code inconnu). */
  nonDetailles: string[];
}

const zeros = (): Record<CleMicro, number> =>
  Object.fromEntries(MICRONUTRIMENTS.map((m) => [m.cle, 0])) as Record<CleMicro, number>;

/** Quantité en grammes d'une ligne du journal, ou null quand elle est en portions (pas de poids connu). */
const grammes = (e: Entry) => (e.food.basis === 'portion' ? null : e.amount);

export function totalMicros(entries: Entry[], table: TableMicros): TotauxMicros {
  const valeurs = zeros();
  const inconnus = zeros();
  let kcalTotal = 0;
  let kcalDetaillees = 0;
  const nonDetailles: string[] = [];
  for (const e of entries) {
    const kcal = e.food.kcal * (e.food.basis === 'portion' ? e.amount : e.amount / 100);
    kcalTotal += kcal;
    const ligne = e.food.source === 'ciqual' ? table.aliments[e.food.reference] : undefined;
    const g = grammes(e);
    if (!ligne || g === null) {
      nonDetailles.push(e.food.name);
      continue;
    }
    kcalDetaillees += kcal;
    table.colonnes.forEach((cle, i) => {
      const v = ligne[i];
      if (v === null || v === undefined) inconnus[cle] += 1;
      else valeurs[cle] += (v * g) / 100;
    });
  }
  return { valeurs, inconnus, kcalTotal, kcalDetaillees, nonDetailles };
}

export interface LigneBilanMicro extends DefinitionMicro {
  valeur: number;
  repere: number | null;
  /** Pourcentage du repère (plafond pour « limiter »). */
  pourcentage: number | null;
  /** bas : sous 70 % d'un repère à atteindre ; haut : au-dessus d'un plafond ; ok sinon ; inconnu sans repère. */
  statut: 'bas' | 'ok' | 'haut' | 'inconnu';
  /** Ciqual n'a pas mesuré ce nutriment dans certains aliments : la valeur est un minimum. */
  incomplet: boolean;
}

export function bilanMicros(t: TotauxMicros, sexe: Sexe, kcalCible?: number | null): LigneBilanMicro[] {
  return MICRONUTRIMENTS.map((m) => {
    const valeur = t.valeurs[m.cle];
    const r = repere(m.cle, sexe, kcalCible || t.kcalTotal);
    const pourcentage = r ? Math.round((valeur / r) * 100) : null;
    let statut: LigneBilanMicro['statut'] = 'inconnu';
    if (pourcentage !== null) {
      if (m.sens === 'limiter') statut = pourcentage > 100 ? 'haut' : 'ok';
      else statut = pourcentage < 70 ? 'bas' : 'ok';
    }
    return { ...m, valeur, repere: r, pourcentage, statut, incomplet: t.inconnus[m.cle] > 0 };
  });
}

/** Part des calories du jour détaillées (0 à 100), pour dire au lecteur à quel point le bilan est complet. */
export function partDetaillee(t: TotauxMicros): number {
  if (t.kcalTotal <= 0) return 0;
  return Math.round((t.kcalDetaillees / t.kcalTotal) * 100);
}

/** Les points à surveiller, en phrases courtes : ce qui manque le plus, puis ce qui dépasse. */
export function pointsASurveiller(lignes: LigneBilanMicro[], max = 3): string[] {
  // Un total incomplet est un minimum : on le signale quand même, en le disant (« au moins »).
  const bas = lignes
    .filter((l) => l.statut === 'bas')
    .sort((a, b) => Number(a.incomplet) - Number(b.incomplet) || (a.pourcentage ?? 0) - (b.pourcentage ?? 0))
    .map((l) => `${l.libelle} : ${l.incomplet ? 'au moins ' : ''}${l.pourcentage} % du repère${l.incomplet ? ' (valeur incomplète)' : ''}`);
  const hauts = lignes.filter((l) => l.statut === 'haut').map((l) => `${l.libelle} : au-dessus du plafond (${l.pourcentage} %)`);
  return [...hauts, ...bas].slice(0, max);
}

export function formaterMicro(v: number, unite: DefinitionMicro['unite']): string {
  const arrondi = v >= 100 ? Math.round(v) : v >= 10 ? Math.round(v * 10) / 10 : Math.round(v * 100) / 100;
  return `${arrondi.toLocaleString('fr-FR')} ${unite}`;
}
