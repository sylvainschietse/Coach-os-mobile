import { describe, expect, it } from 'vitest';

import type { Message } from '@/domain/messagerie';
import { assiettesSansRetour, estAssiette, MARQUE_ASSIETTE, texteAssiette, texteRetour } from '@/domain/retour-assiette';

const msg = (id: string, auteur: 'coach' | 'client', texte?: string, photo = false): Message => ({
  id,
  clientId: 'c1',
  auteur,
  texte,
  pieceChemin: photo ? `c1/${id}.jpg` : undefined,
  pieceType: photo ? 'image/jpeg' : undefined,
  creeLe: `2026-11-29T12:0${id}:00Z`,
});

describe('retour du coach sur une photo d’assiette', () => {
  it('résume le repas, les quantités et les calories', () => {
    expect(texteAssiette('au déjeuner', [{ nom: 'Poulet', quantiteG: 150.4 }, { nom: 'Riz', quantiteG: 120 }], 618.6)).toBe(
      '🍽️ Mon assiette au déjeuner : Poulet (150 g), Riz (120 g). Environ 619 kcal.',
    );
    expect(texteAssiette(undefined, [], 0)).toBe(`${MARQUE_ASSIETTE}.`);
  });

  it('reconnaît une assiette : photo du client avec le texte marqué', () => {
    const t = texteAssiette('au dîner', [{ nom: 'Soupe', quantiteG: 300 }], 120);
    expect(estAssiette(msg('1', 'client', t, true))).toBe(true);
    expect(estAssiette(msg('2', 'client', 'Une photo', true))).toBe(false);
    expect(estAssiette(msg('3', 'client', t, false))).toBe(false);
    expect(estAssiette(msg('4', 'coach', t, true))).toBe(false);
  });

  it('propose les réponses rapides tant que le coach n’a pas répondu', () => {
    const a = texteAssiette('au déjeuner', [], 0);
    const fil = [msg('1', 'client', a, true), msg('2', 'coach', texteRetour('Top')), msg('3', 'client', a, true), msg('4', 'client', 'Et ce soir ?'), msg('5', 'client', a, true)];
    expect([...assiettesSansRetour(fil)]).toEqual(['3', '5']);
    expect(assiettesSansRetour([...fil, msg('6', 'coach', 'Bien vu')]).size).toBe(0);
  });
});
