import AsyncStorage from '@react-native-async-storage/async-storage';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { useEffect, useState } from 'react';
import { Image, Pressable, View } from 'react-native';

import { alimentation, type EstimationPhoto } from '@/data/alimentation';
import { consentements } from '@/data/consentement';
import { messagerie } from '@/data/messagerie';
import { useSession } from '@/data/session';
import { additionner, macrosPour } from '@/domain/alimentation';
import { lireNombre } from '@/domain/suivi';
import { texteAssiette } from '@/domain/retour-assiette';
import type { Ingredient } from '@/domain/types';

import { Bouton, Chargement, ChampTexte, Erreur, Texte } from '../composants';
import { CaseSelection } from '../entrainement/commun';
import { lireLocal } from '../entrainement/videos-mouvement';
import { couleurs, espace } from '../theme';
import { LigneMacros } from './commun';

type Ligne = EstimationPhoto['aliments'][number] & { quantite: string };

const CONFIANCE = { haute: 'sûr', moyenne: 'à vérifier', basse: 'incertain' } as const;
/** Le dernier choix « envoyer à mon coach » est gardé sur l'appareil. */
const CLE_PARTAGE = 'coachos.assiette.envoyer-au-coach';

/**
 * Photo du repas : Claude estime les aliments et les quantités, le client corrige avant d'enregistrer.
 * L'image est réduite sur le téléphone, envoyée une fois pour l'analyse, et n'est pas gardée.
 * Côté client, une case permet aussi d'envoyer la photo au coach dans la messagerie, pour qu'il la commente :
 * elle n'est gardée que dans ce cas, comme toute photo de la messagerie.
 * `au` : le repas visé (« au déjeuner »), repris dans le message au coach.
 */
