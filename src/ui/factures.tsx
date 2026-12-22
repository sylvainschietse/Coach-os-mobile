// Factures : réglages d'en-tête du coach (Mon profil), numérotation et factures d'un client (fiche), « Mes factures » du client.
import * as ImagePicker from 'expo-image-picker';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as Clipboard from 'expo-clipboard';
import { Directory, File, Paths } from 'expo-file-system';
import * as MailComposer from 'expo-mail-composer';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { useState } from 'react';
import { Image, Platform, Pressable, Text, View } from 'react-native';

import { documents } from '@/data/documents';
import { factures, type Numerotation, type PaiementAFacturer } from '@/data/factures';
import { useSession } from '@/data/session';
import { lienEnvoi, normaliserEmail } from '@/domain/crm';
import { emailFacture, messageWhatsAppFacture, nomFichierFacture, nomFichierFacturesClient, prenomEmetteur } from '@/domain/factures-envoi';
import {
  COULEURS_FACTURE,
  erreursEntete,
  estCouleur,
  factureHtml,
  facturesHtml,
  facturesParClient,
  filtrerFactures,
  moisAvecFactures,
  moisFactureLisible,
  recapAnnuelHtml,
  MOYENS_DECLARES,
  nettoyerPrefixe,
  prochainNumero,
  type EnteteFacture,
  type Facture,
  type MoyenDeclare,
} from '@/domain/factures';
import { ouvrirLien } from '@/lib/ouvrir-lien';
import { policeTitrePdf } from '@/lib/police-pdf';
import { enregistrerDansTelechargements, ouvrirFichierEnregistre, telechargementsDisponible } from '@/lib/telechargements';
import { useCharger } from '@/lib/useCharger';

import { Bouton, Carte, Chargement, ChampTexte, Erreur, Puce, Puces, SousTitre, Texte } from './composants';
import { couleurs, espace, polices } from './theme';

const euros = (n: number) => `${n.toLocaleString('fr-FR', { maximumFractionDigits: 2 })} €`;
const dateFr = (j?: string) => (j ? j.split('-').reverse().join('/') : '');

type StyleFacture = {
  couleur?: string;
  logo?: string;
  iban?: string;
  bic?: string;
};

/** Web : la fenêtre d'impression du navigateur (« Enregistrer au format PDF »). */
async function imprimerFacture(f: Facture, style: StyleFacture) {
  const police = await policeTitrePdf();
  const cadre = document.createElement('iframe');
  Object.assign(cadre.style, {
    position: 'fixed',
    width: '0',
    height: '0',
    border: '0',
  });
  cadre.srcdoc = factureHtml(f, { ...style, police });
  cadre.onload = () => {
    cadre.contentWindow?.print();
    setTimeout(() => cadre.remove(), 60000);
  };
  document.body.appendChild(cadre);
}

/** Téléphone : le PDF de la facture dans le cache, sous un nom lisible (« Facture YC253 - Angelo Callegaro - … .pdf »). */
async function pdfFacture(f: Facture, style: StyleFacture): Promise<File> {
  // A4 en points (72 par pouce).
  const { uri } = await Print.printToFileAsync({
    html: factureHtml(f, { ...style, police: await policeTitrePdf() }),
    width: 595,
    height: 842,
  });
  const cible = new File(Paths.cache, nomFichierFacture(f));
  if (cible.exists) cible.delete();
  await new File(uri).move(cible);
  return cible;
}

/** Web : fenêtre d'impression ; téléphone : PDF partagé (mail, WhatsApp, Fichiers). */
export async function ouvrirFacture(f: Facture, style: StyleFacture) {
  if (Platform.OS === 'web') return imprimerFacture(f, style);
  const pdf = await pdfFacture(f, style);
  await Sharing.shareAsync(pdf.uri, {
    mimeType: 'application/pdf',
    dialogTitle: `Facture ${f.numero}`,
    UTI: 'com.adobe.pdf',
  });
}

/**
 * Enregistre le PDF sur l'appareil. Android 10 et plus : directement dans Téléchargements (`surAdresse` reçoit
 * l'adresse du fichier, pour l'ouvrir) ; Android plus ancien : le téléphone demande le dossier ; l'iPhone passe
 * par « Enregistrer dans Fichiers ».
 */
async function telechargerSurAppareil(f: Facture, style: StyleFacture, surAdresse?: (adresse: string) => void): Promise<string | undefined> {
  if (Platform.OS === 'web') {
    await imprimerFacture(f, style);
    return undefined;
  }
  const pdf = await pdfFacture(f, style);
  if (Platform.OS !== 'android') {
    await Sharing.shareAsync(pdf.uri, {
      mimeType: 'application/pdf',
      dialogTitle: `Facture ${f.numero}`,
      UTI: 'com.adobe.pdf',
    });
    return undefined;
  }
  if (telechargementsDisponible()) {
    const adresse = await enregistrerDansTelechargements(pdf.uri, nomFichierFacture(f));
    surAdresse?.(adresse);
    return 'Facture enregistrée dans Téléchargements (appli Fichiers).';
  }
  let dossier: Directory;
  try {
    dossier = await Directory.pickDirectoryAsync();
  } catch {
    return undefined; // Fenêtre fermée sans choisir de dossier.
  }
  const fichier = dossier.createFile(nomFichierFacture(f).replace(/\.pdf$/, ''), 'application/pdf');
  await fichier.write(await pdf.bytes());
  return `Facture enregistrée dans le dossier choisi.`;
}

/** Web : fenêtre d'impression d'un document HTML déjà prêt. */
function imprimerHtml(html: string) {
  const cadre = document.createElement('iframe');
  Object.assign(cadre.style, { position: 'fixed', width: '0', height: '0', border: '0' });
  cadre.srcdoc = html;
  cadre.onload = () => {
    cadre.contentWindow?.print();
    setTimeout(() => cadre.remove(), 60000);
  };
  document.body.appendChild(cadre);
}

/**
 * Enregistre un ou plusieurs PDF sur l'appareil. Android : un seul choix de dossier pour tous les fichiers ;
 * iPhone : le partage, fichier par fichier ; web : une seule fenêtre d'impression qui les réunit.
 */
