// HYROX : 8 × 1 km de course, chacun suivi d'un atelier, toujours dans le même ordre.
// Ce fichier donne les ateliers (effort, charges par catégorie, consignes), découpe un temps cible en allure au km et
// en temps par atelier, et prépare les séances enchaînées (course + atelier) minutées.
//
// Ce qui est prouvé : la course fait la plus grande part du temps (51 min sur 86 chez des amateurs, Brandt et al.,
// Frontiers in Physiology 2025) et les plus rapides ont la meilleure VO2max.
// Ce qui relève de l'avis d'entraîneur : les temps de référence par atelier, le temps des transitions (Roxzone),
// l'allure de course autour de 80-85 % de la VMA et l'estimation d'une course entière à partir de la demi-simulation.
// Les charges viennent des guides publiés pour la saison 2025/26 : à vérifier dans le règlement de la saison.
// Pures, sans écran ni base.
import { allureLisible, dureeCourse, vmaValide } from './allures';

export type CategorieHyrox = 'open-femme' | 'open-homme' | 'pro-femme' | 'pro-homme';

export const CATEGORIES_HYROX: { id: CategorieHyrox; nom: string; aide: string }[] = [
  { id: 'open-femme', nom: 'Open femme', aide: 'Aussi Doubles femmes et Relais' },
  { id: 'open-homme', nom: 'Open homme', aide: 'Aussi Doubles hommes et mixtes' },
  { id: 'pro-femme', nom: 'Pro femme', aide: 'Charges plus lourdes' },
  { id: 'pro-homme', nom: 'Pro homme', aide: 'Charges les plus lourdes' },
];

export const categorieValide = (c: unknown): c is CategorieHyrox => CATEGORIES_HYROX.some((x) => x.id === c);
export const nomCategorie = (c: CategorieHyrox) => CATEGORIES_HYROX.find((x) => x.id === c)!.nom;

export type StationId = 'ski' | 'poussee' | 'tirage' | 'burpees' | 'rameur' | 'farmer' | 'fentes' | 'wallballs';

export interface StationHyrox {
  id: StationId;
  nom: string;
  /** Ce qu'on fait en course : « 1 000 m », « 100 répétitions ». */
  effort: string;
  /** Quantité en course, et son unité, pour les séances réduites (moitié, quart). */
  quantite: number;
  unite: 'm' | 'rép.';
  /** Charge par catégorie ; absente = sans charge. */
  charges?: Record<CategorieHyrox, string>;
  /** Le nom de l'exercice dans la bibliothèque, pour la vidéo. */
  exercice: string;
  /** Consignes courtes, écrites pour Coach Os. */
  consignes: string[];
  /** Temps de référence (secondes) d'un amateur qui finit vers 1 h 30 en Open. Avis d'entraîneur. */
  reference: number;
}

