// Questionnaires de suivi : une bibliothèque de questionnaires prêts à l'emploi, écrits pour CoachGo. Le coach les
// remplit avec son client ou les lui envoie ; le client les remplit dans son appli. Rien n'est repris d'un autre
// logiciel : les questions sont les nôtres, les méthodes publiées (Hooper) sont citées.

export type TypeQuestionSuivi = 'texte' | 'long' | 'choix' | 'choixMultiple' | 'echelle' | 'nombre' | 'ouiNon';

export interface QuestionSuivi {
  id: string;
  libelle: string;
  type: TypeQuestionSuivi;
  obligatoire?: boolean;
  options?: string[];
  aide?: string;
  /** Échelle : bornes et mots aux deux bouts (1 à 10 par défaut). */
  min?: number;
  max?: number;
  bas?: string;
  haut?: string;
  /** Nombre : unité affichée après la saisie. */
  unite?: string;
  /** Affichée seulement si la question indiquée vaut cette réponse (ou contient ce choix). */
  si?: { question: string; vaut: string };
  /** Une réponse « Oui » (ou ce choix) mérite l'attention du coach : elle remonte en haut des réponses. */
  alerteSi?: string;
}

export interface SectionSuivi {
  titre: string;
  intro?: string;
  questions: QuestionSuivi[];
}

export type FamilleQuestionnaire = 'accueil' | 'sante' | 'habitudes' | 'motivation' | 'suivi';

export interface ModeleQuestionnaire {
  id: string;
  titre: string;
  famille: FamilleQuestionnaire;
  emoji: string;
  /** En minutes, à peu près. */
  duree: number;
  /** Une phrase pour le coach : à quoi il sert et quand l'utiliser. */
  pourquoi: string;
  /** Ce que lit le client en ouvrant le questionnaire. */
  accueil: string;
  sections: SectionSuivi[];
  /** Un résumé chiffré, quand le questionnaire se score (motivation, fatigue). */
  score?: (r: Reponses) => ScoreQuestionnaire | undefined;
}

export interface ScoreQuestionnaire {
  valeur: number;
  sur: number;
  libelle: string;
  /** bon, moyen ou a surveiller : la couleur du résumé. */
  niveau: 'bon' | 'moyen' | 'surveiller';
}

export type Reponses = Record<string, string>;

export const FAMILLES_QUESTIONNAIRE: { id: FamilleQuestionnaire; libelle: string }[] = [
  { id: 'accueil', libelle: 'Accueil' },
  { id: 'sante', libelle: 'Santé' },
  { id: 'habitudes', libelle: 'Habitudes' },
  { id: 'motivation', libelle: 'Motivation' },
  { id: 'suivi', libelle: 'Suivi' },
];

export const SEPARATEUR_CHOIX = ' · ';
export const lireChoixSuivi = (v: string | undefined) => (v ? v.split(SEPARATEUR_CHOIX).filter(Boolean) : []);

const FREQUENCE = ['Jamais', 'Rarement', 'Parfois', 'Souvent', 'Tout le temps'];

const nombreDe = (r: Reponses, id: string) => {
  const n = Number(String(r[id] ?? '').replace(',', '.'));
  return Number.isFinite(n) && r[id] !== undefined && r[id] !== '' ? n : undefined;
};

// --- Les 13 questionnaires -------------------------------------------------------------------------------------

const BIENVENUE: ModeleQuestionnaire = {
  id: 'bienvenue',
  titre: 'Bienvenue',
  famille: 'accueil',
  emoji: '👋',
  duree: 5,
  pourquoi: 'Le premier questionnaire d’un nouveau client : son objectif, son rythme de vie et ce qu’il attend de toi.',
  accueil: 'Bienvenue ! Ces quelques questions m’aident à préparer un accompagnement qui te ressemble.',
  sections: [
    {
      titre: 'Ton objectif',
      questions: [
        {
          id: 'objectif',
          libelle: 'Qu’aimerais-tu changer en priorité ?',
          type: 'choix',
          obligatoire: true,
          options: ['Perdre du poids', 'Prendre du muscle', 'Retrouver la forme', 'Avoir moins mal', 'Préparer une épreuve', 'Me sentir mieux', 'Autre'],
        },
        { id: 'objectifPrecis', libelle: 'Dis-m’en un peu plus', type: 'long', aide: 'Ce que tu aimerais voir, ressentir ou réussir dans 3 mois.' },
        { id: 'echeance', libelle: 'As-tu une date en tête ?', type: 'texte', aide: 'Un mariage, des vacances, une course…' },
      ],
    },
    {
      titre: 'Ton quotidien',
      questions: [
        { id: 'metier', libelle: 'Quel est ton métier, et es-tu plutôt assis ou debout ?', type: 'texte' },
        { id: 'seances', libelle: 'Combien de séances par semaine peux-tu caser ?', type: 'choix', obligatoire: true, options: ['1', '2', '3', '4', '5 ou plus'] },
        { id: 'creneaux', libelle: 'Quels moments t’arrangent ?', type: 'choixMultiple', options: ['Tôt le matin', 'Midi', 'Fin de journée', 'Soir', 'Week-end'] },
        { id: 'lieu', libelle: 'Où vas-tu t’entraîner ?', type: 'choixMultiple', options: ['En salle', 'À la maison', 'Dehors', 'Avec moi en séance'] },
      ],
    },
    {
      titre: 'Toi et le sport',
      questions: [
        { id: 'niveau', libelle: 'Comment décrirais-tu ton niveau aujourd’hui ?', type: 'echelle', min: 1, max: 5, bas: 'Je débute', haut: 'Très sportif' },
        { id: 'aime', libelle: 'Qu’est-ce que tu aimes faire comme activité ?', type: 'texte' },
        { id: 'aimePas', libelle: 'Et ce que tu n’aimes pas du tout ?', type: 'texte' },
        { id: 'attentes', libelle: 'Qu’attends-tu de moi en priorité ?', type: 'choixMultiple', options: ['Un programme clair', 'De la motivation', 'Des conseils en nutrition', 'Corriger ma technique', 'Être suivi de près'] },
      ],
    },
  ],
};