export function PhotoRepas({
  onValider,
  onFermer,
  libelleValider = 'Ajouter au repas',
  au,
}: {
  onValider: (aliments: Omit<Ingredient, 'contient'>[]) => void;
  onFermer: () => void;
  libelleValider?: string;
  au?: string;
}) {
  const { profil } = useSession();
  const clientId = profil?.role === 'client' ? profil.clientId : undefined;
  const [partager, setPartager] = useState(false);
  const [envoi, setEnvoi] = useState(false);
  useEffect(() => {
    AsyncStorage.getItem(CLE_PARTAGE).then((v) => setPartager(v === 'oui'), () => undefined);
  }, []);
  const choisirPartage = (v: boolean) => {
    setPartager(v);
    AsyncStorage.setItem(CLE_PARTAGE, v ? 'oui' : 'non').catch(() => undefined);
  };
  const [apercu, setApercu] = useState<string>();
  const [lignes, setLignes] = useState<Ligne[]>();
  const [remarque, setRemarque] = useState<string>();
  const [enCours, setEnCours] = useState(false);
  const [erreur, setErreur] = useState<string>();
  const accordIa = useAccordIa();

  async function prendre(source: 'camera' | 'galerie') {
    setErreur(undefined);
    try {
      if (source === 'camera') {
        const p = await ImagePicker.requestCameraPermissionsAsync();
        if (!p.granted) return setErreur('Autorise l’appareil photo dans les réglages du téléphone, ou choisis une photo.');
      }
      const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 0.8 };
      const choix = source === 'camera' ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
      if (choix.canceled || !choix.assets[0]) return;
      setEnCours(true);
      setLignes(undefined);
      // 1024 px de large suffisent pour reconnaître une assiette, et l'envoi reste léger.
      const image = await ImageManipulator.manipulate(choix.assets[0].uri).resize({ width: 1024 }).renderAsync();
      const reduite = await image.saveAsync({ format: SaveFormat.JPEG, compress: 0.6, base64: true });
      setApercu(reduite.uri);
      const estimation = await alimentation.analyserPhoto(reduite.base64!, 'image/jpeg');
      setLignes(estimation.aliments.map((a) => ({ ...a, quantite: String(a.quantiteG) })));
      setRemarque(estimation.remarque);
    } catch (e) {
      setErreur(e instanceof Error ? e.message : 'Analyse impossible');
    } finally {
      setEnCours(false);
    }
  }

  const valides = (lignes ?? []).flatMap((l) => {
    const q = lireNombre(l.quantite);
    return q && q > 0 ? [{ nom: l.nom, quantiteG: q, kcal: l.kcal, proteines: l.proteines, glucides: l.glucides, lipides: l.lipides }] : [];
  });
  const envoyerAuCoach = !!clientId && partager && !!apercu;

  async function valider() {
    if (envoyerAuCoach && clientId && apercu) {
      setEnvoi(true);
      setErreur(undefined);
      try {
        const kcal = additionner(valides.map((v) => macrosPour(v, v.quantiteG))).kcal;
        await messagerie.envoyer(clientId, 'client', texteAssiette(au, valides, kcal), await lireLocal(apercu, 'image/jpeg'));
      } catch (e) {
        setEnvoi(false);
        return setErreur(
          `${e instanceof Error ? e.message : 'La photo n’est pas partie.'} Rien n’est encore ajouté : réessaie, ou décoche l’envoi au coach.`,
        );
      }
      setEnvoi(false);
    }
    onValider(valides);
  }

  if (accordIa.refuse) {
    return (
      <View style={{ gap: espace(3) }}>
        <Texte doux style={{ fontSize: 14 }}>
          L’analyse des photos de repas est désactivée. Pour l’utiliser, ta photo sera envoyée à Claude (Anthropic, États-Unis), qui estime les
          aliments et les quantités ; elle n’est pas gardée. Tu peux couper cet accord à tout moment dans « Mes données ».
        </Texte>
        <Bouton variante="secondaire" libelle="J’accepte l’analyse de mes photos par l’IA" onPress={accordIa.accepter} chargement={accordIa.envoi} />
        {accordIa.erreur && <Erreur message={accordIa.erreur} />}
        <Bouton variante="discret" libelle="Fermer" onPress={onFermer} />
      </View>
    );
  }

  return (
    <View style={{ gap: espace(3) }}>
      {!lignes && !enCours && (
        <>
          <Texte doux style={{ fontSize: 14 }}>
            Prends ton assiette en photo, de haut, en entier. L’estimation des quantités reste approximative : corrige-la si tu as pesé.
          </Texte>
          <Bouton variante="secondaire" libelle="Prendre une photo" onPress={() => prendre('camera')} />
          <Bouton variante="discret" libelle="Choisir dans mes photos" onPress={() => prendre('galerie')} />
        </>
      )}
      {apercu && <Image source={{ uri: apercu }} style={{ width: '100%', height: 180, borderRadius: 12 }} resizeMode="cover" />}
      {enCours && (
        <>
          <Chargement />
          <Texte doux style={{ fontSize: 14, textAlign: 'center' }}>Analyse de ton assiette…</Texte>
        </>
      )}
      {erreur && <Erreur message={erreur} />}
      {lignes && (
        <>
          {lignes.length === 0 && <Texte>Aucun aliment reconnu sur cette photo.</Texte>}
          {lignes.map((l, i) => (
            <View key={i} style={{ borderTopWidth: 1, borderTopColor: couleurs.bordure, paddingTop: espace(2), gap: espace(1) }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: espace(2) }}>
                <Texte style={{ fontSize: 15, flex: 1 }}>
                  {l.nom} <Texte doux style={{ fontSize: 13 }}>({CONFIANCE[l.confiance]})</Texte>
                </Texte>
                <Pressable accessibilityRole="button" hitSlop={8} onPress={() => setLignes(lignes.filter((_, j) => j !== i))}>
                  <Texte doux style={{ fontSize: 13 }}>Retirer</Texte>
                </Pressable>
              </View>
              <ChampTexte
                libelle="Quantité (g)"
                type="nombre"
                valeur={l.quantite}
                onChange={(t) => setLignes(lignes.map((x, j) => (j === i ? { ...x, quantite: t } : x)))}
              />
            </View>
          ))}
          {remarque && <Texte doux style={{ fontSize: 13 }}>{remarque}</Texte>}
          {valides.length > 0 && (
            <>
              <Texte style={{ fontSize: 14 }}>Total estimé :</Texte>
              <LigneMacros m={additionner(valides.map((v) => macrosPour(v, v.quantiteG)))} />
            </>
          )}
          {clientId && (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: espace(1) }}>
              <CaseSelection nom="Envoyer aussi la photo à mon coach" valeur={partager} desactive={envoi} onChange={choisirPartage} />
              <Pressable accessible={false} onPress={() => !envoi && choisirPartage(!partager)} style={{ flex: 1 }}>
                <Texte style={{ fontSize: 14 }}>Envoyer aussi la photo à mon coach</Texte>
                <Texte doux style={{ fontSize: 12 }}>Elle arrive dans tes messages et ton coach peut te faire un retour.</Texte>
              </Pressable>
            </View>
          )}
          <Bouton
            libelle={envoyerAuCoach ? `${libelleValider} et envoyer` : libelleValider}
            onPress={valider}
            chargement={envoi}
            desactive={valides.length === 0}
          />
          <Bouton variante="discret" libelle="Reprendre une photo" onPress={() => (setLignes(undefined), setApercu(undefined))} />
        </>
      )}
      <Bouton variante="discret" libelle="Annuler" onPress={onFermer} />
    </View>
  );
}

/** RGPD : un client n'envoie une photo ou une recette dictée à l'IA qu'avec son accord (le coach, lui, n'en a pas besoin). */
export function useAccordIa() {
  const { profil } = useSession();
  const clientId = profil?.role === 'client' ? profil.clientId : undefined;
  const [refuse, setRefuse] = useState(false);
  const [envoi, setEnvoi] = useState(false);
  const [erreur, setErreur] = useState<string>();

  useEffect(() => {
    if (clientId) consentements.lire(clientId).then((c) => setRefuse(!c?.analyseIa), () => undefined);
  }, [clientId]);

  async function accepter() {
    if (!clientId) return;
    setEnvoi(true);
    setErreur(undefined);
    try {
      setRefuse(!(await consentements.accepter(clientId, true)).analyseIa);
    } catch (e) {
      setErreur(e instanceof Error ? e.message : 'Ton accord n’a pas pu être enregistré. Réessaie.');
    } finally {
      setEnvoi(false);
    }
  }

  return { refuse, envoi, erreur, accepter };
}