export const STATIONS_HYROX: StationHyrox[] = [
  {
    id: 'ski',
    nom: 'Ski erg',
    effort: '1 000 m',
    quantite: 1000,
    unite: 'm',
    exercice: 'Ski erg',
    consignes: [
      'Tire avec le poids du corps : les hanches partent en arrière, les bras suivent.',
      'Garde une cadence que tu pourrais tenir 2 minutes de plus : tu cours juste après.',
    ],
    reference: 300,
  },
  {
    id: 'poussee',
    nom: 'Poussée de traîneau',
    effort: '50 m (4 × 12,5 m)',
    quantite: 50,
    unite: 'm',
    charges: { 'open-femme': '102 kg', 'open-homme': '152 kg', 'pro-femme': '152 kg', 'pro-homme': '202 kg' },
    exercice: 'Poussée de traîneau',
    consignes: [
      'Buste penché, bras tendus ou à mi-hauteur, petits pas rapides sur l’avant du pied.',
      'Évite de t’arrêter : relancer un traîneau arrêté coûte bien plus cher que d’avancer lentement.',
    ],
    reference: 210,
  },
  {
    id: 'tirage',
    nom: 'Tirage de traîneau',
    effort: '50 m (4 × 12,5 m)',
    quantite: 50,
    unite: 'm',
    charges: { 'open-femme': '78 kg', 'open-homme': '103 kg', 'pro-femme': '103 kg', 'pro-homme': '153 kg' },
    exercice: 'Tirage de traîneau à la corde',
    consignes: [
      'Jambes fléchies, bien campé : tire main sur main en t’aidant des jambes et du dos, pas seulement des bras.',
      'Laisse la corde tomber sur le côté pour ne pas te prendre les pieds dedans.',
    ],
    reference: 270,
  },
  {
    id: 'burpees',
    nom: 'Burpees saut en longueur',
    effort: '80 m',
    quantite: 80,
    unite: 'm',
    exercice: 'Burpee saut en longueur',
    consignes: [
      'Poitrine au sol, puis saut en avant pieds joints.',
      'Un rythme régulier sans pause vaut mieux que de grands sauts suivis d’arrêts.',
    ],
    reference: 300,
  },
  {
    id: 'rameur',
    nom: 'Rameur',
    effort: '1 000 m',
    quantite: 1000,
    unite: 'm',
    exercice: 'Rameur',
    consignes: [
      'Jambes, puis buste, puis bras ; au retour, dans l’ordre inverse.',
      'Des coups longs et puissants plutôt que rapides : autour de 24 à 28 par minute.',
    ],
    reference: 300,
  },
  {
    id: 'farmer',
    nom: 'Farmer carry',
    effort: '200 m',
    quantite: 200,
    unite: 'm',
    charges: { 'open-femme': '2 × 16 kg', 'open-homme': '2 × 24 kg', 'pro-femme': '2 × 24 kg', 'pro-homme': '2 × 32 kg' },
    exercice: 'Farmer carry kettlebells',
    consignes: ['Épaules basses, gainé, poignées bien serrées, pas courts et rapides.', 'Pose les poids le moins souvent possible.'],
    reference: 120,
  },
  {
    id: 'fentes',
    nom: 'Fentes marchées sac lesté',
    effort: '100 m',
    quantite: 100,
    unite: 'm',
    charges: { 'open-femme': '10 kg', 'open-homme': '20 kg', 'pro-femme': '20 kg', 'pro-homme': '30 kg' },
    exercice: 'Fentes marchées sac lesté',
    consignes: ['Sac sur les épaules, buste droit, le genou arrière touche le sol à chaque pas.', 'Des pas réguliers, pas trop longs : les cuisses doivent encore courir 1 km.'],
    reference: 270,
  },
  {
    id: 'wallballs',
    nom: 'Wall balls',
    effort: '100 répétitions',
    quantite: 100,
    unite: 'rép.',
    charges: { 'open-femme': '4 kg', 'open-homme': '6 kg', 'pro-femme': '6 kg', 'pro-homme': '9 kg' },
    exercice: 'Wall ball',
    consignes: [
      'Squat sous la parallèle, puis pousse avec les jambes pour lancer la balle au-dessus de la cible.',
      'Découpe dès le début en séries courtes (10 à 15) avec des pauses de quelques secondes.',
    ],
    reference: 360,
  },
];

export const station = (id: StationId) => STATIONS_HYROX.find((s) => s.id === id)!;

/** Temps de référence d'un amateur vers 1 h 30 : course 8 × 5:30, transitions 8 min (avis d'entraîneur). */
export const REFERENCE = { kmS: 330, roxzoneS: 480 };
const TOTAL_REFERENCE = REFERENCE.kmS * 8 + REFERENCE.roxzoneS + STATIONS_HYROX.reduce((s, x) => s + x.reference, 0);
/** Part des transitions dans le temps total. */
const PART_ROXZONE = REFERENCE.roxzoneS / TOTAL_REFERENCE;

/** Ce que donne une demi-simulation (le test HYROX) : temps total et temps de chaque atelier, en secondes. */
export interface DemiSimulation {
  totalS: number;
  stations: Partial<Record<StationId, number>>;
}

/** Estimation d'une course entière depuis la demi-simulation : la fatigue s'accumule, on ne fait pas juste × 2. */
export function estimationDepuisDemi(d: DemiSimulation): number | undefined {
  const st = STATIONS_HYROX.map((s) => d.stations[s.id]);
  if (!(d.totalS > 0) || st.some((x) => !(x! > 0))) return undefined;
  const ateliers = (st as number[]).reduce((a, b) => a + b, 0);
  const course = d.totalS - ateliers;
  if (course <= 0) return undefined;
  return course * 2 * 1.05 + ateliers * 2 * 1.1;
}

/** Allure de course visée pour une proposition depuis la VMA, en % de VMA (avis d'entraîneur). */
export const PART_VMA_HYROX = 82;

