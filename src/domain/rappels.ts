// Rappels du client, programmés sur son téléphone pour les deux semaines à venir et recalculés à chaque ouverture
// de l'appli : séances prévues, rendez-vous avec le coach, repas à noter, motivation et bilan de la semaine.
// Tout est calculé ici, sans téléphone : l'heure est celle de Paris, comme le reste de l'appli.
import { ajouterJours, aujourdhuiParis, lundiDe } from './entrainement';

export interface PreferencesRappels {
  /** Le matin d'une séance prévue, et 2 h avant un rendez-vous avec le coach. */
  seances: boolean;
  /** Déjeuner et dîner à noter, sauf s'ils le sont déjà. */
  repas: boolean;
  /** Deux petits mots par semaine (mardi et vendredi matin). */
  motivation: boolean;
  /** Le dimanche soir, si le bilan de la semaine n'est pas rempli. */
  bilan: boolean;
  /** Ancien réglage des messages du coach : désormais côté serveur (alertes coupées), gardé pour la reprise. */
  messages: boolean;
  /** « HH:MM » */
  heureDejeuner: string;
  heureDiner: string;
  /** « Bois un verre d'eau » aux heures choisies, tous les jours. */
  eau: boolean;
  heuresEau: string[];
  /** « Pense à manger » (petit déjeuner, collation…) aux heures choisies, tous les jours. */
  manger: boolean;
  heuresManger: string[];
}

export const PREFERENCES_PAR_DEFAUT: PreferencesRappels = {
  seances: true,
  repas: true,
  motivation: true,
  bilan: true,
  messages: true,
  heureDejeuner: '14:00',
  heureDiner: '21:00',
  eau: false,
  heuresEau: ['11:00', '15:30'],
  manger: false,
  heuresManger: ['08:00', '16:30'],
};

/** Au plus 4 rappels par jour, eau et repas compris : un coup de pouce, pas du harcèlement. */
export const MAX_RAPPELS_PAR_JOUR = 4;
/** Jamais avant 7 h ni après 20 h : pas de rappel tôt le matin ni le soir. */
export const PREMIERE_HEURE = '07:00';
export const DERNIERE_HEURE = '20:00';
export const heureAutorisee = (t: string) => t >= PREMIERE_HEURE && t <= DERNIERE_HEURE;

/** « 10h, 12:30 ; 15 » → ['10:00', '12:30', '15:00'], triées, sans doublon. `null` si une heure est illisible. */
export function lireHeures(texte: string): string[] | null {
  const morceaux = texte
    .split(/[,;\s]+/)
    .map((x) => x.trim())
    .filter(Boolean);
  const heures: string[] = [];
  for (const m of morceaux) {
    const r = m.match(/^([01]?\d|2[0-3])(?:[:hH]([0-5]\d)?)?$/);
    if (!r) return null;
    heures.push(`${r[1].padStart(2, '0')}:${r[2] ?? '00'}`);
  }
  return [...new Set(heures)].sort();
}

export const texteHeures = (heures: string[]) =>
  heures.map((h) => h.replace(/^0(\d)/, '$1').replace(':00', ' h').replace(':', ' h ')).join(', ');

/** Un rappel répété chaque jour à la même heure (heure du téléphone). */
export interface RappelQuotidien {
  id: string;
  genre: 'eau' | 'manger';
  heure: number;
  minute: number;
  titre: string;
  corps: string;
  url: string;
}

const MOTS_EAU = [
  'Un grand verre d’eau maintenant : ton corps et ta concentration te disent merci.',
  'Petite pause hydratation : un verre d’eau avant de continuer.',
  'Tu as bu récemment ? Un verre d’eau, c’est 250 ml de plus vers ton objectif.',
  'L’eau aide la récupération après l’effort : un verre maintenant.',
];

/** Mot selon l'heure : petit déjeuner le matin, collation l'après-midi, repas à midi et le soir. */
function motManger(h: number): { titre: string; corps: string } {
  if (h < 10) return { titre: 'Pense à ton petit déjeuner', corps: 'Un petit déjeuner avec des protéines aide à tenir jusqu’à midi.' };
  if (h < 12) return { titre: 'Petite collation ?', corps: 'Un fruit ou un yaourt si tu as faim : ça évite d’arriver affamé·e au déjeuner.' };
  if (h < 15) return { titre: 'C’est l’heure de déjeuner', corps: 'Ne saute pas ton repas : ton énergie de l’après-midi en dépend.' };
  if (h < 19) return { titre: 'Pense à ta collation', corps: 'Un fruit, une poignée d’amandes ou un yaourt : ta collation prévue t’attend.' };
  return { titre: 'Pense à dîner', corps: 'Un vrai repas ce soir, même simple : ton corps récupère pendant la nuit.' };
}

