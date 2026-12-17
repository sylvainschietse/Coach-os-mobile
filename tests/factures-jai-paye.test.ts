/// <reference types="node" />
// « J'ai payé » : le client indique avoir réglé une facture « à régler », le coach confirme (vrai Postgres, PGlite).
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
  clientSeances: '30000000-0000-4000-8000-0000000000c1',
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
    grant usage on schema storage to authenticated;
    grant select, insert on storage.objects to authenticated;
  `);
  const dossier = join(__dirname, '../supabase/migrations');
  for (const f of readdirSync(dossier)
    .filter((x) => x.endsWith('.sql'))
    .sort())
    await db.exec(readFileSync(join(dossier, f), 'utf8'));
  await db.exec(`
    insert into auth.users (id) values ('${ids.userCoach1}'), ('${ids.userCoach2}'), ('${ids.userClientA}'), ('${ids.userClientB}');
    insert into public.coachs (id, user_id, nom, lien_questionnaire) values
      ('${ids.coach1}', '${ids.userCoach1}', 'Sylvain', 'sylvain'), ('${ids.coach2}', '${ids.userCoach2}', 'Autre', 'autre');
    insert into public.clients (id, coach_id, prenom, user_id) values
      ('${ids.clientA}', '${ids.coach1}', 'Inès', '${ids.userClientA}'), ('${ids.clientB}', '${ids.coach1}', 'Bruno', '${ids.userClientB}');
    insert into public.clients (id, coach_id, prenom, nom, acces_appli) values ('${ids.clientSeances}', '${ids.coach1}', 'Marc', 'Durand', false);
    update public.clients set nom = 'Tisseront', facture_prefixe = 'RT', facture_prochain = 38, adresse = 'Route de Saint Bel' || chr(10) || '69160 Tassin',
      remise_type = 'pourcent', remise_valeur = 100, remise_motif = 'Merci d’être testeur' where id = '${ids.clientA}';
    update public.coachs set facture_nom = 'DUPONT Sylvain', facture_siret = '12345678900012', facture_adresse = '12 rue de l’Exemple' where id = '${ids.coach1}';
    insert into public.contacts (coach_id, prenom, nom, telephone, client_id) values ('${ids.coach1}', 'Inès', 'Tisseront', '33600000001', '${ids.clientA}');
  `);
});

afterAll(async () => {
  await db.close();
});

let mois = 0;
async function factureARegler(client = ids.clientA) {
  mois += 1;
  const m = `2026-${String(mois).padStart(2, '0')}`;
  // Inséré comme le serait une ligne de l'appli Stripe ou du coach : sans utilisateur connecté.
  await db.exec("select set_config('test.uid', '', false);");
  const { rows } = await db.query<{ id: string }>(
    `insert into public.paiements (coach_id, titre, date, montant, statut, reference)
     values ($1, 'Séances du mois', $2, 200, 'En attente', $3) returning id`,
    [ids.coach1, `${m}-28`, `mois:${m}:${client}`],
  );
  const f = await db.query<{ id: string; paye_le: string | null }>('select id, paye_le from public.factures where paiement_id = $1', [rows[0].id]);
  expect(f.rows).toHaveLength(1);
  expect(f.rows[0].paye_le).toBeNull();
  return { facture: f.rows[0].id, paiement: rows[0].id };
}

describe("J'ai payé", () => {
  it('le client indique son règlement, le coach est prévenu, la facture reste à régler', async () => {
    const { facture } = await factureARegler();
    await en(ids.userClientA, 'select public.declarer_facture_payee($1, $2)', [facture, 'Virement']);
    const f = await en(ids.userClientA, 'select declaree_moyen, declaree_payee_le, paye_le from public.factures where id = $1', [facture]);
    expect(f.rows[0].declaree_moyen).toBe('Virement');
    expect(f.rows[0].declaree_payee_le).not.toBeNull();
    expect(f.rows[0].paye_le).toBeNull();
    const n = await db.query<{ titre: string; corps: string }>(`select titre, corps from public.notifications where user_id = $1 and genre = 'paiement'`, [ids.userCoach1]);
    expect(n.rows.at(-1)?.titre).toMatch(/Inès .*dit avoir réglé la facture/);
    expect(n.rows.at(-1)?.corps).toBe('200,00 € · Virement · à confirmer');
  });

  it('le client peut annuler son indication', async () => {
    const { facture } = await factureARegler();
    await en(ids.userClientA, 'select public.declarer_facture_payee($1, $2)', [facture, 'Espèces']);
    await en(ids.userClientA, 'select public.declarer_facture_payee($1, null)', [facture]);
    const f = await db.query('select declaree_moyen, declaree_payee_le from public.factures where id = $1', [facture]);
    expect(f.rows[0]).toEqual({ declaree_moyen: null, declaree_payee_le: null });
  });

  it('un autre client, un moyen inconnu ou le coach ne peuvent pas déclarer', async () => {
    const { facture } = await factureARegler();
    await expect(en(ids.userClientB, 'select public.declarer_facture_payee($1, $2)', [facture, 'Virement'])).rejects.toThrow(/introuvable/);
    await expect(en(ids.userCoach1, 'select public.declarer_facture_payee($1, $2)', [facture, 'Virement'])).rejects.toThrow(/introuvable/);
    await expect(en(ids.userClientA, 'select public.declarer_facture_payee($1, $2)', [facture, 'Bitcoin'])).rejects.toThrow(/inconnu/);
  });

  it('le coach confirme : la ligne passe en Payé et la facture est notée payée avec le moyen indiqué', async () => {
    const { facture, paiement } = await factureARegler();
    await en(ids.userClientA, 'select public.declarer_facture_payee($1, $2)', [facture, 'Chèque']);
    await expect(en(ids.userCoach2, 'select public.confirmer_facture_payee($1)', [facture])).rejects.toThrow(/introuvable/);
    await en(ids.userCoach1, 'select public.confirmer_facture_payee($1)', [facture]);
    const p = await db.query('select statut, moyen from public.paiements where id = $1', [paiement]);
    expect(p.rows[0]).toEqual({ statut: 'Payé', moyen: 'Chèque' });
    const f = await db.query<{ paye_le: unknown; moyen: string }>('select paye_le, moyen from public.factures where id = $1', [facture]);
    expect(f.rows[0].paye_le).not.toBeNull();
    expect(f.rows[0].moyen).toBe('Chèque');
    await expect(en(ids.userClientA, 'select public.declarer_facture_payee($1, $2)', [facture, 'Virement'])).rejects.toThrow(/déjà notée payée/);
  });
});
