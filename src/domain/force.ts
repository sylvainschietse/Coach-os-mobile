// La force d'un client exercice par exercice : la même lecture côté coach (Fiche client › Suivi › Force) et côté
// client (Progrès › Ma force). Une courbe par exercice, un point par jour : la charge la plus lourde si des charges
// sont notées, sinon la meilleure série en répétitions, sinon la plus longue durée tenue. Règles pures, dates AAAA-MM-JJ.
import { formaterNombre } from './suivi';
import type { CourbeExercice } from './suivi-entrainement';
import type { PointDate } from './suivi-periode';

export type MesureForce = 'charge' | 'repetitions' | 'duree';

/** Un jour d'entraînement : la valeur suivie, et pour une charge, les répétitions et le max estimé (1RM). */
export interface PointForce extends PointDate {
  /** Répétitions faites à la charge max du jour : « 85 kg × 6 ». */
  repetitions?: number;
  /** Max estimé ce jour-là (1RM, formule d'Epley) d'après la meilleure série. */
  rm?: number;
}

export interface SerieForce {
  exerciceId: string;
  nom: string;
  mesure: MesureForce;
  /** « kg », « reps » ou « s ». */
  unite: string;
  /** « charge max » ou « meilleure série ». */
  libelle: string;
  points: PointForce[];
}

/** Ce que l'on suit pour un exercice, et ses points dans l'ordre des dates. */
export function serieForce(c: CourbeExercice): SerieForce {
  const mesure: MesureForce = c.points.some((p) => p.chargeMax !== undefined)
    ? 'charge'
    : c.points.some((p) => p.repetitions !== undefined)
      ? 'repetitions'
      : 'duree';
  const valeur = (p: CourbeExercice['points'][number]) =>
    mesure === 'charge' ? p.chargeMax : mesure === 'repetitions' ? p.repetitions : p.duree;
  return {
    exerciceId: c.exerciceId,
    nom: c.nom,
    mesure,
    unite: mesure === 'charge' ? 'kg' : mesure === 'repetitions' ? 'reps' : 's',
    libelle: mesure === 'charge' ? 'charge max' : 'meilleure série',
    points: c.points
      .map((p) => ({
        date: p.date,
        valeur: valeur(p),
        ...(mesure === 'charge' && p.repsChargeMax !== undefined ? { repetitions: p.repsChargeMax } : {}),
        ...(mesure === 'charge' && p.rm !== undefined ? { rm: p.rm } : {}),
      }))
      .filter((p): p is PointForce => p.valeur !== undefined)
      .sort((a, b) => a.date.localeCompare(b.date)),
  };
}

export interface ForceSurPeriode<P extends PointDate = PointDate> {
  /** Les points de la période. */
  dedans: P[];
  /** La meilleure valeur de la période. */
  meilleur?: number;
  /** Le jour du meilleur de la période (le plus récent en cas d'égalité). */
  jourMeilleur?: P;
  /** Le dernier point avant la période : « la fois d'avant ». */
  avant?: P;
  /** Dernier point de la période moins la fois d'avant (ou moins le premier de la période s'il n'y a rien avant). */
  ecart?: number;
}

export function forceSurPeriode<P extends PointDate>(points: P[], debut: string, fin: string): ForceSurPeriode<P> {
  const dedans = points.filter((p) => p.date >= debut && p.date <= fin);
  const avant = points.filter((p) => p.date < debut).at(-1);
  const dernier = dedans.at(-1);
  const reference = avant ?? (dedans.length >= 2 ? dedans[0] : undefined);
  const jourMeilleur = dedans.length ? dedans.reduce((m, p) => (p.valeur >= m.valeur ? p : m)) : undefined;
  return {
    dedans,
    meilleur: jourMeilleur?.valeur,
    jourMeilleur,
    avant,
    ecart: dernier && reference ? dernier.valeur - reference.valeur : undefined,
  };
}

export interface DepuisLeDebut {
  premier: PointDate;
  /** La meilleure valeur jamais faite, et son jour (le plus récent en cas d'égalité). */
  meilleur: PointDate;
  /** Meilleur moins premier : ce que le client a gagné. */
  gain: number;
  seances: number;
}

export function depuisLeDebut(points: PointDate[]): DepuisLeDebut | undefined {
  if (!points.length) return undefined;
  const meilleur = points.reduce((m, p) => (p.valeur >= m.valeur ? p : m));
  return { premier: points[0], meilleur, gain: meilleur.valeur - points[0].valeur, seances: points.length };
}

/** « +12,5 kg », « −2 reps », « = » quand rien n'a bougé. */
export function signeForce(n: number, unite: string): string {
  if (Math.round(n * 10) === 0) return '=';
  return `${n > 0 ? '+' : '−'}${formaterNombre(Math.abs(n))} ${unite}`;
}

/** « 9 nov. » finit déjà par un point : pas de second point en fin de phrase. */
const finDePhrase = (t: string) => (t.endsWith('.') ? t : `${t}.`);

/** Max estimé (1RM) le plus haut sur des points, et son jour. */
export function meilleurRm(points: PointForce[]): PointForce | undefined {
  const avecRm = points.filter((p) => p.rm !== undefined);
  return avecRm.length ? avecRm.reduce((m, p) => (p.rm! >= m.rm! ? p : m)) : undefined;
}

/** « 85 kg × 6 » ; sans répétitions notées : « 85 kg ». */
export function chargeEtReps(valeur: number, unite: string, repetitions?: number): string {
  return `${formaterNombre(valeur)} ${unite}${repetitions ? ` × ${repetitions}` : ''}`;
}

/**
 * La phrase sous la courbe : au client, à la deuxième personne ; au coach (`prenom` donné), à la troisième, sans
 * encouragement.
 */
export function phraseProgres(s: SerieForce, d: DepuisLeDebut, dateCourte: (d: string) => string, prenom?: string): string {
  const premiere = dateCourte(d.premier.date);
  if (d.seances < 2)
    return prenom
      ? `Noté une seule fois, le ${finDePhrase(premiere)} La courbe apparaîtra quand ${prenom} le refera.`
      : `Première fois notée le ${finDePhrase(premiere)} Refais-le pour voir ta courbe monter.`;
  const ecart = `de ${formaterNombre(d.premier.valeur)} à ${formaterNombre(d.meilleur.valeur)} ${s.unite}`;
  if (d.gain > 0) return `${signeForce(d.gain, s.unite)} depuis ${prenom ? 'sa' : 'ta'} première fois, le ${premiere} : ${ecart}.`;
  return prenom
    ? `Fait ${d.seances} fois depuis le ${premiere}. Sa meilleure : ${formaterNombre(d.meilleur.valeur)} ${s.unite}.`
    : `Fait ${d.seances} fois depuis le ${premiere}. Ta meilleure : ${formaterNombre(d.meilleur.valeur)} ${s.unite}, continue comme ça.`;
}

/** Les exercices faits sur la période d'abord : c'est eux qu'on regarde. L'ordre de départ est gardé dans chaque groupe. */
export function exercicesDeLaPeriode<T extends { points: PointDate[] }>(series: T[], debut: string, fin: string): T[] {
  const fait = (s: T) => s.points.some((p) => p.date >= debut && p.date <= fin);
  return [...series.filter(fait), ...series.filter((s) => !fait(s))];
}
