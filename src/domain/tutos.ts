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
  /** La rubrique où ranger le tuto dans l'Aide (Agenda, Progrès, Nutrition…). */
  rubrique?: string;
}

/** La liste livrée avec l'appli : affichée en démo, et sans réseau tant que la liste du serveur n'est pas arrivée. */
export const TUTOS_PAR_DEFAUT: Tuto[] = [
  { id: 'installer', ordre: 1, titre: 'Installer l’appli et te connecter', explication: 'Ton accès reçu par message, l’appli installée, et ton espace prêt en une minute.', dureeSecondes: 36, video: 'v2-client-installer.mp4', image: 'v2-client-installer.jpg', pour: 'tous', rubrique: 'Démarrer' },
  { id: 'rdv', ordre: 2, titre: 'Confirmer tes rendez-vous', explication: 'Tes prochaines séances avec ton coach, à confirmer ou décaler en une touche.', dureeSecondes: 28, video: 'v2-client-rdv.mp4', image: 'v2-client-rdv.jpg', pour: 'tous', rubrique: 'Démarrer' },
  { id: 'messages', ordre: 3, titre: 'Écrire à ton coach', explication: 'Une question, une photo de repas ou une vidéo de ton mouvement : ton coach te répond ici.', dureeSecondes: 28, video: 'v2-client-messages.mp4', image: 'v2-client-messages.jpg', pour: 'tous', rubrique: 'Démarrer' },
  { id: 'seance', ordre: 4, titre: 'Faire ta séance', explication: 'Ta séance guidée bloc par bloc, tes charges notées, et ton coach qui suit tout.', dureeSecondes: 75, video: 'v2-client-seance.mp4', image: 'v2-client-seance.jpg', pour: 'tous', rubrique: 'Entraînement' },
  { id: 'sans-telephone', ordre: 5, titre: 'T’entraîner sans téléphone', explication: 'Range ton téléphone pendant l’effort, puis raconte ta séance en trente secondes.', dureeSecondes: 43, video: 'v2-client-sans-telephone.mp4', image: 'v2-client-sans-telephone.jpg', pour: 'tous', rubrique: 'Entraînement' },
  { id: 'programme', ordre: 6, titre: 'Ton programme et ton calendrier', explication: 'Tes séances de la semaine, les déplacer, et noter ce que tu fais en plus.', dureeSecondes: 50, video: 'v2-client-programme.mp4', image: 'v2-client-programme.jpg', pour: 'tous', rubrique: 'Entraînement' },
  { id: 'semaine', ordre: 7, titre: 'Ton bilan de la semaine', explication: 'Deux minutes pour partager ta semaine : énergie, sommeil, stress, réussites. Ton coach ajuste la suite.', dureeSecondes: 36, video: 'v2-client-semaine.mp4', image: 'v2-client-semaine.jpg', pour: 'tous', rubrique: 'Progrès' },
  { id: 'badges', ordre: 8, titre: 'Tes badges et ton grade', explication: 'Chaque effort récompensé : séances, semaines tenues, records. Ton grade monte avec toi.', dureeSecondes: 38, video: 'v2-client-badges.mp4', image: 'v2-client-badges.jpg', pour: 'tous', rubrique: 'Progrès' },
  { id: 'force', ordre: 9, titre: 'Ta force et tes records', explication: 'Tes charges qui montent, exercice par exercice, et tes meilleures performances.', dureeSecondes: 35, video: 'v2-client-force.mp4', image: 'v2-client-force.jpg', pour: 'tous', rubrique: 'Progrès' },
  { id: 'corps', ordre: 10, titre: 'Ton corps : mesures et photos', explication: 'Ton poids, tes mensurations, ta balance connectée et tes photos de progression.', dureeSecondes: 34, video: 'v2-client-corps.mp4', image: 'v2-client-corps.jpg', pour: 'tous', rubrique: 'Progrès' },
  { id: 'objectifs', ordre: 11, titre: 'Tes objectifs', explication: 'Fixe-toi une cible qui te motive, avec une date, et suis ta progression.', dureeSecondes: 33, video: 'v2-client-objectifs.mp4', image: 'v2-client-objectifs.jpg', pour: 'tous', rubrique: 'Progrès' },
  { id: 'journee', ordre: 12, titre: 'Ta journée', explication: 'Tes pas, ton eau, ton sommeil et ton énergie, notés en quelques secondes, avec tes courbes.', dureeSecondes: 40, video: 'v2-client-journee.mp4', image: 'v2-client-journee.jpg', pour: 'tous', rubrique: 'Progrès' },
  { id: 'montre', ordre: 13, titre: 'Synchroniser ta montre', explication: 'Tes sorties et tes pas lus depuis Apple Santé ou Health Connect, sans rien ressaisir.', dureeSecondes: 35, video: 'v2-client-montre.mp4', image: 'v2-client-montre.jpg', pour: 'tous', rubrique: 'Progrès' },
  { id: 'cycle', ordre: 14, titre: 'Le suivi du cycle', explication: 'Ton cycle, ton énergie et tes séances adaptées à chaque phase, en toute confidentialité.', dureeSecondes: 40, video: 'v2-client-cycle.mp4', image: 'v2-client-cycle.jpg', pour: 'cycle', rubrique: 'Progrès' },
  { id: 'nutrition', ordre: 15, titre: 'Tes besoins en nutrition', explication: 'Tes calories et tes macros calculées en deux minutes, selon ton objectif.', dureeSecondes: 31, video: 'v2-client-nutrition-objectifs.mp4', image: 'v2-client-nutrition-objectifs.jpg', pour: 'tous', rubrique: 'Nutrition' },
  { id: 'repas', ordre: 16, titre: 'Noter un repas', explication: 'Chercher un aliment, scanner un code-barres ou prendre ton assiette en photo.', dureeSecondes: 43, video: 'v2-client-repas.mp4', image: 'v2-client-repas.jpg', pour: 'tous', rubrique: 'Nutrition' },
  { id: 'recette', ordre: 17, titre: 'Les recettes', explication: 'Plus de deux cents recettes adaptées à ton régime, les recettes de ton coach, et le batch cooking.', dureeSecondes: 31, video: 'v2-client-recettes.mp4', image: 'v2-client-recettes.jpg', pour: 'nutrition', rubrique: 'Nutrition' },
  { id: 'semaine-repas', ordre: 18, titre: 'Ta semaine de repas', explication: 'Sept jours de repas proposés selon tes objectifs et ton budget.', dureeSecondes: 34, video: 'v2-client-semaine-repas.mp4', image: 'v2-client-semaine-repas.jpg', pour: 'nutrition', rubrique: 'Nutrition' },
  { id: 'documents', ordre: 19, titre: 'Tes documents et newsletters', explication: 'Comptes rendus, bilans, newsletters et factures.', dureeSecondes: 28, video: '8-documents-et-newsletters (1).mp4', image: '8-documents-et-newsletters.jpg', pour: 'tous', rubrique: 'Démarrer' },
];

