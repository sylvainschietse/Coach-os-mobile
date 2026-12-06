-- Envois automatiques de questionnaires : le coach choisit, questionnaire par questionnaire, quand il part tout seul.
-- · « arrivee » : à chaque nouveau client (fiche créée ou accès à l'appli ouvert).
-- · « semaine » : chaque semaine, le jour choisi (1 = lundi … 7 = dimanche).
-- · « quinzaine » : une semaine sur deux (semaines paires), le jour choisi.
-- · « mois » : chaque mois, le jour choisi (1 à 28).
-- Rien ne part en double : un questionnaire déjà en attente chez le client n'est pas renvoyé.
-- Le client est prévenu par la notification d'envoi existante (déclencheur questionnaire_envoye).
-- Peut être collé deux fois sans rien casser.

create table if not exists public.questionnaires_auto (
  coach_id uuid not null references public.coachs (id) on delete cascade,
  modele text not null check (length(modele) between 1 and 60),
  quand text not null check (quand in ('arrivee', 'semaine', 'quinzaine', 'mois')),
  jour smallint not null default 1 check (jour between 1 and 28),
  actif boolean not null default true,
  modifie_le timestamptz not null default now(),
  primary key (coach_id, modele)
);

alter table public.questionnaires_auto enable row level security;
drop policy if exists "questionnaires auto : les siens" on public.questionnaires_auto;
create policy "questionnaires auto : les siens" on public.questionnaires_auto for all
  using (coach_id = public.mon_coach_id()) with check (coach_id = public.mon_coach_id());
revoke all on public.questionnaires_auto from public, anon;
grant select, insert, update, delete on public.questionnaires_auto to authenticated;

-- Envoie un questionnaire s'il n'est pas déjà en attente chez ce client. Renvoie 1 si envoyé, 0 sinon.
create or replace function public._envoyer_questionnaire_si_besoin(p_client uuid, p_modele text) returns integer
language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from public.questionnaires_suivi where client_id = p_client and modele = p_modele and statut = 'envoye') then
    return 0;
  end if;
  insert into public.questionnaires_suivi (client_id, modele) values (p_client, p_modele);
  return 1;
end $$;
revoke execute on function public._envoyer_questionnaire_si_besoin(uuid, text) from public, anon, authenticated;

-- Nouveau client : les questionnaires « à l'arrivée » partent tout de suite.
create or replace function public._questionnaires_arrivee() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  r record;
begin
  if not new.actif then return new; end if;
  for r in select modele from public.questionnaires_auto where coach_id = new.coach_id and actif and quand = 'arrivee' loop
    perform public._envoyer_questionnaire_si_besoin(new.id, r.modele);
  end loop;
  return new;
exception when others then
  return new; -- un envoi automatique ne bloque jamais la création d'un client.
end $$;
revoke execute on function public._questionnaires_arrivee() from public, anon, authenticated;
drop trigger if exists questionnaires_arrivee on public.clients;
create trigger questionnaires_arrivee after insert on public.clients
  for each row execute function public._questionnaires_arrivee();

-- Tous les matins : les envois réguliers du jour, pour les clients actifs qui ont accès à l'appli.
create or replace function public._envoyer_questionnaires_auto(p_jour date default null) returns integer
language plpgsql security definer set search_path = public as $$
declare
  v_jour date := coalesce(p_jour, (now() at time zone 'Europe/Paris')::date);
  v_dow integer := extract(isodow from v_jour);
  v_semaine integer := extract(week from v_jour);
  r record;
  n integer := 0;
begin
  for r in
    select qa.modele, cl.id as client_id
    from public.questionnaires_auto qa
    join public.clients cl on cl.coach_id = qa.coach_id and cl.actif and cl.acces_appli
    where qa.actif
      and (
        (qa.quand = 'semaine' and qa.jour = v_dow)
        or (qa.quand = 'quinzaine' and qa.jour = v_dow and v_semaine % 2 = 0)
        or (qa.quand = 'mois' and qa.jour = extract(day from v_jour))
      )
      -- Un client arrivé aujourd'hui a déjà reçu ses questionnaires d'arrivée : on attend le prochain tour.
      and (cl.created_at at time zone 'Europe/Paris')::date < v_jour
  loop
    n := n + public._envoyer_questionnaire_si_besoin(r.client_id, r.modele);
  end loop;
  return n;
end $$;
revoke execute on function public._envoyer_questionnaires_auto(date) from public, anon, authenticated;

do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('questionnaires-auto', '0 7 * * *', 'select public._envoyer_questionnaires_auto()');
  end if;
end $$;
