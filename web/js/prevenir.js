// Prévenir toutes les familles d'un coup (Clients > Prévenir, Tanguy 30/12), par exemple en cas de panne : une ligne en
// haut de l'appli de tous les proches, et un e-mail aux responsables de chaque famille (functions/annonces.js).
// « Plus gros, moins de choses » : le message en ce moment, ou de quoi en écrire un ; les anciens dessous.
import { appeler, messageErreur, afficherErreur } from './gestion-api.js';
import { confirmerEtFaire } from './dialogue.js';

const h = (nom, attrs = {}, ...enfants) => {
  const e = document.createElement(nom);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else e.setAttribute(k, v);
  }
  e.append(...enfants.flat().filter((x) => x != null));
  return e;
};
const PARIS = { timeZone: 'Europe/Paris' };
const jour = (ms) => new Date(ms).toLocaleDateString('fr-FR', { ...PARIS, day: 'numeric', month: 'long' }).replace(/^1 /, '1er ');
const heure = (ms) => new Date(ms).toLocaleTimeString('fr-FR', { ...PARIS, hour: '2-digit', minute: '2-digit' }).replace(':', ' h ').replace(/^0/, '');
const quand = (ms) => `${jour(ms) === jour(Date.now()) ? 'aujourd\'hui' : `le ${jour(ms)}`} à ${heure(ms)}`;
const combien = (n, mot) => `${n} ${mot}${n > 1 ? 's' : ''}`;
const TITRE_MAX = 40;
const TEXTE_MAX = 600;
const MONTRES = 3;
// Chaque panne dit ce qui ne marche pas ET ce qui marche (Tanguy, 30/12 : « on pense que plus rien ne fonctionne »).
const MODELES = [
  ['video', 'Appels vidéo', 'Appels vidéo en panne', 'Les appels vidéo ne marchent pas en ce moment. Nous les réparons.\n\nLes photos et les messages arrivent normalement.'],
  ['photos', 'Photos et messages', 'Photos et messages en retard', 'Les photos et les messages n\'arrivent pas sur la tablette en ce moment. Nous réparons.\n\nLes appels vidéo marchent normalement. Inutile de renvoyer vos photos : après la réparation, ouvrez Papote et elles partiront toutes seules.'],
  ['tout', 'Tout Papote', 'Papote est en panne', 'Les appels vidéo, les photos et les messages ne marchent pas en ce moment. Nous réparons.\n\nVous n\'avez rien à faire. Nous vous dirons quand ça remarche.'],
  ['repare', 'C\'est réparé', 'Papote remarche', 'La panne est réparée. Tout remarche normalement.\n\nMerci de votre patience.'],
  ['autre', 'Autre', '', ''],
];
// « C'est réparé » parle de ce qui était en panne.
const REPARES = {
  video: ['Les appels vidéo remarchent', 'La panne est réparée : les appels vidéo remarchent, et tout le reste aussi.\n\nMerci de votre patience.'],
  photos: ['Photos et messages : c\'est réparé', 'Les photos et les messages arrivent de nouveau sur la tablette.\n\nMerci de votre patience.'],
};

let etat = null;
let luLe = 0;
let lecture = null;
let suivi = null;
let suiviDepuis = 0;
let ecrire = false; // un message est affiché, et on en prépare un autre
let montres = MONTRES;
let form = null;
let modele = null;
let brouillons = {}; // ce qu'on a écrit dans chaque modèle : en changer n'efface rien
let essaye = null; // { id, contenu } : le même envoi retenté garde son numéro, jamais deux messages pour un

const contenu = () => ({ titre: form.titre.value.replace(/\s+/g, ' ').trim(), texte: form.texte.value.trim(), courriel: form.courriel.checked, sorte: etat?.secours?.[modele] ? modele : null, pour: form.pour });

function choisirModele(cle) {
  if (cle === modele) return;
  if (modele) brouillons[modele] = [form.titre.value, form.texte.value];
  const [titre, texte] = brouillons[cle] || (cle === 'repare' && REPARES[etat?.enCours?.sorte]) || MODELES.find((m) => m[0] === cle).slice(2);
  modele = cle;
  form.modeles.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.modele === cle)));
  form.titre.value = titre;
  form.texte.value = texte;
  form.erreur.textContent = '';
  dessinerSos();
}

