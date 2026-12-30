// Admin, Clients > Déclarations : les demandes faites depuis la bulle d'aide de l'appli (casse, écran, chargeur,
// vol ou perte, colis, panne, données), avec les photos, l'état de la tablette au moment de la demande, les réponses
// et la conversation du chat. Lues par gestionDeclarations (functions/declaration.js) : les photos ne sont ouvertes
// qu'au serveur et au badge admin, jamais par une règle Storage.
// « Marquer traitée » range la demande (on peut la remettre à traiter). Aucune action sur l'argent ici : la décision
// (remplacement, envoi d'un chargeur, retour…) se prend depuis la commande ou la fiche de la famille.
// Clients > Remarques (Tanguy, 16/12) : les remarques et idées des familles (motif « remarque » : ligne « Une
// remarque ou une idée ? » du chat d'aide, bouton proposé par l'assistant, e-mail « un mois après »). Même liste
// lue une fois, rangée en deux onglets ; « Marquer lue » à la place de « Marquer traitée ».
// « Publier comme témoignage » (Tanguy, 21/12) : la remarque part sur la page Témoignages du site
// (mapapote.fr/temoignages, functions/avis.js), texte affiché seulement avec la case « accord reçu » cochée, sinon note seule (comptée dans la moyenne). Prénom, lien, ville,
// texte et date sont repris de la remarque et modifiables ; photo facultative, réduite ici en JPEG 400 px.
import { getApp } from 'https://www.gstatic.com/firebasejs/12.19.0/firebase-app.js';
import { getAuth, onAuthStateChanged } from 'https://www.gstatic.com/firebasejs/12.19.0/firebase-auth.js';
import { appeler, messageErreur } from './gestion-api.js';
import { boutonCharge, annoncer } from './dialogue.js';

const $ = (id) => document.getElementById(id);

function h(tag, attrs = {}, ...enfants) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const e of enfants.flat()) {
    if (e == null || e === false) continue;
    el.append(e instanceof Node ? e : document.createTextNode(String(e)));
  }
  return el;
}

function ilYA(ms) {
  if (!ms) return 'jamais';
  const min = Math.max(0, Math.round((Date.now() - ms) / 60000));
  if (min < 60) return `il y a ${min} min`;
  if (min < 48 * 60) return `il y a ${Math.round(min / 60)} h`;
  return `il y a ${Math.round(min / 1440)} j`;
}
const quand = (ms) => (ms ? new Date(ms).toLocaleString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '');

// État de la tablette noté au moment de la demande (pas en direct : la fiche de la famille l'a en direct).
export function resumeTablette(t, envoyeLe) {
  if (!t) return 'Aucune tablette dans la famille.';
  const depuis = (ms) => (ms && envoyeLe ? ilYA(ms - (Date.now() - envoyeLe)) : ilYA(ms));
  return [
    t.ref,
    t.horsLigne ? `hors ligne (dernier signe ${depuis(t.enLigneLe)} avant la demande)` : 'en ligne',
    t.batterie != null ? `batterie ${t.batterie} %${t.enCharge ? ' sur le chargeur' : ', débranchée'}` : null,
    t.reseau,
    t.dataMoisMo != null ? `${t.dataMoisMo} Mo ce mois` : null,
    t.version ? `version ${t.version}` : null,
  ].filter(Boolean).join(' · ');
}

let liste = null; // dernière lecture
let chargement = null;
const photosLues = new Map(); // chemin → adresse locale de la photo (gardée tant que la page est ouverte)

function zone() { return $('declarations'); }
const estRemarque = (d) => d && d.motif === 'remarque';
const ORIGINES = { chat: 'depuis le chat d\u2019aide', assistant: 'proposée par l\u2019assistant', 'un-mois': 'réponse à l\u2019e-mail « un mois après »' };

function majCompteur() {
  for (const [id, garder] of [['declarations-n', (d) => !estRemarque(d)], ['remarques-n', estRemarque]]) {
    const n = (liste || []).filter((d) => garder(d) && d.statut !== 'traitee').length;
    const pastille = $(id);
    if (!pastille) continue;
    pastille.textContent = String(n);
    pastille.hidden = !n;
  }
}

