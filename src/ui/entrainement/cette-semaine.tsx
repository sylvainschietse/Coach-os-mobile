// Ligne écrite semaine par semaine par le coach : le client voit en clair ce qu'il fait cette semaine.
import { Text, View } from 'react-native';

import type { LigneDeLaSemaine } from '@/domain/semaine-programme';
import type { LignePrescription } from '@/domain/types';

import { couleurs, polices } from '../theme';

export const semaineDe = (l: LignePrescription) => (l as LigneDeLaSemaine).semaine?.texte ?? '';

export function CetteSemaine({ ligne, sombre }: { ligne: LignePrescription; sombre?: boolean }) {
  const s = (ligne as LigneDeLaSemaine).semaine;
  if (!s) return null;
  return (
    <View
      accessibilityLabel={`Cette semaine, semaine ${s.numero} : ${s.texte}`}
      style={{
        marginTop: 6,
        borderRadius: 10,
        paddingVertical: 8,
        paddingHorizontal: 10,
        backgroundColor: sombre ? 'rgba(255,255,255,0.12)' : couleurs.orangeClair,
      }}
    >
      <Text style={{ fontFamily: polices.texteGras, fontSize: 13, color: sombre ? '#FFFFFF' : '#7C2D12' }}>
        Cette semaine (semaine {s.numero}) : <Text style={{ fontFamily: polices.texte }}>{s.texte}</Text>
      </Text>
    </View>
  );
}