/** Rappels « bois de l'eau » et « pense à manger », répétés chaque jour aux heures choisies. */
export function rappelsQuotidiens(prefs: PreferencesRappels): RappelQuotidien[] {
  const sortie: RappelQuotidien[] = [];
  const heures = (liste: string[] | undefined) => (liste ?? []).filter((t) => heureValide(t) && heureAutorisee(t));
  if (prefs.eau)
    heures(prefs.heuresEau).forEach((t, i) => {
      const [h, m] = t.split(':').map(Number);
      sortie.push({ id: `eau-${t}`, genre: 'eau', heure: h, minute: m, titre: 'Bois un verre d’eau', corps: MOTS_EAU[i % MOTS_EAU.length], url: '/client?onglet=nutrition' });
    });
  if (prefs.manger)
    heures(prefs.heuresManger).forEach((t) => {
      const [h, m] = t.split(':').map(Number);
      sortie.push({ id: `manger-${t}`, genre: 'manger', heure: h, minute: m, ...motManger(h), url: '/client?onglet=nutrition' });
    });
  // Les premiers de la journée d'abord, jusqu'au plafond.
  return sortie.sort((a, b) => a.heure * 60 + a.minute - (b.heure * 60 + b.minute)).slice(0, MAX_RAPPELS_PAR_JOUR);
}

export type GenreRappel = 'seance' | 'rdv' | 'repas' | 'motivation' | 'bilan';

export interface Rappel {
  /** Stable : le même rappel garde le même identifiant d'un calcul à l'autre. */
  id: string;
  genre: GenreRappel;
  quand: Date;
  titre: string;
  corps: string;
  /** Écran à ouvrir quand on touche la notification. */
  url: string;
}

export interface ContexteRappels {
  maintenant: Date;
  prenom: string;
  /** Séances du programme avec un jour prévu (AAAA-MM-JJ). */
  seances: { id: string; titre: string; datePrevue?: string; derniereRealisation?: string }[];
  /**
   * Séances que le client a placées lui-même dans son agenda (créneaux « Prévue » du cycle actif). Avec une heure,
   * le rappel part 1 h avant ; sans heure, à 8 h le jour même.
   */
  creneaux?: { id: string; seanceId: string; titre: string; date: string; heure?: string }[];
  /** Rendez-vous avec le coach (ISO). */
  rendezVous: { id: string; debut: string; lieu?: string; statut: string }[];
  /** Moments de repas déjà notés aujourd'hui. */
  repasDuJour: string[];
  /** Le bilan de la semaine en cours est-il déjà rempli ? */
  bilanFait: boolean;
  /** L'option nutrition ou le journal des repas est-il ouvert au client ? */
  journalRepas: boolean;
}

export const HORIZON_JOURS = 14;
/** iOS garde 64 notifications programmées au plus : on reste bien en dessous. */
export const MAX_RAPPELS = 48;

const HEURE = /^([01]?\d|2[0-3]):([0-5]\d)$/;
export const heureValide = (h: string) => HEURE.test(h.trim());

/** Décalage de Paris par rapport à UTC à un instant donné, en minutes (60 l'hiver, 120 l'été). */
function decalageParis(instant: Date): number {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Paris', hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })
      .formatToParts(instant)
      .map((x) => [x.type, x.value]),
  );
  const commeUtc = Date.UTC(Number(p.year), Number(p.month) - 1, Number(p.day), Number(p.hour), Number(p.minute));
  return Math.round((commeUtc - Math.floor(instant.getTime() / 60000) * 60000) / 60000);
}

/** L'instant qui correspond à « jour à HH:MM, heure de Paris ». */
export function aParis(jour: string, heure: string): Date {
  const [h, m] = heure.split(':').map(Number);
  const [a, mo, j] = jour.split('-').map(Number);
  const naif = Date.UTC(a, mo - 1, j, h, m);
  // Deux passes : le décalage au bon instant, même les jours de changement d'heure.
  let instant = new Date(naif - decalageParis(new Date(naif)) * 60000);
  instant = new Date(naif - decalageParis(instant) * 60000);
  return instant;
}

/** « 18:30 » à Paris. */
const heureParis = (iso: string) => new Date(iso).toLocaleTimeString('fr-FR', { timeZone: 'Europe/Paris', hour: '2-digit', minute: '2-digit' });

/** Jour de la semaine à Paris : 0 dimanche … 6 samedi. */
const jourSemaine = (jour: string) => new Date(`${jour}T12:00:00Z`).getUTCDay();