async function enregistrerPdfs(fichiers: { nom: string; html: string }[]): Promise<string | undefined> {
  if (!fichiers.length) return 'Aucune facture pour le moment.';
  if (Platform.OS === 'web') {
    const corps = fichiers.map((x) => x.html.slice(x.html.indexOf('<body>') + 6, x.html.lastIndexOf('</body>'))).join('\n');
    const h = fichiers[0].html;
    imprimerHtml(h.slice(0, h.indexOf('<body>') + 6) + corps + '</body></html>');
    return undefined;
  }
  const telechargements = telechargementsDisponible();
  let dossier: Directory | undefined;
  if (Platform.OS === 'android' && !telechargements) {
    try {
      dossier = await Directory.pickDirectoryAsync();
    } catch {
      return undefined; // Fenêtre fermée sans choisir de dossier.
    }
  }
  for (const x of fichiers) {
    const { uri } = await Print.printToFileAsync({ html: x.html, width: 595, height: 842 });
    const pdf = new File(Paths.cache, x.nom);
    if (pdf.exists) pdf.delete();
    await new File(uri).move(pdf);
    if (telechargements) await enregistrerDansTelechargements(pdf.uri, x.nom);
    else if (dossier) await dossier.createFile(x.nom.replace(/\.pdf$/, ''), 'application/pdf').write(await pdf.bytes());
    else await Sharing.shareAsync(pdf.uri, { mimeType: 'application/pdf', dialogTitle: x.nom, UTI: 'com.adobe.pdf' });
  }
  const ou = telechargements ? 'dans Téléchargements (appli Fichiers)' : 'dans le dossier choisi';
  return fichiers.length > 1 ? `${fichiers.length} fichiers enregistrés ${ou}.` : telechargements || dossier ? `Fichier enregistré ${ou}.` : undefined;
}

/** Avec un client (sa fiche) : toutes ses factures, de la première à la dernière, dans un seul PDF. */
export function BoutonToutesFactures({ clientId, nom }: { clientId?: string; nom?: string }) {
  const [occupe, setOccupe] = useState(false);
  const [retour, setRetour] = useState<string>();
  const [erreur, setErreur] = useState<string>();
  if (!clientId) return <ChoixFactures />;
  const agir = async () => {
    setOccupe(true);
    setErreur(undefined);
    setRetour(undefined);
    try {
      const style = { ...(await factures.style()), police: await policeTitrePdf() };
      const liste = await factures.liste(clientId);
      const titre = nom || liste[0]?.destinataire.nom || 'Client';
      const r = await enregistrerPdfs(liste.length ? [{ nom: nomFichierFacturesClient(titre), html: facturesHtml(liste, style, `Factures ${titre}`) }] : []);
      if (r) setRetour(r);
    } catch (e) {
      setErreur(e instanceof Error ? e.message : 'PDF non créé');
    } finally {
      setOccupe(false);
    }
  };
  return (
    <View style={{ gap: 2, alignItems: 'flex-start' }}>
      <Bouton variante="secondaire" libelle="Toutes ses factures (un seul PDF)" chargement={occupe} onPress={agir} />
      {retour && <Texte style={{ fontSize: 13, color: couleurs.vert }}>{retour}</Texte>}
      {erreur && <Texte style={{ fontSize: 13, color: couleurs.rouge }}>{erreur}</Texte>}
    </View>
  );
}

const pluriel = (n: number, mot: string) => `${n} ${mot}${n > 1 ? 's' : ''}`;

/**
 * Paiements : « Récupérer mes factures ». Le coach choisit le client (ou tous) et le mois (ou tous), puis
 * télécharge : un PDF pour un client, et pour tous les clients un PDF par client ou un seul PDF (le comptable).
 */
function ChoixFactures() {
  const [ouvert, setOuvert] = useState(false);
  const [liste, setListe] = useState<Facture[]>();
  const [client, setClient] = useState<string>();
  const [mois, setMois] = useState<string>();
  const [toutEnUn, setToutEnUn] = useState(false);
  const [occupe, setOccupe] = useState(false);
  const [retour, setRetour] = useState<string>();
  const [erreur, setErreur] = useState<string>();

  const ouvrir = async () => {
    if (ouvert) return setOuvert(false);
    setErreur(undefined);
    setRetour(undefined);
    setOccupe(true);
    try {
      setListe(await factures.toutes());
      setOuvert(true);
    } catch (e) {
      setErreur(e instanceof Error ? e.message : 'Factures non chargées');
    } finally {
      setOccupe(false);
    }
  };

  const clients = liste ? facturesParClient(liste) : [];
  const moisDispo = liste ? moisAvecFactures(liste, client) : [];
  const moisRetenu = mois && moisDispo.includes(mois) ? mois : undefined;
  const choisies = liste ? filtrerFactures(liste, { client, mois: moisRetenu }) : [];
  const groupes = facturesParClient(choisies);
  const unSeulPdf = !!client || toutEnUn || groupes.length <= 1;

  const telecharger = async () => {
    setOccupe(true);
    setErreur(undefined);
    setRetour(undefined);
    try {
      const style = { ...(await factures.style()), police: await policeTitrePdf() };
      const periode = moisRetenu ? moisFactureLisible(moisRetenu) : '';
      const nommer = (qui?: string) => [qui, periode].filter(Boolean).join(' - ') || 'toutes';
      const fichiers = unSeulPdf
        ? [{ nom: nomFichierFacturesClient(nommer(groupes.length === 1 ? groupes[0].nom : undefined)), html: facturesHtml(choisies, style, `Factures ${nommer(groupes.length === 1 ? groupes[0].nom : undefined)}`) }]
        : groupes.map((g) => ({ nom: nomFichierFacturesClient(nommer(g.nom)), html: facturesHtml(g.factures, style, `Factures ${nommer(g.nom)}`) }));
      const r = await enregistrerPdfs(choisies.length ? fichiers : []);
      if (r) setRetour(r);
    } catch (e) {
      setErreur(e instanceof Error ? e.message : 'PDF non créé');
    } finally {
      setOccupe(false);
    }
  };

  return (
    <View style={{ gap: espace(2), alignItems: 'flex-start', alignSelf: 'stretch' }}>
      <Bouton variante="secondaire" libelle={ouvert ? 'Fermer' : 'Récupérer mes factures'} chargement={occupe && !ouvert} onPress={ouvrir} />
      {!ouvert && (
        <Texte doux style={{ fontSize: 12 }}>
          Choisis le client et le mois.
        </Texte>
      )}
      {ouvert && liste && (
        <Carte>
          {!liste.length ? (
            <Texte doux>Aucune facture pour le moment.</Texte>
          ) : (
            <View style={{ gap: espace(3) }}>
              <View style={{ gap: espace(1) }}>
                <Texte style={{ fontWeight: '700' }}>Client</Texte>
                <Puces>
                  <Puce libelle="Tous" actif={!client} onPress={() => setClient(undefined)} />
                  {clients.map((c) => (
                    <Puce key={c.cle} libelle={c.nom} actif={client === c.cle} onPress={() => setClient(c.cle)} />
                  ))}
                </Puces>
              </View>
              <View style={{ gap: espace(1) }}>
                <Texte style={{ fontWeight: '700' }}>Mois</Texte>
                <Puces>
                  <Puce libelle="Tous" actif={!moisRetenu} onPress={() => setMois(undefined)} />
                  {moisDispo.map((m) => (
                    <Puce key={m} libelle={moisFactureLisible(m)} actif={moisRetenu === m} onPress={() => setMois(m)} />
                  ))}
                </Puces>
              </View>
              {!client && groupes.length > 1 && (
                <View style={{ gap: espace(1) }}>
                  <Texte style={{ fontWeight: '700' }}>Fichiers</Texte>
                  <Puces>
                    <Puce libelle="Un PDF par client" actif={!toutEnUn} onPress={() => setToutEnUn(false)} />
                    <Puce libelle="Tout dans un seul PDF" actif={toutEnUn} onPress={() => setToutEnUn(true)} />
                  </Puces>
                </View>
              )}
              <Texte doux style={{ fontSize: 13 }}>
                {pluriel(choisies.length, 'facture')}
                {!client && groupes.length > 1 ? ` · ${pluriel(groupes.length, 'client')}` : ''}
                {' · '}
                {unSeulPdf ? '1 PDF' : `${groupes.length} PDF`}
              </Texte>
              <Bouton libelle="Télécharger" desactive={!choisies.length} chargement={occupe} onPress={telecharger} />
            </View>
          )}
        </Carte>
      )}
      {retour && <Texte style={{ fontSize: 13, color: couleurs.vert }}>{retour}</Texte>}
      {erreur && <Texte style={{ fontSize: 13, color: couleurs.rouge }}>{erreur}</Texte>}
    </View>
  );
}

