// Prévenir toutes les familles d'un coup (Clients > Prévenir, Tanguy 30/12), par exemple en cas de panne : une ligne en
// haut de l'appli de tous les proches, et un e-mail aux responsables de chaque famille (functions/annonces.js).
// « Plus gros, moins de choses » (2e version, Tanguy 31/12) : une question par écran. On choisit la panne, on relit et on
// envoie ; pendant la panne, un seul gros bouton : « C'est réparé ».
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
const DESSINS = {
  video: '<rect x="2" y="6" width="14" height="12" rx="3"/><path d="M16 10.5l6-3.5v10l-6-3.5"/>',
  photos: '<rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="9" cy="10" r="2"/><path d="M4 18l6-5 4 3 3-2 4 4"/>',
  tout: '<path d="M12 3L2 20h20L12 3z"/><path d="M12 10v4M12 17h.01"/>',
  fait: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
};
const dessin = (nom) => { const e = h('i', { class: `pv-dessin pv-d-${nom}`, 'aria-hidden': 'true' }); e.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${DESSINS[nom]}</svg>`; return e; };
// Chaque panne dit ce qui ne marche pas ET ce qui marche (Tanguy, 30/12 : « on pense que plus rien ne fonctionne »).
const MODELES = [
  ['video', 'Les appels vidéo', 'Appels vidéo en panne', 'Les appels vidéo ne marchent pas en ce moment. Nous les réparons.\n\nLes photos et les messages arrivent normalement.'],
  ['photos', 'Les photos et les messages', 'Photos et messages en retard', 'Les photos et les messages n\'arrivent pas sur la tablette en ce moment. Nous réparons.\n\nLes appels vidéo marchent normalement. Inutile de renvoyer vos photos : après la réparation, ouvrez Papote et elles partiront toutes seules.'],
  ['tout', 'Tout Papote', 'Papote est en panne', 'Les appels vidéo, les photos et les messages ne marchent pas en ce moment. Nous réparons.\n\nVous n\'avez rien à faire. Nous vous dirons quand ça remarche.'],
  ['repare', 'C\'est réparé', 'Papote remarche', 'La panne est réparée. Tout remarche normalement.\n\nMerci de votre patience.'],
  ['autre', 'Autre message', '', ''],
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
let vue = 'accueil'; // 'accueil' : le message affiché, sinon le choix ; 'choix' ; 'relire'
let retour = 'accueil'; // d'où l'on est venu relire
let ouverts = false; // « Déjà envoyés »
let montres = MONTRES;
let form = null;
let modele = null;
let brouillons = {}; // par modèle, ce qu'on a écrit et choisi : en changer n'efface rien
let ecritures = 0; // une lecture partie avant un envoi ou un retrait ne compte plus
let essaye = null; // { id, contenu } : le même envoi retenté garde son numéro, jamais deux messages pour un

// La panne dont parle le message : elle décide de la phrase sur le SOS. « actuel » : le message affiché, à corriger.
const sorteDe = (cle) => { const x = cle === 'actuel' ? form.sorteActuelle : cle; return etat?.secours?.[x] ? x : null; };
const contenu = () => ({ titre: form.titre.value.replace(/\s+/g, ' ').trim(), texte: form.texte.value.trim(), courriel: form.courriel, sorte: sorteDe(modele), pour: form.pour, panne: form.panne, ...(modele === 'actuel' ? { corrige: form.de } : {}) });
// Ce qui vient d'être réparé : la panne affichée, ou la dernière annoncée si son message s'est retiré tout seul.
const panne = () => (etat.enCours ? etat.enCours : etat.messages[0]?.sorte ? etat.messages[0] : null);

// Le message affiché dont parlent « C'est réparé » et « Corriger » : s'il change, leur brouillon ne vaut plus.
const parleDe = (cle) => (cle === 'repare' ? panne()?.id : cle === 'actuel' ? etat.enCours?.id : null) || null;

function choisirModele(cle) {
  if (modele) brouillons[modele] = { titre: form.titre.value, texte: form.texte.value, pour: form.pour, courriel: form.courriel, de: form.de, sorte: form.sorteActuelle, panne: form.panne };
  let b = brouillons[cle];
  if (b && b.de !== parleDe(cle)) b = null;
  if (!b) {
    const vu = etat?.enCours;
    const [titre, texte] = cle === 'actuel' ? [vu.titre, vu.texte] : (cle === 'repare' && REPARES[panne()?.sorte]) || MODELES.find((m) => m[0] === cle).slice(2);
    // Réparé ou corrigé : dit aux mêmes. Une correction n'envoie pas de 2e e-mail, sauf si le 1er n'est pas arrivé partout.
    const mails = cle === 'actuel' ? etat.messages.find((m) => m.id === vu.id) : null;
    b = { titre, texte, de: parleDe(cle), sorte: cle === 'actuel' ? vu.sorte : null, panne: cle === 'actuel' ? estPanne(vu) : Boolean(DESSINS[cle]), pour: (cle === 'actuel' && vu.pour) || (cle === 'repare' && panne()?.pour) || 'tous', courriel: cle !== 'actuel' || Boolean(mails?.courriel && mails.envoyes < mails.prevus) };
  }
  modele = cle;
  form.titre.value = b.titre;
  form.texte.value = b.texte;
  form.pour = b.pour;
  form.courriel = b.courriel;
  form.de = b.de;
  form.sorteActuelle = b.sorte;
  form.panne = b.panne;
  form.erreur.textContent = '';
}

const recommencer = () => { modele = null; brouillons = {}; choisirModele('autre'); };

// Une ligne qu'on touche : à gauche ce qui est, à droite ce que le toucher fait.
const ligne = (texte, droite, onclick, attrs = {}) => h('button', { type: 'button', class: 'pv-l', onclick, ...attrs }, h('span', {}, texte), h('em', {}, droite));
const relire = (b, texte, droite) => { b.firstChild.textContent = texte; b.lastChild.textContent = droite; };

function creerFormulaire() {
  form = { modifie: false };
  form.titre = h('input', { type: 'text', id: 'pv-titre', maxlength: TITRE_MAX, autocomplete: 'off' });
  form.texte = h('textarea', { id: 'pv-texte', rows: 7, maxlength: TEXTE_MAX });
  form.apercu = h('div', {}, form.vuTitre = h('h3', {}), form.vuTexte = h('div', { class: 'pv-textes' }));
  form.champs = h('div', { class: 'pv-champs' }, h('label', { for: 'pv-titre' }, 'Titre'), form.titre, h('label', { for: 'pv-texte' }, 'Message'), form.texte);
  form.sos = h('div', { class: 'pv-sos' });
  form.modifier = h('button', { type: 'button', class: 'pv-lien', onclick: () => {
    if (form.modifie && !complet()) return;
    form.modifie = !form.modifie; dessinerRelire(); if (form.modifie) form.texte.focus();
  } });
  form.qui = ligne('', '', () => { form.pour = form.pour === 'tous' ? 'responsables' : 'tous'; dessinerRelire(); form.dit.textContent = form.qui.firstChild.textContent; });
  form.mail = ligne('', '', () => { form.courriel = !form.courriel; dessinerRelire(); form.dit.textContent = form.mail.firstChild.textContent; });
  // Écrit à la main : c'est à lui de dire si c'est une panne. Les trois pannes prêtes restent toujours.
  form.reste = ligne('', '', () => { form.panne = !form.panne; dessinerRelire(); form.dit.textContent = form.reste.firstChild.textContent; });
  form.dit = h('span', { class: 'sr-only', role: 'status' });
  form.erreur = h('p', { class: 'error', role: 'alert' });
  form.envoyer = h('button', { type: 'button', class: 'primary pv-gros', onclick: envoyer }, 'Envoyer');
  form.question = h('h2', { tabindex: '-1' }, 'Les familles verront :');
  // Le formulaire reste le même élément, à sa place : ce qu'on est en train d'écrire n'est jamais effacé.
  form.zone = h('div', { class: 'pv-form' },
    boutonRetour(() => aller(retour)), form.question,
    h('div', { class: 'pv-carte' }, form.apercu, form.champs, form.sos, form.modifier),
    form.qui, form.mail, form.reste, form.dit, form.erreur, form.envoyer,
    h('button', { type: 'button', class: 'pv-lien pv-essai', onclick: essai }, 'M\'envoyer un essai'));
  form.haut = h('div', {});
  form.bas = h('div', {});
  recommencer();
}

const boutonRetour = (onclick) => h('button', { type: 'button', class: 'pv-lien pv-retour', onclick }, '‹ Retour');

function dessinerRelire() {
  const c = contenu();
  const s = etat.secours?.[c.sorte];
  form.question.textContent = form.modifie ? 'Votre message' : c.pour === 'tous' ? 'Les familles verront :' : 'Les responsables verront :';
  form.apercu.hidden = form.modifie;
  form.champs.hidden = !form.modifie;
  form.vuTitre.textContent = c.titre;
  // Un paragraphe par bloc du message : un seul bloc de 4 ou 5 lignes se lisait comme un pavé (balayage --mesures, 01/01).
  form.vuTexte.replaceChildren(...c.texte.split(/\n\s*\n/).map((t) => h('p', { class: 'pv-texte' }, t.trim())));
  // La phrase sur le SOS, ajoutée par le serveur selon la tablette de chaque famille : les deux sont
  // montrées, elles peuvent dire le contraire.
  form.sos.hidden = !s;
  form.sos.replaceChildren(...(s ? [h('p', {}, h('b', {}, 'Avec carte SIM : '), s.sim), h('p', {}, h('b', {}, 'Sur la box : '), s.box)] : []));
  form.modifier.textContent = form.modifie ? 'Terminé' : 'Modifier le texte';
  relire(form.qui, c.pour === 'tous' ? 'Vu par tous les proches' : 'Vu par les responsables seulement', 'Changer');
  relire(form.mail, c.courriel ? `Avec un e-mail à ${combien(etat.personnes, 'responsable')}` : 'Sans e-mail', 'Changer');
  form.reste.hidden = !['autre', 'actuel'].includes(modele);
  relire(form.reste, c.panne ? 'Reste jusqu\'à « C\'est réparé »' : 'Part tout seul après 3 jours', 'Changer');
  form.envoyer.textContent = etat.familles ? `Envoyer à ${combien(etat.familles, 'famille')}` : 'Envoyer';
}

// Changer d'écran : on repart du haut, et le clavier avec.
function aller(ou) {
  vue = ou;
  dessiner();
  const zone = document.getElementById('prevenir');
  if (zone.getBoundingClientRect().top < 0) zone.scrollIntoView({ block: 'start' });
  (ou === 'relire' ? form.modifie ? form.titre : form.question : form.haut.querySelector('h2'))?.focus({ preventScroll: true });
}

function complet() {
  const c = contenu();
  form.erreur.textContent = c.titre && c.texte ? '' : 'Écrivez un titre et un message.';
  if (c.titre && c.texte) return c;
  form.modifie = true;
  dessinerRelire();
  (c.titre ? form.texte : form.titre).focus();
  return null;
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
function poser(nom, contenuVu, fabriquer) {
  const cle = JSON.stringify(contenuVu);
  if (poses[nom] === cle) return;
  poses[nom] = cle;
  form[nom].replaceChildren(...(contenuVu ? fabriquer() : []));
}

const estPanne = (m) => m.panne ?? Boolean(m.sorte || /panne/i.test(m.titre)); // panne : dit par le serveur (annonces.js)

function ecranEnCours(vu, m) {
  return [
    h('div', { class: estPanne(vu) ? 'pv-vu panne' : 'pv-vu' },
      h('p', { class: 'pv-etat' }, vu.pour === 'responsables' ? 'Les responsables voient ce message' : 'Les familles voient ce message'),
      h('h2', { tabindex: '-1' }, vu.titre),
      h('p', { class: 'pv-petit' }, `Depuis ${quand(vu.depuisLe || vu.le).replace(' à ', ', ')}`),
      estPanne(vu) || !vu.jusqua ? null : h('p', { class: 'pv-petit' }, `Jusqu'au ${jour(vu.jusqua)}`),
      m ? h('p', { class: 'pv-petit pv-compte', role: 'status' }) : null),
    estPanne(vu)
      ? h('button', { type: 'button', class: 'primary pv-gros pv-vert', onclick: () => preparer('repare') }, dessin('fait'), vu.pour === 'responsables' ? 'C\'est réparé, le leur dire' : 'C\'est réparé, le dire à tous')
      : h('button', { type: 'button', class: 'primary pv-gros pv-annoncer', onclick: () => aller('choix') }, 'Annoncer une panne'),
    ligne('Corriger ce message', '›', () => preparer('actuel')),
    estPanne(vu) ? ligne('Annoncer une autre panne', '›', () => aller('choix')) : null,
    ligne('Retirer sans rien envoyer', '›', retirer),
  ];
}

