-- Bibliothèque partagée entre coachs : chaque coach choisit, programme par programme (ou tout d'un coup), ce qu'il
-- partage. Les autres coachs voient les programmes partagés en lecture seule et peuvent en copier un chez eux pour
-- l'adapter. Les originaux restent protégés : aucune règle d'accès n'est ouverte sur les tables, tout passe par trois
-- fonctions qui lisent ou copient, jamais ne modifient le programme d'un autre coach.
-- Une copie reçue ne se repartage pas (ni elle, ni ses duplications) : le travail de l'auteur ne circule pas sous un
-- autre nom. Un programme de client n'est jamais partagé.
-- Uniquement des ajouts ; peut être collé deux fois sans rien casser.

alter table public.programmes
  add column if not exists partage boolean not null default false,
  -- Programme d'origine d'une copie reçue (pas de lien strict : l'original peut partir à la corbeille).
  add column if not exists copie_partagee_de uuid,
  add column if not exists copie_auteur text;

alter table public.programmes drop constraint if exists programmes_partage_valide;
alter table public.programmes add constraint programmes_partage_valide
  check (not partage or (client_id is null and copie_partagee_de is null));
create index if not exists programmes_partages on public.programmes (coach_id) where partage;

-- Une copie reçue le reste : l'origine ne s'efface pas, et une duplication (modèle d'origine = la copie) en hérite.
create or replace function public._programme_copie_garde() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'UPDATE' and old.copie_partagee_de is not null then
    new.copie_partagee_de := old.copie_partagee_de;
    new.copie_auteur := old.copie_auteur;
  end if;
  if tg_op = 'INSERT' and new.copie_partagee_de is null and new.modele_origine_id is not null then
    select p.copie_partagee_de, p.copie_auteur into new.copie_partagee_de, new.copie_auteur
    from public.programmes p where p.id = new.modele_origine_id and p.copie_partagee_de is not null;
  end if;
  if new.copie_partagee_de is not null then new.partage := false; end if;
  return new;
end $$;
revoke execute on function public._programme_copie_garde() from public, anon, authenticated;
drop trigger if exists programme_copie_garde on public.programmes;
create trigger programme_copie_garde before insert or update on public.programmes
  for each row execute function public._programme_copie_garde();

-- Ce qu'un coach peut voir d'un autre : un modèle partagé, pas à la corbeille, pas archivé.
create or replace function public._programme_partage_visible(p public.programmes) returns boolean
language sql stable set search_path = public as $$
  select p.partage and p.client_id is null and p.supprime_le is null and not p.archive
    and public.mon_coach_id() is not null and p.coach_id <> public.mon_coach_id()
$$;

-- Les programmes partagés par les autres coachs, avec le nom de l'auteur.
create or replace function public.bibliotheque_partagee()
returns table (id uuid, titre text, niveau text, objectif text, seances_par_semaine int, duree_semaines int,
  environnement text, seance_seule boolean, nb_seances int, auteur text, deja_copie boolean)
language sql stable security definer set search_path = public as $$
  select p.id, p.titre, p.niveau, p.objectif, p.seances_par_semaine, p.duree_semaines, p.environnement, p.seance_seule,
    (select count(*)::int from public.seances s where s.programme_id = p.id and s.supprime_le is null),
    coalesce(nullif(trim(c.nom), ''), 'Un coach'),
    exists (select 1 from public.programmes m where m.coach_id = public.mon_coach_id() and m.copie_partagee_de = p.id and m.supprime_le is null)
  from public.programmes p join public.coachs c on c.id = p.coach_id
  where public._programme_partage_visible(p)
  order by p.titre
$$;

-- Aperçu en lecture seule : l'en-tête, les séances et leurs exercices.
create or replace function public.programme_partage(pid uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  p public.programmes;
  r jsonb;
begin
  select * into p from public.programmes where id = pid;
  if not found or not public._programme_partage_visible(p) then
    raise exception 'Ce programme n’est pas partagé';
  end if;
  select jsonb_build_object(
    'id', p.id, 'titre', p.titre, 'niveau', p.niveau, 'objectif', p.objectif, 'seancesParSemaine', p.seances_par_semaine,
    'dureeSemaines', p.duree_semaines, 'environnement', p.environnement, 'materiel', p.materiel, 'consignes', p.consignes,
    'auteur', coalesce((select nullif(trim(nom), '') from public.coachs where id = p.coach_id), 'Un coach'),
    'seances', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', s.id, 'titre', s.titre, 'dominante', s.dominante, 'dureeMin', s.duree_prevue_min,
        'exercices', coalesce((
          select jsonb_agg(jsonb_build_object('nom', e.nom, 'series', l.series, 'repetitions',
              coalesce(l.repetitions, nullif(concat_ws('–', l.repetitions_min, l.repetitions_max), '')),
              'dureeS', l.duree_s, 'bloc', b.titre)
            order by b.ordre, l.ordre)
          from public.blocs b join public.lignes l on l.bloc_id = b.id join public.exercices e on e.id = l.exercice_id
          where b.seance_id = s.id and not b.retire and not l.retiree), '[]'::jsonb))
        order by s.ordre nulls last, s.titre)
      from public.seances s where s.programme_id = p.id and s.supprime_le is null), '[]'::jsonb))
  into r;
  return r;