async function charger() {
  if (chargement) return chargement;
  chargement = appeler('gestionDeclarations', { action: 'lister' })
    .then((r) => { liste = r.declarations || []; majCompteur(); dessiner(); })
    .catch((e) => {
      if (liste) return;
      for (const z of [zone(), $('remarques')]) if (z) z.replaceChildren(h('p', { class: 'erreur' }, messageErreur(e)));
    })
    .finally(() => { chargement = null; });
  return chargement;
}

function vignette(chemin, i) {
  const bouton = h('button', { type: 'button', class: 'decl-photo', 'aria-label': `Ouvrir la photo ${i + 1}` }, h('span', { class: 'muted small' }, 'Photo…'));
  const montrer = (url) => {
    bouton.replaceChildren(h('img', { src: url, alt: `Photo ${i + 1}` }));
    // Ouverte dans l'admin (visionneuse), plus dans un autre onglet (29/12).
    bouton.onclick = () => import('./visionneuse.js').then((v) => v.voirDocument({ nom: `Photo ${i + 1}`, url }));
  };
  if (photosLues.has(chemin)) montrer(photosLues.get(chemin));
  else {
    appeler('gestionDeclarations', { action: 'photo', chemin }).then(({ contenu, type }) => {
      const octets = Uint8Array.from(atob(contenu), (c) => c.charCodeAt(0));
      const url = URL.createObjectURL(new Blob([octets], { type }));
      photosLues.set(chemin, url);
      montrer(url);
    }).catch(() => { bouton.replaceChildren(h('span', { class: 'muted small' }, 'Photo illisible')); });
  }
  return bouton;
}

// Photo choisie → JPEG carré de 400 px au plus (recadrée au centre), en base64, ou null si illisible.
function photoReduite(fichier) {
  return new Promise((resolve) => {
    if (!fichier) return resolve(null);
    const img = new Image();
    const url = URL.createObjectURL(fichier);
    img.onload = () => {
      const cote = Math.min(img.naturalWidth, img.naturalHeight);
      const taille = Math.min(400, cote);
      const c = document.createElement('canvas');
      c.width = taille; c.height = taille;
      c.getContext('2d').drawImage(img, (img.naturalWidth - cote) / 2, (img.naturalHeight - cote) / 2, cote, cote, 0, 0, taille, taille);
      URL.revokeObjectURL(url);
      resolve(c.toDataURL('image/jpeg', 0.85).replace(/^data:image\/jpeg;base64,/, ''));
    };
    img.onerror = () => { URL.revokeObjectURL(url); resolve(null); };
    img.src = url;
  });
}

const jourIso = (ms) => new Date(ms || Date.now()).toISOString().slice(0, 10);

