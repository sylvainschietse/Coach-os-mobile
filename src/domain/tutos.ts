// Rubrique « Aide » du client : les tutos vidéo (table « tutos », vidéos dans le compartiment public « tutos »)
// et les bulles d'astuce, montrées une seule fois à côté d'un bouton qu'on ne voit pas toujours.

/** « coach » : les tutos de l'espace coach, que les clients ne voient pas (et inversement). */
export type PublicTuto = 'tous' | 'nutrition' | 'cycle' | 'coach';
export type RoleAide = 'client' | 'coach';

export interface Tuto {
  id: string;
  ordre: number;
  titre: string;
  explication: string;
  dureeSecondes: number;
  /** Chemin dans le compartiment « tutos », ou adresse complète (https://…). */
  video: string;
  image?: string;
  pour: PublicTuto;
  /** Côté coach : la rubrique où ranger le tuto dans l'Aide (Agenda, Clients…). */
  rubrique?: string;
}

/** La liste livrée avec l'appli : affichée en démo, et sans réseau tant que la liste du serveur n'est pas arrivée. */
export const TUTOS_PAR_DEFAUT: Tuto[] = [
  { id: 'installer', ordre: 1, titre: 'Installer l’appli et te connecter', explication: 'Ton accès reçu par message, le mot de passe provisoire, puis le tien.', dureeSecondes: 43, video: '1-installer-et-se-connecter.mp4', image: '1-installer-et-se-connecter.jpg', pour: 'tous' },
  { id: 'seance', ordre: 2, titre: 'Faire ta séance et noter tes charges', explication: 'Le mode guidé bloc par bloc, le minuteur de repos et « Remplacer ».', dureeSecondes: 44, video: '2-faire-sa-seance.mp4', image: '2-faire-sa-seance.jpg', pour: 'tous' },
  { id: 'sans-telephone', ordre: 3, titre: 'T’entraîner sans téléphone', explication: 'Range ton téléphone, puis raconte ta séance à voix haute à la fin.', dureeSecondes: 45, video: '3-sans-telephone-et-dictee.mp4', image: '3-sans-telephone-et-dictee.jpg', pour: 'tous' },
  { id: 'nutrition', ordre: 4, titre: 'Tes besoins en nutrition', explication: 'Tes calories et tes macros du jour, le guide, et noter un repas.', dureeSecondes: 40, video: '4-nutrition-besoins-et-guide.mp4', image: '4-nutrition-besoins-et-guide.jpg', pour: 'tous' },
  { id: 'recette', ordre: 5, titre: 'Dicter une recette', explication: 'Raconte-la : l’appli remplit les ingrédients et calcule les macros.', dureeSecondes: 41, video: '5-dicter-une-recette.mp4', image: '5-dicter-une-recette.jpg', pour: 'nutrition' },
  { id: 'progres', ordre: 6, titre: 'Ta semaine, tes badges, tes progrès', explication: 'Ta série, Ma semaine, tes records et Ma journée.', dureeSecondes: 46, video: '6-semaine-badges-et-progres.mp4', image: '6-semaine-badges-et-progres.jpg', pour: 'tous' },
  { id: 'cycle', ordre: 7, titre: 'Le suivi du cycle', explication: 'Activer Mon cycle et choisir ce que ta coach voit.', dureeSecondes: 52, video: '7-suivi-du-cycle.mp4', image: '7-suivi-du-cycle.jpg', pour: 'cycle' },
  { id: 'documents', ordre: 8, titre: 'Tes documents et newsletters', explication: 'Comptes rendus, bilans, newsletters et factures.', dureeSecondes: 28, video: '8-documents-et-newsletters.mp4', image: '8-documents-et-newsletters.jpg', pour: 'tous' },
];

/**
 * Les tutos du coach livrés avec l'appli. Les cinq premiers forment le parcours « Bien démarrer », affiché sur
 * Aujourd'hui tant qu'il n'est pas fini ; les suivants sont rangés par rubrique (Agenda, Clients, Nutrition…).
 */
