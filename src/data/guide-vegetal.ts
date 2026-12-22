// Guide « Nutrition sportive végétale » : débloqué ou non pour un client, offert par le coach, et lu par lien temporaire.
// Le PDF n'est jamais dans l'appli (ni dans la version web publique) : la fonction serveur guide-vegetal vérifie les droits
// et renvoie un lien valable une heure vers le fichier privé.
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { SupabaseClient } from '@supabase/supabase-js';

import type { Offre } from '@/domain/offres';

import { offres } from './offres';
import { supabase } from './supabase';

export interface DepotGuideVegetal {
  /** Le client a le guide (acheté, ou offert par son coach). */
  debloque(clientId: string): Promise<boolean>;
  /** Coach : offre le guide à son client, ou le lui retire. */
  offrir(clientId: string, oui: boolean): Promise<void>;
  /** Lien temporaire vers le PDF, si la personne connectée y a droit. */
  lien(): Promise<string>;
  /** Client : l'offre de son coach qui vend le guide, s'il y en a une en vente. */
  offreDuCoach(): Promise<Offre | undefined>;
}

// ---------- Démo : le réglage reste sur l'appareil, pas de PDF ----------

const CLE = 'coachos.demo.guide-vegetal';
const lireDemo = async (): Promise<string[]> => {
  try {
    return JSON.parse((await AsyncStorage.getItem(CLE)) ?? '[]') as string[];
  } catch {
    return [];
  }
};

const depotDemo: DepotGuideVegetal = {
  async debloque(clientId) {
    return (await lireDemo()).includes(clientId);
  },
  async offrir(clientId, oui) {
    const ids = (await lireDemo()).filter((id) => id !== clientId);
    await AsyncStorage.setItem(CLE, JSON.stringify(oui ? [...ids, clientId] : ids));
  },
  async lien() {
    throw new Error('En démo, le guide ne s’ouvre pas : il faut un vrai compte.');
  },
  async offreDuCoach() {
    return undefined;
  },
};

// ---------- Supabase ----------

function creerDepotSupabase(db: SupabaseClient): DepotGuideVegetal {
  return {
    async debloque(clientId) {
      const { data, error } = await db.from('clients').select('guide_vegetal').eq('id', clientId).maybeSingle();
      // Base pas encore à jour (colonne absente) : le guide reste simplement fermé.
      if (error) return false;
      return !!(data as { guide_vegetal?: boolean } | null)?.guide_vegetal;
    },
    async offrir(clientId, oui) {
      const { error } = await db.from('clients').update({ guide_vegetal: oui }).eq('id', clientId);
      if (error) throw new Error('Le guide n’a pas pu être offert. Réessaie.');
    },
    async lien() {
      const { data, error } = await db.functions.invoke<{ lien?: string; erreur?: string }>('guide-vegetal', { body: {} });
      if (data?.lien) return data.lien;
      let message = data?.erreur;
      try {
        const ctx = (error as { context?: Response } | null)?.context;
        message ??= ctx ? ((await ctx.json()) as { erreur?: string }).erreur : undefined;
      } catch {
        /* corps illisible */
      }
      throw new Error(message ?? 'Le guide ne s’ouvre pas pour le moment. Réessaie.');
    },
    async offreDuCoach() {
      try {
        return (await offres.lister()).find((o) => o.active && o.guide);
      } catch {
        return undefined;
      }
    },
  };
}

export const guideVegetal: DepotGuideVegetal = supabase ? creerDepotSupabase(supabase) : depotDemo;