// Bloc « Témoignage » d'une remarque : publié (avec Modifier / Retirer du site) ou bouton « Publier comme témoignage ».
function blocTemoignage(d) {
  const a = d.auteur || {};
  const t = d.temoignage;
  const zoneT = h('div', { class: 'temoin no-print' });
  const formulaire = () => {
    const v = t || { prenom: a.prenom || '', relation: '', ville: '', texte: d.message || '', recueilliLe: jourIso(d.creeLe) };
    const msg = h('p', { class: 'f-msg small erreur', role: 'alert', hidden: true });
    const champ = (nom, libelle, attrs = {}) => h('label', {}, libelle, h(attrs.tag || 'input', { name: nom, value: attrs.tag ? null : (v[nom] || ''), ...attrs.a }, attrs.tag ? v[nom] || '' : null));
    // Note sur 5 obligatoire (Tanguy, 21/12) : 5 étoiles à toucher, celle donnée par la famille.
    let note = Number(v.note) || 0;
    const etoiles = [1, 2, 3, 4, 5].map((n) => h('button', { type: 'button', class: 'temoin-etoile', 'aria-label': `${n} sur 5` }, h('span', { 'aria-hidden': 'true' }, '★')));
    const peindre = () => etoiles.forEach((e, i) => { e.classList.toggle('pleine', i < note); e.setAttribute('aria-pressed', String(i + 1 === note)); });
    etoiles.forEach((e, i) => e.addEventListener('click', () => { note = i + 1; peindre(); }));
    peindre();
    // Photo : bouton de l'admin (jamais le « Choisir un fichier » du navigateur), aperçu rond une fois choisie.
    const photo = h('input', { type: 'file', name: 'photo', accept: 'image/*', hidden: true });
    const apercu = h('span', { class: 'temoin-apercu' }, t && t.photo ? h('img', { src: t.photo, alt: '' }) : null);
    const choisir = h('button', { type: 'button', class: 'secondary' }, t && t.photo ? 'Changer la photo' : 'Ajouter une photo');
    choisir.addEventListener('click', () => photo.click());
    photo.addEventListener('change', () => {
      const f0 = photo.files[0];
      if (!f0) return;
      apercu.replaceChildren(h('img', { src: URL.createObjectURL(f0), alt: '' }));
      choisir.textContent = 'Changer la photo';
    });
    // Sans l'accord de la famille, la note est quand même gardée : elle compte dans la moyenne du site (toutes les
    // notes reçues, publiées ou non : Tanguy 21/12), seul le texte n'est pas affiché.
    const accord = h('input', { type: 'checkbox', name: 'accord', checked: !!t && t.accord !== false });
    const publier = h('button', { type: 'submit', class: 'primary' });
    const libelle = () => { publier.textContent = accord.checked ? (t && t.accord !== false ? 'Enregistrer' : 'Publier sur le site') : 'Garder la note seulement'; };
    accord.addEventListener('change', libelle);
    libelle();
    const f = h('form', { class: 'campagne temoin-form' },
      h('h4', {}, 'Témoignage sur le site'),
      h('div', { class: 'temoin-deux' },
        champ('prenom', 'Prénom', { a: { maxlength: 40, required: true } }),
        champ('relation', 'Qui est-ce ?', { a: { maxlength: 80, placeholder: 'petite-fille de Jeanne, Lamastre' } })),
      h('div', { class: 'temoin-note' }, h('span', { class: 'temoin-libelle' }, 'Note donnée par la famille'), h('div', {}, ...etoiles)),
      champ('texte', 'Son texte, sans le réécrire', { tag: 'textarea', a: { rows: 3, maxlength: 400, required: true } }),
      h('div', { class: 'temoin-ligne' }, apercu, choisir), photo,
      h('label', { class: 'case-hors-forfait' }, accord, 'La famille est d\u2019accord pour être publiée'),
      msg,
      h('div', { class: 'actions' },
        h('button', { type: 'button', class: 'secondary', onclick: () => dessiner() }, 'Annuler'), publier));
    f.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (publier.getAttribute('aria-busy') != null) return;
      msg.hidden = true;
      if (!note) { msg.textContent = 'Touchez la note donnée par la famille.'; msg.hidden = false; etoiles[0].focus(); return; }
      boutonCharge(publier, true);
      try {
        const fd = new FormData(f);
        const image = photo.files[0] ? await photoReduite(photo.files[0]) : null;
        if (photo.files[0] && !image) throw new Error('Photo illisible : choisissez une autre image.');
        const r = await appeler('gestionDeclarations', { action: 'temoigner', id: d.id, prenom: fd.get('prenom'), relation: fd.get('relation'),
          ville: '', texte: fd.get('texte'), recueilliLe: v.recueilliLe, note, accord: accord.checked, ...(image ? { photo: image } : {}) });
        d.temoignage = { avisId: r.avisId, prenom: fd.get('prenom'), relation: fd.get('relation'), ville: '', texte: fd.get('texte'),
          recueilliLe: v.recueilliLe, note, accord: accord.checked, photo: r.photo || '', publieLe: Date.now() };
        annoncer(accord.checked ? 'Publié sur le site (visible d\u2019ici 15 minutes)' : 'Note gardée : elle compte dans la moyenne du site');
        dessiner();
      } catch (err) {
        boutonCharge(publier, false);
        msg.textContent = err && err.message && !err.code ? err.message : messageErreur(err);
        msg.hidden = false;
      }
    });
    zoneT.replaceChildren(f);
    f.querySelector('input[name="prenom"]').focus();
  };
  if (!t) {
    zoneT.append(h('button', { type: 'button', class: 'secondary', onclick: formulaire }, 'Publier comme témoignage'));
    return zoneT;
  }
  const retirer = h('button', { type: 'button', class: 'secondary' }, 'Retirer du site');
  retirer.addEventListener('click', async () => {
    if (retirer.getAttribute('aria-busy') != null) return;
    boutonCharge(retirer, true);
    try {
      await appeler('gestionDeclarations', { action: 'retirerTemoignage', id: d.id });
      delete d.temoignage;
      annoncer('Retiré du site');
      dessiner();
    } catch (err) {
      boutonCharge(retirer, false);
      annoncer(messageErreur(err));
    }
  });
  const publie = t.accord !== false;
  zoneT.append(
    h('p', { class: 'small' }, h('span', { class: 'badge ok' }, publie ? 'Publié sur le site' : `Note gardée (${t.note}/5), non publiée`), ` ${quand(t.publieLe)} · `,
      h('a', { href: 'https://mapapote.fr/temoignages', target: '_blank', rel: 'noopener' }, 'Voir la page')),
    h('div', { class: 'actions' }, h('button', { type: 'button', class: 'secondary', onclick: formulaire }, 'Modifier'), retirer));
  if (!publie) retirer.textContent = 'Effacer la note';
  return zoneT;
}