export const TUTOS_COACH_PAR_DEFAUT: Tuto[] = [
  { id: 'coach-tour', ordre: 101, titre: 'Le tour de ton espace', explication: 'Aujourd’hui, Agenda, Clients, Programmes, Activité : à quoi sert chaque onglet.', dureeSecondes: 54, video: 'coach-1-tour-espace.mp4', image: 'coach-1-tour-espace.jpg', pour: 'coach' },
  { id: 'coach-profil', ordre: 102, titre: 'Ton profil et tes factures', explication: 'Ta photo, ton WhatsApp, puis ton logo, ton SIRET et ton IBAN pour les factures.', dureeSecondes: 38, video: 'coach-2-profil-factures.mp4', image: 'coach-2-profil-factures.jpg', pour: 'coach' },
  { id: 'coach-offres', ordre: 103, titre: 'Tes offres et ton paiement', explication: 'Ouvrir ton compte Stripe, créer tes offres et envoyer leur lien.', dureeSecondes: 40, video: 'coach-3-offres-paiement.mp4', image: 'coach-3-offres-paiement.jpg', pour: 'coach' },
  { id: 'coach-prospect', ordre: 104, titre: 'Du prospect au client', explication: 'Le questionnaire, la séance Booster, puis l’accès à l’appli pour Android ou iPhone.', dureeSecondes: 54, video: 'coach-4-prospect-client.mp4', image: 'coach-4-prospect-client.jpg', pour: 'coach' },
  { id: 'coach-programme', ordre: 105, titre: 'Donner un programme', explication: 'Choisir un programme tout prêt ou le créer pour ton client, qui le reçoit dans son appli.', dureeSecondes: 30, video: 'coach-5-programme-client.mp4', image: 'coach-5-programme-client.jpg', pour: 'coach' },
  // Les tutos « par rubrique » : un geste précis chacun, rangés dans l'Aide sous leur rubrique.
  { id: 'coach-seance-direct', ordre: 110, titre: 'Noter une séance en direct', explication: 'Pendant la séance, cocher les séries, lancer le repos, puis enregistrer avec un mot pour ton client.', dureeSecondes: 52, video: 'coach-r-seance-direct.mp4', image: 'coach-r-seance-direct.jpg', pour: 'coach', rubrique: 'Séance' },
  { id: 'coach-agenda-rdv', ordre: 111, titre: 'Créer un rendez-vous', explication: 'Voir ton agenda au jour, à la semaine ou au mois, et poser un rendez-vous, même chaque semaine.', dureeSecondes: 44, video: 'coach-r-agenda-rdv.mp4', image: 'coach-r-agenda-rdv.jpg', pour: 'coach', rubrique: 'Agenda' },
  { id: 'coach-agenda-gerer', ordre: 112, titre: 'Gérer tes rendez-vous', explication: 'Changer le statut d’une séance, ajouter une personne, et régler ton agenda et Google Agenda.', dureeSecondes: 48, video: 'coach-r-agenda-gerer.mp4', image: 'coach-r-agenda-gerer.jpg', pour: 'coach', rubrique: 'Agenda' },
  { id: 'coach-suivi-client', ordre: 120, titre: 'Suivre les progrès d’un client', explication: 'Séances, charges, mensurations, pas et bien-être : tout son suivi sur un seul écran.', dureeSecondes: 40, video: 'coach-r-suivi-client.mp4', image: 'coach-r-suivi-client.jpg', pour: 'coach', rubrique: 'Clients' },
  { id: 'coach-questionnaires-tests', ordre: 121, titre: 'Questionnaires et tests', explication: 'Envoyer un questionnaire ou le remplir ensemble, et faire passer un test physique.', dureeSecondes: 29, video: 'coach-r-questionnaires-tests.mp4', image: 'coach-r-questionnaires-tests.jpg', pour: 'coach', rubrique: 'Clients' },
  { id: 'coach-echanges', ordre: 122, titre: 'Messages et documents', explication: 'Écrire ou envoyer un vocal à ton client, et partager ses bilans et documents.', dureeSecondes: 18, video: 'coach-r-echanges.mp4', image: 'coach-r-echanges.jpg', pour: 'coach', rubrique: 'Clients' },
  { id: 'coach-boosters', ordre: 123, titre: 'Préparer et conclure un Booster', explication: 'Le briefing, l’entretien, les tests, puis le compte rendu envoyé à ton prospect.', dureeSecondes: 30, video: 'coach-r-boosters.mp4', image: 'coach-r-boosters.jpg', pour: 'coach', rubrique: 'Clients' },
  { id: 'coach-defis', ordre: 124, titre: 'Lancer un défi', explication: 'Motiver tes clients avec un classement : pas, séances, jours actifs ou eau.', dureeSecondes: 17, video: 'coach-r-defis.mp4', image: 'coach-r-defis.jpg', pour: 'coach', rubrique: 'Clients' },
  { id: 'coach-programme-creer', ordre: 130, titre: 'Créer un programme', explication: 'Décrire le programme à l’assistant, à l’écrit ou à la voix, puis le retoucher.', dureeSecondes: 22, video: 'coach-r-programme-creer.mp4', image: 'coach-r-programme-creer.jpg', pour: 'coach', rubrique: 'Programmes' },
  { id: 'coach-programme-modifier', ordre: 131, titre: 'Adapter un programme', explication: 'Ouvrir le programme d’un client, changer une séance, remplacer un exercice.', dureeSecondes: 35, video: 'coach-r-programme-modifier.mp4', image: 'coach-r-programme-modifier.jpg', pour: 'coach', rubrique: 'Programmes' },
  { id: 'coach-bibliotheque', ordre: 132, titre: 'Ta bibliothèque de programmes', explication: 'Trouver un programme tout prêt avec les filtres, ou créer une séance seule.', dureeSecondes: 23, video: 'coach-r-bibliotheque.mp4', image: 'coach-r-bibliotheque.jpg', pour: 'coach', rubrique: 'Programmes' },
  { id: 'coach-recettes', ordre: 140, titre: 'Les recettes', explication: 'Tes recettes, celles de tes clients, et l’analyse d’une photo d’assiette.', dureeSecondes: 26, video: 'coach-r-recettes.mp4', image: 'coach-r-recettes.jpg', pour: 'coach', rubrique: 'Nutrition' },
  { id: 'coach-nutrition-client', ordre: 141, titre: 'La nutrition d’un client', explication: 'Ses objectifs, sa semaine de repas et son journal alimentaire.', dureeSecondes: 28, video: 'coach-r-nutrition-client.mp4', image: 'coach-r-nutrition-client.jpg', pour: 'coach', rubrique: 'Nutrition' },
  { id: 'coach-activite', ordre: 150, titre: 'Ton activité et tes paiements', explication: 'Ce que tu as encaissé, ajouter un paiement, créer et récupérer tes factures.', dureeSecondes: 33, video: 'coach-r-activite.mp4', image: 'coach-r-activite.jpg', pour: 'coach', rubrique: 'Activité' },
  { id: 'coach-abonnement', ordre: 151, titre: 'L’abonnement d’un client', explication: 'Son offre, une remise, ses packs de séances et ses factures.', dureeSecondes: 24, video: 'coach-r-abonnement.mp4', image: 'coach-r-abonnement.jpg', pour: 'coach', rubrique: 'Activité' },
  { id: 'coach-relances', ordre: 160, titre: 'Tes relances', explication: 'Les relances du jour sur l’accueil, et tes messages automatiques à régler.', dureeSecondes: 39, video: 'coach-r-relances.mp4', image: 'coach-r-relances.jpg', pour: 'coach', rubrique: 'Aujourd’hui' },
  { id: 'coach-questionnaires-auto', ordre: 170, titre: 'Les questionnaires automatiques', explication: 'Choisir quels questionnaires partent tout seuls, à l’arrivée, chaque semaine ou chaque mois.', dureeSecondes: 19, video: 'coach-r-questionnaires-auto.mp4', image: 'coach-r-questionnaires-auto.jpg', pour: 'coach', rubrique: 'Profil' },
  { id: 'coach-newsletters', ordre: 171, titre: 'Tes newsletters', explication: 'Envoyer une lettre illustrée à tes clients, ou un article prêt de la bibliothèque.', dureeSecondes: 25, video: 'coach-r-newsletters.mp4', image: 'coach-r-newsletters.jpg', pour: 'coach', rubrique: 'Profil' },
  { id: 'coach-notifications', ordre: 172, titre: 'Tes notifications', explication: 'Tes alertes, et choisir ce que ton téléphone t’envoie.', dureeSecondes: 22, video: 'coach-r-notifications.mp4', image: 'coach-r-notifications.jpg', pour: 'coach', rubrique: 'Profil' },
];

