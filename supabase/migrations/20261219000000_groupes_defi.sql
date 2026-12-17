-- Groupes de clients du coach (ex. « Groupe du mardi ») pour cocher d'un coup les participants d'un défi.
-- Le coach seul les lit et les modifie ; ils le suivent sur téléphone et ordinateur.
-- Uniquement des ajouts. Peut être collé deux fois sans rien casser.

create table if not exists public.groupes_clients (
  id uuid primary key default gen_random_uuid(),
  coach_id uuid not null references public.coachs (id) on delete cascade,
  nom text not null check (length(trim(nom)) between 1 and 40),
  -- Les clients du groupe. Un client parti depuis est simplement ignoré à l'affichage.
  membres uuid[] not null default '{}' check (cardinality(membres) <= 500),
  cree_le timestamptz not null default now(),
  unique (coach_id, nom)
);
create index if not exists groupes_clients_coach_idx on public.groupes_clients (coach_id);

alter table public.groupes_clients enable row level security;
drop policy if exists "coach : ses groupes" on public.groupes_clients;
create policy "coach : ses groupes" on public.groupes_clients for all
  using (coach_id = public.mon_coach_id()) with check (coach_id = public.mon_coach_id());

revoke all on public.groupes_clients from public, anon, authenticated;
grant select, insert, update, delete on public.groupes_clients to authenticated;
