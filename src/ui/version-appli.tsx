// « Version de l'appli » en bas du profil (client et coach) : le numéro installé, et s'il en existe un plus récent.
// C'est le store qui le dit (Play Store sur Android, App Store sur iPhone), voir src/domain/version-appli.ts.
import * as Application from 'expo-application';
import Constants from 'expo-constants';
import { useState } from 'react';
import { Platform, Text, View } from 'react-native';

import { etatVersion, libelleVersion, type EtatVersion, type Plateforme, type ReponseStore } from '@/domain/version-appli';
import { ouvrirLien } from '@/lib/ouvrir-lien';
import { useCharger } from '@/lib/useCharger';

import { Bouton } from './composants';
import { couleurs, espace, polices } from './theme';

const PLAY_STORE = 'https://play.google.com/store/apps/details?id=fr.coachgo.app';
const plateforme: Plateforme = Platform.OS === 'android' ? 'android' : Platform.OS === 'ios' ? 'ios' : 'web';

async function demanderAuStore(): Promise<ReponseStore> {
  if (plateforme === 'web') return { erreur: true };
  try {
    // Chargé seulement sur téléphone : le module n'existe pas sur le site.
    const { checkForUpdate } = await import('expo-in-app-updates');
    return await checkForUpdate();
  } catch {
    return { erreur: true };
  }
}

/** Sur Android, la mise à jour se fait sans quitter l'appli ; sinon (ou si ça échoue), on ouvre la page du store. */
async function mettreAJour() {
  if (plateforme === 'android') {
    try {
      const { startUpdate } = await import('expo-in-app-updates');
      if (await startUpdate(true)) return;
    } catch {
      // On passe par la page du Play Store.
    }
    await ouvrirLien(PLAY_STORE);
    return;
  }
  const { startUpdate } = await import('expo-in-app-updates');
  await startUpdate();
}

/** L'affichage seul, à part du store : utile pour les captures et les tests. */
export function BlocVersion({ libelle, etat }: { libelle: string; etat: EtatVersion | null }) {
  const [occupe, setOccupe] = useState(false);
  const pastille =
    etat?.etat === 'a-jour'
      ? { texte: 'À jour', fond: couleurs.vertClair, couleur: couleurs.vert }
      : etat?.etat === 'a-mettre-a-jour'
        ? { texte: 'Mise à jour disponible', fond: couleurs.orangeClair, couleur: couleurs.orange }
        : null;
  const petit = { fontFamily: polices.texte, fontSize: 12, color: couleurs.texteDoux, textAlign: 'center' } as const;
  return (
    <View style={{ gap: espace(2), alignItems: 'center', paddingVertical: espace(2) }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: espace(2), flexWrap: 'wrap', justifyContent: 'center' }}>
        <Text style={{ fontFamily: polices.texte, fontSize: 13, color: couleurs.texteDoux }}>CoachGo · version {libelle}</Text>
        {pastille && (
          <View style={{ backgroundColor: pastille.fond, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3 }}>
            <Text style={{ fontFamily: polices.texteMoyen, fontSize: 12, color: pastille.couleur }}>{pastille.texte}</Text>
          </View>
        )}
      </View>
      {etat?.etat === 'web' && <Text style={petit}>Sur le site, tu as toujours la dernière version.</Text>}
      {etat?.etat === 'hors-store' && (
        <Text style={petit}>
          {plateforme === 'android'
            ? 'Impossible de vérifier : l’appli n’a pas été installée depuis le Play Store, ou tu n’as pas de réseau.'
            : 'Impossible de vérifier pour le moment.'}
        </Text>
      )}
      {etat?.etat === 'a-mettre-a-jour' && (
        <>
          <Text style={{ fontFamily: polices.texte, fontSize: 13, color: couleurs.texte, textAlign: 'center' }}>
            Une version plus récente est sortie : mets à jour pour avoir les dernières nouveautés.
          </Text>
          <Bouton
            variante="discret"
            libelle="Mettre à jour"
            chargement={occupe}
            onPress={async () => {
              setOccupe(true);
              await mettreAJour().catch(() => undefined);
              setOccupe(false);
            }}
          />
        </>
      )}
    </View>
  );
}

export function VersionAppli() {
  const { donnee: reponse } = useCharger(demanderAuStore, 'version-store');
  const version = Application.nativeApplicationVersion ?? Constants.expoConfig?.version ?? null;
  const build = plateforme === 'web' ? null : Application.nativeBuildVersion;
  const etat = plateforme === 'web' ? etatVersion('web', { erreur: true }) : reponse ? etatVersion(plateforme, reponse) : null;
  return <BlocVersion libelle={libelleVersion(version, build)} etat={etat} />;
}
