// Rubrique « Aide » du coach : le parcours « Bien démarrer » puis les autres tutos vidéo de l'espace coach.
import { Redirect, Stack } from 'expo-router';
import { ScrollView, View } from 'react-native';

import { useSession } from '@/data/session';
import { AideTutos } from '@/ui/aide/aide';
import { couleurs, espace, LARGEUR_CLIENT } from '@/ui/theme';

export default function AideCoach() {
  const { profil } = useSession();
  if (profil?.role !== 'coach') return <Redirect href="/" />;
  return (
    <View style={{ flex: 1, backgroundColor: couleurs.fond }}>
      <Stack.Screen options={{ title: 'Aide' }} />
      <ScrollView contentContainerStyle={{ padding: espace(4), paddingBottom: espace(12) }}>
        <View style={{ width: '100%', maxWidth: LARGEUR_CLIENT, alignSelf: 'center' }}>
          <AideTutos role="coach" />
        </View>
      </ScrollView>
    </View>
  );
}
