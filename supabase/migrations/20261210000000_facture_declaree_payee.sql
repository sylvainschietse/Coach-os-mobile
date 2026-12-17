-- « J'ai payé » : sur une facture « à régler », le client indique qu'il a réglé et comment (virement, espèces…).
-- · Le coach est prévenu (alerte « Paiement reçu ») ; la facture reste « à régler » tant qu'il n'a pas confirmé.
-- · « Confirmer le paiement » (coach) passe en « Payé » toutes les lignes de paiement de la facture, avec le moyen
--   indiqué : les déclencheurs existants notent alors la date et le moyen sur la facture.
-- · Le client peut annuler son indication tant que le coach n'a pas confirmé.
-- Peut être collé deux fois sans rien casser.

alter table public.factures add column if not exists declaree_payee_le timestamptz;
alter table public.factures add column if not exists declaree_moyen text
  check (declaree_moyen is null or declaree_moyen in ('Carte bancaire', 'Espèces', 'Virement', 'Chèque'));

-- Client : « J'ai payé » sur une de ses factures non réglées (p_moyen null : annule son indication).
create or replace function public.declarer_facture_payee(p_facture uuid, p_moyen text) returns void
language plpgsql security definer set search_path = public as $$
declare
  f public.factures;
  v_moyen text := nullif(btrim(coalesce(p_moyen, '')), '');
begin
  select * into f from public.factures where id = p_facture;
  if not found or f.client_id is null or f.client_id is distinct from public.mon_client_id() then
    raise exception 'Facture introuvable.';
  end if;
  if f.paye_le is not null then raise exception 'Cette facture est déjà notée payée.'; end if;
  if v_moyen is not null and v_moyen not in ('Carte bancaire', 'Espèces', 'Virement', 'Chèque') then
    raise exception 'Moyen de paiement inconnu.';
  end if;
  update public.factures
    set declaree_payee_le = case when v_moyen is null then null else now() end,
        declaree_moyen = v_moyen
    where id = f.id;
  if v_moyen is not null then
    perform public.notifier(public._user_coach(f.coach_id), 'paiement',
      public._nom_client(f.client_id) || ' dit avoir réglé la facture ' || f.numero,
      replace(to_char(f.total, 'FM9999990.00'), '.', ',') || ' € · ' || v_moyen || ' · à confirmer',
      public._lien_fiche(f.client_id));
  end if;
end $$;
revoke execute on function public.declarer_facture_payee(uuid, text) from public, anon;
grant execute on function public.declarer_facture_payee(uuid, text) to authenticated;

-- Coach : confirme le règlement indiqué par le client.
create or replace function public.confirmer_facture_payee(p_facture uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  f public.factures;
begin
  select * into f from public.factures where id = p_facture;
  if not found or f.coach_id is distinct from public.mon_coach_id() then
    raise exception 'Facture introuvable.';
  end if;
  if f.paye_le is not null then return; end if;
  update public.paiements p
    set statut = 'Payé', moyen = coalesce(f.declaree_moyen, p.moyen), date = coalesce(p.date, current_date)
    where p.id in (select fp.paiement_id from public.factures_paiements fp where fp.facture_id = f.id)
      and p.statut is distinct from 'Payé';
  -- Facture sans ligne de paiement (ou déjà toutes payées) : notée payée directement.
  update public.factures
    set paye_le = current_date, moyen = coalesce(f.declaree_moyen, moyen)
    where id = f.id and paye_le is null;
end $$;
revoke execute on function public.confirmer_facture_payee(uuid) from public, anon;
grant execute on function public.confirmer_facture_payee(uuid) to authenticated;
