// Cardio : endurance, VMA, VO2max et récupération du cœur.
import { vmaDepuisCourse } from '../allures';
import { arrondir, niveauVo2, num, seuils, type ProfilTest, type ProtocoleTest, type Resultat } from './types';

/** La VMA mène à la VO2max : VO2max ≈ 3,5 × VMA (km/h). */
const depuisVma = (vma: number, p: ProfilTest): Resultat[] => {
  const vo2 = vma * 3.5;
  return [
    { libelle: 'VMA', valeur: arrondir(vma), unite: 'km/h', principal: true, ...niveauVo2(vo2, p) },
    { libelle: 'VO2max estimée', valeur: arrondir(vo2), unite: 'ml/kg/min', ...niveauVo2(vo2, p) },
  ];
};

const vitessePalier = (depart: number, gain: number, paliers: number) => depart + gain * (paliers - 1);

const navette = (id: string, nom: string, enfant: boolean): ProtocoleTest => ({
  id,
  nom,
  famille: 'cardio',
  objectif: enfant
    ? 'Estimer la VMA et la VO2max d’un enfant ou d’un ado avec des allers-retours de 20 m de plus en plus rapides.'
    : 'Estimer la VMA et la VO2max avec des allers-retours de 20 m, de plus en plus rapides, jusqu’à ne plus pouvoir suivre les bips.',
  duree: 15,
  niveau: enfant ? 'enfant' : 'tous',
  materiel: ['Un couloir plat de 20 m', 'Des plots', 'Les bips (intégrés à la fiche)'],
  deroule: [
    'Pose deux lignes à 20 m l’une de l’autre.',
    'Ton client part au premier bip et doit atteindre l’autre ligne au bip suivant, puis revenir.',
    'La vitesse augmente de 0,5 km/h chaque minute : c’est un nouveau palier.',
    'Le test s’arrête quand il rate la ligne deux fois de suite.',
    'Note le dernier palier terminé.',
  ],
  conseils: ['Faire 10 minutes d’échauffement avant.', 'Demander de toucher la ligne avec le pied, pas de tourner avant.'],
  securite: ['Arrêter en cas de douleur dans la poitrine, de vertige ou de malaise.'],
  champs: [{ id: 'palier', libelle: 'Dernier palier terminé', unite: 'palier', min: 1, max: 21 }],
  besoin: enfant ? ['age'] : [],
  bips: { depart: 8.5, gain: 0.5, palier: 60, navette: 20 },
  mieux: 'haut',
  source: 'Léger et coll., 1988',
  calcul: (v, p) => {
    const palier = num(v, 'palier');
    if (palier === undefined) return [];
    const vitesse = vitessePalier(8.5, 0.5, palier);
    const age = p.age ?? 30;
    const vo2 = age < 19 ? 31.025 + 3.238 * vitesse - 3.248 * age + 0.1536 * age * vitesse : -24.4 + 6 * vitesse;
    return [
      { libelle: 'Vitesse atteinte', valeur: arrondir(vitesse), unite: 'km/h', principal: true, ...niveauVo2(vo2, p) },
      { libelle: 'VO2max estimée', valeur: arrondir(vo2), unite: 'ml/kg/min', ...niveauVo2(vo2, p) },
    ];
  },
});

