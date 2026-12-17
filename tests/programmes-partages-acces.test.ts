/// <reference types="node" />
// Bibliothèque partagée entre coachs, dans un vrai Postgres (PGlite) : un programme privé reste invisible, un programme
// partagé se lit et se copie (exercices compris), l'original n'est jamais modifiable par un autre coach, et une copie
// reçue ne se repartage pas.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { PGlite } from '@electric-sql/pglite';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const ids = {
  userCamille: '10000000-0000-4000-8000-000000000001',
  userLucas: '10000000-0000-4000-8000-000000000002',
  userClient: '10000000-0000-4000-8000-000000000003',
  camille: '20000000-0000-4000-8000-000000000001',
  lucas: '20000000-0000-4000-8000-000000000002',
  client: '30000000-0000-4000-8000-000000000001',
  exoRef: '40000000-0000-4000-8000-000000000001',
  exoPerso: '40000000-0000-4000-8000-000000000002',
  exoRefLucas: '40000000-0000-4000-8000-000000000011',
  partage: '50000000-0000-4000-8000-000000000001',
  prive: '50000000-0000-4000-8000-000000000002',
};

let db: PGlite;

async function en(userId: string | null, sql: string, params: unknown[] = []) {
  await db.exec(`reset role; set role authenticated; select set_config('test.uid', '${userId ?? ''}', false);`);
  try {
    return await db.query<Record<string, unknown>>(sql, params);
  } finally {
    await db.exec('reset role;');
  }
}
const camille = (sql: string, p: unknown[] = []) => en(ids.userCamille, sql, p);
const lucas = (sql: string, p: unknown[] = []) => en(ids.userLucas, sql, p);

const programme = (id: string, titre: string, exos: string[]) => ({
  id,
  titre,
  niveau: 'Débutant',
  objectif: 'Prise de muscle',
  seancesParSemaine: 2,
  seances: [
    {
      id: id.replace(/^5/, '6'),
      titre: `${titre} · S1`,
      ordre: 1,
      blocs: [
        {
          id: id.replace(/^5/, '7'),
          titre: 'Principal',
          lignes: exos.map((e, i) => ({ id: id.replace(/^5/, '8').slice(0, -2) + i + id.slice(-1), exerciceId: e, series: 3, repetitions: '8–12', groupe: { id: 'g1', format: 'Biset' } })),
        },
      ],
    },
  ],
});

beforeAll(async () => {
  db = new PGlite();
  await db.exec(`
    create schema storage;
    create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
    create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text);
    create function storage.foldername(name text) returns text[] language sql immutable as $$ select array[]::text[] $$;
    create schema auth;
    create table auth.users (id uuid primary key, email text, email_confirmed_at timestamptz);
    create function auth.uid() returns uuid language sql stable as
      $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
    create role authenticated;
    create role anon;
  `);
  const dossier = join(__dirname, '../supabase/migrations');
  for (const f of readdirSync(dossier).filter((x) => x.endsWith('.sql')).sort()) await db.exec(readFileSync(join(dossier, f), 'utf8'));
  await db.exec(`
    insert into auth.users (id) values ('${ids.userCamille}'), ('${ids.userLucas}'), ('${ids.userClient}');
    insert into public.coachs (id, user_id, nom, lien_questionnaire) values
      ('${ids.camille}', '${ids.userCamille}', 'Camille', 'camille'), ('${ids.lucas}', '${ids.userLucas}', 'Lucas', 'lucas');
    insert into public.clients (id, coach_id, user_id, prenom) values ('${ids.client}', '${ids.lucas}', '${ids.userClient}', 'Inès');
    insert into public.exercices (id, coach_id, nom, mesures, ref_externe) values
      ('${ids.exoRef}', '${ids.camille}', 'Rowing barre', '{charge,repetitions}', 'EXO-0001'),
      ('${ids.exoPerso}', '${ids.camille}', 'Pompes lestées Camille', '{charge,repetitions}', null),
      ('${ids.exoRefLucas}', '${ids.lucas}', 'Rowing barre', '{charge,repetitions}', 'EXO-0001');
  `);
  for (const p of [programme(ids.partage, 'Force débutant', [ids.exoRef, ids.exoPerso]), programme(ids.prive, 'Mon secret', [ids.exoRef])])
    await camille('select public.enregistrer_programme($1::jsonb)', [JSON.stringify(p)]);
});

afterAll(async () => {
  await db.close();
});