/** Récapitulatif des sommes réglées par le client sur une année civile (l'an dernier et l'année en cours). */
function BoutonsRecapAnnuel({ liste, nom }: { liste: Facture[]; nom: string }) {
  const [occupe, setOccupe] = useState<number>();
  const [retour, setRetour] = useState<string>();
  const [erreur, setErreur] = useState<string>();
  const cette = new Date().getFullYear();
  const annees = [cette - 1, cette].filter((a) => liste.some((f) => f.total > 0 && f.payeLe?.startsWith(`${a}-`)));
  if (!annees.length) return null;
  const agir = async (annee: number) => {
    setOccupe(annee);
    setErreur(undefined);
    setRetour(undefined);
    try {
      const style = { ...(await factures.style()), police: await policeTitrePdf() };
      const recent = [...liste].sort((a, b) => b.date.localeCompare(a.date))[0];
      const html = recapAnnuelHtml(liste, annee, { nom: recent?.destinataire.nom || nom, adresse: recent?.destinataire.adresse }, style);
      const r = await enregistrerPdfs([{ nom: `Récapitulatif ${annee} - ${nomFichierFacturesClient(nom).replace(/^Factures - /, '')}`, html }]);
      if (r) setRetour(r);
    } catch (e) {
      setErreur(e instanceof Error ? e.message : 'PDF non créé');
    } finally {
      setOccupe(undefined);
    }
  };
  return (
    <View style={{ gap: 2 }}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espace(2) }}>
        {annees.map((a) => (
          <Bouton key={a} variante="secondaire" libelle={`Récapitulatif ${a}`} chargement={occupe === a} onPress={() => agir(a)} />
        ))}
      </View>
      <Texte doux style={{ fontSize: 12 }}>
        Total réglé sur l’année civile, facture par facture. Ce n’est pas une attestation fiscale.
      </Texte>
      {retour && <Texte style={{ fontSize: 13, color: couleurs.vert }}>{retour}</Texte>}
      {erreur && <Texte style={{ fontSize: 13, color: couleurs.rouge }}>{erreur}</Texte>}
    </View>
  );
}

/** Contact du client à qui la facture est envoyée (fiche client). */
export interface DestinataireFacture {
  contactId: string;
  prenom: string;
  telephone?: string;
  email?: string;
}

