// Accès aux défis entre clients : défis du coach, défis où un client participe, classement.
// En démo, les défis restent sur l'appareil et les scores se calculent avec les relevés et séances fictifs.
import AsyncStorage from "@react-native-async-storage/async-storage";
import type { SupabaseClient } from "@supabase/supabase-js";

import { scoreLocal, type Defi, type LigneClassement } from "@/domain/defis";
import { jourLocal } from "@/domain/crm";
import { nouvelId } from "@/lib/identifiant";

import { depot } from "./index";
import { quotidienDemo } from "./quotidien";
import { supabase } from "./supabase";

export interface DefiAvecParticipants extends Defi {
  participants: string[];
}

export interface DepotDefis {
  defisDuCoach(coachId: string): Promise<DefiAvecParticipants[]>;
  /** Les défis où ce client participe (côté client). */
  defisDuClient(clientId: string): Promise<Defi[]>;
  creer(d: Omit<Defi, "id">, participants: string[]): Promise<Defi>;
  supprimer(id: string): Promise<void>;
  /** Le coach indique qu'il a remis la récompense. */
  marquerRecompenseRemise(id: string, remise: boolean): Promise<void>;
  quitter(defiId: string, clientId: string): Promise<void>;
  classement(defiId: string, moi?: string): Promise<LigneClassement[]>;
}

// ---------- Démo ----------

const CLE = "coachos.demo.defis";
async function lire(): Promise<DefiAvecParticipants[]> {
  try {
    const brut = await AsyncStorage.getItem(CLE);
    return brut ? (JSON.parse(brut) as DefiAvecParticipants[]) : [];
  } catch {
    return [];
  }
}
const sauver = (d: DefiAvecParticipants[]) =>
  AsyncStorage.setItem(CLE, JSON.stringify(d));

const depotDemo: DepotDefis = {
  async defisDuCoach(coachId) {
    return (await lire())
      .filter((d) => d.coachId === coachId)
      .sort((a, b) => b.fin.localeCompare(a.fin));
  },
  async defisDuClient(clientId) {
    return (await lire())
      .filter((d) => d.participants.includes(clientId))
      .sort((a, b) => b.fin.localeCompare(a.fin));
  },
  async creer(d, participants) {
    const defi: DefiAvecParticipants = { ...d, id: nouvelId(), participants };
    await sauver([...(await lire()), defi]);
    return defi;
  },
  async supprimer(id) {
    await sauver((await lire()).filter((d) => d.id !== id));
  },
  async marquerRecompenseRemise(id, remise) {
    await sauver(
      (await lire()).map((d) =>
        d.id === id ? { ...d, recompenseRemise: remise } : d,
      ),
    );
  },
  async quitter(defiId, clientId) {
    await sauver(
      (await lire()).map((d) =>
        d.id === defiId
          ? { ...d, participants: d.participants.filter((p) => p !== clientId) }
          : d,
      ),
    );
  },
  async classement(defiId, moi) {
    const d = (await lire()).find((x) => x.id === defiId);
    if (!d) return [];
    const clients = await depot.clientsDuCoach(d.coachId);
    return Promise.all(
      d.participants.map(async (id) => {
        const c = clients.find((x) => x.id === id);
        const [releves, realisations] = await Promise.all([
          quotidienDemo.releves(id, d.debut),
          depot.realisationsDuClient(id),
        ]);
        const seances = realisations.map((r) => ({
          jour: jourLocal(new Date(r.fin)),
        }));
        return {
          clientId: id,
          nom: c
            ? `${c.prenom}${c.nom ? ` ${c.nom.trim().charAt(0)}.` : ""}`
            : "Participant",
          score: scoreLocal(d, releves, seances),
          moi: id === moi,
        };
      }),
    );
  },
};

// ---------- Supabase ----------

const PAS_ACTIVE =
  "Les défis ne sont pas encore activés sur le serveur : il faut passer la mise à jour de la base (défis).";
function verifier<T>({
  data,
  error,
}: {
  data: T;
  error: { message: string; code?: string } | null;
}): T {
  if (error)
    throw new Error(
      error.code === "PGRST205" ||
        error.code === "42P01" ||
        error.code === "PGRST202" ||
        /could not find/i.test(error.message)
        ? PAS_ACTIVE
        : error.message,
    );
  return data;
}

type LigneDefi = {
  id: string;
  coach_id: string;
  titre: string;
  mesure: Defi["mesure"];
  objectif: number | string | null;
  debut: string;
  fin: string;
  recompense?: string | null;
  recompense_pour?: "premier" | "objectif";
  recompense_remise?: boolean;
};
const versDefi = (l: LigneDefi): Defi => ({
  id: l.id,
  coachId: l.coach_id,
  titre: l.titre,
  mesure: l.mesure,
  objectif: l.objectif === null ? null : Number(l.objectif),
  debut: l.debut,
  fin: l.fin,
  recompense: l.recompense ?? null,
  recompensePour: l.recompense_pour ?? "premier",
  recompenseRemise: !!l.recompense_remise,
});

function creerDepotSupabase(db: SupabaseClient): DepotDefis {
  return {
    async defisDuCoach(coachId) {
      const lignes = verifier(
        await db
          .from("defis")
          .select("*, defis_participants(client_id)")
          .eq("coach_id", coachId)
          .order("fin", { ascending: false }),
      ) as (LigneDefi & { defis_participants: { client_id: string }[] })[];
      return lignes.map((l) => ({
        ...versDefi(l),
        participants: l.defis_participants.map((p) => p.client_id),
      }));
    },
    async defisDuClient() {
      // Les règles d'accès ne laissent voir au client que les défis où il participe.
      return (
        verifier(
          await db.from("defis").select("*").order("fin", { ascending: false }),
        ) as LigneDefi[]
      ).map(versDefi);
    },
    async creer(d, participants) {
      const id = nouvelId();
      verifier(
        await db
          .from("defis")
          .insert({
            id,
            coach_id: d.coachId,
            titre: d.titre.trim(),
            mesure: d.mesure,
            objectif: d.objectif ?? null,
            debut: d.debut,
            fin: d.fin,
            recompense: d.recompense?.trim() || null,
            recompense_pour: d.recompensePour ?? "premier",
          }),
      );
      const ajout = await db
        .from("defis_participants")
        .insert(participants.map((client_id) => ({ defi_id: id, client_id })));
      if (ajout.error) {
        // Pas de défi sans participants : on retire le défi créé à moitié.
        await db.from("defis").delete().eq("id", id);
        verifier(ajout);
      }
      return { ...d, id };
    },
    async supprimer(id) {
      verifier(await db.from("defis").delete().eq("id", id));
    },
    async marquerRecompenseRemise(id, remise) {
      verifier(
        await db
          .from("defis")
          .update({ recompense_remise: remise })
          .eq("id", id),
      );
    },
    async quitter(defiId, clientId) {
      verifier(
        await db
          .from("defis_participants")
          .delete()
          .eq("defi_id", defiId)
          .eq("client_id", clientId),
      );
    },
    async classement(defiId) {
      const lignes = verifier(
        await db.rpc("classement_defi", { p_defi: defiId }),
      ) as {
        client_id: string;
        nom: string;
        score: number | string;
        moi: boolean;
      }[];
      return lignes.map((l) => ({
        clientId: l.client_id,
        nom: l.nom,
        score: Number(l.score),
        moi: l.moi,
      }));
    },
  };
}

export const defis: DepotDefis = supabase
  ? creerDepotSupabase(supabase)
  : depotDemo;
