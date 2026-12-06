// Dans une séance du client : un « 65–75 % VMA » écrit par le coach devient son allure au km, calculée avec sa
// dernière VMA mesurée. Rien ne s'affiche sans VMA, sans % VMA dans la ligne, ou quand le coach regarde.
import { Text } from 'react-native';

import { depot } from '@/data';
import { useSession } from '@/data/session';
import { allureDansTexte, allureLisible } from '@/domain/allures';
import { allureDeSerie, comparerAllure, lireDuree } from '@/domain/suivi-course';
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

const VERDICT = { 'trop-vite': 'plus vite que prévu', 'dans-la-cible': 'dans ta cible', 'trop-lent': 'plus lent que prévu' } as const;

/**
 * Sous une ligne de course, dès qu'une série a une durée et une distance : l'allure réelle, comparée à l'allure
 * prévue quand la ligne a un % VMA et que la VMA du client est connue.
 */
export function AllureReelle({ texte, series, sombre }: { texte: string; series: { duree?: string; distance?: string }[]; sombre?: boolean }) {
  const { profil } = useSession();
  const clientId = profil?.role === 'client' ? profil.clientId : '';
  const aVma = /%\s*(?:de\s+\S+\s+)?VMA/i.test(texte);
  const tests = useCharger(() => (clientId && aVma ? depot.testsClient(clientId) : Promise.resolve([])), clientId && aVma ? `mes-allures-${clientId}` : 'allure-vma-sans', { surLeTelephone: true });
  const allures = series.map((s) => allureDeSerie(lireDuree(s.duree ?? '') ?? undefined, Number((s.distance ?? '').replace(',', '.')) || undefined));
  if (!allures.some((a) => a !== null)) return null;
  const v = vmaActuelle(tests.donnee ?? []);
  const cible = allureDansTexte(texte, v?.vma);
  const couleur = sombre ? '#FFFFFF' : couleurs.texte;
  return (
    <Text accessibilityLabel="Allure réelle" style={{ fontFamily: polices.texte, fontSize: 13, color: couleur }}>
      <Text style={{ fontFamily: polices.texteGras }}>Allure réelle : </Text>
      {allures
        .map((a, i) => {
          if (a === null) return null;
          const serie = series.length > 1 ? `S${i + 1} ` : '';
          return `${serie}${allureLisible(a)} /km${cible ? ` (${VERDICT[comparerAllure(a, cible)]})` : ''}`;
        })
        .filter(Boolean)
        .join(' · ')}
    </Text>
  );
}
