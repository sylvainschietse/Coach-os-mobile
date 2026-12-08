// Puissance : sauts et lancers, l'explosivité.
import { arrondir, asymetrie, num, seuils, type ProfilTest, type ProtocoleTest, type Resultat, type Valeurs } from './types';

const SAUT_SECU = ['Atterrir genoux souples, dans l’axe des pieds.', 'Pas de test de saut sur une douleur au genou, à la cheville ou au dos.'];

/** Puissance de Sayers (W) depuis la hauteur de saut en cm et le poids. */
const sayers = (h: number, poids: number) => 60.7 * h + 45.3 * poids - 2055;

function resultatsSaut(h: number, p: ProfilTest, seuilsH: [number, number, number], ajusteFemme = 0.8): Resultat[] {
  const s = p.sexe === 'femme' ? (seuilsH.map((x) => Math.round(x * ajusteFemme)) as [number, number, number]) : seuilsH;
  const r: Resultat[] = [{ libelle: 'Hauteur', valeur: arrondir(h), unite: 'cm', principal: true, niveau: seuils(h, s), repere: `Repère ${p.sexe === 'femme' ? 'femme' : 'homme'} : ${s[1]} cm, c’est bien ; ${s[2]} cm, c’est excellent.` }];
  if (p.poids) {
    const w = sayers(h, p.poids);
    r.push({ libelle: 'Puissance (Sayers)', valeur: Math.round(w), unite: 'W', decimales: 0 });
    r.push({ libelle: 'Puissance par kilo', valeur: arrondir(w / p.poids), unite: 'W/kg' });
  }
  return r;
}

/** La hauteur se mesure à la toise (cm) ou au temps de vol (ms, appli ou tapis) : h = g·t²/8. */
const hauteur = (v: Valeurs) => {
  const cm = num(v, 'hauteur');
  if (cm !== undefined) return cm;
  const ms = num(v, 'vol');
  return ms === undefined ? undefined : ((9.81 * (ms / 1000) ** 2) / 8) * 100;
};

const champsSaut = [
  { id: 'hauteur', libelle: 'Hauteur du meilleur saut', unite: 'cm', min: 5, max: 100, aide: 'Mesurée à la toise ou au mur.', facultatif: true },
  { id: 'vol', libelle: 'ou temps de vol', unite: 'ms', min: 200, max: 950, aide: 'Avec une appli de saut ou un tapis.', facultatif: true },
];

const saut = (id: string, nom: string, objectif: string, deroule: string[], s: [number, number, number]): ProtocoleTest => ({
  id,
  nom,
  famille: 'puissance',
  objectif,
  duree: 10,
  niveau: 'tous',
  materiel: ['Un mur et une craie, ou une appli de saut (temps de vol)'],
  deroule: [...deroule, 'Fais 3 essais avec 1 minute de repos et garde le meilleur.'],
  conseils: ['Faire quelques sauts d’échauffement avant le premier essai.'],
  securite: SAUT_SECU,
  champs: champsSaut,
  besoin: ['sexe', 'poids'],
  mieux: 'haut',
  source: 'Bosco ; puissance de Sayers, 1999',
  calcul: (v, p) => {
    const h = hauteur(v);
    return h === undefined ? [] : resultatsSaut(h, p, s);
  },
});

