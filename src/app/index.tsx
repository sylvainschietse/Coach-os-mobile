import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { Eye, EyeOff } from '@/ui/icones';
import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { CLIENTS_DEMO, COACH_DEMO } from '@/data/demo';
import { useSession } from '@/data/session';
import { connexions, supabase, type Fournisseur } from '@/data/supabase';
import { verifierMotDePasse } from '@/domain/acces-client';
import { DefilementClavier } from '@/ui/clavier';
import { Bouton, Texte } from '@/ui/composants';
import { LienPolitique } from '@/ui/consentement';
import { couleurs, espace, nuit, polices } from '@/ui/theme';

/** Liens partagés (offre, questionnaire) : envoyés sous la forme « …/?offre=<id> » pour que la page réponde sans erreur
 * et que WhatsApp ou les SMS en affichent l'aperçu. On ouvre ensuite la vraie page. */
const ID_OFFRE = /^[\w-]{1,64}$/;
const LIEN_QUESTIONNAIRE = /^[\w-]{1,80}$/;

export default function Accueil() {
  const { profil, motDePasseProvisoire, sansDossier } = useSession();
  const { offre, questionnaire } = useLocalSearchParams<{ offre?: string; questionnaire?: string }>();
  if (typeof offre === 'string' && ID_OFFRE.test(offre)) return <Redirect href={{ pathname: '/offre/[id]', params: { id: offre } }} />;
  if (typeof questionnaire === 'string' && LIEN_QUESTIONNAIRE.test(questionnaire))
    return <Redirect href={{ pathname: '/questionnaire/[lien]', params: { lien: questionnaire } }} />;
  if (profil && motDePasseProvisoire) return <Cadre><NouveauMotDePasse /></Cadre>;
  if (!profil && sansDossier) return <Cadre><SansDossier /></Cadre>;
  if (profil?.role === 'client') return <Redirect href="/client" />;
  if (profil?.role === 'coach') return <Redirect href="/coach" />;

  return <Cadre>{supabase ? <Connexion /> : <ChoixDemo />}</Cadre>;
}

function Cadre({ children }: { children: ReactNode }) {
  return (
    <SafeAreaView style={styles.fond}>
      {/* Défile quand le clavier sort : le champ en cours de saisie reste visible au-dessus. */}
      <DefilementClavier contentContainerStyle={styles.contenu}>
        <View style={{ gap: espace(1) }}>
          <Text style={styles.marque}>
            COACH<Text style={{ color: couleurs.rouge }}>GO</Text>
          </Text>
          <Texte style={{ color: nuit.texteTertiaire }}>Ton programme, ta séance, ta progression.</Texte>
        </View>
        <View style={{ gap: espace(4) }}>
          {children}
          <View style={{ alignItems: 'center' }}>
            <LienPolitique clair />
          </View>
        </View>
      </DefilementClavier>
    </SafeAreaView>
  );
}

/** U01 : connecté, mais aucun dossier relié à ce compte. « Actualiser mon accès » montre la vérification puis son résultat. */
function SansDossier() {
  const { email, actualiser, deconnecter } = useSession();
  const [verification, setVerification] = useState(false);
  const [resultat, setResultat] = useState<string | null>(null);

  async function verifier() {
    setVerification(true);
    setResultat(null);
    try {
      await actualiser();
      // Si le dossier est trouvé, l'accueil redirige ; sinon on le dit, avec l'heure, pour qu'aucun clic ne paraisse muet.
      const heure = new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
      setResultat(`Vérifié à ${heure} : toujours aucun dossier relié à cette adresse. Demande à ton coach de vérifier l’e-mail inscrit sur ta fiche.`);
    } catch {
      setResultat('La vérification n’a pas abouti. Vérifie ta connexion et réessaie.');
    } finally {
      setVerification(false);
    }
  }

  return (
    <View style={{ gap: espace(3) }}>
      <Text style={styles.libelle}>Bienvenue dans CoachGo</Text>
      <Texte style={{ color: nuit.texteTertiaire }}>
        Ton accès n’est pas encore relié à ton dossier. Vérifie que tu utilises l’adresse e-mail communiquée à ton coach.
      </Texte>
      {email && <Texte style={{ color: couleurs.blanc }}>{email}</Texte>}
      <Bouton libelle={verification ? 'Vérification…' : 'Actualiser mon accès'} onPress={verifier} chargement={verification} />
      {resultat && (
        <Text style={styles.resultat} accessibilityLiveRegion="polite" role="status">
          {resultat}
        </Text>
      )}
      <Bouton variante="contour" libelle="Se déconnecter" onPress={deconnecter} />
    </View>
  );
}

