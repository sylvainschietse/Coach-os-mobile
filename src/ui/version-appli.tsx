// « Version de l'appli » en bas du profil (client et coach) : le numéro installé, et s'il en existe un plus récent.
// La dernière version publiée est lue dans derniere-version.json, sur le site de l'appli (voir src/domain/version-appli.ts).
import * as Application from 'expo-application';
import Constants from 'expo-constants';
import { Platform, Text, View } from 'react-native';

import { etatVersion, libelleVersion, lireDernieresVersions, type EtatVersion, type Plateforme } from '@/domain/version-appli';
import { adresseWeb } from '@/lib/adresse-web';
import { ouvrirLien } from '@/lib/ouvrir-lien';
import { useCharger } from '@/lib/useCharger';

import { Bouton } from './composants';
import { couleurs, espace, polices } from './theme';

const PLAY_STORE = 'https://play.google.com/store/apps/details?id=fr.coachgo.app';

async function lireDernieres() {
  // Toujours la copie du jour : sans ça, le téléphone pourrait garder une ancienne réponse en cache.
  const r = await fetch(`${adresseWeb('derniere-version.json')}?t=${Date.now()}`);
  if (!r.ok) return null;
  return lireDernieresVersions(await r.json());
}

const plateforme: Plateforme = Platform.OS === 'android' ? 'android' : Platform.OS === 'ios' ? 'ios' : 'web';

/** Pour les captures et les tests : l'état est calculé à part de l'affichage. */
export function BlocVersion({ libelle, etat }: { libelle: string; etat: EtatVersion | null }) {
  const pastille =
    etat?.etat === 'a-jour'
      ? { texte: 'À jour', fond: couleurs.vertClair, couleur: couleurs.vert }
      : etat?.etat === 'a-mettre-a-jour'
        ? { texte: 'Mise à jour disponible', fond: couleurs.orangeClair, couleur: couleurs.orange }
        : null;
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
      {etat?.etat === 'web' && (
        <Text style={{ fontFamily: polices.texte, fontSize: 12, color: couleurs.texteDoux, textAlign: 'center' }}>Sur le site, tu as toujours la dernière version.</Text>
      )}
      {etat?.etat === 'a-mettre-a-jour' && (
        <>
          <Text style={{ fontFamily: polices.texte, fontSize: 13, color: couleurs.texte, textAlign: 'center' }}>
            La version {libelleVersion(etat.derniere.version, etat.derniere.build)} est sortie.{' '}
            {plateforme === 'ios' ? 'Mets à jour depuis TestFlight ou l’App Store.' : 'Mets à jour depuis le Play Store.'}
          </Text>
          {plateforme === 'android' && <Bouton variante="discret" libelle="Ouvrir le Play Store" onPress={() => ouvrirLien(PLAY_STORE).catch(() => undefined)} />}
        </>
      )}
    </View>
  );
}

export function VersionAppli() {
  const { donnee: dernieres } = useCharger(() => (plateforme === 'web' ? Promise.resolve(null) : lireDernieres().catch(() => null)), 'derniere-version');
  const version = Application.nativeApplicationVersion ?? Constants.expoConfig?.version ?? null;
  const build = plateforme === 'web' ? null : Application.nativeBuildVersion;
  const etat = dernieres === undefined && plateforme !== 'web' ? null : etatVersion(plateforme, build, dernieres ?? null);
  return <BlocVersion libelle={libelleVersion(version, build)} etat={etat} />;
}
