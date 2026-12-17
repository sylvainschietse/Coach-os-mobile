// Envois automatiques de questionnaires du coach : table questionnaires_auto (une ligne par questionnaire programmé).
// Le serveur envoie les questionnaires « à l'arrivée » à chaque nouveau client, et les autres chaque matin à 7 h.
// En démo, les réglages sont gardés sur l'appareil mais rien ne part tout seul.
import AsyncStorage from '@react-native-async-storage/async-storage';

import { jourValide, type RegleAuto } from '@/domain/questionnaires-suivi';

import { supabase } from './supabase';

export interface DepotQuestionnairesAuto {
  lire(): Promise<RegleAuto[]>;
  enregistrer(r: RegleAuto): Promise<void>;
  retirer(modele: string): Promise<void>;
}

const PAS_ACTIVE = 'Les envois automatiques ne sont pas encore activés sur le serveur : la base doit d’abord être mise à jour.';
const absente = (e: { code?: string; message?: string }) => e.code === '42P01' || /questionnaires_auto/.test(e.message ?? '');

const CLE_DEMO = 'coachos.demo.questionnaires-auto';
const lireDemo = async (): Promise<RegleAuto[]> => {
  try {
    const brut = await AsyncStorage.getItem(CLE_DEMO);
    return brut ? (JSON.parse(brut) as RegleAuto[]) : [];
  } catch {
    return [];
  }
};

const demo: DepotQuestionnairesAuto = {
  lire: lireDemo,
  async enregistrer(r) {
    const propre = { ...r, jour: jourValide(r.quand, r.jour) };
    await AsyncStorage.setItem(CLE_DEMO, JSON.stringify([...(await lireDemo()).filter((x) => x.modele !== r.modele), propre]));
  },
  async retirer(modele) {
    await AsyncStorage.setItem(CLE_DEMO, JSON.stringify((await lireDemo()).filter((x) => x.modele !== modele)));
  },
};

function enLigne(db: NonNullable<typeof supabase>): DepotQuestionnairesAuto {
  const echec = (error: { code?: string; message?: string } | null, message: string) => {
    if (error) throw new Error(absente(error) ? PAS_ACTIVE : message);
  };
  const monCoach = async () => {
    const { data, error } = await db.rpc('mon_coach_id');
    echec(error, 'Ton profil de coach n’a pas pu être lu.');
    if (!data) throw new Error('Ton profil de coach n’a pas pu être lu.');
    return data as string;
  };
  return {
    async lire() {
      const { data, error } = await db.from('questionnaires_auto').select('modele, quand, jour, actif');
      if (error) {
        if (absente(error)) return [];
        throw new Error('Les envois automatiques n’ont pas pu être chargés.');
      }
      return (data ?? []).map((l) => ({ modele: l.modele as string, quand: l.quand as RegleAuto['quand'], jour: Number(l.jour), actif: !!l.actif }));
    },
    async enregistrer(r) {
      const { error } = await db
        .from('questionnaires_auto')
        .upsert({ coach_id: await monCoach(), modele: r.modele, quand: r.quand, jour: jourValide(r.quand, r.jour), actif: r.actif, modifie_le: new Date().toISOString() });
      echec(error, 'Le réglage n’a pas pu être enregistré. Réessaie.');
    },
    async retirer(modele) {
      const { error } = await db.from('questionnaires_auto').delete().eq('modele', modele);
      echec(error, 'Le réglage n’a pas pu être retiré. Réessaie.');
    },
  };
}

export const questionnairesAuto: DepotQuestionnairesAuto = supabase ? enLigne(supabase) : demo;
