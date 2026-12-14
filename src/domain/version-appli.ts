// Version de l'appli installée, et s'il en existe une plus récente.
// C'est le store qui répond (Play Store sur Android, App Store sur iPhone) : rien à tenir à jour à la main.

export type Plateforme = 'android' | 'ios' | 'web';

/** Réponse du store, ou l'erreur rencontrée (ex. appli installée par un APK de test, hors Play Store). */
export type ReponseStore = { updateAvailable: boolean; storeVersion?: string | null } | { erreur: true };

export type EtatVersion =
  | { etat: 'web' }
  | { etat: 'a-jour' }
  | { etat: 'a-mettre-a-jour'; derniere?: string }
  | { etat: 'hors-store' };

export function etatVersion(plateforme: Plateforme, reponse: ReponseStore): EtatVersion {
  if (plateforme === 'web') return { etat: 'web' };
  if ('erreur' in reponse) return { etat: 'hors-store' };
  if (!reponse.updateAvailable) return { etat: 'a-jour' };
  return { etat: 'a-mettre-a-jour', derniere: reponse.storeVersion ?? undefined };
}

/** « 1.2.0 (14) » : la version et, entre parenthèses, le numéro de build. */
export function libelleVersion(version: string | null | undefined, build: string | number | null | undefined) {
  if (!version) return 'inconnue';
  return build ? `${version} (${build})` : version;
}
