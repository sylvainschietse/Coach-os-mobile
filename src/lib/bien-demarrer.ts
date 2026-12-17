// Parcours « Bien démarrer » du coach : les étapes faites (vidéo regardée jusqu'au bout, ou « C'est fait ») et la
// carte masquée, gardées sur ce téléphone pour ce compte coach.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';

import { BIEN_DEMARRER } from '@/domain/tutos';

interface Etat {
  faites: string[];
  masque: boolean;
}

const cle = (coachId: string) => `coachos.bien-demarrer.${coachId || 'demo'}`;
const etats = new Map<string, Etat>();
const abonnes = new Set<() => void>();

async function lire(coachId: string): Promise<Etat> {
  const deja = etats.get(coachId);
  if (deja) return deja;
  let e: Etat = { faites: [], masque: false };
  try {
    const t = await AsyncStorage.getItem(cle(coachId));
    if (t) e = { faites: [], masque: false, ...(JSON.parse(t) as Partial<Etat>) };
  } catch {
    // Lecture impossible : le parcours repart de zéro, sans gêner l'accueil.
  }
  etats.set(coachId, e);
  return e;
}

async function ecrire(coachId: string, e: Etat) {
  etats.set(coachId, e);
  AsyncStorage.setItem(cle(coachId), JSON.stringify(e)).catch(() => undefined);
  abonnes.forEach((f) => f());
}

/** Une étape du parcours est faite (sans effet pour un tuto qui n'en fait pas partie). */
export async function marquerEtapeFaite(coachId: string, id: string) {
  if (!(BIEN_DEMARRER as readonly string[]).includes(id)) return;
  const e = await lire(coachId);
  if (e.faites.includes(id)) return;
  await ecrire(coachId, { ...e, faites: [...e.faites, id] });
}

export async function masquerBienDemarrer(coachId: string, masque = true) {
  await ecrire(coachId, { ...(await lire(coachId)), masque });
}

/** null le temps de la lecture, pour que la carte n'apparaisse pas puis disparaisse. */
export function useBienDemarrer(coachId: string) {
  const [etat, setEtat] = useState<Etat | null>(() => etats.get(coachId) ?? null);
  useEffect(() => {
    let annule = false;
    const maj = () => lire(coachId).then((e) => !annule && setEtat({ ...e }));
    maj();
    abonnes.add(maj);
    return () => {
      annule = true;
      abonnes.delete(maj);
    };
  }, [coachId]);
  return etat && { faites: new Set(etat.faites), masque: etat.masque };
}
