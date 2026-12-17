// Vitesse et agilité : sprints, changements de direction, répétition de sprints.
import { arrondir, num, seuils, type ProtocoleTest, type Resultat } from './types';

const SPRINT_SECU = ['Échauffement complet (10 minutes et quelques accélérations) avant de sprinter.', 'Arrêter au moindre tiraillement à l’arrière de la cuisse.'];

const sprint = (m: number, homme: [number, number, number], femme: [number, number, number]): ProtocoleTest => ({
  id: `sprint-${m}`,
  nom: `Sprint ${m} m`,
  famille: 'vitesse',
  objectif: m <= 10 ? `Mesurer l’accélération sur ${m} mètres : le démarrage.` : `Mesurer la vitesse sur ${m} mètres.`,
  duree: 10,
  niveau: 'tous',
  materiel: [`Un couloir de ${m + 10} m`, 'Deux plots', 'Le chrono (intégré à la fiche) ou des cellules'],
  deroule: ['Ton client part arrêté, pied avant 50 cm derrière la ligne.', 'Il part quand il veut : le chrono démarre au premier mouvement.', `Il sprinte à fond jusqu’après la ligne des ${m} m.`, '2 ou 3 essais avec 2 minutes de repos, garde le meilleur.'],
  securite: SPRINT_SECU,
  champs: [{ id: 'temps', libelle: 'Temps', type: 'temps', unite: 's', min: 1, max: 30 }],
  besoin: ['sexe'],
  chrono: { type: 'libre' },
  mieux: 'bas',
  calcul: (v, p) => {
    const t = num(v, 'temps');
    if (!t) return [];
    const s = p.sexe === 'femme' ? femme : homme;
    return [
      { libelle: 'Temps', valeur: arrondir(t, 2), unite: 's', decimales: 2, principal: true, niveau: seuils(t, s, 'bas'), repere: `Repère : ${String(s[1]).replace('.', ',')} s, c’est bien ; ${String(s[0]).replace('.', ',')} s, c’est excellent.` },
      { libelle: 'Vitesse moyenne', valeur: arrondir((m / t) * 3.6), unite: 'km/h' },
    ];
  },
});

const agilite = (id: string, nom: string, objectif: string, materiel: string[], deroule: string[], homme: [number, number, number], femme: [number, number, number], source?: string): ProtocoleTest => ({
  id,
  nom,
  famille: 'vitesse',
  objectif,
  duree: 10,
  niveau: 'tous',
  materiel: [...materiel, 'Le chrono (intégré à la fiche)'],
  deroule: [...deroule, '2 essais avec 2 minutes de repos, garde le meilleur.'],
  securite: SPRINT_SECU,
  champs: [{ id: 'temps', libelle: 'Temps', type: 'temps', unite: 's', min: 3, max: 60 }],
  besoin: ['sexe'],
  chrono: { type: 'libre' },
  mieux: 'bas',
  source,
  calcul: (v, p) => {
    const t = num(v, 'temps');
    if (!t) return [];
    const s = p.sexe === 'femme' ? femme : homme;
    return [{ libelle: 'Temps', valeur: arrondir(t, 2), unite: 's', decimales: 2, principal: true, niveau: seuils(t, s, 'bas'), repere: `Repère : ${String(s[1]).replace('.', ',')} s, c’est bien.` }];
  },
});