/** Les étapes du parcours « Bien démarrer », dans l'ordre. */
export const BIEN_DEMARRER = ['coach-tour', 'coach-profil', 'coach-offres', 'coach-prospect', 'coach-programme'] as const;

/** La liste livrée avec l'appli pour ce rôle. */
export const tutosParDefaut = (role: RoleAide): Tuto[] => (role === 'coach' ? TUTOS_COACH_PAR_DEFAUT : TUTOS_PAR_DEFAUT);

/** Chacun ne voit que ses tutos : le coach ceux marqués « coach », le client tous les autres. */
export const pourRole = (liste: Tuto[], role: RoleAide): Tuto[] => liste.filter((t) => (t.pour === 'coach') === (role === 'coach'));

/** Les tutos regroupés par rubrique, dans l'ordre de la liste ; sans rubrique : « Autres tutos ». */
export function parRubrique(liste: Tuto[]): { rubrique: string; tutos: Tuto[] }[] {
  const groupes: { rubrique: string; tutos: Tuto[] }[] = [];
  for (const t of liste) {
    const nom = t.rubrique?.trim() || 'Autres tutos';
    const g = groupes.find((x) => x.rubrique === nom);
    if (g) g.tutos.push(t);
    else groupes.push({ rubrique: nom, tutos: [t] });
  }
  return groupes;
}

