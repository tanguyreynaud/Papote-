// Liste d'attente du site (Site internet > Liste d'attente, Tanguy 29/12) : combien attendent, qui, et l'envoi que Papote
// fait seul (functions/liste-attente.js : 2 personnes par tablette en vente, les suivantes 2 jours après).
// « Plus gros, moins de choses » : un grand chiffre, une ligne, trois personnes, le reste derrière « Voir ».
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
const court = (ms) => new Date(ms).toLocaleDateString('fr-FR', { ...PARIS, day: '2-digit', month: '2-digit' });
const quand = (ms) => new Date(ms).toLocaleDateString('fr-FR', { ...PARIS, weekday: 'long', day: 'numeric', month: 'long' }).replace(/(^| )1 /, '$11er ');
const heure = (ms) => Number(new Date(ms).toLocaleTimeString('en-GB', { ...PARIS, hour: '2-digit' }).slice(0, 2));
const numero = (t) => t.replace(/\D/g, '').replace(/(\d\d)(?=\d)/g, '$1 ');
const MONTREES = 5; // 5, puis « Voir 5 de plus » (Tanguy 31/12 : 4 ou 5 lignes au plus)

let etat = null;
let luLe = 0;
let enCours = false;
const enEntier = new Map(); // bloc → combien de lignes montrées (3, puis 15 de plus, 30/12)
let prevenusOuverts = false;

// L'état en une phrase : [couleur, texte].
export function phrase(e, maintenant = Date.now()) {
  if (e.arrete) return ['orange', 'Envoi arrêté.'];
  if (!e.ouvert) return ['', 'Rien ne part tant que les commandes sont fermées.'];
  if (e.libres < 1) return ['', 'E-mail automatique dès qu\'une tablette est en vente.'];
  if (!e.personnes.some((p) => p.etat === 'attend')) return ['vert', 'Envoi automatique.'];
  // Les e-mails partent à l'heure pile, de 9 h à 20 h.
  let le = Math.max(e.prochainLe || 0, maintenant);
  while (heure(le) < 9 || heure(le) >= 20) le += 3600e3;
  if (!e.prochainLe && le === maintenant) return ['vert', 'Prochain e-mail : dans l\'heure.'];
  return ['vert', court(le) === court(maintenant) ? 'Prochain e-mail : aujourd\'hui.' : `Prochain e-mail : ${quand(le)}.`];
}

function ligne(p) {
  const [texte, classe] = { commande: ['A commandé', 'vert'], prevenu: [`Prévenu le ${court(p.prevenuLe || 0)}`, ''], echec: ['E-mail refusé', 'rouge'] }[p.etat] || [court(p.inscritLe), 'date'];
  return h('div', { class: 'at-ligne' },
    h('span', { class: 'at-nom' }, h('b', {}, p.email), p.telephone ? h('a', { href: `tel:${p.telephone}` }, numero(p.telephone)) : null),
    h('span', { class: `at-etat ${classe}` }, texte));
}

function bloc(cle, personnes) {
  const n = personnes.length <= MONTREES + 1 ? personnes.length : (enEntier.get(cle) || MONTREES);
  const reste = personnes.length - n;
  return h('div', { class: 'at-bloc' }, personnes.slice(0, n).map(ligne),
    reste > 0 ? h('button', { type: 'button', class: 'at-plus', onclick: () => { enEntier.set(cle, n + MONTREES); dessiner(); } }, `Voir ${Math.min(MONTREES, reste)} de plus`) : null);
}

function dessiner() {
  const zone = document.getElementById('liste-attente');
  const attendent = etat.personnes.filter((p) => p.etat === 'attend' || p.etat === 'echec');
  const n = attendent.length;
  const prevenus = etat.personnes.filter((p) => p.etat === 'prevenu' || p.etat === 'commande').sort((a, b) => (b.prevenuLe || 0) - (a.prevenuLe || 0));
  const [couleur, texte] = phrase(etat);
  zone.replaceChildren(...[
    h('p', { class: 'at-total' }, h('b', {}, String(n)), h('span', {}, n > 1 ? 'personnes attendent' : 'personne attend')),
    h('p', { class: 'at-phrase' }, h('i', { class: couleur }), texte),
    h('div', { class: 'at-boutons no-print' },
      h('button', { type: 'button', class: etat.arrete ? 'primary' : 'secondary', onclick: basculer }, etat.arrete ? 'Reprendre l\'envoi' : 'Arrêter l\'envoi'),
      h('button', { type: 'button', class: 'secondary', onclick: essai }, 'M\'envoyer un essai')),
    n ? bloc('attendent', attendent) : null,
    prevenus.length ? h('button', { type: 'button', class: `at-titre${prevenusOuverts ? ' ouvert' : ''}`, 'aria-expanded': String(prevenusOuverts),
      onclick: () => { prevenusOuverts = !prevenusOuverts; dessiner(); } }, 'Déjà prévenus', h('span', {}, String(prevenus.length)), h('em', { 'aria-hidden': 'true' })) : null,
    prevenus.length && prevenusOuverts ? bloc('prevenus', prevenus) : null,
  ].filter(Boolean));
}

async function basculer() {
  const arreter = !etat.arrete;
  await confirmerEtFaire(arreter ? 'Arrêter l\'envoi ?\nPersonne ne sera prévenu jusqu\'à ce que vous le repreniez.' : 'Reprendre l\'envoi ?\nPapote préviendra les premiers inscrits dès qu\'une tablette est en vente.', {
    oui: arreter ? 'Arrêter' : 'Reprendre', enCours: 'Un instant…', fait: arreter ? 'Envoi arrêté' : 'Envoi repris', erreur: messageErreur,
    travail: async () => { etat = await appeler('gestionListeAttente', { action: arreter ? 'arreter' : 'reprendre' }); luLe = Date.now(); dessiner(); },
  });
}

const essai = () => confirmerEtFaire('Envoyer un essai ?\nL\'e-mail arrive seulement chez vous.', {
  oui: 'Envoyer', enCours: 'Envoi…', fait: 'Essai envoyé', erreur: messageErreur, travail: () => appeler('lancementListeAttente', { test: true }),
});

// Appelée à chaque affichage de l'onglet : relue en fond si elle date de plus d'une minute.
export async function montrerListeAttente() {
  const zone = document.getElementById('liste-attente');
  if (enCours || (etat && Date.now() - luLe < 60_000)) return;
  if (!etat) zone.replaceChildren(h('div', { role: 'status', 'aria-label': 'Chargement' }, h('span', { class: 'fantome-ligne' }), h('span', { class: 'fantome-ligne' }), h('span', { class: 'fantome-ligne' })));
  enCours = true;
  try {
    etat = await appeler('gestionListeAttente', { action: 'lire' });
    luLe = Date.now();
    dessiner();
  } catch (e) {
    if (!etat) { const p = h('p', { class: 'error' }); zone.replaceChildren(p); afficherErreur(p, e); }
  } finally { enCours = false; }
}