const SANTE: ModeleQuestionnaire = {
  id: 'sante',
  titre: 'Bilan de santé',
  famille: 'sante',
  emoji: '🩺',
  duree: 5,
  pourquoi: 'Les antécédents, traitements et contre-indications à connaître avant de programmer.',
  accueil: 'Quelques questions sur ta santé, pour adapter tes séances en toute sécurité. Tes réponses restent entre nous.',
  sections: [
    {
      titre: 'Ton état de santé',
      questions: [
        { id: 'maladie', libelle: 'As-tu une maladie suivie par un médecin ?', type: 'ouiNon', obligatoire: true, alerteSi: 'Oui' },
        { id: 'maladiePrecis', libelle: 'Laquelle ?', type: 'texte', si: { question: 'maladie', vaut: 'Oui' } },
        { id: 'traitement', libelle: 'Prends-tu un traitement régulier ?', type: 'ouiNon', obligatoire: true },
        { id: 'traitementPrecis', libelle: 'Lequel ?', type: 'texte', si: { question: 'traitement', vaut: 'Oui' } },
        { id: 'operation', libelle: 'As-tu été opéré(e) ces 2 dernières années ?', type: 'ouiNon', obligatoire: true, alerteSi: 'Oui' },
        { id: 'operationPrecis', libelle: 'De quoi, et quand ?', type: 'texte', si: { question: 'operation', vaut: 'Oui' } },
      ],
    },
    {
      titre: 'Cœur et souffle',
      questions: [
        { id: 'tension', libelle: 'As-tu de la tension ou un souci cardiaque connu ?', type: 'ouiNon', obligatoire: true, alerteSi: 'Oui' },
        { id: 'essoufflement', libelle: 'Es-tu très essoufflé(e) pour un effort léger, comme monter un étage ?', type: 'ouiNon', obligatoire: true, alerteSi: 'Oui' },
        { id: 'asthme', libelle: 'As-tu de l’asthme ?', type: 'ouiNon' },
      ],
    },
    {
      titre: 'Le reste',
      questions: [
        { id: 'tabac', libelle: 'Fumes-tu ?', type: 'choix', options: ['Non', 'Un peu', 'Oui, tous les jours'] },
        { id: 'grossesse', libelle: 'Es-tu enceinte ou as-tu accouché depuis moins d’un an ?', type: 'choix', options: ['Non', 'Oui', 'Pas concernée'], alerteSi: 'Oui' },
        { id: 'autreSante', libelle: 'Y a-t-il autre chose que je dois savoir sur ta santé ?', type: 'long' },
      ],
    },
  ],
};

