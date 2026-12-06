// Test HYROX : une demi-simulation guidée (8 × 500 m de course, chacun suivi d'une moitié d'atelier). Elle donne un
// temps de référence par atelier et une estimation du temps sur une course entière (avis d'entraîneur).
import { dureeCourse } from '../allures';
import { estimationDepuisDemi, STATIONS_HYROX } from '../hyrox';
import { num, type ChampTest, type ProtocoleTest, type Resultat } from './types';

const DEMI: Record<string, string> = {
  ski: '500 m',
  poussee: '25 m',
  tirage: '25 m',
  burpees: '40 m',
  rameur: '500 m',
  farmer: '100 m',
  fentes: '50 m',
  wallballs: '50 rép.',
};

export const champStation = (id: string) => `st_${id}`;

const champs: ChampTest[] = [
  { id: 'total', libelle: 'Temps total (du départ à l’arrivée)', type: 'temps', unite: 's', min: 600, max: 7200, aide: 'Le chrono qui a tourné tout le test, transitions comprises' },
  ...STATIONS_HYROX.map((s) => ({ id: champStation(s.id), libelle: `${s.nom} · ${DEMI[s.id]}`, type: 'temps' as const, unite: 's', min: 15, max: 1800 })),
];

export const HYROX_TESTS: ProtocoleTest[] = [
  {
    id: 'hyrox-demi',
    nom: 'Test HYROX (demi-simulation)',
    famille: 'cardio',
    objectif: 'Mesurer son temps sur chaque atelier HYROX et estimer son temps sur une course entière, avec une demi-course guidée.',
    duree: 50,
    niveau: 'sportif',
    materiel: ['Un parcours de 500 m (piste, route ou tapis)', 'Ski erg et rameur', 'Un traîneau et sa corde', 'Kettlebells ou haltères', 'Un sac lesté', 'Un médecine-ball et un mur', 'Le chrono de la fiche'],
    deroule: [
      'Échauffement de 15 minutes : footing, quelques accélérations et 2 ou 3 répétitions de chaque atelier.',
      'Le chrono démarre : 500 m de course, puis la moitié du premier atelier (500 m de ski erg).',
      'On enchaîne dans l’ordre de la course : 500 m de course avant chaque atelier, sans pause.',
      'Ateliers : ski erg 500 m, poussée de traîneau 25 m, tirage 25 m, burpees saut en longueur 40 m, rameur 500 m, farmer carry 100 m, fentes sac lesté 50 m, wall balls 50.',
      'Utiliser les charges de sa catégorie (Open ou Pro).',
      'Noter le temps total, puis le temps passé à chaque atelier.',
    ],
    conseils: [
      'Un partenaire qui note les temps de chaque atelier rend le test bien plus précis.',
      'À refaire dans les mêmes conditions en fin de préparation, 2 à 3 semaines avant la course.',
      'Partir à l’allure prévue pour la course, pas plus vite : le but est de trouver ses points faibles.',
    ],
    securite: ['Réservé à quelqu’un qui court déjà 30 minutes sans s’arrêter.', 'Arrêter en cas de douleur dans la poitrine, de vertige ou de malaise.'],
    champs,
    chrono: { type: 'libre' },
    mieux: 'bas',
    source: 'Test écrit pour Coach Os ; estimation de la course entière : avis d’entraîneur',
    calcul: (v) => {
      const total = num(v, 'total');
      if (total === undefined) return [];
      const stations = Object.fromEntries(STATIONS_HYROX.map((s) => [s.id, num(v, champStation(s.id))]));
      const ateliers = Object.values(stations).reduce<number>((a, b) => a + (b ?? 0), 0);
      const r: Resultat[] = [];
      const estimation = estimationDepuisDemi({ totalS: total, stations });
      if (estimation !== undefined)
        r.push({ libelle: 'Temps HYROX estimé', valeur: Math.round(estimation / 60), unite: 'min', decimales: 0, principal: true, repere: `Environ ${dureeCourse(estimation)} sur une course entière, si la préparation suit.` });
      r.push({ libelle: 'Temps du test', valeur: Math.round(total / 6) / 10, unite: 'min', decimales: 1 });
      if (ateliers > 0 && ateliers < total) {
        r.push({ libelle: 'Course et transitions', valeur: Math.round((total - ateliers) / 6) / 10, unite: 'min', decimales: 1 });
        r.push({ libelle: 'Part de la course', valeur: Math.round(((total - ateliers) / total) * 100), unite: '%', decimales: 0, repere: 'Autour de 55 à 60 % chez la plupart des amateurs.' });
      }
      return r;
    },
  },
];
