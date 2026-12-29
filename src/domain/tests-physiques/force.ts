// Force maximale : 1RM estimé depuis une charge et des répétitions, force relative, poigne.
import { arrondir, asymetrie, num, seuils, type ProfilTest, type ProtocoleTest, type Resultat } from './types';

/** Les formules d'estimation du 1RM, toutes fiables sous 10 répétitions. */
export const FORMULES_1RM: { id: string; nom: string; f: (charge: number, reps: number) => number }[] = [
  { id: 'brzycki', nom: 'Brzycki', f: (c, r) => c * (36 / (37 - r)) },
  { id: 'epley', nom: 'Epley', f: (c, r) => (r === 1 ? c : c * (1 + r / 30)) },
  { id: 'lander', nom: 'Lander', f: (c, r) => (100 * c) / (101.3 - 2.67123 * r) },
  { id: 'lombardi', nom: 'Lombardi', f: (c, r) => c * r ** 0.1 },
  { id: 'mayhew', nom: 'Mayhew', f: (c, r) => (100 * c) / (52.2 + 41.9 * Math.exp(-0.055 * r)) },
  { id: 'oconner', nom: 'O’Conner', f: (c, r) => c * (1 + 0.025 * r) },
  { id: 'wathan', nom: 'Wathan', f: (c, r) => (100 * c) / (48.8 + 53.8 * Math.exp(-0.075 * r)) },
];

/** Repères de force relative (1RM / poids du corps) : [moyen, bon, excellent], homme puis femme. */
interface Mouvement {
  id: string;
  nom: string;
  muscles: string;
  materiel: string;
  execution: string;
  homme: [number, number, number];
  femme: [number, number, number];
}

const MOUVEMENTS: Mouvement[] = [
  { id: 'squat', nom: 'Squat', muscles: 'les cuisses et les fessiers', materiel: 'Une barre et une cage à squat avec sécurités', execution: 'Cuisses au moins parallèles au sol, dos neutre.', homme: [1, 1.5, 2], femme: [0.75, 1.1, 1.5] },
  { id: 'developpe-couche', nom: 'Développé couché', muscles: 'les pectoraux, les épaules et les triceps', materiel: 'Un banc, une barre et un pareur', execution: 'La barre touche la poitrine, fesses sur le banc.', homme: [0.75, 1, 1.5], femme: [0.4, 0.65, 0.9] },
  { id: 'souleve-terre', nom: 'Soulevé de terre', muscles: 'toute la chaîne arrière : dos, fessiers, ischios', materiel: 'Une barre et des disques', execution: 'Dos neutre du début à la fin, hanches et épaules montent ensemble.', homme: [1.25, 1.75, 2.25], femme: [0.9, 1.3, 1.75] },
  { id: 'developpe-militaire', nom: 'Développé militaire', muscles: 'les épaules et les triceps', materiel: 'Une barre ou des haltères', execution: 'Debout, sans élan des jambes, bras tendus au-dessus de la tête.', homme: [0.5, 0.7, 0.9], femme: [0.3, 0.45, 0.6] },
  { id: 'rowing', nom: 'Rowing barre', muscles: 'le dos et les biceps', materiel: 'Une barre', execution: 'Buste penché à 45°, la barre touche le bas du ventre.', homme: [0.6, 0.9, 1.2], femme: [0.4, 0.6, 0.8] },
  { id: 'traction-lestee', nom: 'Traction lestée', muscles: 'le dos et les bras', materiel: 'Une barre de traction et une ceinture de lest', execution: 'Menton au-dessus de la barre, bras tendus en bas. Charge = poids du corps + lest.', homme: [1.1, 1.35, 1.6], femme: [0.85, 1.05, 1.3] },
  { id: 'hip-thrust', nom: 'Hip thrust', muscles: 'les fessiers', materiel: 'Un banc, une barre et une mousse', execution: 'Bassin monté jusqu’à l’alignement épaules-hanches-genoux, menton rentré.', homme: [1.25, 1.75, 2.25], femme: [1, 1.5, 2] },
  { id: 'presse', nom: 'Presse à cuisses', muscles: 'les cuisses', materiel: 'Une presse à cuisses', execution: 'Genoux à 90°, bassin collé au dossier.', homme: [2, 3, 4], femme: [1.5, 2.3, 3] },
];

