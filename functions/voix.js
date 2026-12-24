// Voix des messages sur la tablette (décidé avec Tanguy le 23/10) : chaque texte écrit par la famille est
// lu par une voix Google naturelle, créée UNE fois ici puis rejouée par la tablette autant qu'il faut.
//   Kore (femme, ou genre non renseigné) / Orus (homme), selon members/{auteur}.genre.
//   Fichier rangé par son contenu (voix + texte) dans le dossier de la famille (families/{fid}/voix/), effacé
//   avec elle : un rappel quotidien ou un même message ne se paie qu'une fois. Les annonces de prénom vont
//   dans voix-annonces/, communes à toutes les familles (lues par l'adresse à jeton, jamais listées).
//   Résultat écrit sur le document : voix = { url, texte, nom } ; la tablette le télécharge, sinon voix d'Android.
// Coût : Chirp 3 HD, 1 million de caractères gratuits par mois puis 30 $ le million (~0,09 $ par tablette
// et par mois à 50 messages de 60 caractères au-delà de la part gratuite).
const crypto = require('crypto');
const admin = require('firebase-admin');
const { BUCKET_STORAGE } = require('./base');
const economie = require('./economie');

const VOIX = { femme: 'fr-FR-Chirp3-HD-Kore', homme: 'fr-FR-Chirp3-HD-Orus' };
const MAX = 200; // caractères lus au plus (légende 60, message 160, rappel)

function nomVoix(genre) {
  return genre === 'homme' ? VOIX.homme : VOIX.femme;
}

// fid absent : dossier commun voix-annonces/ (annonces « Prénom vous écrit : », partagées entre familles).
function cheminFichier(fid, nom, texte) {
  const h = crypto.createHash('sha1').update(nom + '|' + texte).digest('hex');
  return fid ? `families/${fid}/voix/${h}.mp3` : `voix-annonces/${h}.mp3`;
}

// Seul endroit qui paie Google. En mode économie (economie.js, coupe-circuit des dépenses) : aucune nouvelle voix,
// la tablette lit avec la sienne ; les voix déjà créées restent servies (fichierVoix les retrouve avant d'arriver ici).
async function synthetiser(nom, texte) {
  if (await economie.enEconomie()) throw new economie.EnPause('Voix Google');
  const jeton = (await admin.credential.applicationDefault().getAccessToken()).access_token;
  const r = await fetch('https://texttospeech.googleapis.com/v1/text:synthesize', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + jeton, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      input: { text: texte },
      voice: { languageCode: 'fr-FR', name: nom },
      audioConfig: { audioEncoding: 'MP3' },
    }),
  });
  const j = await r.json();
  if (!r.ok) throw new Error('Synthèse vocale : ' + JSON.stringify(j).slice(0, 300));
  return Buffer.from(j.audioContent, 'base64');
}

// Adresse de téléchargement Firebase (jeton), lisible par la tablette sans compte de service.
function adresse(bucket, chemin, jeton) {
  return `https://firebasestorage.googleapis.com/v0/b/${bucket.name}/o/${encodeURIComponent(chemin)}?alt=media&token=${jeton}`;
}

// Fichier son du texte (créé si besoin) : { url, nom }.
async function fichierVoix(fid, texte, genre) {
  const nom = nomVoix(genre);
  // Bucket des familles (Europe), pas celui par défaut du projet (ancien, aux États-Unis).
  const bucket = admin.storage().bucket(BUCKET_STORAGE);
  const chemin = cheminFichier(fid, nom, texte);
  const fichier = bucket.file(chemin);
  const [existe] = await fichier.exists();
  if (existe) {
    const [meta] = await fichier.getMetadata();
    const jeton = meta.metadata && meta.metadata.firebaseStorageDownloadTokens;
    if (jeton) return { url: adresse(bucket, chemin, String(jeton).split(',')[0]), nom };
  }
  const jeton = crypto.randomUUID();
  await fichier.save(await synthetiser(nom, texte), {
    contentType: 'audio/mpeg',
    metadata: { metadata: { firebaseStorageDownloadTokens: jeton } },
  });
  return { url: adresse(bucket, chemin, jeton), nom };
}