const APTITUDE: ModeleQuestionnaire = {
  id: 'aptitude',
  titre: 'Prêt à reprendre le sport ?',
  famille: 'sante',
  emoji: '✅',
  duree: 2,
  pourquoi: 'Sept questions rapides avant de reprendre une activité physique. Un seul « Oui » : un avis médical avant d’aller plus loin.',
  accueil: 'Sept questions rapides avant de te remettre au sport. Réponds simplement par oui ou par non.',
  sections: [
    {
      titre: 'Sept questions',
      intro: 'Si tu réponds « Oui » à une question, parles-en à ton médecin avant d’augmenter l’intensité.',
      questions: [
        { id: 'a1', libelle: 'Un médecin t’a-t-il déjà dit d’éviter certains efforts à cause de ton cœur ?', type: 'ouiNon', obligatoire: true, alerteSi: 'Oui' },
        { id: 'a2', libelle: 'As-tu ressenti une douleur dans la poitrine pendant un effort ?', type: 'ouiNon', obligatoire: true, alerteSi: 'Oui' },
        { id: 'a3', libelle: 'As-tu eu une douleur dans la poitrine au repos, ce dernier mois ?', type: 'ouiNon', obligatoire: true, alerteSi: 'Oui' },
        { id: 'a4', libelle: 'T’arrive-t-il de perdre l’équilibre à cause d’un vertige, ou de perdre connaissance ?', type: 'ouiNon', obligatoire: true, alerteSi: 'Oui' },
        { id: 'a5', libelle: 'As-tu un problème d’os, d’articulation ou de dos qu’un effort pourrait aggraver ?', type: 'ouiNon', obligatoire: true, alerteSi: 'Oui' },
        { id: 'a6', libelle: 'Prends-tu des médicaments pour la tension ou le cœur ?', type: 'ouiNon', obligatoire: true, alerteSi: 'Oui' },
        { id: 'a7', libelle: 'Connais-tu une autre raison de ne pas faire de sport ?', type: 'ouiNon', obligatoire: true, alerteSi: 'Oui' },
      ],
    },
  ],
  score: (r) => {
    const oui = ['a1', 'a2', 'a3', 'a4', 'a5', 'a6', 'a7'].filter((k) => r[k] === 'Oui').length;
    if (!['a1', 'a2', 'a3', 'a4', 'a5', 'a6', 'a7'].some((k) => r[k])) return undefined;
    return oui === 0
      ? { valeur: 0, sur: 7, libelle: 'Aucun « Oui » : feu vert pour reprendre progressivement.', niveau: 'bon' }
      : { valeur: oui, sur: 7, libelle: `${oui} « Oui » : demander un avis médical avant d’intensifier.`, niveau: 'surveiller' };
  },
};

const BLESSURES: ModeleQuestionnaire = {
  id: 'blessures',
  titre: 'Blessures et douleurs',
  famille: 'sante',
  emoji: '🩹',
  duree: 3,
  pourquoi: 'Où ça fait mal, depuis quand et dans quels mouvements, pour adapter les exercices.',
  accueil: 'Dis-moi où tu as mal ou où tu t’es blessé(e), même il y a longtemps : j’adapterai tes exercices.',
  sections: [
    {
      titre: 'Tes douleurs',
      questions: [
        { id: 'douleur', libelle: 'As-tu une douleur en ce moment ?', type: 'ouiNon', obligatoire: true, alerteSi: 'Oui' },
        {
          id: 'zones',
          libelle: 'Où ?',
          type: 'choixMultiple',
          si: { question: 'douleur', vaut: 'Oui' },
          options: ['Nuque', 'Épaule', 'Coude', 'Poignet', 'Haut du dos', 'Bas du dos', 'Hanche', 'Genou', 'Cheville', 'Pied', 'Autre'],
        },
        { id: 'intensite', libelle: 'Quelle intensité, en général ?', type: 'echelle', min: 0, max: 10, bas: 'Aucune', haut: 'Insupportable', si: { question: 'douleur', vaut: 'Oui' } },
        { id: 'depuis', libelle: 'Depuis quand ?', type: 'choix', options: ['Moins d’une semaine', 'Quelques semaines', 'Plus de 3 mois'], si: { question: 'douleur', vaut: 'Oui' } },
        { id: 'mouvements', libelle: 'Quels mouvements la réveillent ?', type: 'texte', si: { question: 'douleur', vaut: 'Oui' } },
      ],
    },
    {
      titre: 'Tes blessures passées',
      questions: [
        { id: 'blessure', libelle: 'T’es-tu déjà blessé(e) sérieusement (entorse, fracture, déchirure…) ?', type: 'ouiNon', obligatoire: true },
        { id: 'blessurePrecis', libelle: 'Raconte-moi : quoi, où, quand', type: 'long', si: { question: 'blessure', vaut: 'Oui' } },
        { id: 'suivi', libelle: 'Es-tu suivi(e) par un kiné, un ostéo ou un médecin pour ça ?', type: 'ouiNon' },
      ],
    },
  ],
};

