import { describe, expect, it } from 'vitest';

import { envoiBalance, estDeLaBalance, mensurationsDepuisBalance, peseesParJour, type Pesee } from '../src/domain/balance';
import type { Mensuration } from '../src/domain/types';

let n = 0;
const id = () => `id-${++n}`;

describe('balance connectée', () => {
  it('garde la première pesée du jour (heure de Paris), poids et masse grasse écrits à part', () => {
    const pesees: Pesee[] = [
      { instant: '2026-11-28T07:10:00Z', poidsKg: 72.46 },
      { instant: '2026-11-28T07:10:05Z', masseGrassePct: 21.94 },
      { instant: '2026-11-28T19:00:00Z', poidsKg: 73.8 },
      // 23 h 30 à Paris le 28 = 22 h 30 UTC : encore le 28.
      { instant: '2026-11-28T22:30:00Z', poidsKg: 74 },
      // 0 h 30 à Paris le 29.
      { instant: '2026-11-28T23:30:00Z', poidsKg: 72.1 },
    ];
    const jours = peseesParJour(pesees);
    expect(jours.get('2026-11-28')).toEqual({ poidsKg: 72.5, masseGrassePct: 21.9 });
    expect(jours.get('2026-11-29')).toEqual({ poidsKg: 72.1 });
  });

  it('écarte les valeurs impossibles', () => {
    const jours = peseesParJour([
      { instant: '2026-11-28T07:00:00Z', poidsKg: 8 },
      { instant: '2026-11-28T07:05:00Z', poidsKg: 71, masseGrassePct: 90 },
      { instant: 'pas une date', poidsKg: 70 },
    ]);
    expect(jours.get('2026-11-28')).toEqual({ poidsKg: 71 });
    expect(jours.size).toBe(1);
  });

  it('crée une mensuration par jour, marquée « balance »', () => {
    const r = mensurationsDepuisBalance('c1', [{ instant: '2026-11-28T07:00:00Z', poidsKg: 72, masseGrassePct: 22 }], [], id);
    expect(r).toHaveLength(1);
    expect(r[0]).toMatchObject({ clientId: 'c1', date: '2026-11-28', poidsKg: 72, masseGrassePct: 22, envoiId: envoiBalance('2026-11-28') });
    expect(estDeLaBalance(r[0])).toBe(true);
  });

  it('la saisie à la main garde la priorité, champ par champ', () => {
    const manuelle: Mensuration = { id: 'm', clientId: 'c1', date: '2026-11-28', poidsKg: 71.5, tourTailleCm: 80 };
    const r = mensurationsDepuisBalance('c1', [{ instant: '2026-11-28T07:00:00Z', poidsKg: 72, masseGrassePct: 22 }], [manuelle], id);
    expect(r).toHaveLength(1);
    expect(r[0].poidsKg).toBeUndefined();
    expect(r[0].masseGrassePct).toBe(22);

    const rien = mensurationsDepuisBalance('c1', [{ instant: '2026-11-28T07:00:00Z', poidsKg: 72 }], [manuelle], id);
    expect(rien).toEqual([]);
  });

  it('met à jour la ligne de la balance sans la doubler, et ne renvoie rien si rien ne change', () => {
    const deja: Mensuration = { id: 'b', clientId: 'c1', date: '2026-11-28', poidsKg: 72, envoiId: envoiBalance('2026-11-28'), note: 'après vacances' };
    expect(mensurationsDepuisBalance('c1', [{ instant: '2026-11-28T07:00:00Z', poidsKg: 72 }], [deja], id)).toEqual([]);

    const r = mensurationsDepuisBalance('c1', [{ instant: '2026-11-28T07:00:00Z', poidsKg: 72 }, { instant: '2026-11-28T07:00:03Z', masseGrassePct: 21 }], [deja], id);
    expect(r).toEqual([{ id: 'b', clientId: 'c1', date: '2026-11-28', poidsKg: 72, masseGrassePct: 21, envoiId: envoiBalance('2026-11-28'), note: 'après vacances' }]);
  });

  it('le poids venu du profil nutrition compte comme une saisie', () => {
    const profil: Mensuration = { id: 'p', clientId: 'c1', date: '2026-11-28', poidsKg: 70, envoiId: 'nutrition:abcdefgh' };
    expect(estDeLaBalance(profil)).toBe(false);
    expect(mensurationsDepuisBalance('c1', [{ instant: '2026-11-28T07:00:00Z', poidsKg: 72 }], [profil], id)).toEqual([]);
  });

  it('masse maigre, eau, os et métabolisme de base arrivent avec la pesée', () => {
    const r = mensurationsDepuisBalance(
      'c1',
      [
        { instant: '2026-11-28T07:00:00Z', poidsKg: 72, masseMaigreKg: 56.84 },
        { instant: '2026-11-28T07:00:01Z', eauCorporelleKg: 39.12, masseOsseuseKg: 2.94, metabolismeBaseKcal: 1579.6 },
        { instant: '2026-11-28T07:00:02Z', masseOsseuseKg: 40 },
      ],
      [],
      id,
    );
    expect(r[0]).toMatchObject({ poidsKg: 72, masseMaigreKg: 56.8, eauCorporelleKg: 39.1, masseOsseuseKg: 2.9, metabolismeBaseKcal: 1580 });
  });
});