/** Mots d'encouragement neutres : ils ne félicitent jamais d'une chose que le client n'a peut-être pas faite. */
export const MOTIVATIONS: { titre: string; corps: (prenom: string) => string }[] = [
  { titre: 'Un pas après l’autre', corps: (p) => `${p}, ce que tu fais aujourd’hui construit tes résultats de demain.` },
  { titre: 'La régularité gagne', corps: (p) => `Pas besoin d’être parfait·e, ${p} : être régulier·e suffit. Une petite séance cette semaine ?` },
  { titre: 'Chaque séance compte', corps: (p) => `${p}, même 20 minutes de séance te rapprochent de ton objectif. Ton programme t’attend.` },
  { titre: 'Petite victoire', corps: (p) => `Un verre d’eau, une marche, un repas noté : ${p}, chaque petite action te rapproche de ton objectif.` },
  { titre: 'On reprend ?', corps: (p) => `Une semaine chargée ? C’est normal, ${p}. L’important, c’est de reprendre dès la prochaine séance.` },
  { titre: 'Ton objectif t’attend', corps: (p) => `${p}, souviens-toi pourquoi tu as commencé. Tu es plus fort·e que tu ne le crois.` },
  { titre: 'Prends soin de toi', corps: (p) => `${p}, un peu de temps pour toi aujourd’hui : une séance, une marche ou un bon repas.` },
  { titre: 'Énergie', corps: (p) => `Bouge un peu aujourd’hui, ${p} : ton corps et ton moral te diront merci.` },
];
/** Félicitations : seulement quand le client s'est vraiment entraîné ces 7 derniers jours. */
export const BRAVOS: { titre: string; corps: (prenom: string) => string }[] = [
  { titre: 'Bien joué', corps: (p) => `Tu t’es entraîné·e cette semaine, ${p}. Continue comme ça, les résultats suivent.` },
  { titre: 'Fier de toi', corps: (p) => `${p}, ta séance de ces derniers jours compte. Ton coach voit tes efforts.` },
];

/** Séances faites (programme ou rendez-vous réalisé avec le coach) dans les 7 jours avant cet instant. */
function entraineRecemment(c: ContexteRappels): boolean {
  const debut = c.maintenant.getTime() - 7 * 86_400_000;
  const dans = (iso?: string) => !!iso && new Date(iso).getTime() >= debut && new Date(iso).getTime() <= c.maintenant.getTime();
  return c.seances.some((s) => dans(s.derniereRealisation)) || c.rendezVous.some((r) => r.statut === 'realise' && dans(r.debut));
}

/** Tous les rappels des deux prochaines semaines, dans l'ordre, déjà passés exclus. */
export function planifierRappels(prefs: PreferencesRappels, c: ContexteRappels): Rappel[] {
  return tousLesRappels(prefs, c)
    .filter((r) => r.quand.getTime() > c.maintenant.getTime() + 60_000)
    .sort((a, b) => a.quand.getTime() - b.quand.getTime())
    .slice(0, MAX_RAPPELS);
}

/**
 * Pour la cloche du client : les rappels d'aujourd'hui dont l'heure est passée et qui restent à faire (séance prévue
 * pas encore faite, repas pas noté, bilan pas rempli). Ils disparaissent d'eux-mêmes une fois la chose faite.
 */
export function rappelsAFaire(prefs: PreferencesRappels, c: ContexteRappels): Rappel[] {
  const aujourdhui = aujourdhuiParis(c.maintenant);
  return tousLesRappels(prefs, c)
    .filter((r) => (r.genre === 'seance' || r.genre === 'repas' || r.genre === 'bilan') && r.quand.getTime() <= c.maintenant.getTime())
    .filter((r) => aujourdhuiParis(r.quand) === aujourdhui)
    .sort((a, b) => b.quand.getTime() - a.quand.getTime());
}

