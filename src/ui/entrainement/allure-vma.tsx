// Dans une séance du client : un « 65–75 % VMA » écrit par le coach devient son allure au km, calculée avec sa
// dernière VMA mesurée. Rien ne s'affiche sans VMA, sans % VMA dans la ligne, ou quand le coach regarde.
import { Text } from 'react-native';

import { depot } from '@/data';
import { useSession } from '@/data/session';
import { allureDansTexte, allureLisible } from '@/domain/allures';
import { allureDeSerie, comparerAllure, lireDuree } from '@/domain/suivi-course';
import { cardioDansTexte, vmaActuelle, zonesCardioActuelles } from '@/domain/allures-client';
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

/**
 * Dans une séance du client : un « zone 2 cardio » écrit par le coach devient sa fourchette de pouls, calculée avec son
 * dernier test « Zones cardio (Karvonen) ». Utile en côte et en trail, où l'allure au km ne veut plus rien dire.
 */
export function ZoneCardio({ texte, sombre }: { texte: string; sombre?: boolean }) {
  const { profil } = useSession();
  const clientId = profil?.role === 'client' ? profil.clientId : '';
  const aZone = /zones?\s+[1-5](?:\s*(?:[-–]|à)\s*[1-5])?\s+cardio\b/i.test(texte);
  const tests = useCharger(() => (clientId && aZone ? depot.testsClient(clientId) : Promise.resolve([])), clientId && aZone ? `mes-allures-${clientId}` : 'zone-cardio-sans', { surLeTelephone: true });
  if (!clientId || !aZone) return null;
  const c = cardioDansTexte(texte, zonesCardioActuelles(tests.donnee ?? [])?.zones);
  if (!c) return null;
  return (
    <Text style={{ fontFamily: polices.texteGras, fontSize: 14, color: sombre ? '#FFFFFF' : couleurs.texte }}>
      Ton cardio : {c.texte}
      <Text style={{ fontFamily: polices.texte, fontSize: 12, color: sombre ? 'rgba(255,255,255,0.7)' : couleurs.texteDoux }}>
        {`  (zone ${c.zones}, d’après ton test de pouls)`}
      </Text>
    </Text>
  );
}

const VERDICT = { 'trop-vite': 'plus vite que prévu', 'dans-la-cible': 'dans ta cible', 'trop-lent': 'plus lent que prévu' } as const;

/**
 * Sous une ligne de course, dès qu'une série a une durée et une distance : l'allure réelle, comparée à l'allure
 * prévue quand la ligne a un % VMA et que la VMA du client est connue.
 */
export function AllureReelle({
  texte,
  series,
  prevuS,
  sombre,
}: {
  texte: string;
  series: { duree?: string; distance?: string }[];
  /** Temps prévu par série (s), pour signaler un écart de plus de 15 %. */
  prevuS?: number;
  sombre?: boolean;
}) {
  const { profil } = useSession();
  const clientId = profil?.role === 'client' ? profil.clientId : '';
  const aVma = /%\s*(?:de\s+\S+\s+)?VMA/i.test(texte);
  const tests = useCharger(() => (clientId && aVma ? depot.testsClient(clientId) : Promise.resolve([])), clientId && aVma ? `mes-allures-${clientId}` : 'allure-vma-sans', { surLeTelephone: true });
  const durees = series.map((s) => lireDuree(s.duree ?? '') ?? undefined);
  const allures = series.map((s, i) => allureDeSerie(durees[i], Number((s.distance ?? '').replace(',', '.')) || undefined));
  const v = vmaActuelle(tests.donnee ?? []);
  const cible = allureDansTexte(texte, v?.vma);
  const couleur = sombre ? '#FFFFFF' : couleurs.texte;
  const doux = sombre ? 'rgba(255,255,255,0.7)' : couleurs.texteDoux;
  const nom = (i: number) => (series.length > 1 ? `S${i + 1} ` : '');
  const ecarts = prevuS
    ? durees.flatMap((d, i) => (d && Math.abs(d - prevuS) / prevuS > 0.15 ? [`${nom(i)}prévu ${dureeLisible(prevuS)}, fait ${dureeLisible(d)}`] : []))
    : [];
  const sansDistance = !series.some((s) => s.distance?.trim());
  return (
    <>
      {allures.some((a) => a !== null) && (
        <Text accessibilityLabel="Allure réelle" style={{ fontFamily: polices.texte, fontSize: 13, color: couleur }}>
          <Text style={{ fontFamily: polices.texteGras }}>Allure réelle : </Text>
          {allures
            .map((a, i) => (a === null ? null : `${nom(i)}${allureLisible(a)} /km${cible ? ` (${VERDICT[comparerAllure(a, cible)]})` : ''}`))
            .filter(Boolean)
            .join(' · ')}
        </Text>
      )}
      {ecarts.length > 0 && <Text style={{ fontFamily: polices.texteGras, fontSize: 13, color: couleur }}>Écart avec le prévu : {ecarts.join(' · ')}</Text>}
      {sansDistance && (
        <Text style={{ fontFamily: polices.texte, fontSize: 12, color: doux }}>Distance facultative : sans montre, lance le chrono puis valide avec ✓.</Text>
      )}
    </>
  );
}

const dureeLisible = (s: number) => {
  const t = Math.round(s);
  if (t % 60 === 0) return `${t / 60} min`;
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
};