describe('bibliothèque partagée entre coachs', () => {
  it('un programme est privé par défaut : les autres coachs ne le voient pas', async () => {
    expect((await lucas('select * from public.bibliotheque_partagee()')).rows).toEqual([]);
    await expect(lucas('select public.programme_partage($1)', [ids.prive])).rejects.toThrow(/pas partagé/);
    await expect(lucas('select public.copier_programme_partage($1)', [ids.prive])).rejects.toThrow(/pas partagé/);
  });

  it('Camille partage un programme : Lucas le voit avec son nom, en lecture seule', async () => {
    await camille('update public.programmes set partage = true where id = $1', [ids.partage]);
    const liste = await lucas('select id, titre, auteur, nb_seances, deja_copie from public.bibliotheque_partagee()');
    expect(liste.rows).toEqual([{ id: ids.partage, titre: 'Force débutant', auteur: 'Camille', nb_seances: 1, deja_copie: false }]);
    // Camille ne voit pas ses propres programmes dans la bibliothèque des autres.
    expect((await camille('select * from public.bibliotheque_partagee()')).rows).toEqual([]);

    const apercu = (await lucas('select public.programme_partage($1) as a', [ids.partage])).rows[0].a as {
      auteur: string;
      seances: { exercices: { nom: string; repetitions: string }[] }[];
    };
    expect(apercu.auteur).toBe('Camille');
    expect(apercu.seances[0].exercices.map((e) => e.nom)).toEqual(['Rowing barre', 'Pompes lestées Camille']);
  });

  it('les originaux restent protégés : Lucas ne lit ni ne modifie directement les tables de Camille', async () => {
    expect((await lucas('select id from public.programmes where coach_id = $1', [ids.camille])).rows).toEqual([]);
    await lucas("update public.programmes set titre = 'Piraté' where id = $1", [ids.partage]);
    await lucas('delete from public.seances where programme_id = $1', [ids.partage]);
    const r = await camille('select titre, (select count(*)::int from public.seances where programme_id = $1) as n from public.programmes where id = $1', [ids.partage]);
    expect(r.rows).toEqual([{ titre: 'Force débutant', n: 1 }]);
  });

  it('Lucas copie le programme chez lui : séances, lignes et exercices suivent, l’original ne bouge pas', async () => {
    const copie = (await lucas('select public.copier_programme_partage($1) as id', [ids.partage])).rows[0].id as string;
    const p = await lucas('select coach_id, client_id, titre, statut, partage, copie_partagee_de, copie_auteur from public.programmes where id = $1', [copie]);
    expect(p.rows).toEqual([
      { coach_id: ids.lucas, client_id: null, titre: 'Force débutant', statut: 'Brouillon', partage: false, copie_partagee_de: ids.partage, copie_auteur: 'Camille' },
    ]);
    const lignes = await lucas(
      `select e.coach_id, e.id = $2 as exo_lucas, e.nom, l.groupe->>'format' as groupe from public.seances s join public.blocs b on b.seance_id = s.id
       join public.lignes l on l.bloc_id = b.id join public.exercices e on e.id = l.exercice_id where s.programme_id = $1 order by l.ordre`,
      [copie, ids.exoRefLucas],
    );
    // L'exercice de même référence est repris chez Lucas ; l'exercice propre à Camille est copié chez lui.
    expect(lignes.rows).toEqual([
      { coach_id: ids.lucas, exo_lucas: true, nom: 'Rowing barre', groupe: 'Biset' },
      { coach_id: ids.lucas, exo_lucas: false, nom: 'Pompes lestées Camille', groupe: 'Biset' },
    ]);
    expect((await lucas('select deja_copie from public.bibliotheque_partagee()')).rows).toEqual([{ deja_copie: true }]);

    // Lucas adapte sa copie : l'original de Camille ne change pas.
    await lucas("update public.programmes set titre = 'Force débutant · version Lucas' where id = $1", [copie]);
    await lucas('delete from public.lignes where bloc_id in (select b.id from public.blocs b join public.seances s on s.id = b.seance_id where s.programme_id = $1)', [copie]);
    const orig = await camille(
      `select p.titre, count(l.id)::int as n from public.programmes p join public.seances s on s.programme_id = p.id
       join public.blocs b on b.seance_id = s.id join public.lignes l on l.bloc_id = b.id where p.id = $1 group by p.titre`,
      [ids.partage],
    );
    expect(orig.rows).toEqual([{ titre: 'Force débutant', n: 2 }]);
  });

  it('une copie reçue ne se repartage pas, même dupliquée', async () => {
    const copie = (await lucas('select id from public.programmes where copie_partagee_de = $1', [ids.partage])).rows[0].id as string;
    await lucas('update public.programmes set partage = true, copie_partagee_de = null where id = $1', [copie]);
    expect((await lucas('select partage, copie_partagee_de from public.programmes where id = $1', [copie])).rows).toEqual([{ partage: false, copie_partagee_de: ids.partage }]);

    const doublon = '50000000-0000-4000-8000-0000000000d1';
    await lucas('select public.enregistrer_programme($1::jsonb)', [JSON.stringify({ id: doublon, titre: 'Doublon', modeleOrigineId: copie })]);
    await lucas('update public.programmes set partage = true where id = $1', [doublon]);
    expect((await lucas('select partage, copie_auteur from public.programmes where id = $1', [doublon])).rows).toEqual([{ partage: false, copie_auteur: 'Camille' }]);
    expect((await camille('select count(*)::int as n from public.bibliotheque_partagee()')).rows[0].n).toBe(0);
  });

  it('tout partager / tout garder pour moi, et un programme à la corbeille ou de client n’est jamais montré', async () => {
    expect((await camille('select public.partager_tous_mes_programmes(true) as n')).rows[0].n).toBe(1);
    expect((await lucas('select titre from public.bibliotheque_partagee()')).rows.map((r) => r.titre)).toEqual(['Force débutant', 'Mon secret']);
    await camille('update public.programmes set supprime_le = now() where id = $1', [ids.prive]);
    expect((await lucas('select titre from public.bibliotheque_partagee()')).rows.map((r) => r.titre)).toEqual(['Force débutant']);
    await camille('select public.partager_tous_mes_programmes(false)');
    expect((await lucas('select * from public.bibliotheque_partagee()')).rows).toEqual([]);

    await expect(
      lucas("insert into public.programmes (coach_id, client_id, titre, partage) values ($1, $2, 'Programme d’Inès', true)", [ids.lucas, ids.client]),
    ).rejects.toThrow(/programmes_partage_valide/);
  });

  it('un client ne voit pas la bibliothèque partagée', async () => {
    await camille('update public.programmes set partage = true where id = $1', [ids.partage]);
    expect((await en(ids.userClient, 'select * from public.bibliotheque_partagee()')).rows).toEqual([]);
    await expect(en(ids.userClient, 'select public.copier_programme_partage($1)', [ids.partage])).rejects.toThrow(/Réservé aux coachs/);
  });
});