function tousLesRappels(prefs: PreferencesRappels, c: ContexteRappels): Rappel[] {
  const rappels: Rappel[] = [];
  const aujourdhui = aujourdhuiParis(c.maintenant);
  const jours = Array.from({ length: HORIZON_JOURS }, (_, i) => ajouterJours(aujourdhui, i));
  const fin = ajouterJours(aujourdhui, HORIZON_JOURS);
  const prenom = c.prenom.trim() || 'Toi';

  if (prefs.seances) {
    const creneaux = c.creneaux ?? [];
    for (const p of creneaux) {
      if (p.date < aujourdhui || p.date >= fin) continue;
      const avecHeure = !!p.heure && heureValide(p.heure);
      rappels.push({
        id: `creneau-${p.id}-${p.date}-${p.heure ?? ''}`,
        genre: 'seance',
        quand: avecHeure ? new Date(aParis(p.date, p.heure!).getTime() - 3600_000) : aParis(p.date, '08:00'),
        titre: avecHeure ? `${p.titre} à ${p.heure!.replace(':', 'h')}` : 'Séance du jour',
        corps: avecHeure ? `Ta séance commence dans 1 h. Prêt·e, ${prenom} ? Un imprévu : décale-la dans ton agenda.` : `${p.titre} t’attend aujourd’hui. Prêt·e, ${prenom} ?`,
        url: '/client?onglet=programme',
      });
    }
    for (const s of c.seances) {
      if (!s.datePrevue || s.datePrevue < aujourdhui || s.datePrevue >= fin) continue;
      // Le client a placé cette séance lui-même dans son agenda cette semaine-là : c'est son créneau qui fait foi.
      const lundi = lundiDe(s.datePrevue);
      if (creneaux.some((p) => p.seanceId === s.id && lundiDe(p.date) === lundi)) continue;
      // Déjà faite le jour prévu (ou après) : rien à rappeler.
      if (s.derniereRealisation && aujourdhuiParis(new Date(s.derniereRealisation)) >= s.datePrevue) continue;
      rappels.push({
        id: `seance-${s.id}-${s.datePrevue}`,
        genre: 'seance',
        quand: aParis(s.datePrevue, '08:00'),
        titre: 'Séance du jour',
        corps: `${s.titre} t’attend aujourd’hui. Prêt·e, ${prenom} ?`,
        url: '/client?onglet=programme',
      });
    }
    for (const r of c.rendezVous) {
      if (['annule', 'annule_tard', 'refuse', 'realise', 'absent'].includes(r.statut)) continue;
      const debut = new Date(r.debut);
      rappels.push({
        id: `rdv-${r.id}-${r.debut}`,
        genre: 'rdv',
        quand: new Date(debut.getTime() - 2 * 3600_000),
        titre: `Séance avec ton coach à ${heureParis(r.debut)}`,
        corps: r.lieu?.trim() ? `Rendez-vous : ${r.lieu.trim()}. Pense à ta bouteille d’eau !` : 'Pense à ta bouteille d’eau et à ta serviette !',
        url: '/client',
      });
    }
  }

  if (prefs.repas && c.journalRepas) {
    const moments = [
      { moment: 'dejeuner', heure: prefs.heureDejeuner, titre: 'Ton déjeuner est noté ?', corps: 'Note ce que tu as mangé ce midi : une photo ou quelques secondes suffisent.' },
      { moment: 'diner', heure: prefs.heureDiner, titre: 'Pense à noter ton dîner', corps: 'Ton coach suit ton alimentation : note ton dîner avant d’aller dormir.' },
    ];
    for (const jour of jours)
      for (const m of moments) {
        if (!heureValide(m.heure)) continue;
        if (jour === aujourdhui && c.repasDuJour.includes(m.moment)) continue;
        rappels.push({ id: `repas-${m.moment}-${jour}`, genre: 'repas', quand: aParis(jour, m.heure.trim()), titre: m.titre, corps: m.corps, url: '/client?onglet=nutrition' });
      }
  }

  if (prefs.motivation) {
    const bravo = entraineRecemment(c);
    let dejaFelicite = false;
    for (const jour of jours) {
      const js = jourSemaine(jour);
      if (js !== 2 && js !== 5) continue;
      // Un message différent à chaque fois, dans l'ordre de la liste.
      const rang = Math.floor(new Date(`${jour}T12:00:00Z`).getTime() / 86_400_000 / 7) * 2 + (js === 5 ? 1 : 0);
      // Le prochain mot seulement peut féliciter : on ne sait pas encore ce que le client fera d'ici les suivants.
      const quand = aParis(jour, '09:00'),
        prochain = !dejaFelicite && quand > c.maintenant && jour <= ajouterJours(aujourdhui, 4);
      if (prochain) dejaFelicite = true;
      const mot = prochain && bravo ? BRAVOS[rang % BRAVOS.length] : MOTIVATIONS[rang % MOTIVATIONS.length];
      rappels.push({ id: `motivation-${jour}`, genre: 'motivation', quand, titre: mot.titre, corps: mot.corps(prenom), url: '/client' });
    }
  }

  if (prefs.bilan) {
    for (const jour of jours) {
      if (jourSemaine(jour) !== 0) continue;
      if (lundiDe(jour) === lundiDe(aujourdhui) && c.bilanFait) continue;
      rappels.push({
        id: `bilan-${jour}`,
        genre: 'bilan',
        quand: aParis(jour, '18:00'),
        titre: 'Ton bilan de la semaine',
        corps: `${prenom}, 2 minutes pour dire à ton coach comment s’est passée ta semaine.`,
        url: '/client?onglet=suivi',
      });
    }
  }

  return rappels;
}