/** Première connexion d'un client (mot de passe provisoire du coach) ou lien « mot de passe oublié » : il choisit le sien. */
function NouveauMotDePasse() {
  const { changerMotDePasse, deconnecter } = useSession();
  const [motDePasse, setMotDePasse] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [erreur, setErreur] = useState<string | null>(null);
  const [envoi, setEnvoi] = useState(false);

  async function valider() {
    const probleme = verifierMotDePasse(motDePasse, confirmation);
    if (probleme) return setErreur(probleme);
    setEnvoi(true);
    setErreur(await changerMotDePasse(motDePasse));
    setEnvoi(false);
  }

  return (
    <View style={{ gap: espace(3) }}>
      <Text style={styles.libelle}>Choisis ton mot de passe</Text>
      <Texte style={{ color: nuit.texteTertiaire }}>Choisis un mot de passe à toi, que toi seul connaîtras.</Texte>
      <ChampMotDePasse placeholder="Nouveau mot de passe (8 caractères ou plus)" nouveau valeur={motDePasse} onChange={setMotDePasse} />
      <ChampMotDePasse placeholder="Le même, une seconde fois" nouveau valeur={confirmation} onChange={setConfirmation} onValider={valider} />
      {erreur && <Texte style={{ color: nuit.erreur }}>{erreur}</Texte>}
      <Bouton libelle="Enregistrer" onPress={valider} chargement={envoi} desactive={!motDePasse || !confirmation} />
      <Bouton variante="contour" libelle="Se déconnecter" onPress={deconnecter} />
    </View>
  );
}

