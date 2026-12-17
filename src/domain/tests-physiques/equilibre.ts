// Équilibre : stabilité, proprioception, risque de chute, qualité du mouvement.
import { arrondir, asymetrie, num, seuils, type ProtocoleTest, type Resultat, type Valeurs } from './types';

const tempsCotes = (v: Valeurs, s: [number, number, number]): Resultat[] => {
  const g = num(v, 'tempsG');
  const d = num(v, 'tempsD');
  const r: Resultat[] = [];
  if (g !== undefined) r.push({ libelle: 'Jambe gauche', valeur: g, unite: 's', decimales: 0, principal: true, niveau: seuils(g, s) });
  if (d !== undefined) r.push({ libelle: 'Jambe droite', valeur: d, unite: 's', decimales: 0, principal: g === undefined, niveau: seuils(d, s) });
  const a = asymetrie(g, d);
  if (a) r.push(a);
  return r;
};

const FMS = [
  ['squat', 'Squat bras levés'],
  ['haies', 'Passage de haie'],
  ['fente', 'Fente en ligne'],
  ['epaules', 'Mobilité des épaules'],
  ['jambe', 'Élévation de jambe tendue'],
  ['pompe', 'Pompe de stabilité'],
  ['rotation', 'Stabilité en rotation'],
] as const;

