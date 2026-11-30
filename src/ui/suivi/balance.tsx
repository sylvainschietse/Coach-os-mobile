// Balance connectée (Renpho Health, Withings, Xiaomi, Eufy…) : sur le téléphone du client, CoachGo lit les pesées
// qu'elle dépose dans Apple Santé ou Health Connect et les range dans Mesures. Le coach les voit avec les courbes.
import * as Linking from 'expo-linking';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';

import { derniereSynchroBalance, synchroniserBalance } from '@/data/synchro-balance';
import * as appleSante from '@/lib/apple-sante';
import * as healthConnect from '@/lib/health-connect';
import { messageErreur } from '@/lib/useCharger';

import { Bouton, Carte, Erreur, SousTitre, Texte } from '../composants';

const service = Platform.OS === 'ios' ? 'Apple Santé' : 'Health Connect';
const quand = (iso: string) =>
  new Date(iso).toLocaleString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Paris' });

type Etat = 'indisponible' | 'a_installer' | 'a_autoriser' | 'branchee';

async function lireEtat(): Promise<Etat> {
  if (Platform.OS === 'ios') {
    if (!(await appleSante.appleSanteDisponible())) return 'indisponible';
    return (await appleSante.questionBalanceDejaPosee()) ? 'branchee' : 'a_autoriser';
  }
  const e = await healthConnect.etatHealthConnect();
  if (e !== 'disponible') return e;
  return (await healthConnect.accesAccordes()).includes('Weight') ? 'branchee' : 'a_autoriser';
}

export function BalanceConnectee({ clientId, onSynchro }: { clientId: string; onSynchro: () => void }) {
  const [etat, setEtat] = useState<Etat | null>(null);
  const [incomplet, setIncomplet] = useState(false);
  const [derniere, setDerniere] = useState<string | null>(null);
  const [occupe, setOccupe] = useState(false);
  const [message, setMessage] = useState('');
  const [erreur, setErreur] = useState('');
  const auto = useRef(false);

  const synchroniser = useCallback(async () => {
    setOccupe(true);
    setErreur('');
    try {
      const { jours } = await synchroniserBalance(clientId);
      setMessage(
        jours
          ? `${jours} pesée${jours > 1 ? 's' : ''} ajoutée${jours > 1 ? 's' : ''} à tes mesures.`
          : `Aucune nouvelle pesée dans ${service}. Si tu en attendais, vérifie que l’appli de ta balance y envoie bien tes mesures.`,
      );
      setDerniere(await derniereSynchroBalance(clientId));
      if (jours) onSynchro();
    } catch (e) {
      setErreur(messageErreur(e));
    } finally {
      setOccupe(false);
    }
  }, [clientId, onSynchro]);

  useEffect(() => {
    if (Platform.OS === 'web') return;
    let annule = false;
    (async () => {
      const e = await lireEtat();
      const complet = Platform.OS !== 'android' || e !== 'branchee' || (await healthConnect.accesBalanceComplet());
      if (annule) return;
      setEtat(e);
      setIncomplet(!complet);
      setDerniere(await derniereSynchroBalance(clientId));
      // Synchro automatique à l'ouverture de Mesures, une fois.
      if (e === 'branchee' && !auto.current) {
        auto.current = true;
        synchroniser();
      }
    })();
    return () => {
      annule = true;
    };
  }, [clientId, synchroniser]);

  async function autoriser() {
    setErreur('');
    try {
      const ok = Platform.OS === 'ios' ? await appleSante.demanderAccesBalance() : await healthConnect.demanderAccesBalance();
      if (!ok) {
        setErreur('Accès non accordé : sans lui, CoachGo ne peut pas lire les pesées de ta balance.');
        return;
      }
      setEtat('branchee');
      setIncomplet(Platform.OS === 'android' && !(await healthConnect.accesBalanceComplet()));
      await synchroniser();
    } catch (e) {
      setErreur(messageErreur(e));
    }
  }

  // Le web n'a ni Apple Santé ni Health Connect : la carte n'apparaît que sur le téléphone.
  if (Platform.OS === 'web' || !etat || etat === 'indisponible') return null;
  return (
    <Carte>
      <SousTitre>Balance connectée</SousTitre>
      {etat === 'a_installer' && (
        <>
          <Texte doux style={{ fontSize: 14 }}>Installe ou mets à jour Health Connect pour que CoachGo lise les pesées de ta balance.</Texte>
          <Bouton libelle="Installer Health Connect" onPress={() => Linking.openURL('market://details?id=com.google.android.apps.healthdata')} />
        </>
      )}
      {etat === 'a_autoriser' && (
        <>
          <Texte style={{ fontSize: 15 }}>Tu as une balance Renpho, Withings, Xiaomi ou Eufy ? Tes pesées peuvent remplir tes mesures toutes seules : poids, masse grasse, masse maigre et plus encore.</Texte>
          <Texte doux style={{ fontSize: 14 }}>
            {Platform.OS === 'ios'
              ? 'Dans l’appli de ta balance (Renpho Health : Moi › Applis tierces › Apple Santé), active d’abord l’envoi vers Apple Santé. Les 90 derniers jours seront importés.'
              : 'Dans l’appli de ta balance (Renpho Health : Moi › Applis tierces › Health Connect), active d’abord l’envoi vers Health Connect. Les 90 derniers jours seront importés.'}
          </Texte>
          <Bouton libelle="Autoriser la lecture" onPress={autoriser} />
        </>
      )}
      {etat === 'branchee' && (
        <>
          <Texte doux style={{ fontSize: 14 }}>
            Tes pesées arrivent depuis {service}
            {derniere ? ` · dernière synchro ${quand(derniere)}` : ''}. Ce que tu notes toi-même garde toujours la priorité. Ton coach voit tes courbes.
          </Texte>
          <Bouton libelle="Synchroniser maintenant" onPress={synchroniser} chargement={occupe} />
          {incomplet && <Bouton variante="discret" libelle="Lire aussi masse maigre, eau, os et métabolisme" onPress={autoriser} />}
          <Bouton
            variante="discret"
            libelle={Platform.OS === 'ios' ? 'Réglages de l’iPhone' : 'Réglages Health Connect'}
            onPress={() => (Platform.OS === 'ios' ? Linking.openSettings() : healthConnect.ouvrirReglages())}
          />
        </>
      )}
      {!!message && (
        <Texte doux style={{ fontSize: 13 }}>
          {message}
        </Texte>
      )}
      {!!erreur && <Erreur message={erreur} />}
    </Carte>
  );
}
