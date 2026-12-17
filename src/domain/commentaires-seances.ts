// Mot du coach sur une séance faite par son client : une séance du programme, une séance ajoutée par le client
// ou une activité venue de sa montre. Le client le voit sous la séance et en est prévenu par un message.
// Ici, seulement les règles : le texte, le message envoyé et les réponses proposées au coach.
import { formaterDistance, formaterDuree, libelleSport, type Sport } from './activites';

export type TypeCible = 'programme' | 'activite';
export interface CibleSeance {
  type: TypeCible;
  /** Id de la réalisation (séance du programme) ou de l'activité (hors programme, montre). */
  id: string;
}

export interface CommentaireSeance {
  id: string;
  clientId: string;
  cible: CibleSeance;
  texte: string;
  creeLe: string;
  modifieLe: string;
}

export const MAX_COMMENTAIRE = 1000;

export const cleCible = (c: CibleSeance) => `${c.type}:${c.id}`;

export function nettoyerCommentaire(texte: string) {
  return texte.replace(/\s+\n/g, '\n').trim();
}

/** Message de refus, ou null si le commentaire peut partir. */
export function verifierCommentaire(texte: string): string | null {
  const t = nettoyerCommentaire(texte);
  if (!t) return 'Écris ton commentaire ou choisis une proposition.';
  if (t.length > MAX_COMMENTAIRE) return `${MAX_COMMENTAIRE} caractères au plus.`;
  return null;
}

/** Début du message qui prévient le client : c'est ce qui le distingue d'un message ordinaire. */
export const MARQUE_COMMENTAIRE = '💬 Mot du coach sur ta séance';

/** « 💬 Mot du coach sur ta séance « Haut du corps » du 5 déc. : Bravo… » */
export function texteMessageCommentaire(titre: string, jourLisible: string, texte: string): string {
  const nom = titre.trim() ? ` « ${titre.trim()} »` : '';
  const quand = jourLisible.trim() ? ` du ${jourLisible.trim()}` : '';
  return `${MARQUE_COMMENTAIRE}${nom}${quand} : ${nettoyerCommentaire(texte)}`;
}

// ---------- Réponses proposées ----------

/** Ce que l'appli sait de la séance pour proposer des réponses au coach. */
export interface InfosSeance {
  prenom?: string;
  type: TypeCible;
  /** Effort ressenti de 1 à 10. */
  ressenti?: number;
  /** Le client a laissé un mot. */
  noteClient?: boolean;
  /** Exercices mieux réussis que la fois précédente, et moins bien. */
  progres?: string[];
  reculs?: string[];
  /** Activité : sport, distance, durée. */
  sport?: Sport;
  distanceM?: number;
  dureeS?: number;
  /** Venue de la montre (et non saisie par le client). */
  montre?: boolean;
}

const SPORTS_ENDURANCE: Sport[] = ['course', 'trail', 'velo', 'marche', 'randonnee', 'natation'];

/** « Squat goblet et Soulevé de terre roumain » : sans le matériel (« — haltères »), deux noms au plus. */
function liste(noms: string[]) {
  const n = [...new Set(noms.map((x) => x.split(' — ')[0].trim()))].slice(0, 2);
  return n.length === 2 ? `${n[0]} et ${n[1]}` : n[0];
}

/**
 * Trois à cinq réponses toutes prêtes, tirées de la séance (progrès, ressenti, distance…). Le coach en touche une,
 * la retouche s'il veut, puis l'envoie. Toujours au moins une réponse simple de félicitations.
 */
export function propositionsCommentaire(s: InfosSeance): string[] {
  const p: string[] = [];
  const virgule = s.prenom?.trim() ? ` ${s.prenom.trim()}` : '';

  if (s.progres?.length) p.push(`Belle progression sur ${liste(s.progres)} 💪 Tu as fait mieux que la dernière fois, continue comme ça !`);

  if (s.type === 'activite' && s.sport && SPORTS_ENDURANCE.includes(s.sport)) {
    const km = s.distanceM && s.distanceM >= 500 ? formaterDistance(s.distanceM) : '';
    const duree = s.dureeS ? formaterDuree(s.dureeS) : '';
    const quoi = libelleSport(s.sport).toLowerCase();
    if (km) p.push(`Belle sortie de ${km}${duree ? ` en ${duree}` : ''} 👏 Super régularité !`);
    else p.push(`Bravo pour cette séance de ${quoi}${duree ? ` (${duree})` : ''} 👏`);
    if (s.dureeS && s.dureeS >= 75 * 60) p.push('Grosse sortie : pense à bien boire, manger et t’étirer ce soir pour récupérer 💧');
    else p.push('Pense à bien t’étirer et à boire après ta sortie 💧');
    p.push(`Bravo${virgule} 💪 C’est la régularité qui fait les progrès, continue !`);
  } else {
    p.push(`Bravo pour cette séance${virgule} 👏 Continue comme ça !`);
  }

  if (s.ressenti !== undefined && s.ressenti !== null) {
    if (s.ressenti >= 8) p.push(`Séance dure d’après ton ressenti (${s.ressenti}/10) : priorité à la récupération, sommeil et hydratation 😴`);
    else if (s.ressenti <= 4) p.push(`Ressenti plutôt facile (${s.ressenti}/10) : la prochaine fois, on peut monter un peu les charges 🔥`);
    else p.push(`Ressenti à ${s.ressenti}/10 : tu es pile dans la bonne zone d’effort 👌`);
  }

  if (s.reculs?.length && !s.progres?.length)
    p.push(`Un peu moins que la dernière fois sur ${liste(s.reculs)}, c’est normal certains jours. On garde le cap 💪`);

  if (s.type === 'activite' && !s.montre) p.push('Top d’avoir bougé en plus du programme 🙌');
  if (s.noteClient) p.push('Merci pour ton retour, j’en tiens compte pour la suite 🙏');
  if (s.type === 'programme') p.push('Envoie-moi une vidéo de ton exercice principal la prochaine fois, que je vérifie la technique 🎥');

  return [...new Set(p)].slice(0, 5);
}
