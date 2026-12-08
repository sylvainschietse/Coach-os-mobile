// Ligne de course d'un seul bloc (footing, sortie longue) : si la montre a enregistré une course aujourd'hui
// (Health Connect ou Apple Santé), le client remplit durée et distance d'un appui.
import { activites } from '@/data/activites';
import { useSession } from '@/data/session';
import { aujourdhuiParis } from '@/domain/entrainement';
import { COURSE, sortieMontreDuJour } from '@/domain/suivi-course';
import type { LignePrescription, Mesure } from '@/domain/types';
import { useCharger } from '@/lib/useCharger';

import { Watch } from '../icones';
import { Action } from './commun';

const km = (m: number) => `${(Math.round(m / 100) / 10).toString().replace('.', ',')} km`;
const duree = (s: number) => {
  const t = Math.round(s);
  const h = Math.floor(t / 3600);
  return `${h ? `${h}:` : ''}${String(Math.floor((t % 3600) / 60)).padStart(h ? 2 : 1, '0')}:${String(t % 60).padStart(2, '0')}`;
};

export function RemplirAvecMontre({
  l,
  dejaRempli,
  desactive,
  onChanger,
}: {
  l: LignePrescription;
  dejaRempli: boolean;
  desactive?: boolean;
  onChanger: (k: string, m: Mesure, v: string) => void;
}) {
  const { profil } = useSession();
  const clientId = profil?.role === 'client' ? profil.clientId : '';
  const concerne = !!clientId && l.series <= 1 && COURSE.test(l.exercice.nom);
  const liste = useCharger(() => (concerne ? activites.liste(clientId, 20).catch(() => []) : Promise.resolve([])), concerne ? `montre-course-${clientId}` : 'montre-sans', {
    surLeTelephone: true,
  });
  if (!concerne || dejaRempli) return null;
  const sortie = sortieMontreDuJour(liste.donnee ?? [], aujourdhuiParis());
  if (!sortie) return null;
  const k = `${l.id}:1`;
  return (
    <Action
      petit
      variante="contour"
      icone={Watch}
      desactive={desactive}
      libelle={`Remplir avec ta montre : ${sortie.distanceM ? `${km(sortie.distanceM)} en ` : ''}${duree(sortie.dureeS)}`}
      onPress={() => {
        onChanger(k, 'duree', duree(sortie.dureeS));
        if (sortie.distanceM) onChanger(k, 'distance', String(Math.round(sortie.distanceM)));
      }}
    />
  );
}
