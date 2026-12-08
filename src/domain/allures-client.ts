// La VMA actuelle d'un client : le dernier test physique qui en donne une (VAMEVAL, 45-15, demi-Cooper, Léger,
// Cooper, chrono d'une course récente…). Sert à calculer ses allures.
import { vmaDepuisCourse, vmaValide } from './allures';
import type { TestClient } from './tests-client';
import { num, protocole, resultats, type PassageTest } from './tests-physiques';

/** VMA tirée d'un passage de test, ou rien si le test n'en donne pas. */
export function vmaDuPassage(p: PassageTest): number | undefined {
  if (p.protocole === 'cooper') return vmaDepuisCourse(num(p.valeurs, 'distance') ?? 0, 720);
  const r = resultats(p);
  const vma = r.find((x) => /^VMA/.test(x.libelle) && x.unite === 'km/h') ?? (p.protocole.startsWith('leger-navette') ? r.find((x) => x.libelle === 'Vitesse atteinte') : undefined);
  return vmaValide(vma?.valeur) ? vma.valeur : undefined;
}

export interface VmaClient {
  vma: number;
  /** AAAA-MM-JJ. */
  date: string;
  /** Nom du test qui l'a donnée. */
  source: string;
}

/** Le test le plus récent qui donne une VMA ; à date égale, le dernier saisi. */
export function vmaActuelle(tests: TestClient[]): VmaClient | undefined {
  const tries = [...tests].sort((a, b) => b.date.localeCompare(a.date));
  for (const t of tries) {
    for (const p of [...(t.protocoles ?? [])].reverse()) {
      const vma = vmaDuPassage(p);
      if (vma !== undefined) return { vma, date: t.date, source: protocole(p.protocole)?.nom ?? 'Test' };
    }
  }
  return undefined;
}