/** sansEntete : sous le bouton « Facture … » de Paiements, qui dit déjà le numéro. */
function LigneFactureListe({ f: initiale, style, envoi, sansEntete }: { f: Facture; style: StyleFacture; envoi?: DestinataireFacture; sansEntete?: boolean }) {
  const { email } = useSession();
  // « J'ai payé » et sa confirmation changent la facture sur place, sans recharger la liste.
  const [f, setF] = useState(initiale);
  const [recue, setRecue] = useState(initiale);
  if (initiale !== recue) {
    // Liste rechargée : on repart de la facture à jour.
    setRecue(initiale);
    setF(initiale);
  }
  const [moyens, setMoyens] = useState(false);
  const [erreur, setErreur] = useState<string>();
  const [retour, setRetour] = useState<string>();
  const [choix, setChoix] = useState(false);
  /** Adresse du PDF qui vient d'être enregistré dans Téléchargements : le bouton « Ouvrir » s'affiche. */
  const [enregistre, setEnregistre] = useState<string>();
  const [occupe, setOccupe] = useState<'documents' | 'appareil' | 'email' | 'whatsapp' | 'pdf' | 'ouvrir' | 'paye'>();
  const agir = async (quoi: NonNullable<typeof occupe>, fn: () => Promise<string | undefined | void>) => {
    setErreur(undefined);
    setRetour(undefined);
    if (quoi !== 'ouvrir') setEnregistre(undefined);
    setOccupe(quoi);
    try {
      const r = await fn();
      if (r) setRetour(r);
      setChoix(false);
    } catch (e) {
      setErreur(e instanceof Error ? e.message : 'PDF non créé');
    } finally {
      setOccupe(undefined);
    }
  };
  const signature = {
    prenom: prenomEmetteur(f.emetteur.nom),
    telephone: f.emetteur.telephone,
    email,
  };
  const messageWhatsApp = envoi ? messageWhatsAppFacture(f, envoi.prenom, signature) : '';
  const lienWhatsApp = envoi ? lienEnvoi('whatsapp', envoi, messageWhatsApp) : null;

  /**
   * Téléphone : comme le compte rendu, le PDF part par le partage du téléphone (WhatsApp, puis le contact).
   * Android ne transmet pas de texte avec un fichier : le message est copié, à coller en légende.
   * Sur ordinateur, WhatsApp Web s'ouvre sur la conversation avec le message, sans pièce jointe.
   */
  const envoyerWhatsApp = async () => {
    if (Platform.OS === 'web') {
      if (lienWhatsApp) await ouvrirLien(lienWhatsApp);
      return;
    }
    const pdf = await pdfFacture(f, style);
    await Clipboard.setStringAsync(messageWhatsApp);
    await Sharing.shareAsync(pdf.uri, { mimeType: 'application/pdf', UTI: 'com.adobe.pdf', dialogTitle: `Facture ${f.numero}` });
    return 'Message copié : dans WhatsApp, appuie longuement sur la légende puis « Coller ».';
  };
  const mail = envoi ? emailFacture(f, envoi.prenom, signature) : undefined;
  const adresse = normaliserEmail(envoi?.email);

  /** Téléphone : l'e-mail part avec la facture jointe ; sur ordinateur, la messagerie s'ouvre et le PDF se joint à la main. */
  const envoyerEmail = async () => {
    if (!mail || !adresse) return;
    if (Platform.OS !== 'web' && (await MailComposer.isAvailableAsync())) {
      const pdf = await pdfFacture(f, style);
      await MailComposer.composeAsync({
        recipients: [adresse],
        subject: mail.sujet,
        body: mail.corps,
        attachments: [pdf.uri],
      });
      return;
    }
    await ouvrirLien(lienEnvoi('email', { email: adresse }, mail.corps, mail.sujet)!);
    return Platform.OS === 'web' ? 'Joins le PDF au message : « Sur cet appareil » l’enregistre d’abord.' : undefined;
  };

  const aRegler = f.total > 0 && !f.payeLe;
  /** Client : indique son règlement (ou l'annule avec null). */
  const declarer = async (moyen: MoyenDeclare | null) => {
    await factures.declarerPayee(f.id, moyen);
    setMoyens(false);
    setF((x) => ({ ...x, declareeMoyen: moyen ?? undefined, declareePayeeLe: moyen ? new Date().toISOString() : undefined }));
    return moyen ? 'C’est noté : ton coach est prévenu.' : undefined;
  };
  /** Coach : confirme le règlement indiqué par le client. */
  const confirmer = async () => {
    await factures.confirmerPayee(f.id);
    setF((x) => ({ ...x, payeLe: new Date().toISOString().slice(0, 10), moyen: x.declareeMoyen ?? x.moyen }));
    return 'Paiement confirmé : la facture est notée payée.';
  };

  const versDocuments = async () => {
    if (!envoi) return;
    const pdf = await pdfFacture(f, style);
    const donnees = await pdf.bytes();
    await documents.creer(
      {
        nom: nomFichierFacture(f).replace(/\.pdf$/, ''),
        contactId: envoi.contactId,
        type: 'Facture',
        date: f.date,
      },
      {
        nom: nomFichierFacture(f),
        type: 'application/pdf',
        taille: donnees.byteLength,
        donnees: donnees.slice().buffer,
      },
    );
    return `Facture ajoutée aux documents de ${envoi.prenom || 'ce client'}.`;
  };

  return (
    <View style={{ gap: espace(1) }}>
      {!sansEntete && (
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: espace(3),
          flexWrap: 'wrap',
        }}
      >
        <View style={{ flex: 1, minWidth: 160 }}>
          <Texte style={{ fontWeight: '600' }}>
            {f.numero} · {f.objet}
          </Texte>
          <Texte doux style={{ fontSize: 13 }}>
            {dateFr(f.date)} · {f.total === 0 ? 'offert' : euros(f.total)}
            {f.total > 0 && !f.payeLe ? ' · à régler' : ''}
          </Texte>
        </View>
        {/* Android : enregistrer sur le téléphone (Téléchargements) ou partager ; ailleurs, le partage de l'iPhone
            propose déjà « Enregistrer dans Fichiers » et l'ordinateur ouvre la fenêtre d'impression. */}
        {!envoi && Platform.OS === 'android' && (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espace(2) }}>
            <Bouton
              variante="discret"
              libelle="Enregistrer le PDF"
              chargement={occupe === 'appareil'}
              onPress={() => agir('appareil', () => telechargerSurAppareil(f, style, setEnregistre))}
            />
            <Bouton variante="discret" libelle="Partager" chargement={occupe === 'pdf'} onPress={() => agir('pdf', () => ouvrirFacture(f, style))} />
          </View>
        )}
        {!envoi && Platform.OS !== 'android' && (
          <Bouton variante="discret" libelle="Télécharger le PDF" chargement={occupe === 'pdf'} onPress={() => agir('pdf', () => ouvrirFacture(f, style))} />
        )}
      </View>
      )}
      {envoi && (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espace(2) }}>
          <Bouton variante="discret" libelle={choix ? 'Télécharger ▴' : 'Télécharger ▾'} onPress={() => setChoix((c) => !c)} />
          {(Platform.OS !== 'web' || lienWhatsApp) && (
            <Bouton variante="discret" libelle="WhatsApp" chargement={occupe === 'whatsapp'} onPress={() => agir('whatsapp', envoyerWhatsApp)} />
          )}
          {adresse && <Bouton variante="discret" libelle="E-mail" chargement={occupe === 'email'} onPress={() => agir('email', envoyerEmail)} />}
        </View>
      )}
      {envoi && choix && (
        <View
          style={{
            flexDirection: 'row',
            flexWrap: 'wrap',
            gap: espace(2),
            paddingLeft: espace(2),
          }}
        >
          {/* Sur ordinateur, le PDF naît dans la fenêtre d'impression : il ne peut pas partir tout seul dans les documents. */}
          {Platform.OS !== 'web' && (
            <Bouton variante="secondaire" libelle="Dans ses documents" chargement={occupe === 'documents'} onPress={() => agir('documents', versDocuments)} />
          )}
          <Bouton
            variante="secondaire"
            libelle="Sur cet appareil"
            chargement={occupe === 'appareil'}
            onPress={() => agir('appareil', () => telechargerSurAppareil(f, style, setEnregistre))}
          />
        </View>
      )}
      {/* Client : « J'ai payé » sur une facture à régler ; le coach confirme ensuite. */}
      {!envoi && aRegler && !f.declareeMoyen && !moyens && (
        <View style={{ flexDirection: 'row' }}>
          <Bouton variante="secondaire" libelle="J’ai payé" onPress={() => setMoyens(true)} />
        </View>
      )}
      {!envoi && aRegler && !f.declareeMoyen && moyens && (
        <View style={{ gap: espace(1) }}>
          <Texte doux style={{ fontSize: 13 }}>
            Comment as-tu payé ?
          </Texte>
          <Puces>
            {MOYENS_DECLARES.map((m) => (
              <Puce key={m} libelle={m} onPress={() => !occupe && agir('paye', () => declarer(m))} />
            ))}
            <Puce libelle="Annuler" onPress={() => setMoyens(false)} />
          </Puces>
        </View>
      )}
      {!envoi && aRegler && f.declareeMoyen && (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: espace(2), flexWrap: 'wrap' }}>
          <Texte doux style={{ fontSize: 13, flexShrink: 1 }}>
            Payé par {f.declareeMoyen.toLowerCase()} · en attente de la confirmation de ton coach
          </Texte>
          <Bouton variante="discret" libelle="Annuler" chargement={occupe === 'paye'} onPress={() => agir('paye', () => declarer(null))} />
        </View>
      )}
      {/* Coach : le client a indiqué son règlement. */}
      {envoi && aRegler && f.declareeMoyen && (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: espace(2), flexWrap: 'wrap' }}>
          <Texte style={{ fontSize: 13, flexShrink: 1 }}>
            {envoi.prenom || 'Le client'} dit avoir payé par {f.declareeMoyen.toLowerCase()}
            {f.declareePayeeLe ? ` le ${dateFr(f.declareePayeeLe.slice(0, 10))}` : ''}.
          </Texte>
          <Bouton variante="secondaire" libelle="Confirmer le paiement" chargement={occupe === 'paye'} onPress={() => agir('paye', confirmer)} />
        </View>
      )}
      {retour && <Texte style={{ fontSize: 13, color: couleurs.vert }}>{retour}</Texte>}
      {enregistre && (
        <View style={{ flexDirection: 'row' }}>
          <Bouton
            variante="secondaire"
            libelle="Ouvrir la facture"
            chargement={occupe === 'ouvrir'}
            onPress={() => agir('ouvrir', () => ouvrirFichierEnregistre(enregistre))}
          />
        </View>
      )}
      {erreur && <Texte style={{ fontSize: 13, color: couleurs.rouge }}>{erreur}</Texte>}
    </View>
  );
}

