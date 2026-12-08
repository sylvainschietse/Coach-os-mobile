/// <reference types="node" />
// Composition corporelle des mensurations dans un vrai Postgres (PGlite) : colonnes facultatives, bornes, mesure seule
// acceptée, cloisonnement entre clients. La migration peut être collée deux fois.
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

describe('composition corporelle', () => {
  it('le client enregistre sa pesée Renpho complète', async () => {
    await en(
      ids.userClientA,
      `insert into public.mensurations (client_id, date, poids_kg, masse_grasse_pct, masse_maigre_kg, muscle_squelettique_pct, graisse_viscerale,
        graisse_sous_cutanee_pct, eau_corporelle_kg, masse_osseuse_kg, proteines_pct, metabolisme_base_kcal, age_metabolique, envoi_id)
       values ($1, '2026-11-30', 72.4, 21.5, 56.8, 48.2, 8, 18.9, 39.1, 2.9, 17.6, 1580, 31, 'balance:2026-11-30')`,
      [ids.clientA],
    );
    const { rows } = await en(ids.userCoach1, `select graisse_viscerale, age_metabolique, metabolisme_base_kcal from public.mensurations where client_id = $1`, [ids.clientA]);
    expect(rows.map((r) => ({ v: Number(r.graisse_viscerale), a: Number(r.age_metabolique), m: Number(r.metabolisme_base_kcal) }))).toEqual([{ v: 8, a: 31, m: 1580 }]);
  });

  it('une seule mesure de composition suffit ; une ligne vide reste refusée', async () => {
    await en(ids.userClientA, `insert into public.mensurations (client_id, date, graisse_viscerale) values ($1, '2026-11-29', 9)`, [ids.clientA]);
    await expect(en(ids.userClientA, `insert into public.mensurations (client_id, date) values ($1, '2026-11-28')`, [ids.clientA])).rejects.toThrow(/mensuration_non_vide/);
  });

  it('les valeurs impossibles sont refusées', async () => {
    await expect(en(ids.userClientA, `insert into public.mensurations (client_id, graisse_viscerale) values ($1, 80)`, [ids.clientA])).rejects.toThrow();
    await expect(en(ids.userClientA, `insert into public.mensurations (client_id, age_metabolique) values ($1, 3)`, [ids.clientA])).rejects.toThrow();
  });

  it('un autre coach ne voit rien', async () => {
    expect((await en(ids.userCoach2, `select 1 from public.mensurations where client_id = $1`, [ids.clientA])).rows).toEqual([]);
  });

  it('la migration peut être collée deux fois', async () => {
    await db.exec(readFileSync(join(__dirname, '../supabase/migrations/20261207000000_composition_corporelle.sql'), 'utf8'));
    expect((await en(ids.userClientA, `select count(*)::int as n from public.mensurations where client_id = $1`, [ids.clientA])).rows[0].n).toBe(2);
  });
});
