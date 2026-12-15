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

/** Fréquences cardiaques d'une zone (zone 1 à 5 du test Karvonen), en battements par minute. */
export interface ZoneCardio {
  zone: number;
  min: number;
  max: number;
}

export interface ZonesCardioClient {
  zones: ZoneCardio[];
  /** AAAA-MM-JJ. */
  date: string;
}

/** Les 5 zones d'un passage du test « Zones cardio (Karvonen) », ou rien. */
export function zonesCardioDuPassage(p: PassageTest): ZoneCardio[] | undefined {
  if (p.protocole !== 'karvonen') return undefined;
  const zones = resultats(p).flatMap((r) => {
    const m = /^Zone (\d)/.exec(r.libelle);
    const haut = /(\d{2,3})\s*bpm/.exec(r.unite ?? '');
    return m && haut ? [{ zone: Number(m[1]), min: Math.round(r.valeur), max: Number(haut[1]) }] : [];
  });
  return zones.length === 5 ? zones : undefined;
}

/** Le test Karvonen le plus récent ; à date égale, le dernier saisi. */
export function zonesCardioActuelles(tests: TestClient[]): ZonesCardioClient | undefined {
  const tries = [...tests].sort((a, b) => b.date.localeCompare(a.date));
  for (const t of tries) {
    for (const p of [...(t.protocoles ?? [])].reverse()) {
      const zones = zonesCardioDuPassage(p);
      if (zones) return { zones, date: t.date };
    }
  }
  return undefined;
}

/**
 * « zone 2 cardio » ou « zone 4–5 cardio » écrit par le coach devient une fourchette de pouls avec les zones du client.
 * Rien sans test Karvonen ou sans « zone N cardio » dans le texte.
 */
export function cardioDansTexte(texte: string | undefined, zones: ZoneCardio[] | undefined) {
  if (!texte || !zones?.length) return null;
  const m = /zones?\s+([1-5])(?:\s*(?:[-–]|à)\s*([1-5]))?\s+cardio\b/i.exec(texte);
  if (!m) return null;
  const a = Number(m[1]);
  const b = Number(m[2] ?? m[1]);
  const bas = zones.find((z) => z.zone === Math.min(a, b));
  const haut = zones.find((z) => z.zone === Math.max(a, b));
  if (!bas || !haut) return null;
  return { zones: a === b ? `${a}` : `${Math.min(a, b)}–${Math.max(a, b)}`, min: bas.min, max: haut.max, texte: `${bas.min}–${haut.max} bpm` };
}
