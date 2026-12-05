// App famille : envoyer photos, vidéos et messages vers la tablette.
import { suivreSelecteur, libererCameras } from '../boite-noire.js';
import { auth } from '../firebase.js';
import { habillerLesListes } from '../listes.js';
import { filmerOuvert } from '../filmer.js';
import { session, currentCall, callStarting } from './etat.js';

habillerLesListes();

const $ = (id) => document.getElementById(id);
// Action lancée sans que le bouton l'attende : si elle échoue sans message prévu, le filet de retour.js le dit quand même.
const sansAttendre = (bouton, promesse) => { Promise.resolve(promesse).catch((err) => window.__papoteEchec?.(bouton, err)); };

// Ouvre le sélecteur de photos ou de vidéos du téléphone, pendant le toucher (sinon l'iPhone ne l'ouvre pas), et note
// dans la boîte noire s'il ne s'est rien passé ensuite (boite-noire.js).
function ouvrirSelecteur(id) {
  const input = $(id);
  // Appareil photo du téléphone : l'iPhone ne prête pas la caméra à deux endroits à la fois. Hors appel, ce que la
  // page tient encore ouvert est fermé d'abord, sinon l'appareil photo s'ouvre sur un écran noir (vrai iPhone, 03/12).
  if (input.hasAttribute('capture') && !currentCall && !callStarting && !filmerOuvert()) libererCameras();
  suivreSelecteur(input);
  input.click();
}
// Fichiers choisis : le champ n'est vidé (pour pouvoir rechoisir le même fichier) qu'APRÈS leur lecture. Sur iPhone,
// la photo choisie est une copie provisoire faite par Safari pour ce champ : le vider avant d'avoir fini de la lire
// pouvait la rendre illisible (nuit du 02/12).
async function avecFichiers(e, lire) {
  const input = e.target;
  const fichiers = Array.from(input.files || []);
  try { await lire(fichiers); } finally { input.value = ''; }
}

// Adresse publique de l'app pour les liens et QR codes partagés (la version test garde la sienne).
const APP_URL = /--|localhost/.test(location.hostname) ? location.origin : 'https://app.mapapote.fr';
// Réglages « Modifier / Enregistrer » : { fill, save } par carte (voir plus bas).
const SETTINGS = {};
const MAX_IMAGE_CHARS = 900_000; // un document Firestore est limité à 1 Mo

// Bulle d'aide (mapapote.fr/chat-support.js et chat-declaration.js, chargées dans cette page) : le serveur du chat
// vérifie qui écrit et dans quelle famille (fiche de la famille en lecture seule, demande guidée avec photos).
window.papoteJeton = () => (auth.currentUser ? auth.currentUser.getIdToken() : Promise.resolve(null));
window.papoteFamille = () => (session && session.fid) || null;

const VIEWS = ['view-moi', 'view-sans-abo', 'view-invite', 'view-abonnement', 'view-profile', 'loading', 'view-login', 'view-code', 'view-link-email', 'view-invited', 'view-pending', 'view-join', 'view-home', 'view-photos', 'view-videos', 'view-messages', 'view-agenda', 'view-settings', 'view-notifs', 'view-support'];


export { $, sansAttendre, ouvrirSelecteur, avecFichiers, APP_URL, SETTINGS, MAX_IMAGE_CHARS, VIEWS };
