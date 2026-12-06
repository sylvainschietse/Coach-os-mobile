-- Questionnaires de suivi : le coach choisit un questionnaire dans la bibliothèque de l'appli (bienvenue, santé,
-- motivation, fatigue…), le remplit avec son client ou le lui envoie ; le client le remplit dans son appli.
-- · Une ligne par envoi, avec ses réponses (le contenu des questionnaires vit dans l'appli, pas en base).
-- · Le client lit ses questionnaires et y répond par repondre_questionnaire_suivi, jamais en écrivant la table.
-- · Envoi : le client est prévenu ; réponse du client : le coach est prévenu.
-- Peut être collé deux fois sans rien casser.

create table if not exists public.questionnaires_suivi (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients (id) on delete cascade,
  modele text not null check (length(modele) between 1 and 60),
  statut text not null default 'envoye' check (statut in ('envoye', 'rempli')),
  reponses jsonb not null default '{}' check (jsonb_typeof(reponses) = 'object'),
  envoye_le timestamptz not null default now(),
  rempli_le timestamptz,
  rempli_par text check (rempli_par is null or rempli_par in ('coach', 'client'))
);
create index if not exists questionnaires_suivi_client on public.questionnaires_suivi (client_id, envoye_le desc);

alter table public.questionnaires_suivi enable row level security;

drop policy if exists "questionnaires : client lit les siens" on public.questionnaires_suivi;
create policy "questionnaires : client lit les siens" on public.questionnaires_suivi for select
  using (client_id = public.mon_client_id() or public.est_mon_client(client_id));
drop policy if exists "questionnaires : le coach envoie" on public.questionnaires_suivi;
create policy "questionnaires : le coach envoie" on public.questionnaires_suivi for insert
  with check (public.est_mon_client(client_id));
drop policy if exists "questionnaires : le coach corrige" on public.questionnaires_suivi;
create policy "questionnaires : le coach corrige" on public.questionnaires_suivi for update
  using (public.est_mon_client(client_id)) with check (public.est_mon_client(client_id));
drop policy if exists "questionnaires : le coach retire" on public.questionnaires_suivi;
create policy "questionnaires : le coach retire" on public.questionnaires_suivi for delete
  using (public.est_mon_client(client_id));

revoke all on public.questionnaires_suivi from public, anon;
grant select, insert, update, delete on public.questionnaires_suivi to authenticated;

-- Réponses à un questionnaire envoyé : par le client à qui il est destiné, ou par son coach.
create or replace function public.repondre_questionnaire_suivi(p_id uuid, p_reponses jsonb, p_par text) returns void
language plpgsql security definer set search_path = public as $$
declare
  q public.questionnaires_suivi;
  v_client boolean;
begin
  select * into q from public.questionnaires_suivi where id = p_id;
  if not found then raise exception 'Questionnaire introuvable.'; end if;
  v_client := q.client_id is not distinct from public.mon_client_id();
  if not v_client and not public.est_mon_client(q.client_id) then raise exception 'Questionnaire introuvable.'; end if;
  if p_reponses is null or jsonb_typeof(p_reponses) <> 'object' then raise exception 'Réponses illisibles.'; end if;
  if length(p_reponses::text) > 20000 then raise exception 'Réponses trop longues.'; end if;
  if v_client and q.statut = 'rempli' then raise exception 'Ce questionnaire est déjà rempli.'; end if;
  update public.questionnaires_suivi
    set reponses = p_reponses, statut = 'rempli', rempli_le = now(),
        rempli_par = case when v_client then 'client' else 'coach' end
    where id = q.id;
  if v_client then
    perform public.notifier(public._user_coach((select coach_id from public.clients where id = q.client_id)), 'questionnaire',
      public._nom_client(q.client_id) || ' a rempli un questionnaire', 'Ses réponses sont dans sa fiche, onglet Questionnaires.',
      public._lien_fiche(q.client_id) || '&volet=questionnaires');
  end if;
end $$;
revoke execute on function public.repondre_questionnaire_suivi(uuid, jsonb, text) from public, anon;
grant execute on function public.repondre_questionnaire_suivi(uuid, jsonb, text) to authenticated;

-- Le client est prévenu quand son coach lui envoie un questionnaire.
create or replace function public._questionnaire_envoye() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.statut = 'envoye' then
    perform public.notifier(public._user_client(new.client_id), 'questionnaire',
      'Ton coach t’a envoyé un questionnaire', 'Quelques minutes pour y répondre, depuis ton accueil.', '/client');
  end if;
  return new;
exception when others then
  return new; -- une notification ne bloque jamais l'envoi.
end $$;
revoke execute on function public._questionnaire_envoye() from public, anon, authenticated;
drop trigger if exists questionnaire_envoye on public.questionnaires_suivi;
create trigger questionnaire_envoye after insert on public.questionnaires_suivi
  for each row execute function public._questionnaire_envoye();
