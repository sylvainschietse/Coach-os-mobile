// Associer quelques exercices d'un bloc en biset, superset, triset ou circuit, sans toucher aux autres exercices du
// bloc. Les exercices associés portent le même groupe et se suivent ; pour la séance du client, chaque groupe devient
// une page à part (un bloc enchaîné), avec le même titre que son bloc. Fonctions pures, testées dans tests/groupes.test.ts.
import type { Bloc, FormatBloc, GroupeLigne, LignePrescription } from './types';

type Enchainement = GroupeLigne['format'];
/** Les lignes d'une séance prévue, comme les exercices de la séance en direct : tout ce qui porte un groupe. */
type AvecGroupe = { groupe?: GroupeLigne };
const FORMATS: Enchainement[] = ['Biset', 'Superset', 'Triset', 'Circuit'];

/** Relit le groupe stocké en base ; tout autre contenu est ignoré. */
export function lireGroupe(brut: unknown): GroupeLigne | undefined {
  if (!brut || typeof brut !== 'object') return undefined;
  const v = brut as Record<string, unknown>;
  const format = FORMATS.find((f) => f === v.format);
  return typeof v.id === 'string' && v.id.length > 0 && v.id.length <= 64 && format ? { id: v.id, format } : undefined;
}

/** Format proposé selon le nombre d'exercices associés. */
export const formatParDefaut = (n: number): Enchainement => (n <= 2 ? 'Biset' : n === 3 ? 'Triset' : 'Circuit');

/** Le bloc entier est déjà enchaîné : les groupes à l'intérieur n'ont pas de sens. */
export const blocEnchaine = (b: Pick<Bloc, 'format'>) => !!b.format && b.format !== 'Classique';

/**
 * Remet les groupes en ordre : un groupe ne garde que des lignes qui se suivent (une seconde série de lignes reçoit
 * son propre identifiant), et un groupe d'un seul exercice disparaît.
 */
export function normaliserGroupes<L extends AvecGroupe>(lignes: L[]): L[] {
  const vus = new Set<string>();
  const sortie = lignes.map((l) => ({ ...l }));
  let i = 0;
  while (i < sortie.length) {
    const g = sortie[i].groupe;
    if (!g) {
      i++;
      continue;
    }
    let fin = i;
    while (fin + 1 < sortie.length && sortie[fin + 1].groupe?.id === g.id) fin++;
    const id = vus.has(g.id) ? `${g.id}-${i}` : g.id;
    vus.add(id);
    for (let k = i; k <= fin; k++) {
      if (fin === i) delete sortie[k].groupe;
      else sortie[k].groupe = { id, format: g.format };
    }
    i = fin + 1;
  }
  return sortie;
}

/** Associe l'exercice `i` au suivant (et à leurs groupes s'ils en ont déjà un). */
export function associerAuSuivant<L extends AvecGroupe>(lignes: L[], i: number, nouvelId: () => string): L[] {
  if (i < 0 || i + 1 >= lignes.length) return lignes;
  const a = lignes[i].groupe;
  const b = lignes[i + 1].groupe;
  const id = a?.id ?? b?.id ?? nouvelId();
  const membres = (l: L, k: number) => k === i || k === i + 1 || (a && l.groupe?.id === a.id) || (b && l.groupe?.id === b.id);
  const n = lignes.filter(membres).length;
  const format = a?.format ?? b?.format ?? formatParDefaut(n);
  // Deux exercices ou trois : le format suit le nombre, tant que le coach ne l'a pas changé pour autre chose.
  const ajuste = format === formatParDefaut(n - 1) && (format === 'Biset' || format === 'Triset') ? formatParDefaut(n) : format;
  return normaliserGroupes(lignes.map((l, k) => (membres(l, k) ? { ...l, groupe: { id, format: ajuste } } : l)));
}

/** Sort l'exercice `i` de son groupe ; le reste du groupe reste associé s'il compte encore deux exercices. */
export function dissocier<L extends AvecGroupe>(lignes: L[], i: number): L[] {
  if (!lignes[i]?.groupe) return lignes;
  return normaliserGroupes(lignes.map((l, k) => (k === i ? { ...l, groupe: undefined } : l)));
}

export const dissocierGroupe = (lignes: LignePrescription[], id: string) => normaliserGroupes(lignes.map((l) => (l.groupe?.id === id ? { ...l, groupe: undefined } : l)));

export const changerFormatGroupe = (lignes: LignePrescription[], id: string, format: Enchainement) =>
  lignes.map((l) => (l.groupe?.id === id ? { ...l, groupe: { id, format } } : l));

/**
 * Pour la séance du client : chaque groupe d'un bloc devient un bloc enchaîné à part, entre les exercices seuls qui
 * l'entourent. Un bloc sans groupe (ou déjà enchaîné en entier) reste tel quel.
 */
export function deplierGroupes<B extends Bloc>(blocs: B[]): B[] {
  return blocs.flatMap((b) => {
    if (blocEnchaine(b) || !b.lignes.some((l) => l.groupe)) return [b];
    const lignes = normaliserGroupes(b.lignes);
    const morceaux: { groupe?: GroupeLigne; lignes: LignePrescription[] }[] = [];
    for (const l of lignes) {
      const dernier = morceaux.at(-1);
      if (dernier && dernier.groupe?.id === l.groupe?.id) dernier.lignes.push(l);
      else morceaux.push({ groupe: l.groupe, lignes: [l] });
    }
    if (morceaux.length === 1 && morceaux[0].groupe) return [{ ...b, format: morceaux[0].groupe.format as FormatBloc }];
    return morceaux.map((m, k) => ({
      ...b,
      id: k === 0 ? b.id : `${b.id}~${m.groupe?.id ?? k}`,
      format: (m.groupe?.format ?? 'Classique') as FormatBloc,
      // Le descriptif et le chrono du bloc ne sont montrés qu'une fois, sur sa première page.
      description: k === 0 ? b.description : undefined,
      minuteur: k === 0 ? b.minuteur : undefined,
      lignes: m.lignes,
    }));
  });
}