function ecranChoix(vu, reparable) {
  return [
    vu ? boutonRetour(() => aller('accueil')) : null,
    h('h2', { tabindex: '-1' }, 'Qu\'est-ce qui est en panne\u00a0?'),
    h('div', { class: 'pv-choix' }, MODELES.filter(([cle]) => DESSINS[cle]).map(([cle, nom]) => h('button', { type: 'button', class: 'pv-panne', 'data-modele': cle, onclick: () => preparer(cle) }, dessin(cle), h('b', {}, nom), h('em', { 'aria-hidden': 'true' }, '›')))),
    reparable ? ligne('Dire que c\'est réparé', '›', () => preparer('repare'), { 'data-modele': 'repare' }) : null,
    ligne('Écrire un autre message', '›', () => preparer('autre'), { 'data-modele': 'autre' }),
  ];
}

function dessiner() {
  const zone = document.getElementById('prevenir');
  const vu = etat.enCours;
  if (!vu && vue === 'choix') vue = 'accueil';
  const m = vu && etat.messages.find((x) => x.id === vu.id);
  const anciens = etat.messages.filter((x) => !vu || x.id !== vu.id);
  if (form.zone.parentNode !== zone) zone.replaceChildren(form.haut, form.zone, form.bas);
  form.zone.hidden = vue !== 'relire';
  form.haut.hidden = form.bas.hidden = vue === 'relire';
  dessinerRelire();
  const choix = !vu || vue === 'choix';
  const reparable = !vu && Boolean(etat.messages[0]?.sorte);
  poser('haut', [choix, vu, Boolean(m), reparable, jour(Date.now())], () => (choix ? ecranChoix(vu, reparable) : ecranEnCours(vu, m)).filter(Boolean));
  const compte = form.haut.querySelector('.pv-compte');
  if (compte && m) {
    if (compte.textContent !== courriels(m)) compte.textContent = courriels(m);
    compte.classList.toggle('rate', m.echecs > 0);
  }
  const reste = anciens.length - montres;
  poser('bas', anciens.length > 0 && [anciens, montres], () => {
    const liste = h('div', { class: 'pv-bloc' },
      anciens.slice(0, montres).map((x) => h('div', { class: 'pv-ligne' }, h('b', {}, x.titre), h('span', {}, `${jour(x.le)} à ${heure(x.le)}`), h('span', { class: x.echecs ? 'rate' : null }, courriels(x)))),
      reste > 0 ? h('button', { type: 'button', class: 'pv-plus', onclick: () => { montres += 15; dessiner(); } }, `Voir ${Math.min(15, reste)} de plus`) : null);
    liste.hidden = !ouverts;
    const b = ligne('Déjà envoyés', ouverts ? 'Fermer' : '›', () => { ouverts = !ouverts; liste.hidden = !ouverts; b.setAttribute('aria-expanded', String(ouverts)); b.lastChild.textContent = ouverts ? 'Fermer' : '›'; }, { 'aria-expanded': String(ouverts) });
    return [b, liste];
  });
}

