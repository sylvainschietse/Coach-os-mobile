/// <reference types="node" />
// Questionnaires de suivi dans un vrai Postgres (PGlite) : le coach envoie, le client répond par la fonction dédiée,
// personne d'autre ne lit ni ne répond. La migration peut être collée deux fois.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { PGlite } from '@electric-sql/pglite';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const ids = {
  userCoach1: '10000000-0000-4000-8000-000000000001',
  userCoach2: '10000000-0000-4000-8000-000000000002',
  userClientA: '10000000-0000-4000-8000-0000000000a1',
  userClientB: '10000000-0000-4000-8000-0000000000b1',
  coach1: '20000000-0000-4000-8000-000000000001',
  coach2: '20000000-0000-4000-8000-000000000002',
  clientA: '30000000-0000-4000-8000-0000000000a1',
  clientB: '30000000-0000-4000-8000-0000000000b1',
};

let db: PGlite;

async function en(userId: string, sql: string, params: unknown[] = []) {
  await db.exec(`reset role; set role authenticated; select set_config('test.uid', '${userId}', false);`);
  try {
    return await db.query<Record<string, unknown>>(sql, params);
  } finally {
    await db.exec('reset role;');
  }
}

beforeAll(async () => {
  db = new PGlite();
  await db.exec(`
    create schema auth;
    create table auth.users (id uuid primary key, email text, email_confirmed_at timestamptz);
    create function auth.uid() returns uuid language sql stable as
      $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
    create role authenticated;
    create role anon;
    create schema storage;
    create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
    create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text);
    alter table storage.objects enable row level security;
    create function storage.foldername(name text) returns text[] language sql immutable as
      $$ select (string_to_array(name, '/'))[1:array_length(string_to_array(name, '/'), 1) - 1] $$;
  `);
  const dossier = join(__dirname, '../supabase/migrations');
  for (const f of readdirSync(dossier).filter((x) => x.endsWith('.sql')).sort()) await db.exec(readFileSync(join(dossier, f), 'utf8'));
  await db.exec(`
    insert into auth.users (id) values ('${ids.userCoach1}'), ('${ids.userCoach2}'), ('${ids.userClientA}'), ('${ids.userClientB}');
    insert into public.coachs (id, user_id, nom, lien_questionnaire) values
      ('${ids.coach1}', '${ids.userCoach1}', 'Sylvain', 'sylvain'), ('${ids.coach2}', '${ids.userCoach2}', 'Autre', 'autre');
    insert into public.clients (id, coach_id, prenom, user_id) values
      ('${ids.clientA}', '${ids.coach1}', 'Inès', '${ids.userClientA}'), ('${ids.clientB}', '${ids.coach2}', 'Bruno', '${ids.userClientB}');
  `);
});

afterAll(async () => {
  await db.close();
});

describe('questionnaires de suivi', () => {
  const q1 = '40000000-0000-4000-8000-000000000001';

  it('le coach envoie, le client le voit et y répond une seule fois', async () => {
    await en(ids.userCoach1, `insert into public.questionnaires_suivi (id, client_id, modele) values ($1, $2, 'fatigue')`, [q1, ids.clientA]);
    const { rows } = await en(ids.userClientA, `select modele, statut from public.questionnaires_suivi`);
    expect(rows).toEqual([{ modele: 'fatigue', statut: 'envoye' }]);
    await en(ids.userClientA, `select public.repondre_questionnaire_suivi($1, '{"sommeil":"2"}'::jsonb, 'client')`, [q1]);
    const apres = await en(ids.userCoach1, `select statut, rempli_par, reponses->>'sommeil' as sommeil from public.questionnaires_suivi where id = $1`, [q1]);
    expect(apres.rows).toEqual([{ statut: 'rempli', rempli_par: 'client', sommeil: '2' }]);
    await expect(en(ids.userClientA, `select public.repondre_questionnaire_suivi($1, '{}'::jsonb, 'client')`, [q1])).rejects.toThrow(/déjà rempli/);
  });

  it('le client ne peut ni s’en envoyer ni écrire directement la table', async () => {
    await expect(en(ids.userClientA, `insert into public.questionnaires_suivi (client_id, modele) values ($1, 'sante')`, [ids.clientA])).rejects.toThrow();
    const maj = await en(ids.userClientA, `update public.questionnaires_suivi set statut = 'envoye' where id = $1 returning id`, [q1]);
    expect(maj.rows).toEqual([]);
  });

  it('un autre coach et un autre client ne voient rien et ne répondent pas', async () => {
    expect((await en(ids.userCoach2, `select id from public.questionnaires_suivi`)).rows).toEqual([]);
    expect((await en(ids.userClientB, `select id from public.questionnaires_suivi`)).rows).toEqual([]);
    await expect(en(ids.userClientB, `select public.repondre_questionnaire_suivi($1, '{}'::jsonb, 'client')`, [q1])).rejects.toThrow(/introuvable/);
    await expect(en(ids.userCoach2, `insert into public.questionnaires_suivi (client_id, modele) values ($1, 'sante')`, [ids.clientA])).rejects.toThrow();
  });

  it('le client est prévenu de l’envoi, le coach de la réponse', async () => {
    const { rows } = await db.query<{ user_id: string; genre: string }>(`select user_id, genre from public.notifications where genre = 'questionnaire' order by cree_le`);
    expect(rows.map((r) => r.user_id)).toEqual([ids.userClientA, ids.userCoach1]);
  });

  it('la migration peut être collée deux fois', async () => {
    await db.exec(readFileSync(join(__dirname, '../supabase/migrations/20261211000000_questionnaires_suivi.sql'), 'utf8'));
  });
});

