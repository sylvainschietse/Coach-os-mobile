// Enregistrer un fichier dans « Téléchargements » du téléphone (module natif « telechargements », Android 10 et plus).
// Ailleurs (web, iPhone, Android 8-9, APK d'avant décembre 2026), `telechargementsDisponible` est faux : l'appelant
// demande alors un dossier ou passe par le partage.
import { requireOptionalNativeModule } from 'expo-modules-core';
import { Platform } from 'react-native';

type Natif = {
  disponible(): boolean;
  enregistrer(fichier: string, nom: string, type: string): Promise<string>;
  ouvrir(adresse: string, type: string): Promise<void>;
};

const natif = Platform.OS === 'android' ? requireOptionalNativeModule<Natif>('Telechargements') : null;

export function telechargementsDisponible(): boolean {
  try {
    return !!natif?.disponible();
  } catch {
    return false;
  }
}

/** Copie le fichier (uri file:// du cache) dans Téléchargements sous ce nom ; rend son adresse, pour l'ouvrir. */
export async function enregistrerDansTelechargements(fichier: string, nom: string, type = 'application/pdf'): Promise<string> {
  if (!natif) throw new Error('Enregistrement impossible sur cet appareil.');
  return natif.enregistrer(fichier, nom, type);
}

/** Ouvre un fichier enregistré dans l'appli de lecture du téléphone. */
export async function ouvrirFichierEnregistre(adresse: string, type = 'application/pdf'): Promise<void> {
  if (!natif) throw new Error('Ouverture impossible sur cet appareil.');
  await natif.ouvrir(adresse, type);
}
