import { describe, expect, it } from 'vitest';

import {
  avecSansMateriel,
  estimerMinutes,
  RAISON_SANS_MATERIEL,
  remplacementsSansMateriel,
  roleBloc,
  sansMateriel,
  texteAdaptation,
  versionCourte,
} from '../src/domain/seance-adaptee';
import type { Bloc, Exercice, LignePrescription, Seance } from '../src/domain/types';

const exo = (id: string, nom: string, muscles: string[], materiel: string[], famille?: string, mesures: Exercice['mesures'] = ['charge', 'repetitions']): Exercice => ({
  id,
  nom,
  mesures,
  muscles,
  materiel,
  famille,
});
const ligne = (id: string, e: Exercice, extra: Partial<LignePrescription> = {}): LignePrescription => ({ id, exercice: e, series: 3, repetitionsMin: 12, recuperationS: 90, phase: 'Principal', ...extra });
const bloc = (id: string, titre: string, lignes: LignePrescription[], extra: Partial<Bloc> = {}): Bloc => ({ id, titre, lignes, ...extra });

const cercles = exo('m1', 'Cercles d’épaule', ['Épaules'], ['Aucun'], undefined, ['repetitions']);
const deadBug = exo('a1', 'Dead bug', ['Abdominaux'], ['Poids du corps'], undefined, ['duree']);
const couche = exo('d1', 'Développé couché — barre', ['Pectoraux', 'Triceps'], ['Barre', 'Banc'], 'Poussées horizontales');
const incline = exo('d2', 'Développé incliné — haltères', ['Pectoraux', 'Épaules'], ['Haltères', 'Banc'], 'Poussées horizontales');
const ecarte = exo('d3', 'Écarté poulie', ['Pectoraux'], ['Poulie'], 'Isolation pectoraux');
const curl = exo('c1', 'Curl haltères', ['Biceps'], ['Haltères'], 'Bras');
const pompes = exo('p1', 'Pompes', ['Pectoraux', 'Triceps'], ['Poids du corps'], 'Poussées horizontales', ['repetitions']);
const pompesInclinees = exo('p2', 'Pompes pieds surélevés', ['Pectoraux', 'Épaules'], ['Poids du corps', 'Chaise'], 'Poussées horizontales', ['repetitions']);

/** Comme les modèles : mobilité, abdos, référence, compléments, bras. ~60 min annoncées par le coach. */
const seance: Seance = {
  id: 's',
  titre: 'Pectoraux · Biceps',
  dureeMin: 60,
  blocs: [
    bloc('b1', '1 · Mobilité spécifique', [ligne('l1', cercles, { series: 1, repetitionsMin: 6, recuperationS: 15, phase: 'Échauffement' })]),
    bloc('b2', '2 · Abdos · 4 min · 20/10', [ligne('l2', deadBug, { series: 4, dureeS: 20, repetitionsMin: undefined, recuperationS: 10, phase: 'Échauffement' })]),
    bloc('b3', '3 · Mouvement de référence', [ligne('l3', couche, { recuperationS: 150 })]),
    bloc('b4', '4 · Compléments', [ligne('l4', incline, { recuperationS: 120 }), ligne('l5', ecarte, { recuperationS: 75 })]),
    bloc('b5', '5 · Bras', [ligne('l6', curl, { recuperationS: 75 })]),
  ],
};

describe('durée estimée', () => {
  it('se recale sur la durée annoncée par le coach', () => {
    expect(estimerMinutes(seance)).toBe(60);
    expect(estimerMinutes({ ...seance, dureeMin: undefined })).toBeLessThan(60);
  });
});

describe('rôle des blocs', () => {
  it('reconnaît échauffement, abdos, référence, compléments et bras', () => {
    expect(seance.blocs.map((b, i) => roleBloc(b, i === 2))).toEqual(['echauffement', 'abdos', 'reference', 'complement', 'accessoire']);
  });
});

