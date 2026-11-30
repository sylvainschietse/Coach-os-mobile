// Balances connectées (Renpho, Withings, Xiaomi, Eufy…) : leurs applis déposent les pesées dans Apple Santé ou Health Connect,
// CoachGo les relit et en fait des mensurations. Règles pures, sans écran ni base.
import { jourParis } from './entrainement';
import { CHAMPS_MENSURATIONS } from './suivi';
import type { Mensuration } from './types';

/** Une mesure lue dans Apple Santé ou Health Connect. Une balance écrit souvent poids et masse grasse à quelques secondes d'écart. */
export interface Pesee {
  /** Instant de la mesure (ISO). */
  instant: string;
  poidsKg?: number;
  masseGrassePct?: number;
  tourTailleCm?: number;
  masseMaigreKg?: number;
  eauCorporelleKg?: number;
  masseOsseuseKg?: number;
  metabolismeBaseKcal?: number;
}

/** Ce qu'Apple Santé et Health Connect savent transmettre. Graisse viscérale, muscle, protéines, âge métabolique restent dans l'appli de la balance. */
const CHAMPS = ['poidsKg', 'masseGrassePct', 'tourTailleCm', 'masseMaigreKg', 'eauCorporelleKg', 'masseOsseuseKg', 'metabolismeBaseKcal'] as const;
type ChampBalance = (typeof CHAMPS)[number];

const PREFIXE = 'balance:';
export const envoiBalance = (jour: string) => `${PREFIXE}${jour}`;
export const estDeLaBalance = (m: Pick<Mensuration, 'envoiId'>) => !!m.envoiId?.startsWith(PREFIXE);

const bornes = (cle: ChampBalance) => CHAMPS_MENSURATIONS.find((c) => c.cle === cle)!;
const arrondi = (cle: ChampBalance, n: number) => (cle === 'metabolismeBaseKcal' ? Math.round(n) : Math.round(n * 10) / 10);

/**
 * Une ligne par jour (heure de Paris) : pour chaque mesure, la première de la journée, celle du matin à jeun.
 * Les valeurs impossibles (balance montée sans pieds nus, enfant sur la balance…) sont écartées.
 */
export function peseesParJour(pesees: Pesee[]): Map<string, Partial<Record<ChampBalance, number>>> {
  const jours = new Map<string, Partial<Record<ChampBalance, number>>>();
  for (const p of [...pesees].sort((a, b) => a.instant.localeCompare(b.instant))) {
    if (!Number.isFinite(Date.parse(p.instant))) continue;
    const jour = jourParis(p.instant);
    const ligne = jours.get(jour) ?? {};
    for (const cle of CHAMPS) {
      const v = p[cle];
      const { min, max } = bornes(cle);
      if (ligne[cle] !== undefined || v === undefined || !Number.isFinite(v) || v < min || v > max) continue;
      ligne[cle] = arrondi(cle, v);
    }
    if (Object.keys(ligne).length) jours.set(jour, ligne);
  }
  return jours;
}

/**
 * Mensurations à enregistrer à partir des pesées. Une saisie à la main garde toujours la main : la balance ne remplit que ce
 * que le client n'a pas noté lui-même ce jour-là. Une ligne déjà venue de la balance est mise à jour, jamais doublée,
 * et rien n'est renvoyé si elle n'a pas changé.
 */
export function mensurationsDepuisBalance(clientId: string, pesees: Pesee[], existantes: Mensuration[], nouvelId: () => string): Mensuration[] {
  const sortie: Mensuration[] = [];
  for (const [jour, valeurs] of peseesParJour(pesees)) {
    const duJour = existantes.filter((m) => m.date === jour);
    const deja = duJour.find((m) => m.envoiId === envoiBalance(jour));
    const aLaMain = duJour.filter((m) => !estDeLaBalance(m));
    const m: Mensuration = { id: deja?.id ?? nouvelId(), clientId, date: jour, envoiId: envoiBalance(jour) };
    for (const cle of CHAMPS) if (valeurs[cle] !== undefined && !aLaMain.some((x) => x[cle] !== undefined)) m[cle] = valeurs[cle];
    if (!CHAMPS.some((c) => m[c] !== undefined)) continue;
    if (deja && CHAMPS.every((c) => deja[c] === m[c])) continue;
    sortie.push(deja?.note ? { ...m, note: deja.note } : m);
  }
  return sortie;
}
