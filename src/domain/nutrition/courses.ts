// Liste de courses à emporter au magasin : ce que le client a déjà mis dans son panier, et le texte qu'il envoie par message.
import type { GroceryItem } from './operations';

/** Ne garde que les articles cochés encore présents dans la liste (une recette retirée fait disparaître ses articles). */
export function cocheesValides(items: Pick<GroceryItem, 'key'>[], cochees: string[]): string[] {
  const cles = new Set(items.map((i) => i.key));
  return [...new Set(cochees)].filter((c) => cles.has(c));
}

/** Lit la valeur enregistrée sur le téléphone : une liste de clés, sinon rien. */
export function lireCochees(brut: string | null): string[] {
  try {
    const v: unknown = JSON.parse(brut || '[]');
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

const dateCourte = (semaine: string) =>
  new Date(semaine + 'T12:00:00Z').toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', timeZone: 'UTC' });

/**
 * Texte de la liste à envoyer par WhatsApp ou SMS. Les articles déjà dans le panier sont laissés de côté, sauf s'ils le
 * sont tous : la liste entière part alors, pour la garder ou la passer à quelqu'un d'autre.
 */
export function texteListeCourses(items: Pick<GroceryItem, 'key' | 'label' | 'purchase'>[], cochees: string[], semaine: string): string {
  const pris = new Set(cochees);
  const restants = items.filter((i) => !pris.has(i.key));
  const lignes = (restants.length ? restants : items).map((i) => `- ${i.label} : ${i.purchase}`);
  const titre = `Liste de courses · semaine du ${dateCourte(semaine)}`;
  const reste = restants.length && restants.length < items.length ? ` (${restants.length} article${restants.length > 1 ? 's' : ''} restant${restants.length > 1 ? 's' : ''})` : '';
  return [titre + reste, '', ...lignes].join('\n');
}
