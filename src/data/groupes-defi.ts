// Groupes de clients enregistrés par le coach (ex. « Groupe du mardi ») pour cocher vite les participants d'un défi.
// En vrai, dans la base (table groupes_clients) : le coach les retrouve sur téléphone et ordinateur.
// En démo, ils restent sur l'appareil.
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { SupabaseClient } from '@supabase/supabase-js';

import type { GroupeParticipants } from '@/domain/defis';
import { nouvelId } from '@/lib/identifiant';

import { supabase } from './supabase';

export interface DepotGroupes {
  lire(coachId: string): Promise<GroupeParticipants[]>;
  /** Un groupe du même nom est remplacé. Renvoie la liste à jour. */
  enregistrer(coachId: string, nom: string, membres: string[]): Promise<GroupeParticipants[]>;
  supprimer(coachId: string, id: string): Promise<GroupeParticipants[]>;
}

const parNom = (a: GroupeParticipants, b: GroupeParticipants) => a.nom.localeCompare(b.nom, 'fr');

// ---------- Démo ----------

const cle = (coachId: string) => `coachos.groupes-defi.${coachId}`;
async function lireLocal(coachId: string): Promise<GroupeParticipants[]> {
  try {
    const brut = await AsyncStorage.getItem(cle(coachId));
    return brut ? (JSON.parse(brut) as GroupeParticipants[]) : [];
  } catch {
    return [];
  }
}
const depotDemo: DepotGroupes = {
  async lire(coachId) {
    return (await lireLocal(coachId)).sort(parNom);
  },
  async enregistrer(coachId, nom, membres) {
    const avant = (await lireLocal(coachId)).filter((g) => g.nom.toLowerCase() !== nom.toLowerCase());
    const liste = [...avant, { id: nouvelId(), nom, membres }].sort(parNom);
    await AsyncStorage.setItem(cle(coachId), JSON.stringify(liste));
    return liste;
  },
  async supprimer(coachId, id) {
    const liste = (await lireLocal(coachId)).filter((g) => g.id !== id);
    await AsyncStorage.setItem(cle(coachId), JSON.stringify(liste));
    return liste;
  },
};

// ---------- Supabase ----------

const PAS_ACTIVE = 'Les groupes ne sont pas encore activés sur le serveur : il faut passer la mise à jour de la base (groupes de clients).';
function verifier<T>({ data, error }: { data: T; error: { message: string; code?: string } | null }): T {
  if (error) throw new Error(error.code === 'PGRST205' || error.code === '42P01' || /could not find/i.test(error.message) ? PAS_ACTIVE : error.message);
  return data;
}

function creerDepotSupabase(db: SupabaseClient): DepotGroupes {
  const lire = async (coachId: string) =>
    (verifier(await db.from('groupes_clients').select('id, nom, membres').eq('coach_id', coachId)) as GroupeParticipants[]).sort(parNom);
  return {
    lire,
    async enregistrer(coachId, nom, membres) {
      verifier(await db.from('groupes_clients').upsert({ coach_id: coachId, nom: nom.trim(), membres }, { onConflict: 'coach_id,nom' }));
      return lire(coachId);
    },
    async supprimer(coachId, id) {
      verifier(await db.from('groupes_clients').delete().eq('id', id));
      return lire(coachId);
    },
  };
}

export const groupesDefi: DepotGroupes = supabase ? creerDepotSupabase(supabase) : depotDemo;
