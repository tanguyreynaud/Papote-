// famille.js, chapitre 14 : Support
import { db, doc, updateDoc, writeBatch } from '../firebase.js';
import { askConfirm, notice, choisirPhoto, deOuD } from '../ui.js';
import { $, ouvrirSelecteur, avecFichiers } from './00-debut.js';
import { badgeDu, toast } from './01-invitations-de-l-accueil-une.js';
import { ouvrirReglages, amFamilyAdmin } from './04-besoin-d-aide-l-assistant.js';
import { loadImage, ouvrirAppareilVerifie } from './10-ajouter-une-photo-ou-une.js';
import {
  recolorerBarres, etatReglage, etatsOuverture, closeSetting, SANS_VISAGE, rememberVisage, bumpFamilyRev, lierAvatar,
} from './liens.js';
import { session, myFace, fixerMyFace, tabletMembers } from './etat.js';

lierAvatar(avatar);

// ---------- Support ----------

// Le chat d'aide « Une question ? » n'apparaît que sur la page Support (voir famille.css).

// ---------- Photo de profil ----------
// Petite photo carrée gardée dans la fiche du membre : la tablette l'affiche à côté des envois et des appels.


function avatar(src) {
  const img = document.createElement('img');
  img.className = 'avatar';
  img.src = src;
  img.alt = '';
  return img;
}

function renderFace() {
  $('face-img').hidden = !myFace;
  $('face-empty').hidden = !!myFace;
  $('face-changer-texte').textContent = myFace ? 'Changer ma photo' : 'Ajouter ma photo';
  $('face-remove').hidden = !myFace;
  if (myFace) $('face-img').src = myFace;
  badgeDu('face-nudge', !myFace);
}

// La tablette ne relit les proches que si families/{fid}.rev change : sans ça, photo, prénom et genre changés n'y
// arrivaient qu'au prochain envoi ou 6 h plus tard (audit 17/11, V3).
async function saveFace(face) {
  await updateDoc(doc(db, 'families', session.fid, 'members', session.uid), { face });
  bumpFamilyRev();
}

// Carré de 640 px pris au centre, sans déformer le visage (JPEG en data URL) : net en grand sur l'écran
// d'appel de la tablette. Qualité baissée si besoin pour rester sous 190 000 caractères (règle : 200 000),
// soit ~80 Ko par fiche en pratique (photos de test), lue une fois puis gardée par l’écouteur.
const VISAGE_COTE = 640;
const VISAGE_MAX = 190000;
async function visageCarre(file) {
  const img = await loadImage(file);
  const side = Math.min(img.naturalWidth, img.naturalHeight);
  const cote = Math.min(VISAGE_COTE, side);
  const canvas = document.createElement('canvas');
  canvas.width = cote;
  canvas.height = cote;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, cote, cote);
  let url = '';
  for (const q of [0.85, 0.75, 0.65, 0.5]) {
    url = canvas.toDataURL('image/jpeg', q);
    if (url.length <= VISAGE_MAX) return url;
  }
  // Photo très chargée : on repasse en 320 px, toujours sous la limite.
  const petit = document.createElement('canvas');
  petit.width = 320;
  petit.height = 320;
  petit.getContext('2d').drawImage(canvas, 0, 0, 320, 320);
  return petit.toDataURL('image/jpeg', 0.8);
}

function onFaceChosen(e) { return avecFichiers(e, ([file]) => faceChoisie(file)); }
async function faceChoisie(file) {
  if (!file) return;
  try {
    fixerMyFace(await visageCarre(file));
    renderFace();
    await saveFace(myFace);
    rememberVisage(myFace);
    toast('Photo enregistrée');
    apresPhoto('my-name-card');
  } catch (err) {
    console.error(err);
    notice("La photo n'a pas pu être enregistrée. Vérifiez la connexion.");
  }
}

// Photo de la personne qui a la tablette : écrite sur ses fiches (role 'tablette') par un responsable.
function renderTabletFace() {
  const face = tabletMembers.map((m) => m.face).find(Boolean) || null;
  $('tablet-face-card').hidden = !amFamilyAdmin() || !tabletMembers.length;
  $('tface-img').hidden = !face;
  if (face) $('tface-img').src = face;
  $('tface-empty').hidden = !!face;
  $('tface-changer-texte').textContent = face ? 'Changer la photo' : 'Ajouter une photo';
  $('tface-remove').hidden = !face;
}

async function saveTabletFace(face) {
  const batch = writeBatch(db);
  tabletMembers.forEach((m) => batch.update(doc(db, 'families', session.fid, 'members', m.id), { face }));
  await batch.commit();
}