/**
 * Les tutos du coach livrés avec l'appli. Les cinq premiers forment le parcours « Bien démarrer », affiché sur
 * Aujourd'hui tant qu'il n'est pas fini ; les suivants sont rangés par rubrique (Agenda, Clients, Nutrition…).
 */
export const TUTOS_COACH_PAR_DEFAUT: Tuto[] = [
  { id: 'coach-tour', ordre: 101, titre: 'Le tour de ton espace', explication: 'Aujourd’hui, Agenda, Clients, Programmes, Activité : tout ton métier dans une seule appli.', dureeSecondes: 64, video: 'v2-coach-1-tour-espace.mp4', image: 'v2-coach-1-tour-espace.jpg', pour: 'coach' },
  { id: 'coach-profil', ordre: 102, titre: 'Ton profil et tes factures', explication: 'Ta photo et ton WhatsApp pour tes clients, puis ton logo, ton SIRET et ton IBAN pour des factures pro.', dureeSecondes: 54, video: 'v2-coach-2-profil-factures.mp4', image: 'v2-coach-2-profil-factures.jpg', pour: 'coach' },
  { id: 'coach-offres', ordre: 103, titre: 'Tes offres et ton paiement', explication: 'Ouvrir ton compte Stripe, créer tes offres et envoyer leur lien de paiement.', dureeSecondes: 52, video: 'v2-coach-3-offres-paiement.mp4', image: 'v2-coach-3-offres-paiement.jpg', pour: 'coach' },
  { id: 'coach-prospect', ordre: 104, titre: 'Du prospect au client', explication: 'Le questionnaire, la séance Booster, puis l’accès à l’appli pour Android ou iPhone.', dureeSecondes: 67, video: 'v2-coach-4-prospect-client.mp4', image: 'v2-coach-4-prospect-client.jpg', pour: 'coach' },
  { id: 'coach-programme', ordre: 105, titre: 'Donner un programme', explication: 'Choisir un programme tout prêt ou le créer pour ton client, qui le reçoit dans son appli.', dureeSecondes: 42, video: 'v2-coach-5-programme-client.mp4', image: 'v2-coach-5-programme-client.jpg', pour: 'coach' },
  // Les tutos par rubrique : un geste précis chacun, rangés dans l'Aide sous leur rubrique.
  { id: 'coach-agenda-rdv', ordre: 110, titre: 'Créer un rendez-vous', explication: 'Une séance posée en trois touches, les séances récurrentes d’un coup, et ton client prévenu tout seul.', dureeSecondes: 64, video: 'v2-coach-agenda-rdv.mp4', image: 'v2-coach-agenda-rdv.jpg', pour: 'coach', rubrique: 'Agenda' },
  { id: 'coach-agenda-vues', ordre: 111, titre: 'Ton agenda d’un coup d’œil', explication: 'Ta journée, ta semaine ou ton mois, avec ton agenda perso et le statut de chaque séance.', dureeSecondes: 44, video: 'v2-coach-agenda-vues.mp4', image: 'v2-coach-agenda-vues.jpg', pour: 'coach', rubrique: 'Agenda' },
  { id: 'coach-agenda-statuts', ordre: 112, titre: 'Suivre tes séances réalisées', explication: 'Marquer une séance réalisée, absente ou annulée, et faire une séance à deux.', dureeSecondes: 45, video: 'v2-coach-agenda-statuts.mp4', image: 'v2-coach-agenda-statuts.jpg', pour: 'coach', rubrique: 'Agenda' },
  { id: 'coach-agenda-reglages', ordre: 113, titre: 'Google Agenda et tes réglages', explication: 'Relier ton Google Agenda, et régler durée, trajets, annulations et rappels une fois pour toutes.', dureeSecondes: 45, video: 'v2-coach-agenda-reglages.mp4', image: 'v2-coach-agenda-reglages.jpg', pour: 'coach', rubrique: 'Agenda' },
  { id: 'coach-seance-direct', ordre: 120, titre: 'Noter une séance en direct', explication: 'Pendant la séance, tout noter depuis ton téléphone : charges, séries, repos, ressenti.', dureeSecondes: 65, video: 'v2-coach-seance-direct.mp4', image: 'v2-coach-seance-direct.jpg', pour: 'coach', rubrique: 'Séance' },
  { id: 'coach-seance-vierge', ordre: 121, titre: 'Improviser une séance', explication: 'Partir d’une séance vierge et ajouter les exercices au fil de l’eau, parmi plus de 750.', dureeSecondes: 49, video: 'v2-coach-seance-vierge.mp4', image: 'v2-coach-seance-vierge.jpg', pour: 'coach', rubrique: 'Séance' },
  { id: 'coach-prospect-fiche', ordre: 130, titre: 'Ajouter un prospect', explication: 'Noter un nouveau contact en dix secondes, et lui envoyer ton questionnaire par SMS ou WhatsApp.', dureeSecondes: 49, video: 'v2-coach-prospect.mp4', image: 'v2-coach-prospect.jpg', pour: 'coach', rubrique: 'Prospects' },
  { id: 'coach-booster-prep', ordre: 131, titre: 'Préparer et mener ton Booster', explication: 'Le briefing tout prêt, l’entretien dicté, les tests notés d’une touche, et tes priorités calculées.', dureeSecondes: 57, video: 'v2-coach-booster-prep.mp4', image: 'v2-coach-booster-prep.jpg', pour: 'coach', rubrique: 'Prospects' },
  { id: 'coach-booster-cr', ordre: 132, titre: 'Le compte rendu du Booster', explication: 'Un compte rendu personnalisé rédigé pour toi, en PDF, envoyé par e-mail ou WhatsApp.', dureeSecondes: 45, video: 'v2-coach-booster-cr.mp4', image: 'v2-coach-booster-cr.jpg', pour: 'coach', rubrique: 'Prospects' },
  { id: 'coach-prospect-client', ordre: 133, titre: 'Transformer un prospect en client', explication: 'Créer son accès à l’appli et lui envoyer, prêt à l’emploi, pour Android ou iPhone.', dureeSecondes: 39, video: 'v2-coach-prospect-client.mp4', image: 'v2-coach-prospect-client.jpg', pour: 'coach', rubrique: 'Prospects' },
  { id: 'coach-suivi', ordre: 140, titre: 'Suivre les progrès d’un client', explication: 'Séances, charges, mensurations, pas, sommeil : tout son suivi sur un seul écran.', dureeSecondes: 56, video: 'v2-coach-suivi.mp4', image: 'v2-coach-suivi.jpg', pour: 'coach', rubrique: 'Suivi client' },
  { id: 'coach-questionnaires', ordre: 141, titre: 'Les questionnaires', explication: 'Envoyer un questionnaire santé, alimentation ou motivation, ou le remplir ensemble.', dureeSecondes: 38, video: 'v2-coach-questionnaires.mp4', image: 'v2-coach-questionnaires.jpg', pour: 'coach', rubrique: 'Suivi client' },
  { id: 'coach-tests', ordre: 142, titre: 'Les tests physiques', explication: 'Plus de cent tests décrits pas à pas, avec les résultats et les progrès d’un test à l’autre.', dureeSecondes: 35, video: 'v2-coach-tests.mp4', image: 'v2-coach-tests.jpg', pour: 'coach', rubrique: 'Suivi client' },
  { id: 'coach-echanges', ordre: 143, titre: 'Messages et documents', explication: 'Écrire ou envoyer un vocal à ton client, et partager ses bilans et documents au même endroit.', dureeSecondes: 37, video: 'v2-coach-echanges.mp4', image: 'v2-coach-echanges.jpg', pour: 'coach', rubrique: 'Suivi client' },
  { id: 'coach-programme-creer', ordre: 150, titre: 'Créer un programme avec l’assistant', explication: 'Décrire le programme, à l’écrit ou à la voix : l’assistant te le propose, tu le retouches.', dureeSecondes: 37, video: 'v2-coach-programme-creer.mp4', image: 'v2-coach-programme-creer.jpg', pour: 'coach', rubrique: 'Programmes' },
  { id: 'coach-bibliotheque', ordre: 151, titre: 'Ta bibliothèque de programmes', explication: 'Près de cent programmes prêts, filtrés par niveau, objectif et nombre de séances.', dureeSecondes: 38, video: 'v2-coach-bibliotheque.mp4', image: 'v2-coach-bibliotheque.jpg', pour: 'coach', rubrique: 'Programmes' },
  { id: 'coach-seance-seule', ordre: 152, titre: 'Créer une séance seule', explication: 'Une séance ponctuelle, sans programme complet : nom, consignes, blocs et exercices.', dureeSecondes: 32, video: 'v2-coach-seance-seule.mp4', image: 'v2-coach-seance-seule.jpg', pour: 'coach', rubrique: 'Programmes' },
  { id: 'coach-programme-adapter', ordre: 153, titre: 'Adapter le programme d’un client', explication: 'Ses cycles, sa semaine type, et chaque séance modifiable sans toucher au modèle.', dureeSecondes: 36, video: 'v2-coach-programme-adapter.mp4', image: 'v2-coach-programme-adapter.jpg', pour: 'coach', rubrique: 'Programmes' },
  { id: 'coach-remplacer', ordre: 154, titre: 'Remplacer un exercice', explication: 'Changer un exercice par un équivalent qui travaille les mêmes muscles, en trois touches.', dureeSecondes: 38, video: 'v2-coach-remplacer.mp4', image: 'v2-coach-remplacer.jpg', pour: 'coach', rubrique: 'Programmes' },
  { id: 'coach-recettes', ordre: 160, titre: 'Tes recettes', explication: 'Ta bibliothèque de recettes, les recettes de tes clients à valider, et tes propres créations.', dureeSecondes: 41, video: 'v2-coach-recettes.mp4', image: 'v2-coach-recettes.jpg', pour: 'coach', rubrique: 'Nutrition' },
  { id: 'coach-nutrition-client', ordre: 161, titre: 'La nutrition de ton client', explication: 'Ses objectifs calculés, des recettes pour lui, sa semaine de repas et son journal alimentaire.', dureeSecondes: 40, video: 'v2-coach-nutrition-client.mp4', image: 'v2-coach-nutrition-client.jpg', pour: 'coach', rubrique: 'Nutrition' },
  { id: 'coach-bilan-mois', ordre: 170, titre: 'Ton bilan du mois', explication: 'Ce que tu as encaissé, tes séances, tes clients, et ton évolution mois après mois.', dureeSecondes: 34, video: 'v2-coach-bilan-mois.mp4', image: 'v2-coach-bilan-mois.jpg', pour: 'coach', rubrique: 'Argent' },
  { id: 'coach-paiements', ordre: 171, titre: 'Tes paiements', explication: 'Les paiements en ligne arrivent seuls ; ajoute en deux touches ceux en liquide ou par virement.', dureeSecondes: 34, video: 'v2-coach-paiements.mp4', image: 'v2-coach-paiements.jpg', pour: 'coach', rubrique: 'Argent' },
  { id: 'coach-factures', ordre: 172, titre: 'Tes factures', explication: 'Des factures à tes couleurs en une touche, et toutes tes factures récupérées pour ta compta.', dureeSecondes: 39, video: 'v2-coach-factures.mp4', image: 'v2-coach-factures.jpg', pour: 'coach', rubrique: 'Argent' },
  { id: 'coach-abonnement', ordre: 173, titre: 'L’abonnement et les packs', explication: 'L’offre de chaque client, une remise, ses packs de séances et ses factures.', dureeSecondes: 33, video: 'v2-coach-abonnement.mp4', image: 'v2-coach-abonnement.jpg', pour: 'coach', rubrique: 'Argent' },
  { id: 'coach-relances', ordre: 180, titre: 'Tes relances', explication: 'Qui relancer aujourd’hui, avec le message déjà écrit, et tes relances automatiques.', dureeSecondes: 49, video: 'v2-coach-relances.mp4', image: 'v2-coach-relances.jpg', pour: 'coach', rubrique: 'Fidéliser' },
  { id: 'coach-questionnaires-auto', ordre: 181, titre: 'Les questionnaires automatiques', explication: 'Les questionnaires qui partent tout seuls, à l’arrivée, chaque semaine ou chaque mois.', dureeSecondes: 31, video: 'v2-coach-questionnaires-auto.mp4', image: 'v2-coach-questionnaires-auto.jpg', pour: 'coach', rubrique: 'Fidéliser' },
  { id: 'coach-newsletters', ordre: 182, titre: 'Tes newsletters', explication: 'Une lettre illustrée à tes clients, ou un article prêt parmi près de soixante.', dureeSecondes: 39, video: 'v2-coach-newsletters.mp4', image: 'v2-coach-newsletters.jpg', pour: 'coach', rubrique: 'Fidéliser' },
  { id: 'coach-defis', ordre: 183, titre: 'Lancer un défi', explication: 'Motiver tes clients avec un classement : pas, séances, jours actifs ou eau.', dureeSecondes: 31, video: 'v2-coach-defis.mp4', image: 'v2-coach-defis.jpg', pour: 'coach', rubrique: 'Fidéliser' },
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
  aide: { texte: 'Une question sur l’appli ? Touche le « ? » en haut : des tutos vidéo d’environ une minute, et ton coach pour le reste.' },
  'photo-assiette': {
    texte: 'Pas envie de chercher chaque aliment ? Prends ton assiette en photo : l’appli reconnaît le plat et calcule les calories et les macros. Tu relis, tu corriges si besoin, c’est ajouté.',
    tuto: 'repas',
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
