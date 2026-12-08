// Programmes écrits semaine par semaine dans les consignes (« Semaine 5 : 3 × 6 min. Semaine 6 : 3 × 7 min. ») :
// le client voit les chiffres de SA semaine, et un chrono d'intervalles se règle tout seul depuis « 8 × 30 s / 30 s ».
import type { ConfigMinuteur } from './minuteur';
import type { LignePrescription, Seance } from './types';

export interface MorceauSemaine {
  semaines: number[];
  /** Ce qui suit « Semaine N : » jusqu'à la semaine suivante ; vide quand la phrase n'a pas de deux-points. */
  texte: string;
}

const MARQUE = /Semaines?\s+(\d{1,2})(?:\s*(et|à|-|–)\s*(\d{1,2}))?(?:\s*\([^)]{0,40}\))?\s*(:)?\s*/g;

/** Découpe un texte de consignes en morceaux « Semaine N : … ». */
export function morceauxSemaines(texte: string | undefined): MorceauSemaine[] {
  if (!texte) return [];
  const marques = [...texte.matchAll(MARQUE)];
  return marques.map((m, i) => {
    const a = Number(m[1]);
    const b = m[3] ? Number(m[3]) : a;
    const semaines =
      m[2] === 'et' ? [a, b] : b >= a && b - a <= 20 ? Array.from({ length: b - a + 1 }, (_, k) => a + k) : [a];
    const fin = i + 1 < marques.length ? marques[i + 1].index : texte.length;
    const brut = m[4] ? texte.slice(m.index + m[0].length, fin) : '';
    return { semaines, texte: brut.trim().replace(/[.;]\s*$/, '').trim() };
  });
}

const semainesDe = (l: LignePrescription) => morceauxSemaines(l.consignes).flatMap((m) => m.semaines);

/**
 * Numéro de semaine du programme pour la semaine `semaineDuCycle` (1 = première semaine du cycle en cours) :
 * le cycle commence à la plus petite semaine citée dans ses séances (le cycle 2 d'un plan de 16 semaines cite 5 à 8).
 */
export function semaineDuProgramme(seances: Seance[], semaineDuCycle: number | null | undefined): number | null {
  if (!semaineDuCycle || semaineDuCycle < 1) return null;
  const toutes = seances.flatMap((s) => s.blocs.flatMap((b) => b.lignes.flatMap(semainesDe)));
  if (!toutes.length) return null;
  return Math.min(...toutes) + semaineDuCycle - 1;
}

