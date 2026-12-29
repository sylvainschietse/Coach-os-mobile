import { describe, expect, it } from 'vitest';

import {
  FAMILLES_TEST,
  TESTS_PHYSIQUES,
  champsManquants,
  chercherTests,
  ecrireTemps,
  lireTemps,
  palierBips,
  protocole,
  resultatPrincipal,
  resultats,
  type ProfilTest,
  type ProtocoleTest,
  type Valeurs,
} from '@/domain/tests-physiques';
import { FORMULES_1RM } from '@/domain/tests-physiques';

const homme: ProfilTest = { sexe: 'homme', age: 30, poids: 80, taille: 180 };
const femme: ProfilTest = { sexe: 'femme', age: 30, poids: 60, taille: 165 };

/** Une valeur plausible pour chaque case : le milieu des bornes, ou la dernière option. */
function remplir(t: ProtocoleTest): Valeurs {
  const v: Valeurs = {};
  for (const c of t.champs) {
    const x = c.type === 'choix' ? c.options![c.options!.length - 1] : ((c.min ?? 0) + (c.max ?? 100)) / 2;
    if (c.cotes) {
      v[`${c.id}G`] = x;
      v[`${c.id}D`] = typeof x === 'number' ? x * 0.9 : x;
    } else v[c.id] = x;
  }
  return v;
}

describe('catalogue des tests physiques', () => {
  it('chaque test a un id unique, une fiche complète et une famille connue', () => {
    const ids = new Set<string>();
    for (const t of TESTS_PHYSIQUES) {
      expect(ids.has(t.id), t.id).toBe(false);
      ids.add(t.id);
      expect(FAMILLES_TEST.some((f) => f.id === t.famille)).toBe(true);
      expect(t.objectif.length, t.id).toBeGreaterThan(20);
      expect(t.deroule.length, t.id).toBeGreaterThan(0);
      expect(t.materiel.length, t.id).toBeGreaterThan(0);
      expect(t.champs.length, t.id).toBeGreaterThan(0);
    }
    expect(TESTS_PHYSIQUES.length).toBeGreaterThan(90);
    for (const f of FAMILLES_TEST) expect(TESTS_PHYSIQUES.filter((t) => t.famille === f.id).length, f.id).toBeGreaterThan(5);
  });

  it('chaque calcul donne un résultat fini avec des valeurs plausibles, homme et femme', () => {
    for (const t of TESTS_PHYSIQUES) {
      for (const profil of [homme, femme]) {
        const r = resultats({ protocole: t.id, valeurs: remplir(t), profil });
        expect(r.length, `${t.id} ${profil.sexe}`).toBeGreaterThan(0);
        for (const x of r) expect(Number.isFinite(x.valeur), `${t.id} ${x.libelle}`).toBe(true);
        expect(resultatPrincipal({ protocole: t.id, valeurs: remplir(t), profil }), t.id).toBeDefined();
      }
    }
  });

  it('sans saisie, aucun résultat et les cases manquantes sont listées', () => {
    // Deurenberg se calcule avec le seul profil (poids et taille) : c'est voulu.
    for (const t of TESTS_PHYSIQUES.filter((x) => x.id !== 'deurenberg')) {
      expect(resultats({ protocole: t.id, valeurs: {}, profil: homme }), t.id).toEqual([]);
    }
    expect(champsManquants(protocole('cooper')!, {})).toEqual(['Distance parcourue']);
    expect(champsManquants(protocole('cooper')!, { distance: 2400 })).toEqual([]);
  });
});

describe('formules', () => {
  const principal = (id: string, valeurs: Valeurs, profil = homme) => resultatPrincipal({ protocole: id, valeurs, profil })!.valeur;

  it('Cooper : 2 800 m donnent environ 51 ml/kg/min', () => {
    expect(principal('cooper', { distance: 2800 })).toBeCloseTo(51.3, 1);
  });

  it('Léger : palier 10 → 13 km/h', () => {
    expect(principal('leger-navette', { palier: 10 })).toBe(13);
  });

  it('Ruffier : (60 + 120 + 80 − 200) / 10 = 6', () => {
    expect(principal('ruffier-dickson', { p0: 60, p1: 120, p2: 80 })).toBe(6);
  });

  it('1RM : Brzycki à 100 kg × 5 donne 112,5 kg', () => {
    expect(FORMULES_1RM.find((f) => f.id === 'brzycki')!.f(100, 5)).toBeCloseTo(112.5, 1);
    const m = principal('1rm-squat', { charge: 100, reps: 5 });
    expect(m).toBeGreaterThan(110);
    expect(m).toBeLessThan(118);
  });

  it('1RM : une seule répétition à 125 kg, c’est 125 kg (pas 127,5)', () => {
    expect(principal('1rm-squat', { charge: 125, reps: 1 })).toBe(125);
    expect(principal('1rm-libre', { charge: 125, reps: 1 })).toBe(125);
  });

  it('Jackson-Pollock 3 plis homme : somme 60 mm à 30 ans ≈ 17,6 %', () => {
    expect(principal('jackson-pollock-3', { pectoral: 15, abdominal: 25, cuisse: 20 })).toBeCloseTo(17.6, 0);
  });

  it('IMC : 80 kg pour 1,80 m = 24,7', () => {
    expect(principal('imc', { poids: 80, taille: 180 })).toBeCloseTo(24.7, 1);
  });

  it('asymétrie gauche / droite signalée au-delà de 10 %', () => {
    const r = resultats({ protocole: 'triple-saut', valeurs: { distanceG: 600, distanceD: 500 }, profil: homme });
    expect(r.find((x) => x.libelle.startsWith('Écart'))!.niveau).toBe('alerte');
  });

  it('Y-Balance : score composite', () => {
    const r = resultats({ protocole: 'y-balance', valeurs: { jambe: 90, avantG: 70, arriereIntG: 100, arriereExtG: 100 }, profil: homme });
    expect(r[0].valeur).toBeCloseTo(100, 0);
  });

  it('FMS : une douleur passe en alerte', () => {
    const v: Valeurs = { squat: '3', haies: '2', fente: '2', epaules: '0', jambe: '3', pompe: '2', rotation: '2' };
    expect(resultatPrincipal({ protocole: 'fms', valeurs: v, profil: homme })!.niveau).toBe('alerte');
  });
});

describe('outils', () => {
  it('lit et écrit les temps', () => {
    expect(lireTemps('1:30')).toBe(90);
    expect(lireTemps('12,5')).toBe(12.5);
    expect(lireTemps('a')).toBeUndefined();
    expect(ecrireTemps(90)).toBe('1:30');
    expect(ecrireTemps(4.25)).toBe('4,25');
  });

  it('trouve un test sans tenir compte des accents', () => {
    expect(chercherTests('leger').some((t) => t.id === 'leger-navette')).toBe(true);
    expect(chercherTests('gainage', 'renfo').length).toBeGreaterThan(0);
  });

  it('calcule le rythme des bips', () => {
    const { vitesse, intervalle } = palierBips({ depart: 8.5, gain: 0.5, palier: 60, navette: 20 }, 1);
    expect(vitesse).toBe(8.5);
    expect(intervalle).toBeCloseTo(8.47, 1);
  });
});
