// Lit la capture d'écran de l'appli d'une balance (Renpho Health, Withings, Xiaomi, Eufy…) et en tire les mesures affichées :
// graisse viscérale, muscle, protéines, âge métabolique… que ni Apple Santé ni Health Connect ne transmettent.
// Le client relit et corrige les valeurs avant d'enregistrer : rien n'est écrit en base ici.
// La clé Claude reste ici, dans les secrets Supabase (ANTHROPIC_API_KEY). L'image n'est ni stockée ni journalisée.

import Anthropic from 'npm:@anthropic-ai/sdk@0.135.0';
import { betaZodOutputFormat } from 'npm:@anthropic-ai/sdk@0.135.0/helpers/beta/zod';
import { createClient } from 'npm:@supabase/supabase-js@2';
import * as z from 'npm:zod@4';

import { appelIaPermis, MESSAGE_PLAFOND_IA } from '../_shared/plafond-ia.ts';

const valeur = (description: string) => z.number().nullable().describe(`${description} null si la mesure n’apparaît pas sur la capture.`);

const Lecture = z.object({
  date: z.string().nullable().describe('Date de la pesée affichée, au format AAAA-MM-JJ. null si elle n’apparaît pas ou si l’année est incertaine.'),
  poidsKg: valeur('Poids en kg (convertis depuis les livres ou les stones si besoin).'),
  masseGrassePct: valeur('Masse grasse / graisse corporelle, en %.'),
  masseMaigreKg: valeur('Masse maigre / masse sans graisse (fat-free mass), en kg.'),
  muscleSquelettiquePct: valeur('Muscle squelettique (skeletal muscle), en %.'),
  graisseViscerale: valeur('Indice de graisse viscérale (nombre sans unité, souvent 1 à 30).'),
  graisseSousCutaneePct: valeur('Graisse sous-cutanée (subcutaneous fat), en %.'),
  eauCorporellePct: valeur('Eau corporelle (body water), si elle est affichée en %.'),
  eauCorporelleKg: valeur('Eau corporelle, si elle est affichée en kg.'),
  masseOsseuseKg: valeur('Masse osseuse (bone mass), en kg.'),
  proteinesPct: valeur('Protéines (protein), en %.'),
  metabolismeBaseKcal: valeur('Métabolisme de base (BMR), en kcal.'),
  ageMetabolique: valeur('Âge métabolique / âge corporel (metabolic age, body age), en années.'),
  remarque: z.string().nullable().describe('Une phrase si la capture limite la lecture (pas une appli de balance, coupée, floue). null sinon.'),
});

const CONSIGNES = `Tu aides le client d'un coach sportif à reporter dans son suivi les mesures de sa balance impédancemètre.
On t'envoie une capture d'écran de l'appli de la balance (Renpho Health, Withings, Xiaomi Mi Fit / Zepp Life, Eufy, Fitdays…), en français ou en anglais.
Recopie exactement les valeurs affichées, sans les arrondir ni les estimer. Ne déduis jamais une valeur absente d'une autre : laisse-la à null.
Ne confonds pas « masse musculaire » (en kg) avec « muscle squelettique » (en %), ni la masse maigre avec la masse musculaire.
Si la capture ne vient pas d'une appli de balance, renvoie toutes les mesures à null et explique-le dans la remarque.`;

const entetes = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};
const repondre = (corps: unknown, status = 200) =>
  new Response(JSON.stringify(corps), { status, headers: { ...entetes, 'Content-Type': 'application/json' } });

const TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: entetes });

  let corps: { image?: string; type?: string };
  try {
    corps = await req.json();
  } catch {
    return repondre({ erreur: 'Requête illisible.' }, 400);
  }
  const type = TYPES.find((t) => t === corps.type);
  if (!corps.image || !type || corps.image.length > 5_000_000) return repondre({ erreur: 'Capture manquante ou trop lourde.' }, 400);

  // Réservé aux clients et aux coachs connectés (le jeton de l'app est vérifié par Supabase).
  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
  });
  const [{ data: client }, { data: coach }] = await Promise.all([db.rpc('mon_client_id'), db.rpc('mon_coach_id')]);
  if (!client && !coach) return repondre({ erreur: 'Connecte-toi avec ton compte CoachGo pour lire une capture.' }, 401);
  // RGPD : la capture d'un client ne part chez Anthropic qu'avec son accord, enregistré dans l'app (« Mes données »).
  if (!coach) {
    const { data: accord } = await db.rpc('mon_consentement');
    if (!accord?.analyse_ia) return repondre({ erreur: 'Active d’abord l’analyse des photos par l’IA dans « Mes données ».' }, 403);
  }

  if (!(await appelIaPermis(db))) return repondre({ erreur: MESSAGE_PLAFOND_IA }, 429);
  const cle = Deno.env.get('ANTHROPIC_API_KEY');
  if (!cle) return repondre({ erreur: 'La lecture des captures n’est pas encore activée : la clé Claude manque sur le serveur.' }, 503);
  const claude = new Anthropic({ apiKey: cle });

  try {
    const reponse = await claude.beta.messages.parse({
      model: 'claude-opus-5-5',
      max_tokens: 2000,
      output_config: { effort: 'low', format: betaZodOutputFormat(Lecture) },
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      system: CONSIGNES,
      messages: [
        {
          role: 'user',
          content: [
            { type: 'image', source: { type: 'base64', media_type: type, data: corps.image } },
            { type: 'text', text: `Voici la capture de ma balance. Nous sommes le ${new Date().toISOString().slice(0, 10)}.` },
          ],
        },
      ],
    });
    if (reponse.stop_reason === 'refusal' || reponse.stop_reason === 'max_tokens' || !reponse.parsed_output) {
      return repondre({ erreur: 'La lecture n’a pas abouti. Note tes mesures à la main.' }, 502);
    }
    // Les bornes et conversions sont refaites dans l'app (src/domain/capture-balance.ts) : on renvoie ce qui a été lu.
    return repondre(reponse.parsed_output);
  } catch (e) {
    if (e instanceof Anthropic.RateLimitError) return repondre({ erreur: 'Trop de demandes en même temps, réessaie dans une minute.' }, 429);
    if (e instanceof Anthropic.AuthenticationError) return repondre({ erreur: 'La lecture des captures n’est pas encore activée (clé Claude du serveur absente).' }, 503);
    if (e instanceof Anthropic.APIError) return repondre({ erreur: `Service de lecture indisponible (${e.status}).` }, 502);
    throw e;
  }
});