const unRM = (m: Mouvement): ProtocoleTest => ({
  id: `1rm-${m.id}`,
  nom: `1RM estimé · ${m.nom}`,
  famille: 'force',
  objectif: `Estimer la charge maximale sur une répétition au ${m.nom.toLowerCase()}, sans la tenter : on part d’une série de 3 à 10 répétitions. Travaille ${m.muscles}.`,
  duree: 15,
  niveau: 'confirmé',
  materiel: [m.materiel],
  deroule: [
    'Échauffement progressif : 2 ou 3 séries légères.',
    'Choisis une charge que ton client peut soulever entre 3 et 10 fois.',
    `Il fait le plus de répétitions possible, bien exécutées. ${m.execution}`,
    'Note la charge et le nombre de répétitions : le maximum est calculé avec 7 formules.',
  ],
  conseils: ['Plus la série est courte (3 à 5 répétitions), plus l’estimation est juste.', 'Refaire le test avec la même charge permet de suivre les progrès facilement.'],
  securite: ['Toujours avec des sécurités ou un pareur.', 'On arrête la série dès que la technique se dégrade.'],
  champs: [
    { id: 'charge', libelle: 'Charge', unite: 'kg', min: 1, max: 500 },
    { id: 'reps', libelle: 'Répétitions', unite: 'rép.', min: 1, max: 15 },
  ],
  besoin: ['sexe', 'poids'],
  mieux: 'haut',
  source: 'Brzycki, 1993 ; Epley, 1985 ; LeSuer, 1997',
  calcul: (v, p) => resultats1RM(num(v, 'charge'), num(v, 'reps'), p, m),
});

function resultats1RM(charge: number | undefined, reps: number | undefined, p: ProfilTest, m?: Mouvement): Resultat[] {
  if (charge === undefined || reps === undefined || reps < 1) return [];
  // Une seule répétition : c'est le max lui-même, rien à estimer (certaines formules donneraient plus que la charge).
  const mesure = reps === 1;
  const estimations = mesure ? [charge] : FORMULES_1RM.map((x) => x.f(charge, Math.min(reps, 15)));
  const moyenne = estimations.reduce((a, b) => a + b, 0) / estimations.length;
  const r: Resultat[] = [{ libelle: mesure ? '1RM mesuré (1 répétition)' : '1RM estimé (moyenne de 7 formules)', valeur: arrondir(moyenne), unite: 'kg', principal: true }];
  if (p.poids && m) {
    const rel = moyenne / p.poids;
    const s = p.sexe === 'femme' ? m.femme : m.homme;
    r[0] = { ...r[0], niveau: seuils(rel, s), repere: `${String(arrondir(rel, 2)).replace('.', ',')} fois son poids. Repère : ${String(s[1]).replace('.', ',')}, c’est bien ; ${String(s[2]).replace('.', ',')}, c’est excellent.` };
    r.push({ libelle: 'Force relative', valeur: arrondir(rel, 2), unite: '× poids du corps', decimales: 2 });
  }
  if (!mesure) r.push({ libelle: 'Fourchette des formules', valeur: arrondir(Math.min(...estimations)), unite: `à ${arrondir(Math.max(...estimations))} kg` });
  for (const pct of [90, 80, 70]) r.push({ libelle: `Charge à ${pct} %`, valeur: arrondir((moyenne * pct) / 100 / 2.5, 0) * 2.5, unite: 'kg' });
  return r;
}