const ALIMENTATION: ModeleQuestionnaire = {
  id: 'alimentation',
  titre: 'Mon alimentation',
  famille: 'habitudes',
  emoji: '🥗',
  duree: 4,
  pourquoi: 'Le rythme des repas, les habitudes et les envies, avant de parler nutrition.',
  accueil: 'Pas de jugement ici : décris simplement comment tu manges en ce moment.',
  sections: [
    {
      titre: 'Ton rythme',
      questions: [
        { id: 'repas', libelle: 'Combien de repas fais-tu par jour ?', type: 'choix', obligatoire: true, options: ['1', '2', '3', '4 ou plus'] },
        { id: 'petitDej', libelle: 'Prends-tu un petit-déjeuner ?', type: 'choix', options: ['Jamais', 'Parfois', 'Tous les jours'] },
        { id: 'grignotage', libelle: 'Grignotes-tu entre les repas ?', type: 'choix', options: FREQUENCE },
        { id: 'eau', libelle: 'Combien d’eau bois-tu par jour ?', type: 'choix', options: ['Moins d’1 litre', '1 à 1,5 litre', '1,5 à 2 litres', 'Plus de 2 litres'] },
      ],
    },
    {
      titre: 'Ton assiette',
      questions: [
        { id: 'legumes', libelle: 'Des légumes à combien de repas par jour ?', type: 'choix', options: ['Aucun', '1', '2', '3 ou plus'] },
        { id: 'proteines', libelle: 'Viande, poisson, œufs, tofu ou légumineuses : à chaque repas ?', type: 'choix', options: ['Rarement', 'Un repas sur deux', 'Presque toujours'] },
        { id: 'sucre', libelle: 'Sucreries, sodas, viennoiseries ?', type: 'choix', options: FREQUENCE },
        { id: 'alcool', libelle: 'Combien de verres d’alcool par semaine ?', type: 'choix', options: ['Aucun', '1 à 3', '4 à 7', 'Plus de 7'] },
        { id: 'restaurant', libelle: 'Repas au restaurant, à emporter ou livrés par semaine ?', type: 'choix', options: ['0', '1 ou 2', '3 à 5', 'Plus de 5'] },
      ],
    },
    {
      titre: 'Tes envies',
      questions: [
        { id: 'regime', libelle: 'Suis-tu un régime particulier ?', type: 'choixMultiple', options: ['Aucun', 'Végétarien', 'Végan', 'Sans gluten', 'Sans lactose', 'Halal', 'Casher', 'Autre'] },
        { id: 'allergies', libelle: 'Allergies ou aliments que tu ne supportes pas ?', type: 'texte' },
        { id: 'faim', libelle: 'Comment est ton appétit en général ?', type: 'echelle', min: 1, max: 5, bas: 'Petit appétit', haut: 'Toujours faim' },
        { id: 'difficulte', libelle: 'Ce qui est le plus dur pour toi côté alimentation ?', type: 'long' },
      ],
    },
  ],
};

const ENTRAINEMENT: ModeleQuestionnaire = {
  id: 'entrainement',
  titre: 'Mon passé sportif',
  famille: 'habitudes',
  emoji: '🏋️',
  duree: 4,
  pourquoi: 'L’expérience, le matériel et les préférences d’entraînement, pour bâtir un programme adapté.',
  accueil: 'Raconte-moi ton parcours sportif et ce dont tu disposes pour t’entraîner.',
  sections: [
    {
      titre: 'Ton expérience',
      questions: [
        { id: 'depuis', libelle: 'Depuis quand fais-tu du sport régulièrement ?', type: 'choix', obligatoire: true, options: ['Je reprends ou je débute', 'Moins d’un an', '1 à 3 ans', 'Plus de 3 ans'] },
        { id: 'sports', libelle: 'Quels sports as-tu pratiqués ?', type: 'texte' },
        { id: 'muscu', libelle: 'As-tu déjà fait de la musculation ?', type: 'choix', options: ['Jamais', 'Un peu', 'Oui, avec un programme', 'Oui, depuis longtemps'] },
        { id: 'cardio', libelle: 'Combien de minutes peux-tu courir sans t’arrêter ?', type: 'choix', options: ['Je ne cours pas', 'Moins de 10 min', '10 à 30 min', 'Plus de 30 min'] },
      ],
    },
    {
      titre: 'Ton matériel',
      questions: [
        { id: 'materiel', libelle: 'Qu’as-tu sous la main ?', type: 'choixMultiple', options: ['Rien', 'Tapis', 'Élastiques', 'Haltères', 'Kettlebell', 'Barre de traction', 'Banc', 'Salle complète'] },
        { id: 'duree', libelle: 'Combien de temps dure une séance idéale pour toi ?', type: 'choix', options: ['30 min', '45 min', '1 h', 'Plus d’1 h'] },
      ],
    },
    {
      titre: 'Tes préférences',
      questions: [
        { id: 'prefere', libelle: 'Tu préfères…', type: 'choixMultiple', options: ['Soulever lourd', 'Transpirer en circuit', 'Courir ou pédaler', 'Travailler la souplesse', 'Varier souvent'] },
        { id: 'eviter', libelle: 'Un exercice que tu veux éviter ?', type: 'texte' },
      ],
    },
  ],
};