/** La prochaine étape du parcours à faire, ou null quand tout est fait. */
export function prochaineEtape(faites: ReadonlySet<string>): string | null {
  return BIEN_DEMARRER.find((id) => !faites.has(id)) ?? null;
}

export const ETIQUETTE_PUBLIC: Record<PublicTuto, string | null> = {
  tous: null,
  coach: null,
  nutrition: 'Option nutrition',
  cycle: 'Si tu es concernée',
};

/** L'adresse d'un fichier du compartiment public « tutos » ; une adresse complète est gardée telle quelle. */
export function adresseTuto(chemin: string | undefined, baseSupabase: string | undefined): string | null {
  if (!chemin) return null;
  if (/^https:\/\//.test(chemin)) return chemin;
  if (!baseSupabase) return null;
  const base = baseSupabase.replace(/\/+$/, '');
  return `${base}/storage/v1/object/public/tutos/${chemin.split('/').map(encodeURIComponent).join('/')}`;
}

/** « 0:43 », « 1:05 ». */
export function dureeTuto(secondes: number): string {
  const s = Math.max(0, Math.round(secondes));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** Tri par ordre, sans doublon ni tuto incomplet. */
export function ranger(tutos: Tuto[]): Tuto[] {
  const vus = new Set<string>();
  return tutos
    .filter((t) => t.id && t.titre && t.video && !vus.has(t.id) && vus.add(t.id))
    .sort((a, b) => a.ordre - b.ordre || a.titre.localeCompare(b.titre));
}

/** Le tuto qui suit, pour « Tuto suivant » (aucun après le dernier). */
export function tutoSuivant(tutos: Tuto[], id: string): Tuto | null {
  const i = tutos.findIndex((t) => t.id === id);
  return i >= 0 && i + 1 < tutos.length ? tutos[i + 1] : null;
}

// ---------- Bulles d'astuce ----------

export type CleAstuce = 'aide' | 'photo-assiette' | 'dicter-recette' | 'sans-telephone' | 'cycle';

export interface Astuce {
  texte: string;
  /** Le tuto ouvert par « Voir le tuto », s'il existe. */
  tuto?: string;
}

export const ASTUCES: Record<CleAstuce, Astuce> = {
  aide: { texte: 'Une question sur l’appli ? Touche le « ? » en haut : des tutos vidéo d’une minute, et ton coach pour le reste.' },
  'photo-assiette': {
    texte: 'Pas envie de chercher chaque aliment ? Prends ton assiette en photo : l’appli reconnaît le plat et calcule les calories et les macros. Tu relis, tu corriges si besoin, c’est ajouté.',
    tuto: 'nutrition',
  },
  'dicter-recette': {
    texte: 'Pas besoin de tout taper : raconte ta recette à voix haute, comme à un ami. L’appli remplit les ingrédients et calcule les macros.',
    tuto: 'recette',
  },
  'sans-telephone': {
    texte: 'Tu préfères ranger ton téléphone pendant ta séance ? « Autres options », puis « Démarrer sans téléphone » : tu racontes ta séance à la fin, en 30 secondes.',
    tuto: 'sans-telephone',
  },
  cycle: {
    texte: 'Ton cycle joue sur ton énergie et tes séances. Rien n’est enregistré sans ton accord, et tu choisis ce que ta coach voit.',
    tuto: 'cycle',
  },
};