end $$;

-- Copie complète chez le coach qui la demande : en-tête, séances, blocs, lignes. Les exercices de l'auteur sont
-- retrouvés dans la bibliothèque du coach (même référence, sinon même nom) ou copiés chez lui. Tout ou rien.
-- L'original n'est jamais modifié ; la copie est un brouillon libre, à adapter.
create or replace function public.copier_programme_partage(pid uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  moi uuid := public.mon_coach_id();
  p public.programmes;
  v_id uuid := gen_random_uuid();
  v_auteur text;
  s public.seances;
  b public.blocs;
  l public.lignes;
  e public.exercices;
  v_seance uuid;
  v_bloc uuid;
  v_exo uuid;
  exos jsonb := '{}';
begin
  if moi is null then raise exception 'Réservé aux coachs'; end if;
  select * into p from public.programmes where id = pid;
  if not found or not public._programme_partage_visible(p) then
    raise exception 'Ce programme n’est pas partagé';
  end if;
  select coalesce(nullif(trim(nom), ''), 'Un coach') into v_auteur from public.coachs where id = p.coach_id;

  insert into public.programmes
  select (jsonb_populate_record(null::public.programmes, to_jsonb(p) || jsonb_build_object(
    'id', v_id, 'coach_id', moi, 'client_id', null, 'statut', 'Brouillon', 'partage', false, 'ref_externe', null,
    'modele_origine_id', null, 'archive', false, 'supprime_le', null, 'created_at', now(),
    'copie_partagee_de', p.id, 'copie_auteur', v_auteur))).*;

  for s in select * from public.seances where programme_id = p.id and supprime_le is null loop
    v_seance := gen_random_uuid();
    insert into public.seances
    select (jsonb_populate_record(null::public.seances, to_jsonb(s) || jsonb_build_object(
      'id', v_seance, 'coach_id', moi, 'client_id', null, 'programme_id', v_id, 'date_prevue', null,
      'ref_externe', null, 'archivee', false, 'created_at', now()))).*;

    for b in select * from public.blocs where seance_id = s.id and not retire loop
      v_bloc := gen_random_uuid();
      insert into public.blocs
      select (jsonb_populate_record(null::public.blocs, to_jsonb(b) || jsonb_build_object('id', v_bloc, 'seance_id', v_seance))).*;

      for l in select * from public.lignes where bloc_id = b.id and not retiree loop
        v_exo := (exos->>l.exercice_id::text)::uuid;
        if v_exo is null then
          select * into e from public.exercices where id = l.exercice_id;
          if e.coach_id is null or e.coach_id = moi then
            v_exo := e.id;
          else
            select x.id into v_exo from public.exercices x
              where x.coach_id = moi and e.ref_externe is not null and x.ref_externe = e.ref_externe limit 1;
            if v_exo is null then
              select x.id into v_exo from public.exercices x
                where x.coach_id = moi and lower(trim(x.nom)) = lower(trim(e.nom)) order by x.actif desc limit 1;
            end if;
            if v_exo is null then
              v_exo := gen_random_uuid();
              insert into public.exercices
              select (jsonb_populate_record(null::public.exercices, to_jsonb(e) || jsonb_build_object('id', v_exo, 'coach_id', moi))).*;
            end if;
          end if;
          exos := exos || jsonb_build_object(l.exercice_id::text, v_exo);
        end if;
        insert into public.lignes
        select (jsonb_populate_record(null::public.lignes, to_jsonb(l) || jsonb_build_object(
          'id', gen_random_uuid(), 'bloc_id', v_bloc, 'exercice_id', v_exo, 'ref_externe', null))).*;
      end loop;
    end loop;
  end loop;
  return v_id;
end $$;

-- « Tout partager » / « Tout garder pour moi » : tous mes modèles d'un coup (les copies reçues restent privées).
create or replace function public.partager_tous_mes_programmes(partager boolean) returns int
language plpgsql security invoker set search_path = public as $$
declare n int;
begin
  update public.programmes set partage = partager
  where coach_id = public.mon_coach_id() and client_id is null and supprime_le is null
    and copie_partagee_de is null and partage is distinct from partager;
  get diagnostics n = row_count;
  return n;
end $$;

revoke execute on function public.bibliotheque_partagee(), public.programme_partage(uuid),
  public.copier_programme_partage(uuid), public.partager_tous_mes_programmes(boolean),
  public._programme_partage_visible(public.programmes) from public, anon;
grant execute on function public.bibliotheque_partagee(), public.programme_partage(uuid),
  public.copier_programme_partage(uuid), public.partager_tous_mes_programmes(boolean),
  public._programme_partage_visible(public.programmes) to authenticated;