/** Un temps cible proposé : depuis le test s'il existe, sinon depuis la VMA (ateliers au temps de référence). */
export function tempsPropose(opts: { vma?: number; categorie?: CategorieHyrox; demi?: DemiSimulation }): { temps: number; source: string } | undefined {
  const depuisTest = opts.demi && estimationDepuisDemi(opts.demi);
  if (depuisTest) return { temps: arrondiMinute(depuisTest), source: 'd’après le test HYROX' };
  if (!vmaValide(opts.vma)) return undefined;
  const km = 3600 / ((opts.vma * PART_VMA_HYROX) / 100);
  const lourd = opts.categorie?.startsWith('pro') ? 1.15 : 1;
  const ateliers = STATIONS_HYROX.reduce((s, x) => s + x.reference, 0) * lourd;
  return { temps: arrondiMinute(km * 8 + REFERENCE.roxzoneS + ateliers), source: `d’après la VMA (${String(opts.vma).replace('.', ',')} km/h)` };
}

/** « 1:30:00 », « 1h30 », « 85 » (minutes) → secondes. */
export function lireObjectif(texte: string): number | undefined {
  const t = texte.trim().toLowerCase().replace(/\s/g, '');
  if (!t) return undefined;
  const h = /^(\d{1,2})h(\d{0,2})(?:min)?$/.exec(t);
  if (h) return Number(h[1]) * 3600 + Number(h[2] || 0) * 60;
  if (/^\d{1,3}$/.test(t)) return Number(t) * 60;
  const p = t.split(':').map(Number);
  if (p.some((x) => !Number.isInteger(x))) return undefined;
  if (p.length === 3) return p[0] * 3600 + p[1] * 60 + p[2];
  if (p.length === 2) return p[0] * 3600 + p[1] * 60;
  return undefined;
}

const arrondiMinute = (s: number) => Math.round(s / 60) * 60;

export interface Repartition {
  objectifS: number;
  roxzoneS: number;
  courseS: number;
  /** Allure visée au km. */
  kmS: number;
  allure: string;
  /** Allure en % de la VMA, si elle est connue. */
  pctVma?: number;
  /** Ce que veut dire ce % de VMA, en une phrase. */
  avis?: string;
  stations: { id: StationId; nom: string; tempsS: number; texte: string }[];
}

/**
 * Découpe un temps cible : transitions, course (8 km) et chaque atelier. Avec un test, la part course / ateliers et
 * le poids de chaque atelier suivent le client ; sans test, les temps de référence.
 */
export function repartir(objectifS: number, opts: { vma?: number; demi?: DemiSimulation } = {}): Repartition | undefined {
  if (!(objectifS >= 30 * 60 && objectifS <= 4 * 3600)) return undefined;
  const roxzoneS = objectifS * PART_ROXZONE;
  const reste = objectifS - roxzoneS;
  const demiOk = opts.demi && estimationDepuisDemi(opts.demi) !== undefined ? opts.demi : undefined;
  const poids = STATIONS_HYROX.map((s) => (demiOk ? demiOk.stations[s.id]! : s.reference));
  const totalPoids = poids.reduce((a, b) => a + b, 0);
  const partCourse = demiOk ? (demiOk.totalS - totalPoids) / demiOk.totalS : (REFERENCE.kmS * 8) / (REFERENCE.kmS * 8 + STATIONS_HYROX.reduce((s, x) => s + x.reference, 0));
  const courseS = reste * partCourse;
  const ateliersS = reste - courseS;
  const kmS = courseS / 8;
  const r: Repartition = {
    objectifS,
    roxzoneS,
    courseS,
    kmS,
    allure: `${allureLisible(kmS)} /km`,
    stations: STATIONS_HYROX.map((s, i) => {
      const tempsS = (ateliersS * poids[i]) / totalPoids;
      return { id: s.id, nom: s.nom, tempsS, texte: dureeCourse(tempsS) };
    }),
  };
  if (vmaValide(opts.vma)) {
    const pct = Math.round((3600 / kmS / opts.vma) * 100);
    r.pctVma = pct;
    r.avis =
      pct > 90
        ? 'Très ambitieux : plus vite que l’allure seuil, difficile à tenir 8 fois après les ateliers.'
        : pct >= 78
          ? 'Cohérent avec sa VMA : une allure proche du seuil, qu’on travaille en fractionné long.'
          : 'Confortable pour sa VMA : l’objectif peut être plus ambitieux, ou les ateliers sont le vrai frein.';
  }
  return r;
}