export const FORCE: ProtocoleTest[] = [
  ...MOUVEMENTS.map(unRM),
  {
    id: '1rm-libre',
    nom: '1RM estimé · autre exercice',
    famille: 'force',
    objectif: 'Estimer la charge maximale sur n’importe quel exercice à partir d’une série de 3 à 10 répétitions.',
    duree: 10,
    niveau: 'tous',
    materiel: ['L’exercice de ton choix'],
    deroule: ['Échauffement progressif.', 'Une série au maximum de répétitions, entre 3 et 10.', 'Note l’exercice dans les notes, la charge et les répétitions.'],
    securite: ['Toujours avec des sécurités ou un pareur.'],
    champs: [
      { id: 'charge', libelle: 'Charge', unite: 'kg', min: 1, max: 500 },
      { id: 'reps', libelle: 'Répétitions', unite: 'rép.', min: 1, max: 15 },
    ],
    mieux: 'haut',
    source: 'Brzycki, 1993 ; Epley, 1985',
    calcul: (v, p) => resultats1RM(num(v, 'charge'), num(v, 'reps'), p),
  },
  {
    id: 'force-poigne',
    nom: 'Force de préhension (dynamomètre)',
    famille: 'force',
    objectif: 'Mesurer la force de la main : un indicateur de la force générale et de la santé, surtout après 50 ans.',
    duree: 5,
    niveau: 'tous',
    materiel: ['Un dynamomètre à main'],
    deroule: ['Ton client est debout, bras le long du corps, coude légèrement plié.', 'Il serre le plus fort possible pendant 3 secondes.', '2 essais par main, en alternant ; garde le meilleur.'],
    champs: [{ id: 'force', libelle: 'Force', unite: 'kg', min: 5, max: 100, cotes: true }],
    besoin: ['sexe', 'age'],
    mieux: 'haut',
    source: 'Dodds, 2014',
    calcul: (v, p) => {
      const g = num(v, 'forceG');
      const d = num(v, 'forceD');
      const age = p.age ?? 40;
      const base = p.sexe === 'femme' ? (age < 40 ? 30 : age < 60 ? 27 : 21) : age < 40 ? 48 : age < 60 ? 44 : 34;
      const s: [number, number, number] = [base * 0.8, base, base * 1.2];
      const r: Resultat[] = [];
      const best = Math.max(g ?? 0, d ?? 0);
      if (best > 0) r.push({ libelle: 'Meilleure main', valeur: best, unite: 'kg', decimales: 0, principal: true, niveau: best < (p.sexe === 'femme' ? 16 : 27) ? 'alerte' : seuils(best, s), repere: `Moyenne pour son âge : environ ${Math.round(base)} kg.` });
      if (g !== undefined) r.push({ libelle: 'Main gauche', valeur: g, unite: 'kg', decimales: 0 });
      if (d !== undefined) r.push({ libelle: 'Main droite', valeur: d, unite: 'kg', decimales: 0 });
      const a = asymetrie(g, d);
      if (a) r.push({ ...a, repere: 'Jusqu’à 10 % d’écart, la main forte est normale.' });
      return r;
    },
  },
  {
    id: 'ratio-ischios-quadriceps',
    nom: 'Équilibre ischios / quadriceps',
    famille: 'force',
    objectif: 'Comparer la force de l’arrière et de l’avant de la cuisse : un ratio trop faible expose aux blessures.',
    duree: 15,
    niveau: 'sportif',
    materiel: ['Une machine leg extension et une machine leg curl'],
    deroule: ['Estime le 1RM sur leg extension (quadriceps), puis sur leg curl (ischios), une jambe à la fois.', 'Note les deux charges maximales de chaque jambe.'],
    champs: [
      { id: 'quadri', libelle: 'Leg extension (1RM)', unite: 'kg', min: 2, max: 200, cotes: true },
      { id: 'ischio', libelle: 'Leg curl (1RM)', unite: 'kg', min: 2, max: 200, cotes: true },
    ],
    mieux: 'haut',
    calcul: (v) => {
      const r: Resultat[] = [];
      for (const [c, lib] of [['G', 'Gauche'], ['D', 'Droite']] as const) {
        const q = num(v, `quadri${c}`);
        const i = num(v, `ischio${c}`);
        if (!q || i === undefined) continue;
        const x = i / q;
        r.push({ libelle: `Ratio ${lib.toLowerCase()}`, valeur: arrondir(x, 2), decimales: 2, principal: r.length === 0, niveau: x >= 0.6 ? 'bon' : x >= 0.5 ? 'moyen' : 'alerte', repere: 'Repère : au moins 0,6.' });
      }
      return r;
    },
  },
  {
    id: 'nordic',
    nom: 'Nordic hamstring (ischios)',
    famille: 'force',
    objectif: 'Évaluer la force excentrique des ischios : jusqu’où ton client freine la descente.',
    duree: 5,
    niveau: 'sportif',
    materiel: ['Un tapis', 'Un partenaire ou une barre pour bloquer les chevilles'],
    deroule: ['Ton client est à genoux, chevilles bloquées, corps droit des genoux à la tête.', 'Il se laisse tomber vers l’avant le plus lentement possible.', 'Note l’angle où il ne peut plus freiner.'],
    champs: [{ id: 'angle', libelle: 'Angle de rupture (par rapport à la verticale)', type: 'choix', options: ['Moins de 30°', '30 à 45°', '45 à 60°', '60 à 75°', 'Jusqu’au sol'] }],
    mieux: 'haut',
    source: 'Opar, 2015',
    calcul: (v) => {
      const o = ['Moins de 30°', '30 à 45°', '45 à 60°', '60 à 75°', 'Jusqu’au sol'];
      const i = o.indexOf(String(v.angle ?? ''));
      if (i < 0) return [];
      return [{ libelle: 'Contrôle', valeur: i + 1, unite: '/ 5', decimales: 0, principal: true, niveau: (['faible', 'faible', 'moyen', 'bon', 'excellent'] as const)[i], repere: 'Freiner jusqu’au sol montre des ischios très forts.' }];
    },
  },
];