/** Sur ordinateur, la facture passe par la fenêtre d'impression du navigateur. */
function AideWeb() {
  return Platform.OS === 'web' ? (
    <Texte doux style={{ fontSize: 13 }}>
      Dans la fenêtre qui s’ouvre, choisis « Enregistrer au format PDF » comme imprimante.
    </Texte>
  ) : null;
}

/**
 * Rubrique Paiements : la facture d'une ligne (l'ouvrir), ou la créer si la ligne est payée ou en attente et liée à un client.
 * Une séance seule (référence « seance:… ») se facture avec les autres séances du mois du client.
 */
export function BoutonFacture({
  facture,
  facturable,
  paiementId,
  reference,
  date,
  onCree,
  envoi,
  onOuvrirFiche,
}: {
  /** Client de la ligne : Télécharger, WhatsApp et E-mail, comme dans la fiche client. */
  envoi?: DestinataireFacture;
  /** Toucher une facture existante ouvre la fiche de la ligne (détail, dates, statut) au lieu du PDF. */
  onOuvrirFiche?: () => void;
  facture?: Facture;
  facturable: boolean;
  paiementId: string;
  reference?: string;
  date?: string;
  onCree: () => void;
}) {
  const seance = seanceDuMois(reference, date);
  const [occupe, setOccupe] = useState(false);
  const [erreur, setErreur] = useState<string>();
  const style = useCharger(() => factures.style(), 'factures-style');
  if (!facture && !facturable) return null;
  const agir = async () => {
    setErreur(undefined);
    setOccupe(true);
    try {
      if (facture && onOuvrirFiche) onOuvrirFiche();
      else if (facture) await ouvrirFacture(facture, style.donnee ?? {});
      else {
        if (seance) await factures.facturerMois(seance.clientId, seance.mois);
        else await factures.facturer(paiementId);
        onCree();
      }
    } catch (e) {
      setErreur(e instanceof Error ? e.message : 'Facture indisponible');
    } finally {
      setOccupe(false);
    }
  };
  return (
    <View style={{ gap: 2 }}>
      <Bouton variante="discret" libelle={facture ? `Facture ${facture.numero}${facture.payeLe || facture.total === 0 ? '' : ' · à régler'}` : seance ? 'Facturer le mois' : 'Créer la facture'} onPress={agir} chargement={occupe} />
      {erreur && <Texte style={{ fontSize: 12, color: couleurs.rouge }}>{erreur}</Texte>}
      {facture && envoi && <LigneFactureListe f={facture} style={style.donnee ?? {}} envoi={envoi} sansEntete />}
    </View>
  );
}

/**
 * En tête de la fiche d'une ligne de Paiements : sa facture (numéro, à régler ou réglée), le PDF et l'envoi.
 * Une facture pas encore réglée suit les corrections de la ligne une fois la fiche enregistrée.
 */
