// Mot du coach sur les séances faites par ses clients : en démo sur l'appareil, ou dans Supabase (table
// commentaires_seances sous RLS : le coach écrit pour ses clients, le client lit les siens).
// Le premier mot sur une séance part aussi dans la messagerie : le client est prévenu sur son téléphone
// comme pour tout message du coach. Une correction ensuite ne renvoie pas de message.
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { SupabaseClient } from '@supabase/supabase-js';
import { useEffect } from 'react';

import {
  cleCible,
  nettoyerCommentaire,
  texteMessageCommentaire,
  verifierCommentaire,
  type CibleSeance,
  type CommentaireSeance,
} from '@/domain/commentaires-seances';
import { nouvelId } from '@/lib/identifiant';
import { useCharger } from '@/lib/useCharger';

import { messagerie } from './messagerie';
import { supabase } from './supabase';

/** De quoi écrire le message au client : « … ta séance « Haut du corps » du 5 déc. ». */
export interface SeanceCommentee {
  clientId: string;
  cible: CibleSeance;
  titre: string;
  jourLisible: string;
}

export interface DepotCommentairesSeances {
  /** Les mots du coach sur les séances d'un client (le client ne lit que les siens). */
  duClient(clientId: string): Promise<CommentaireSeance[]>;
  /** Écrit ou corrige le mot du coach. Le premier part aussi en message au client. */
  enregistrer(s: SeanceCommentee, texte: string): Promise<CommentaireSeance>;
  retirer(c: CommentaireSeance): Promise<void>;
}

// Les écrans qui montrent les séances d'un client se rechargent quand un mot change.
const abonnes = new Set<() => void>();
const prevenir = () => abonnes.forEach((fn) => fn());

function controler(texte: string) {
  const refus = verifierCommentaire(texte);
  if (refus) throw new Error(refus);
}

async function prevenirClient(s: SeanceCommentee, texte: string) {
  // Le mot est enregistré : si le message ne part pas, le client le verra quand même sous sa séance.
  try {
    await messagerie.envoyer(s.clientId, 'coach', texteMessageCommentaire(s.titre, s.jourLisible, texte), undefined);
  } catch {
    // Rien de bloquant.
  }
}

// ---------- Démo ----------

const CLE = 'coachos.demo.commentaires-seances';

async function lireDemo(): Promise<CommentaireSeance[]> {
  try {
    return JSON.parse((await AsyncStorage.getItem(CLE)) ?? '[]') as CommentaireSeance[];
  } catch {
    return [];
  }
}
const ecrireDemo = (l: CommentaireSeance[]) => AsyncStorage.setItem(CLE, JSON.stringify(l));

export const commentairesSeancesDemo: DepotCommentairesSeances = {
  async duClient(clientId) {
    return (await lireDemo()).filter((c) => c.clientId === clientId);
  },
  async enregistrer(s, brut) {
    controler(brut);
    const texte = nettoyerCommentaire(brut);
    const l = await lireDemo();
    const i = l.findIndex((c) => c.clientId === s.clientId && cleCible(c.cible) === cleCible(s.cible));
    const maintenant = new Date().toISOString();
    const c: CommentaireSeance =
      i >= 0 ? { ...l[i], texte, modifieLe: maintenant } : { id: nouvelId(), clientId: s.clientId, cible: s.cible, texte, creeLe: maintenant, modifieLe: maintenant };
    if (i >= 0) l[i] = c;
    else l.push(c);
    await ecrireDemo(l);
    if (i < 0) await prevenirClient(s, texte);
    prevenir();
    return c;
  },
  async retirer(c) {
    await ecrireDemo((await lireDemo()).filter((x) => x.id !== c.id));
    prevenir();
  },
};

// ---------- Supabase ----------