// Remarque : le texte en premier, en gros ; qui, quand et d'où ensuite. « Marquer lue », « Répondre par e-mail ».
function carteRemarque(d) {
  const a = d.auteur || {};
  const lue = d.statut === 'traitee';
  const bouton = h('button', { type: 'button', class: lue ? 'secondary' : 'primary' }, lue ? 'Remettre à lire' : 'Marquer lue');
  bouton.addEventListener('click', async () => {
    if (bouton.getAttribute('aria-busy') != null) return;
    boutonCharge(bouton, true);
    try {
      await appeler('gestionDeclarations', { action: 'traiter', id: d.id, traitee: !lue });
      d.statut = lue ? 'nouvelle' : 'traitee';
      d.traiteeLe = lue ? null : Date.now();
      annoncer(lue ? 'Remise à lire' : 'Marquée lue');
      majCompteur();
      dessiner();
    } catch (e) {
      boutonCharge(bouton, false);
      annoncer(messageErreur(e));
    }
  });
  return h('article', { class: `card decl${lue ? ' decl-traitee' : ''}`, 'data-id': d.id },
    h('div', { class: 'tete' },
      h('h3', {}, `Remarque de ${a.prenom || a.nom || 'un proche'}`),
      h('span', { class: `badge ${lue ? 'ok' : 'ko'}` }, lue ? `lue ${quand(d.traiteeLe)}` : 'à lire')),
    h('p', { class: 'decl-message' }, d.message || ''),
    h('p', { class: 'small' },
      h('a', { href: `#clients/familles/${encodeURIComponent(d.fid)}` }, d.famille || 'Famille'),
      ` · ${quand(d.creeLe)} · ${[a.nom, a.role].filter(Boolean).join(', ') || 'membre'} · ${ORIGINES[d.origine] || ORIGINES.chat}`),
    a.email || a.telephone ? h('p', { class: 'small' },
      a.email ? h('a', { href: `mailto:${a.email}` }, a.email) : null,
      a.email && a.telephone ? ' · ' : null,
      a.telephone ? h('a', { href: `tel:${a.telephone}` }, a.telephone) : null) : null,
    (d.conversation || []).length ? h('details', { class: 'small' }, h('summary', {}, `Conversation avec l'assistant (${d.conversation.length} messages)`),
      ...d.conversation.map((m) => h('p', {}, h('b', {}, m.role === 'user' ? 'Client : ' : 'Assistant : '), m.content))) : null,
    h('div', { class: 'actions no-print' }, bouton,
      a.email ? h('button', { type: 'button', class: 'secondary', onclick: () => { location.href = `mailto:${a.email}?subject=${encodeURIComponent('Votre remarque sur Papote')}`; } }, 'Répondre par e-mail') : null),
    blocTemoignage(d));
}

