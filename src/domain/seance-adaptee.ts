// Séance du jour adaptée par le client : « je n'ai que 30 minutes » (version courte) ou « je suis à l'hôtel »
// (sans matériel). La version courte garde l'échauffement et le mouvement de référence, retire d'abord la finition
// et les abdos, puis les derniers compléments, et enlève une série là où il en reste trois ou plus. Sans matériel,
// chaque exercice qui demande du matériel est remplacé par un exercice au poids du corps qui travaille les mêmes
// muscles. Le coach voit ce qui a été adapté dans le commentaire de la séance. Fonctions pures, testées dans
// tests/seance-adaptee.test.ts.
import { circuitAlterne, dureeTotale, planifier } from './minuteur';
import { formatDuBloc, similaires, titreBloc, type Remplacement } from './seance-blocs';
import type { Bloc, Exercice, LignePrescription, Seance } from './types';

/** Ce que le client a demandé pour cette séance. Rangé dans le brouillon de la séance, sur le téléphone. */
export type Adaptation = { minutes?: number; sansMateriel?: boolean };

/** Raison des remplacements faits par « Sans matériel » : le coach la lit, et on les retire si le client revient en arrière. */
export const RAISON_SANS_MATERIEL = 'Sans matériel';

/** Durées proposées, en minutes. */
export const DUREES_COURTES = [20, 30, 45] as const;

const norm = (x: string) => x.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

// ---------- Durée estimée ----------

/** Temps d'effort d'une série : la durée prescrite, sinon environ 3,5 s par répétition (le double « par côté »). */
function effortS(l: LignePrescription): number {
  if (l.dureeS) return l.dureeS;
  const reps = l.repetitionsMin ?? 10;
  return Math.round(reps * 3.5 * (/c[oô]t[eé]/i.test(l.repetitions ?? '') ? 2 : 1));
}

/** Durée d'un bloc en secondes : séries, repos et un temps d'installation par exercice. */
export function dureeBlocS(b: Bloc): number {
  const installation = 45 * b.lignes.length;
  const chrono = b.minuteur ?? circuitAlterne(b)?.config;
  if (chrono) return dureeTotale(planifier(chrono)) + installation;
  if (formatDuBloc(b)) {
    const tours = Math.max(1, ...b.lignes.map((l) => l.series || 1));
    const tour = b.lignes.reduce((t, l) => t + effortS(l) + 15, 0) + (b.lignes.at(-1)?.recuperationS ?? 60);
    return tours * tour + installation;
  }
  return b.lignes.reduce((t, l) => t + Math.max(1, l.series || 1) * (effortS(l) + (l.recuperationS ?? 60)), 0) + installation;
}

/**
 * Durée estimée de la séance, en minutes. Quand le coach a indiqué la durée de la séance complète, l'estimation
 * est recalée dessus (même proportion pour la version courte).
 */
export function estimerMinutes(seance: Pick<Seance, 'blocs' | 'dureeMin'>, blocs: Bloc[] = seance.blocs): number {
  const brut = (bs: Bloc[]) => bs.reduce((t, b) => t + dureeBlocS(b), 0) / 60;
  const complet = brut(seance.blocs);
  const echelle = seance.dureeMin && complet > 0 ? Math.min(2.5, Math.max(0.6, seance.dureeMin / complet)) : 1;
  return Math.round(brut(blocs) * echelle);
}

// ---------- Version courte ----------

type Role = 'echauffement' | 'reference' | 'complement' | 'abdos' | 'accessoire';

/** Rôle d'un bloc dans la séance, d'après son titre et la phase de ses exercices. */
export function roleBloc(b: Bloc, premierPrincipal: boolean): Role {
  const t = norm(titreBloc(b.titre));
  const phases = b.lignes.map((l) => l.phase);
  if (/finition|finisher|isolation|bras|cardio|retour au calme|etirement|recuperation/.test(t) || phases.every((p) => p === 'Finisher' || p === 'Retour au calme'))
    return 'accessoire';
  if (/abdo|gainage|core|sangle/.test(t)) return 'abdos';
  if (/mobilite|echauffement|activation|preparation/.test(t) || phases.every((p) => p === 'Échauffement')) return 'echauffement';
  if (/reference|principal/.test(t) || premierPrincipal) return 'reference';
  return 'complement';
}

export type VersionCourte = {
  blocs: Bloc[];
  /** Blocs entiers retirés, et exercices retirés d'un bloc gardé. */
  blocsRetires: string[];
  exercicesRetires: string[];
  /** Exercices qui font une série de moins. */
  seriesReduites: string[];
  avantMin: number;
  apresMin: number;
  /** Même au plus court, la séance dépasse le temps demandé. */
  depasse: boolean;
};