export function FactureDeLaFiche({ paiementId, envoi, modifie }: { paiementId: string; envoi?: DestinataireFacture; modifie: boolean }) {
  const liste = useCharger(() => factures.parPaiement(), `facture-fiche-${paiementId}`);
  const style = useCharger(() => factures.style(), 'factures-style');
  const [occupe, setOccupe] = useState(false);
  const [erreur, setErreur] = useState<string>();
  const f = liste.donnee?.get(paiementId);
  if (!f) return null;
  // Facture du mois des séances une par une : elle couvre plusieurs lignes et ne suit pas les corrections.
  const groupee = f.paiementId !== paiementId;
  const voir = async () => {
    setErreur(undefined);
    setOccupe(true);
    try {
      await ouvrirFacture(f, style.donnee ?? {});
    } catch (e) {
      setErreur(e instanceof Error ? e.message : 'PDF non créé');
    } finally {
      setOccupe(false);
    }
  };
  const aide = f.payeLe
    ? 'Facture réglée : elle garde son contenu, tes corrections ici ne la changent plus.'
    : groupee
      ? 'Facture du mois : elle regroupe plusieurs séances et ne suit pas les corrections de cette ligne.'
      : modifie
        ? 'Enregistre la fiche : la facture reprendra tes corrections, sous le même numéro.'
        : 'Corrige le détail, les dates ou le statut ci-dessous puis enregistre : la facture suit, sous le même numéro.';
  return (
    <View style={{ gap: espace(2), padding: espace(3), borderRadius: 12, borderWidth: 1, borderColor: couleurs.bordure, marginBottom: espace(4) }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: espace(3), flexWrap: 'wrap' }}>
        <View style={{ flex: 1, minWidth: 160 }}>
          <Texte style={{ fontWeight: '600' }}>
            Facture {f.numero} · {f.objet}
          </Texte>
          <Texte doux style={{ fontSize: 13 }}>
            {dateFr(f.date)} · {f.total === 0 ? 'offert' : euros(f.total)}
            {f.total > 0 ? (f.payeLe ? ` · réglée le ${dateFr(f.payeLe)}` : ' · à régler') : ''}
          </Texte>
        </View>
        <Bouton variante="discret" libelle="Voir le PDF" chargement={occupe} onPress={voir} />
      </View>
      {envoi && <LigneFactureListe f={f} style={style.donnee ?? {}} envoi={envoi} sansEntete />}
      <Texte doux style={{ fontSize: 13 }}>
        {aide}
      </Texte>
      {erreur && <Texte style={{ fontSize: 13, color: couleurs.rouge }}>{erreur}</Texte>}
    </View>
  );
}

/** « seance:<rdv>:<client> » du 2026-11-05 → le client et le mois 2026-11. */
function seanceDuMois(reference?: string, date?: string) {
  const m = reference?.match(/^seance:[^:]+:([0-9a-f-]{36})$/);
  return m && date ? { clientId: m[1], mois: date.slice(0, 7) } : undefined;
}

// ---------- Client : « Mes factures » ----------

export function MesFactures({ clientId }: { clientId: string }) {
  const liste = useCharger(() => factures.liste(clientId), `factures-${clientId}`);
  const style = useCharger(() => factures.style(), 'factures-style');
  if (!liste.donnee?.length && !liste.erreur) return null;
  return (
    <Carte>
      <SousTitre>Mes factures</SousTitre>
      {liste.erreur && <Erreur message={liste.erreur} onReessayer={liste.recharger} />}
      {liste.donnee?.map((f) => <LigneFactureListe key={f.id} f={f} style={style.donnee ?? {}} />)}
      <AideWeb />
    </Carte>
  );
}

// ---------- Coach : factures d'un client ----------

export function FacturesClient({ clientId, prenom, nom, envoi }: { clientId: string; prenom: string; nom: string; envoi?: DestinataireFacture }) {
  const liste = useCharger(() => factures.liste(clientId), `factures-${clientId}`);
  const num = useCharger(() => factures.numerotation(clientId), `factures-num-${clientId}`);
  const aFacturer = useCharger(() => factures.aFacturer(clientId), `factures-a-${clientId}`);
  const style = useCharger(() => factures.style(), 'factures-style');
  const [enCours, setEnCours] = useState<string>();
  const [erreur, setErreur] = useState<string>();

  async function facturer(p: PaiementAFacturer) {
    setEnCours(p.id);
    setErreur(undefined);
    try {
      if (p.mois) await factures.facturerMois(clientId, p.mois);
      else await factures.facturer(p.id);
      liste.recharger();
      num.recharger();
      aFacturer.recharger();
    } catch (e) {
      setErreur(e instanceof Error ? e.message : 'Facture non créée');
    } finally {
      setEnCours(undefined);
    }
  }

  return (
    <Carte>
      <SousTitre>Factures</SousTitre>
      <Texte doux style={{ fontSize: 13 }}>
        Chaque abonnement réglé (même offert), chaque pack payé et les séances de chaque mois reçoivent leur facture toute seule, à tes couleurs.
        Une facture pas encore payée part « à régler » : envoie-la comme demande de paiement. {prenom} la retrouve dans son compte.
      </Texte>
      {num.donnee && (
        <Numeroter
          key={`${num.donnee.prefixe}-${num.donnee.prochain}`}
          clientId={clientId}
          initial={num.donnee}
          prenom={prenom}
          nom={nom}
          onEnregistre={num.recharger}
        />
      )}
      {(liste.erreur || aFacturer.erreur) && <Erreur message={(liste.erreur || aFacturer.erreur)!} onReessayer={liste.recharger} />}
      {!liste.donnee && !liste.erreur && <Chargement />}
      {liste.donnee?.length === 0 && <Texte doux>Aucune facture pour le moment.</Texte>}
      {liste.donnee?.map((f) => <LigneFactureListe key={f.id} f={f} style={style.donnee ?? {}} envoi={envoi} />)}
      {!!liste.donnee?.length && Platform.OS !== 'web' && (
        <Texte doux style={{ fontSize: 12 }}>
          WhatsApp : la facture est jointe, tu choisis {prenom || 'le client'} dans la liste et tu colles le message déjà copié en légende.
        </Texte>
      )}
      {!!liste.donnee?.length && <AideWeb />}
      {(liste.donnee?.length ?? 0) > 1 && <BoutonToutesFactures clientId={clientId} nom={`${prenom} ${nom}`.trim()} />}
      {!!liste.donnee?.length && <BoutonsRecapAnnuel liste={liste.donnee} nom={`${prenom} ${nom}`.trim()} />}
      {!!aFacturer.donnee?.length && (
        <View style={{ gap: espace(2), marginTop: espace(2) }}>
          <Texte style={{ fontWeight: '600' }}>Sans facture pour le moment</Texte>
          {aFacturer.donnee.map((p) => (
            <View key={p.id} style={{ flexDirection: 'row', alignItems: 'center', gap: espace(3), flexWrap: 'wrap' }}>
              <Texte style={{ flex: 1, minWidth: 160 }}>
                {p.titre} · {euros(p.montant)}
                {p.date ? ` · ${dateFr(p.date)}` : ''}
                {p.enAttente ? ' · en attente' : ''}
              </Texte>
              <Bouton variante="discret" libelle="Créer la facture" chargement={enCours === p.id} onPress={() => facturer(p)} />
            </View>
          ))}
        </View>
      )}
      {erreur && <Texte style={{ fontSize: 14, color: couleurs.rouge }}>{erreur}</Texte>}
    </Carte>
  );
}

