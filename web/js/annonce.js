// Message de Papote à toutes les familles (Tanguy, 30/12), par exemple en cas de panne : une ligne en haut de l'accueil,
// la toucher ouvre le message. Écrit par l'admin (functions/annonces.js) dans config/annonce, que tout proche connecté
// peut lire ; il s'en va quand Papote le retire, au bout de 3 jours, ou sur ce téléphone après « J'ai compris ».
import { db, doc, onSnapshot } from './firebase.js';
import { heureServeur } from './appel.js';
import { dialog, heureFr } from './ui.js';

const CLE = 'papote.annonce';
let annonce = null;
let famille = () => null;
let arreter = null;
let ligne = null;
let compris = null; // gardé aussi ici : un téléphone qui refuse la mémoire locale ne remontre pas le message

const dejaCompris = (id) => { if (compris === id) return true; try { return localStorage.getItem(CLE) === id; } catch (e) { return false; } };

// Ni après un décès ou un retour, ni pendant une hospitalisation, ni abonnement arrêté. Une famille suspendue
// (impayé) la voit : une panne la concerne aussi, seul l'e-mail ne lui est pas envoyé.
export function aMontrer(a, f, maintenant) {
  if (!a || typeof a.titre !== 'string' || !a.titre || !(a.jusqua > maintenant) || !f) return false;
  const etat = f.fin?.etat;
  if (etat === 'deces' || etat === 'retour' || f.abonnement?.statut === 'resilie') return false;
  return !(etat === 'hospitalisation' && Number(f.fin.jusqua) > maintenant);
}

function quand(ms) {
  const d = new Date(ms);
  const jour = d.toDateString() === new Date(heureServeur()).toDateString() ? 'aujourd\'hui'
    : `le ${d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' }).replace(/^1 /, '1er ')}`;
  return `Papote, ${jour} à ${heureFr(d)}`;
}

async function ouvrir() {
  const a = annonce;
  if (!a) return;
  const date = document.createElement('p');
  date.className = 'annonce-date';
  date.textContent = quand(a.le);
  const ok = await dialog(String(a.texte || ''), [{ label: 'J\'ai compris', value: true, cls: 'primary' }], { title: a.titre, icone: 'info', cls: 'annonce-fenetre', corps: date });
  if (!ok) return;
  compris = a.id;
  try { localStorage.setItem(CLE, a.id); } catch (e) { /* gardé en mémoire */ }
  majAnnonce();
}

// Au changement du message ou de la famille, et chaque minute (fin des 3 jours).
export function majAnnonce() {
  const visible = aMontrer(annonce, famille(), heureServeur()) && !dejaCompris(annonce.id);
  if (!visible) { if (ligne) ligne.hidden = true; return; }
  if (!ligne) {
    ligne = document.createElement('p');
    ligne.id = 'annonce';
    ligne.className = 'activity calme une-ligne';
    ligne.setAttribute('role', 'button');
    ligne.tabIndex = 0;
    ligne.addEventListener('click', ouvrir);
    ligne.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); ouvrir(); } });
    document.getElementById('activity').before(ligne);
  }
  if (ligne.dataset.texte !== annonce.titre) {
    ligne.dataset.texte = annonce.titre;
    ligne.textContent = annonce.titre;
    ligne.insertAdjacentHTML('beforeend', '<svg class="activity-chev" aria-hidden="true"><use href="#i-chev"/></svg>');
  }
  ligne.hidden = false;
}

export function suivreAnnonce(lireFamille) {
  famille = lireFamille;
  if (arreter) { majAnnonce(); return; }
  arreter = onSnapshot(doc(db, 'config', 'annonce'), (s) => { annonce = s.exists() ? s.data() : null; majAnnonce(); },
    (e) => { console.warn('Message de Papote illisible', e?.code); arreter = null; });
}

export function arreterAnnonce() {
  arreter?.();
  arreter = null;
  annonce = null;
  majAnnonce();
}
