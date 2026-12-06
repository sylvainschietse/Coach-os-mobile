import { describe, expect, it } from 'vitest';

import {
  ajouterEnchaine,
  annulerDernier,
  bilanEnchaine,
  demarrer,
  ecart,
  ENCHAINES_TYPES,
  enchaineFaitValide,
  estimationDepuisDemi,
  etatChrono,
  lireObjectif,
  lireReglagesHyrox,
  quantiteSeance,
  repartir,
  segments,
  STATIONS_HYROX,
  suivant,
  tempsPropose,
  tempsSegments,
  type EnchaineFait,
} from '@/domain/hyrox';
import { dernierTestHyrox } from '@/domain/hyrox-client';
import type { TestClient } from '@/domain/tests-client';
import { protocole, resultatPrincipal } from '@/domain/tests-physiques';

const demi = {
  totalS: 40 * 60,
  stations: { ski: 150, poussee: 100, tirage: 130, burpees: 150, rameur: 150, farmer: 60, fentes: 130, wallballs: 180 },
};

describe('HYROX : ateliers', () => {
  it('a les 8 ateliers dans l’ordre de la course, avec des charges pour chaque catégorie', () => {
    expect(STATIONS_HYROX.map((s) => s.id)).toEqual(['ski', 'poussee', 'tirage', 'burpees', 'rameur', 'farmer', 'fentes', 'wallballs']);
    for (const s of STATIONS_HYROX) {
      expect(s.consignes.length).toBeGreaterThan(0);
      if (s.charges) expect(Object.keys(s.charges)).toHaveLength(4);
    }
    expect(STATIONS_HYROX.find((s) => s.id === 'poussee')!.charges!['open-femme']).toBe('102 kg');
  });

  it('réduit la quantité d’un atelier pour l’entraînement', () => {
    expect(quantiteSeance('ski', 0.5)).toBe('500 m');
    expect(quantiteSeance('wallballs', 0.25)).toBe('25 rép.');
    expect(quantiteSeance('poussee', 0.25)).toBe('15 m');
  });
});

describe('HYROX : temps cible', () => {
  it('découpe 1 h 30 en transitions, 8 km et ateliers, sans perdre de temps', () => {
    const r = repartir(5400)!;
    const somme = r.roxzoneS + r.courseS + r.stations.reduce((a, s) => a + s.tempsS, 0);
    expect(somme).toBeCloseTo(5400);
    expect(r.kmS).toBeGreaterThan(300);
    expect(r.kmS).toBeLessThan(360);
    expect(r.pctVma).toBeUndefined();
  });

  it('compare l’allure à la VMA', () => {
    const r = repartir(5400, { vma: 15 })!;
    expect(r.pctVma).toBeGreaterThan(65);
    expect(r.pctVma).toBeLessThan(80);
    expect(repartir(3600, { vma: 13 })!.avis).toMatch(/ambitieux/);
  });

  it('refuse un temps absurde', () => {
    expect(repartir(600)).toBeUndefined();
    expect(repartir(6 * 3600)).toBeUndefined();
  });

  it('suit le test quand il existe : un atelier plus lent pèse plus', () => {
    const lent = { ...demi, stations: { ...demi.stations, wallballs: 400 } };
    const a = repartir(5400, { demi })!.stations.find((s) => s.id === 'wallballs')!.tempsS;
    const b = repartir(5400, { demi: lent })!.stations.find((s) => s.id === 'wallballs')!.tempsS;
    expect(b).toBeGreaterThan(a);
  });

  it('propose un temps depuis le test, sinon depuis la VMA', () => {
    expect(tempsPropose({ demi })!.source).toMatch(/test/);
    const v = tempsPropose({ vma: 14 })!;
    expect(v.source).toMatch(/VMA/);
    expect(v.temps % 60).toBe(0);
    expect(tempsPropose({ vma: 14, categorie: 'pro-homme' })!.temps).toBeGreaterThan(v.temps);
    expect(tempsPropose({})).toBeUndefined();
  });

  it('estime une course entière à plus du double de la demi-simulation', () => {
    expect(estimationDepuisDemi(demi)!).toBeGreaterThan(2 * demi.totalS);
    expect(estimationDepuisDemi({ totalS: 2400, stations: { ski: 100 } })).toBeUndefined();
  });

  it('lit un temps saisi par le coach', () => {
    expect(lireObjectif('1:30:00')).toBe(5400);
    expect(lireObjectif('1:25')).toBe(5100);
    expect(lireObjectif('1h30')).toBe(5400);
    expect(lireObjectif('85')).toBe(5100);
    expect(lireObjectif('abc')).toBeUndefined();
  });
});

