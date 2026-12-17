/// <reference types="node" />
// Défis entre clients dans un vrai Postgres (PGlite) : le coach lance un défi pour ses clients, chaque participant voit
// le classement (prénom, initiale, score) sans lire les relevés des autres, un client hors du défi ou un autre coach ne voit rien.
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
  userClientC: '10000000-0000-4000-8000-0000000000c1',
  clientC: '30000000-0000-4000-8000-0000000000c1',
  clientAutre: '30000000-0000-4000-8000-0000000000d1',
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
    insert into auth.users (id) values ('${ids.userCoach1}'), ('${ids.userCoach2}'), ('${ids.userClientA}'), ('${ids.userClientB}'), ('${ids.userClientC}');
    insert into public.coachs (id, user_id, nom, lien_questionnaire) values
      ('${ids.coach1}', '${ids.userCoach1}', 'Sylvain', 'sylvain'), ('${ids.coach2}', '${ids.userCoach2}', 'Autre', 'autre');
    insert into public.clients (id, coach_id, prenom, user_id) values
      ('${ids.clientA}', '${ids.coach1}', 'Inès', '${ids.userClientA}'), ('${ids.clientB}', '${ids.coach1}', 'Bruno', '${ids.userClientB}'),
      ('${ids.clientC}', '${ids.coach1}', 'Chloé', '${ids.userClientC}'), ('${ids.clientAutre}', '${ids.coach2}', 'Zoé', null);
    update public.clients set nom = 'Martin' where id = '${ids.clientA}';
    insert into public.suivis_quotidiens (client_id, jour, indicateur, valeur) values
      ('${ids.clientA}', current_date, 'pas', 9000), ('${ids.clientA}', current_date - 1, 'pas', 11000), ('${ids.clientA}', current_date - 40, 'pas', 99999),
      ('${ids.clientB}', current_date, 'pas', 12500);
    insert into public.activites_sport (coach_id, client_id, source, id_externe, sport, debut, duree_s) values
      ('${ids.coach1}', '${ids.clientB}', 'manuel', 'a1', 'course', (current_date - 1 + time '10:00') at time zone 'Europe/Paris', 1800),
      ('${ids.coach1}', '${ids.clientB}', 'manuel', 'a2', 'marche', (current_date - 1 + time '12:00') at time zone 'Europe/Paris', 1800),
      ('${ids.coach1}', '${ids.clientB}', 'manuel', 'a3', 'velo', (current_date - 3 + time '10:00') at time zone 'Europe/Paris', 1800);
  `);
});

afterAll(async () => {
  await db.close();
});

const defi1 = '40000000-0000-4000-8000-000000000001';
const defi2 = '40000000-0000-4000-8000-000000000002';

describe('défis entre clients', () => {
  it('le coach lance un défi et y invite ses clients, pas ceux d’un autre coach', async () => {
    await en(ids.userCoach1, `insert into public.defis (id, coach_id, titre, mesure, objectif, debut, fin) values ($1, $2, '20 000 pas', 'pas', 20000, current_date - 6, current_date)`, [defi1, ids.coach1]);
    await en(ids.userCoach1, `insert into public.defis (id, coach_id, titre, mesure, debut, fin) values ($1, $2, 'Bouger', 'jours_actifs', current_date - 6, current_date)`, [defi2, ids.coach1]);
    await en(ids.userCoach1, `insert into public.defis_participants (defi_id, client_id) values ($1, $2), ($1, $3), ($4, $2), ($4, $3)`, [defi1, ids.clientA, ids.clientB, defi2]);
    await expect(en(ids.userCoach1, `insert into public.defis_participants (defi_id, client_id) values ($1, $2)`, [defi1, ids.clientAutre])).rejects.toThrow();
    await expect(en(ids.userCoach2, `insert into public.defis (coach_id, titre, mesure, debut, fin) values ($1, 'x', 'pas', current_date, current_date)`, [ids.coach1])).rejects.toThrow();
    await expect(en(ids.userCoach1, `insert into public.defis (coach_id, titre, mesure, debut, fin) values ($1, 'Trop long', 'pas', current_date - 200, current_date)`, [ids.coach1])).rejects.toThrow();
  });

  it('un participant voit le classement, sur la période seulement', async () => {
    const r = await en(ids.userClientA, `select nom, score::float as score, moi from public.classement_defi($1) order by score desc`, [defi1]);
    expect(r.rows).toEqual([
      { nom: 'Inès M.', score: 20000, moi: true },
      { nom: 'Bruno', score: 12500, moi: false },
    ]);
    const jours = await en(ids.userClientB, `select nom, score::float as score from public.classement_defi($1) order by score desc`, [defi2]);
    expect(jours.rows).toEqual([
      { nom: 'Bruno', score: 2 },
      { nom: 'Inès M.', score: 0 },
    ]);
  });

  it('le participant ne lit toujours pas les relevés des autres', async () => {
    const r = await en(ids.userClientB, `select count(*)::int as n from public.suivis_quotidiens where client_id = $1`, [ids.clientA]);
    expect(r.rows[0].n).toBe(0);
  });

  it('un client hors du défi et un autre coach ne voient rien', async () => {
    expect((await en(ids.userClientC, `select * from public.classement_defi($1)`, [defi1])).rows).toEqual([]);
    expect((await en(ids.userClientC, `select * from public.defis`)).rows).toEqual([]);
    expect((await en(ids.userCoach2, `select * from public.classement_defi($1)`, [defi1])).rows).toEqual([]);
    expect((await en(ids.userCoach2, `select * from public.defis_participants`)).rows).toEqual([]);
  });

  it('un client ne s’inscrit pas tout seul mais peut quitter un défi', async () => {
    await expect(en(ids.userClientC, `insert into public.defis_participants (defi_id, client_id) values ($1, $2)`, [defi1, ids.clientC])).rejects.toThrow();
    await expect(en(ids.userClientA, `delete from public.defis_participants where defi_id = $1 and client_id = $2`, [defi1, ids.clientB])).resolves.toBeDefined();
    expect((await en(ids.userCoach1, `select count(*)::int as n from public.defis_participants where defi_id = $1`, [defi1])).rows[0].n).toBe(2);
    await en(ids.userClientA, `delete from public.defis_participants where defi_id = $1 and client_id = $2`, [defi1, ids.clientA]);
    expect((await en(ids.userCoach1, `select count(*)::int as n from public.defis_participants where defi_id = $1`, [defi1])).rows[0].n).toBe(1);
    expect((await en(ids.userClientA, `select * from public.classement_defi($1)`, [defi1])).rows).toEqual([]);
  });

  it('un client ne modifie pas le défi', async () => {
    const r = await en(ids.userClientB, `update public.defis set titre = 'Piraté' where id = $1 returning id`, [defi2]).catch(() => ({ rows: [] }));
    expect(r.rows).toEqual([]);
  });
});
