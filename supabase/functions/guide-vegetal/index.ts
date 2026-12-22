// Guide « Nutrition sportive végétale » : lien temporaire vers le PDF, pour la personne connectée qui y a droit.
// · coach   : toujours (pour le connaître et le conseiller) ;
// · client  : s'il l'a acheté (offre avec le guide) ou si son coach le lui a offert (clients.guide_vegetal).
// Réponse : { lien } valable 1 heure, ou { erreur }. Le PDF est rangé dans le compartiment privé « guides ».
// Déployée avec vérification du jeton Supabase (réglage par défaut).

import { createClient } from 'npm:@supabase/supabase-js@2';

import { DUREE_LIEN_APPLI, GUIDE, peutLireGuide } from '../_shared/guide-vegetal.ts';

const entetes = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};
const repondre = (corps: unknown, status = 200) =>
  new Response(JSON.stringify(corps), { status, headers: { ...entetes, 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: entetes });

  // Qui demande : uniquement d'après son propre jeton.
  const utilisateur = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
  });
  const { data: moi } = await utilisateur.auth.getUser();
  if (!moi.user) return repondre({ erreur: 'Reconnecte-toi puis réessaie.' }, 401);

  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  const [{ data: coach }, { data: client }] = await Promise.all([
    admin.from('coachs').select('id').eq('user_id', moi.user.id).maybeSingle(),
    admin.from('clients').select('id, guide_vegetal').eq('user_id', moi.user.id).maybeSingle(),
  ]);
  if (!peutLireGuide({ coach: !!coach, client })) return repondre({ erreur: 'Le guide n’est pas encore débloqué sur ton compte. Demande-le à ton coach.' }, 403);

  const { data, error } = await admin.storage.from(GUIDE.compartiment).createSignedUrl(GUIDE.fichier, DUREE_LIEN_APPLI);
  if (error || !data?.signedUrl) return repondre({ erreur: 'Le guide n’est pas encore en ligne. Réessaie plus tard.' }, 503);
  return repondre({ lien: data.signedUrl });
});
