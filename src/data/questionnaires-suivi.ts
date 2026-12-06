// Questionnaires de suivi envoyés à un client : table questionnaires_suivi (une ligne par envoi, avec ses réponses).
// Le coach envoie ou remplit ; le client remplit ce qu'on lui a envoyé. Table absente (base pas encore mise à
// jour) : la liste est vide et l'envoi le dit clairement.
import AsyncStorage from '@react-native-async-storage/async-storage';

import { aRemplir, type QuestionnaireClient, type Reponses } from '@/domain/questionnaires-suivi';
import { nouvelId } from '@/lib/identifiant';

import { supabase } from './supabase';

export interface DepotQuestionnaires {
  duClient(clientId: string): Promise<QuestionnaireClient[]>;
  /** Ce que le client connecté doit remplir. */
  aRemplir(clientId: string): Promise<QuestionnaireClient[]>;
  envoyer(clientId: string, modele: string): Promise<QuestionnaireClient>;
  /** Le coach remplit avec son client : la ligne est créée déjà remplie. */
  remplirAvec(clientId: string, modele: string, reponses: Reponses): Promise<void>;
  /** Le client (ou le coach) enregistre les réponses d'un questionnaire envoyé. */
  repondre(id: string, reponses: Reponses, par: 'coach' | 'client'): Promise<void>;
  supprimer(id: string): Promise<void>;
}

const abonnes = new Set<() => void>();
export function ecouterQuestionnaires(fn: () => void) {
  abonnes.add(fn);
  return () => {
    abonnes.delete(fn);
  };
}
const prevenir = () => abonnes.forEach((fn) => fn());

const PAS_ACTIVE = 'Les questionnaires ne sont pas encore activés sur le serveur : la base doit d’abord être mise à jour.';
const absente = (e: { code?: string; message?: string }) => e.code === '42P01' || /questionnaires_suivi/.test(e.message ?? '');

// Démo : gardé sur l'appareil, pour que Léa retrouve ce que Sylvain lui a envoyé après avoir changé de profil.
const CLE_DEMO = 'coachos.demo.questionnaires-suivi';
const lireDemo = async (): Promise<QuestionnaireClient[]> => {
  try {
    const brut = await AsyncStorage.getItem(CLE_DEMO);
    return brut ? (JSON.parse(brut) as QuestionnaireClient[]) : [];
  } catch {
    return [];
  }
};
const ecrireDemo = async (liste: QuestionnaireClient[]) => {
  await AsyncStorage.setItem(CLE_DEMO, JSON.stringify(liste));
  prevenir();
};

const demo: DepotQuestionnaires = {
  async duClient(clientId) {
    return (await lireDemo()).filter((q) => q.clientId === clientId).sort((a, b) => (b.rempliLe ?? b.envoyeLe).localeCompare(a.rempliLe ?? a.envoyeLe));
  },
  async aRemplir(clientId) {
    return aRemplir((await lireDemo()).filter((q) => q.clientId === clientId));
  },
  async envoyer(clientId, modele) {
    const q: QuestionnaireClient = { id: nouvelId(), clientId, modele, statut: 'envoye', reponses: {}, envoyeLe: new Date().toISOString() };
    await ecrireDemo([...(await lireDemo()), q]);
    return q;
  },
  async remplirAvec(clientId, modele, reponses) {
    const maintenant = new Date().toISOString();
    await ecrireDemo([...(await lireDemo()), { id: nouvelId(), clientId, modele, statut: 'rempli', reponses, envoyeLe: maintenant, rempliLe: maintenant, rempliPar: 'coach' }]);
  },
  async repondre(id, reponses, par) {
    await ecrireDemo((await lireDemo()).map((q) => (q.id === id ? { ...q, reponses, statut: 'rempli', rempliLe: new Date().toISOString(), rempliPar: par } : q)));
  },
  async supprimer(id) {
    await ecrireDemo((await lireDemo()).filter((q) => q.id !== id));
  },
};

const depuisLigne = (l: Record<string, unknown>): QuestionnaireClient => ({
  id: l.id as string,
  clientId: l.client_id as string,
  modele: l.modele as string,
  statut: l.statut === 'rempli' ? 'rempli' : 'envoye',
  reponses: (l.reponses ?? {}) as Reponses,
  envoyeLe: l.envoye_le as string,
  rempliLe: (l.rempli_le as string | null) ?? undefined,
  rempliPar: (l.rempli_par as 'coach' | 'client' | null) ?? undefined,
});

function enLigne(db: NonNullable<typeof supabase>): DepotQuestionnaires {
  const echec = (error: { code?: string; message?: string } | null, message: string) => {
    if (!error) return;
    throw new Error(absente(error) ? PAS_ACTIVE : message);
  };
  const lire = async (clientId: string) => {
    const { data, error } = await db.from('questionnaires_suivi').select('*').eq('client_id', clientId).order('envoye_le', { ascending: false });
    if (error) {
      if (absente(error)) return [];
      throw new Error('Les questionnaires n’ont pas pu être chargés.');
    }
    return (data ?? []).map(depuisLigne);
  };
  return {
    duClient: lire,
    async aRemplir(clientId) {
      return aRemplir(await lire(clientId));
    },
    async envoyer(clientId, modele) {
      const { data, error } = await db.from('questionnaires_suivi').insert({ id: nouvelId(), client_id: clientId, modele, statut: 'envoye' }).select().single();
      echec(error, 'Le questionnaire n’a pas pu être envoyé. Réessaie.');
      prevenir();
      return depuisLigne(data as Record<string, unknown>);
    },
    async remplirAvec(clientId, modele, reponses) {
      const maintenant = new Date().toISOString();
      const { error } = await db
        .from('questionnaires_suivi')
        .insert({ id: nouvelId(), client_id: clientId, modele, statut: 'rempli', reponses, envoye_le: maintenant, rempli_le: maintenant, rempli_par: 'coach' });
      echec(error, 'Les réponses n’ont pas pu être enregistrées. Réessaie.');
      prevenir();
    },
    async repondre(id, reponses, par) {
      const { error } = await db.rpc('repondre_questionnaire_suivi', { p_id: id, p_reponses: reponses, p_par: par });
      echec(error, 'Tes réponses n’ont pas pu être envoyées. Réessaie.');
      prevenir();
    },
    async supprimer(id) {
      const { error } = await db.from('questionnaires_suivi').delete().eq('id', id);
      echec(error, 'Le questionnaire n’a pas pu être supprimé.');
      prevenir();
    },
  };
}

export const questionnairesSuivi: DepotQuestionnaires = supabase ? enLigne(supabase) : demo;