function Numeroter({
  clientId,
  initial,
  prenom,
  nom,
  onEnregistre,
}: {
  clientId: string;
  initial: Numerotation;
  prenom: string;
  nom: string;
  onEnregistre: () => void;
}) {
  const [prefixe, setPrefixe] = useState(initial.prefixe ?? '');
  const [prochain, setProchain] = useState(String(initial.prochain));
  const [nomFacture, setNomFacture] = useState(initial.nomFacture ?? '');
  const [message, setMessage] = useState<{ ok: boolean; texte: string }>();
  const [ouvert, setOuvert] = useState(false);
  const n = Number(prochain);
  const modifie = prefixe !== (initial.prefixe ?? '') || n !== initial.prochain || nomFacture !== (initial.nomFacture ?? '');

  async function enregistrer() {
    try {
      await factures.changerNumerotation(clientId, { prefixe, prochain: n, nomFacture });
      setMessage({ ok: true, texte: 'Numérotation enregistrée.' });
      setOuvert(false);
      onEnregistre();
    } catch (e) {
      setMessage({ ok: false, texte: e instanceof Error ? e.message : 'Non enregistré' });
    }
  }

  if (!ouvert)
    return (
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: espace(2), flexWrap: 'wrap' }}>
        <Texte style={{ fontSize: 14 }}>
          Prochaine facture : <Texte style={{ fontSize: 14, fontWeight: '600' }}>{prochainNumero(initial.prefixe, initial.prochain, prenom, nom)}</Texte>
          {initial.nomFacture ? ` · au nom de ${initial.nomFacture}` : ''}
        </Texte>
        <Pressable accessibilityRole="button" onPress={() => setOuvert(true)}>
          <Text style={{ fontFamily: polices.texteMoyen, fontSize: 13, color: couleurs.rouge }}>Modifier</Text>
        </Pressable>
        {message && <Texte style={{ fontSize: 13, color: message.ok ? couleurs.vert : couleurs.rouge }}>{message.texte}</Texte>}
      </View>
    );

  return (
    <View style={{ gap: espace(2) }}>
      <Texte doux style={{ fontSize: 13 }}>Reprends ta numérotation : les lettres de ce client et le numéro de sa prochaine facture.</Texte>
      <View style={{ flexDirection: 'row', gap: espace(3), flexWrap: 'wrap' }}>
        <View style={{ flex: 1, minWidth: 120 }}>
          <ChampTexte libelle="Lettres" valeur={prefixe} onChange={(v) => setPrefixe(nettoyerPrefixe(v))} placeholder="RT" />
        </View>
        <View style={{ flex: 1, minWidth: 120 }}>
          <ChampTexte libelle="Prochain numéro" type="nombre" valeur={prochain} onChange={(v) => setProchain(v.replace(/\D/g, ''))} />
        </View>
      </View>
      <ChampTexte
        libelle="Facturé à (facultatif)"
        valeur={nomFacture}
        onChange={setNomFacture}
        placeholder={`${prenom} ${nom}`.trim()}
        aide="Une société ou un parent, si ce n’est pas le client lui-même."
      />
      <Texte doux style={{ fontSize: 13 }}>
        Prochaine facture : {prochainNumero(prefixe || undefined, n || 1, prenom, nom)}
      </Texte>
      <View style={{ flexDirection: 'row', gap: espace(2) }}>
        <View style={{ flex: 1 }}>
          <Bouton variante="secondaire" libelle="Enregistrer" onPress={enregistrer} desactive={!n || !modifie} />
        </View>
        <View style={{ flex: 1 }}>
          <Bouton variante="discret" libelle="Annuler" onPress={() => setOuvert(false)} />
        </View>
      </View>
      {message && <Texte style={{ fontSize: 13, color: message.ok ? couleurs.vert : couleurs.rouge }}>{message.texte}</Texte>}
    </View>
  );
}

// ---------- Coach : en-tête des factures (Mon profil) ----------

/** Logo réduit à 600 px de large, en PNG pour garder la transparence. */
async function preparerLogo(): Promise<string | undefined> {
  const choix = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1 });
  const fichier = choix.canceled ? undefined : choix.assets[0];
  if (!fichier) return undefined;
  const largeur = Math.min(600, fichier.width);
  const rendu = await ImageManipulator.manipulate(fichier.uri).resize({ width: largeur }).renderAsync();
  const png = await rendu.saveAsync({ format: SaveFormat.PNG, base64: true });
  const valeur = `data:image/png;base64,${png.base64 ?? ''}`;
  if (valeur.length <= 400000) return valeur;
  const jpeg = await rendu.saveAsync({ format: SaveFormat.JPEG, compress: 0.7, base64: true });
  const v2 = `data:image/jpeg;base64,${jpeg.base64 ?? ''}`;
  if (v2.length <= 400000) return v2;
  throw new Error('Logo trop lourd : essaie une image plus simple.');
}

export function EnteteFactures() {
  const { donnee, erreur, recharger } = useCharger(() => factures.entete(), 'factures-entete');
  if (erreur) return <Erreur message={erreur} onReessayer={recharger} />;
  if (!donnee) return <Chargement />;
  return <FormulaireEntete initial={donnee} />;
}