function carte(d) {
  const a = d.auteur || {};
  const traitee = d.statut === 'traitee';
  // Boutons de l'admin (10/12) : « primary » / « secondary » ; sans classe, « Marquer traitée » n'avait pas l'air d'un bouton.
  const bouton = h('button', { type: 'button', class: traitee ? 'secondary' : 'primary' }, traitee ? 'Remettre à traiter' : 'Marquer traitée');
  bouton.addEventListener('click', async () => {
    if (bouton.getAttribute('aria-busy') != null) return; // double clic : un seul appel
    boutonCharge(bouton, true);
    try {
      await appeler('gestionDeclarations', { action: 'traiter', id: d.id, traitee: !traitee });
      d.statut = traitee ? 'nouvelle' : 'traitee';
      d.traiteeLe = traitee ? null : Date.now();
      annoncer(traitee ? 'Remise à traiter' : 'Marquée traitée');
      majCompteur();
      dessiner();
    } catch (e) {
      boutonCharge(bouton, false);
      annoncer(messageErreur(e));
    }
  });
  return h('article', { class: `card decl${traitee ? ' decl-traitee' : ''}`, 'data-id': d.id },
    h('div', { class: 'tete' },
      h('h3', {}, d.libelle || d.motif),
      h('span', { class: `badge ${traitee ? 'ok' : 'ko'}` }, traitee ? `traitée ${quand(d.traiteeLe)}` : 'à traiter')),
    h('p', { class: 'small' },
      h('a', { href: `#clients/familles/${encodeURIComponent(d.fid)}` }, d.famille || 'Famille'),
      ` · ${quand(d.creeLe)} · ${[a.nom, a.role].filter(Boolean).join(', ') || 'membre'}`),
    h('p', { class: 'small' },
      a.email ? h('a', { href: `mailto:${a.email}` }, a.email) : null,
      a.email && a.telephone ? ' · ' : null,
      a.telephone ? h('a', { href: `tel:${a.telephone}` }, a.telephone) : null),
    h('p', { class: 'small' }, h('b', {}, 'Tablette : '), resumeTablette(d.tablette, d.creeLe),
      d.abonnement ? [' · ', h('b', {}, 'abonnement : '), d.abonnement] : null),
    (d.reponses || []).length ? h('dl', { class: 'decl-reponses small' }, ...(d.reponses || []).flatMap((r) => [h('dt', {}, r.question), h('dd', {}, r.reponse)])) : null,
    d.message ? h('p', { class: 'decl-message' }, d.message) : null,
    (d.photos || []).length ? h('div', { class: 'decl-photos' }, ...(d.photos || []).map((p, i) => vignette(p.chemin, i))) : null,
    (d.conversation || []).length ? h('details', { class: 'small' }, h('summary', {}, `Conversation avec l'assistant (${d.conversation.length} messages)`),
      ...d.conversation.map((m) => h('p', {}, h('b', {}, m.role === 'user' ? 'Client : ' : 'Assistant : '), m.content))) : null,
    h('div', { class: 'actions no-print' }, bouton,
      a.email ? h('button', { type: 'button', class: 'secondary', onclick: () => { location.href = `mailto:${a.email}?subject=${encodeURIComponent(`Votre demande : ${d.libelle || ''}`)}`; } }, 'Répondre par e-mail') : null));
}

// Commande, tablette perdue ou volée : la dernière demande de la famille à ce sujet, avec ses photos (dépôt de plainte),
// là où l'on choisit « perdue » ou « volée ». Relue à chaque ouverture.
export function blocPlainte(fid) {
  const bloc = h('div', { class: 'small decl-plainte' }, h('p', { class: 'muted' }, 'Demandes de la famille…'));
  appeler('gestionDeclarations', { action: 'lister' }).then((r) => {
    const recues = (r.declarations || []).filter((d) => d.motif === 'vol' && d.fid === fid).sort((x, y) => (y.creeLe || 0) - (x.creeLe || 0));
    const d = recues.find((x) => (x.photos || []).length) || recues[0];
    if (!d) return bloc.replaceChildren(h('p', { class: 'muted' }, 'Aucun dépôt de plainte envoyé depuis l\u2019appli.'));
    const photos = d.photos || [];
    bloc.replaceChildren(
      h('p', {}, h('b', {}, `Demande du ${quand(d.creeLe)} : `), ((d.reponses || [])[0] || {}).reponse || d.libelle || '', photos.length ? '' : ' (aucune photo)'),
      ...(photos.length ? [h('div', { class: 'decl-photos' }, ...photos.map((p, i) => vignette(p.chemin, i)))] : []));
  }).catch((e) => bloc.replaceChildren(h('p', { class: 'erreur' }, messageErreur(e))));
  return bloc;
}