export const VITESSE: ProtocoleTest[] = [
  sprint(5, [1.05, 1.15, 1.3], [1.15, 1.27, 1.42]),
  sprint(10, [1.75, 1.9, 2.1], [1.95, 2.1, 2.3]),
  sprint(20, [3, 3.2, 3.45], [3.35, 3.6, 3.9]),
  sprint(30, [4.1, 4.4, 4.75], [4.6, 4.95, 5.3]),
  sprint(40, [5.2, 5.6, 6], [5.9, 6.3, 6.8]),
  agilite('t-test', 'T-test d’agilité', 'Mesurer la capacité à sprinter, se déplacer en pas chassés et reculer : les changements de direction.', ['4 plots en T : 10 m tout droit, puis 5 m de chaque côté'], [
    'Ton client sprinte jusqu’au plot du milieu (10 m) et le touche.',
    'Pas chassés à gauche jusqu’au plot (5 m), puis à droite jusqu’à l’autre (10 m), puis retour au milieu.',
    'Il revient en courant en arrière jusqu’au départ.',
  ], [9.5, 10.5, 11.5], [10.5, 11.5, 12.5], 'Semenick, 1990'),
  agilite('illinois', 'Test d’agilité de l’Illinois', 'Mesurer l’agilité sur un parcours en slalom de 10 m sur 5 m.', ['8 plots : 4 aux coins d’un rectangle de 10 × 5 m, 4 en ligne au milieu, espacés de 3,3 m'], [
    'Ton client part allongé sur le ventre, mains au niveau des épaules.',
    'Au top, il se lève et suit le parcours : aller-retour, slalom entre les plots du milieu à l’aller et au retour, puis dernier aller-retour.',
  ], [15.2, 16.2, 18.1], [17, 18, 21.7], 'Getchell, 1979'),
  agilite('pro-agility', 'Navette 5-10-5 (pro agility)', 'Mesurer la vitesse de changement de direction sur 20 m.', ['3 lignes espacées de 5 m'], [
    'Ton client part sur la ligne du milieu, en appui sur une main.',
    'Il court 5 m d’un côté, touche la ligne, court 10 m de l’autre côté, touche la ligne, puis revient au milieu.',
  ], [4.4, 4.7, 5.1], [4.9, 5.2, 5.6]),
  agilite('navette-4x10', 'Navette 4 × 10 m', 'Mesurer la vitesse et l’agilité avec 4 allers-retours sur 10 m.', ['2 lignes à 10 m', '2 éponges ou petits objets'], [
    'Ton client court chercher un objet sur la ligne d’en face et le ramène.',
    'Il repart chercher le second et le ramène : 4 × 10 m au total.',
  ], [10.2, 11, 12], [11, 12, 13], 'Eurofit'),
  {
    id: 'rsa',
    nom: 'Répétition de sprints (6 × 30 m)',
    famille: 'vitesse',
    objectif: 'Mesurer la capacité à répéter des sprints avec peu de récupération : la résistance à la fatigue.',
    duree: 10,
    niveau: 'sportif',
    materiel: ['Un couloir de 40 m', 'Le chrono (intégré à la fiche)'],
    deroule: ['Ton client sprinte 30 m à fond.', 'Il récupère 20 secondes en trottinant jusqu’au départ.', 'Il enchaîne 6 sprints. Note chaque temps.'],
    securite: SPRINT_SECU,
    champs: [1, 2, 3, 4, 5, 6].map((i) => ({ id: `s${i}`, libelle: `Sprint ${i}`, type: 'temps' as const, unite: 's', min: 3, max: 10 })),
    chrono: { type: 'libre' },
    mieux: 'bas',
    source: 'Fitzsimons, 1993 ; indice de Glaister, 2008',
    calcul: (v) => {
      const t = [1, 2, 3, 4, 5, 6].map((i) => num(v, `s${i}`));
      if (t.some((x) => x === undefined)) return [];
      const temps = t as number[];
      const total = temps.reduce((a, b) => a + b, 0);
      const meilleur = Math.min(...temps);
      const fatigue = (total / (meilleur * 6) - 1) * 100;
      return [
        { libelle: 'Indice de fatigue', valeur: arrondir(fatigue), unite: '%', principal: true, niveau: seuils(fatigue, [3, 5, 8], 'bas'), repere: 'Moins de 5 % : très bonne capacité à répéter les efforts.' },
        { libelle: 'Temps total', valeur: arrondir(total, 2), unite: 's', decimales: 2 },
        { libelle: 'Meilleur sprint', valeur: arrondir(meilleur, 2), unite: 's', decimales: 2 },
      ] as Resultat[];
    },
  },
  {
    id: 'reaction-baton',
    nom: 'Temps de réaction (bâton qui tombe)',
    famille: 'vitesse',
    objectif: 'Mesurer le temps de réaction en rattrapant une règle lâchée sans prévenir.',
    duree: 5,
    niveau: 'tous',
    materiel: ['Une règle de 50 cm'],
    deroule: ['Ton client a l’avant-bras posé sur une table, main ouverte au bord.', 'Tiens la règle au-dessus de sa main, le zéro entre ses doigts.', 'Lâche-la sans prévenir : il la rattrape le plus vite possible.', 'Note la distance. 5 essais, garde la moyenne.'],
    champs: [{ id: 'distance', libelle: 'Distance moyenne', unite: 'cm', min: 1, max: 50 }],
    mieux: 'bas',
    calcul: (v) => {
      const d = num(v, 'distance');
      if (!d) return [];
      const ms = Math.sqrt((2 * d) / 100 / 9.81) * 1000;
      return [{ libelle: 'Temps de réaction', valeur: Math.round(ms), unite: 'ms', decimales: 0, principal: true, niveau: seuils(ms, [150, 190, 230], 'bas'), repere: 'Autour de 200 ms : dans la moyenne.' }];
    },
  },
];