const MOTIVATION_COURTE: ModeleQuestionnaire = {
  id: 'motivation-courte',
  titre: 'Ma motivation (court)',
  famille: 'motivation',
  emoji: '⚡',
  duree: 2,
  pourquoi: 'Un point rapide sur l’envie et les freins du moment, à envoyer quand tu sens un passage à vide.',
  accueil: 'Deux minutes pour faire le point sur ta motivation du moment.',
  sections: [
    {
      titre: 'Où en es-tu ?',
      questions: [
        { id: 'envie', libelle: 'Ton envie de t’entraîner en ce moment', type: 'echelle', obligatoire: true, min: 1, max: 10, bas: 'Aucune', haut: 'À fond' },
        { id: 'confiance', libelle: 'Ta confiance pour atteindre ton objectif', type: 'echelle', obligatoire: true, min: 1, max: 10, bas: 'Très faible', haut: 'Totale' },
        { id: 'plaisir', libelle: 'Le plaisir que tu prends à tes séances', type: 'echelle', obligatoire: true, min: 1, max: 10, bas: 'Aucun', haut: 'Énorme' },
        { id: 'frein', libelle: 'Ce qui te freine le plus', type: 'choix', options: ['Le temps', 'La fatigue', 'Le moral', 'Les résultats qui tardent', 'L’ennui', 'Rien'] },
        { id: 'aide', libelle: 'Qu’est-ce qui t’aiderait cette semaine ?', type: 'long' },
      ],
    },
  ],
  score: (r) => {
    const v = ['envie', 'confiance', 'plaisir'].map((k) => nombreDe(r, k));
    if (v.some((x) => x === undefined)) return undefined;
    const total = (v as number[]).reduce((a, b) => a + b, 0);
    return { valeur: total, sur: 30, libelle: total >= 22 ? 'Motivation solide' : total >= 15 ? 'Motivation fragile : à entretenir' : 'Passage à vide : en parler ensemble', niveau: total >= 22 ? 'bon' : total >= 15 ? 'moyen' : 'surveiller' };
  },
};

const MOTIVATION_COMPLETE: ModeleQuestionnaire = {
  id: 'motivation-complete',
  titre: 'Ma motivation (complet)',
  famille: 'motivation',
  emoji: '🎯',
  duree: 6,
  pourquoi: 'Comprendre ce qui fait vraiment bouger ton client : ses raisons, son entourage, ses habitudes.',
  accueil: 'Prenons le temps de comprendre ce qui te pousse à avancer, et ce qui te retient.',
  sections: [
    {
      titre: 'Tes raisons',
      questions: [
        { id: 'pourquoi', libelle: 'Pourquoi cet objectif compte-t-il pour toi ?', type: 'long', obligatoire: true },
        { id: 'raisons', libelle: 'Tu t’entraînes surtout…', type: 'choixMultiple', options: ['Pour ma santé', 'Pour mon apparence', 'Pour le plaisir', 'Pour me dépasser', 'Pour mon moral', 'Parce qu’on me l’a conseillé'] },
        { id: 'importance', libelle: 'Importance de cet objectif', type: 'echelle', obligatoire: true, min: 1, max: 10, bas: 'Secondaire', haut: 'Vital' },
        { id: 'confiance', libelle: 'Confiance en ta capacité à y arriver', type: 'echelle', obligatoire: true, min: 1, max: 10, bas: 'Faible', haut: 'Totale' },
      ],
    },
    {
      titre: 'Ton entourage',
      questions: [
        { id: 'soutien', libelle: 'Ton entourage te soutient-il ?', type: 'choix', options: ['Pas du tout', 'Un peu', 'Beaucoup'] },
        { id: 'partenaire', libelle: 'Aimerais-tu t’entraîner avec quelqu’un ?', type: 'ouiNon' },
      ],
    },
    {
      titre: 'Tes habitudes',
      questions: [
        { id: 'abandon', libelle: 'As-tu déjà arrêté un programme en cours de route ?', type: 'ouiNon' },
        { id: 'abandonPourquoi', libelle: 'Qu’est-ce qui s’était passé ?', type: 'long', si: { question: 'abandon', vaut: 'Oui' } },
        { id: 'regularite', libelle: 'Ce qui t’aide à rester régulier', type: 'choixMultiple', options: ['Un rendez-vous fixe', 'Des rappels', 'Voir mes progrès', 'Un défi', 'Être encouragé'] },
        { id: 'recompense', libelle: 'Comment fêteras-tu ton objectif atteint ?', type: 'texte' },
      ],
    },
  ],
  score: (r) => {
    const i = nombreDe(r, 'importance');
    const c = nombreDe(r, 'confiance');
    if (i === undefined || c === undefined) return undefined;
    const total = i + c;
    return { valeur: total, sur: 20, libelle: c <= 5 ? 'Objectif important mais confiance basse : viser des petites victoires' : 'Importance et confiance au rendez-vous', niveau: total >= 15 ? 'bon' : total >= 10 ? 'moyen' : 'surveiller' };
  },
};

