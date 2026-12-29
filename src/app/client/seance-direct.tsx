// « Noter ma séance » : le client note lui-même sa séance, exercice par exercice, avec le même écran que la séance en
// direct du coach (bisets compris), en direct ou après coup (hier, un autre jour). Plein écran, sans en-tête.
import { Redirect, router, Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect } from 'react';
import { BackHandler, View } from 'react-native';

import { useSession } from '@/data/session';
import { nuit } from '@/ui/entrainement/seance-blocs';
import { SeanceEnDirect } from '@/ui/entrainement/seance-direct';

export default function NoterMaSeance() {
  const { profil } = useSession();
  const clientId = profil?.role === 'client' ? profil.clientId : '';
  const quitter = useCallback(() => (router.canGoBack() ? router.back() : router.replace('/client')), []);

  // Le bouton retour d'Android ferme l'écran ; la saisie en cours reste gardée sur le téléphone.
  useEffect(() => {
    const abonnement = BackHandler.addEventListener('hardwareBackPress', () => {
      quitter();
      return true;
    });
    return () => abonnement.remove();
  }, [quitter]);

  if (profil && profil.role !== 'client') return <Redirect href="/" />;
  return (
    <View style={{ flex: 1, backgroundColor: nuit.fond }}>
      <Stack.Screen options={{ headerShown: false, title: 'Noter ma séance' }} />
      <StatusBar style="light" />
      {clientId ? <SeanceEnDirect pourClient coachId="" clientId={clientId} prenom={profil?.role === 'client' ? profil.prenom : ''} onQuitter={quitter} /> : null}
    </View>
  );
}
