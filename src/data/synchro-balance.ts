// Copie des pesées d'Apple Santé (iPhone) ou de Health Connect (Android) vers les mensurations : depuis la dernière synchro
// (moins 3 jours, pour une balance restée hors ligne), ou les 90 derniers jours la première fois.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';

import { mensurationsDepuisBalance } from '@/domain/balance';
import { lirePesees as lireAppleSante } from '@/lib/apple-sante';
import { lirePesees as lireHealthConnect } from '@/lib/health-connect';
import { nouvelId } from '@/lib/identifiant';

import { depot } from './index';

const cle = (clientId: string) => `coachos.balance.synchro.${clientId}`;

export async function derniereSynchroBalance(clientId: string): Promise<string | null> {
  try {
    return await AsyncStorage.getItem(cle(clientId));
  } catch {
    return null;
  }
}

/** Renvoie le nombre de jours ajoutés ou mis à jour dans les mensurations. */
export async function synchroniserBalance(clientId: string): Promise<{ jours: number }> {
  const derniere = await derniereSynchroBalance(clientId);
  const depuis = new Date(derniere ? Date.parse(derniere) - 3 * 864e5 : Date.now() - 90 * 864e5).toISOString();
  const debut = new Date().toISOString();
  const pesees = Platform.OS === 'ios' ? await lireAppleSante(depuis) : await lireHealthConnect(depuis);
  let jours = 0;
  if (pesees.length) {
    const nouvelles = mensurationsDepuisBalance(clientId, pesees, await depot.mensurations(clientId), nouvelId);
    for (const m of nouvelles) await depot.ajouterMensuration(m);
    jours = nouvelles.length;
  }
  await AsyncStorage.setItem(cle(clientId), debut).catch(() => undefined);
  return { jours };
}
