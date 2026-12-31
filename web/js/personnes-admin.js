// Réglages > Personnes (21/12, Tanguy : « une personne pour les colis, une pour le stock, une pour la compta ») :
// qui a accès à l'admin et à quels espaces. Responsable ou propriétaire seulement (serveur : functions/droits-admin.js,
// fonction adminPersonnes). Le propriétaire (badge d'origine) n'est pas sur la liste : il garde tout, intouchable.
import { dialog } from './ui.js';
import { appeler, messageErreur, signalerChangement } from './gestion-api.js';
import { demander, prevenir, annoncer, menuPoints } from './dialogue.js';
import { ESPACES, NOMS_ESPACES, mesDroits, roleAffiche } from './droits.js';
import { chargerDemo } from './demo-admin.js';
import { getApp } from 'https://www.gstatic.com/firebasejs/12.19.0/firebase-app.js';
import { getAuth } from 'https://www.gstatic.com/firebasejs/12.19.0/firebase-auth.js';

const $ = (id) => document.getElementById(id);
const DETAILS = {
  exploitation: 'Clients, familles, résiliations, site',
  stock: 'Colis, tablettes, cartes SIM, achats',
  compta: 'Dépenses, factures, déclarations',
};

function h(tag, attrs = {}, ...enfants) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v); else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...enfants.flat().filter((x) => x != null && x !== false));
  return el;
}

const etiquette = (texte, gris = false) => h('span', { class: `badge-espace${gris ? ' gris' : ''}` }, texte);
const etiquettesDe = (p) => (p.responsable ? [etiquette('Responsable')] : (p.espaces || []).map((e) => etiquette(NOMS_ESPACES[e] || e)));

let personnes = null;
let enCours = false;

function ligne({ initiale, nom, detail, etiquettes, actions }) {
  return h('li', { class: 'personne-admin' },
    h('span', { class: 'nav-avatar', 'aria-hidden': 'true' }, initiale),
    h('div', { class: 'personne-texte' }, h('strong', {}, nom), h('span', { class: 'muted small' }, detail)),
    h('div', { class: 'personne-etiquettes' }, ...etiquettes),
    actions ? menuPoints(actions, `Actions pour ${nom}`) : null);
}

function dessiner() {
  const liste = $('personnes-liste');
  if (!liste) return;
  const moi = getAuth(getApp('admin')).currentUser;
  const d = mesDroits();
  const nomMoi = moi ? ((moi.displayName || '').trim().split(/\s+/)[0] || moi.email.split('@')[0]) : '';
  const lignes = [];
  if (moi && d.proprietaire) {
    lignes.push(ligne({ initiale: nomMoi.charAt(0).toUpperCase(), nom: `${nomMoi} (vous)`, detail: moi.email, etiquettes: [etiquette(roleAffiche(), true)] }));
  }
  for (const p of personnes || []) {
    const vous = moi && p.email === (moi.email || '').toLowerCase();
    const detail = `${p.email} · ${p.uid ? 'connectée' : 'pas encore connectée'}`;
    lignes.push(ligne({
      initiale: (p.prenom || '?').charAt(0).toUpperCase(),
      nom: `${p.prenom}${p.nom ? ` ${p.nom}` : ''}${vous ? ' (vous)' : ''}`,
      detail,
      etiquettes: etiquettesDe(p),
      actions: vous ? null : [
        { libelle: 'Modifier ses accès', faire: () => fenetre(p) },
        { libelle: 'Retirer l\'accès', danger: true, faire: () => retirer(p) },
      ],
    }));
  }
  if (personnes && !personnes.length && !d.proprietaire) lignes.push(h('li', { class: 'vide muted small' }, 'Personne d\'autre pour le moment.'));
  liste.replaceChildren(...lignes);
}