// La phrase sur le SOS, ajoutée par le serveur selon la tablette de chaque famille : montrée, pas à écrire.
function dessinerSos() {
  const s = etat?.secours?.[modele];
  form.sos.hidden = !s;
  if (s) form.sos.replaceChildren(h('b', {}, 'Ajouté tout seul'), h('span', {}, `Avec carte SIM : ${s.sim}`), ...(s.box ? [h('span', {}, `Sur la box : ${s.box}`)] : []));
}

function choisirPour(cle) {
  form.pour = cle;
  form.qui.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.pour === cle)));
}

const recommencer = (cle) => { modele = null; brouillons = {}; choisirPour('tous'); choisirModele(cle); };

function creerFormulaire() {
  form = {};
  form.modeles = MODELES.map(([cle, nom]) => h('button', { type: 'button', class: 'pv-modele', 'data-modele': cle, 'aria-pressed': 'false', onclick: () => choisirModele(cle) }, nom));
  form.titre = h('input', { type: 'text', id: 'pv-titre', maxlength: TITRE_MAX, autocomplete: 'off' });
  form.texte = h('textarea', { id: 'pv-texte', rows: 6, maxlength: TEXTE_MAX });
  form.sos = h('div', { class: 'pv-sos' });
  form.qui = [['tous', 'Tous les proches'], ['responsables', 'Les responsables']].map(([cle, nom]) => h('button', { type: 'button', class: 'pv-modele', 'data-pour': cle, onclick: () => choisirPour(cle) }, nom));
  form.courriel = h('input', { type: 'checkbox', id: 'pv-courriel' });
  form.courriel.checked = true;
  form.aussi = h('span', {});
  form.erreur = h('p', { class: 'error', role: 'alert' });
  form.envoyer = h('button', { type: 'button', class: 'primary', onclick: envoyer }, 'Envoyer');
  form.annuler = h('button', { type: 'button', class: 'secondary', onclick: () => { ecrire = false; dessiner(); } }, 'Annuler');
  form.zone = h('div', { class: 'pv-form' },
    h('div', { class: 'pv-modeles', role: 'group', 'aria-label': 'Quel message ?' }, form.modeles),
    h('label', { for: 'pv-titre' }, 'Titre'), form.titre,
    h('label', { for: 'pv-texte' }, 'Message'), form.texte, form.sos,
    h('p', { class: 'pv-titre-choix', id: 'pv-qui' }, 'Qui le voit dans l\'appli ?'),
    h('div', { class: 'pv-modeles', role: 'group', 'aria-labelledby': 'pv-qui' }, form.qui),
    h('label', { class: 'pv-case' }, form.courriel, form.aussi),
    form.erreur,
    h('div', { class: 'pv-boutons' }, form.envoyer, h('button', { type: 'button', class: 'secondary', onclick: essai }, 'M\'envoyer un essai'), form.annuler));
  recommencer('video');
}

function complet() {
  const c = contenu();
  form.erreur.textContent = c.titre && c.texte ? '' : 'Écrivez un titre et un message.';
  if (!c.titre) form.titre.focus(); else if (!c.texte) form.texte.focus();
  return c.titre && c.texte ? c : null;
}

function courriels(m) {
  if (!m.courriel) return 'Sans e-mail';
  const rates = m.echecs ? `, ${combien(m.echecs, 'raté')}` : '';
  if (m.etat === 'encours') return `E-mails : ${m.envoyes} sur ${m.prevus} partis${rates}`;
  return `${combien(m.envoyes, 'e-mail')} ${m.envoyes > 1 ? 'partis' : 'parti'}${rates}${m.etat === 'arrete' ? ', envoi arrêté' : ''}`;
}

// Un bloc n'est refait que si ce qu'il montre a changé : pendant l'envoi, seul le compte des e-mails bouge, et le bouton
// qu'on vise ou qu'on a sous le clavier reste là.
const poses = {};
function poser(nom, contenuVu, fabriquer, placer) {
  const cle = contenuVu && JSON.stringify(contenuVu);
  if (poses[nom]?.cle === cle && (!cle || poses[nom].el.isConnected)) return;
  const el = cle ? fabriquer() : null;
  if (poses[nom]?.el?.isConnected) { if (el) poses[nom].el.replaceWith(el); else poses[nom].el.remove(); } else if (el) placer(el);
  poses[nom] = { cle, el };
}

