-- Mot du coach sur une séance faite par son client : une séance du programme (realisations) ou une séance hors
-- programme, ajoutée par le client ou venue de sa montre (activites_sport). Un mot par séance, que le coach peut
-- corriger ou retirer. Le client le lit sous sa séance ; l'appli le prévient par un message (notification habituelle).
-- Uniquement des ajouts. Peut être collé deux fois sans rien casser.

create table if not exists public.commentaires_seances (
  id uuid primary key default gen_random_uuid(),
  coach_id uuid not null references public.coachs (id) on delete cascade,
  client_id uuid not null references public.clients (id) on delete cascade,
  realisation_id uuid unique references public.realisations (id) on delete cascade,
  activite_id uuid unique references public.activites_sport (id) on delete cascade,
  texte text not null check (length(trim(texte)) between 1 and 1000),
  cree_le timestamptz not null default now(),
  modifie_le timestamptz not null default now(),
  constraint une_seule_seance check (num_nonnulls(realisation_id, activite_id) = 1)
);
create index if not exists commentaires_seances_client_idx on public.commentaires_seances (client_id);

alter table public.commentaires_seances enable row level security;

drop policy if exists "client : mots sur ses séances" on public.commentaires_seances;
create policy "client : mots sur ses séances" on public.commentaires_seances for select
  using (client_id = public.mon_client_id());

-- Le coach commente les séances de ses clients seulement, et la séance doit bien être celle de ce client.
drop policy if exists "coach : mots sur les séances de ses clients" on public.commentaires_seances;
create policy "coach : mots sur les séances de ses clients" on public.commentaires_seances for all
  using (coach_id = public.mon_coach_id())
  with check (
    coach_id = public.mon_coach_id()
    and public.est_mon_client(client_id)
    and (realisation_id is null or exists (select 1 from public.realisations r where r.id = realisation_id and r.client_id = commentaires_seances.client_id))
    and (activite_id is null or exists (select 1 from public.activites_sport a where a.id = activite_id and a.client_id = commentaires_seances.client_id))
  );

revoke all on public.commentaires_seances from public, anon, authenticated;
grant select, delete on public.commentaires_seances to authenticated;
grant insert (id, coach_id, client_id, realisation_id, activite_id, texte) on public.commentaires_seances to authenticated;
-- Ensuite, seul le texte change.
grant update (texte, modifie_le) on public.commentaires_seances to authenticated;
