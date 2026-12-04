// famille.js, chapitre 5 : Photos et vidéos : galerie
import { db, doc, getDoc, toDate } from '../firebase.js';
import { fonduNouveaux, glisserDebut } from '../ui.js';
import { $ } from './00-debut.js';
import { icon, toast } from './01-invitations-de-l-accueil-une.js';
import { imageDouce } from './03-navigation-l-accueil-et-une.js';
import { timeLabelCourt, timeLabel, canDelete, confirmDelete } from './04-besoin-d-aide-l-assistant.js';
import { openPhoto, openVideo, avatar, lierRenderPhotos, lierRenderVideos } from './liens.js';
import { session, viewerPost, faces } from './etat.js';

lierRenderPhotos(renderPhotos);
lierRenderVideos(renderVideos);

// ---------- Photos et vidéos : galerie ----------

function galleryItem(post, what, onOpen) {
  const li = document.createElement('li');
  li.className = 'shot';
  const frame = document.createElement('button');
  frame.type = 'button';
  frame.className = 'shot-frame';
  frame.setAttribute('aria-label', post.type === 'video' && post.duration ? `Voir ${what}, ${post.duration} s` : `Voir ${what}`);
  const img = document.createElement('img');
  img.src = post.thumb || post.image || '';
  img.alt = '';
  img.loading = 'lazy';
  imageDouce(img, post.id);
  frame.append(img);
  if (post.type === 'video') {
    const play = document.createElement('span');
    play.className = 'shot-play';
    play.append(icon('play'));
    frame.append(play);
    if (post.duration) {
      const d = document.createElement('span');
      d.className = 'shot-duration';
      d.textContent = `${post.duration} s`;
      frame.append(d);
    }
  }
  frame.addEventListener('click', onOpen);
  li.append(frame);
  // Plusieurs photos dans un envoi : on les fait défiler du doigt, avec « 2 / 5 ».
  if (post.photos?.length > 1) {
    const strip = document.createElement('div');
    strip.className = 'shot-strip';
    post.photos.forEach((p, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'shot-frame';
      b.setAttribute('aria-label', `Voir la photo ${i + 1}`);
      const im = document.createElement('img');
      im.src = i === 0 ? (post.thumb || p.thumb) : p.thumb;
      im.alt = '';
      im.loading = 'lazy';
      imageDouce(im, `${post.id}/${i}`);
      b.append(im);
      b.addEventListener('click', () => openPhoto({ ...post, thumb: p.thumb, imageUrl: p.imageUrl }));
      strip.append(b);
    });
    const count = document.createElement('span');
    count.className = 'shot-count';
    count.textContent = `1 / ${post.photos.length}`;
    strip.addEventListener('scroll', () => {
      count.textContent = `${Math.round(strip.scrollLeft / strip.clientWidth) + 1} / ${post.photos.length}`;
    }, { passive: true });
    const wrap = document.createElement('div');
    wrap.className = 'shot-multi';
    wrap.append(strip, count);
    frame.replaceWith(wrap);
  }

  const meta = document.createElement('div');
  meta.className = 'shot-meta';
  const info = document.createElement('div');
  info.className = 'shot-info';
  if (post.text) {
    const caption = document.createElement('p');
    caption.className = 'shot-caption';
    caption.textContent = post.text;
    info.append(caption);
  }
  // Qui a envoyé et quand, en tête de la carte : sa photo (ou son initiale), son prénom, puis la date dessous.
  const who = document.createElement('p');
  who.className = 'muted small shot-qui';
  const prenom = document.createElement('strong');
  prenom.textContent = post.authorName;
  const sep = document.createElement('span');
  sep.className = 'shot-sep';
  sep.textContent = ' · ';
  const quand = document.createElement('span');
  quand.className = 'shot-quand';
  quand.textContent = timeLabelCourt(toDate(post.createdAt));
  who.append(prenom, sep, quand);
  info.append(who);
  const tete = faces[post.authorUid] ? avatar(faces[post.authorUid]) : document.createElement('span');
  tete.classList.add('shot-tete');
  if (!faces[post.authorUid]) { tete.textContent = (post.authorName || '?').trim().charAt(0).toUpperCase(); tete.setAttribute('aria-hidden', 'true'); }
  meta.append(tete, info);
  const badge = document.createElement('span');
  badge.className = `read-badge ${post.seenAt ? 'read' : 'unread'}`;
  // « Envoyé, pas vu » puis « Vu ✓ » (Tanguy, 22/11 : « Envoyé » dit que c'est bien parti ; aux tests IA, « Envoyé ✓ » seul
  // ne disait pas si elle l'avait vue, et « Lu » surprenait pour une photo).
  badge.textContent = post.seenAt ? 'Vu ✓' : 'Envoyé, pas vu';
  // Touché : il dit quand (audit des touchers, 17/11 : il ne faisait rien).
  badge.setAttribute('role', 'button');
  badge.tabIndex = 0;
  badge.addEventListener('click', () => toast(post.seenAt
    ? `${session.family.name} l'a vue ${timeLabel(toDate(post.seenAt))}.`
    : `${session.family.name} ne l'a pas encore vue.`));
  meta.append(badge);
  if (canDelete(post)) {
    const del = document.createElement('button');
    del.type = 'button';
    del.className = 'icon-btn del';
    del.setAttribute('aria-label', `Supprimer ${what}`);
    del.append(icon('trash'));
    del.addEventListener('click', () => confirmDelete(post, what, del.closest('li')));
    meta.append(del);
  }
  // La carte : qui et quand en haut, l'image, puis la légende dessous s'il y en a une.
  li.prepend(meta);
  const legende = info.querySelector('.shot-caption');
  if (legende) li.append(legende);
  return li;
}

// Photo ou vidéo ouverte en grand, supprimée entre-temps par un autre proche (audit du 19/11) : la visionneuse se
// ferme, au lieu de montrer un envoi qui n'existe plus et dont « Enregistrer » ou « Supprimer » échoueraient.
function visionneuseSuivre(posts) {
  const post = viewerPost;
  if ($('viewer').hidden || !post || posts.some((p) => p.id === post.id)) return;
  getDoc(doc(db, 'families', session.fid, 'posts', post.id)).then((d) => {
    if (d.exists() || $('viewer').hidden || viewerPost !== post) return;
    history.back();
    toast(post.type === 'video' ? 'Cette vidéo a été retirée.' : 'Cette photo a été retirée.');
  }).catch(() => {});
}

function renderPhotos(posts) {
  visionneuseSuivre(posts);
  const glisser = glisserDebut($('photos'));
  $('photos').replaceChildren(...posts.map((p) => galleryItem(p, 'cette photo', () => openPhoto(p))));
  fonduNouveaux($('photos'), posts.map((p) => p.id));
  glisser();
  $('photos-empty').hidden = posts.length > 0;
  // Rien à télécharger sur une page vide (testeur, V14 du 17/11) : le bouton revient avec la première photo.
  $('btn-photos-zip').hidden = !posts.length;
}

function renderVideos(posts) {
  visionneuseSuivre(posts);
  $('videos').replaceChildren(...posts.map((p) => galleryItem(p, 'cette vidéo', () => openVideo(p))));
  fonduNouveaux($('videos'), posts.map((p) => p.id));
  $('videos-empty').hidden = posts.length > 0;
}

