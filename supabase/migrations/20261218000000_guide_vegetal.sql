-- Guide « Nutrition sportive végétale » : vendu par le coach dans ses offres, ou offert à un client.
-- À coller dans Supabase > SQL Editor > Run (une seule fois). N'efface rien. À passer AVANT de publier la nouvelle version de l'appli.
--
-- · offres.guide_vegetal : l'offre comprend le guide. Une offre payée en une fois peut ne contenir que le guide (sans séance).
-- · clients.guide_vegetal : le client a le guide (acheté, ou coché « Offert » par son coach). Le client ne peut pas se l'attribuer :
--   seule la règle « coach : ses clients » permet de modifier une fiche, et le paiement passe par le serveur (stripe-webhook).
-- · compartiment privé « guides » : le PDF n'est lu que par un lien signé, donné par la fonction guide-vegetal après vérification.

alter table public.offres add column if not exists guide_vegetal boolean not null default false;
grant insert (guide_vegetal), update (guide_vegetal) on public.offres to authenticated;

alter table public.offres drop constraint if exists offres_unique_sans_option;
alter table public.offres add constraint offres_unique_sans_option check (
  periodicite <> 'unique'
  or (not acces_appli and not nutrition and videos_mois = 0 and essai_jours = 0 and (seances > 0 or guide_vegetal))
);

alter table public.clients add column if not exists guide_vegetal boolean not null default false;

-- PDF du guide : privé, 50 Mo au plus. Personne ne le lit directement (aucune règle de lecture) : uniquement par lien signé.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('guides', 'guides', false, 52428800, array['application/pdf'])
on conflict (id) do nothing;
