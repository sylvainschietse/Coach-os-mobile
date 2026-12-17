// Renforcement : endurance musculaire (répétitions, maintiens) et gainage.
import { arrondir, asymetrie, num, seuils, type ProfilTest, type ProtocoleTest, type Resultat } from './types';

interface Repetitions {
  id: string;
  nom: string;
  objectif: string;
  materiel?: string[];
  deroule: string[];
  conseils?: string[];
  securite?: string[];
  /** Durée du test en secondes ; absent = jusqu'à l'échec. */
  secondes?: number;
  metronome?: number;
  /** Repères [moyen, bon, excellent] pour un homme et une femme. */
  homme: [number, number, number];
  femme: [number, number, number];
  niveau?: ProtocoleTest['niveau'];
  source?: string;
}

/** Repères qui baissent avec l'âge (environ 1 % par an après 30 ans). */
const selonAge = (s: [number, number, number], p: ProfilTest): [number, number, number] => {
  const k = Math.max(0.6, 1 - Math.max(0, (p.age ?? 30) - 30) * 0.01);
  return s.map((x) => Math.round(x * k)) as [number, number, number];
};

const repetitions = (r: Repetitions): ProtocoleTest => ({
  id: r.id,
  nom: r.nom,
  famille: 'renfo',
  objectif: r.objectif,
  duree: r.secondes ? Math.ceil(r.secondes / 60) + 3 : 5,
  niveau: r.niveau ?? 'tous',
  materiel: r.materiel ?? ['Un tapis', ...(r.secondes ? ['Le chrono (intégré à la fiche)'] : [])],
  deroule: [...r.deroule, r.secondes ? `Compte les répétitions correctes en ${r.secondes < 60 ? `${r.secondes} secondes` : `${r.secondes / 60} minute${r.secondes > 60 ? 's' : ''}`}.` : 'Compte les répétitions correctes, sans pause, jusqu’à ne plus pouvoir.'],
  conseils: [...(r.conseils ?? []), 'Une répétition mal faite ne compte pas : annonce-le à voix haute.'],
  securite: r.securite,
  champs: [{ id: 'reps', libelle: 'Répétitions', unite: 'rép.', min: 0, max: 300 }],
  besoin: ['sexe', 'age'],
  chrono: r.secondes ? { type: 'rebours', secondes: r.secondes } : r.metronome ? { type: 'libre' } : undefined,
  metronome: r.metronome,
  mieux: 'haut',
  source: r.source,
  calcul: (v, p) => {
    const n = num(v, 'reps');
    if (n === undefined) return [];
    const s = selonAge(p.sexe === 'femme' ? r.femme : r.homme, p);
    return [{ libelle: 'Répétitions', valeur: n, unite: 'rép.', decimales: 0, principal: true, niveau: seuils(n, s), repere: `Pour son âge : ${s[1]}, c’est bien ; ${s[2]}, c’est excellent.` }];
  },
});

interface Maintien {
  id: string;
  nom: string;
  objectif: string;
  materiel?: string[];
  deroule: string[];
  homme: [number, number, number];
  femme: [number, number, number];
  cotes?: boolean;
  securite?: string[];
  source?: string;
  niveau?: ProtocoleTest['niveau'];
}

const maintien = (m: Maintien): ProtocoleTest => ({
  id: m.id,
  nom: m.nom,
  famille: 'renfo',
  objectif: m.objectif,
  duree: 6,
  niveau: m.niveau ?? 'tous',
  materiel: m.materiel ?? ['Un tapis', 'Le chrono (intégré à la fiche)'],
  deroule: [...m.deroule, 'Arrête le chrono dès que la position n’est plus tenue correctement.'],
  conseils: ['Prévenir une fois si la position se dégrade ; à la deuxième fois, on arrête.'],
  securite: m.securite,
  champs: [{ id: 'temps', libelle: 'Temps tenu', type: 'temps', unite: 's', min: 0, max: 900, cotes: m.cotes }],
  besoin: ['sexe', 'age'],
  chrono: { type: 'libre' },
  mieux: 'haut',
  source: m.source,
  calcul: (v, p) => {
    const s = selonAge(p.sexe === 'femme' ? m.femme : m.homme, p);
    const res = (t: number, libelle: string, principal: boolean): Resultat => ({ libelle, valeur: t, unite: 's', decimales: 0, principal, niveau: seuils(t, s), repere: `Pour son âge : ${s[1]} s, c’est bien ; ${s[2]} s, c’est excellent.` });
    if (!m.cotes) {
      const t = num(v, 'temps');
      return t === undefined ? [] : [res(t, 'Temps tenu', true)];
    }
    const g = num(v, 'tempsG');
    const d = num(v, 'tempsD');
    const r: Resultat[] = [];
    if (g !== undefined) r.push(res(g, 'Côté gauche', true));
    if (d !== undefined) r.push(res(d, 'Côté droit', g === undefined));
    const a = asymetrie(g, d);
    if (a) r.push(a);
    return r;
  },
});

