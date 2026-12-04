// gestion.js, chapitre 3 : Pièces jointes
import { prevenir } from '../dialogue.js';
import { appeler, messageErreur } from '../gestion-api.js';
import { h } from './01-mise-en-forme.js';

// ---------- Pièces jointes ----------

const MAX_PIECE = 6 * 1024 * 1024;

function lireFichier(fichier) {
  return new Promise((ok, ko) => {
    const r = new FileReader();
    r.onload = () => ok(String(r.result).split(',')[1]);
    r.onerror = () => ko(r.error);
    r.readAsDataURL(fichier);
  });
}

// Photo de téléphone trop lourde : réduite à 2000 px en JPEG.
async function alleger(fichier) {
  if (!/^image\/(jpeg|png|webp)$/.test(fichier.type) || fichier.size < 2 * 1024 * 1024) return fichier;
  try {
    const image = await createImageBitmap(fichier);
    const k = Math.min(1, 2000 / Math.max(image.width, image.height));
    const canvas = h('canvas', { width: Math.round(image.width * k), height: Math.round(image.height * k) });
    canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise((ok) => canvas.toBlob(ok, 'image/jpeg', 0.85));
    return blob ? new File([blob], fichier.name.replace(/\.\w+$/, '.jpg'), { type: 'image/jpeg' }) : fichier;
  } catch (e) {
    return fichier;
  }
}

async function envoyerPieces(collection, id, fichiers, genre) {
  for (const brut of fichiers) {
    const fichier = await alleger(brut);
    if (fichier.size > MAX_PIECE) throw new Error(`${fichier.name} dépasse 6 Mo.`);
    await appeler('gestionPiece', {
      action: 'ajouter', collection, id, nom: fichier.name, type: fichier.type, contenu: await lireFichier(fichier), ...(genre ? { genre } : {}),
    });
  }
}

async function ouvrirPiece(piece) {
  // Fenêtre ouverte tout de suite, sinon le navigateur la bloque après l'attente.
  const fenetre = window.open('', '_blank');
  try {
    const { contenu, type } = await appeler('gestionPiece', { action: 'lire', chemin: piece.chemin });
    const octets = Uint8Array.from(atob(contenu), (c) => c.charCodeAt(0));
    const url = URL.createObjectURL(new Blob([octets], { type }));
    if (fenetre) fenetre.location = url;
    else h('a', { href: url, download: piece.nom }).click();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  } catch (e) {
    if (fenetre) fenetre.close();
    prevenir(messageErreur(e));
  }
}

const GENRES_PIECE = { photo: 'Photo', garantie: 'Bon de garantie', facture: 'Facture d\'achat', autre: 'Autre document' };

// Choix du type de fichier avant de le prendre : null si annulé.
function choisirGenre() {
  return new Promise((resoudre) => {
    const d = h('dialog', { class: 'dialogue-papote' });
    const fin = (v) => { d.close(); d.remove(); resoudre(v); };
    d.append(h('p', {}, 'Quel fichier ajoutez-vous ?'),
      h('div', { class: 'actions choix-genre' }, ...Object.entries(GENRES_PIECE).map(([k, v]) =>
        h('button', { type: 'button', class: 'secondary', onclick: () => fin(k) }, v))),
      h('div', { class: 'actions' }, h('button', { type: 'button', class: 'secondary', onclick: () => fin(null) }, 'Annuler')));
    d.addEventListener('cancel', (e) => { e.preventDefault(); fin(null); });
    document.body.append(d);
    d.showModal();
  });
}

// Fenêtre de choix de fichiers (PDF ou photo) : liste vide si rien n'est choisi.
function prendreFichiers(genre) {
  return new Promise((resoudre) => {
    const champ = h('input', { type: 'file', accept: genre === 'photo' ? 'image/*' : 'application/pdf,image/*', multiple: true, hidden: true });
    champ.addEventListener('change', () => { resoudre([...champ.files]); champ.remove(); });
    champ.addEventListener('cancel', () => { resoudre([]); champ.remove(); });
    document.body.append(champ);
    champ.click();
  });
}

function lienPiece(piece) {
  return h('button', { type: 'button', class: 'piece', title: piece.nom, onclick: (e) => { e.stopPropagation(); return ouvrirPiece(piece); } },
    h('span', { class: 'piece-icone', 'aria-hidden': 'true' }, '📎'), h('span', { class: 'piece-nom' }, piece.nom));
}


export { MAX_PIECE, lireFichier, alleger, envoyerPieces, GENRES_PIECE, choisirGenre, prendreFichiers, lienPiece };
