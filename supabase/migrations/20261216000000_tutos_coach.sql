-- Tutos vidéo de l'espace coach : le parcours « Bien démarrer » (5 vidéos), puis les tutos par rubrique à venir.
-- Un tuto « coach » n'apparaît que chez les coachs, les autres que chez les clients (le tri se fait dans l'appli :
-- ce sont des vidéos d'explication sans aucune donnée, lisibles par tout compte connecté).
-- Avant : déposer les 5 .mp4 et leurs .jpg dans le stockage Supabase « tutos » (Storage › tutos › Upload).
-- Uniquement des ajouts ; peut être collé deux fois sans rien casser.

alter table public.tutos drop constraint if exists tutos_pour_check;
alter table public.tutos add constraint tutos_pour_check check (pour in ('tous', 'nutrition', 'cycle', 'coach'));

insert into public.tutos (id, ordre, titre, explication, duree_secondes, video, image, pour) values
  ('coach-tour', 101, 'Le tour de ton espace', 'Aujourd’hui, Agenda, Clients, Programmes, Activité : à quoi sert chaque onglet.', 54, 'coach-1-tour-espace.mp4', 'coach-1-tour-espace.jpg', 'coach'),
  ('coach-profil', 102, 'Ton profil et tes factures', 'Ta photo, ton WhatsApp, puis ton logo, ton SIRET et ton IBAN pour les factures.', 38, 'coach-2-profil-factures.mp4', 'coach-2-profil-factures.jpg', 'coach'),
  ('coach-offres', 103, 'Tes offres et ton paiement', 'Ouvrir ton compte Stripe, créer tes offres et envoyer leur lien.', 40, 'coach-3-offres-paiement.mp4', 'coach-3-offres-paiement.jpg', 'coach'),
  ('coach-prospect', 104, 'Du prospect au client', 'Le questionnaire, la séance Booster, puis l’accès à l’appli pour Android ou iPhone.', 54, 'coach-4-prospect-client.mp4', 'coach-4-prospect-client.jpg', 'coach'),
  ('coach-programme', 105, 'Donner un programme', 'Choisir un programme tout prêt ou le créer pour ton client, qui le reçoit dans son appli.', 30, 'coach-5-programme-client.mp4', 'coach-5-programme-client.jpg', 'coach')
on conflict (id) do update set titre = excluded.titre, explication = excluded.explication, duree_secondes = excluded.duree_secondes,
  video = excluded.video, image = excluded.image, pour = excluded.pour, actif = true;