export const RENFO: ProtocoleTest[] = [
  repetitions({
    id: 'pompes-max',
    nom: 'Pompes maximum',
    objectif: 'Mesurer l’endurance du haut du corps qui pousse : pectoraux, épaules, triceps.',
    deroule: ['Ton client est en appui sur les mains, largeur d’épaules, corps gainé de la tête aux pieds.', 'Il descend jusqu’à ce que la poitrine soit à un poing du sol, puis remonte bras tendus.', 'Version femme ou débutant : sur les genoux, à noter dans les notes.'],
    homme: [15, 25, 35],
    femme: [8, 15, 22],
    source: 'Repères ACSM',
  }),
  repetitions({
    id: 'pompes-cadence',
    nom: 'Pompes en cadence',
    objectif: 'Tenir une cadence de pompes imposée (une toutes les 3 secondes) le plus longtemps possible.',
    materiel: ['Un tapis', 'Un métronome (intégré à la fiche)'],
    metronome: 40,
    deroule: ['Ton client suit le rythme : il descend sur un bip, remonte sur le suivant (un bip toutes les 1,5 s).', 'Le test s’arrête à la deuxième pompe hors rythme ou mal faite.'],
    homme: [10, 20, 30],
    femme: [5, 12, 20],
    source: 'Canadian Physical Activity Guidelines',
  }),
  repetitions({
    id: 'tractions-max',
    nom: 'Tractions maximum',
    objectif: 'Mesurer la force-endurance du dos et des bras qui tirent.',
    materiel: ['Une barre de traction'],
    deroule: ['Ton client est suspendu bras tendus, mains en pronation (paumes vers l’avant).', 'Il tire jusqu’à passer le menton au-dessus de la barre, sans élan.', 'Il redescend bras tendus à chaque fois.'],
    homme: [5, 10, 15],
    femme: [1, 4, 8],
    niveau: 'confirmé',
  }),
  repetitions({
    id: 'tirage-inverse',
    nom: 'Tirage horizontal (rowing inversé)',
    objectif: 'Mesurer l’endurance des muscles du dos, en version accessible à tous.',
    materiel: ['Une barre à hauteur de taille, ou des sangles'],
    deroule: ['Ton client est suspendu sous la barre, corps droit, talons au sol.', 'Il tire jusqu’à toucher la barre avec la poitrine, puis redescend bras tendus.'],
    homme: [10, 18, 25],
    femme: [6, 12, 18],
  }),
  repetitions({
    id: 'dips-max',
    nom: 'Dips maximum',
    objectif: 'Mesurer l’endurance des triceps et du bas des pectoraux.',
    materiel: ['Des barres parallèles'],
    deroule: ['Ton client est en appui bras tendus.', 'Il descend jusqu’à ce que les coudes fassent 90°, puis remonte.'],
    homme: [10, 20, 30],
    femme: [3, 8, 14],
    niveau: 'confirmé',
    securite: ['Pas sur une épaule douloureuse.'],
  }),
  repetitions({
    id: 'squats-1-min',
    nom: 'Squats en 1 minute',
    objectif: 'Mesurer l’endurance des jambes : le plus de squats complets en 60 secondes.',
    deroule: ['Ton client se tient debout, pieds largeur d’épaules.', 'Il descend cuisses parallèles au sol (ou fesses touchant une chaise), puis remonte jambes tendues.'],
    secondes: 60,
    homme: [30, 40, 50],
    femme: [25, 35, 44],
  }),
  repetitions({
    id: 'chaise-30-s',
    nom: 'Lever de chaise en 30 secondes',
    objectif: 'Mesurer la force des jambes d’un senior : se lever et s’asseoir le plus de fois possible.',
    materiel: ['Une chaise de 43 cm contre un mur', 'Le chrono (intégré à la fiche)'],
    deroule: ['Ton client est assis au milieu de la chaise, bras croisés sur la poitrine.', 'Il se lève complètement et se rassoit, le plus de fois possible.'],
    secondes: 30,
    homme: [11, 14, 17],
    femme: [10, 13, 16],
    niveau: 'senior',
    source: 'Senior Fitness Test, Rikli et Jones',
  }),
  {
    id: 'chaise-5-fois',
    nom: '5 levers de chaise chronométrés',
    famille: 'renfo',
    objectif: 'Chronométrer 5 levers de chaise : un indicateur de la force des jambes et du risque de chute.',
    duree: 3,
    niveau: 'senior',
    materiel: ['Une chaise contre un mur', 'Le chrono (intégré à la fiche)'],
    deroule: ['Ton client est assis, bras croisés.', 'Au top, il se lève et se rassoit 5 fois le plus vite possible.', 'Le chrono s’arrête quand il est debout la cinquième fois.'],
    champs: [{ id: 'temps', libelle: 'Temps', type: 'temps', unite: 's', min: 4, max: 60 }],
    chrono: { type: 'libre' },
    mieux: 'bas',
    source: 'Guralnik, 1994',
    calcul: (v) => {
      const t = num(v, 'temps');
      return t === undefined ? [] : [{ libelle: 'Temps', valeur: arrondir(t), unite: 's', principal: true, niveau: t > 15 ? 'alerte' : seuils(t, [10, 12, 15], 'bas'), repere: 'Plus de 15 secondes : risque de chute accru.' }];
    },
  },
  repetitions({
    id: 'flexion-bras-senior',
    nom: 'Flexions de bras en 30 secondes',
    objectif: 'Mesurer la force des bras d’un senior avec un haltère léger.',
    materiel: ['Une chaise', 'Un haltère de 2,3 kg (femme) ou 3,6 kg (homme)', 'Le chrono (intégré à la fiche)'],
    deroule: ['Ton client est assis, dos droit, haltère dans la main forte, bras tendu.', 'Il plie le coude complètement en tournant la paume vers le haut, puis tend le bras.'],
    secondes: 30,
    homme: [14, 17, 21],
    femme: [12, 15, 19],
    niveau: 'senior',
    source: 'Senior Fitness Test, Rikli et Jones',
  }),
  repetitions({
    id: 'crunchs-1-min',
    nom: 'Relevés de buste en 1 minute',
    objectif: 'Mesurer l’endurance des abdominaux.',
    deroule: ['Ton client est allongé, genoux pliés à 90°, pieds au sol, mains croisées sur la poitrine.', 'Il monte jusqu’à toucher les cuisses avec les coudes, puis redescend omoplates au sol.'],
    secondes: 60,
    homme: [30, 40, 50],
    femme: [25, 35, 45],
    securite: ['Ne pas tirer sur la nuque.'],
  }),
  repetitions({
    id: 'burpees-1-min',
    nom: 'Burpees en 1 minute',
    objectif: 'Mesurer l’endurance générale : tout le corps et le cardio.',
    deroule: ['Ton client part debout, pose les mains, saute pieds en arrière en planche, revient pieds aux mains et saute bras en l’air.'],
    secondes: 60,
    homme: [15, 20, 26],
    femme: [12, 17, 22],
  }),
  repetitions({
    id: 'fentes-1-min',
    nom: 'Fentes alternées en 1 minute',
    objectif: 'Mesurer l’endurance des jambes et le contrôle, une jambe après l’autre.',
    deroule: ['Ton client fait un grand pas en avant, genou arrière proche du sol, puis revient.', 'Il alterne les jambes : chaque fente compte.'],
    secondes: 60,
    homme: [30, 40, 50],
    femme: [28, 36, 46],
  }),
  repetitions({
    id: 'pont-fessier-max',
    nom: 'Pont fessier sur une jambe',
    objectif: 'Mesurer l’endurance des fessiers et des ischios, jambe par jambe.',
    deroule: ['Ton client est allongé, un pied au sol genou plié, l’autre jambe tendue en l’air.', 'Il monte le bassin jusqu’à l’alignement épaules-hanches-genou, puis redescend toucher le sol.', 'Teste ensuite l’autre jambe et note l’écart dans les notes.'],
    homme: [20, 25, 32],
    femme: [18, 25, 30],
    source: 'Freckleton, 2014',
  }),
  repetitions({
    id: 'mollets-une-jambe',
    nom: 'Montées sur pointe sur une jambe',
    objectif: 'Mesurer l’endurance des mollets : un test clé pour les coureurs et les tendons d’Achille.',
    materiel: ['Une marche', 'Un mur pour l’équilibre'],
    deroule: ['Ton client est sur une jambe, avant du pied sur la marche, un doigt sur le mur.', 'Il monte le plus haut possible sur la pointe, puis redescend, à un rythme d’une par seconde.'],
    homme: [20, 25, 30],
    femme: [17, 22, 27],
    source: 'Hébert-Losier, 2017',
  }),
  maintien({
    id: 'planche',
    nom: 'Gainage ventral (planche)',
    objectif: 'Mesurer l’endurance des muscles du ventre et du tronc.',
    deroule: ['Ton client est en appui sur les avant-bras et les pointes de pieds.', 'Le corps est droit, des épaules aux chevilles : ni fesses en l’air, ni dos creusé.'],
    homme: [60, 120, 180],
    femme: [50, 100, 150],
  }),
  maintien({
    id: 'gainage-lateral',
    nom: 'Gainage latéral',
    objectif: 'Mesurer l’endurance des muscles du côté du tronc, à gauche et à droite.',
    deroule: ['Ton client est sur le côté, en appui sur l’avant-bras et le bord du pied.', 'Le bassin est levé, le corps aligné.'],
    homme: [50, 80, 100],
    femme: [40, 65, 85],
    cotes: true,
    source: 'McGill, 1999',
  }),
  maintien({
    id: 'sorensen',
    nom: 'Test de Biering-Sørensen (dos)',
    objectif: 'Mesurer l’endurance des muscles du bas du dos : un faible score est lié au mal de dos.',
    materiel: ['Un banc ou une table', 'Quelqu’un ou une sangle pour tenir les jambes', 'Le chrono (intégré à la fiche)'],
    deroule: ['Ton client est allongé sur le ventre, bassin au bord de la table, jambes tenues.', 'Bras croisés sur la poitrine, il tient le buste à l’horizontale dans le vide.'],
    homme: [90, 140, 180],
    femme: [100, 160, 200],
    securite: ['Pas sur un dos douloureux.'],
    source: 'Biering-Sørensen, 1984',
  }),
  maintien({
    id: 'chaise-murale',
    nom: 'Chaise contre le mur',
    objectif: 'Mesurer l’endurance des cuisses, en position assise contre un mur.',
    materiel: ['Un mur', 'Le chrono (intégré à la fiche)'],
    deroule: ['Ton client est dos au mur, cuisses à l’horizontale, genoux à 90°.', 'Les bras pendent le long du corps, sans appui sur les cuisses.'],
    homme: [60, 100, 140],
    femme: [45, 80, 120],
  }),
  maintien({
    id: 'suspension-barre',
    nom: 'Suspension à la barre',
    objectif: 'Mesurer l’endurance de la poigne et des épaules.',
    materiel: ['Une barre de traction', 'Le chrono (intégré à la fiche)'],
    deroule: ['Ton client se suspend bras tendus, paumes vers l’avant.', 'Il tient le plus longtemps possible.'],
    homme: [40, 70, 100],
    femme: [25, 45, 70],
  }),
  maintien({
    id: 'flexion-tronc-mcgill',
    nom: 'Maintien en flexion du tronc (McGill)',
    objectif: 'Mesurer l’endurance des abdominaux en position assise à 60°.',
    materiel: ['Un tapis', 'Un support incliné à 60° (ou un partenaire)', 'Le chrono (intégré à la fiche)'],
    deroule: ['Ton client est assis, dos appuyé à 60°, genoux et hanches à 90°, bras croisés.', 'Retire le support de 10 cm : il tient la position seul.'],
    homme: [90, 135, 180],
    femme: [80, 120, 160],
    source: 'McGill, 1999',
  }),
  {
    id: 'ratios-mcgill',
    nom: 'Équilibre du tronc (ratios de McGill)',
    famille: 'renfo',
    objectif: 'Comparer l’endurance du ventre, du dos et des côtés : un déséquilibre est un facteur de mal de dos.',
    duree: 20,
    niveau: 'tous',
    materiel: ['Les 3 tests de McGill : flexion, Sørensen, gainage latéral', 'Le chrono (intégré à la fiche)'],
    deroule: ['Fais les tests de flexion du tronc, Biering-Sørensen et gainage latéral des deux côtés.', '5 minutes de repos entre chaque test.', 'Note les 4 temps.'],
    champs: [
      { id: 'flexion', libelle: 'Flexion du tronc', type: 'temps', unite: 's', min: 0, max: 600 },
      { id: 'extension', libelle: 'Extension (Sørensen)', type: 'temps', unite: 's', min: 0, max: 600 },
      { id: 'lateral', libelle: 'Gainage latéral', type: 'temps', unite: 's', min: 0, max: 600, cotes: true },
    ],
    mieux: 'haut',
    source: 'McGill, 1999',
    calcul: (v) => {
      const f = num(v, 'flexion');
      const e = num(v, 'extension');
      const g = num(v, 'lateralG');
      const d = num(v, 'lateralD');
      const r: Resultat[] = [];
      if (f !== undefined && e) {
        const x = f / e;
        r.push({ libelle: 'Flexion / extension', valeur: arrondir(x, 2), decimales: 2, principal: true, niveau: x < 1 ? 'bon' : 'alerte', repere: 'Doit rester sous 1 : le dos doit tenir plus longtemps que le ventre.' });
      }
      if (g && d) {
        const x = Math.min(g, d) / Math.max(g, d);
        r.push({ libelle: 'Gauche / droite', valeur: arrondir(x, 2), decimales: 2, niveau: x > 0.95 ? 'bon' : 'alerte', repere: 'Doit être proche de 1 (écart de moins de 5 %).' });
      }
      if (g && e) {
        const x = g / e;
        r.push({ libelle: 'Côté / extension', valeur: arrondir(x, 2), decimales: 2, niveau: x < 0.75 ? 'bon' : 'alerte', repere: 'Doit rester sous 0,75.' });
      }
      return r;
    },
  },
  {
    id: 'pont-fessier-tenu',
    nom: 'Pont fessier tenu (une jambe)',
    famille: 'renfo',
    objectif: 'Comparer l’endurance des fessiers à gauche et à droite.',
    duree: 6,
    niveau: 'tous',
    materiel: ['Un tapis', 'Le chrono (intégré à la fiche)'],
    deroule: ['Ton client est en pont sur une jambe, l’autre tendue.', 'Il tient le bassin haut et droit le plus longtemps possible.', 'Arrête quand le bassin descend ou penche.', 'Les deux côtés.'],
    champs: [{ id: 'temps', libelle: 'Temps tenu', type: 'temps', unite: 's', min: 0, max: 300, cotes: true }],
    chrono: { type: 'libre' },
    mieux: 'haut',
    calcul: (v) => {
      const g = num(v, 'tempsG');
      const d = num(v, 'tempsD');
      const r: Resultat[] = [];
      if (g !== undefined) r.push({ libelle: 'Gauche', valeur: g, unite: 's', decimales: 0, principal: true, niveau: seuils(g, [30, 60, 90]) });
      if (d !== undefined) r.push({ libelle: 'Droite', valeur: d, unite: 's', decimales: 0, principal: g === undefined, niveau: seuils(d, [30, 60, 90]) });
      const a = asymetrie(g, d);
      if (a) r.push(a);
      return r;
    },
  },
];
