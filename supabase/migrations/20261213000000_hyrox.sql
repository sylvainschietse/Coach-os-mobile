-- Préparation HYROX : la catégorie du client (Open / Pro, femme / homme), son temps cible et ses séances enchaînées
-- (course + atelier) faites, pour le suivi. Une ligne par client : le client et son coach lisent et écrivent la même.
-- Ajoute aussi à chaque bibliothèque les deux ateliers HYROX qui manquaient (sans vidéo pour l'instant).
-- Peut être collé deux fois sans rien casser.

create table if not exists public.reglages_hyrox (
  client_id uuid primary key references public.clients (id) on delete cascade,
  categorie text check (categorie in ('open-femme', 'open-homme', 'pro-femme', 'pro-homme')),
  objectif_s int check (objectif_s between 1800 and 14400),
  enchaines jsonb not null default '[]'::jsonb check (jsonb_typeof(enchaines) = 'array' and jsonb_array_length(enchaines) <= 12),
  modifie_le timestamptz not null default now()
);

alter table public.reglages_hyrox enable row level security;
drop policy if exists "client : sa préparation HYROX" on public.reglages_hyrox;
create policy "client : sa préparation HYROX" on public.reglages_hyrox for all
  using (client_id = public.mon_client_id()) with check (client_id = public.mon_client_id());
drop policy if exists "coach : préparation HYROX de ses clients" on public.reglages_hyrox;
create policy "coach : préparation HYROX de ses clients" on public.reglages_hyrox for all
  using (public.est_mon_client(client_id)) with check (public.est_mon_client(client_id));
revoke all on public.reglages_hyrox from public, anon;
grant select, insert, update, delete on public.reglages_hyrox to authenticated;

-- Les deux ateliers manquants, dans chaque bibliothèque qui a déjà les wall balls (catalogue importé).
insert into public.exercices (coach_id, nom, mesures, ref_externe, nom_en, famille, pattern, muscles, muscles_secondaires, materiel, modalite, niveau, position, lateralite, actif)
select e.coach_id, n.nom, n.mesures, n.ref, n.nom_en, n.famille, n.pattern, n.muscles, n.muscles_secondaires, n.materiel, n.modalite, n.niveau, n.position, n.lateralite, true
from (select distinct coach_id from public.exercices where nom = 'Wall ball' and coach_id is not null) e
cross join (values
  ('Burpee saut en longueur', array['distance', 'duree', 'repetitions'], 'EXO-0760', 'Burpee Broad Jump', 'Mouvements fonctionnels', 'Combiné',
   array['Corps entier'], array['Quadriceps', 'Fessiers', 'Pectoraux', 'Abdominaux'], array['Poids du corps'], 'Functional / CrossFit', 'Avancé', 'Variable', 'Bilatéral'),
  ('Fentes marchées sac lesté', array['charge', 'distance', 'duree'], 'EXO-0761', 'Sandbag Walking Lunge', 'Fentes et appuis unilatéraux', 'Fente',
   array['Quadriceps'], array['Fessiers', 'Adducteurs', 'Abdominaux'], array['Sac lesté'], 'Functional / CrossFit', 'Intermédiaire', 'Debout', 'Alterné')
) as n(nom, mesures, ref, nom_en, famille, pattern, muscles, muscles_secondaires, materiel, modalite, niveau, position, lateralite)
where not exists (select 1 from public.exercices x where x.coach_id = e.coach_id and x.nom = n.nom);