// PC reliés (functions/postes.js) : rien ne s'affiche tant qu'il n'y en a pas.
const leJour = (ms) => new Date(ms).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }).replace(/^1 /, '1er ');
async function chargerPostes() {
  const { postes = [] } = await appeler('gestionPoste', { action: 'lister' });
  $('carte-postes').hidden = !postes.length;
  $('postes-liste').replaceChildren(...postes.map((p) => ligne({
    initiale: 'PC', nom: p.nom, detail: `${p.attente ? 'Demandé' : 'Relié'} par ${p.qui} le ${leJour(p.creeLe)}${p.vuePar ? ` · Dernière utilisation : ${p.vuePar}, le ${leJour(p.vueLe)}` : ''}`, etiquettes: p.attente ? [etiquette('À autoriser')] : [],
    actions: [p.attente ? { libelle: 'Autoriser ce PC', faire: () => autoriserPoste(p) } : null, { libelle: p.attente ? 'Ne pas autoriser' : 'Retirer ce PC', danger: true, faire: () => retirerPoste(p) }].filter(Boolean),
  })));
}
async function autoriserPoste(p) {
  try {
    await appeler('gestionPoste', { action: 'autoriser', id: p.id });
    await chargerPostes();
    signalerChangement();
    annoncer('PC autorisé');
  } catch (e) {
    prevenir(messageErreur(e));
  }
}
async function retirerPoste(p) {
  if (!p.attente && !await demander(`Retirer « ${p.nom} » ?\n\nCe PC ne pourra plus installer de tablette. Il pourra être relié de nouveau.`, { oui: 'Retirer', danger: true })) return;
  try {
    await appeler('gestionPoste', { action: 'retirer', id: p.id });
    await chargerPostes();
    signalerChangement();
    annoncer(p.attente ? 'PC pas autorisé' : 'PC retiré');
  } catch (e) {
    prevenir(messageErreur(e));
  }
}

export async function chargerPersonnes() {
  if (!$('personnes-liste') || !mesDroits().responsable || enCours) return;
  enCours = true;
  chargerDemo();
  try {
    personnes = (await appeler('adminPersonnes', { action: 'lister' })).personnes || [];
    $('personnes-erreur').hidden = true;
    dessiner();
    await chargerPostes();
  } catch (e) {
    $('personnes-erreur').textContent = messageErreur(e);
    $('personnes-erreur').hidden = false;
  } finally {
    enCours = false;
  }
}