type Ligne = {
  id: string;
  client_id: string;
  realisation_id: string | null;
  activite_id: string | null;
  texte: string;
  cree_le: string;
  modifie_le: string;
};
const COLONNES = 'id, client_id, realisation_id, activite_id, texte, cree_le, modifie_le';
const versCommentaire = (l: Ligne): CommentaireSeance => ({
  id: l.id,
  clientId: l.client_id,
  cible: l.realisation_id ? { type: 'programme', id: l.realisation_id } : { type: 'activite', id: l.activite_id ?? '' },
  texte: l.texte,
  creeLe: l.cree_le,
  modifieLe: l.modifie_le,
});

export const COMMENTAIRES_PAS_ACTIVES = 'Les commentaires de séance ne sont pas encore activés sur le serveur : il faut d’abord passer la mise à jour SQL.';
const absente = (e: { message: string; code?: string }) => ['PGRST205', '42P01'].includes(e.code ?? '') || /commentaires_seances/.test(e.message);

export function creerCommentairesSeancesSupabase(db: SupabaseClient): DepotCommentairesSeances {
  return {
    async duClient(clientId) {
      const r = await db.from('commentaires_seances').select(COLONNES).eq('client_id', clientId).limit(1000);
      // Base pas encore à jour : pas de commentaire, rien ne casse.
      if (r.error) {
        if (absente(r.error)) return [];
        throw new Error(r.error.message);
      }
      return (r.data as Ligne[]).map(versCommentaire);
    },
    async enregistrer(s, brut) {
      controler(brut);
      const texte = nettoyerCommentaire(brut);
      const colonne = s.cible.type === 'programme' ? 'realisation_id' : 'activite_id';
      const existant = await db.from('commentaires_seances').select(COLONNES).eq(colonne, s.cible.id).maybeSingle();
      if (existant.error) throw new Error(absente(existant.error) ? COMMENTAIRES_PAS_ACTIVES : existant.error.message);
      if (existant.data) {
        const r = await db
          .from('commentaires_seances')
          .update({ texte, modifie_le: new Date().toISOString() })
          .eq('id', (existant.data as Ligne).id)
          .select(COLONNES)
          .single();
        if (r.error) throw new Error(r.error.message);
        prevenir();
        return versCommentaire(r.data as Ligne);
      }
      const coachId = (await db.rpc('mon_coach_id')).data as string | null;
      if (!coachId) throw new Error('Seul le coach peut commenter une séance.');
      const r = await db
        .from('commentaires_seances')
        .insert({ id: nouvelId(), coach_id: coachId, client_id: s.clientId, [colonne]: s.cible.id, texte })
        .select(COLONNES)
        .single();
      if (r.error) throw new Error(absente(r.error) ? COMMENTAIRES_PAS_ACTIVES : r.error.message);
      await prevenirClient(s, texte);
      prevenir();
      return versCommentaire(r.data as Ligne);
    },
    async retirer(c) {
      const r = await db.from('commentaires_seances').delete().eq('id', c.id);
      if (r.error) throw new Error(r.error.message);
      prevenir();
    },
  };
}

export const commentairesSeances: DepotCommentairesSeances = supabase ? creerCommentairesSeancesSupabase(supabase) : commentairesSeancesDemo;

// Plusieurs séances d'un même client à l'écran : une seule lecture à la fois.
const enCours = new Map<string, Promise<CommentaireSeance[]>>();
function lireDuClient(clientId: string) {
  let p = enCours.get(clientId);
  if (!p) {
    p = commentairesSeances.duClient(clientId).finally(() => enCours.delete(clientId));
    enCours.set(clientId, p);
  }
  return p;
}

/** Les mots du coach sur les séances d'un client, rangés par séance ; se recharge quand un mot change. */
export function useCommentairesSeances(clientId: string | undefined) {
  const c = useCharger(
    async () => {
      const l = clientId ? await lireDuClient(clientId).catch(() => [] as CommentaireSeance[]) : [];
      return Object.fromEntries(l.map((x) => [cleCible(x.cible), x])) as Record<string, CommentaireSeance>;
    },
    `commentaires-seances-${clientId ?? ''}`,
  );
  const { recharger } = c;
  useEffect(() => {
    abonnes.add(recharger);
    return () => {
      abonnes.delete(recharger);
    };
  }, [recharger]);
  return c;
}