// Emojis : Mamie les voit à l'écran, la voix ne les lit pas (Tanguy, 7/11) : pas de « cœur rouge » lu à voix
// haute, et des caractères en moins à payer. Pictogrammes, drapeaux, teintes de peau, liaisons et variantes.
const EMOJIS = /[\p{Extended_Pictographic}\u{1F1E6}-\u{1F1FF}\u{1F3FB}-\u{1F3FF}\u200D\uFE0F\u20E3]/gu;
function sansEmojis(t) {
  return t.replace(EMOJIS, ' ').replace(/\s+/g, ' ').trim();
}

// Texte à lire pour un document (envoi ou rappel), ou '' si rien (un message fait que d'emojis : rien à lire).
// Coupé par caractères entiers, jamais au milieu d'une lettre.
function texteDe(data, champ) {
  const t = typeof data[champ] === 'string' ? sansEmojis(data[champ]) : '';
  return Array.from(t).slice(0, MAX).join('');
}

// Annonce dite avant le message (« Julie vous écrit : »), fichier à part : créée une seule fois par
// prénom et par voix dans un dossier commun, puis réutilisée pour tous les messages et par toutes les
// familles qui ont le même prénom (demande de Tanguy, 23/10 : chaque gain compte).
function texteAnnonce(prenom) {
  const p = typeof prenom === 'string' ? prenom.trim().slice(0, 40) : '';
  return p ? `${p} vous écrit :` : '';
}

// Photo sans légende : la tablette affiche un petit mot choisi par l'id de l'envoi (motParDefaut de
// android/app/src/main/assets/tablette.js, à garder identique). Lu ici avec la voix du proche ; les 7 mots × 2
// voix sont rangés dans voix-annonces/, communs à toutes les familles (créés une seule fois).
const MOTS = ['Je pense fort à toi', 'Un petit coucou !', 'Gros bisous !', 'Une pensée pour toi',
  'Je t’embrasse fort', 'Plein de bisous !', 'Bonne journée !'];
function motParDefaut(id) {
  const s = String(id || '');
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 9973;
  return MOTS[h % MOTS.length];
}

// Ajoute (ou met à jour) data.voix sur le document si le texte a changé. db : base Firestore.
// Renvoie ce qui a été fait, en clair, pour le journal (« rien à lire », « déjà lu », « voix créée … »).
// annonce : prénom à annoncer avant le texte (messages et légendes), rien pour un rappel.
async function voixDocument(db, ref, data, champ, auteurUid, prenomAnnonce) {
  let texte = texteDe(data, champ);
  const motFixe = !texte && data.type === 'photo';
  if (motFixe) texte = motParDefaut(ref.id);
  if (!texte) return 'rien à lire';
  const annonce = texteAnnonce(prenomAnnonce);
  // Déjà lu (et chaque écriture de la fonction ou de la tablette « vu », « bisou » redéclenche) : rien à faire,
  // sans même relire la fiche de l'auteur.
  if (data.voix && data.voix.texte === texte && (data.voix.annonceTexte || '') === annonce) return 'déjà lu';
  let genre = '';
  if (auteurUid) {
    const m = await db.doc(`${ref.parent.parent.path}/members/${auteurUid}`).get();
    genre = (m.exists && m.get('genre')) || '';
  }
  const fid = ref.parent.parent.id;
  const v = await fichierVoix(motFixe ? null : fid, texte, genre);
  const voix = { url: v.url, texte, nom: v.nom };
  if (annonce) {
    voix.annonce = (await fichierVoix(null, annonce, genre)).url;
    voix.annonceTexte = annonce;
  }
  await ref.update({ voix });
  return `voix créée (${v.nom}${annonce ? ', avec annonce' : ''})`;
}