/** La séance raccourcie pour tenir en `minutes`. Les lignes gardent leur identifiant : la saisie reste la même. */
export function versionCourte(seance: Pick<Seance, 'blocs' | 'dureeMin'>, minutes: number): VersionCourte {
  const pleins = seance.blocs.filter((b) => b.lignes.length);
  const indexReference = pleins.findIndex((b) => /reference|principal/.test(norm(b.titre)));
  const premierPrincipal = indexReference >= 0 ? indexReference : pleins.findIndex((b) => roleBloc(b, false) === 'complement');
  const roles = pleins.map((b, i) => roleBloc(b, i === premierPrincipal));
  let blocs = pleins.map((b) => ({ ...b, lignes: [...b.lignes] }));
  const avantMin = estimerMinutes(seance, pleins);
  const blocsRetires: string[] = [];
  const exercicesRetires: string[] = [];
  const seriesReduites: string[] = [];
  const duree = () => estimerMinutes(seance, blocs.filter((b) => b.lignes.length));
  // L'estimation reste approximative : quelques minutes de plus valent mieux qu'un exercice entier en moins.
  const limite = minutes * 1.1;
  const assez = () => duree() <= limite;

  const retirerBlocs = (role: Role) => {
    for (let i = blocs.length - 1; i >= 0 && !assez(); i--) {
      if (roles[i] !== role || !blocs[i].lignes.length) continue;
      blocsRetires.push(titreBloc(blocs[i].titre) || blocs[i].lignes.map((l) => l.exercice.nom).join(' + '));
      blocs[i] = { ...blocs[i], lignes: [] };
    }
  };
  /** Retire le dernier exercice des compléments, en gardant le premier du premier complément si `garderUn`. */
  const retirerComplements = (garderUn: boolean) => {
    const premier = roles.indexOf('complement');
    for (let i = blocs.length - 1; i >= 0 && !assez(); i--) {
      if (roles[i] !== 'complement') continue;
      while (blocs[i].lignes.length > (garderUn && i === premier ? 1 : 0) && !assez()) {
        const l = blocs[i].lignes.at(-1)!;
        exercicesRetires.push(l.exercice.nom);
        blocs[i] = { ...blocs[i], lignes: blocs[i].lignes.slice(0, -1) };
      }
      if (!blocs[i].lignes.length) {
        // Tout le bloc est parti : on le nomme comme un bloc retiré plutôt qu'exercice par exercice.
        const noms = pleins[i].lignes.map((l) => l.exercice.nom);
        for (const nom of noms) {
          const k = exercicesRetires.lastIndexOf(nom);
          if (k >= 0) exercicesRetires.splice(k, 1);
        }
        blocsRetires.push(titreBloc(pleins[i].titre) || noms.join(' + '));
      }
    }
  };
  /** Une série de moins sur les exercices qui en ont au moins `min + 1`, en partant de la fin. */
  const reduireSeries = (rolesVises: Role[], min: number) => {
    for (let i = blocs.length - 1; i >= 0 && !assez(); i--) {
      if (!rolesVises.includes(roles[i])) continue;
      blocs[i] = {
        ...blocs[i],
        lignes: blocs[i].lignes.map((l) => {
          if (assez() || l.series <= min) return l;
          if (!seriesReduites.includes(l.exercice.nom)) seriesReduites.push(l.exercice.nom);
          return { ...l, series: l.series - 1 };
        }),
      };
      // Un chrono de circuit réglé par le coach suit le nombre de tours.
      const tours = Math.max(1, ...blocs[i].lignes.map((l) => l.series || 1));
      if (blocs[i].minuteur && blocs[i].minuteur!.tours > tours) blocs[i] = { ...blocs[i], minuteur: { ...blocs[i].minuteur!, tours } };
    }
  };

  if (!assez()) retirerBlocs('accessoire');
  if (!assez()) retirerBlocs('abdos');
  if (!assez()) retirerComplements(true);
  if (!assez()) reduireSeries(['complement', 'reference'], 2);
  if (!assez()) retirerComplements(false);
  if (!assez()) reduireSeries(['echauffement', 'reference'], 1);

  blocs = blocs.filter((b) => b.lignes.length);
  const apresMin = estimerMinutes(seance, blocs);
  return { blocs, blocsRetires, exercicesRetires, seriesReduites, avantMin, apresMin, depasse: apresMin > limite };
}