describe('HYROX : test demi-simulation', () => {
  const valeurs = { total: demi.totalS, ...Object.fromEntries(Object.entries(demi.stations).map(([k, v]) => [`st_${k}`, v])) };
  const tests: TestClient[] = [
    { id: 'a', clientId: 'c', date: '2026-10-01', mesures: {}, protocoles: [{ protocole: 'hyrox-demi', valeurs: { ...valeurs, total: 2700 }, profil: {} }] },
    { id: 'b', clientId: 'c', date: '2026-11-15', mesures: {}, protocoles: [{ protocole: 'hyrox-demi', valeurs, profil: {} }] },
  ];

  it('est dans le catalogue et donne le temps estimé en résultat principal', () => {
    const t = protocole('hyrox-demi')!;
    expect(t.mieux).toBe('bas');
    const p = resultatPrincipal({ protocole: 'hyrox-demi', valeurs, profil: {} })!;
    expect(p.libelle).toBe('Temps HYROX estimé');
    expect(p.valeur).toBeGreaterThan(80);
  });

  it('retrouve le dernier test HYROX du client', () => {
    const d = dernierTestHyrox(tests)!;
    expect(d.date).toBe('2026-11-15');
    expect(d.totalS).toBe(2400);
    expect(d.stations.wallballs).toBe(180);
    expect(dernierTestHyrox([])).toBeUndefined();
  });
});

describe('HYROX : séance enchaînée', () => {
  const config = ENCHAINES_TYPES[1].config;

  it('alterne course et atelier, avec les temps visés', () => {
    const s = segments(config, repartir(5400));
    expect(s).toHaveLength(config.stations.length * 2);
    expect(s[0].type).toBe('course');
    expect(s[1].type).toBe('atelier');
    expect(s[0].viseS).toBeGreaterThan(0);
    expect(segments(config)[0].viseS).toBeUndefined();
  });

  it('chronomètre chaque segment à partir des heures (juste même écran verrouillé)', () => {
    let ch = demarrer(0);
    ch = suivant(ch, 4, 300_000);
    ch = suivant(ch, 4, 420_000);
    expect(tempsSegments(ch)).toEqual([300, 120]);
    expect(etatChrono(ch, 4, 450_000)).toMatchObject({ fini: false, index: 2, segmentS: 30, totalS: 450 });
    ch = annulerDernier(ch);
    expect(tempsSegments(ch)).toEqual([300]);
    ch = suivant(suivant(suivant(ch, 4, 500_000), 4, 600_000), 4, 700_000);
    expect(etatChrono(ch, 4, 900_000)).toMatchObject({ fini: true, totalS: 700 });
    expect(suivant(ch, 4, 800_000)).toBe(ch);
  });

  it('résume la séance et compare au visé', () => {
    const e: EnchaineFait = { date: '2026-12-06', config: { courseM: 1000, stations: ['ski', 'rameur'], dose: 0.5 }, temps: [330, 150, 340, 160] };
    expect(enchaineFaitValide(e)).toBe(true);
    const b = bilanEnchaine(e);
    expect(b.totalS).toBe(980);
    expect(b.allure).toBe('5:35 /km');
    expect(ecart(300, 330)!.texte).toBe('30 s plus vite');
    expect(ecart(400, 330)).toEqual({ texte: '1:10 de plus', mieux: false });
    expect(ajouterEnchaine(Array(12).fill(e), e)).toHaveLength(12);
  });

  it('relit des réglages abîmés sans planter', () => {
    expect(lireReglagesHyrox(null)).toEqual({ enchaines: [] });
    expect(lireReglagesHyrox({ categorie: 'elite', objectif_s: 12, enchaines: [{ date: 'x' }] })).toEqual({ categorie: undefined, objectifS: undefined, enchaines: [] });
    expect(lireReglagesHyrox({ categorie: 'open-femme', objectif_s: 5400, enchaines: [] }).categorie).toBe('open-femme');
  });
});
