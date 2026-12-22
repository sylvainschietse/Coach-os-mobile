// Agenda du client (« Ma semaine ») : les calculs sans écran, pour les tester à part.
// - les 7 jours de la semaine affichée, et ce qu'on peut y faire (placer, rien) ;
// - les séances du programme à placer dans la semaine ;
// - le jour sous le doigt pendant un glisser-déposer ;
// - les choix rapides pour décaler une séance (« Demain », « sam. 19 »…) et les heures proposées.
import { ajouterJours } from './entrainement';

export const JOURS_COURTS = ['LUN', 'MAR', 'MER', 'JEU', 'VEN', 'SAM', 'DIM'] as const;

/** Les 7 jours (AAAA-MM-JJ) de la semaine qui commence ce lundi. */
export const joursDeLaSemaine = (lundi: string) => Array.from({ length: 7 }, (_, i) => ajouterJours(lundi, i));

/** Une séance du programme dans le tiroir « À placer » : déjà placée (ou faite) cette semaine, ou pas encore. */
export interface SeanceAPlacer {
  id: string;
  titre: string;
  /** Prévue ou faite dans la semaine affichée. */
  placee: boolean;
}

/**
 * Les séances du programme, celles qui restent à placer d'abord. On les propose toutes : un client peut refaire
 * une séance deux fois dans la semaine, mais il voit d'un coup d'œil ce qui manque.
 */
export function seancesAPlacer(
  seances: { id: string; titre: string }[],
  creneauxDeLaSemaine: { seanceId: string; statut: string }[],
): SeanceAPlacer[] {
  const dejaLa = new Set(creneauxDeLaSemaine.filter((c) => c.statut !== 'Annulée').map((c) => c.seanceId));
  const liste = seances.map((s) => ({ id: s.id, titre: s.titre, placee: dejaLa.has(s.id) }));
  return [...liste.filter((s) => !s.placee), ...liste.filter((s) => s.placee)];
}

/** La place d'un jour à l'écran, en coordonnées de la fenêtre. */
export interface ZoneJour {
  jour: string;
  x: number;
  y: number;
  largeur: number;
  hauteur: number;
}

/**
 * Le jour sous le doigt. On regarde surtout la hauteur : un doigt un peu à côté de la ligne compte encore,
 * et entre deux lignes on prend la plus proche (à 24 points près).
 */
export function jourSousLeDoigt(zones: ZoneJour[], x: number, y: number): string | null {
  let meilleur: { jour: string; ecart: number } | null = null;
  for (const z of zones) {
    if (x < z.x - 40 || x > z.x + z.largeur + 40) continue;
    const ecart = y < z.y ? z.y - y : y > z.y + z.hauteur ? y - (z.y + z.hauteur) : 0;
    if (ecart > 24) continue;
    if (!meilleur || ecart < meilleur.ecart) meilleur = { jour: z.jour, ecart };
  }
  return meilleur?.jour ?? null;
}

const libelleJour = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', timeZone: 'UTC' });

/**
 * « Un imprévu ? Je la décale à… » : les 3 prochains jours possibles après aujourd'hui (ou dès aujourd'hui si la
 * séance était prévue un autre jour), sans le jour où elle est déjà.
 */
export function choixRapides(dateActuelle: string, joursPossibles: string[], aujourdhui: string): { jour: string; libelle: string }[] {
  const demain = ajouterJours(aujourdhui, 1);
  return joursPossibles
    .filter((j) => j !== dateActuelle)
    .slice(0, 3)
    .map((j) => ({ jour: j, libelle: j === aujourdhui ? 'Aujourd’hui' : j === demain ? 'Demain' : libelleJour(j) }));
}

/** Les heures proposées d'un appui ; « Sans heure » enlève l'heure. Une autre heure se tape. */
export const HEURES_RAPIDES = [
  { libelle: 'Matin', heure: '08:00' },
  { libelle: 'Midi', heure: '12:30' },
  { libelle: 'Soir', heure: '18:30' },
] as const;

/** Le petit texte sous une séance prévue : l'heure et le rappel. */
export function detailCreneau(c: { date: string; heure?: string }, aujourdhui: string): string {
  if (c.date < aujourdhui) return 'Pas faite : touche-la pour la replacer';
  if (c.heure) return `${c.heure} · rappel 1 h avant`;
  return 'Sans heure · rappel à 8 h';
}

/** Le contenu d'une séance du programme en quelques lignes : « Développé couché · 4 × 8–10 ». */
export function lignesDeSeance(s: { blocs: { titre: string; lignes: { exercice: { nom: string }; series: number; repetitions?: string; dureeS?: number }[] }[] }) {
  return s.blocs.map((b) => ({
    titre: b.titre,
    exercices: b.lignes.map((l) => {
      const volume = l.repetitions ? `${l.series} × ${l.repetitions}` : l.dureeS ? `${l.series} × ${l.dureeS >= 60 ? `${Math.round(l.dureeS / 60)} min` : `${l.dureeS} s`}` : `${l.series} série${l.series > 1 ? 's' : ''}`;
      return `${l.exercice.nom} · ${volume}`;
    }),
  }));
}

/** Une activité arrivée de la montre, d'Apple Santé, de Health Connect ou notée à la main, ramenée à son jour. */
export interface ActiviteDuJour {
  id: string;
  sport: string;
  jour: string;
}

/**
 * Les activités prévues (hors programme) déjà faites : une activité du même sport, le même jour, les « coche ».
 * Une activité « autre » prévue est cochée par n'importe quelle activité de ce jour. Chaque activité ne coche
 * qu'une seule activité prévue. Renvoie, pour chaque créneau coché, l'activité qui le coche.
 */
const FAMILLES: string[][] = [['course', 'trail'], ['marche', 'randonnee'], ['natation', 'aquatique']];
/** Même sport, ou sports voisins (une course prévue cochée par un trail de la montre). */
const memeSport = (a: string, b: string) => a === b || FAMILLES.some((f) => f.includes(a) && f.includes(b));

export function activitesFaites(prevues: { id: string; sport?: string; date: string }[], activites: ActiviteDuJour[]): Map<string, string> {
  const faites = new Map<string, string>();
  const prises = new Set<string>();
  // Le même sport d'abord, puis « autre ».
  const ordre = [...prevues.filter((p) => p.sport && p.sport !== 'autre'), ...prevues.filter((p) => p.sport === 'autre')];
  for (const p of ordre) {
    const a = activites.find((x) => !prises.has(x.id) && x.jour === p.date && (p.sport === 'autre' || memeSport(x.sport, p.sport!)));
    if (a) {
      faites.set(p.id, a.id);
      prises.add(a.id);
    }
  }
  return faites;
}
