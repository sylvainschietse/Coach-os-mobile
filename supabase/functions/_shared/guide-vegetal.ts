// Guide « Nutrition sportive végétale » : où est le PDF, qui peut le lire, et l'e-mail envoyé à l'achat.
// Aucune dépendance : importé par les fonctions guide-vegetal et stripe-webhook, et par les tests (vitest).
//
// Le PDF est dans un compartiment Supabase Storage privé (« guides ») : il n'est jamais public ni dans l'appli.
// On ne le lit que par un lien signé, valable peu de temps, délivré après vérification des droits.

export const GUIDE = {
  compartiment: 'guides',
  fichier: 'nutrition-sportive-vegetale.pdf',
  nomTelechargement: 'Nutrition-sportive-vegetale-CoachGo.pdf',
  titre: 'Nutrition sportive végétale',
} as const;

/** Lien dans l'appli : 1 heure. Lien de l'e-mail d'achat : 7 jours, ensuite on le relit depuis l'appli ou on le redemande au coach. */
export const DUREE_LIEN_APPLI = 60 * 60;
export const DUREE_LIEN_EMAIL = 7 * 24 * 60 * 60;

/** Un coach lit toujours le guide (pour le conseiller) ; un client seulement s'il l'a acheté ou si son coach le lui a offert. */
export function peutLireGuide(qui: { coach: boolean; client?: { guide_vegetal: boolean | null } | null }) {
  return qui.coach || !!qui.client?.guide_vegetal;
}

const echapper = (t: string) => t.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

/** E-mail envoyé juste après l'achat : le lien de téléchargement, et où le retrouver ensuite. */
export function mailGuide(prenom: string | null | undefined, coach: string | null | undefined, lien: string) {
  const p = prenom?.trim();
  const c = coach?.trim();
  const sujet = `Ton guide ${GUIDE.titre}`;
  const lignes = [
    p ? `Bonjour ${p},` : 'Bonjour,',
    `Merci pour ton achat ! Voici ton guide ${GUIDE.titre} (PDF, 155 pages) :`,
    '§LIEN§',
    'Le lien marche 7 jours : enregistre le PDF sur ton téléphone ou ton ordinateur.',
    c
      ? `Si tu as l’appli CoachGo, tu le retrouves aussi dans Nutrition, avec ses 15 recettes. Une question ? Réponds à ${c}.`
      : 'Si tu as l’appli CoachGo, tu le retrouves aussi dans Nutrition, avec ses 15 recettes.',
    'Bonne lecture et bons entraînements !',
  ];
  const html = lignes
    .map((l) =>
      l === '§LIEN§'
        ? `<p><a href="${echapper(lien)}" style="display:inline-block;padding:12px 20px;border-radius:10px;background:#2F6B3A;color:#fff;text-decoration:none;font-weight:600">Télécharger le guide</a></p>`
        : `<p>${echapper(l)}</p>`,
    )
    .join('');
  const texte = lignes.map((l) => (l === '§LIEN§' ? lien : l)).join('\n\n');
  return { sujet, html, texte };
}

export function corpsBrevoGuide(expediteur: { email: string; nom?: string }, destinataire: { email: string; prenom?: string | null }, m: ReturnType<typeof mailGuide>) {
  const prenom = destinataire.prenom?.trim();
  return {
    sender: { email: expediteur.email, ...(expediteur.nom ? { name: expediteur.nom } : {}) },
    to: [{ email: destinataire.email, ...(prenom ? { name: prenom } : {}) }],
    subject: m.sujet,
    htmlContent: m.html,
    textContent: m.texte,
    tags: ['guide-vegetal'],
  };
}
