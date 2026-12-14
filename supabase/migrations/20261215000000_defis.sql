-- Défis entre clients : le coach lance un défi (pas, eau, séances ou jours actifs) sur une période, choisit les
-- participants parmi ses clients, et chacun voit le classement. Les scores se calculent à partir de ce qui existe
-- déjà (suivis du quotidien, séances faites, activités de la montre) : rien de plus à saisir.
-- Un participant ne voit des autres que leur prénom, l'initiale du nom et le score, par la fonction classement_defi ;
-- il ne lit jamais leurs relevés. Il peut quitter un défi à tout moment.
-- Uniquement des ajouts. Peut être collé deux fois sans rien casser.

create table if not exists public.defis (
  id uuid primary key default gen_random_uuid(),
  coach_id uuid not null references public.coachs (id) on delete cascade,
  titre text not null check (length(trim(titre)) between 1 and 80),
  mesure text not null check (mesure in ('pas', 'eau', 'seances', 'jours_actifs')),
  -- Objectif personnel facultatif (ex. 300 000 pas) : chacun voit s'il l'a atteint.
  objectif numeric check (objectif > 0 and objectif <= 10000000),
  debut date not null,
  fin date not null,
  -- Récompense facultative (ex. « 1 séance offerte »), pour le premier ou pour tous ceux qui atteignent l'objectif.
  recompense text check (recompense is null or length(trim(recompense)) between 1 and 120),
  recompense_pour text not null default 'premier' check (recompense_pour in ('premier', 'objectif')),
  -- Le coach coche quand il a remis la récompense.
  recompense_remise boolean not null default false,
  cree_le timestamptz not null default now(),
  constraint periode_defi check (fin >= debut and fin - debut <= 92)
);
alter table public.defis add column if not exists recompense text check (recompense is null or length(trim(recompense)) between 1 and 120);
alter table public.defis add column if not exists recompense_pour text not null default 'premier' check (recompense_pour in ('premier', 'objectif'));
alter table public.defis add column if not exists recompense_remise boolean not null default false;
create index if not exists defis_coach_idx on public.defis (coach_id, fin desc);

create table if not exists public.defis_participants (
  defi_id uuid not null references public.defis (id) on delete cascade,
  client_id uuid not null references public.clients (id) on delete cascade,
  ajoute_le timestamptz not null default now(),
  primary key (defi_id, client_id)
);
create index if not exists defis_participants_client_idx on public.defis_participants (client_id);

alter table public.defis enable row level security;
alter table public.defis_participants enable row level security;

-- Sans passer par une politique de defis_participants (qui lit defis) : pas de boucle entre les deux règles.
create or replace function public.je_participe(d uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.defis_participants where defi_id = d and client_id = public.mon_client_id())
$$;
create or replace function public.est_mon_defi(d uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.defis where id = d and coach_id = public.mon_coach_id())
$$;
revoke execute on function public.je_participe(uuid), public.est_mon_defi(uuid) from public, anon;
grant execute on function public.je_participe(uuid), public.est_mon_defi(uuid) to authenticated;

drop policy if exists "coach : ses défis" on public.defis;
create policy "coach : ses défis" on public.defis for all
  using (coach_id = public.mon_coach_id()) with check (coach_id = public.mon_coach_id());
drop policy if exists "client : les défis où il participe" on public.defis;
create policy "client : les défis où il participe" on public.defis for select using (public.je_participe(id));

drop policy if exists "coach : participants de ses défis" on public.defis_participants;
create policy "coach : participants de ses défis" on public.defis_participants for all
  using (public.est_mon_defi(defi_id)) with check (public.est_mon_defi(defi_id) and public.est_mon_client(client_id));
drop policy if exists "client : sa participation" on public.defis_participants;
create policy "client : sa participation" on public.defis_participants for select using (client_id = public.mon_client_id());
-- Le client quitte un défi quand il veut ; il ne s'inscrit pas tout seul (c'est le coach qui invite).
drop policy if exists "client : quitter un défi" on public.defis_participants;
create policy "client : quitter un défi" on public.defis_participants for delete using (client_id = public.mon_client_id());

revoke all on public.defis from public, anon, authenticated;
grant select, insert, update, delete on public.defis to authenticated;
revoke all on public.defis_participants from public, anon, authenticated;
grant select, insert, delete on public.defis_participants to authenticated;

-- Classement : pour le coach du défi ou un participant, et pour personne d'autre (aucune ligne sinon).
-- Jours comptés à l'heure de Paris, bornes comprises.
create or replace function public.classement_defi(p_defi uuid)
returns table (client_id uuid, nom text, score numeric, moi boolean)
language sql stable security definer set search_path = public as $$
  with d as (
    select * from public.defis
    where id = p_defi and (coach_id = public.mon_coach_id() or public.je_participe(id))
  ),
  seances as (
    select r.client_id, (r.fin at time zone 'Europe/Paris')::date as jour from public.realisations r
    union all
    select a.client_id, (a.debut at time zone 'Europe/Paris')::date from public.activites_sport a where not a.retiree
  )
  select
    p.client_id,
    c.prenom || case when coalesce(trim(c.nom), '') <> '' then ' ' || left(trim(c.nom), 1) || '.' else '' end,
    case d.mesure
      when 'pas' then coalesce((select sum(s.valeur) from public.suivis_quotidiens s
        where s.client_id = p.client_id and s.indicateur = 'pas' and s.jour between d.debut and d.fin), 0)
      when 'eau' then coalesce((select sum(s.valeur) from public.suivis_quotidiens s
        where s.client_id = p.client_id and s.indicateur = 'eau' and s.jour between d.debut and d.fin), 0)
      when 'seances' then (select count(*) from seances x where x.client_id = p.client_id and x.jour between d.debut and d.fin)
      else (select count(distinct x.jour) from seances x where x.client_id = p.client_id and x.jour between d.debut and d.fin)
    end::numeric,
    p.client_id = public.mon_client_id()
  from d
  join public.defis_participants p on p.defi_id = d.id
  join public.clients c on c.id = p.client_id
$$;
revoke execute on function public.classement_defi(uuid) from public, anon;
grant execute on function public.classement_defi(uuid) to authenticated;