const ACTIVITE: ModeleQuestionnaire = {
  id: 'activite',
  titre: 'Mon activité au quotidien',
  famille: 'habitudes',
  emoji: '🚶',
  duree: 2,
  pourquoi: 'Mesurer le niveau d’activité en dehors des séances : marche, sport, temps assis.',
  accueil: 'Pense à une semaine normale, en dehors de nos séances.',
  sections: [
    {
      titre: 'Une semaine normale',
      questions: [
        { id: 'marche', libelle: 'Combien de minutes marches-tu par jour ?', type: 'nombre', unite: 'min', obligatoire: true },
        { id: 'intense', libelle: 'Combien de fois par semaine fais-tu un effort qui te fait transpirer au moins 20 minutes ?', type: 'nombre', unite: 'fois', obligatoire: true },
        { id: 'assis', libelle: 'Combien d’heures passes-tu assis(e) par jour ?', type: 'nombre', unite: 'h', obligatoire: true },
        { id: 'escaliers', libelle: 'Prends-tu les escaliers plutôt que l’ascenseur ?', type: 'choix', options: ['Jamais', 'Parfois', 'Toujours'] },
        { id: 'pas', libelle: 'Si tu as une montre : combien de pas par jour en moyenne ?', type: 'nombre', unite: 'pas' },
      ],
    },
  ],
  score: (r) => {
    const intense = nombreDe(r, 'intense');
    const marche = nombreDe(r, 'marche');
    if (intense === undefined || marche === undefined) return undefined;
    // Repère simple : 150 min d'activité modérée par semaine (recommandation OMS).
    const minutes = marche * 7 + intense * 20;
    return { valeur: Math.round(minutes), sur: 150, libelle: minutes >= 150 ? 'Plus de 150 min par semaine : repère OMS atteint' : 'Sous le repère de 150 min d’activité par semaine (OMS)', niveau: minutes >= 150 ? 'bon' : minutes >= 75 ? 'moyen' : 'surveiller' };
  },
};

const FIN_PROGRAMME: ModeleQuestionnaire = {
  id: 'fin-programme',
  titre: 'Fin de programme',
  famille: 'suivi',
  emoji: '🏁',
  duree: 3,
  pourquoi: 'Le ressenti de ton client à la fin d’un cycle, pour bien construire le suivant.',
  accueil: 'Un cycle se termine ! Ton avis m’aide à préparer la suite.',
  sections: [
    {
      titre: 'Ton bilan',
      questions: [
        { id: 'satisfaction', libelle: 'Satisfait(e) de ce programme ?', type: 'echelle', obligatoire: true, min: 1, max: 10, bas: 'Pas du tout', haut: 'Ravi(e)' },
        { id: 'difficulte', libelle: 'La difficulté était…', type: 'choix', obligatoire: true, options: ['Trop facile', 'Juste bien', 'Trop dure'] },
        { id: 'regularite', libelle: 'As-tu suivi les séances prévues ?', type: 'choix', options: ['Presque toutes', 'Plus de la moitié', 'Moins de la moitié'] },
        { id: 'progres', libelle: 'Où as-tu le plus progressé ?', type: 'texte' },
        { id: 'aime', libelle: 'Les exercices que tu as préférés', type: 'texte' },
        { id: 'change', libelle: 'Ce que tu changerais pour le prochain', type: 'long' },
      ],
    },
  ],
};

const CHECKIN: ModeleQuestionnaire = {
  id: 'check-in',
  titre: 'Check-in de la semaine',
  famille: 'suivi',
  emoji: '📅',
  duree: 2,
  pourquoi: 'Le point rapide de la semaine : énergie, sommeil, séances, moral.',
  accueil: 'Comment s’est passée ta semaine ? Deux minutes, et j’ajuste la suite.',
  sections: [
    {
      titre: 'Ta semaine',
      questions: [
        { id: 'note', libelle: 'Ta semaine en une note', type: 'echelle', obligatoire: true, min: 1, max: 10, bas: 'À oublier', haut: 'Excellente' },
        { id: 'energie', libelle: 'Ton énergie', type: 'echelle', min: 1, max: 5, bas: 'À plat', haut: 'En pleine forme' },
        { id: 'sommeil', libelle: 'Ton sommeil', type: 'echelle', min: 1, max: 5, bas: 'Très mauvais', haut: 'Très bon' },
        { id: 'seances', libelle: 'Tes séances', type: 'choix', options: ['Toutes faites', 'En partie', 'Aucune'] },
        { id: 'victoire', libelle: 'Ta petite victoire de la semaine', type: 'texte' },
        { id: 'besoin', libelle: 'Un besoin, une question pour moi ?', type: 'long' },
      ],
    },
  ],
};

const GROSSESSE: ModeleQuestionnaire = {
  id: 'grossesse',
  titre: 'Grossesse et sport',
  famille: 'sante',
  emoji: '🤰',
  duree: 3,
  pourquoi: 'Le terme, l’avis médical et les signaux à surveiller pour une cliente enceinte.',
  accueil: 'Bouger pendant la grossesse fait du bien. Ces questions m’aident à le faire en toute sécurité.',
  sections: [
    {
      titre: 'Ta grossesse',
      questions: [
        { id: 'semaines', libelle: 'De combien de semaines es-tu enceinte ?', type: 'nombre', unite: 'semaines', obligatoire: true },
        { id: 'accord', libelle: 'Ton médecin ou ta sage-femme est-il d’accord pour que tu fasses du sport ?', type: 'choix', obligatoire: true, options: ['Oui', 'Pas encore demandé', 'Non'], alerteSi: 'Non' },
        { id: 'multiple', libelle: 'Attends-tu des jumeaux ou plus ?', type: 'ouiNon' },
        { id: 'complication', libelle: 'Y a-t-il une complication suivie (tension, diabète, placenta…) ?', type: 'ouiNon', obligatoire: true, alerteSi: 'Oui' },
      ],
    },
    {
      titre: 'Ce que tu ressens',
      intro: 'Si l’un de ces signes apparaît pendant l’effort, on s’arrête et tu appelles ta sage-femme.',
      questions: [
        { id: 'signes', libelle: 'As-tu déjà ressenti pendant un effort…', type: 'choixMultiple', options: ['Aucun de ces signes', 'Saignements', 'Vertiges', 'Maux de tête', 'Douleur au ventre', 'Contractions', 'Essoufflement anormal'], alerteSi: 'Saignements' },
        { id: 'activite', libelle: 'Quelle activité faisais-tu avant ta grossesse ?', type: 'texte' },
        { id: 'envie', libelle: 'Qu’aimerais-tu travailler ?', type: 'choixMultiple', options: ['Rester en forme', 'Le dos', 'Le périnée', 'La respiration', 'Préparer l’après'] },
      ],
    },
  ],
};

