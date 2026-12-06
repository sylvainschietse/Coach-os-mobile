import { describe, expect, it } from 'vitest';

import { cleCible, propositionsCommentaire, texteMessageCommentaire, verifierCommentaire } from '@/domain/commentaires-seances';

describe('commentaires de séance', () => {
  it('refuse un commentaire vide ou trop long', () => {
    expect(verifierCommentaire('   ')).toMatch(/Écris/);
    expect(verifierCommentaire('x'.repeat(1001))).toMatch(/1000/);
    expect(verifierCommentaire('Bravo !')).toBeNull();
  });

  it('écrit le message qui prévient le client', () => {
    expect(texteMessageCommentaire('Haut du corps', '5 déc.', ' Bravo ! ')).toBe('💬 Mot du coach sur ta séance « Haut du corps » du 5 déc. : Bravo !');
  });

  it('distingue les séances du programme et les activités', () => {
    expect(cleCible({ type: 'programme', id: 'a' })).not.toBe(cleCible({ type: 'activite', id: 'a' }));
  });

  it('propose des réponses tirées de la séance du programme', () => {
    const p = propositionsCommentaire({ type: 'programme', prenom: 'Léa', ressenti: 9, progres: ['Développé couché'], noteClient: true });
    expect(p[0]).toContain('Développé couché');
    expect(p.some((x) => x.includes('9/10') && x.includes('récupération'))).toBe(true);
    expect(p.some((x) => x.includes('Léa'))).toBe(true);
    expect(p.length).toBeLessThanOrEqual(5);
    expect(new Set(p).size).toBe(p.length);
  });

  it('propose des réponses pour une sortie de la montre', () => {
    const p = propositionsCommentaire({ type: 'activite', sport: 'course', distanceM: 10020, dureeS: 3070, montre: true });
    expect(p[0]).toMatch(/10,02 km/);
    expect(p.some((x) => x.includes('en plus du programme'))).toBe(false);
  });

  it('encourage après une séance moins bonne', () => {
    const p = propositionsCommentaire({ type: 'programme', reculs: ['Squat'], ressenti: 3 });
    expect(p.some((x) => x.includes('Squat') && x.includes('cap'))).toBe(true);
    expect(p.some((x) => x.includes('monter'))).toBe(true);
  });
});