function FormulaireEntete({ initial }: { initial: EnteteFacture }) {
  const [e, setE] = useState(initial);
  const [erreurs, setErreurs] = useState<string[]>([]);
  const [enCours, setEnCours] = useState(false);
  const [enregistre, setEnregistre] = useState(false);
  const modifier = (m: Partial<EnteteFacture>) => {
    setE({ ...e, ...m });
    setEnregistre(false);
  };

  async function choisirLogo() {
    setErreurs([]);
    try {
      const logo = await preparerLogo();
      if (logo) modifier({ logo });
    } catch (x) {
      setErreurs([x instanceof Error ? x.message : 'Image illisible']);
    }
  }

  async function enregistrer() {
    const liste = erreursEntete(e);
    setErreurs(liste);
    if (liste.length) return;
    setEnCours(true);
    try {
      await factures.enregistrerEntete(e);
      setEnregistre(true);
    } catch (x) {
      setErreurs([x instanceof Error ? x.message : 'Non enregistré']);
    } finally {
      setEnCours(false);
    }
  }

  const exemple: Facture = {
    id: 'apercu',
    numero: 'RT38',
    date: new Date().toISOString().slice(0, 10),
    objet: 'Abonnement Hybride complet',
    emetteur: { nom: e.nom || 'Ton nom', adresse: e.adresse, telephone: e.telephone, siret: e.siret.replace(/\s/g, ''), mentions: e.mentions },
    destinataire: { nom: 'Romain Tisseront', adresse: 'Route de Saint Bel\n69160 Tassin-la-Demi-Lune' },
    lignes: [
      { libelle: 'Abonnement Hybride complet', quantite: 1, prixUnitaire: 269, montant: 269 },
      { libelle: 'Remise · Merci d’être testeur', quantite: 1, prixUnitaire: -269, montant: -269 },
    ],
    total: 0,
    moyen: 'Stripe',
    payeLe: new Date().toISOString().slice(0, 10),
  };

  return (
    <View style={{ gap: espace(4), maxWidth: 560 }}>
      <Carte>
        <SousTitre>Mes factures</SousTitre>
        <Texte doux style={{ fontSize: 13 }}>
          Ces informations figurent en haut et en bas de chaque nouvelle facture. Une facture déjà émise ne change plus.
        </Texte>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: espace(4), flexWrap: 'wrap' }}>
          {e.logo ? (
            <Image source={{ uri: e.logo }} style={{ width: 140, height: 60 }} resizeMode="contain" accessibilityIgnoresInvertColors />
          ) : (
            <Texte doux>Pas de logo</Texte>
          )}
          <View style={{ gap: espace(2) }}>
            <Bouton variante="discret" libelle={e.logo ? 'Changer le logo' : 'Ajouter un logo'} onPress={choisirLogo} />
            {e.logo && <Bouton variante="discret" libelle="Retirer le logo" onPress={() => modifier({ logo: undefined })} />}
          </View>
        </View>
        <Texte style={{ fontWeight: '600' }}>Couleur</Texte>
        <View style={{ flexDirection: 'row', gap: espace(3), flexWrap: 'wrap', alignItems: 'center' }}>
          {COULEURS_FACTURE.map((c) => (
            <Pressable
              key={c}
              accessibilityRole="button"
              accessibilityLabel={`Couleur ${c}`}
              onPress={() => modifier({ couleur: c })}
              style={{
                width: 36,
                height: 36,
                borderRadius: 18,
                backgroundColor: c,
                borderWidth: 3,
                borderColor: e.couleur.toUpperCase() === c ? couleurs.noir : 'transparent',
              }}
            />
          ))}
          <View style={{ width: 130 }}>
            <ChampTexte libelle="Ou ta couleur" valeur={e.couleur} onChange={(couleur) => modifier({ couleur: couleur.trim() })} placeholder={couleurs.rougeMarque} />
          </View>
          {estCouleur(e.couleur) && <View style={{ width: 24, height: 24, borderRadius: 4, backgroundColor: e.couleur }} />}
        </View>
        <ChampTexte libelle="Nom sur la facture" valeur={e.nom} onChange={(nom) => modifier({ nom })} placeholder="SCHIETSE Sylvain" />
        <ChampTexte libelle="Adresse" valeur={e.adresse} onChange={(adresse) => modifier({ adresse })} multiligne placeholder={'N° et rue\nCode postal et ville'} />
        <ChampTexte libelle="Téléphone" valeur={e.telephone} onChange={(telephone) => modifier({ telephone })} />
        <ChampTexte libelle="SIRET" valeur={e.siret} onChange={(siret) => modifier({ siret })} type="nombre" />
        <ChampTexte
          libelle="Tarif de base d'une séance (€)"
          valeur={e.tarifBase}
          onChange={(tarifBase) => modifier({ tarifBase })}
          type="nombre"
          placeholder="60"
        />
        <Texte doux style={{ fontSize: 13 }}>Une séance moins chère apparaît au tarif de base, avec la remise en ligne séparée.</Texte>
        <ChampTexte libelle="IBAN (imprimé sur chaque facture)" valeur={e.iban} onChange={(iban) => modifier({ iban })} placeholder="FR76 3000 1007 9412 3456 7890 185" />
        <ChampTexte libelle="BIC (facultatif)" valeur={e.bic} onChange={(bic) => modifier({ bic })} placeholder="BNPAFRPP" />
        <ChampTexte libelle="Mentions en bas de facture" valeur={e.mentions} onChange={(mentions) => modifier({ mentions })} multiligne />
        {erreurs.length > 0 && <Erreur message={erreurs.join('\n')} />}
        <Bouton
          variante="discret"
          libelle="Voir un exemple"
          onPress={() => ouvrirFacture(exemple, { couleur: e.couleur, logo: e.logo, iban: e.iban, bic: e.bic }).catch((x) => setErreurs([x instanceof Error ? x.message : 'Aperçu impossible']))}
        />
        <Bouton libelle="Enregistrer" onPress={enregistrer} chargement={enCours} />
        {enregistre && <Texte style={{ fontSize: 14, color: couleurs.vert }}>Réglages enregistrés.</Texte>}
      </Carte>
    </View>
  );
}