const FATIGUE: ModeleQuestionnaire = {
  id: 'fatigue',
  titre: 'Fatigue et récupération',
  famille: 'suivi',
  emoji: '🔋',
  duree: 1,
  pourquoi: 'L’indice de Hooper : sommeil, stress, fatigue et courbatures notés de 1 à 7. Au-dessus de 20, on allège la séance.',
  accueil: 'Quatre notes de 1 à 7 pour savoir comment tu récupères. 1, c’est très bien ; 7, c’est très mauvais.',
  sections: [
    {
      titre: 'Ce matin',
      questions: [
        { id: 'sommeil', libelle: 'Qualité de ton sommeil', type: 'echelle', obligatoire: true, min: 1, max: 7, bas: 'Excellente', haut: 'Très mauvaise' },
        { id: 'stress', libelle: 'Ton niveau de stress', type: 'echelle', obligatoire: true, min: 1, max: 7, bas: 'Très bas', haut: 'Très élevé' },
        { id: 'fatigue', libelle: 'Ta fatigue', type: 'echelle', obligatoire: true, min: 1, max: 7, bas: 'Aucune', haut: 'Épuisé(e)' },
        { id: 'courbatures', libelle: 'Tes courbatures', type: 'echelle', obligatoire: true, min: 1, max: 7, bas: 'Aucune', haut: 'Très fortes' },
      ],
    },
  ],
  score: (r) => {
    const v = ['sommeil', 'stress', 'fatigue', 'courbatures'].map((k) => nombreDe(r, k));
    if (v.some((x) => x === undefined)) return undefined;
    const total = (v as number[]).reduce((a, b) => a + b, 0);
    return { valeur: total, sur: 28, libelle: total <= 12 ? 'Bien récupéré : séance normale' : total <= 19 ? 'Récupération moyenne : rester attentif' : 'Fatigue élevée : alléger la séance', niveau: total <= 12 ? 'bon' : total <= 19 ? 'moyen' : 'surveiller' };
  },
};

export const QUESTIONNAIRES_SUIVI: ModeleQuestionnaire[] = [
  BIENVENUE,
  SANTE,
  APTITUDE,
  BLESSURES,
  GROSSESSE,
  ALIMENTATION,
  ENTRAINEMENT,
  ACTIVITE,
  MOTIVATION_COURTE,
  MOTIVATION_COMPLETE,
  CHECKIN,
  FATIGUE,
  FIN_PROGRAMME,
];

export const modeleQuestionnaire = (id: string) => QUESTIONNAIRES_SUIVI.find((m) => m.id === id);

// --- Règles -------------------------------------------------------------------------------------------------------

export function questionVisible(q: QuestionSuivi, r: Reponses): boolean {
  if (!q.si) return true;
  const v = r[q.si.question];
  return v === q.si.vaut || lireChoixSuivi(v).includes(q.si.vaut);
}

export const questionsVisibles = (s: SectionSuivi, r: Reponses) => s.questions.filter((q) => questionVisible(q, r));

/** Ce qui manque dans une page : les questions obligatoires visibles sans réponse. */
export function manquantes(s: SectionSuivi, r: Reponses): string[] {
  return questionsVisibles(s, r)
    .filter((q) => q.obligatoire && !(r[q.id] ?? '').trim())
    .map((q) => q.id);
}

/** Ne garde que les réponses aux questions visibles, sans espaces superflus. */
export function nettoyer(m: ModeleQuestionnaire, r: Reponses): Reponses {
  const visibles = new Set(m.sections.flatMap((s) => questionsVisibles(s, r)).map((q) => q.id));
  return Object.fromEntries(
    Object.entries(r)
      .map(([k, v]) => [k, v.trim()] as const)
      .filter(([k, v]) => v && visibles.has(k)),
  );
}

/** Part des questions visibles remplies, de 0 à 1. */
export function avancement(m: ModeleQuestionnaire, r: Reponses): number {
  const qs = m.sections.flatMap((s) => questionsVisibles(s, r));
  if (!qs.length) return 0;
  return qs.filter((q) => (r[q.id] ?? '').trim()).length / qs.length;
}