// --- Séance enchaînée : course + atelier, minutée segment par segment ------------------------------------------

export type Dose = 0.25 | 0.5 | 1;
export const DOSES: { valeur: Dose; nom: string }[] = [
  { valeur: 0.25, nom: 'Un quart' },
  { valeur: 0.5, nom: 'La moitié' },
  { valeur: 1, nom: 'Comme en course' },
];

export interface ConfigEnchaine {
  /** Distance de chaque course, en mètres. */
  courseM: number;
  /** Un atelier par tour, dans l'ordre. */
  stations: StationId[];
  /** Part de la quantité de course faite à chaque atelier. */
  dose: Dose;
}

export const ENCHAINE_DEFAUT: ConfigEnchaine = { courseM: 1000, stations: ['ski', 'rameur', 'farmer', 'wallballs'], dose: 0.5 };

/** Quelques séances toutes prêtes. */
export const ENCHAINES_TYPES: { nom: string; quoi: string; config: ConfigEnchaine }[] = [
  { nom: 'Découverte', quoi: '4 × (500 m + un quart d’atelier)', config: { courseM: 500, stations: ['ski', 'rameur', 'farmer', 'wallballs'], dose: 0.25 } },
  { nom: 'Classique', quoi: '4 × (1 km + une moitié d’atelier)', config: ENCHAINE_DEFAUT },
  { nom: 'Jambes lourdes', quoi: '4 × (1 km + traîneaux, fentes, burpees)', config: { courseM: 1000, stations: ['poussee', 'tirage', 'fentes', 'burpees'], dose: 0.5 } },
  { nom: 'Demi-course', quoi: '8 × (500 m + une moitié d’atelier)', config: { courseM: 500, stations: STATIONS_HYROX.map((s) => s.id), dose: 0.5 } },
];

export function configEnchaineValide(c: unknown): c is ConfigEnchaine {
  const x = c as ConfigEnchaine;
  return (
    !!x &&
    Number.isInteger(x.courseM) &&
    x.courseM >= 100 &&
    x.courseM <= 3000 &&
    Array.isArray(x.stations) &&
    x.stations.length >= 1 &&
    x.stations.length <= 8 &&
    x.stations.every((s) => STATIONS_HYROX.some((y) => y.id === s)) &&
    DOSES.some((d) => d.valeur === x.dose)
  );
}

/** Quantité d'un atelier dans la séance : « 500 m », « 50 rép. » (arrondie à 5). */
export function quantiteSeance(id: StationId, dose: Dose): string {
  const s = station(id);
  const q = Math.max(5, Math.round((s.quantite * dose) / 5) * 5);
  return `${q.toLocaleString('fr-FR')} ${s.unite}`;
}

export interface Segment {
  type: 'course' | 'atelier';
  tour: number;
  libelle: string;
  /** Temps visé (secondes), si un objectif est connu. */
  viseS?: number;
}

const distance = (m: number) => (m >= 1000 ? `${String(m / 1000).replace('.', ',')} km` : `${m} m`);

/** Les segments de la séance, dans l'ordre : course, atelier, course, atelier… */
export function segments(c: ConfigEnchaine, rep?: Repartition): Segment[] {
  return c.stations.flatMap((id, i) => {
    const s = station(id);
    const cible = rep?.stations.find((x) => x.id === id);
    return [
      { type: 'course' as const, tour: i + 1, libelle: `Course ${distance(c.courseM)}`, viseS: rep ? (rep.kmS * c.courseM) / 1000 : undefined },
      { type: 'atelier' as const, tour: i + 1, libelle: `${s.nom} · ${quantiteSeance(id, c.dose)}`, viseS: cible ? cible.tempsS * c.dose : undefined },
    ];
  });
}

/** Un chrono qui passe d'un segment au suivant d'un appui. Juste même écran verrouillé : tout part des heures. */
export interface ChronoEnchaine {
  departLe: number;
  /** Heure de fin de chaque segment terminé. */
  fins: number[];
}

export const demarrer = (maintenant: number): ChronoEnchaine => ({ departLe: maintenant, fins: [] });

export function suivant(ch: ChronoEnchaine, nbSegments: number, maintenant: number): ChronoEnchaine {
  if (ch.fins.length >= nbSegments) return ch;
  return { ...ch, fins: [...ch.fins, Math.max(maintenant, ch.fins.at(-1) ?? ch.departLe)] };
}

