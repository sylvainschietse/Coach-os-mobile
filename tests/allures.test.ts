import { describe, expect, it } from 'vitest';

import { allureDansTexte, allureLisible, partVma, previsions, tempsPrevu, vmaDepuisCourse, zonesDe } from '@/domain/allures';
import { cardioDansTexte, vmaActuelle, vmaDuPassage, zonesCardioActuelles, zonesCardioDuPassage } from '@/domain/allures-client';
import { appliquerCycle } from '@/domain/entrainement';
import type { LignePrescription } from '@/domain/types';
import type { TestClient } from '@/domain/tests-client';
import { resultatPrincipal } from '@/domain/tests-physiques';

const profil = { sexe: 'femme' as const, age: 35, poids: 60, taille: 165 };

describe('allures depuis la VMA', () => {
  it('donne l’allure au km de chaque zone, de la plus lente à la plus rapide', () => {
    const z = zonesDe(15);
    expect(z[0].id).toBe('recup');
    // Endurance 65–75 % de 15 km/h : 11,25 km/h = 5:20 /km, 9,75 km/h = 6:09 /km.
    expect(z.find((x) => x.id === 'endurance')!.allure).toBe('5:20–6:09 /km');
    expect(z.at(-1)!.id).toBe('vma-courte');
  });

  it('écrit une allure lisible', () => {
    expect(allureLisible(307)).toBe('5:07');
    expect(allureLisible(359.6)).toBe('6:00');
  });

  it('tient moins de % de VMA quand l’effort dure plus longtemps', () => {
    expect(partVma(6)).toBe(100);
    expect(partVma(25)).toBeCloseTo(91.5);
    expect(partVma(60)).toBe(86);
    expect(partVma(600)).toBe(71);
  });

  it('estime la VMA depuis une course et retrouve le même temps en sens inverse', () => {
    const vma = vmaDepuisCourse(10000, 50 * 60)!;
    expect(vma).toBeGreaterThan(13.5);
    expect(vma).toBeLessThan(14);
    expect(Math.abs(tempsPrevu(vma, 10000) - 3000)).toBeLessThan(30);
    expect(vmaDepuisCourse(0, 100)).toBeUndefined();
    // 5 km en 10 min : impossible, la VMA dépasse les bornes.
    expect(vmaDepuisCourse(5000, 600)).toBeUndefined();
  });

  it('prévoit des temps cohérents : le marathon est plus de deux fois le semi', () => {
    const p = previsions(14);
    const semi = p.find((x) => x.id === 'semi')!.temps;
    const marathon = p.find((x) => x.id === 'marathon')!.temps;
    expect(marathon / semi).toBeGreaterThan(2.05);
    expect(p[0].tempsTexte).toMatch(/^\d+:\d{2}$/);
    expect(p[3].tempsTexte).toMatch(/^\d h \d{2}$/);
  });

  it('lit un % VMA écrit par le coach', () => {
    expect(allureDansTexte('Footing 65–75 % VMA', 15)).toMatchObject({ min: 65, max: 75, texte: '5:20–6:09 /km' });
    expect(allureDansTexte('6 × 3 min à 90 % de VMA', 15)).toMatchObject({ min: 90, max: 90, texte: '4:27 /km' });
    expect(allureDansTexte('30/30 à 100-105% VMA', 15)).toMatchObject({ min: 100, max: 105 });
    expect(allureDansTexte('On peut parler en courant', 15)).toBeNull();
    expect(allureDansTexte('65–75 % VMA', undefined)).toBeNull();
  });
});

describe('VMA du client', () => {
  const test = (date: string, protocoles: TestClient['protocoles']): TestClient => ({ id: date, clientId: 'c', date, mesures: {}, protocoles });

  it('prend le dernier test qui donne une VMA', () => {
    const tests = [
      test('2026-10-01', [{ protocole: 'demi-cooper', valeurs: { distance: 1300 }, profil }]),
      test('2026-11-15', [{ protocole: 'vameval', valeurs: { palier: 12 }, profil }]),
      test('2026-12-01', [{ protocole: 'ruffier-dickson', valeurs: { p0: 60, p1: 120, p2: 80 }, profil }]),
    ];
    const v = vmaActuelle(tests)!;
    expect(v.date).toBe('2026-11-15');
    expect(v.source).toContain('VAMEVAL');
  });

  it('demi-Cooper : 1 300 m en 6 min = 13 km/h', () => {
    expect(vmaDuPassage({ protocole: 'demi-cooper', valeurs: { distance: 1300 }, profil })).toBe(13);
  });

  it('chrono d’une course récente : un 10 km en 50 min donne une VMA autour de 13,8', () => {
    const p = { protocole: 'chrono-course', valeurs: { distance: 10000, temps: 3000 }, profil };
    expect(resultatPrincipal(p)?.libelle).toBe('VMA estimée');
    expect(vmaDuPassage(p)).toBeCloseTo(13.8, 0);
  });

  it('rien sans test de VMA', () => {
    expect(vmaActuelle([])).toBeUndefined();
  });
});

describe('cycles des lignes de course', () => {
  it('applique la variante même sans RIR (course, marche)', () => {
    const variante = (series: number) => ({ series, repetitions: '5 min', recuperationS: 0, rir: null, chargeIntensite: '', tempo: '', consignes: `Cycle ${series}`, progressionPrevue: '' });
    const l = {
      id: 'l',
      exercice: { id: 'e', nom: 'Course à pied', mesures: ['duree'] },
      series: 1,
      consignes: 'Cycle 1',
      cycles: [variante(1), variante(2), variante(3), variante(4)],
    } as unknown as LignePrescription;
    const c3 = appliquerCycle(l, 3);
    expect(c3.series).toBe(3);
    expect(c3.consignes).toBe('Cycle 3');
    expect(c3.rir).toBeUndefined();
  });
});

describe('zones cardio dans une séance', () => {
  const karvonen = { protocole: 'karvonen', valeurs: { repos: 60, max: 190 }, profil };
  it('lit les 5 zones du test Karvonen', () => {
    const z = zonesCardioDuPassage(karvonen)!;
    expect(z).toHaveLength(5);
    // Zone 2 : 60 + 130 × 0,6 = 138 à 60 + 130 × 0,7 = 151 bpm.
    expect(z[1]).toEqual({ zone: 2, min: 138, max: 151 });
  });
  it('transforme « zone 2 cardio » et « zone 4–5 cardio » en pouls', () => {
    const z = zonesCardioDuPassage(karvonen);
    expect(cardioDansTexte('Footing 65–75 % VMA · zone 2 cardio', z)?.texte).toBe('138–151 bpm');
    expect(cardioDansTexte('Côte : effort 8/10 · zone 4–5 cardio', z)?.texte).toBe('164–190 bpm');
    expect(cardioDansTexte('Côte : effort 8/10', z)).toBeNull();
    expect(cardioDansTexte('zone 2 cardio', undefined)).toBeNull();
  });
  it('prend le test Karvonen le plus récent', () => {
    const tests = [
      { id: 'a', date: '2026-01-10', protocoles: [{ ...karvonen, valeurs: { repos: 70, max: 180 } }] },
      { id: 'b', date: '2026-03-10', protocoles: [karvonen] },
    ] as unknown as TestClient[];
    expect(zonesCardioActuelles(tests)?.date).toBe('2026-03-10');
    expect(zonesCardioActuelles([])).toBeUndefined();
  });
});