describe('version courte', () => {
  it('retire d’abord les bras, puis les abdos, et garde l’échauffement et la référence', () => {
    const v = versionCourte(seance, 45);
    expect(v.blocsRetires[0]).toBe('Bras');
    const ids = v.blocs.map((b) => b.id);
    expect(ids).toContain('b1');
    expect(ids).toContain('b3');
    expect(v.apresMin).toBeLessThanOrEqual(50);
    expect(v.depasse).toBe(false);
  });

  it('en 30 min : sans bras ni abdos, un seul complément, des séries en moins', () => {
    const v = versionCourte(seance, 30);
    expect(v.blocsRetires).toEqual(['Bras', 'Abdos · 4 min · 20/10']);
    expect(v.exercicesRetires).toEqual(['Écarté poulie']);
    expect(v.blocs.map((b) => b.id)).toEqual(['b1', 'b3', 'b4']);
    expect(v.blocs.flatMap((b) => b.lignes).every((l) => l.series >= 1)).toBe(true);
    expect(v.apresMin).toBeLessThanOrEqual(33);
  });

  it('les lignes gardent leur identifiant (la saisie ne bouge pas) et la séance d’origine n’est pas touchée', () => {
    const v = versionCourte(seance, 20);
    expect(v.blocs.flatMap((b) => b.lignes).map((l) => l.id)).toContain('l3');
    expect(seance.blocs[4].lignes).toHaveLength(1);
    expect(seance.blocs[2].lignes[0].series).toBe(3);
  });

  it('au plus court, ne retire jamais la référence ni l’échauffement, et le dit', () => {
    const v = versionCourte(seance, 5);
    expect(v.blocs.map((b) => b.id)).toEqual(['b1', 'b3']);
    expect(v.depasse).toBe(true);
  });

  it('une séance déjà assez courte reste telle quelle', () => {
    const v = versionCourte(seance, 120);
    expect(v.blocs).toHaveLength(5);
    expect(v.blocsRetires).toEqual([]);
    expect(v.seriesReduites).toEqual([]);
  });
});

describe('sans matériel', () => {
  const catalogue = [couche, incline, ecarte, curl, pompes, pompesInclinees, deadBug, cercles];

  it('reconnaît le matériel qu’on a partout', () => {
    expect(sansMateriel(pompesInclinees)).toBe(true);
    expect(sansMateriel(couche)).toBe(false);
    expect(sansMateriel({ materiel: [] })).toBe(true);
  });

  it('remplace par un exercice au poids du corps des mêmes muscles, sans prendre deux fois le même', () => {
    const lignes = seance.blocs.flatMap((b) => b.lignes);
    const { remplacements, sansEquivalent } = remplacementsSansMateriel(lignes, catalogue);
    expect(remplacements.l3.exercice.nom).toBe('Pompes');
    expect(remplacements.l4.exercice.nom).toBe('Pompes pieds surélevés');
    expect(remplacements.l3.raison).toBe(RAISON_SANS_MATERIEL);
    expect(remplacements.l3.exercice.mesures).toEqual(['repetitions']);
    // Déjà sans matériel : pas touché.
    expect(remplacements.l1).toBeUndefined();
    expect(remplacements.l2).toBeUndefined();
    // Aucun exercice des biceps au poids du corps dans ce catalogue.
    expect(sansEquivalent).toContain('Curl haltères');
  });

  it('garde les remplacements choisis à la main, et retire ceux de « Sans matériel » quand on revient en arrière', () => {
    const main = { l5: { exercice: { id: 'x', nom: 'Écarté élastique' }, raison: 'Machine prise' } };
    const auto = { l3: { exercice: { id: 'p1', nom: 'Pompes' }, raison: RAISON_SANS_MATERIEL }, l5: { exercice: { id: 'p2', nom: 'Autre' }, raison: RAISON_SANS_MATERIEL } };
    const avec = avecSansMateriel(main, auto);
    expect(avec.l5.raison).toBe('Machine prise');
    expect(avec.l3.exercice.nom).toBe('Pompes');
    expect(avecSansMateriel(avec, null)).toEqual(main);
  });
});

describe('ce que lit le coach', () => {
  it('résume la version courte et le sans matériel', () => {
    const v = versionCourte(seance, 30);
    const texte = texteAdaptation({ minutes: 30, sansMateriel: true }, v, 2);
    expect(texte).toContain('⏱ Version courte (30 min demandées');
    expect(texte).toContain('sans Bras, Abdos · 4 min · 20/10 et Écarté poulie');
    expect(texte).toContain('🏠 Sans matériel : 2 exercices au poids du corps.');
    expect(texteAdaptation(undefined, null, 0)).toBe('');
  });
});