// Photo enregistrée ou retirée (Tanguy, 23/11) : la fiche se referme et montre la nouvelle photo, sauf si le reste
// du formulaire (nom, prénom…) a été changé sans être enregistré ; la barre du haut reprend sa couleur crème
// (Chrome en appli Android la laissait noire au retour de l'appareil photo ou de la galerie).
function apresPhoto(carte) {
  const card = $(carte);
  if (card?.classList.contains('editing') && (!etatsOuverture.has(card) || etatsOuverture.get(card) === etatReglage(card))) closeSetting(card);
  setTimeout(recolorerBarres, 300);
}

function onTabletFaceChosen(e) { return avecFichiers(e, ([file]) => faceTabletteChoisie(file)); }
async function faceTabletteChoisie(file) {
  if (!file) return;
  try {
    await saveTabletFace(await visageCarre(file));
    toast('Photo enregistrée');
    apresPhoto('family-name-card');
  } catch (err) {
    console.error(err);
    notice("La photo n'a pas pu être enregistrée. Vérifiez la connexion.");
  }
}

// Changer une photo (Tanguy, 23/11) : « Changer la photo » ouvre la fenêtre Appareil photo / Galerie ; « Retirer » est
// un bouton à côté. La fenêtre se ferme dans le même toucher qui ouvre l'appareil photo ou la galerie (sinon le
// navigateur refuse de les ouvrir).
async function menuPhoto(titre, prefixe) {
  const choix = await choisirPhoto(titre);
  if (choix === 'gallery') ouvrirSelecteur(`in-${prefixe}-gallery`);
  // Vérifié avant d'ouvrir, comme « Envoyer une photo » (04/12).
  else if (choix === 'camera') await ouvrirAppareilVerifie({ id: `in-${prefixe}-camera`, usage: 'photo' });
}
const photoTablette = () => tabletMembers.map((m) => m.face).find(Boolean) || null;
const menuPhotoTablette = () => menuPhoto(`Photo ${deOuD(session.family.name)}${session.family.name}`, 'tface');
$('tface-remove').addEventListener('click', async () => {
  if (await askConfirm(`Retirer la photo ${deOuD(session.family.name)}${session.family.name} ?`, 'Retirer')) retirerPhotoTablette();
});
$('tface-changer').addEventListener('click', menuPhotoTablette);
// La photo touchée : la carte s'ouvre (« Modifier ») ; déjà ouverte, le même menu (audit des touchers, 17/11).
['tface-img', 'tface-empty'].forEach((id) => $(id).addEventListener('click', () => { if ($('family-name-card').classList.contains('editing')) menuPhotoTablette(); }));
$('in-tface-camera').addEventListener('change', onTabletFaceChosen);
$('in-tface-gallery').addEventListener('change', onTabletFaceChosen);
async function retirerPhotoTablette() {
  try {
    await saveTabletFace(null);
    toast('Photo retirée');
    apresPhoto('family-name-card');
  } catch (err) { console.error(err); notice("La photo n'a pas pu être retirée."); }
}

const menuMaPhoto = () => menuPhoto('Ma photo', 'face');
$('face-remove').addEventListener('click', async () => {
  if (await askConfirm('Retirer votre photo ?', 'Retirer')) retirerMaPhoto();
});
$('face-changer').addEventListener('click', menuMaPhoto);
['face-img', 'face-empty'].forEach((id) => $(id).addEventListener('click', () => { if ($('my-name-card').classList.contains('editing')) menuMaPhoto(); }));
$('in-face-camera').addEventListener('change', onFaceChosen);
$('in-face-gallery').addEventListener('change', onFaceChosen);
async function retirerMaPhoto() {
  fixerMyFace(null);
  renderFace();
  rememberVisage(SANS_VISAGE);
  try {
    await saveFace(null);
    toast('Photo retirée');
    apresPhoto('my-name-card');
  } catch (err) {
    console.error(err);
    notice("La photo n'a pas pu être retirée. Vérifiez la connexion.");
  }
}
// Le Profil s'ouvre sous le doigt : le 2e appui d'un double appui n'y touche rien (sinon « Galerie » s'ouvrait).
$('face-nudge').addEventListener('click', () => {
  document.documentElement.classList.add('sans-appui');
  setTimeout(() => document.documentElement.classList.remove('sans-appui'), 400);
  ouvrirReglages('profil');
});


export { avatar, renderFace, saveFace, visageCarre, renderTabletFace };
