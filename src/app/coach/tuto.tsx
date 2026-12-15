// Un tuto vidéo du coach en plein écran (depuis l'Aide ou la carte « Bien démarrer »).
import { Redirect, router, Stack, useLocalSearchParams } from 'expo-router';

import { useSession } from '@/data/session';
import { LecteurTuto } from '@/ui/aide/lecteur-tuto';

export default function TutoCoach() {
  const { profil } = useSession();
  const { id } = useLocalSearchParams<{ id?: string }>();
  if (profil?.role !== 'coach') return <Redirect href="/" />;
  return (
    <>
      <Stack.Screen options={{ headerShown: false, title: 'Tuto' }} />
      <LecteurTuto role="coach" id={id ?? ''} onChoisir={(suivant) => router.setParams({ id: suivant })} />
    </>
  );
}