describe('envois automatiques de questionnaires', () => {
  const nouveau = '30000000-0000-4000-8000-0000000000c1';
  const envoyes = async (client: string) =>
    (await db.query<{ modele: string }>(`select modele from public.questionnaires_suivi where client_id = $1 and statut = 'envoye' order by modele`, [client])).rows.map((r) => r.modele);

  it('chaque coach règle les siens, et ne voit pas ceux des autres', async () => {
    await en(ids.userCoach1, `insert into public.questionnaires_auto (coach_id, modele, quand, jour) values ($1, 'bienvenue', 'arrivee', 1), ($1, 'check-in', 'semaine', 7), ($1, 'motivation-courte', 'mois', 1)`, [ids.coach1]);
    expect((await en(ids.userCoach2, `select modele from public.questionnaires_auto`)).rows).toEqual([]);
    await expect(en(ids.userCoach2, `insert into public.questionnaires_auto (coach_id, modele, quand) values ($1, 'sante', 'arrivee')`, [ids.coach1])).rejects.toThrow();
    await expect(en(ids.userClientA, `insert into public.questionnaires_auto (coach_id, modele, quand) values ($1, 'sante', 'arrivee')`, [ids.coach1])).rejects.toThrow();
  });

  it('un nouveau client reçoit tout de suite les questionnaires d’arrivée', async () => {
    await db.query(`insert into public.clients (id, coach_id, prenom) values ($1, $2, 'Chloé')`, [nouveau, ids.coach1]);
    expect(await envoyes(nouveau)).toEqual(['bienvenue']);
  });

  it('chaque matin, les envois du jour partent une seule fois', async () => {
    // Le 13 décembre 2026 est un dimanche : le point de la semaine part, pas la motivation du mois.
    await db.query(`update public.clients set created_at = '2026-12-01' where id = $1`, [ids.clientA]);
    const avant = await envoyes(ids.clientA);
    await db.query(`select public._envoyer_questionnaires_auto('2026-12-13')`);
    expect(await envoyes(ids.clientA)).toEqual([...avant, 'check-in'].sort());
    // Toujours en attente : pas de doublon le dimanche suivant.
    await db.query(`select public._envoyer_questionnaires_auto('2026-12-20')`);
    expect((await envoyes(ids.clientA)).filter((m) => m === 'check-in')).toHaveLength(1);
    // Le 1er du mois : la motivation.
    await db.query(`select public._envoyer_questionnaires_auto('2027-01-01')`);
    expect(await envoyes(ids.clientA)).toContain('motivation-courte');
    // Le client d'un autre coach ne reçoit rien.
    expect(await envoyes(ids.clientB)).toEqual([]);
  });

  it('un réglage coupé ne part plus, et la fonction n’est pas appelable par un utilisateur', async () => {
    await en(ids.userCoach1, `update public.questionnaires_auto set actif = false`);
    const avant = await envoyes(nouveau);
    await db.query(`select public._envoyer_questionnaires_auto('2026-12-27')`);
    expect(await envoyes(nouveau)).toEqual(avant);
    await expect(en(ids.userCoach1, `select public._envoyer_questionnaires_auto()`)).rejects.toThrow();
  });

  it('la migration peut être collée deux fois', async () => {
    await db.exec(readFileSync(join(__dirname, '../supabase/migrations/20261212000000_questionnaires_auto.sql'), 'utf8'));
  });
});
