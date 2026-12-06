// Dans une séance du client : un « 65–75 % VMA » écrit par le coach devient son allure au km, calculée avec sa
// dernière VMA mesurée. Rien ne s'affiche sans VMA, sans % VMA dans la ligne, ou quand le coach regarde.
import { Text } from 'react-native';

import { depot } from '@/data';
import { useSession } from '@/data/session';
import { allureDansTexte } from '@/domain/allures';
import { vmaActuelle } from '@/domain/allures-client';
import { useCharger } from '@/lib/useCharger';

import { couleurs, polices } from '../theme';

export function AllureVma({ texte, sombre }: { texte: string; sombre?: boolean }) {
  const { profil } = useSession();
  const clientId = profil?.role === 'client' ? profil.clientId : '';
  const aVma = /%\s*(?:de\s+\S+\s+)?VMA/i.test(texte);
  const tests = useCharger(() => (clientId && aVma ? depot.testsClient(clientId) : Promise.resolve([])), clientId && aVma ? `mes-allures-${clientId}` : 'allure-vma-sans', { surLeTelephone: true });
  if (!clientId || !aVma) return null;
  const v = vmaActuelle(tests.donnee ?? []);
  const a = allureDansTexte(texte, v?.vma);
  if (!a || !v) return null;
  return (
    <Text style={{ fontFamily: polices.texteGras, fontSize: 14, color: sombre ? '#FFFFFF' : couleurs.texte }}>
      Ton allure : {a.texte}
      <Text style={{ fontFamily: polices.texte, fontSize: 12, color: sombre ? 'rgba(255,255,255,0.7)' : couleurs.texteDoux }}>
        {`  (${a.min === a.max ? a.min : `${a.min}–${a.max}`} % de ta VMA de ${String(v.vma).replace('.', ',')} km/h)`}
      </Text>
    </Text>
  );
}