export const CARDIO: ProtocoleTest[] = [
  navette('leger-navette', 'Test navette de Léger (20 m)', false),
  navette('leger-navette-enfant', 'Test navette de Léger · enfants', true),
  {
    id: 'vameval',
    nom: 'VAMEVAL',
    famille: 'cardio',
    objectif: 'Trouver la VMA sur piste : courir à une vitesse qui augmente toutes les minutes, guidé par les bips.',
    duree: 20,
    niveau: 'tous',
    materiel: ['Une piste ou un terrain plat', 'Des plots tous les 20 m', 'Les bips (intégrés à la fiche)'],
    deroule: [
      'Pose un plot tous les 20 m autour de la piste.',
      'Au départ, la vitesse est de 8 km/h ; elle augmente de 0,5 km/h chaque minute.',
      'À chaque bip, ton client doit passer à hauteur d’un plot.',
      'Le test s’arrête quand il a deux plots de retard.',
      'La VMA est la vitesse du dernier palier terminé.',
    ],
    conseils: ['Courir à côté au début aide à trouver le rythme.'],
    securite: ['Arrêter en cas de douleur dans la poitrine, de vertige ou de malaise.'],
    champs: [{ id: 'palier', libelle: 'Dernier palier terminé', unite: 'palier', min: 1, max: 25 }],
    bips: { depart: 8, gain: 0.5, palier: 60, navette: 20 },
    mieux: 'haut',
    source: 'Cazorla et Léger, 1993',
    calcul: (v, p) => {
      const palier = num(v, 'palier');
      return palier === undefined ? [] : depuisVma(vitessePalier(8, 0.5, palier), p);
    },
  },
  {
    id: 'test-30-15',
    nom: 'Test 30-15 IFT',
    famille: 'cardio',
    objectif: 'Mesurer la vitesse en course intermittente (30 s d’effort, 15 s de récupération), très utile pour les sports collectifs.',
    duree: 25,
    niveau: 'sportif',
    materiel: ['Un terrain de 40 m', 'Des plots à 0, 20 et 40 m, et une zone de 3 m à chaque bout', 'Les bips (intégrés à la fiche)'],
    deroule: [
      'Ton client fait des allers-retours sur 40 m pendant 30 secondes, au rythme des bips.',
      'Puis il marche 15 secondes jusqu’à la ligne la plus proche.',
      'Chaque nouveau palier va 0,5 km/h plus vite, en partant de 8 km/h.',
      'Le test s’arrête quand il ne tient plus le rythme trois fois de suite.',
      'Note la vitesse du dernier palier terminé.',
    ],
    conseils: ['Bien expliquer la récupération de 15 s : elle fait partie du test.'],
    champs: [{ id: 'vitesse', libelle: 'Vitesse du dernier palier', unite: 'km/h', min: 8, max: 25 }],
    besoin: ['sexe', 'age', 'poids'],
    bips: { depart: 8, gain: 0.5, palier: 45, navette: 40, fractionne: { effort: 30, repos: 15 } },
    mieux: 'haut',
    source: 'Buchheit, 2008',
    calcul: (v, p) => {
      const vift = num(v, 'vitesse');
      if (vift === undefined) return [];
      const g = p.sexe === 'femme' ? 2 : 1;
      const a = p.age ?? 30;
      const poids = p.poids ?? 70;
      const vo2 = 28.3 - 2.15 * g - 0.741 * a - 0.0357 * poids + 0.0586 * a * vift + 1.03 * vift;
      return [
        { libelle: 'VIFT', valeur: arrondir(vift), unite: 'km/h', principal: true, ...niveauVo2(vo2, p) },
        { libelle: 'VO2max estimée', valeur: arrondir(vo2), unite: 'ml/kg/min', ...niveauVo2(vo2, p) },
        { libelle: 'VMA estimée (≈ 85 % de la VIFT)', valeur: arrondir(vift * 0.85), unite: 'km/h' },
      ];
    },
  },
  {
    id: 'test-45-15',
    nom: 'Test VMA 45-15',
    famille: 'cardio',
    objectif: 'Estimer la VMA en courant 45 s, puis en récupérant 15 s, à des vitesses de plus en plus élevées.',
    duree: 20,
    niveau: 'confirmé',
    materiel: ['Une piste', 'Des plots pour marquer les distances de chaque palier', 'Les bips (intégrés à la fiche)'],
    deroule: [
      'Ton client court 45 secondes pour atteindre le plot du palier.',
      'Il récupère 15 secondes en marchant.',
      'À chaque palier, le plot recule : la vitesse augmente de 0,5 km/h.',
      'Le test s’arrête quand il n’atteint plus le plot à temps.',
      'Note la vitesse du dernier palier réussi.',
    ],
    champs: [{ id: 'vitesse', libelle: 'Vitesse du dernier palier réussi', unite: 'km/h', min: 8, max: 25 }],
    bips: { depart: 8, gain: 0.5, palier: 60, fractionne: { effort: 45, repos: 15 } },
    mieux: 'haut',
    source: 'Gacon',
    calcul: (v, p) => {
      const x = num(v, 'vitesse');
      return x === undefined ? [] : depuisVma(x * 0.95, p);
    },
  },
  {
    id: 'cooper',
    nom: 'Test de Cooper (12 min)',
    famille: 'cardio',
    objectif: 'Courir la plus grande distance possible en 12 minutes pour estimer la VO2max.',
    duree: 20,
    niveau: 'tous',
    materiel: ['Une piste ou un parcours mesuré', 'Le chrono (intégré à la fiche)'],
    deroule: ['Échauffement de 10 minutes.', 'Au top, ton client court 12 minutes le plus loin possible.', 'Il peut marcher s’il le faut.', 'Note la distance parcourue au coup de sifflet final.'],
    conseils: ['Annoncer le temps restant toutes les 3 minutes aide à gérer l’effort.'],
    securite: ['Déconseillé à une personne sédentaire sans avis médical.'],
    champs: [{ id: 'distance', libelle: 'Distance parcourue', unite: 'm', min: 500, max: 5000 }],
    chrono: { type: 'rebours', secondes: 720 },
    mieux: 'haut',
    source: 'Cooper, 1968',
    calcul: (v, p) => {
      const d = num(v, 'distance');
      if (d === undefined) return [];
      const vo2 = (d - 504.9) / 44.73;
      return [
        { libelle: 'VO2max estimée', valeur: arrondir(vo2), unite: 'ml/kg/min', principal: true, ...niveauVo2(vo2, p) },
        { libelle: 'Vitesse moyenne', valeur: arrondir(d / 200), unite: 'km/h' },
      ];
    },
  },
  {
    id: 'demi-cooper',
    nom: 'Demi-Cooper (6 min)',
    famille: 'cardio',
    objectif: 'Courir le plus loin possible en 6 minutes : la vitesse moyenne donne une bonne estimation de la VMA.',
    duree: 15,
    niveau: 'tous',
    materiel: ['Une piste ou un parcours mesuré', 'Le chrono (intégré à la fiche)'],
    deroule: ['Échauffement de 10 minutes.', 'Au top, ton client court 6 minutes le plus loin possible, à allure régulière.', 'Note la distance parcourue.'],
    champs: [{ id: 'distance', libelle: 'Distance parcourue', unite: 'm', min: 400, max: 2500 }],
    chrono: { type: 'rebours', secondes: 360 },
    mieux: 'haut',
    calcul: (v, p) => {
      const d = num(v, 'distance');
      return d === undefined ? [] : depuisVma(d / 100, p);
    },
  },
  {
    id: 'chrono-course',
    nom: 'Chrono d’une course récente',
    famille: 'cardio',
    objectif: 'Estimer la VMA sans test, à partir du temps d’une course récente courue à fond (5 km, 10 km, semi…).',
    duree: 2,
    niveau: 'tous',
    materiel: ['Le temps officiel ou celui de la montre', 'Une course de moins de 2 mois, sur route plate'],
    deroule: [
      'Demande à ton client le temps d’une course récente, faite à fond.',
      'Note la distance exacte en mètres (5 000, 10 000, 21 097 pour un semi, 42 195 pour un marathon).',
      'Note le temps, par exemple « 52:30 » ou « 1:48:00 ».',
    ],
    conseils: [
      'Plus la course est courte (5 à 10 km), plus l’estimation est juste.',
      'Une course en côte, par forte chaleur ou faite sans forcer donne une VMA trop basse.',
      'Un vrai test de VMA (VAMEVAL, 45-15, demi-Cooper) reste plus précis.',
    ],
    champs: [
      { id: 'distance', libelle: 'Distance', unite: 'm', min: 1000, max: 42195, aide: '5000 pour un 5 km, 21097 pour un semi' },
      { id: 'temps', libelle: 'Temps', type: 'temps', unite: 's', min: 180, max: 25200 },
    ],
    mieux: 'haut',
    source: 'Part de la VMA tenue selon la durée de l’effort : repères d’entraîneurs',
    calcul: (v, p) => {
      const d = num(v, 'distance');
      const t = num(v, 'temps');
      if (d === undefined || t === undefined) return [];
      const vma = vmaDepuisCourse(d, t);
      const moyenne = { libelle: 'Vitesse moyenne', valeur: arrondir((d / t) * 3.6), unite: 'km/h' };
      return vma === undefined ? [moyenne] : [...depuisVma(vma, p).map((r) => (r.libelle === 'VMA' ? { ...r, libelle: 'VMA estimée' } : r)), moyenne];
    },
  },
  {
    id: 'temps-limite-vma',
    nom: 'Temps limite à VMA',
    famille: 'cardio',
    objectif: 'Mesurer combien de temps ton client tient à sa VMA : utile pour régler les fractionnés.',
    duree: 15,
    niveau: 'sportif',
    materiel: ['Une piste avec des plots', 'La VMA déjà mesurée', 'Le chrono (intégré à la fiche)'],
    deroule: ['Échauffement de 15 minutes.', 'Ton client court à sa VMA, guidé par un plot tous les 50 m.', 'Arrête le chrono quand il ne tient plus l’allure.'],
    champs: [{ id: 'temps', libelle: 'Temps tenu', type: 'temps', unite: 's', min: 60, max: 900 }],
    chrono: { type: 'libre' },
    mieux: 'haut',
    calcul: (v) => {
      const t = num(v, 'temps');
      return t === undefined ? [] : [{ libelle: 'Temps tenu à VMA', valeur: t, unite: 's', principal: true, niveau: seuils(t, [180, 300, 420]), repere: 'La plupart des gens tiennent entre 4 et 8 minutes à leur VMA.' }];
    },
  },
  {
    id: 'marche-6-min',
    nom: 'Test de marche de 6 minutes',
    famille: 'cardio',
    objectif: 'Mesurer la distance marchée en 6 minutes : l’endurance au quotidien, idéal pour les seniors et la reprise.',
    duree: 10,
    niveau: 'senior',
    materiel: ['Un couloir de 30 m', 'Deux plots', 'Une chaise pour se reposer', 'Le chrono (intégré à la fiche)'],
    deroule: ['Ton client marche le plus vite possible entre les deux plots, sans courir.', 'Il peut ralentir ou s’arrêter, le chrono continue.', 'Encourage-le à chaque minute avec des phrases neutres.', 'Note la distance totale.'],
    securite: ['Arrêter en cas de douleur dans la poitrine, d’essoufflement important ou de vertige.'],
    champs: [{ id: 'distance', libelle: 'Distance marchée', unite: 'm', min: 50, max: 1000 }],
    besoin: ['sexe', 'age', 'poids', 'taille'],
    chrono: { type: 'rebours', secondes: 360 },
    mieux: 'haut',
    source: 'ATS 2002 ; normes d’Enright et Sherrill, 1998',
    calcul: (v, p) => {
      const d = num(v, 'distance');
      if (d === undefined) return [];
      const r: Resultat[] = [{ libelle: 'Distance', valeur: d, unite: 'm', principal: true, decimales: 0 }];
      if (p.age && p.poids && p.taille) {
        const attendu = p.sexe === 'femme' ? 2.11 * p.taille - 2.29 * p.poids - 5.78 * p.age + 667 : 7.57 * p.taille - 5.02 * p.age - 1.76 * p.poids - 309;
        const pct = (d / attendu) * 100;
        r[0] = { ...r[0], niveau: seuils(pct, [80, 95, 110]), repere: `${Math.round(pct)} % de la distance attendue pour son âge et sa taille.` };
        r.push({ libelle: 'Distance attendue', valeur: Math.round(attendu), unite: 'm', decimales: 0 });
      }
      return r;
    },
  },
  {
    id: 'marche-2-min-place',
    nom: '2 minutes de marche sur place',
    famille: 'cardio',
    objectif: 'Compter les montées de genou en 2 minutes : l’endurance des seniors, sans couloir.',
    duree: 5,
    niveau: 'senior',
    materiel: ['Un mur pour repérer la hauteur', 'Le chrono (intégré à la fiche)'],
    deroule: ['Marque sur le mur la hauteur à mi-chemin entre la rotule et la hanche.', 'Ton client marche sur place 2 minutes en montant le genou jusqu’à la marque.', 'Compte les montées du genou droit.'],
    champs: [{ id: 'pas', libelle: 'Montées du genou droit', unite: 'pas', min: 10, max: 200 }],
    chrono: { type: 'rebours', secondes: 120 },
    mieux: 'haut',
    source: 'Senior Fitness Test, Rikli et Jones',
    calcul: (v) => {
      const n = num(v, 'pas');
      return n === undefined ? [] : [{ libelle: 'Montées de genou', valeur: n, unite: 'pas', principal: true, decimales: 0, niveau: seuils(n, [65, 85, 105]), repere: 'Repère pour les 60-80 ans : entre 75 et 110.' }];
    },
  },
  {
    id: 'ruffier-dickson',
    nom: 'Ruffier-Dickson',
    famille: 'cardio',
    objectif: 'Voir comment le cœur réagit à 30 flexions, puis récupère : un indicateur simple de la forme cardio.',
    duree: 5,
    niveau: 'tous',
    materiel: ['Une montre ou un cardiofréquencemètre', 'Le chrono (intégré à la fiche)'],
    deroule: [
      'Ton client est allongé 5 minutes au calme : prends son pouls (P0).',
      'Il fait 30 flexions complètes en 45 secondes.',
      'Allongé tout de suite, prends son pouls sur 15 secondes et multiplie par 4 (P1).',
      'Reprends le pouls une minute plus tard (P2).',
    ],
    champs: [
      { id: 'p0', libelle: 'Pouls au repos (P0)', unite: 'bpm', min: 35, max: 120 },
      { id: 'p1', libelle: 'Pouls juste après (P1)', unite: 'bpm', min: 60, max: 220 },
      { id: 'p2', libelle: 'Pouls 1 min après (P2)', unite: 'bpm', min: 40, max: 200 },
    ],
    chrono: { type: 'rebours', secondes: 45 },
    mieux: 'bas',
    source: 'Ruffier, 1950 ; Dickson',
    calcul: (v) => {
      const [p0, p1, p2] = ['p0', 'p1', 'p2'].map((k) => num(v, k));
      if (p0 === undefined || p1 === undefined || p2 === undefined) return [];
      const ruffier = (p0 + p1 + p2 - 200) / 10;
      const dickson = (p1 - 70 + 2 * (p2 - p0)) / 10;
      const n = seuils(ruffier, [0, 5, 10], 'bas');
      return [
        { libelle: 'Indice de Ruffier', valeur: arrondir(ruffier), principal: true, niveau: n, repere: 'Moins de 5 : très bonne adaptation à l’effort ; plus de 10 : faible.' },
        { libelle: 'Indice de Dickson', valeur: arrondir(dickson), niveau: seuils(dickson, [0, 3, 6], 'bas') },
      ];
    },
  },
  {
    id: 'repos-tension',
    nom: 'Fréquence cardiaque et tension au repos',
    famille: 'cardio',
    objectif: 'Relever le pouls et la tension au calme, avant de commencer l’entraînement.',
    duree: 5,
    niveau: 'tous',
    materiel: ['Un tensiomètre au bras', 'Une chaise'],
    deroule: ['Ton client reste assis 5 minutes, dos appuyé, sans parler.', 'Mesure la tension et le pouls au bras.', 'Refais une mesure 1 minute après et garde la moyenne.'],
    securite: ['Tension au-dessus de 180/110 : pas d’effort intense, avis médical.'],
    champs: [
      { id: 'fc', libelle: 'Fréquence cardiaque', unite: 'bpm', min: 30, max: 140 },
      { id: 'sys', libelle: 'Tension systolique (le haut)', unite: 'mmHg', min: 70, max: 240 },
      { id: 'dia', libelle: 'Tension diastolique (le bas)', unite: 'mmHg', min: 40, max: 150 },
    ],
    mieux: 'bas',
    source: 'Repères de la Société européenne d’hypertension',
    calcul: (v) => {
      const fc = num(v, 'fc');
      const sys = num(v, 'sys');
      const dia = num(v, 'dia');
      const r: Resultat[] = [];
      if (sys !== undefined && dia !== undefined) {
        const haute = sys >= 140 || dia >= 90;
        const limite = sys >= 130 || dia >= 85;
        r.push({ libelle: 'Tension', valeur: sys, unite: `/ ${dia} mmHg`, decimales: 0, principal: true, niveau: haute ? 'alerte' : limite ? 'moyen' : 'bon', repere: haute ? 'Tension élevée : à faire vérifier par un médecin.' : limite ? 'Tension normale haute.' : 'Tension normale.' });
      }
      if (fc !== undefined) r.push({ libelle: 'Pouls au repos', valeur: fc, unite: 'bpm', decimales: 0, niveau: seuils(fc, [55, 65, 80], 'bas'), repere: 'Plus le pouls de repos est bas, plus le cœur est entraîné.' });
      return r;
    },
  },
  {
    id: 'karvonen',
    nom: 'Zones cardio (Karvonen)',
    famille: 'cardio',
    objectif: 'Calculer les zones de fréquence cardiaque d’entraînement à partir du pouls de repos et de l’âge.',
    duree: 2,
    niveau: 'tous',
    materiel: ['Le pouls au repos (le matin au réveil, idéalement)'],
    deroule: ['Relève le pouls au repos de ton client.', 'Si tu connais sa fréquence maximale mesurée, note-la ; sinon elle est estimée avec son âge.'],
    champs: [
      { id: 'repos', libelle: 'Pouls au repos', unite: 'bpm', min: 30, max: 120 },
      { id: 'max', libelle: 'Fréquence maximale mesurée', unite: 'bpm', min: 120, max: 230, facultatif: true },
    ],
    besoin: ['age'],
    mieux: 'haut',
    source: 'Karvonen, 1957 ; FC max de Tanaka, 2001',
    calcul: (v, p) => {
      const repos = num(v, 'repos');
      if (repos === undefined) return [];
      const max = num(v, 'max') ?? 208 - 0.7 * (p.age ?? 35);
      const z = (pct: number) => Math.round(repos + (max - repos) * pct);
      return [
        { libelle: 'FC max', valeur: Math.round(max), unite: 'bpm', decimales: 0, principal: true },
        { libelle: 'Zone 1 · récupération (50-60 %)', valeur: z(0.5), unite: `à ${z(0.6)} bpm`, decimales: 0 },
        { libelle: 'Zone 2 · endurance (60-70 %)', valeur: z(0.6), unite: `à ${z(0.7)} bpm`, decimales: 0 },
        { libelle: 'Zone 3 · tempo (70-80 %)', valeur: z(0.7), unite: `à ${z(0.8)} bpm`, decimales: 0 },
        { libelle: 'Zone 4 · seuil (80-90 %)', valeur: z(0.8), unite: `à ${z(0.9)} bpm`, decimales: 0 },
        { libelle: 'Zone 5 · maximum (90-100 %)', valeur: z(0.9), unite: `à ${Math.round(max)} bpm`, decimales: 0 },
      ];
    },
  },
  ...(['ir1', 'ir2', 'e1', 'e2'] as const).map((n): ProtocoleTest => {
    const recup = n.startsWith('ir');
    const niveau2 = n.endsWith('2');
    return {
      id: `yoyo-${n}`,
      nom: `Yo-Yo ${recup ? 'récupération intermittente' : 'endurance intermittente'} · niveau ${niveau2 ? 2 : 1}`,
      famille: 'cardio',
      objectif: recup
        ? 'Mesurer la capacité à répéter des efforts intenses avec peu de récupération, comme dans les sports collectifs.'
        : 'Mesurer l’endurance avec des allers-retours de 20 m entrecoupés de courtes pauses.',
      duree: 20,
      niveau: 'sportif',
      materiel: ['Un terrain de 25 m', 'Des plots à 0, 20 et 25 m (zone de récupération)', 'Les bips (intégrés à la fiche)'],
      deroule: [
        'Ton client fait un aller-retour de 2 × 20 m au rythme des bips.',
        `Puis il récupère ${recup ? '10' : '5'} secondes en trottinant dans la zone de 5 m.`,
        'La vitesse augmente régulièrement.',
        'Le test s’arrête au deuxième retard sur le bip.',
        'Note la distance totale parcourue.',
      ],
      champs: [{ id: 'distance', libelle: 'Distance totale', unite: 'm', min: 40, max: 5000 }],
      bips: { depart: niveau2 ? 13 : recup ? 10 : 8, gain: 0.5, palier: 60, navette: 20, fractionne: { effort: 0, repos: recup ? 10 : 5 } },
      mieux: 'haut',
      source: 'Bangsbo, 1994',
      calcul: (v, p) => {
        const d = num(v, 'distance');
        if (d === undefined) return [];
        const r: Resultat[] = [{ libelle: 'Distance', valeur: d, unite: 'm', decimales: 0, principal: true }];
        if (n === 'ir1' || n === 'ir2') {
          const vo2 = n === 'ir1' ? d * 0.0084 + 36.4 : d * 0.0136 + 45.3;
          r.push({ libelle: 'VO2max estimée', valeur: arrondir(vo2), unite: 'ml/kg/min', ...niveauVo2(vo2, p) });
          r[0] = { ...r[0], ...niveauVo2(vo2, p) };
        }
        return r;
      },
    };
  }),
  {
    id: 'harvard-step',
    nom: 'Step test de Harvard',
    famille: 'cardio',
    objectif: 'Monter et descendre d’une marche pendant 5 minutes, puis voir à quelle vitesse le cœur récupère.',
    duree: 10,
    niveau: 'confirmé',
    materiel: ['Une marche ou un step de 45 cm (40 cm pour une femme)', 'Un métronome à 120 (intégré à la fiche)', 'Le chrono (intégré à la fiche)'],
    deroule: [
      'Ton client monte et descend de la marche 30 fois par minute pendant 5 minutes.',
      'Il s’assoit tout de suite après.',
      'Compte les battements de 1 min à 1 min 30, de 2 min à 2 min 30 et de 3 min à 3 min 30.',
      'S’il s’arrête avant la fin, note la durée tenue.',
    ],
    champs: [
      { id: 'duree', libelle: 'Durée tenue', type: 'temps', unite: 's', min: 30, max: 300 },
      { id: 'b1', libelle: 'Battements de 1:00 à 1:30', unite: 'batt.', min: 20, max: 120 },
      { id: 'b2', libelle: 'Battements de 2:00 à 2:30', unite: 'batt.', min: 20, max: 120 },
      { id: 'b3', libelle: 'Battements de 3:00 à 3:30', unite: 'batt.', min: 20, max: 120 },
    ],
    chrono: { type: 'rebours', secondes: 300 },
    metronome: 120,
    mieux: 'haut',
    source: 'Brouha, 1943',
    calcul: (v) => {
      const [t, b1, b2, b3] = ['duree', 'b1', 'b2', 'b3'].map((k) => num(v, k));
      if (t === undefined || b1 === undefined || b2 === undefined || b3 === undefined) return [];
      const ind = (t * 100) / (2 * (b1 + b2 + b3));
      return [{ libelle: 'Indice de forme', valeur: arrondir(ind), principal: true, niveau: seuils(ind, [55, 65, 80]), repere: 'Au-dessus de 80 : bonne forme ; sous 55 : faible.' }];
    },
  },
  {
    id: 'step-queens',
    nom: 'Step test du Queens College',
    famille: 'cardio',
    objectif: 'Estimer la VO2max avec 3 minutes de montées sur une marche de 41 cm.',
    duree: 6,
    niveau: 'tous',
    materiel: ['Une marche de 41 cm', 'Un métronome (intégré à la fiche)', 'Une montre'],
    deroule: ['Ton client monte et descend de la marche pendant 3 minutes, un pas à chaque bip (88 bips par minute pour un homme ; règle le métronome à 96 pour une femme).', 'Dès l’arrêt, il reste debout : compte son pouls de la 5e à la 20e seconde.', 'Multiplie par 4 pour avoir le pouls par minute.'],
    champs: [{ id: 'fc', libelle: 'Pouls de récupération', unite: 'bpm', min: 60, max: 220 }],
    besoin: ['sexe'],
    chrono: { type: 'rebours', secondes: 180 },
    metronome: 88,
    mieux: 'bas',
    source: 'McArdle, 1972',
    calcul: (v, p) => {
      const fc = num(v, 'fc');
      if (fc === undefined) return [];
      const vo2 = p.sexe === 'femme' ? 65.81 - 0.1847 * fc : 111.33 - 0.42 * fc;
      return [{ libelle: 'VO2max estimée', valeur: arrondir(vo2), unite: 'ml/kg/min', principal: true, ...niveauVo2(vo2, p) }];
    },
  },
  {
    id: 'step-ymca',
    nom: 'Step test YMCA',
    famille: 'cardio',
    objectif: 'Évaluer la récupération du cœur après 3 minutes de montées sur une marche de 30 cm.',
    duree: 5,
    niveau: 'tous',
    materiel: ['Une marche de 30 cm', 'Un métronome à 96 (intégré à la fiche)', 'Une montre'],
    deroule: ['Ton client monte et descend de la marche 24 fois par minute pendant 3 minutes.', 'Il s’assoit tout de suite.', 'Compte son pouls pendant 1 minute complète.'],
    champs: [{ id: 'fc', libelle: 'Pouls sur la minute qui suit', unite: 'bpm', min: 50, max: 200 }],
    chrono: { type: 'rebours', secondes: 180 },
    metronome: 96,
    mieux: 'bas',
    source: 'YMCA',
    calcul: (v) => {
      const fc = num(v, 'fc');
      return fc === undefined ? [] : [{ libelle: 'Pouls de récupération', valeur: fc, unite: 'bpm', decimales: 0, principal: true, niveau: seuils(fc, [85, 100, 115], 'bas'), repere: 'Plus le pouls redescend vite, meilleure est la forme.' }];
    },
  },
  {
    id: 'bruce',
    nom: 'Protocole de Bruce (tapis)',
    famille: 'cardio',
    objectif: 'Estimer la VO2max sur tapis : la vitesse et la pente augmentent toutes les 3 minutes.',
    duree: 20,
    niveau: 'confirmé',
    materiel: ['Un tapis de course inclinable', 'Un cardiofréquencemètre', 'Le chrono (intégré à la fiche)'],
    deroule: ['Palier 1 : 2,7 km/h à 10 % de pente.', 'Toutes les 3 minutes, la vitesse et la pente augmentent (+2 % de pente par palier).', 'Le test s’arrête à l’épuisement : note le temps total.'],
    securite: ['Test maximal : à réserver aux personnes en bonne santé ou avec un avis médical.'],
    champs: [{ id: 'temps', libelle: 'Temps total', type: 'temps', unite: 's', min: 60, max: 1500 }],
    besoin: ['sexe'],
    chrono: { type: 'libre' },
    mieux: 'haut',
    source: 'Bruce, 1973 ; Foster, 1984',
    calcul: (v, p) => {
      const s = num(v, 'temps');
      if (s === undefined) return [];
      const t = s / 60;
      const vo2 = p.sexe === 'femme' ? 4.38 * t - 3.9 : 14.76 - 1.379 * t + 0.451 * t * t - 0.012 * t * t * t;
      return [{ libelle: 'VO2max estimée', valeur: arrondir(vo2), unite: 'ml/kg/min', principal: true, ...niveauVo2(vo2, p) }];
    },
  },
  {
    id: 'balke',
    nom: 'Protocole de Balke (tapis)',
    famille: 'cardio',
    objectif: 'Estimer la VO2max en marchant sur tapis à vitesse fixe, avec une pente qui monte chaque minute.',
    duree: 20,
    niveau: 'tous',
    materiel: ['Un tapis de course inclinable', 'Le chrono (intégré à la fiche)'],
    deroule: ['Ton client marche à 5,3 km/h, pente à 0 %.', 'Chaque minute, la pente augmente de 1 %.', 'Arrête quand il ne peut plus suivre : note le temps total.'],
    champs: [{ id: 'temps', libelle: 'Temps total', type: 'temps', unite: 's', min: 60, max: 2400 }],
    besoin: ['sexe'],
    chrono: { type: 'libre' },
    mieux: 'haut',
    source: 'Balke et Ware, 1959 ; Pollock, 1976',
    calcul: (v, p) => {
      const s = num(v, 'temps');
      if (s === undefined) return [];
      const t = s / 60;
      const vo2 = p.sexe === 'femme' ? 1.38 * t + 5.22 : 1.444 * t + 14.99;
      return [{ libelle: 'VO2max estimée', valeur: arrondir(vo2), unite: 'ml/kg/min', principal: true, ...niveauVo2(vo2, p) }];
    },
  },
  {
    id: 'ebbeling',
    nom: 'Marche sur tapis d’Ebbeling',
    famille: 'cardio',
    objectif: 'Estimer la VO2max sans effort maximal : 4 minutes de marche rapide en pente.',
    duree: 10,
    niveau: 'débutant',
    materiel: ['Un tapis de course inclinable', 'Un cardiofréquencemètre'],
    deroule: ['Échauffement de 4 minutes à 0 % de pente, à une allure de marche rapide (entre 3 et 7 km/h).', 'Monte la pente à 5 % et garde la même vitesse 4 minutes.', 'Note le pouls à la fin et la vitesse utilisée.'],
    champs: [
      { id: 'vitesse', libelle: 'Vitesse de marche', unite: 'km/h', min: 3, max: 7.5 },
      { id: 'fc', libelle: 'Pouls à la fin', unite: 'bpm', min: 70, max: 200 },
    ],
    besoin: ['sexe', 'age'],
    chrono: { type: 'rebours', secondes: 240 },
    mieux: 'haut',
    source: 'Ebbeling, 1991',
    calcul: (v, p) => {
      const kmh = num(v, 'vitesse');
      const fc = num(v, 'fc');
      if (kmh === undefined || fc === undefined) return [];
      const mph = kmh / 1.609;
      const a = p.age ?? 35;
      const vo2 = 15.1 + 21.8 * mph - 0.327 * fc - 0.263 * mph * a + 0.00504 * fc * a + 5.48 * (p.sexe === 'femme' ? 0 : 1);
      return [{ libelle: 'VO2max estimée', valeur: arrondir(vo2), unite: 'ml/kg/min', principal: true, ...niveauVo2(vo2, p) }];
    },
  },
  {
    id: 'bronco',
    nom: 'Test Bronco',
    famille: 'cardio',
    objectif: 'Enchaîner des navettes de 20, 40 et 60 m (5 séries, 1 200 m) le plus vite possible : un test de rugby.',
    duree: 8,
    niveau: 'sportif',
    materiel: ['Des plots à 0, 20, 40 et 60 m', 'Le chrono (intégré à la fiche)'],
    deroule: ['Une série : aller-retour à 20 m, puis à 40 m, puis à 60 m (240 m).', 'Ton client enchaîne 5 séries sans pause.', 'Note le temps total.'],
    champs: [{ id: 'temps', libelle: 'Temps total', type: 'temps', unite: 's', min: 180, max: 600 }],
    chrono: { type: 'libre' },
    mieux: 'bas',
    calcul: (v) => {
      const t = num(v, 'temps');
      return t === undefined ? [] : [{ libelle: 'Temps', valeur: t, unite: 's', decimales: 0, principal: true, niveau: seuils(t, [270, 300, 330], 'bas'), repere: 'Sous 4 min 30 : excellent niveau rugby.' }];
    },
  },
];