// « Bonjour Emma » de la tablette (écran de bienvenue, remise en main propre) dans la voix Google (Tanguy, 11/12 :
// « c'est une voix robotique »). Le texte doit être EXACTEMENT celui de bienvenue.js (showBonjour, « dire ») : la
// tablette ne joue le fichier que s'il dit ce qu'elle afficherait. Nom d'attente « Votre proche » (famille-preparee.js) :
// « Bienvenue sur Papote. » Fichier commun dans voix-annonces/ : un même prénom ne se paie qu'une fois.
const NOM_D_ATTENTE = 'Votre proche';
function texteBonjour(nom) {
  const n = typeof nom === 'string' ? nom.trim() : '';
  return (n && n !== NOM_D_ATTENTE ? `Bonjour ${n}. ` : 'Bienvenue sur Papote. ') + 'Votre famille vous souhaite la bienvenue.';
}
// Ajoute (ou met à jour) families/{fid}.voixBonjour = { url, texte } si le nom a changé. Renvoie ce qui a été fait.
// Carte d'anniversaire de la tablette, lue avec la voix Google (Tanguy, 11/12) : EXACTEMENT la phrase de tablette.js
// (montrerAnniversaire, deName), sinon la tablette garde sa propre voix. Fichier commun (même prénom, même fichier).
function texteAnniversaire(nom) {
  const n = typeof nom === 'string' ? nom.trim() : '';
  if (!n) return '';
  return "Aujourd'hui, c'est l'anniversaire " + (/^[aeiouyhàâäéèêëîïôöùûü]/i.test(n) ? "d'" : 'de ') + n + ' !';
}
async function voixAnniversaire(ref, data) {
  const texte = texteAnniversaire(data && data.name);
  if (!texte) return 'pas de prénom';
  if (data.voix && data.voix.texte === texte) return 'déjà fait';
  const v = await fichierVoix(null, sansEmojis(texte), 'femme');
  await ref.update({ voix: { url: v.url, texte } });
  return `voix de l'anniversaire créée (${v.nom})`;
}
async function voixBonjour(ref, data) {
  const texte = texteBonjour(data && data.name);
  if (Array.from(texte).length > MAX + 60) return 'nom trop long';
  if (data && data.voixBonjour && data.voixBonjour.texte === texte) return 'déjà fait';
  const v = await fichierVoix(null, texte, 'femme');
  await ref.update({ voixBonjour: { url: v.url, texte } });
  return `voix du Bonjour créée (${v.nom})`;
}

// Essai du son demandé par l'app famille (« Écouter » : volume de la voix et des appels) dans la voix Google (Tanguy,
// 11/12 : « pour appels ça utilise une voix robotique »). EXACTEMENT la phrase d'EssaiSon.java (PHRASE) : la tablette ne
// joue le fichier que pour ce texte, sinon sa propre voix. Fichier commun dans voix-annonces/ : payé une seule fois
// pour toutes les familles. Écrit sur la famille (families/{fid}.voixEssai = { url, texte }), comme voixBonjour.
const TEXTE_ESSAI = "Bonjour, vous m'entendez bien ?";
async function voixEssai(ref, data) {
  if (data && data.voixEssai && data.voixEssai.texte === TEXTE_ESSAI && data.voixEssai.url) return 'déjà fait';
  const v = await fichierVoix(null, TEXTE_ESSAI, 'femme');
  await ref.update({ voixEssai: { url: v.url, texte: TEXTE_ESSAI } });
  return `voix de l'essai du son créée (${v.nom})`;
}

module.exports = { TEXTE_ESSAI, voixEssai, texteAnniversaire, voixAnniversaire, texteBonjour, voixBonjour, sansEmojis, nomVoix, motParDefaut, MOTS, cheminFichier, texteDe, texteAnnonce, voixDocument, fichierVoix, VOIX, MAX };