function dessiner() {
  const zone = document.getElementById('prevenir');
  const vu = etat.enCours;
  if (!vu) ecrire = false;
  const m = vu && etat.messages.find((x) => x.id === vu.id);
  const anciens = etat.messages.filter((x) => !vu || x.id !== vu.id);
  form.aussi.textContent = `Aussi par e-mail (${combien(etat.personnes, 'responsable')})`;
  form.envoyer.textContent = etat.familles ? `Envoyer à ${combien(etat.familles, 'famille')}` : 'Envoyer';
  form.zone.hidden = Boolean(vu) && !ecrire;
  dessinerSos();
  form.annuler.hidden = !vu;
  // Le formulaire reste le même élément, à sa place : ce qu'on est en train d'écrire n'est jamais effacé.
  if (form.zone.parentNode !== zone) zone.replaceChildren(form.zone);
  poser('haut', vu && [vu, ecrire, Boolean(m), jour(Date.now())], () => h('div', { class: 'pv-vu' },
    h('p', { class: 'pv-etat' }, h('i', {}), 'En ce moment dans l\'appli'),
    h('h2', {}, vu.titre), h('p', { class: 'pv-texte' }, vu.texte),
    h('p', { class: 'pv-petit' }, `Envoyé ${quand(vu.le)}. Retiré tout seul ${quand(vu.jusqua)}.`),
    h('p', { class: 'pv-petit' }, vu.pour === 'responsables' ? 'Vu par les responsables seulement.' : 'Vu par tous les proches.', vu.sorte ? ' Une phrase sur le SOS est ajoutée, selon la tablette.' : ''),
    m ? h('p', { class: 'pv-petit pv-compte', role: 'status' }) : null,
    h('div', { class: 'pv-boutons' },
      ecrire || !(vu.sorte || /panne/i.test(vu.titre)) ? null : h('button', { type: 'button', class: 'primary', onclick: () => preparer('repare') }, 'C\'est réparé'),
      h('button', { type: 'button', class: 'secondary', onclick: retirer }, 'Retirer'),
      ecrire ? null : h('button', { type: 'button', class: 'secondary', onclick: () => preparer('autre') }, 'Autre message'))), (el) => form.zone.before(el));
  const compte = zone.querySelector('.pv-compte');
  if (compte && m) {
    if (compte.textContent !== `${courriels(m)}.`) compte.textContent = `${courriels(m)}.`;
    compte.classList.toggle('rate', m.echecs > 0);
  }
  const reste = anciens.length - montres;
  poser('bas', anciens.length > 0 && [anciens, montres], () => h('div', { class: 'pv-anciens' }, h('h2', {}, 'Déjà envoyés'), h('div', { class: 'pv-bloc' },
    anciens.slice(0, montres).map((x) => h('div', { class: 'pv-ligne' }, h('b', {}, x.titre), h('span', {}, `${jour(x.le)} à ${heure(x.le)}`), h('span', { class: x.echecs ? 'rate' : null }, courriels(x)))),
    reste > 0 ? h('button', { type: 'button', class: 'pv-plus', onclick: () => { montres += 15; dessiner(); } }, `Voir ${Math.min(15, reste)} de plus`) : null)), (el) => form.zone.after(el));
}

function preparer(cle) {
  ecrire = true;
  if (cle === 'repare') { delete brouillons[cle]; if (modele === cle) modele = null; } // son texte dépend de la panne en cours
  choisirPour(etat.enCours?.pour || 'tous'); // réparé : dit aux mêmes que la panne
  choisirModele(cle);
  dessiner();
  form.zone.scrollIntoView({ block: 'nearest' });
  (cle === 'autre' ? form.titre : form.envoyer).focus();
}

function recu(e) {
  if (e) {
    etat = e;
    luLe = Date.now();
    if (essaye && etat.messages.some((m) => m.id === essaye.id)) essaye = null; // arrivé : le renvoyer serait un nouveau message
    dessiner();
  } else luLe = 0; // fait, mais pas relu
  suivre();
}

