// Groupes de clients enregistrés par le coach pour choisir vite les participants d'un défi.
// Gardés sur l'appareil (pas besoin de mise à jour de la base) : un groupe créé sur le téléphone n'apparaît pas sur l'ordinateur.
import AsyncStorage from '@react-native-async-storage/async-storage';

import type { GroupeParticipants } from '@/domain/defis';
import { nouvelId } from '@/lib/identifiant';

const cle = (coachId: string) => `coachos.groupes-defi.${coachId}`;

export async function lireGroupes(coachId: string): Promise<GroupeParticipants[]> {
  try {
    const brut = await AsyncStorage.getItem(cle(coachId));
    return brut ? (JSON.parse(brut) as GroupeParticipants[]) : [];
  } catch {
    return [];
  }
}

export async function enregistrerGroupe(coachId: string, nom: string, membres: string[]): Promise<GroupeParticipants[]> {
  const avant = (await lireGroupes(coachId)).filter((g) => g.nom.toLowerCase() !== nom.toLowerCase());
  const liste = [...avant, { id: nouvelId(), nom, membres }];
  await AsyncStorage.setItem(cle(coachId), JSON.stringify(liste));
  return liste;
}

export async function supprimerGroupe(coachId: string, id: string): Promise<GroupeParticipants[]> {
  const liste = (await lireGroupes(coachId)).filter((g) => g.id !== id);
  await AsyncStorage.setItem(cle(coachId), JSON.stringify(liste));
  return liste;
}