const ARRET = /\s+(?:à|au|dont|puis|en|avec|sur)\s|[,(+]|\.\s|\.$/;

/** Séries et répétitions lues au début d'un morceau : « 3 × 7 min », « 2 × 8 × 30/30 », « 45 min », « 2 séries ». */
export function lirePrescription(texte: string, base: Pick<LignePrescription, 'series' | 'repetitions'>) {
  const t = texte.trim();
  const series = /^(\d{1,2})\s*séries?\b/i.exec(t);
  if (series) return { series: Number(series[1]) };
  const coupe = (s: string) => s.split(ARRET)[0].trim();
  const double = /^(\d{1,2})\s*[×x]\s*(\d{1,2}\s*[×x]\s*.+)$/.exec(t);
  if (double) return { series: Number(double[1]), repetitions: coupe(double[2]) };
  const simple = /^(\d{1,2})\s*[×x]\s*(.+)$/.exec(t);
  if (simple) {
    const reste = coupe(simple[2]);
    if (!reste) return null;
    // « 3 × 6 min » se range en 3 séries de « 6 min » ; une ligne écrite « 6 × 2 min » en une seule série garde ce format.
    if (/[×x/]/.test(base.repetitions ?? '') || reste.includes('/')) return { series: 1, repetitions: `${simple[1]} × ${reste}` };
    return { series: Number(simple[1]), repetitions: reste };
  }
  const duree = /^(\d{1,3}(?:\s*[–-]\s*\d{1,3})?\s*(?:min|s|km|m)\b)/.exec(t);
  if (duree) return { series: 1, repetitions: duree[1] };
  return null;
}

export type LigneDeLaSemaine = LignePrescription & { semaine?: { numero: number; texte: string } };

/** La ligne telle que le client doit la faire cette semaine (inchangée si les consignes ne parlent pas de cette semaine). */
export function ligneDeLaSemaine(l: LignePrescription, semaine: number | null): LigneDeLaSemaine {
  if (!semaine) return l;
  const m = morceauxSemaines(l.consignes).find((x) => x.semaines.includes(semaine) && x.texte);
  if (!m) return l;
  const p = lirePrescription(m.texte, l);
  return {
    ...l,
    ...(p?.series && p.series >= 1 && p.series <= 20 ? { series: p.series } : {}),
    ...(p?.repetitions ? { repetitions: p.repetitions, repetitionsMin: undefined, repetitionsMax: undefined } : {}),
    semaine: { numero: semaine, texte: m.texte },
  };
}

export function seanceDeLaSemaine(s: Seance, semaine: number | null): Seance {
  if (!semaine) return s;
  return { ...s, blocs: s.blocs.map((b) => ({ ...b, lignes: b.lignes.map((l) => ligneDeLaSemaine(l, semaine)) })) };
}

const enSecondes = (n: string, unite: string | undefined) => {
  const v = Number(n.replace(',', '.'));
  return Math.round(unite === 'min' ? v * 60 : v);
};

/**
 * Chrono d'intervalles déduit des répétitions, quand le coach n'en a pas réglé :
 * « 8 × 30 s / 30 s » (2 séries) → 8 intervalles de 30 s / 30 s, 2 tours ; « 6 × 2 min » → 6 × 2 min, récup entre ;
 * « 6 min » sur 3 séries → 3 × 6 min. Les distances (« 5 × 1000 m ») n'ont pas de chrono.
 */
export function chronoDeLigne(l: Pick<LignePrescription, 'series' | 'repetitions' | 'recuperationS' | 'minuteur'>): ConfigMinuteur | undefined {
  if (l.minuteur) return l.minuteur;
  const r = (l.repetitions ?? '').trim();
  const series = Math.max(1, l.series || 1);
  const recup = Math.max(0, Math.round(l.recuperationS ?? 0));
  const N = '(\\d+(?:[.,]\\d+)?)';
  const U = '\\s*(s|min)?';
  let config: ConfigMinuteur | undefined;
  const avecRepos = new RegExp(`^(\\d{1,2})\\s*[×x]\\s*${N}${U}\\s*/\\s*${N}${U}$`, 'i').exec(r);
  const sansRepos = new RegExp(`^(\\d{1,2})\\s*[×x]\\s*${N}\\s*(s|min)$`, 'i').exec(r);
  // « 35–40 min » : le chrono part sur le bas de la fourchette.
  const seul = new RegExp(`^${N}(\\s*[–-]\\s*\\d+(?:[.,]\\d+)?)?\\s*(s|min)$`, 'i').exec(r);
  if (avecRepos) {
    const uniteTravail = avecRepos[3] ?? avecRepos[5] ?? 's';
    config = {
      exercices: Number(avecRepos[1]),
      travailS: enSecondes(avecRepos[2], uniteTravail),
      reposS: enSecondes(avecRepos[4], avecRepos[5] ?? uniteTravail),
      tours: series,
      reposEntreToursS: series > 1 ? recup : 0,
      type: 'intervalles',
    };
  } else if (sansRepos) {
    config = {
      exercices: Number(sansRepos[1]),
      travailS: enSecondes(sansRepos[2], sansRepos[3]),
      reposS: recup,
      tours: series,
      reposEntreToursS: series > 1 ? recup : 0,
      type: 'intervalles',
    };
  } else if (seul && ((series >= 2 && !seul[2]) || (series === 1 && enSecondes(seul[1], seul[3]) >= 300))) {
    // Plusieurs séries : des tours (pas de fourchette). Une seule de 5 min ou plus (footing, sortie longue) : un compte à rebours, sans montre.
    config = { exercices: 1, travailS: enSecondes(seul[1], seul[3]), reposS: 0, tours: series, reposEntreToursS: series > 1 ? recup : 0, type: 'intervalles' };
  }
  if (!config) return undefined;
  const ok =
    config.exercices >= 1 && config.exercices <= 30 && config.travailS >= 5 && config.travailS <= 3600 && config.reposS <= 3600 && config.tours <= 60 && config.reposEntreToursS <= 3600;
  return ok && (config.exercices * config.tours > 1 || config.travailS >= 300) ? config : undefined;
}

const duree = (s: number) => (s % 60 === 0 ? `${s / 60} min` : s > 60 ? `${Math.floor(s / 60)} min ${s % 60} s` : `${s} s`);

/** Résumé d'un chrono de course : « 8 × 30 s / 30 s · 2 tours · 3 min entre les tours ». */
export function resumeChronoCourse(c: ConfigMinuteur): string {
  if (c.exercices * c.tours === 1) return `${duree(c.travailS)} de course`;
  const effort = `${c.exercices > 1 ? `${c.exercices} × ` : ''}${duree(c.travailS)}${c.reposS > 0 ? ` / ${duree(c.reposS)}` : ''}`;
  const tours = c.tours > 1 ? ` · ${c.tours} ${c.exercices > 1 ? 'tours' : 'fois'}` : '';
  const entre = c.tours > 1 && c.reposEntreToursS > 0 ? ` · ${duree(c.reposEntreToursS)} de récup entre` : '';
  return effort + tours + entre;
}

const SEC = (n: string, u: string) => Math.round(Number(n.replace(',', '.')) * (u === 'min' ? 60 : 1));

/** Temps d'effort prévu par série, lu dans les répétitions : « 35 min », « 35–40 min » (le bas), « 8 × 30 s / 30 s » (8 × 30 s), « 6 × 2 min ». */
export function dureePrevue(l: Pick<LignePrescription, 'repetitions'>): number | undefined {
  const r = (l.repetitions ?? '').trim();
  const fois = /^(\d{1,2})\s*[×x]\s*(\d+(?:[.,]\d+)?)\s*(s|min)(?:\s*\/.*)?$/i.exec(r);
  if (fois) return Number(fois[1]) * SEC(fois[2], fois[3].toLowerCase());
  const seul = /^(\d+(?:[.,]\d+)?)(?:\s*[–-]\s*\d+(?:[.,]\d+)?)?\s*(s|min)$/i.exec(r);
  if (seul) return SEC(seul[1], seul[2].toLowerCase());
  return undefined;
}

/** Distance prévue par série : « 5 × 1000 m » → 5000, « 1000 m », « 5 km ». */
export function distancePrevue(l: Pick<LignePrescription, 'repetitions'>): number | undefined {
  const r = (l.repetitions ?? '').trim();
  const m = /^(?:(\d{1,2})\s*[×x]\s*)?(\d+(?:[.,]\d+)?)\s*(m|km)$/i.exec(r);
  if (!m) return undefined;
  const une = Number(m[2].replace(',', '.')) * (m[3].toLowerCase() === 'km' ? 1000 : 1);
  return Math.round(une * Number(m[1] ?? 1));
}