export const EQUILIBRE: ProtocoleTest[] = [
  {
    id: 'unipodal',
    nom: 'Équilibre sur une jambe, yeux ouverts',
    famille: 'equilibre',
    objectif: 'Mesurer combien de temps ton client tient sur une jambe : simple, et très parlant après 50 ans.',
    duree: 5,
    niveau: 'tous',
    materiel: ['Le chrono (intégré à la fiche)'],
    deroule: ['Ton client est debout, mains sur les hanches, et lève un pied.', 'Le chrono s’arrête si le pied touche le sol, si les mains quittent les hanches, ou à 60 secondes.', 'Les deux jambes.'],
    securite: ['Reste à côté pour rattraper un déséquilibre.'],
    champs: [{ id: 'temps', libelle: 'Temps tenu', type: 'temps', unite: 's', min: 0, max: 60, cotes: true }],
    chrono: { type: 'libre' },
    mieux: 'haut',
    source: 'Springer, 2007',
    calcul: (v) => tempsCotes(v, [10, 30, 45]),
  },
  {
    id: 'unipodal-yeux-fermes',
    nom: 'Équilibre sur une jambe, yeux fermés',
    famille: 'equilibre',
    objectif: 'Le même test sans la vue : on mesure vraiment les capteurs du pied et de la cheville.',
    duree: 5,
    niveau: 'tous',
    materiel: ['Le chrono (intégré à la fiche)'],
    deroule: ['Ton client est debout, mains sur les hanches, lève un pied puis ferme les yeux.', 'Arrête si le pied touche le sol, si les yeux s’ouvrent ou à 30 secondes.', 'Les deux jambes.'],
    securite: ['Reste tout près : la perte d’équilibre est fréquente.'],
    champs: [{ id: 'temps', libelle: 'Temps tenu', type: 'temps', unite: 's', min: 0, max: 30, cotes: true }],
    chrono: { type: 'libre' },
    mieux: 'haut',
    source: 'Springer, 2007',
    calcul: (v) => tempsCotes(v, [4, 9, 15]),
  },
  {
    id: 'flamingo',
    nom: 'Test du flamant (Eurofit)',
    famille: 'equilibre',
    objectif: 'Compter les pertes d’équilibre en 1 minute sur une poutre étroite.',
    duree: 5,
    niveau: 'tous',
    materiel: ['Une poutre de 3 cm de large (ou une ligne au sol)', 'Le chrono (intégré à la fiche)'],
    deroule: ['Ton client se tient sur une jambe, l’autre pied tenu dans la main derrière lui.', 'Le chrono tourne 1 minute ; il s’arrête à chaque chute et repart quand il est reparti.', 'Compte les pertes d’équilibre.'],
    champs: [{ id: 'chutes', libelle: 'Pertes d’équilibre', unite: 'fois', min: 0, max: 30 }],
    chrono: { type: 'rebours', secondes: 60 },
    mieux: 'bas',
    source: 'Eurofit, 1988',
    calcul: (v) => {
      const n = num(v, 'chutes');
      return n === undefined ? [] : [{ libelle: 'Pertes d’équilibre', valeur: n, unite: 'fois', decimales: 0, principal: true, niveau: seuils(n, [2, 5, 10], 'bas') }];
    },
  },
  {
    id: 'y-balance',
    nom: 'Y-Balance (bas du corps)',
    famille: 'equilibre',
    objectif: 'Mesurer jusqu’où ton client va chercher dans 3 directions en tenant sur une jambe : un repère du risque de blessure.',
    duree: 15,
    niveau: 'tous',
    materiel: ['Trois bandes de scotch au sol en Y (ou un kit Y-Balance)', 'Un mètre ruban'],
    deroule: [
      'Ton client tient sur une jambe au centre du Y.',
      'Avec l’autre pied, il pousse le plus loin possible vers l’avant, puis en arrière à l’intérieur, puis en arrière à l’extérieur, sans poser le pied.',
      '3 essais par direction, garde le meilleur.',
      'Mesure aussi la longueur de jambe (de l’os du bassin à la malléole interne).',
    ],
    champs: [
      { id: 'jambe', libelle: 'Longueur de jambe', unite: 'cm', min: 50, max: 130 },
      { id: 'avant', libelle: 'Avant', unite: 'cm', min: 20, max: 120, cotes: true },
      { id: 'arriereInt', libelle: 'Arrière intérieur', unite: 'cm', min: 20, max: 150, cotes: true },
      { id: 'arriereExt', libelle: 'Arrière extérieur', unite: 'cm', min: 20, max: 150, cotes: true },
    ],
    mieux: 'haut',
    source: 'Plisky, 2006 et 2009',
    calcul: (v) => {
      const l = num(v, 'jambe');
      if (!l) return [];
      const r: Resultat[] = [];
      const composite = (c: 'G' | 'D') => {
        const a = num(v, `avant${c}`);
        const i = num(v, `arriereInt${c}`);
        const e = num(v, `arriereExt${c}`);
        return a === undefined || i === undefined || e === undefined ? undefined : ((a + i + e) / (3 * l)) * 100;
      };
      const g = composite('G');
      const d = composite('D');
      if (g !== undefined) r.push({ libelle: 'Score composite gauche', valeur: arrondir(g), unite: '%', principal: true, niveau: g >= 94 ? 'bon' : g >= 89 ? 'moyen' : 'alerte', repere: 'Sous 89 % : risque de blessure plus élevé.' });
      if (d !== undefined) r.push({ libelle: 'Score composite droit', valeur: arrondir(d), unite: '%', principal: g === undefined, niveau: d >= 94 ? 'bon' : d >= 89 ? 'moyen' : 'alerte' });
      const ag = num(v, 'avantG');
      const ad = num(v, 'avantD');
      if (ag !== undefined && ad !== undefined) r.push({ libelle: 'Écart vers l’avant', valeur: Math.abs(ag - ad), unite: 'cm', decimales: 0, niveau: Math.abs(ag - ad) < 4 ? 'bon' : 'alerte', repere: 'Plus de 4 cm d’écart : risque de blessure accru.' });
      return r;
    },
  },
  {
    id: 'tug',
    nom: 'Se lever et marcher (Timed Up and Go)',
    famille: 'equilibre',
    objectif: 'Chronométrer le fait de se lever, marcher 3 m, faire demi-tour et se rasseoir : le test de référence du risque de chute.',
    duree: 3,
    niveau: 'senior',
    materiel: ['Une chaise avec accoudoirs', 'Un plot à 3 m', 'Le chrono (intégré à la fiche)'],
    deroule: ['Ton client est assis, dos au dossier.', 'Au top, il se lève, marche à allure normale jusqu’au plot, fait le tour et revient s’asseoir.', 'Le chrono s’arrête quand son dos touche le dossier.'],
    champs: [{ id: 'temps', libelle: 'Temps', type: 'temps', unite: 's', min: 3, max: 90 }],
    chrono: { type: 'libre' },
    mieux: 'bas',
    source: 'Podsiadlo et Richardson, 1991',
    calcul: (v) => {
      const t = num(v, 'temps');
      return t === undefined ? [] : [{ libelle: 'Temps', valeur: arrondir(t), unite: 's', principal: true, niveau: t >= 13.5 ? 'alerte' : seuils(t, [8, 10, 13.5], 'bas'), repere: '13,5 secondes ou plus : risque de chute élevé.' }];
    },
  },
  {
    id: 'sppb',
    nom: 'Batterie SPPB',
    famille: 'equilibre',
    objectif: 'Évaluer l’autonomie d’un senior en 3 épreuves : équilibre, vitesse de marche, levers de chaise.',
    duree: 12,
    niveau: 'senior',
    materiel: ['Un couloir de 4 m', 'Une chaise', 'Le chrono (intégré à la fiche)'],
    deroule: [
      'Équilibre : pieds joints 10 s, puis semi-tandem 10 s, puis tandem (un pied devant l’autre) 10 s.',
      'Marche : 4 m à allure habituelle, chronométrée.',
      'Chaise : 5 levers bras croisés, chronométrés.',
    ],
    champs: [
      { id: 'equilibre', libelle: 'Équilibre', type: 'choix', options: ['Pieds joints raté', 'Pieds joints seulement', 'Semi-tandem tenu', 'Tandem 3 à 9 s', 'Tandem 10 s'] },
      { id: 'marche', libelle: 'Marche 4 m', type: 'temps', unite: 's', min: 1, max: 60 },
      { id: 'chaise', libelle: '5 levers de chaise', type: 'temps', unite: 's', min: 3, max: 90, aide: 'Laisse vide s’il n’y arrive pas.', facultatif: true },
    ],
    mieux: 'haut',
    source: 'Guralnik, 1994',
    calcul: (v) => {
      const o = ['Pieds joints raté', 'Pieds joints seulement', 'Semi-tandem tenu', 'Tandem 3 à 9 s', 'Tandem 10 s'];
      const e = o.indexOf(String(v.equilibre ?? ''));
      const m = num(v, 'marche');
      if (e < 0 || m === undefined) return [];
      const pe = [0, 1, 2, 3, 4][e];
      const pm = m < 4.82 ? 4 : m <= 6.2 ? 3 : m <= 8.7 ? 2 : 1;
      const c = num(v, 'chaise');
      const pc = c === undefined || c > 60 ? 0 : c <= 11.19 ? 4 : c <= 13.69 ? 3 : c <= 16.69 ? 2 : 1;
      const total = pe + pm + pc;
      return [
        { libelle: 'Score SPPB', valeur: total, unite: '/ 12', decimales: 0, principal: true, niveau: total >= 10 ? 'bon' : total >= 7 ? 'moyen' : 'alerte', repere: '10 à 12 : autonome ; sous 7, fragilité à prendre en charge.' },
        { libelle: 'Équilibre', valeur: pe, unite: '/ 4', decimales: 0 },
        { libelle: 'Marche', valeur: pm, unite: '/ 4', decimales: 0 },
        { libelle: 'Chaise', valeur: pc, unite: '/ 4', decimales: 0 },
        { libelle: 'Vitesse de marche', valeur: arrondir(4 / m, 2), unite: 'm/s', decimales: 2 },
      ];
    },
  },
  {
    id: 'vitesse-marche',
    nom: 'Vitesse de marche (4 m)',
    famille: 'equilibre',
    objectif: 'Mesurer la vitesse de marche habituelle : un indicateur de la santé générale.',
    duree: 3,
    niveau: 'senior',
    materiel: ['Un couloir avec 1 m d’élan, 4 m mesurés et 1 m pour ralentir', 'Le chrono (intégré à la fiche)'],
    deroule: ['Ton client marche à son allure habituelle.', 'Chronomètre les 4 m du milieu.', '2 essais, garde le meilleur.'],
    champs: [{ id: 'temps', libelle: 'Temps sur 4 m', type: 'temps', unite: 's', min: 1, max: 60 }],
    chrono: { type: 'libre' },
    mieux: 'haut',
    calcul: (v) => {
      const t = num(v, 'temps');
      if (!t) return [];
      const vit = 4 / t;
      return [{ libelle: 'Vitesse', valeur: arrondir(vit, 2), unite: 'm/s', decimales: 2, principal: true, niveau: vit < 0.8 ? 'alerte' : seuils(vit, [0.8, 1, 1.3]), repere: 'Sous 0,8 m/s : fragilité ; au-dessus de 1 m/s : bon.' }];
    },
  },
  {
    id: 'fms',
    nom: 'Analyse du mouvement (7 épreuves)',
    famille: 'equilibre',
    objectif: 'Noter 7 mouvements de base de 0 à 3 pour repérer les faiblesses et les asymétries avant d’entraîner lourd.',
    duree: 15,
    niveau: 'tous',
    materiel: ['Un bâton', 'Une haie basse (ou un élastique tendu)', 'Une planche ou une ligne au sol'],
    deroule: [
      'Fais chaque mouvement 3 fois et note la meilleure : 3 = parfait, 2 = avec compensation, 1 = n’y arrive pas, 0 = douleur.',
      'Pour les mouvements à côtés, note le côté le plus faible.',
      'Une douleur (0) passe avant tout le reste : orienter vers un professionnel de santé.',
    ],
    champs: FMS.map(([id, libelle]) => ({ id, libelle, type: 'choix' as const, options: ['0', '1', '2', '3'] })),
    mieux: 'haut',
    source: 'Cook, 2006',
    calcul: (v) => {
      const notes = FMS.map(([id]) => (v[id] === undefined ? undefined : Number(v[id])));
      if (notes.some((n) => n === undefined || Number.isNaN(n))) return [];
      const total = (notes as number[]).reduce((a, b) => a + b, 0);
      const douleur = (notes as number[]).includes(0);
      const r: Resultat[] = [{ libelle: 'Score total', valeur: total, unite: '/ 21', decimales: 0, principal: true, niveau: douleur ? 'alerte' : total > 14 ? 'bon' : total === 14 ? 'moyen' : 'faible', repere: douleur ? 'Douleur sur au moins un mouvement : avis d’un professionnel de santé.' : '14 ou moins : risque de blessure plus élevé.' }];
      FMS.forEach(([, lib], i) => {
        const n = notes[i] as number;
        if (n <= 1) r.push({ libelle: lib, valeur: n, unite: '/ 3', decimales: 0, niveau: n === 0 ? 'alerte' : 'faible' });
      });
      return r;
    },
  },
  {
    id: 'star-excursion',
    nom: 'Étoile d’équilibre (8 directions)',
    famille: 'equilibre',
    objectif: 'La version complète du Y-Balance : 8 directions autour d’une étoile au sol.',
    duree: 20,
    niveau: 'sportif',
    materiel: ['8 bandes de scotch en étoile', 'Un mètre ruban'],
    deroule: ['Ton client tient sur une jambe au centre.', 'Il va toucher le plus loin possible chaque branche avec l’autre pied, sans s’appuyer.', 'Note la moyenne des 8 distances et la longueur de jambe.'],
    champs: [
      { id: 'jambe', libelle: 'Longueur de jambe', unite: 'cm', min: 50, max: 130 },
      { id: 'moyenne', libelle: 'Moyenne des 8 directions', unite: 'cm', min: 20, max: 150, cotes: true },
    ],
    mieux: 'haut',
    source: 'Gribble, 2012',
    calcul: (v) => {
      const l = num(v, 'jambe');
      if (!l) return [];
      const g = num(v, 'moyenneG');
      const d = num(v, 'moyenneD');
      const r: Resultat[] = [];
      if (g !== undefined) r.push({ libelle: 'Gauche', valeur: arrondir((g / l) * 100), unite: '% de la jambe', principal: true, niveau: seuils((g / l) * 100, [70, 80, 90]) });
      if (d !== undefined) r.push({ libelle: 'Droite', valeur: arrondir((d / l) * 100), unite: '% de la jambe', principal: g === undefined, niveau: seuils((d / l) * 100, [70, 80, 90]) });
      const a = asymetrie(g, d);
      if (a) r.push(a);
      return r;
    },
  },
];
