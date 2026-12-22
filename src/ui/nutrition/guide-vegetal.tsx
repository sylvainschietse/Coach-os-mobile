// Carte du guide « Nutrition sportive végétale » dans la rubrique Recettes.
// · client qui l'a : « Lire le guide » (PDF par lien temporaire) ;
// · client qui ne l'a pas : ce qu'il contient, et « Acheter » si son coach le vend, sinon « Demande-le à ton coach » ;
// · coach : l'offrir à ce client (ou le lui retirer), et le lire lui-même.
import { useEffect, useState } from 'react';
import { Image, Text, View } from 'react-native';

import { guideVegetal } from '@/data/guide-vegetal';
import { offres } from '@/data/offres';
import { GUIDE_VEGETAL, libellePrix, type Offre } from '@/domain/offres';
import { ouvrirLien } from '@/lib/ouvrir-lien';
import { messageErreur } from '@/lib/useCharger';
import { Bouton, Texte } from '@/ui/composants';
import { CaseACocher } from '@/ui/crm/dossier';
import { couleurs, polices } from '@/ui/theme';

const COUVERTURE = require('../../../assets/images/guide-vegetal-couverture.webp');

export function CarteGuideVegetal({ clientId, coach = false, prenom }: { clientId: string; coach?: boolean; prenom?: string }) {
  const [debloque, setDebloque] = useState<boolean>();
  const [offre, setOffre] = useState<Offre>();
  const [occupe, setOccupe] = useState(false);
  const [erreur, setErreur] = useState<string>();

  useEffect(() => {
    let actif = true;
    guideVegetal.debloque(clientId).then((d) => actif && setDebloque(d));
    if (!coach) guideVegetal.offreDuCoach().then((o) => actif && setOffre(o));
    return () => {
      actif = false;
    };
  }, [clientId, coach]);

  const agir = async (action: () => Promise<void>) => {
    setErreur(undefined);
    setOccupe(true);
    try {
      await action();
    } catch (e) {
      setErreur(messageErreur(e));
    } finally {
      setOccupe(false);
    }
  };
  const lire = () => agir(async () => ouvrirLien(await guideVegetal.lien()));
  const acheter = (o: Offre) => agir(async () => ouvrirLien(await offres.payer(o.id)));
  const offrir = (oui: boolean) =>
    agir(async () => {
      await guideVegetal.offrir(clientId, oui);
      setDebloque(oui);
    });

  if (debloque === undefined) return null;
  const contenu = `${GUIDE_VEGETAL.pages} pages · protéines, glucides, compléments, objectifs, HYROX et course · ${GUIDE_VEGETAL.recettes} recettes`;

  return (
    <View
      style={{ flexDirection: 'row', gap: 14, borderWidth: 1, borderColor: couleurs.bordure, borderRadius: 16, backgroundColor: couleurs.carte, padding: 14 }}
    >
      <Image source={COUVERTURE} accessibilityLabel={`Couverture du ${GUIDE_VEGETAL.titre}`} style={{ width: 84, height: 126, borderRadius: 8 }} />
      <View style={{ flex: 1, gap: 8 }}>
        <Text style={{ fontFamily: polices.texteGras, fontSize: 16, color: couleurs.texte }}>{GUIDE_VEGETAL.titre}</Text>
        <Texte doux style={{ fontSize: 13 }}>{GUIDE_VEGETAL.sousTitre}</Texte>
        <Texte doux style={{ fontSize: 13 }}>{contenu}</Texte>
        {coach ? (
          <>
            <CaseACocher libelle={`Offert à ${prenom || 'ce client'}`} valeur={debloque} onChange={(v) => !occupe && offrir(v)} />
            <Texte doux style={{ fontSize: 12 }}>
              {debloque
                ? 'Il le lit dans sa rubrique Recettes, où ses recettes sont aussi rangées.'
                : 'Ses 15 recettes sont déjà dans la banque. Le guide complet se vend aussi depuis Mes offres.'}
            </Texte>
            <Bouton variante="discret" libelle="Lire le guide" onPress={lire} chargement={occupe} />
          </>
        ) : debloque ? (
          <>
            <Texte doux style={{ fontSize: 12 }}>Les 15 recettes du guide sont aussi dans tes recettes, avec leurs photos.</Texte>
            <Bouton libelle="Lire le guide" onPress={lire} chargement={occupe} />
          </>
        ) : offre ? (
          <Bouton libelle={`Acheter le guide · ${libellePrix(offre)}`} onPress={() => acheter(offre)} chargement={occupe} />
        ) : (
          <Texte style={{ fontSize: 13 }}>Le guide complet t’intéresse ? Demande-le à ton coach.</Texte>
        )}
        {erreur && <Texte style={{ fontSize: 13, color: couleurs.rouge }}>{erreur}</Texte>}
      </View>
    </View>
  );
}