/** Annule le dernier appui (appui en trop). */
export const annulerDernier = (ch: ChronoEnchaine): ChronoEnchaine => ({ ...ch, fins: ch.fins.slice(0, -1) });

/** Durée de chaque segment terminé, en secondes. */
export function tempsSegments(ch: ChronoEnchaine): number[] {
  return ch.fins.map((f, i) => (f - (i === 0 ? ch.departLe : ch.fins[i - 1])) / 1000);
}

/** Où en est la séance : segment en cours, temps dans le segment et depuis le départ. */
export function etatChrono(ch: ChronoEnchaine, nbSegments: number, maintenant: number) {
  const fini = ch.fins.length >= nbSegments;
  const fin = fini ? ch.fins.at(-1)! : maintenant;
  const debutSegment = ch.fins.at(-1) ?? ch.departLe;
  return { fini, index: Math.min(ch.fins.length, nbSegments - 1), segmentS: fini ? 0 : (fin - debutSegment) / 1000, totalS: (fin - ch.departLe) / 1000 };
}

/** Une séance enchaînée faite, gardée pour le suivi. */
export interface EnchaineFait {
  /** AAAA-MM-JJ. */
  date: string;
  config: ConfigEnchaine;
  /** Durée de chaque segment, en secondes, dans l'ordre. */
  temps: number[];
}

export function enchaineFaitValide(e: unknown): e is EnchaineFait {
  const x = e as EnchaineFait;
  return (
    !!x &&
    typeof x.date === 'string' &&
    /^\d{4}-\d{2}-\d{2}$/.test(x.date) &&
    configEnchaineValide(x.config) &&
    Array.isArray(x.temps) &&
    x.temps.length === x.config.stations.length * 2 &&
    x.temps.every((t) => typeof t === 'number' && t >= 0 && t < 4 * 3600)
  );
}

/** Résumé d'une séance faite : temps total, temps de course, temps aux ateliers, allure moyenne. */
export function bilanEnchaine(e: EnchaineFait) {
  const course = e.temps.filter((_, i) => i % 2 === 0).reduce((a, b) => a + b, 0);
  const ateliers = e.temps.filter((_, i) => i % 2 === 1).reduce((a, b) => a + b, 0);
  const km = (course / (e.config.courseM * e.config.stations.length)) * 1000;
  return { totalS: course + ateliers, courseS: course, ateliersS: ateliers, allure: `${allureLisible(km)} /km`, kmS: km };
}

/** Écart avec le temps visé : « 12 s plus vite », « 25 s de plus ». */
export function ecart(faitS: number, viseS: number | undefined): { texte: string; mieux: boolean } | undefined {
  if (viseS === undefined || !(viseS > 0)) return undefined;
  const d = Math.round(faitS - viseS);
  if (Math.abs(d) < 3) return { texte: 'dans le temps', mieux: true };
  const t = Math.abs(d) >= 60 ? dureeCourse(Math.abs(d)) : `${Math.abs(d)} s`;
  return d < 0 ? { texte: `${t} plus vite`, mieux: true } : { texte: `${t} de plus`, mieux: false };
}

/** Garde les 12 dernières séances, la plus récente en premier. */
export const ajouterEnchaine = (liste: EnchaineFait[], e: EnchaineFait) => [e, ...liste].slice(0, 12);

// --- Réglages HYROX d'un client ---------------------------------------------------------------------------------

export interface ReglagesHyrox {
  categorie?: CategorieHyrox;
  /** Temps cible choisi, en secondes. */
  objectifS?: number;
  enchaines: EnchaineFait[];
}

export const REGLAGES_HYROX_VIDES: ReglagesHyrox = { enchaines: [] };

export function lireReglagesHyrox(r: { categorie?: unknown; objectif_s?: unknown; enchaines?: unknown } | null | undefined): ReglagesHyrox {
  if (!r) return { enchaines: [] };
  const objectif = Number(r.objectif_s);
  return {
    categorie: categorieValide(r.categorie) ? r.categorie : undefined,
    objectifS: Number.isInteger(objectif) && objectif >= 1800 && objectif <= 14400 ? objectif : undefined,
    enchaines: Array.isArray(r.enchaines) ? r.enchaines.filter(enchaineFaitValide).slice(0, 12) : [],
  };
}
