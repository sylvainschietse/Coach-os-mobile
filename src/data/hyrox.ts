// Préparation HYROX d'un client : catégorie, temps cible et séances enchaînées faites, dans la table reglages_hyrox.
// Le coach et le client lisent et écrivent la même ligne. Table absente (base pas encore mise à jour) : rien de
// réglé, et l'enregistrement le dit.
import { lireReglagesHyrox, type ReglagesHyrox } from '@/domain/hyrox';

import { supabase } from './supabase';

export interface DepotHyrox {
  lire(clientId: string): Promise<ReglagesHyrox>;
  enregistrer(clientId: string, r: ReglagesHyrox): Promise<void>;
}

const memoire = new Map<string, ReglagesHyrox>();

const demo: DepotHyrox = {
  async lire(clientId) {
    return memoire.get(clientId) ?? { enchaines: [] };
  },
  async enregistrer(clientId, r) {
    memoire.set(clientId, lireReglagesHyrox({ categorie: r.categorie, objectif_s: r.objectifS, enchaines: r.enchaines }));
  },
};

function enLigne(db: NonNullable<typeof supabase>): DepotHyrox {
  return {
    async lire(clientId) {
      const { data, error } = await db.from('reglages_hyrox').select('categorie, objectif_s, enchaines').eq('client_id', clientId).maybeSingle();
      if (error) return { enchaines: [] };
      return lireReglagesHyrox(data);
    },
    async enregistrer(clientId, r) {
      const propre = lireReglagesHyrox({ categorie: r.categorie, objectif_s: r.objectifS, enchaines: r.enchaines });
      const { error } = await db.from('reglages_hyrox').upsert({
        client_id: clientId,
        categorie: propre.categorie ?? null,
        objectif_s: propre.objectifS ?? null,
        enchaines: propre.enchaines,
        modifie_le: new Date().toISOString(),
      });
      if (error)
        throw new Error(
          error.code === '42P01' || /reglages_hyrox/.test(error.message)
            ? 'La préparation HYROX n’est pas encore activée sur le serveur : la base doit d’abord être mise à jour.'
            : 'La préparation HYROX n’a pas pu être enregistrée. Réessaie.',
        );
    },
  };
}

export const hyrox: DepotHyrox = supabase ? enLigne(supabase) : demo;
