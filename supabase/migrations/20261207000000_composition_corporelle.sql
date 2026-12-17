-- Composition corporelle dans les mensurations : ce que donnent les balances impédancemètres (Renpho, Withings, Xiaomi…).
-- Remplie par la balance connectée (Apple Santé, Health Connect), par la saisie du client ou du coach, ou par la lecture
-- d'une capture de l'appli de la balance. Toutes les colonnes sont facultatives.
-- Uniquement des ajouts : neuf colonnes, et la règle « au moins une mesure » qui les compte aussi. Rien n'est supprimé.
-- Peut être collé deux fois sans rien casser.

alter table public.mensurations
  add column if not exists masse_maigre_kg numeric check (masse_maigre_kg between 10 and 200),
  add column if not exists muscle_squelettique_pct numeric check (muscle_squelettique_pct between 5 and 80),
  add column if not exists graisse_viscerale numeric check (graisse_viscerale between 1 and 59),
  add column if not exists graisse_sous_cutanee_pct numeric check (graisse_sous_cutanee_pct between 2 and 70),
  add column if not exists eau_corporelle_kg numeric check (eau_corporelle_kg between 5 and 150),
  add column if not exists masse_osseuse_kg numeric check (masse_osseuse_kg between 0.5 and 10),
  add column if not exists proteines_pct numeric check (proteines_pct between 2 and 40),
  add column if not exists metabolisme_base_kcal numeric check (metabolisme_base_kcal between 500 and 5000),
  add column if not exists age_metabolique numeric check (age_metabolique between 10 and 100);

alter table public.mensurations drop constraint if exists mensuration_non_vide;
alter table public.mensurations add constraint mensuration_non_vide check (num_nonnulls(poids_kg, masse_grasse_pct, tour_taille_cm,
  tour_hanches_cm, tour_poitrine_cm, tour_bras_cm, tour_cuisse_cm, masse_maigre_kg, muscle_squelettique_pct, graisse_viscerale,
  graisse_sous_cutanee_pct, eau_corporelle_kg, masse_osseuse_kg, proteines_pct, metabolisme_base_kcal, age_metabolique) > 0);