// ---------- Sans matériel ----------

/** Ce qu'on trouve partout : une chambre d'hôtel, un salon. */
const LIBRES = new Set(['poids du corps', 'aucun', 'mur', 'chaise', 'encadrement de porte', 'tapis']);

/** L'exercice se fait sans matériel. Un exercice sans matériel renseigné est laissé tel quel (on ne sait pas). */
export const sansMateriel = (e: Pick<Exercice, 'materiel'>) => !(e.materiel ?? []).some((m) => !LIBRES.has(norm(m)));
const auPoidsDuCorps = (e: Pick<Exercice, 'materiel'>) => !!e.materiel?.length && sansMateriel(e);

/**
 * Pour chaque exercice qui demande du matériel, un exercice au poids du corps qui travaille les mêmes muscles,
 * qui se mesure comme la prescription (répétitions ou durée), et pas deux fois le même quand on peut l'éviter.
 * Les exercices sans équivalent sont rendus à part : le client peut les remplacer à la main ou les passer.
 */
export function remplacementsSansMateriel(lignes: LignePrescription[], catalogue: Exercice[]): { remplacements: Record<string, Remplacement>; sansEquivalent: string[] } {
  const libres = catalogue.filter(auPoidsDuCorps);
  const remplacements: Record<string, Remplacement> = {};
  const sansEquivalent: string[] = [];
  const pris = new Set<string>();
  for (const l of lignes) {
    if (sansMateriel(l.exercice)) continue;
    const mesure = l.dureeS && !l.repetitionsMin ? 'duree' : 'repetitions';
    const candidats = similaires(libres, l.exercice, 8);
    const choisi =
      candidats.find((e) => !pris.has(e.id) && e.mesures.includes(mesure)) ??
      candidats.find((e) => !pris.has(e.id)) ??
      candidats.find((e) => e.mesures.includes(mesure)) ??
      candidats[0];
    if (!choisi) {
      sansEquivalent.push(l.exercice.nom);
      continue;
    }
    pris.add(choisi.id);
    remplacements[l.id] = {
      exercice: { id: choisi.id, nom: choisi.nom, videoUrl: choisi.videoUrl, famille: choisi.famille, materiel: choisi.materiel, muscles: choisi.muscles, mesures: choisi.mesures },
      raison: RAISON_SANS_MATERIEL,
    };
  }
  return { remplacements, sansEquivalent };
}

/**
 * Applique (ou retire) « Sans matériel » aux remplacements du brouillon. Un remplacement choisi à la main par le
 * client est gardé ; ceux faits par « Sans matériel » sont recalculés.
 */
export function avecSansMateriel(actuels: Record<string, Remplacement>, auto: Record<string, Remplacement> | null): Record<string, Remplacement> {
  const suite: Record<string, Remplacement> = {};
  for (const [id, r] of Object.entries(actuels)) if (r.raison !== RAISON_SANS_MATERIEL) suite[id] = r;
  if (auto) for (const [id, r] of Object.entries(auto)) if (!suite[id]) suite[id] = r;
  return suite;
}

// ---------- Ce que lit le coach ----------

const liste = (noms: string[]) => (noms.length > 1 ? `${noms.slice(0, -1).join(', ')} et ${noms.at(-1)}` : noms[0] ?? '');

/** Résumé pour le client (aperçu) et pour le coach (commentaire de la séance). */
export function texteAdaptation(a: Adaptation | undefined, court: VersionCourte | null, nbSansMateriel: number): string {
  if (!a) return '';
  const lignes: string[] = [];
  if (a.minutes && court) {
    const retraits = [...court.blocsRetires, ...court.exercicesRetires];
    const morceaux = [
      retraits.length ? `sans ${liste(retraits)}` : '',
      court.seriesReduites.length ? `une série de moins sur ${court.seriesReduites.length} exercice${court.seriesReduites.length > 1 ? 's' : ''}` : '',
    ].filter(Boolean);
    lignes.push(`⏱ Version courte (${a.minutes} min demandées, ~${court.apresMin} min au lieu de ~${court.avantMin})${morceaux.length ? ` : ${morceaux.join(' ; ')}` : ''}.`);
  }
  if (a.sansMateriel) lignes.push(`🏠 Sans matériel : ${nbSansMateriel ? `${nbSansMateriel} exercice${nbSansMateriel > 1 ? 's' : ''} au poids du corps` : 'séance déjà sans matériel'}.`);
  return lignes.join('\n');
}