// Pendant l'envoi des e-mails seulement, et tant qu'on regarde la page ; au retour dessus, relu tout de suite.
const regarde = () => !document.hidden && Boolean(document.getElementById('prevenir')?.offsetParent);
function suivre() {
  clearTimeout(suivi);
  suivi = null;
  if (luLe && !etat?.messages.some((m) => m.etat === 'encours')) { suiviDepuis = 0; return; }
  // Un e-mail refusé attend l'heure suivante : après 2 minutes, une relecture par minute suffit.
  suiviDepuis = suiviDepuis || Date.now();
  suivi = setTimeout(() => { if (regarde()) lire(true).catch(suivre); else luLe = 0; }, Date.now() - suiviDepuis < 120_000 ? 4000 : 60_000);
}
document.addEventListener('visibilitychange', () => { if (etat && !luLe && regarde()) lire(true).catch(suivre); });

const lire = (discret = false) => { lecture = lecture || appeler('gestionAnnonce', { action: 'lire' }, { discret }).then(recu).finally(() => { lecture = null; }); return lecture; };

async function envoyer() {
  const c = complet();
  if (!c) return;
  const cle = JSON.stringify(c);
  if (essaye?.contenu !== cle) essaye = { contenu: cle, id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8).padEnd(6, '0')}` };
  const { id } = essaye;
  // Les e-mails partent derrière, même si la fenêtre a été fermée ; page fermée ou coupure : le serveur finit seul,
  // à l'heure suivante.
  const lancerCourriels = () => { if (c.courriel) appeler('gestionAnnonce', { action: 'courriels', id }, { discret: true }).then(recu).catch(suivre); };
  const publie = (e) => {
    essaye = null;
    ecrire = false;
    suiviDepuis = 0;
    if (JSON.stringify(contenu()) === cle) recommencer('video'); // un autre texte commencé entre-temps reste là
    recu(e);
    lancerCourriels();
  };
  const fait = await confirmerEtFaire(`${form.envoyer.textContent} ?\n**${c.titre}**\n${c.texte}\n${c.sorte ? 'Une phrase sur le SOS est ajoutée, selon la tablette de la famille.\n' : ''}${c.pour === 'responsables' ? 'Dans l\'appli des responsables' : 'Dans l\'appli de tous les proches'}${c.courriel ? `, et par e\u2011mail à ${combien(etat.personnes, 'responsable')}` : ', sans e\u2011mail'}.`, {
    oui: 'Envoyer', enCours: 'Envoi…', fait: 'Message envoyé', erreur: messageErreur,
    travail: async () => publie(await appeler('gestionAnnonce', { action: 'envoyer', id, ...c })),
  });
  // Réponse perdue, puis fenêtre fermée : le message est peut-être bien parti.
  if (!fait && essaye?.id === id) lire(true).then(() => { if (etat.enCours?.id === id) publie(etat); }).catch(() => null);
}

function essai() {
  const c = complet();
  if (c) confirmerEtFaire('Envoyer un essai ?\nL\'e-mail arrive seulement chez vous.', { oui: 'Envoyer', enCours: 'Envoi…', fait: 'Essai envoyé', erreur: messageErreur,
    travail: () => appeler('gestionAnnonce', { action: 'essai', ...c }) });
}

function retirer() {
  const { id } = etat.enCours;
  confirmerEtFaire('Retirer ce message ?\nIl disparaît de l\'appli, et les e-mails pas encore partis ne partent plus.', { oui: 'Retirer', danger: true, enCours: 'Un instant…', fait: 'Message retiré', erreur: messageErreur,
    travail: async () => { const e = await appeler('gestionAnnonce', { action: 'retirer', id }); ecrire = false; recu(e); } });
}

// Appelée à chaque affichage de l'onglet : relue en fond si elle date de plus d'une minute.
export async function montrerPrevenir() {
  const zone = document.getElementById('prevenir');
  if (lecture || (etat && Date.now() - luLe < 60_000)) return;
  if (!form) creerFormulaire();
  if (!etat) zone.replaceChildren(h('div', { role: 'status', 'aria-label': 'Chargement' }, h('span', { class: 'fantome-ligne' }), h('span', { class: 'fantome-ligne' }), h('span', { class: 'fantome-ligne' })));
  try { await lire(); } catch (e) {
    if (!etat) { const p = h('p', { class: 'error' }); zone.replaceChildren(p); afficherErreur(p, e); }
  }
}