function dessiner() {
  if (!liste) return;
  const z = zone();
  const declarations = liste.filter((d) => !estRemarque(d));
  if (z && !declarations.length) {
    z.replaceChildren(h('p', { class: 'muted' }, 'Aucune demande pour le moment. Elles arrivent ici quand un client fait une demande depuis la bulle d\'aide de l\'appli (casse, chargeur, vol, colis, panne).'));
  } else if (z) {
    const aTraiter = declarations.filter((d) => d.statut !== 'traitee');
    const traitees = declarations.filter((d) => d.statut === 'traitee');
    // filter(Boolean) : replaceChildren écrit « null » en toutes lettres sous la liste quand rien n'est encore traité (10/12).
    z.replaceChildren(...[
      aTraiter.length ? h('div', {}, ...aTraiter.map(carte)) : h('p', { class: 'muted' }, 'Tout est traité.'),
      traitees.length ? h('details', { class: 'decl-anciennes' }, h('summary', {}, `Déjà traitées (${traitees.length})`), ...traitees.map(carte)) : null,
    ].filter(Boolean));
  }
  const zr = $('remarques');
  if (!zr) return;
  const remarques = liste.filter(estRemarque);
  if (!remarques.length) {
    zr.replaceChildren(h('p', { class: 'muted' }, 'Aucune remarque pour le moment. Elles arrivent ici quand un proche écrit à l\'équipe depuis le chat d\'aide de l\'appli, ou répond à l\'e-mail « un mois après ». Chacune arrive aussi par e-mail à contact@.'));
    return;
  }
  const aLire = remarques.filter((d) => d.statut !== 'traitee');
  const lues = remarques.filter((d) => d.statut === 'traitee');
  zr.replaceChildren(...[
    aLire.length ? h('div', {}, ...aLire.map(carteRemarque)) : h('p', { class: 'muted' }, 'Tout est lu.'),
    lues.length ? h('details', { class: 'decl-anciennes' }, h('summary', {}, `Déjà lues (${lues.length})`), ...lues.map(carteRemarque)) : null,
  ].filter(Boolean));
}

// Lu à l'ouverture de l'onglet (clic, adresse #clients/declarations, ou onglet retenu de la dernière fois), relu à
// chaque ouverture. Pas à la connexion : l'admin ne dépend pas de cette fonction pour ses autres pages.
let admin = false;
function siVisible() {
  const vue = (z) => z && !z.hidden && z.closest('[data-panneau]') && !z.closest('[data-panneau]').hidden;
  if (admin && (vue(zone()) || vue($('remarques')))) charger();
}
onAuthStateChanged(getAuth(getApp('admin')), (user) => {
  admin = false;
  if (!user) return;
  user.getIdTokenResult().then((t) => { admin = t.claims.admin === true; siVisible(); }).catch(() => null);
});
window.addEventListener('hashchange', () => setTimeout(siVisible, 0));
// Page ou onglet montrés par gestion.js (après la connexion, ou onglet retenu) : attribut hidden retiré.
{
  const z = zone();
  const panneau = z && z.closest('[data-panneau]');
  const suivre = new MutationObserver(() => siVisible());
  for (const x of [z, $('remarques')]) if (x) suivre.observe(x, { attributes: true, attributeFilter: ['hidden'] });
  if (panneau) suivre.observe(panneau, { attributes: true, attributeFilter: ['hidden'] });
}
document.querySelectorAll('[data-panneau="clients"] .onglets [data-onglet="declarations"], [data-panneau="clients"] .onglets [data-onglet="remarques"]').forEach((b) => b.addEventListener('click', () => setTimeout(siVisible, 0)));
