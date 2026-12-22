// Défis entre clients : le coach lance un défi sur une période (pas, eau, séances ou jours actifs), les participants
// voient le classement. Les scores viennent de ce qui est déjà noté (suivis du quotidien, séances, montre).
// Règles pures, sans écran ni base.

export type MesureDefi = 'pas' | 'eau' | 'seances' | 'jours_actifs';

export interface Defi {
  id: string;
  coachId: string;
  titre: string;
  mesure: MesureDefi;
  /** Objectif personnel facultatif : chacun voit s'il l'a atteint. */
  objectif?: number | null;
  /** AAAA-MM-JJ, bornes comprises. */
  debut: string;
  fin: string;
  /** Récompense facultative, ex. « 1 séance offerte ». */
  recompense?: string | null;
  /** Qui la gagne : le premier (ex aequo compris) ou tous ceux qui atteignent l'objectif. */
  recompensePour?: 'premier' | 'objectif';
  /** Le coach l'a remise. */
  recompenseRemise?: boolean;
}

export const IDEES_RECOMPENSE = [
  '1 séance offerte',
  'Une séance en duo offerte',
  'Un bilan offert',
  '10 % sur le mois suivant',
  'Un petit cadeau (gourde, t-shirt…)',
];

/** Ceux qui gagnent la récompense, une fois le défi terminé (ou dès maintenant pour l'objectif atteint). */
export function gagnants(d: Pick<Defi, 'recompense' | 'recompensePour' | 'objectif'>, rangs: Rang[]): Rang[] {
  if (!d.recompense) return [];
  if (d.recompensePour === 'objectif') return d.objectif ? rangs.filter((r) => r.atteint) : [];
  return rangs.filter((r) => r.rang === 1 && r.score > 0);
}

/** « À gagner : 1 séance offerte (pour le premier) ». */
export function texteRecompense(d: Pick<Defi, 'recompense' | 'recompensePour'>): string {
  if (!d.recompense) return '';
  return `À gagner : ${d.recompense} (${d.recompensePour === 'objectif' ? 'pour chaque personne qui atteint l’objectif' : 'pour le premier'})`;
}

export interface LigneClassement {
  clientId: string;
  /** Prénom et initiale du nom. */
  nom: string;
  score: number;
  moi: boolean;
}

export const MESURES_DEFI: {
  cle: MesureDefi;
  libelle: string;
  unite: string;
  aide: string;
}[] = [
  {
    cle: 'pas',
    libelle: 'Nombre de pas',
    unite: 'pas',
    aide: 'Total des pas notés ou lus sur le téléphone et la montre.',
  },
  {
    cle: 'seances',
    libelle: 'Séances',
    unite: 'séances',
    aide: 'Séances du programme et activités de la montre.',
  },
  {
    cle: 'jours_actifs',
    libelle: 'Jours actifs',
    unite: 'jours',
    aide: 'Jours avec au moins une séance ou une activité.',
  },
  {
    cle: 'eau',
    libelle: 'Eau bue',
    unite: 'L',
    aide: 'Total de l’eau notée chaque jour.',
  },
];

export const DUREE_MAX_JOURS = 93;

