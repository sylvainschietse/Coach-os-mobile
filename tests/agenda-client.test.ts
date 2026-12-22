import { describe, expect, it } from 'vitest';

import { activitesFaites, choixRapides, detailCreneau, jourSousLeDoigt, joursDeLaSemaine, lignesDeSeance, seancesAPlacer } from '@/domain/agenda-client';
import { planifierRappels, PREFERENCES_PAR_DEFAUT, type ContexteRappels } from '@/domain/rappels';

describe('agenda du client', () => {
  it('donne les 7 jours de la semaine', () => {
    expect(joursDeLaSemaine('2026-12-14')).toEqual(['2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17', '2026-12-18', '2026-12-19', '2026-12-20']);
  });

  it('met d’abord les séances qui restent à placer, sans compter les annulées', () => {
    const r = seancesAPlacer(
      [
        { id: 'a', titre: 'Pectoraux' },
        { id: 'b', titre: 'Jambes' },
        { id: 'c', titre: 'Dos' },
      ],
      [
        { seanceId: 'a', statut: 'Prévue' },
        { seanceId: 'c', statut: 'Annulée' },
      ],
    );
    expect(r.map((x) => [x.id, x.placee])).toEqual([
      ['b', false],
      ['c', false],
      ['a', true],
    ]);
  });

  it('trouve le jour sous le doigt, même un peu à côté, et rien loin des lignes', () => {
    const zones = [
      { jour: 'lun', x: 60, y: 100, largeur: 300, hauteur: 48 },
      { jour: 'mar', x: 60, y: 154, largeur: 300, hauteur: 48 },
    ];
    expect(jourSousLeDoigt(zones, 200, 120)).toBe('lun');
    expect(jourSousLeDoigt(zones, 200, 152)).toBe('mar');
    expect(jourSousLeDoigt(zones, 30, 170)).toBe('mar');
    expect(jourSousLeDoigt(zones, 200, 300)).toBeNull();
    expect(jourSousLeDoigt(zones, 500, 120)).toBeNull();
  });

  it('propose les 3 prochains jours possibles, sans celui où la séance est déjà', () => {
    const possibles = ['2026-12-17', '2026-12-18', '2026-12-19', '2026-12-20', '2026-12-21'];
    expect(choixRapides('2026-12-17', possibles, '2026-12-17').map((x) => x.libelle)).toEqual(['Demain', 'sam. 19', 'dim. 20']);
    expect(choixRapides('2026-12-15', possibles, '2026-12-17')[0].libelle).toBe('Aujourd’hui');
  });

  it('écrit l’heure et le rappel sous une séance', () => {
    expect(detailCreneau({ date: '2026-12-18', heure: '18:30' }, '2026-12-17')).toBe('18:30 · rappel 1 h avant');
    expect(detailCreneau({ date: '2026-12-18' }, '2026-12-17')).toBe('Sans heure · rappel à 8 h');
    expect(detailCreneau({ date: '2026-12-16' }, '2026-12-17')).toMatch(/Pas faite/);
  });

  it('résume le contenu d’une séance en lignes courtes', () => {
    const r = lignesDeSeance({
      blocs: [
        {
          titre: 'Corps de séance',
          lignes: [
            { exercice: { nom: 'Squat' }, series: 4, repetitions: '8–10' },
            { exercice: { nom: 'Gainage' }, series: 3, dureeS: 45 },
            { exercice: { nom: 'Rameur' }, series: 1, dureeS: 600 },
          ],
        },
      ],
    });
    expect(r[0].exercices).toEqual(['Squat · 4 × 8–10', 'Gainage · 3 × 45 s', 'Rameur · 1 × 10 min']);
  });

  it('coche une activité prévue avec l’activité de la montre du même sport le même jour, une seule fois', () => {
    const prevues = [
      { id: 'p1', sport: 'course', date: '2026-12-18' },
      { id: 'p2', sport: 'course', date: '2026-12-18' },
      { id: 'p3', sport: 'autre', date: '2026-12-19' },
      { id: 'p4', sport: 'yoga', date: '2026-12-19' },
    ];
    const faites = activitesFaites(prevues, [
      { id: 'a1', sport: 'trail', jour: '2026-12-18' },
      { id: 'a2', sport: 'velo', jour: '2026-12-19' },
      { id: 'a3', sport: 'velo', jour: '2026-12-20' },
    ]);
    expect([...faites.entries()]).toEqual([
      ['p1', 'a1'],
      ['p3', 'a2'],
    ]);
  });
});

describe('rappels des séances placées dans l’agenda', () => {
  const maintenant = new Date('2026-12-17T09:00:00Z');
  const base: ContexteRappels = { maintenant, prenom: 'Léa', seances: [], rendezVous: [], repasDuJour: [], bilanFait: true, journalRepas: false };
  const prefs = { ...PREFERENCES_PAR_DEFAUT, repas: false, motivation: false, bilan: false, seances: true };

  it('rappelle 1 h avant une séance avec une heure, à 8 h sans heure', () => {
    const r = planifierRappels(prefs, {
      ...base,
      creneaux: [
        { id: 'c1', seanceId: 's1', titre: 'Jambes', date: '2026-12-17', heure: '18:30' },
        { id: 'c2', seanceId: '', titre: 'Padel', date: '2026-12-18' },
      ],
    }).filter((x) => x.genre === 'seance');
    expect(r.map((x) => [x.titre, x.quand.toISOString()])).toEqual([
      ['Jambes à 18h30', '2026-12-17T16:30:00.000Z'],
      ['Séance du jour', '2026-12-18T07:00:00.000Z'],
    ]);
  });

  it('ne rappelle plus le jour prévu par le programme quand la cliente a placé la séance elle-même cette semaine', () => {
    const r = planifierRappels(prefs, {
      ...base,
      seances: [{ id: 's1', titre: 'Jambes', datePrevue: '2026-12-18' }],
      creneaux: [{ id: 'c1', seanceId: 's1', titre: 'Jambes', date: '2026-12-19', heure: '10:00' }],
    }).filter((x) => x.genre === 'seance');
    expect(r.map((x) => x.id)).toEqual(['creneau-c1-2026-12-19-10:00']);
  });
});