// Fenêtre « Ajouter une personne » / « Modifier ses accès » : prénom, adresse, espaces (ou Responsable).
function fenetre(p = null) {
  const champ = (id, libelle, valeur, type = 'text') => h('label', { class: 'champ-personne', for: id },
    h('span', {}, libelle),
    h('input', { id, type, value: valeur || '', autocomplete: 'off', ...(type === 'email' ? { autocapitalize: 'off', spellcheck: 'false' } : {}), ...(p && type === 'email' ? { readonly: true } : {}) }),
    h('span', { class: 'erreur-champ', hidden: true }));
  const prenom = champ('pa-prenom', 'Prénom', p && p.prenom);
  const email = champ('pa-email', 'Adresse e-mail (compte Google)', p && p.email, 'email');
  const caseEspace = (valeur, titre, detail, coche) => h('label', { class: 'case-espace' },
    h('input', { type: 'checkbox', value: valeur, checked: coche }),
    h('span', {}, h('strong', {}, titre), h('span', { class: 'muted small' }, detail)));
  const cases = ESPACES.map((e) => caseEspace(e, NOMS_ESPACES[e], DETAILS[e], !!(p && (p.responsable || (p.espaces || []).includes(e)))));
  const resp = caseEspace('responsable', 'Responsable', 'Tout, plus les réglages et les personnes', !!(p && p.responsable));
  const erreurCases = h('p', { class: 'erreur-champ', hidden: true }, 'Cochez au moins un espace.');
  const caseResp = resp.querySelector('input');
  const synchro = () => cases.forEach((c) => { const i = c.querySelector('input'); i.disabled = caseResp.checked; if (caseResp.checked) i.checked = true; });
  caseResp.addEventListener('change', synchro);
  synchro();
  const corps = h('div', { class: 'form-personne' }, prenom, email,
    h('p', { class: 'titre-cases' }, 'Ce qu\'elle peut voir et faire'), h('div', { class: 'cases-espaces' }, ...cases, resp), erreurCases);
  let api = null;
  const montrerErreur = (bloc, texte) => { const e = bloc.classList.contains('erreur-champ') ? bloc : bloc.querySelector('.erreur-champ'); e.textContent = texte || e.textContent; e.hidden = !texte; };
  const envoyer = async (bouton) => {
    const valeurs = {
      action: p ? 'modifier' : 'ajouter',
      prenom: prenom.querySelector('input').value.trim(),
      email: email.querySelector('input').value.trim().toLowerCase(),
      responsable: caseResp.checked,
      espaces: cases.map((c) => c.querySelector('input')).filter((i) => i.checked).map((i) => i.value),
    };
    montrerErreur(prenom, valeurs.prenom ? '' : 'Le prénom manque.');
    montrerErreur(email, /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(valeurs.email) ? '' : 'Adresse e-mail à vérifier.');
    erreurCases.hidden = valeurs.responsable || valeurs.espaces.length > 0;
    if (!valeurs.prenom || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(valeurs.email) || !erreurCases.hidden) return;
    bouton.disabled = true;
    try {
      const r = await appeler('adminPersonnes', valeurs);
      api.fermer(true);
      await chargerPersonnes();
      if (p) annoncer('Accès modifiés');
      else {
        prevenir(`${valeurs.prenom} est ajoutée.\n\nEnvoyez-lui l'adresse de l'admin : **${location.origin}${location.pathname}**\nElle se connecte avec Google, avec ${valeurs.email}.${r && r.active ? '' : '\nSes accès seront prêts à sa première connexion.'}`);
      }
    } catch (e) {
      bouton.disabled = false;
      erreurCases.textContent = messageErreur(e);
      erreurCases.hidden = false;
    }
  };
  dialog(p ? `Modifier les accès de ${p.prenom}` : 'Ajouter une personne\nElle se connecte avec Google, avec son adresse.', [
    { label: 'Annuler', value: false, cls: 'secondary' },
    { label: p ? 'Enregistrer' : 'Ajouter', cls: 'primary', action: (b) => envoyer(b) },
  ], { corps, cls: 'dialog-admin dialog-personne', api: (a) => { api = a; } });
  setTimeout(() => (p ? caseResp : prenom.querySelector('input')).focus(), 0);
}

async function retirer(p) {
  if (!await demander(`Retirer l'accès de ${p.prenom} ?\n\nElle ne pourra plus ouvrir l'admin. Ce qu'elle a fait reste dans l'historique.`, { oui: 'Retirer', danger: true })) return;
  try {
    await appeler('adminPersonnes', { action: 'retirer', email: p.email });
    await chargerPersonnes();
    annoncer('Accès retiré');
  } catch (e) {
    prevenir(messageErreur(e));
  }
}

document.addEventListener('click', (e) => {
  if (e.target.closest('#btn-ajouter-personne')) fenetre();
});
const surPage = () => /^#outils\/personnes/.test(location.hash) || (location.hash.startsWith('#outils') && document.querySelector('[data-panneau="outils"] .onglets button[data-onglet="personnes"].actif'));
const peutEtre = () => { if (surPage()) chargerPersonnes(); };
window.addEventListener('hashchange', peutEtre);
window.addEventListener('droits-admin', peutEtre);
document.addEventListener('click', (e) => { if (e.target.closest('[data-panneau="outils"] .onglets button[data-onglet="personnes"]')) setTimeout(chargerPersonnes, 0); });
// Connexion déjà faite avant l'écoute ci-dessus : la liste restait vide jusqu'au toucher suivant (29/12).
if ($('dashboard') && !$('dashboard').hidden) peutEtre();