const jour = (s: string) => new Date(`${s}T12:00:00Z`).getTime();
export const joursEntre = (a: string, b: string) => Math.round((jour(b) - jour(a)) / 86400000);
const decaler = (s: string, n: number) => {
  const d = new Date(`${s}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

/** Idées prêtes à lancer, à partir d'aujourd'hui. */
export function modelesDefi(aujourdhui: string): Omit<Defi, 'id' | 'coachId'>[] {
  return [
    {
      titre: '70 000 pas en une semaine',
      mesure: 'pas',
      objectif: 70000,
      debut: aujourdhui,
      fin: decaler(aujourdhui, 6),
    },
    {
      titre: '12 séances en un mois',
      mesure: 'seances',
      objectif: 12,
      debut: aujourdhui,
      fin: decaler(aujourdhui, 29),
    },
    {
      titre: '20 jours actifs ce mois-ci',
      mesure: 'jours_actifs',
      objectif: 20,
      debut: aujourdhui,
      fin: decaler(aujourdhui, 29),
    },
    {
      titre: '2 L d’eau par jour pendant 2 semaines',
      mesure: 'eau',
      objectif: 28,
      debut: aujourdhui,
      fin: decaler(aujourdhui, 13),
    },
  ];
}

export function erreursDefi(
  d: Pick<Defi, 'titre' | 'mesure' | 'objectif' | 'debut' | 'fin' | 'recompense' | 'recompensePour'>,
  participants: number,
): string[] {
  const e: string[] = [];
  if (!d.titre.trim()) e.push('Donne un nom au défi.');
  if (d.titre.trim().length > 80) e.push('Le nom du défi tient en 80 caractères.');
  if (!MESURES_DEFI.some((m) => m.cle === d.mesure)) e.push('Choisis ce qui compte dans le défi.');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d.debut) || !/^\d{4}-\d{2}-\d{2}$/.test(d.fin)) e.push('Dates au format AAAA-MM-JJ.');
  else if (d.fin < d.debut) e.push('La fin doit venir après le début.');
  else if (joursEntre(d.debut, d.fin) >= DUREE_MAX_JOURS) e.push('Un défi dure au plus 3 mois.');
  if (d.objectif !== null && d.objectif !== undefined && !(d.objectif > 0)) e.push('L’objectif doit être un nombre positif, ou vide.');
  if (participants < 2) e.push('Choisis au moins deux participants.');
  if (d.recompense && d.recompense.trim().length > 120) e.push('La récompense tient en 120 caractères.');
  if (d.recompense?.trim() && d.recompensePour === 'objectif' && !d.objectif) e.push('Pour récompenser l’objectif atteint, fixe un objectif.');
  return e;
}

export type EtatDefi = { etat: 'a_venir'; dans: number } | { etat: 'en_cours'; reste: number } | { etat: 'termine' };

export function etatDefi(d: Pick<Defi, 'debut' | 'fin'>, aujourdhui: string): EtatDefi {
  if (aujourdhui < d.debut) return { etat: 'a_venir', dans: joursEntre(aujourdhui, d.debut) };
  if (aujourdhui > d.fin) return { etat: 'termine' };
  return { etat: 'en_cours', reste: joursEntre(aujourdhui, d.fin) + 1 };
}

export function texteEtat(e: EtatDefi): string {
  if (e.etat === 'a_venir') return e.dans === 1 ? 'Commence demain' : `Commence dans ${e.dans} jours`;
  if (e.etat === 'termine') return 'Terminé';
  return e.reste === 1 ? 'Dernier jour' : `Encore ${e.reste} jours`;
}

export interface Rang extends LigneClassement {
  rang: number;
  atteint: boolean;
  /** Part de l'objectif (0 à 100), null sans objectif. */
  progression: number | null;
}

/** Classement du plus haut score au plus bas ; ex aequo au même rang (1, 2, 2, 4), puis par nom. */
export function classer(lignes: LigneClassement[], objectif?: number | null): Rang[] {
  const tries = [...lignes].sort((a, b) => b.score - a.score || a.nom.localeCompare(b.nom, 'fr'));
  return tries.map((l, i) => {
    const rang = tries.findIndex((x) => x.score === l.score) + 1;
    return {
      ...l,
      rang: i === 0 ? 1 : rang,
      atteint: !!objectif && l.score >= objectif,
      progression: objectif ? Math.min(100, Math.round((l.score / objectif) * 100)) : null,
    };
  });
}

export function formaterScore(score: number, mesure: MesureDefi): string {
  const unite = MESURES_DEFI.find((m) => m.cle === mesure)!.unite;
  const n = mesure === 'eau' ? Math.round(score * 10) / 10 : Math.round(score);
  const singulier = n <= 1 && (mesure === 'seances' || mesure === 'jours_actifs');
  return `${n.toLocaleString('fr-FR')} ${singulier ? unite.replace(/s$/, '') : unite}`;
}

/** Score d'un client calculé hors base (mode démo) : mêmes règles que la fonction classement_defi. */
export function scoreLocal(
  d: Pick<Defi, 'mesure' | 'debut' | 'fin'>,
  releves: { jour: string; indicateur: string; valeur: number }[],
  seances: { jour: string }[],
): number {
  const dans = (j: string) => j >= d.debut && j <= d.fin;
  if (d.mesure === 'pas' || d.mesure === 'eau') return releves.filter((r) => r.indicateur === d.mesure && dans(r.jour)).reduce((s, r) => s + r.valeur, 0);
  const jours = seances.map((s) => s.jour).filter(dans);
  return d.mesure === 'seances' ? jours.length : new Set(jours).size;
}

/** 1er, 2e, 3e… */
export const ordinal = (n: number) => `${n}${n === 1 ? 'er' : 'e'}`;

/** Une phrase d'encouragement pour le participant selon sa place. */
export function messageParticipant(r: Rang | undefined, total: number, e: EtatDefi): string {
  if (!r) return '';
  if (r.atteint) return 'Objectif atteint, bravo !';
  if (e.etat === 'termine') return r.rang === 1 ? 'Tu termines premier du défi !' : `Tu termines ${ordinal(r.rang)} sur ${total}.`;
  if (r.rang === 1) return 'Tu es en tête, garde le rythme !';
  return `Tu es ${ordinal(r.rang)} sur ${total} : chaque jour compte.`;
}

// ---------- Choisir les participants vite ----------

/** Un groupe de clients à cocher d'un coup : enregistré par le coach, ou les participants d'un défi passé. */
export interface GroupeParticipants {
  id: string;
  nom: string;
  membres: string[];
}

/** Tous les membres du groupe (encore clients) sont-ils déjà cochés ? */
export function groupeCoche(selection: string[], membres: string[], clients: string[]): boolean {
  const presents = membres.filter((m) => clients.includes(m));
  return presents.length > 0 && presents.every((m) => selection.includes(m));
}

/**
 * Toucher un groupe ajoute ses membres à la sélection ; s'ils y sont déjà tous, il les retire.
 * Les anciens clients du groupe (partis depuis) sont ignorés. L'ordre de la liste des clients est gardé.
 */
export function basculerGroupe(selection: string[], membres: string[], clients: string[]): string[] {
  const presents = membres.filter((m) => clients.includes(m));
  const garde = groupeCoche(selection, presents, clients) ? selection.filter((s) => !presents.includes(s)) : [...new Set([...selection, ...presents])];
  return clients.filter((c) => garde.includes(c));
}

/** Les défis passés deviennent des groupes « Comme … » (les plus récents d'abord, sans doublon de liste). */
export function groupesDesDefis(liste: { id: string; titre: string; fin: string; participants: string[] }[], max = 4): GroupeParticipants[] {
  const vus = new Set<string>();
  const res: GroupeParticipants[] = [];
  for (const d of [...liste].sort((a, b) => b.fin.localeCompare(a.fin))) {
    const cle = [...d.participants].sort().join(',');
    if (!d.participants.length || vus.has(cle)) continue;
    vus.add(cle);
    res.push({
      id: `defi:${d.id}`,
      nom: `Comme « ${d.titre} »`,
      membres: d.participants,
    });
    if (res.length >= max) break;
  }
  return res;
}