function preparer(cle) {
  retour = vue;
  choisirModele(cle);
  form.vuId = etat.enCours?.id || null;
  form.modifie = cle === 'actuel' || !contenu().titre || !contenu().texte;
  aller('relire');
}

function recu(e) {
  if (e) {
    etat = e;
    luLe = Date.now();
    if (essaye && etat.messages.some((m) => m.id === essaye.id)) essaye = null; // arrivé : le renvoyer serait un nouveau message
  } else luLe = 0; // fait, mais pas relu
  document.dispatchEvent(new CustomEvent('annonce-lue', { detail: etat.aFaire || null }));
  dessiner();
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
document.addEventListener('visibilitychange', () => { if (etat && Date.now() - luLe > 60_000 && regarde()) lire(true).catch(suivre); });

function lire(discret = false) {
  const n = ecritures;
  lecture = lecture || appeler('gestionAnnonce', { action: 'lire' }, { discret }).finally(() => { lecture = null; }).then((e) => (n === ecritures ? recu(e) : lire(true)));
  return lecture;
}

async function envoyer() {
  const c = complet();
  if (!c) return;
  const cle = JSON.stringify(c);
  if (essaye?.contenu !== cle) essaye = { contenu: cle, id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8).padEnd(6, '0')}` };
  const { id } = essaye;
  // Les e-mails partent derrière, même si la fenêtre a été fermée ; page fermée ou coupure : le serveur finit seul,
  // à l'heure suivante.
  const lancerCourriels = () => {
    const n = ecritures;
    if (c.courriel) appeler('gestionAnnonce', { action: 'courriels', id }, { discret: true }).then((e) => { if (n === ecritures) recu(e); }).catch(suivre);
  };
  const publie = (e) => {
    essaye = null;
    ecritures += 1;
    vue = 'accueil';
    suiviDepuis = 0;
    if (JSON.stringify(contenu()) === cle) recommencer(); // un autre texte commencé entre-temps reste là
    if (!e) etat = { ...etat, enCours: { id, titre: c.titre, texte: c.texte, sorte: c.sorte, pour: c.pour, panne: c.panne, le: Date.now() }, aFaire: null }; // parti, mais pas relu
    recu(e);
    lancerCourriels();
  };
  // Quelqu'un d'autre a pu envoyer entre-temps : on ne remplace que le message qu'on avait sous les yeux.
  const travail = async () => {
    const e = await appeler('gestionAnnonce', { action: 'lire' }, { discret: true });
    const autre = e?.enCours;
    if (autre && autre.id !== id && autre.id !== form.vuId) {
      recu(e);
      throw new Error(`Un autre message vient d'être envoyé : « ${autre.titre} ». Fermez, puis vérifiez le vôtre.`);
    }
    publie(await appeler('gestionAnnonce', { action: 'envoyer', id, ...c }));
  };
  // Le texte vient d'être relu juste au-dessus : la question ne redit que le titre et à qui.
  const fait = await confirmerEtFaire(`${form.envoyer.textContent} ?\n**${c.titre}**\n${c.pour === 'responsables' ? 'Dans l\'appli des responsables' : 'Dans l\'appli de tous les proches'}${c.courriel ? `, et par e\u2011mail à ${combien(etat.personnes, 'responsable')}` : ', sans e\u2011mail'}.${etat.enCours ? `\nIl remplace « ${etat.enCours.titre} ».` : ''}`, {
    oui: 'Envoyer', enCours: 'Envoi…', fait: 'Message envoyé', erreur: messageErreur,
    travail,
  });
  if (fait) aller('accueil');
  form.vuId = etat.enCours?.id || null; // l'autre message a été vu : on peut choisir de le remplacer
  // Réponse perdue, puis fenêtre fermée : le message est peut-être bien parti.
  if (!fait && essaye?.id === id) lire(true).then(() => { if (etat.enCours?.id === id) publie(etat); }).catch(() => null);
}

function essai() {
  const c = complet();
  if (c) confirmerEtFaire('Envoyer un essai ?\nL\'e-mail arrive seulement chez vous.', { oui: 'Envoyer', enCours: 'Envoi…', fait: 'Essai envoyé', erreur: messageErreur,
    travail: () => appeler('gestionAnnonce', { action: 'essai', ...c }) });
}

async function retirer() {
  const { id } = etat.enCours;
  const fait = await confirmerEtFaire('Retirer ce message ?\nIl disparaît de l\'appli, et les e-mails pas encore partis ne partent plus.', { oui: 'Retirer', danger: true, enCours: 'Un instant…', fait: 'Message retiré', erreur: messageErreur,
    travail: async () => { const e = await appeler('gestionAnnonce', { action: 'retirer', id }); ecritures += 1; vue = 'accueil'; if (!e) etat = { ...etat, enCours: null, aFaire: null }; recu(e); } });
  if (fait) aller('accueil');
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