export const PUISSANCE: ProtocoleTest[] = [
  saut('cmj', 'Saut avec contre-mouvement (CMJ)', 'Mesurer la détente verticale avec élan des bras bloqué : la puissance pure des jambes.', [
    'Ton client se tient debout, mains sur les hanches.',
    'Il descend vite à mi-flexion et saute le plus haut possible, sans pause en bas.',
    'Il atterrit au même endroit, jambes tendues en l’air.',
  ], [30, 40, 50]),
  saut('squat-jump', 'Squat jump (SJ)', 'Mesurer l’explosivité sans élan : départ arrêté à mi-flexion.', [
    'Ton client se place genoux fléchis à 90°, mains sur les hanches.',
    'Il tient 2 secondes immobile, puis saute le plus haut possible sans redescendre avant.',
  ], [27, 36, 45]),
  saut('cmj-bras', 'Saut avec élan des bras (Abalakov)', 'Mesurer la détente verticale complète, avec l’élan des bras.', [
    'Ton client se tient debout, bras libres.',
    'Il descend en lançant les bras en arrière puis saute le plus haut possible en les montant.',
  ], [38, 48, 58]),
  {
    id: 'sargent',
    nom: 'Test de Sargent (détente au mur)',
    famille: 'puissance',
    objectif: 'Mesurer la détente verticale en touchant le mur le plus haut possible.',
    duree: 10,
    niveau: 'tous',
    materiel: ['Un mur', 'De la craie ou du scotch', 'Un mètre'],
    deroule: [
      'Ton client, de profil au mur, tend le bras le plus haut possible pieds à plat : marque la hauteur.',
      'Il saute en faisant une marque le plus haut possible.',
      'La détente est la différence entre les deux marques. 3 essais, garde le meilleur.',
    ],
    securite: SAUT_SECU,
    champs: [
      { id: 'debout', libelle: 'Hauteur bras tendu, debout', unite: 'cm', min: 150, max: 300 },
      { id: 'saute', libelle: 'Hauteur atteinte en sautant', unite: 'cm', min: 160, max: 400 },
    ],
    besoin: ['sexe', 'poids'],
    mieux: 'haut',
    source: 'Sargent, 1921',
    calcul: (v, p) => {
      const a = num(v, 'debout');
      const b = num(v, 'saute');
      return a === undefined || b === undefined || b <= a ? [] : resultatsSaut(b - a, p, [38, 48, 58]);
    },
  },
  {
    id: 'drop-jump',
    nom: 'Drop jump · indice de réactivité',
    famille: 'puissance',
    objectif: 'Mesurer la capacité à rebondir vite après une chute : la raideur et l’élasticité des jambes.',
    duree: 10,
    niveau: 'sportif',
    materiel: ['Une caisse de 30 à 40 cm', 'Une appli de saut ou un tapis de contact'],
    deroule: [
      'Ton client se laisse tomber de la caisse (il ne saute pas).',
      'Au contact du sol, il rebondit le plus haut et le plus vite possible.',
      'Note le temps de vol et le temps de contact au sol. 3 essais.',
    ],
    securite: ['Réservé aux personnes habituées à la pliométrie.', ...SAUT_SECU],
    champs: [
      { id: 'vol', libelle: 'Temps de vol', unite: 'ms', min: 200, max: 950 },
      { id: 'contact', libelle: 'Temps de contact', unite: 'ms', min: 80, max: 600 },
    ],
    mieux: 'haut',
    source: 'Young, 1995',
    calcul: (v) => {
      const vol = num(v, 'vol');
      const contact = num(v, 'contact');
      if (vol === undefined || contact === undefined) return [];
      const h = (9.81 * (vol / 1000) ** 2) / 8;
      const rsi = h / (contact / 1000);
      return [
        { libelle: 'RSI (indice de réactivité)', valeur: arrondir(rsi, 2), decimales: 2, principal: true, niveau: seuils(rsi, [1, 1.5, 2]), repere: 'Au-dessus de 2 : très réactif ; sous 1 : à développer.' },
        { libelle: 'Hauteur', valeur: arrondir(h * 100), unite: 'cm' },
      ];
    },
  },
  {
    id: 'saut-longueur',
    nom: 'Saut en longueur sans élan',
    famille: 'puissance',
    objectif: 'Mesurer la puissance des jambes vers l’avant, avec un saut pieds joints.',
    duree: 10,
    niveau: 'tous',
    materiel: ['Un sol antidérapant', 'Un mètre ruban'],
    deroule: [
      'Ton client se place derrière une ligne, pieds joints.',
      'Il saute le plus loin possible en s’aidant des bras et se réceptionne sur ses deux pieds.',
      'Mesure de la ligne au talon le plus proche. 3 essais, garde le meilleur.',
    ],
    securite: SAUT_SECU,
    champs: [{ id: 'distance', libelle: 'Distance', unite: 'cm', min: 50, max: 380 }],
    besoin: ['sexe'],
    mieux: 'haut',
    source: 'Eurofit',
    calcul: (v, p) => {
      const d = num(v, 'distance');
      if (d === undefined) return [];
      const s: [number, number, number] = p.sexe === 'femme' ? [140, 170, 195] : [180, 215, 245];
      return [{ libelle: 'Distance', valeur: d, unite: 'cm', decimales: 0, principal: true, niveau: seuils(d, s), repere: `Repère : ${s[1]} cm, c’est bien ; ${s[2]} cm, c’est excellent.` }];
    },
  },
  {
    id: 'triple-saut',
    nom: 'Triple bond sur une jambe',
    famille: 'puissance',
    objectif: 'Comparer la puissance de chaque jambe avec trois bonds enchaînés : un test de reprise après blessure.',
    duree: 10,
    niveau: 'confirmé',
    materiel: ['Un couloir de 10 m', 'Un mètre ruban'],
    deroule: [
      'Ton client part sur une jambe, derrière la ligne.',
      'Il enchaîne 3 bonds sur la même jambe et se stabilise 2 secondes à l’arrivée.',
      'Mesure la distance. 2 essais par jambe, en alternant.',
    ],
    securite: SAUT_SECU,
    champs: [{ id: 'distance', libelle: 'Distance', unite: 'cm', min: 100, max: 900, cotes: true }],
    mieux: 'haut',
    source: 'Noyes, 1991',
    calcul: (v) => sautCotes(v, 'distance'),
  },
  {
    id: 'saut-une-jambe',
    nom: 'Saut en longueur sur une jambe',
    famille: 'puissance',
    objectif: 'Comparer la jambe gauche et la jambe droite sur un saut vers l’avant.',
    duree: 10,
    niveau: 'tous',
    materiel: ['Un mètre ruban'],
    deroule: ['Ton client part sur une jambe derrière la ligne.', 'Il saute le plus loin possible et se réceptionne sur la même jambe, 2 secondes stable.', '2 essais par jambe.'],
    securite: SAUT_SECU,
    champs: [{ id: 'distance', libelle: 'Distance', unite: 'cm', min: 30, max: 300, cotes: true }],
    mieux: 'haut',
    source: 'Noyes, 1991',
    calcul: (v) => sautCotes(v, 'distance'),
  },
  {
    id: 'sauts-repetes-15',
    nom: 'Sauts répétés 15 secondes',
    famille: 'puissance',
    objectif: 'Mesurer l’endurance de la puissance : sauter le plus haut possible pendant 15 secondes.',
    duree: 5,
    niveau: 'sportif',
    materiel: ['Une appli de saut ou un tapis de contact', 'Le chrono (intégré à la fiche)'],
    deroule: ['Ton client enchaîne des sauts maximaux pendant 15 secondes, mains sur les hanches.', 'Note la hauteur moyenne et le nombre de sauts.'],
    securite: SAUT_SECU,
    champs: [
      { id: 'moyenne', libelle: 'Hauteur moyenne', unite: 'cm', min: 5, max: 80 },
      { id: 'nombre', libelle: 'Nombre de sauts', unite: 'sauts', min: 3, max: 40 },
    ],
    chrono: { type: 'rebours', secondes: 15 },
    besoin: ['poids'],
    mieux: 'haut',
    source: 'Bosco, 1983',
    calcul: (v, p) => {
      const h = num(v, 'moyenne');
      const n = num(v, 'nombre');
      if (h === undefined || n === undefined) return [];
      const vol = Math.sqrt((h / 100) * 8 / 9.81);
      const w = (9.81 ** 2 * vol * 15) / (4 * n * (15 / n - vol));
      return [
        { libelle: 'Puissance moyenne', valeur: arrondir(w), unite: 'W/kg', principal: true, niveau: seuils(w, [15, 20, 25]) },
        ...(p.poids ? [{ libelle: 'Puissance totale', valeur: Math.round(w * p.poids), unite: 'W', decimales: 0 }] : []),
      ];
    },
  },
  {
    id: 'lancer-medecine-ball',
    nom: 'Lancer de médecine-ball assis',
    famille: 'puissance',
    objectif: 'Mesurer la puissance du haut du corps : pousser un ballon lesté le plus loin possible.',
    duree: 10,
    niveau: 'tous',
    materiel: ['Un médecine-ball de 2 kg (3 kg pour un sportif)', 'Un mur pour s’adosser', 'Un mètre ruban'],
    deroule: ['Ton client s’assoit dos au mur, jambes tendues.', 'Il pousse le ballon depuis la poitrine, à deux mains, le plus loin possible, dos collé au mur.', 'Mesure jusqu’au premier impact. 3 essais.'],
    champs: [
      { id: 'distance', libelle: 'Distance', unite: 'cm', min: 100, max: 1200 },
      { id: 'masse', libelle: 'Poids du ballon', type: 'choix', options: ['2 kg', '3 kg', '4 kg', '5 kg'] },
    ],
    besoin: ['sexe'],
    mieux: 'haut',
    calcul: (v, p) => {
      const d = num(v, 'distance');
      if (d === undefined) return [];
      const s: [number, number, number] = p.sexe === 'femme' ? [300, 380, 460] : [420, 520, 620];
      return [{ libelle: 'Distance', valeur: d, unite: 'cm', decimales: 0, principal: true, niveau: v.masse === '2 kg' || !v.masse ? seuils(d, s) : undefined, repere: 'Les repères valent pour un ballon de 2 kg.' }];
    },
  },
  {
    id: 'lancer-rotation',
    nom: 'Lancer en rotation (médecine-ball)',
    famille: 'puissance',
    objectif: 'Comparer la puissance de rotation à gauche et à droite : utile au golf, au tennis, aux sports de combat.',
    duree: 10,
    niveau: 'confirmé',
    materiel: ['Un médecine-ball de 3 kg', 'Un mètre ruban'],
    deroule: ['Ton client se tient de profil à la zone de lancer.', 'Il tourne le tronc et lance le ballon le plus loin possible, bras presque tendus.', '3 essais de chaque côté.'],
    champs: [{ id: 'distance', libelle: 'Distance', unite: 'cm', min: 100, max: 2000, cotes: true }],
    mieux: 'haut',
    calcul: (v) => sautCotes(v, 'distance'),
  },
  {
    id: 'lancer-arriere',
    nom: 'Lancer arrière par-dessus la tête',
    famille: 'puissance',
    objectif: 'Mesurer la puissance de toute la chaîne arrière : jambes, fessiers, dos.',
    duree: 10,
    niveau: 'sportif',
    materiel: ['Un médecine-ball de 3 kg', 'Un grand espace', 'Un mètre ruban'],
    deroule: ['Ton client, dos à la zone de lancer, tient le ballon bras tendus.', 'Il fléchit les jambes puis lance le ballon par-dessus sa tête en se tendant.', '3 essais.'],
    champs: [{ id: 'distance', libelle: 'Distance', unite: 'cm', min: 200, max: 2500 }],
    mieux: 'haut',
    calcul: (v) => {
      const d = num(v, 'distance');
      return d === undefined ? [] : [{ libelle: 'Distance', valeur: d, unite: 'cm', decimales: 0, principal: true }];
    },
  },
];

function sautCotes(v: Valeurs, id: string): Resultat[] {
  const g = num(v, `${id}G`);
  const d = num(v, `${id}D`);
  const r: Resultat[] = [];
  if (g !== undefined) r.push({ libelle: 'Gauche', valeur: g, unite: 'cm', decimales: 0, principal: d === undefined || g >= d });
  if (d !== undefined) r.push({ libelle: 'Droite', valeur: d, unite: 'cm', decimales: 0, principal: g === undefined || d > g });
  const a = asymetrie(g, d);
  if (a) r.push(a);
  return r;
}