/** Mot de passe masqué, avec un œil pour l'afficher le temps de vérifier ce qu'on a tapé. */
function ChampMotDePasse({ placeholder, nouveau, valeur, onChange, onValider }: { placeholder: string; nouveau?: boolean; valeur: string; onChange: (v: string) => void; onValider?: () => void }) {
  const [visible, setVisible] = useState(false);
  const Icone = visible ? EyeOff : Eye;
  return (
    <View style={{ justifyContent: 'center' }}>
      <TextInput
        style={[styles.saisie, { paddingRight: 52 }]}
        placeholder={placeholder}
        placeholderTextColor="#8A8A92"
        secureTextEntry={!visible}
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete={nouveau ? 'new-password' : 'password'}
        value={valeur}
        onChangeText={onChange}
        onSubmitEditing={onValider}
      />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={visible ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
        onPress={() => setVisible((v) => !v)}
        hitSlop={8}
        style={{ position: 'absolute', right: 6, padding: 10 }}
      >
        <Icone size={20} color={nuit.texteTertiaire} />
      </Pressable>
    </View>
  );
}

function ChoixDemo() {
  const { choisirProfilDemo } = useSession();
  return (
    <View style={{ gap: espace(3) }}>
      <Text style={styles.libelle}>Démonstration · données fictives</Text>
      {CLIENTS_DEMO.map((c) => (
        <Bouton
          key={c.id}
          libelle={`Je suis ${c.prenom}, client`}
          onPress={() => choisirProfilDemo({ role: 'client', clientId: c.id, prenom: c.prenom })}
        />
      ))}
      <Bouton
        variante="secondaire"
        libelle={`Je suis ${COACH_DEMO.nom}, coach`}
        onPress={() => choisirProfilDemo({ role: 'coach', coachId: COACH_DEMO.id, nom: COACH_DEMO.nom })}
      />
      <Bouton
        variante="contour"
        libelle="Je suis un futur client : questionnaire d’accueil"
        onPress={() => router.push({ pathname: '/questionnaire/[lien]', params: { lien: 'sylvain' } })}
      />
    </View>
  );
}

const LIBELLES: Record<Fournisseur, string> = {
  google: 'Continuer avec Google',
  azure: 'Continuer avec Microsoft',
  apple: 'Continuer avec Apple',
};

/** « Mot de passe oublié » : un lien part par e-mail ; en l'ouvrant, l'appli demande un nouveau mot de passe. */
function MotDePasseOublie({ emailSaisi, onRetour }: { emailSaisi: string; onRetour: () => void }) {
  const { envoyerLienMotDePasse } = useSession();
  const [email, setEmail] = useState(emailSaisi);
  const [erreur, setErreur] = useState<string | null>(null);
  const [envoye, setEnvoye] = useState<string | null>(null);
  const [envoi, setEnvoi] = useState(false);

  async function envoyer() {
    setErreur(null);
    setEnvoi(true);
    const probleme = await envoyerLienMotDePasse(email);
    setEnvoi(false);
    if (probleme) return setErreur(probleme);
    setEnvoye(email.trim());
  }

  return (
    <View style={{ gap: espace(3) }}>
      <Text style={styles.libelle}>Mot de passe oublié</Text>
      {envoye ? (
        <>
          <Texte style={{ color: couleurs.blanc }}>
            Si un compte existe avec {envoye}, un e-mail vient de partir. Ouvre-le sur ce téléphone et appuie sur le lien : l’appli te demandera ton nouveau mot de passe.
          </Texte>
          <Texte style={{ color: nuit.texteTertiaire }}>Rien reçu dans quelques minutes ? Regarde dans les indésirables, ou demande à ton coach de te renvoyer un accès.</Texte>
          <Bouton variante="contour" libelle="Renvoyer l’e-mail" onPress={envoyer} chargement={envoi} />
        </>
      ) : (
        <>
          <Texte style={{ color: nuit.texteTertiaire }}>Indique l’e-mail de ton compte : tu vas recevoir un lien pour choisir un nouveau mot de passe.</Texte>
          <TextInput
            style={styles.saisie}
            placeholder="E-mail"
            placeholderTextColor="#8A8A92"
            autoCapitalize="none"
            autoComplete="email"
            keyboardType="email-address"
            value={email}
            onChangeText={setEmail}
            onSubmitEditing={envoyer}
          />
          <Bouton libelle="Recevoir le lien" onPress={envoyer} chargement={envoi} desactive={!email.trim()} />
        </>
      )}
      {erreur && <Texte style={{ color: nuit.erreur }}>{erreur}</Texte>}
      <Bouton variante="contour" libelle="Retour à la connexion" onPress={onRetour} />
    </View>
  );
}

function Connexion() {
  const { connecter, connecterAvec, inscrire } = useSession();
  const [mode, setMode] = useState<'connexion' | 'inscription' | 'oubli'>('connexion');
  const [email, setEmail] = useState('');
  const [motDePasse, setMotDePasse] = useState('');
  const [erreur, setErreur] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [envoi, setEnvoi] = useState(false);

  async function valider() {
    setErreur(null);
    setInfo(null);
    if (mode === 'inscription') {
      const probleme = verifierMotDePasse(motDePasse, motDePasse);
      if (probleme) return setErreur(probleme);
      setEnvoi(true);
      const r = await inscrire(email, motDePasse);
      setEnvoi(false);
      if (r.erreur) return setErreur(r.erreur);
      if (r.aConfirmer) setInfo(`Un e-mail de confirmation est parti à ${email.trim()}. Ouvre le lien qu’il contient, puis connecte-toi.`);
      return;
    }
    setEnvoi(true);
    setErreur(await connecter(email, motDePasse));
    setEnvoi(false);
  }

  async function avec(f: Fournisseur) {
    setErreur(null);
    setErreur(await connecterAvec(f));
  }

  if (mode === 'oubli') return <MotDePasseOublie emailSaisi={email} onRetour={() => setMode('connexion')} />;

  return (
    <View style={{ gap: espace(3) }}>
      {connexions.fournisseurs.map((f) => (
        <Bouton key={f} variante="contour" libelle={LIBELLES[f]} onPress={() => avec(f)} />
      ))}
      {connexions.fournisseurs.length > 0 && <Text style={[styles.libelle, { textAlign: 'center' }]}>ou avec ton e-mail</Text>}
      <TextInput
        style={styles.saisie}
        placeholder="E-mail"
        placeholderTextColor="#8A8A92"
        autoCapitalize="none"
        autoComplete="email"
        keyboardType="email-address"
        value={email}
        onChangeText={setEmail}
      />
      <ChampMotDePasse
        placeholder={mode === 'inscription' ? 'Choisis un mot de passe (8 caractères ou plus)' : 'Mot de passe'}
        nouveau={mode === 'inscription'}
        valeur={motDePasse}
        onChange={setMotDePasse}
        onValider={valider}
      />
      {mode === 'connexion' && (
        <Pressable
          accessibilityRole="button"
          hitSlop={8}
          onPress={() => {
            setErreur(null);
            setInfo(null);
            setMode('oubli');
          }}
          style={{ alignSelf: 'flex-end' }}
        >
          <Text style={styles.lien}>Mot de passe oublié ?</Text>
        </Pressable>
      )}
      {erreur && <Texte style={{ color: nuit.erreur }}>{erreur}</Texte>}
      {info && <Texte style={{ color: nuit.texteTertiaire }}>{info}</Texte>}
      <Bouton
        libelle={mode === 'inscription' ? 'Créer mon compte' : 'Se connecter'}
        onPress={valider}
        chargement={envoi}
        desactive={!email || !motDePasse}
      />
      {connexions.inscription && (
        <Bouton
          variante="contour"
          libelle={mode === 'inscription' ? 'J’ai déjà un compte' : 'Première fois ? Crée ton compte'}
          onPress={() => {
            setMode(mode === 'inscription' ? 'connexion' : 'inscription');
            setErreur(null);
            setInfo(null);
          }}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  lien: { fontFamily: polices.texteMoyen, color: couleurs.blanc, fontSize: 14, textDecorationLine: 'underline' },
  resultat: { fontFamily: polices.texte, fontSize: 15, lineHeight: 21, color: nuit.texteTertiaire },
  fond: { flex: 1, backgroundColor: couleurs.noir },
  contenu: { flexGrow: 1, justifyContent: 'space-between', padding: espace(6), paddingTop: espace(20), width: '100%', maxWidth: 480, alignSelf: 'center' },
  marque: { fontFamily: polices.titre, fontSize: 64, color: couleurs.blanc, letterSpacing: 1 },
  libelle: { fontFamily: polices.texteMoyen, color: '#8A8A92', fontSize: 13, textTransform: 'uppercase', letterSpacing: 1 },
  saisie: {
    backgroundColor: '#1C1C20',
    color: couleurs.blanc,
    borderRadius: 12,
    paddingHorizontal: espace(4),
    paddingVertical: espace(3.5),
    fontFamily: polices.texte,
    fontSize: 16,
  },
});