/** Les réponses qui demandent l'attention du coach (santé, douleur, signe d'alerte). */
export function alertes(m: ModeleQuestionnaire, r: Reponses): string[] {
  return m.sections
    .flatMap((s) => s.questions)
    .filter((q) => q.alerteSi && questionVisible(q, r) && (r[q.id] === q.alerteSi || lireChoixSuivi(r[q.id]).includes(q.alerteSi)))
    .map((q) => `${q.libelle} ${r[q.id]}`);
}

/** Une réponse lisible : « 7 / 10 », « 25 min ». */
export function valeurLisible(q: QuestionSuivi, v: string | undefined): string {
  if (!v) return '';
  if (q.type === 'echelle') return `${v} / ${q.max ?? 10}`;
  if (q.type === 'nombre' && q.unite) return `${v} ${q.unite}`;
  return v;
}

export function reponsesLisibles(m: ModeleQuestionnaire, r: Reponses) {
  return m.sections
    .map((s) => ({
      titre: s.titre,
      lignes: s.questions.filter((q) => questionVisible(q, r) && r[q.id]).map((q) => ({ id: q.id, libelle: q.libelle, valeur: valeurLisible(q, r[q.id]) })),
    }))
    .filter((s) => s.lignes.length);
}

// --- Envois -------------------------------------------------------------------------------------------------------

export type StatutQuestionnaire = 'envoye' | 'rempli';

export interface QuestionnaireClient {
  id: string;
  clientId: string;
  modele: string;
  statut: StatutQuestionnaire;
  reponses: Reponses;
  /** ISO. */
  envoyeLe: string;
  rempliLe?: string;
  /** Qui a rempli : le coach en séance, ou le client dans son appli. */
  rempliPar?: 'coach' | 'client';
}

export const titreQuestionnaire = (q: Pick<QuestionnaireClient, 'modele'>) => modeleQuestionnaire(q.modele)?.titre ?? 'Questionnaire';

/** À remplir par le client : les envoyés, le plus ancien d'abord. */
export const aRemplir = (liste: QuestionnaireClient[]) =>
  liste.filter((q) => q.statut === 'envoye' && modeleQuestionnaire(q.modele)).sort((a, b) => a.envoyeLe.localeCompare(b.envoyeLe));

/** Déjà envoyé et pas encore rempli : on ne le renvoie pas une seconde fois. */
export const dejaEnAttente = (liste: QuestionnaireClient[], modele: string) => liste.some((q) => q.modele === modele && q.statut === 'envoye');

// --- Envois automatiques ---------------------------------------------------------------------------------------

export type QuandAuto = 'arrivee' | 'semaine' | 'quinzaine' | 'mois';

/** Un questionnaire qui part tout seul : à l'arrivée d'un client, ou à intervalle régulier, le jour choisi. */
export interface RegleAuto {
  modele: string;
  quand: QuandAuto;
  /** 1 = lundi … 7 = dimanche (semaine, quinzaine) ; 1 à 28 (mois). Sans objet à l'arrivée. */
  jour: number;
  actif: boolean;
}

export const QUAND_AUTO: { id: QuandAuto; libelle: string }[] = [
  { id: 'arrivee', libelle: 'À l’arrivée' },
  { id: 'semaine', libelle: 'Chaque semaine' },
  { id: 'quinzaine', libelle: 'Toutes les 2 semaines' },
  { id: 'mois', libelle: 'Chaque mois' },
];

export const JOURS_SEMAINE = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'];

/** Le réglage conseillé au départ : l'accueil et la santé à l'arrivée, un point chaque semaine, la motivation chaque mois. */
export const REGLES_CONSEILLEES: RegleAuto[] = [
  { modele: 'bienvenue', quand: 'arrivee', jour: 1, actif: true },
  { modele: 'sante', quand: 'arrivee', jour: 1, actif: true },
  { modele: 'check-in', quand: 'semaine', jour: 7, actif: true },
  { modele: 'fatigue', quand: 'semaine', jour: 1, actif: true },
  { modele: 'motivation-courte', quand: 'mois', jour: 1, actif: true },
];

/** « Chaque semaine, le dimanche » ; « Chaque mois, le 1er ». */
export function quandLisible(r: Pick<RegleAuto, 'quand' | 'jour'>): string {
  if (r.quand === 'arrivee') return 'À l’arrivée de chaque nouveau client';
  if (r.quand === 'mois') return `Chaque mois, le ${r.jour === 1 ? '1er' : r.jour}`;
  const j = JOURS_SEMAINE[(r.jour - 1) % 7] ?? 'lundi';
  return r.quand === 'semaine' ? `Chaque semaine, le ${j}` : `Toutes les 2 semaines, le ${j}`;
}

/** Un jour valide pour la fréquence : un jour de semaine (1-7) ou un jour du mois (1-28). */
export function jourValide(quand: QuandAuto, jour: number): number {
  const max = quand === 'mois' ? 28 : 7;
  return Math.min(max, Math.max(1, Math.round(jour) || 1));
}
