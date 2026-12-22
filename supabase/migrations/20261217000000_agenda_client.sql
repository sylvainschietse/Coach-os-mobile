-- Agenda du client (« Ma semaine ») : en plus des séances de son programme, il y place des activités hors
-- programme (course, padel, yoga…), même sans cycle actif. Elles se déplacent et s'annulent comme les séances
-- (annuler_creneau sert pour les deux). Les activités envoyées par la montre, Health Connect ou Apple Santé
-- ne passent pas par ici : l'appli les montre au bon jour et les rapproche d'une activité prévue du même sport.

alter table public.planifications alter column seance_id drop not null;
alter table public.planifications alter column cycle_id drop not null;
alter table public.planifications add column if not exists sport text check (
  sport is null or sport in ('course', 'trail', 'velo', 'marche', 'randonnee', 'natation', 'cardio', 'musculation', 'cours', 'yoga',
                             'aquatique', 'raquette', 'sport_co', 'combat', 'danse', 'glisse', 'autre'));
do $$ begin
  alter table public.planifications add constraint planifications_seance_ou_sport check (seance_id is not null or sport is not null);
exception when duplicate_object then null;
end $$;
create index if not exists planifications_client_date on public.planifications (client_id, date);

-- Placer ou déplacer une activité hors programme. p : { id?, sport, titre, date, heure?, envoiId }.
create or replace function public.planifier_activite(p jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  moi uuid := public.mon_client_id();
  ancien public.planifications;
  jour date := (now() at time zone 'Europe/Paris')::date;
  d date := nullif(p->>'date', '')::date;
  h text := nullif(p->>'heure', '');
  sp text := nullif(p->>'sport', '');
  t text := nullif(trim(coalesce(p->>'titre', '')), '');
  v_id uuid := nullif(p->>'id', '')::uuid;
  c uuid;
begin
  if moi is null then raise exception 'Réservé à l’espace client'; end if;
  if coalesce(p->>'envoiId', '') = '' then raise exception 'Envoi incomplet, réessaie'; end if;
  if exists (select 1 from public.planifications where envoi_id = p->>'envoiId' and client_id = moi) then
    return (select id from public.planifications where envoi_id = p->>'envoiId');
  end if;
  if v_id is not null then
    select * into ancien from public.planifications where id = v_id and client_id = moi and seance_id is null;
    if not found then raise exception 'Activité hors de ton agenda'; end if;
    if ancien.statut <> 'Prévue' then raise exception 'Cette activité n’est plus prévue'; end if;
    sp := coalesce(sp, ancien.sport);
    t := coalesce(t, ancien.seance_titre);
  end if;
  if sp is null or sp not in ('course', 'trail', 'velo', 'marche', 'randonnee', 'natation', 'cardio', 'musculation', 'cours', 'yoga',
                              'aquatique', 'raquette', 'sport_co', 'combat', 'danse', 'glisse', 'autre') then
    raise exception 'Choisis le type d’activité';
  end if;
  if d is null or d < jour or d > jour + 366 then raise exception 'Choisis un jour à venir, dans l’année'; end if;
  if h is not null and h !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' then raise exception 'Heure invalide'; end if;
  t := left(coalesce(t, 'Activité'), 80);
  -- Rattachée au cycle actif quand il y en a un : le coach la retrouve dans le suivi de ce cycle.
  select id into c from public.cycles where client_id = moi and statut = 'Actif' order by debut desc limit 1;
  if v_id is not null then
    update public.planifications set sport = sp, seance_titre = t, date = d, heure = h, envoi_id = p->>'envoiId',
      cycle_id = coalesce(ancien.cycle_id, c) where id = v_id;
    return v_id;
  end if;
  insert into public.planifications (client_id, cycle_id, seance_id, sport, seance_titre, date, heure, envoi_id)
  values (moi, c, null, sp, t, d, h, p->>'envoiId') returning id into v_id;
  return v_id;
end $$;
revoke execute on function public.planifier_activite(jsonb) from public, anon;
grant execute on function public.planifier_activite(jsonb) to authenticated;
