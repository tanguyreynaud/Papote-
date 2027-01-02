// Espace d'administration (admin.html) : familles et tablettes, envois et retours de commandes,
// transfert des anciennes photos et vidéos vers Storage. Le stock, les factures et la comptabilité
// sont dans gestion.js, sur la même page.
// Une app Firebase à part (« admin ») : la connexion Google ne touche pas à la famille de ce navigateur.
import './retour.js';
import './clavier.js';
import { pasInstallee } from './colis.js';
import { surPc, lireTablette } from './installer-pc.js';
import { habillerLesListes } from './listes.js';
import { rangerTableau } from './tableaux.js';
import { garderLesNomsEntiers } from './ui.js';
import { reseauConseille, BLOCAGES_SIM, blocagesFaits, CASE_HORS_FORFAIT, horsForfaitBloque } from './sim.js';
import { demander, saisir, prevenir, menuPoints, patienter, annoncer, boutonCharge, ligneModifiable, faitEnGras, proposerAnnuler, modifierCarte } from './dialogue.js';
import { initializeApp } from 'https://www.gstatic.com/firebasejs/12.19.0/firebase-app.js';
import {
  getAuth, GoogleAuthProvider, signInWithPopup, signInWithCustomToken, onAuthStateChanged, signOut,
} from 'https://www.gstatic.com/firebasejs/12.19.0/firebase-auth.js';
import {
  getFirestore, collection, collectionGroup, query, where, orderBy, limit,
  getDocs, getDoc, doc, writeBatch, getCountFromServer, deleteDoc, updateDoc, increment,
} from 'https://www.gstatic.com/firebasejs/12.19.0/firebase-firestore.js';
import {
  getStorage, ref, uploadBytes, getDownloadURL,
} from 'https://www.gstatic.com/firebasejs/12.19.0/firebase-storage.js';
import { getFunctions, httpsCallable } from 'https://www.gstatic.com/firebasejs/12.19.0/firebase-functions.js';
import { refreshSim } from './sim.js';
import { silenceTolereMs } from './silence.js';
import { appeler, donnees, signalerChangement, afficherErreur, lienErreur, lienOnglet, messageErreur } from './gestion-api.js';
import { ouvrirParcours } from './parcours.js';
import { listeQuantites, oublies, prevusParColis, quantitesEnClair } from './quantites.js';
import { poserDroits, roleAffiche, appliquerDroits } from './droits.js';
import { carteHistorique } from './historique.js';
import { blocImpaye, estImpaye } from './impaye.js';

// Geste fait directement dans la base (nom, responsables, proches) : noté dans l'historique de la famille par le
// serveur (functions/historique-admin.js). Sans attendre : une panne de l'historique ne bloque pas le geste.
const noterGeste = (fid, geste, extra = {}) => appeler('gestionHistorique', { fid, geste, ...extra }).catch(() => null);

// Listes, dates et mois au style Papote, comme dans l'app (listes.js).
garderLesNomsEntiers();
habillerLesListes();

// Version en ligne, écrite à la publication : « Version du 02/11 à 21 h 05 · d1e42b0 » (rien si absente).
fetch('/version.json', { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)).then((v) => {
  const d = v && v.date ? new Date(v.date) : null;
  if (!d || Number.isNaN(d.getTime())) return;
  const deux = (n) => String(n).padStart(2, '0');
  const el = document.getElementById('version-admin');
  el.textContent = `Version du ${deux(d.getDate())}/${deux(d.getMonth() + 1)} à ${d.getHours()} h ${deux(d.getMinutes())}${v.sha ? ` · ${v.sha}` : ''}`;
  el.hidden = false;
}).catch(() => {});

const app = initializeApp({
  apiKey: 'AIzaSyAvoivJR8p-u2VxUWzlyHzTgP20-5ZG_-E',
  // Page Google : « pour continuer vers connexion.mapapote.fr » sur les adresses de Papote (ap29, 18/12), comme l'appli.
  authDomain: /(^|\.)mapapote\.fr$/.test(location.hostname) ? 'connexion.mapapote.fr' : 'papote-famille.firebaseapp.com',
  projectId: 'papote-famille',
  storageBucket: 'papote-famille.firebasestorage.app',
  messagingSenderId: '807031084851',
  appId: '1:807031084851:web:b8048e2952cb1e893b1046',
}, 'admin');
const auth = getAuth(app);
// Base et bucket : ceux d'origine, ou ceux que config/base (dans la base d'origine) désigne après la
// bascule en Europe ({ database: 'eu', bucket: 'papote-famille-eu' }). Lu une fois, avant tout chargement.
let db = getFirestore(app);
let storage = getStorage(app);
let baseChoisie = null;
function choisirBase() {
  baseChoisie = baseChoisie || getDoc(doc(db, 'config', 'base')).then((snap) => {
    const c = (snap.exists() && snap.data()) || {};
    if (typeof c.database === 'string' && c.database && c.database !== '(default)') db = getFirestore(app, c.database);
    if (typeof c.bucket === 'string' && c.bucket) storage = getStorage(app, `gs://${c.bucket}`);
  }).catch((err) => console.warn('config/base illisible, base d\'origine gardée', err));
  return baseChoisie;
}
const functions = getFunctions(app, 'europe-west1');

const $ = (id) => document.getElementById(id);
const IDLE_MS = 24 * 3600_000;

let families = [];

const toDate = (ts) => (ts && ts.toDate ? ts.toDate() : null);

function ago(date) {
  if (!date) return 'jamais';
  const min = Math.round((Date.now() - date.getTime()) / 60000);
  if (min < 2) return "à l'instant";
  if (min < 60) return `il y a ${min} min`;
  const h = Math.floor(min / 60);
  if (h < 48) return `il y a ${h} h`;
  return `il y a ${Math.floor(h / 24)} jours`;
}

// ---------- Connexion ----------

// Même correctif que la connexion de l'appli (Tanguy, 11/12) : fenêtre de Google fermée, Firebase attendait 8 s avant de
// rendre la main, et une fenêtre fermée exprès affichait « La connexion a échoué ». Le bouton revient 1,5 s après le
// retour sur l'admin ; une connexion qui aboutit ensuite se fait quand même (onAuthStateChanged).
$('btn-signin').addEventListener('click', async () => {
  $('signin-error').hidden = true;
  const essai = signInWithPopup(auth, new GoogleAuthProvider()).catch((err) => {
    if (err.code === 'auth/popup-closed-by-user' || err.code === 'auth/cancelled-popup-request') return;
    console.error(err);
    faitEnGras($('signin-error'), 'La connexion a échoué. Réessayez.');
    $('signin-error').hidden = false;
  });
  await Promise.race([essai, retourSurLaPage(1500)]);
});

// Résolue quand la page, quittée (fenêtre de Google au premier plan), revient au premier plan depuis `delai` ms.
function retourSurLaPage(delai) {
  return new Promise((fini) => {
    let parti = document.visibilityState === 'hidden' || !document.hasFocus();
    const fin = () => { removeEventListener('blur', quitte); removeEventListener('focus', revient); document.removeEventListener('visibilitychange', change); fini(); };
    const quitte = () => { parti = true; };
    const revient = () => { if (parti && document.visibilityState === 'visible') setTimeout(fin, delai); };
    const change = () => { if (document.visibilityState === 'hidden') quitte(); else revient(); };
    addEventListener('blur', quitte);
    addEventListener('focus', revient);
    document.addEventListener('visibilitychange', change);
  });
}

// Qui se déconnecte ne reçoit plus les notifications de l'admin sur ce téléphone (relecture admin-8, point 5).
$('btn-signout').addEventListener('click', async () => {
  if (!$('btn-notif-couper').hidden) {
    await Promise.race([import('./notif-admin.js').then((n) => n.couperNotif(appeler)), new Promise((ok) => setTimeout(ok, 4000))]).catch(() => {});
  }
  await signOut(auth);
  // Rien des clients ne reste en mémoire ni dans la page cachée, même si une relecture était en route.
  try { sessionStorage.removeItem('papote-admin-donnees'); } catch (e) { /* privé */ }
  location.reload();
});
// Plus de bouton « Actualiser » : les données se relisent après chaque action, quand on revient sur l'onglet après
// plus de 15 secondes ailleurs, et toutes les 2 minutes quand la page est à l'écran (gestion.js), sans rien montrer.
let quitteLe = 0;
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { quitteLe = Date.now(); return; }
  if (auth.currentUser && quitteLe && Date.now() - quitteLe > 15_000) {
    load();
    signalerChangement();
  }
});

// Seul un compte avec le badge administrateur (claim admin, posé côté serveur) entre dans l'admin. Un autre compte
// Google est déconnecté tout de suite et revient à l'écran de connexion avec une phrase claire (Tanguy, 20/11),
// au lieu d'arriver sur un tableau de bord vide. Les fonctions du serveur refusent de toute façon ses demandes.
// Personne ajoutée dans Réglages > Personnes de l'admin (21/12) : à sa 1re connexion, son badge n'est pas encore posé ;
// adminActiver le pose si son adresse (vérifiée par Google) est sur la liste, puis le jeton est relu.
const badge = async (user, relire = false) => (await user.getIdTokenResult(relire).catch(() => null))?.claims || {};
async function badgeAdmin(user) {
  let claims = await badge(user);
  if (claims.admin === true) return claims;
  const r = await httpsCallable(functions, 'adminActiver')({}).catch(() => null);
  if (r && r.data && r.data.ok) {
    // Le serveur ferme les autres connexions du compte avant de poser le badge : il en rend une neuve pour cette page.
    if (r.data.jeton) await signInWithCustomToken(auth, r.data.jeton).catch(() => null);
    claims = await badge(auth.currentUser || user, true);
  }
  return claims;
}
onAuthStateChanged(auth, async (user) => {
  const claims = user ? await badgeAdmin(user) : {};
  // Écran d'ouverture sauté au prochain rechargement seulement pour un compte admin connecté ; sinon tout est oublié
  // (données gardées pour la session comprises : jamais vues par un autre compte).
  const oublier = () => {
    try { localStorage.removeItem('papote-admin-deja'); sessionStorage.removeItem('papote-admin-donnees'); } catch (e) { /* privé */ }
    document.documentElement.classList.remove('deja');
  };
  if (!user || claims.admin !== true) oublier();
  else try { localStorage.setItem('papote-admin-deja', '1'); } catch (e) { /* privé */ }
  if (user && claims.admin !== true) {
    $('dashboard').hidden = true;
    $('signin').hidden = false;
    faitEnGras($('signin-error'), `Le compte ${user.email || ''} n'a pas accès à l'administration. Connectez-vous avec le compte administrateur.`);
    $('signin-error').hidden = false;
    await signOut(auth);
    return;
  }
  if (user) $('signin-error').hidden = true;
  $('signin').hidden = !!user;
  $('dashboard').hidden = !user;
  $('who').textContent = user ? user.email : '';
  // Bas du menu (21/12, Tanguy) : qui est connecté, en clair (prénom et nom, rôle), l'adresse en petit dessous.
  const nom = user ? ((user.displayName || '').trim() || user.email.split('@')[0]) : '';
  if ($('who-nom')) $('who-nom').textContent = nom;
  if ($('who-initiale')) $('who-initiale').textContent = nom ? nom.charAt(0).toUpperCase() : '';
  if (user) {
    poserDroits(claims);
    if ($('who-role')) $('who-role').textContent = roleAffiche();
    appliquerDroits();
    window.dispatchEvent(new Event('droits-admin'));
  }
  if (user) load();
});

// ---------- Familles et tablettes ----------

// Commandes payées sur le site, tablette à préparer (écrites par le serveur Stripe).
// Adresse de livraison : point relais Mondial Relay, ou adresse postale des anciennes commandes.
function livraisonTexte(c) {
  const l = c.livraison || {};
  if (l.transporteur === 'mondial-relay') {
    return `Point relais ${l.nom || ''} (n° ${l.id || '?'}) · ${[l.adresse, `${l.cp || ''} ${l.ville || ''}`.trim(), l.pays].filter(Boolean).join(', ')}${l.destinataire ? ` · retrait par ${l.destinataire}` : ''}`;
  }
  const a = l.adresse || {};
  const postale = [a.line1, a.line2, `${a.postal_code || ''} ${a.city || ''}`.trim(), a.country].filter(Boolean).join(', ');
  return postale ? `Adresse : ${postale}` : 'Adresse non fournie';
}

const lienSuivi = (c) => `https://www.mondialrelay.fr/suivi-de-colis/?numeroExpedition=${encodeURIComponent(c.suivi || '')}&codePostal=${encodeURIComponent(c.livraison?.cp || '')}`;

// Titre d'une commande dans les listes : un lien vers sa page.
function titreCommande(li, id, texte) {
  const a = document.createElement('a');
  a.className = 'titre-commande';
  a.href = `#commande/${encodeURIComponent(id)}`;
  a.textContent = texte;
  li.querySelector('strong').replaceChildren(a);
}

// Une ligne de liste = le nom du client ; la formule et l'adresse sont sur sa fiche (style du 20/11).
function orderHead(c) {
  return c.nom || c.email || 'Client';
}
// Toute la ligne ouvre la fiche (sauf ses boutons et ses liens).
function ligneVersFiche(li, id) {
  li.classList.add('cliquable');
  li.addEventListener('click', (e) => { if (!e.target.closest('a, button, input, label')) location.hash = `#commande/${encodeURIComponent(id)}`; });
}


// Tablettes à envoyer : chaque commande se prépare pas à pas (parcours), sans rien oublier.
async function loadOrders() {
  try {
    const snap = await getDocs(query(collection(db, 'commandes'), where('expedition', '==', 'a-preparer')));
    const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }))
      .sort((a, b) => (toDate(a.creeLe)?.getTime() || 0) - (toDate(b.creeLe)?.getTime() || 0));
    $('orders-empty').hidden = list.length > 0;
    $('orders').replaceChildren(...list.map((c) => {
      const li = document.createElement('li');
      li.innerHTML = '<strong></strong><span class="muted small"></span><span class="small adresse"></span>'
        + '<div class="envoi-suite"><span class="small avancement"></span><button type="button" class="primary small-btn"></button></div>';
      titreCommande(li, c.id, orderHead(c));
      ligneVersFiche(li, c.id);
      li.querySelector('.muted').textContent = `Commandé ${ago(toDate(c.creeLe))}${c.fid ? ' · famille créée' : ''}`;
      li.querySelector('.adresse').textContent = livraisonTexte(c);
      const p = c.preparation;
      const toutes = etapesEnvoi(c, {});
      const etat = { faits: {}, ...(p || {}) };
      const etapes = toutes.filter((e) => !e.saute || !e.saute(etat));
      const commencee = !!(p && Object.keys(p.faits || {}).length);
      const n = commencee ? etapeDeReprise(toutes, etat) : 0;
      li.querySelector('.avancement').textContent = commencee
        ? `Étape ${n + 1} sur ${etapes.length} : ${typeof etapes[n].titre === 'function' ? etapes[n].titre(etat) : etapes[n].titre}` : `Pas commencée · ${etapes.length} étapes`;
      const bouton = li.querySelector('button');
      bouton.textContent = commencee ? 'Reprendre la préparation' : 'Préparer l\'envoi';
      bouton.addEventListener('click', () => preparerEnvoi(c, bouton));
      li.dataset.commande = c.id;
      return li;
    }));
  } catch (err) {
    console.warn('Commandes illisibles', err);
    $('orders-empty').hidden = false;
  }
}

const avecTiret = (code) => String(code || '').replace(/^(.{4})(.{4})$/, '$1-$2');
// « à sortir de T-009 » : carte libérée d'une tablette mise de côté, encore dedans (Tanguy 31/12 : jamais gaspiller une carte).
const simTexte = (l) => (l ? [l.numero || `ICCID …${String(l.iccid || '').slice(-4)}`, l.operateur, l.aSortirDe && l.aSortirDe.ref ? `à sortir de ${l.aSortirDe.ref}` : null].filter(Boolean).join(' · ') : '');
const creer = (tag, attrs = {}, texte = '') => Object.assign(document.createElement(tag), attrs, texte ? { textContent: texte } : {});

// Carte « c'est fait » (style de « Relier à la famille », Tanguy 23/12) : coche verte, titre, une ligne dessous.
function carteFaite(titre, sous) {
  const carte = creer('div', { className: 'pc-reliee', role: 'status' });
  const lignes = creer('div');
  const ligne = creer('span');
  ligne.append(...(Array.isArray(sous) ? sous : [sous]).filter((x) => x != null && x !== ''));
  lignes.append(creer('strong', {}, titre), ligne);
  carte.append(creer('span', { className: 'pc-reliee-coche', ariaHidden: 'true' }, '✓'), lignes);
  return carte;
}

// « Préparer l'envoi » en 5 étapes (Tanguy, 24/12 ; 14 avant) : chaque étape réunit plusieurs anciennes étapes, qui en
// deviennent les parties, sur un seul écran. Aucun contrôle retiré : une étape n'est faite que quand chacune de ses
// parties l'est (pret, cases), et « C'est fait » valide les parties dans l'ordre (la tablette réservée avant la carte
// SIM, la carte testée avant la famille). Chaque partie faite est notée sous sa propre clé (faits.depot, faits.remise…
// que le serveur relit).
function etapeGroupee(cle, titre, texte, parties, options = {}) {
  const vues = (e) => parties.filter((p) => p && (!p.saute || !p.saute(e)));
  const valeur = (v, e) => (typeof v === 'function' ? v(e) : v);
  return {
    cle,
    titre,
    texte,
    bouton: options.bouton,
    saute: (e) => !vues(e).length,
    parties,
    contenu(zone, e, maj) {
      const liste = vues(e);
      for (const p of liste) {
        const bloc = creer('div', { className: 'pc-partie' });
        zone.append(bloc);
        if (p.sousTitre && liste.length > 1) bloc.append(creer('h4', { className: 'pc-sous-titre' }, p.sousTitre));
        const t = valeur(p.texte, e);
        if (t) bloc.append(creer('p', { className: p.sousTitre ? 'pc-texte' : 'pc-texte small' }, t));
        const dedans = creer('div', { className: 'pc-contenu' });
        // Passe « moins de touchers » (24/12) : la case à cocher seule devient une ligne à faire, et le bouton du bas
        // (« C'est fait », « Colis déposé ») vaut la coche. Même contrôle, un toucher de moins par case.
        const cases = (valeur(p.cases, e) || []).map((texteCase) => {
          // Case qui engage de l'argent (hors-forfait, une fois par carte) : gardée à cocher.
          if (p.garderCase) {
            const l = creer('label', { className: 'pc-case' });
            const coche = creer('input', { type: 'checkbox', checked: !!(e.faits && e.faits[p.cle]) });
            coche.addEventListener('change', maj);
            l.append(coche, creer('span', {}, texteCase));
            return l;
          }
          const l = creer('p', { className: 'pc-rappel' });
          l.append(creer('span', { className: 'pc-rappel-puce', ariaHidden: 'true' }, '›'), creer('span', {}, texteCase));
          return l;
        });
        const caseZone = cases.length ? creer('div', { className: 'pc-cases' }) : null;
        if (caseZone) caseZone.append(...cases);
        bloc.append(...(p.apres ? [caseZone, dedans] : [dedans, caseZone]).filter(Boolean));
        if (p.contenu) p.contenu(dedans, e, maj);
      }
    },
    pret: (e) => vues(e).every((p) => !p.pret || p.pret(e)),
    pourquoi: (e) => {
      const p = vues(e).find((x) => x.pret && !x.pret(e));
      return p && p.pourquoi ? p.pourquoi(e) : '';
    },
    async valider(e) {
      e.faits = e.faits || {};
      for (const p of vues(e)) {
        if (p.valider) await p.valider(e);
        e.faits[p.cle] = Date.now();
      }
    },
  };
}

// Les 5 étapes, dans l'ordre : la carte SIM testée AVANT de relier à la famille (le test passe par le code de la
// tablette, fermé une fois dans la famille).
function cinqEtapes(parties) {
  const p = Object.fromEntries(parties.map((x) => [x.cle, x]));
  return [
    etapeGroupee('g-tablette', 'La tablette', () => (surPc() || typeof window.__lecteurTablette === 'function' ? 'Branchez la tablette au PC avec son câble.' : 'Prenez une tablette installée, avec son numéro T-… collé dessus.'), [p.mode, p.tablette]),
    etapeGroupee('g-sim', 'La carte SIM', 'Mettez la carte dans la tablette, puis testez-la.', [p.sim, p['sim-installer'], p.operateur]),
    // Sans famille préparée (commande offerte) : seulement « Éteindre la tablette ».
    // En main propre, rien à éteindre : seulement « Relier à la famille ».
    etapeGroupee('g-relier', (e) => {
      const relier = !p.famille.saute(e);
      const eteindre = !(p.eteindre.saute && p.eteindre.saute(e));
      return relier && eteindre ? 'Relier et éteindre' : relier ? 'Relier à la famille' : 'Éteindre la tablette';
    }, (e) => (p.famille.saute(e) ? null : 'Laissez la tablette allumée et connectée à internet.'), [p.famille, p.eteindre]),
    etapeGroupee('g-colis', 'Le colis', null, [p.colis, p.articles]),
    etapeGroupee('g-envoi', 'Étiquette et dépôt', null, [p.etiquette, p.depot], { bouton: p.depot.bouton }),
    etapeGroupee('g-remise', 'Remettre la tablette', null, [p.remise], { bouton: p.remise.bouton }),
  ];
}

// Reprise d'une préparation (commencée avant le 24/12 en 14 étapes, ou pas) : la première étape dont une partie
// n'est pas encore faite, plutôt que le numéro gardé, qui ne correspond plus.
function etapeDeReprise(etapes, etat) {
  const faits = etat.faits || {};
  const vues = etapes.filter((x) => !x.saute || !x.saute(etat));
  const n = vues.findIndex((x) => x.parties.some((p) => p && (!p.saute || !p.saute(etat)) && !faits[p.cle]));
  return n < 0 ? vues.length - 1 : n;
}

// Étapes de l'envoi d'une commande. ctx : { stock, sims, accessoires } (vide pour seulement compter les étapes).
function etapesEnvoi(c, { stock = [], sims = [], accessoires: tous = [] }) {
  // Le matériel de bureau ne part jamais (Tanguy, 29/12).
  const accessoires = tous.filter((a) => a.rayon !== 'bureau');
  // Carte SIM dans chaque tablette, sauf la tablette sur la box du client (formule « wifi », 25/12) : sans carte,
  // l'étape « La carte SIM » disparaît d'elle-même.
  const internet = c.formule !== 'wifi';
  const tablette = (e) => stock.find((t) => t.id === e.tablette);
  const nom = (e) => { const t = tablette(e); return t ? t.ref || t.numero || t.modele || 'choisie' : ''; };
  const simDe = (e) => { const t = tablette(e); return sims.find((l) => l.id === (e.sim || (t && t.simId))) || null; };
  // Resté collé sur la tablette depuis le client d'avant (verre trempé).
  const poses = (e) => (tablette(e) || {}).poses || {};
  const avecPoses = (e) => accessoires.map((a) => (poses(e)[a.id] ? { ...a, pose: true } : a));
  // Ce qui part vraiment : les quantités choisies à « Ce qui part », sinon celles des fiches.
  const choisis = (e) => e.articles || prevusParColis(accessoires, c.formule, poses(e));
  // Chargeur et câble sont des articles du stock depuis le 24/12 ; pas encore dans la liste : rappelés comme avant.
  const connu = (mot) => accessoires.some((a) => a.parEnvoi && mot.test(a.nom || ''));
  const fixes = () => [...(connu(/chargeur/i) ? [] : [['chargeur', 'Le chargeur']]), ...(connu(/c[âa]ble/i) ? [] : [['cable', 'Le câble']])];
  const articles = (e) => {
    const noms = quantitesEnClair(accessoires, choisis(e));
    return [...fixes().map(([, texte]) => texte), ...noms];
  };
  const option = (valeur, texte, choisi) => creer('option', { value: valeur, selected: choisi }, texte);
  // « La carte SIM » sur un seul écran (24/12) : la ligne notée est enregistrée juste avant le test de la carte, comme
  // quand elle avait son étape à elle.
  let noterLigne = null;
  // Remise en main propre (A1, 2026-10-27) : ni étiquette ni relais, la commande est reçue le jour même.
  const enMain = (e) => e.mode === 'main';
  // Dernier verdict du serveur sur la carte SIM (« Installer la carte SIM »), relu par l'étape.
  let simVerdict = null;
  // « Branchez la tablette » : ce qui empêche la tablette branchée de partir (null = rien).
  let lecture = null;
  // Passe « erreurs de manip » (04/12) : avant, un échec ici affichait une fenêtre puis l'étape passait quand même
  // pour faite. La commande était « envoyée » mais la tablette restait « Préparée » et ses accessoires en stock, sans
  // aucun bouton pour réessayer. Maintenant l'étape reste ouverte avec le message, et un nouvel appui ne refait que
  // ce qui manque (le départ du colis, déjà noté, n'est pas renvoyé : e.departNote).
  const sortirDuStock = async (e) => {
    try {
      if (e.sim) await appeler('gestionSim', { action: 'modifier', id: e.sim, champs: { tablette: e.tablette } });
      await appeler('gestionStock', { action: 'modifier', id: e.tablette, champs: { etat: 'envoyee', commande: c.id, ...(e.articles ? { articles: e.articles } : {}) } });
    } catch (err) {
      throw new Error(`Le départ est bien noté, mais la tablette n'est pas encore sortie du stock (${err.message}). Touchez à nouveau le bouton pour finir.`);
    }
  };
  const parties = [    {
      cle: 'mode',
      titre: 'Envoi ou main propre ?',
      texte: null,
      contenu(zone, e, maj) {
        const choix = (valeur, texte) => {
          const r = creer('input', { type: 'radio', name: 'mode', value: valeur, checked: (e.mode || 'colis') === valeur });
          r.addEventListener('change', () => { e.mode = valeur; maj(); });
          const l = creer('label', { className: 'pc-choix' });
          l.append(r, ` ${texte}`);
          return l;
        };
        e.mode = e.mode || 'colis';
        // Deux choix côte à côte (« La tablette », 24/12) : en main propre, la famille la reçoit aujourd'hui.
        const deux = creer('div', { className: 'pc-choix-deux', role: 'radiogroup', ariaLabel: 'Envoi ou main propre' });
        deux.append(choix('colis', 'Colis'), choix('main', 'Main propre'));
        zone.append(deux);
      },
      pret: (e) => ['colis', 'main'].includes(e.mode),
    },
    {
      cle: 'tablette',
      titre: 'Choisir la tablette',
      texte: null,
      contenu(zone, e, maj) {
        // Une tablette jumelée à une autre famille (tablette de test) n'est jamais proposée : pas à vendre.
        // Seulement les tablettes préparées, avec leur numéro T-… (Tanguy, 13/11) : une tablette pas encore installée
        // n'apparaît plus.
        const dispo = stock.filter((t) => t.ref && (t.commande === c.id || (['en-stock', 'preparee'].includes(t.etat) && !pasInstallee(t) && !t.commande && (!t.fid || t.fid === c.fid))));
        // Passe « moins de touchers » (24/12) : la plus petite tablette T-… libre est déjà choisie (on prend la pile
        // dans l'ordre), et une carte SIM libre du bon réseau aussi. On change seulement si on en prend une autre.
        const numT = (t) => Number(String(t.ref).replace(/\D/g, '')) || 9999;
        // « Branchez la tablette » (Tanguy 31/12) : sur le PC, c'est la tablette branchée qui décide, rien n'est choisi d'avance.
        const parCable = surPc() || typeof window.__lecteurTablette === 'function';
        if (!parCable && !e.tablette && dispo.length) e.tablette = [...dispo].sort((a, b) => numT(a) - numT(b))[0].id;
        const choix = creer('select', { ariaLabel: 'Tablette' });
        choix.append(option('', dispo.length ? 'Choisir la tablette…' : 'Aucune tablette préparée', !e.tablette),
          ...dispo.map((t) => option(t.id, [t.ref, t.numero, t.modele, t.sim ? `SIM ${t.sim}` : null].filter(Boolean).join(' · '), t.id === e.tablette)));
        // Déjà payées d'abord dans la liste, puis les neuves.
        const libres = sims.filter((l) => (!l.tablette || l.id === e.sim) && ['stock', 'active'].includes(l.statut))
          .sort((a, b) => (a.statut === 'active' ? 0 : 1) - (b.statut === 'active' ? 0 : 1));
        const choixSim = creer('select', { ariaLabel: 'Carte SIM' });
        choixSim.append(option('', libres.length ? 'Carte SIM…' : 'Aucune carte SIM libre', !e.sim),
          ...libres.map((l) => option(l.id, simTexte(l), l.id === e.sim)));
        const alerte = creer('p', { className: 'small error' });
        // Carte SIM à mettre : Bouygues ou Free, choisie à la commande (functions/couverture.js). Une autre reste possible :
        // on le dit, sans bloquer.
        const conseil = internet ? reseauConseille(c) : null;
        if (!e.sim && libres.length) {
          // Une carte déjà payée et libre d'abord, puis une neuve (Tanguy 31/12 : « jamais gaspiller les SIM »).
          const duBonReseau = (l) => !conseil || reseauDeCarte(l.operateur) === conseil;
          const bon = libres.find((l) => l.statut === 'active' && !l.tablette && duBonReseau(l)) || libres.find((l) => l.statut === 'stock' && duBonReseau(l));
          if (bon) { e.sim = bon.id; const o = [...choixSim.options].find((x) => x.value === bon.id); if (o) o.selected = true; }
        }
        if (parCable && !e.tablette) e.sim = null;
        const conseilP = creer('p', { className: 'small' });
        const majChoix = () => {
          e.tablette = choix.value || null;
          const t = tablette(e);
          alerte.textContent = dispo.length ? '' : 'Installez d\'abord Papote sur une tablette : « Stocks et envois », puis « J\'installe une tablette », sur le PC.';
          if (!dispo.length) alerte.append(' ', lienOnglet('#stock/tablettes', 'Ouvrir les tablettes'));
          // Sur la box : une tablette qui a une carte SIM suivrait le parcours SIM, et la ligne serait payée pour rien.
          if (!internet && t && t.simId) alerte.textContent = `${t.ref || 'Cette tablette'} a une carte SIM : retirez-la ou prenez une autre tablette.`;
          choixSim.hidden = !internet || !t || !!t.simId;
          e.sim = choixSim.hidden ? null : choixSim.value || null;
          const ligneSim = sims.find((l) => l.id === ((t && t.simId) || e.sim));
          const reseau = ligneSim ? reseauDeCarte(ligneSim.operateur) : null;
          conseilP.replaceChildren();
          if (!internet) conseilP.textContent = 'Sur la box du client : pas de carte SIM.';
          else if (!conseil) conseilP.textContent = 'Réseau à vérifier.';
          else if (ligneSim && ligneSim.operateur && reseau !== conseil) conseilP.append(creer('strong', {}, `Mettez une carte SIM ${conseil}, pas celle-ci.`));
          else conseilP.textContent = `Carte SIM à mettre : ${conseil}.`;
          // Carte déjà payée, encore dans une tablette mise de côté : dite en entier (le choix est coupé au téléphone).
          if (internet && ligneSim && !ligneSim.tablette && ligneSim.aSortirDe && ligneSim.aSortirDe.ref) {
            conseilP.append(' ', creer('strong', {}, `Déjà payée : à sortir de ${ligneSim.aSortirDe.ref}.`));
          }
          // Pour la reconnaître dans la main : les 4 derniers chiffres gravés (Tanguy 31/12).
          if (internet && ligneSim && ligneSim.iccid && ligneSim.numero) conseilP.append(' ', `Gravée …${String(ligneSim.iccid).slice(-4)}.`);
          maj();
        };
        choix.addEventListener('change', majChoix);
        choixSim.addEventListener('change', majChoix);
        const aLaMainZone = creer('div', { className: 'pc-main-zone' });
        aLaMainZone.append(choix, choixSim, conseilP, alerte);
        zone.append(aLaMainZone);
        majChoix();
        lecture = null;
        if (!parCable) return;
        // « Branchez la tablette » : la tablette et sa carte SIM reconnues par le câble (n° de série, ICCID).
        const carte = creer('div', { role: 'status' });
        const main = creer('button', { type: 'button', className: 'link pc-a-la-main' }, 'Choisir à la main');
        zone.prepend(carte);
        zone.append(main);
        let aLaMain = false;
        const reservee = !e.simReconnue && tablette(e);
        let vu = '';
        const montrer = () => { aLaMainZone.hidden = !aLaMain; main.hidden = aLaMain; };
        main.addEventListener('click', () => { aLaMain = true; e.simReconnue = null; lecture = null; carte.replaceChildren(); montrer(); maj(); });
        const attente = (titre, sous) => {
          const b = creer('div', { className: 'pc-branchez' });
          const t = creer('div');
          t.append(creer('strong', {}, titre), creer('span', {}, sous));
          b.append(creer('span', { className: 'pc-branchez-prise', ariaHidden: 'true' }, '🔌'), t);
          return b;
        };
        const stop = (titre, sous) => {
          const b = creer('div', { className: 'pc-branchez-stop' });
          const t = creer('div');
          t.append(creer('strong', {}, titre), creer('span', {}, sous));
          b.append(creer('b', { ariaHidden: 'true' }, '!'), t);
          return b;
        };
        const ATTENTES = {
          aucune: ['On attend la tablette…', 'Elle est reconnue toute seule, avec sa carte SIM.'],
          autoriser: ['Touchez « Autoriser » sur la tablette', 'Elle demande si ce PC peut lui parler.'],
          plusieurs: ['Plusieurs tablettes branchées', 'N\'en laissez qu\'une.'],
          adb: ['Le PC n\'est pas prêt', 'Refaites « Préparer ce PC », ou choisissez à la main.'],
          pc: ['Le PC ne répond pas', 'Choisissez à la main, ou ouvrez « J\'installe une tablette » une fois.'],
        };
        carte.replaceChildren(reservee ? attente(`On attend ${reservee.ref || 'la tablette'}…`, 'Réservée pour ce client : branchez-la, elle est reconnue avec sa carte SIM.') : attente(...ATTENTES.aucune));
        montrer();
        const fin4 = (x) => `…${String(x).slice(-4)}`;
        const chiffres = (x) => String(x || '').replace(/\D/g, '');
        const memeCarte = (a, b) => { const x = chiffres(a); const y = chiffres(b); return x.length >= 15 && y.length >= 15 && (x.startsWith(y) || y.startsWith(x)); };
        const reconnue = (d) => {
          const t = stock.find((x) => d.serie && (x.serieAndroid === d.serie || x.numero === d.serie));
          if (!t) return { stop: ['Tablette pas encore installée', `N° de série ${d.serie} inconnu : installez d'abord Papote dessus (« J'installe une tablette »).`] };
          const nomT2 = t.ref || t.numero || 'Cette tablette';
          if (!dispo.includes(t)) {
            const pourquoi = ['envoyee', 'chez-client', 'en-retour'].includes(t.etat) || t.fid ? 'est chez un client'
              : t.commande && t.commande !== c.id ? 'est réservée pour une autre commande'
                : pasInstallee(t) || !t.ref ? 'n\'est pas encore installée' : 'ne peut pas partir (voir sa fiche)';
            return { stop: [`${nomT2} ${pourquoi}.`, 'Prenez une autre tablette.'] };
          }
          if (!internet) {
            if (d.carte) return { stop: [`${nomT2} a une carte SIM.`, 'Ce client a la tablette sur sa box : retirez la carte, puis rebranchez.'] };
            return { t };
          }
          // La carte à mettre, si ce n'est pas la bonne : une déjà payée d'abord (comme le choix à la main).
          const duBon = (l) => !conseil || reseauDeCarte(l.operateur) === conseil;
          const libres2 = sims.filter((l) => !l.tablette && ['stock', 'active'].includes(l.statut) && duBon(l));
          const aMettre = libres2.find((l) => l.statut === 'active') || libres2[0];
          const conseilMettre = aMettre ? `mettez la carte ${aMettre.iccid ? fin4(aMettre.iccid) : simTexte(aMettre)}${aMettre.statut === 'active' ? ' (déjà payée)' : ''}, puis rebranchez.` : 'aucune carte libre : ajoutez-en dans « Cartes SIM ».';
          if (!d.carte) return { stop: [`Pas de carte SIM dans ${nomT2}.`, `${conseil ? `Ce client a besoin d'une carte ${conseil} : ` : ''}${conseilMettre}`] };
          if (!d.iccid) {
            // Carte dedans mais illisible (rare) : celle notée sur la tablette, sinon à choisir à la main.
            const notee = sims.find((l) => l.id === t.simId);
            if (notee) return { t, l: notee, illisible: true };
            return { stop: [`Carte SIM de ${nomT2} illisible.`, 'Choisissez-la à la main.'] };
          }
          const l = sims.find((x) => x.iccid && memeCarte(x.iccid, d.iccid));
          if (!l) return { stop: [`Carte ${fin4(d.iccid)} inconnue.`, 'Ajoutez-la dans « Cartes SIM » avec son ICCID, puis rebranchez.'] };
          if (l.statut === 'resiliee') return { stop: [`La carte ${fin4(d.iccid)} est résiliée.`, conseilMettre.charAt(0).toUpperCase() + conseilMettre.slice(1)] };
          if (l.tablette && l.tablette !== t.id) {
            const autre = stock.find((x) => x.id === l.tablette);
            return { stop: [`La carte ${fin4(d.iccid)} est notée dans ${autre ? autre.ref || autre.numero : 'une autre tablette'}.`, 'Remettez-la à sa place, ou corrigez sa fiche.'] };
          }
          if (conseil && l.operateur && reseauDeCarte(l.operateur) !== conseil) {
            return { stop: [`${nomT2} a une carte ${l.operateur}.`, `Ce client a besoin d'une carte ${conseil} : ${conseilMettre}`] };
          }
          return { t, l };
        };
        const arreter = lireTablette(zone, (d) => {
          const cle = JSON.stringify(d);
          if (aLaMain || cle === vu) return;
          vu = cle;
          if (d.erreur) {
            if ((e.simReconnue || reservee) && d.erreur === 'aucune') return; // débranchée une fois reconnue, ou réservée : on garde
            carte.replaceChildren(attente(...(ATTENTES[d.erreur] || ATTENTES.aucune)));
            if (!e.simReconnue && !reservee) { e.tablette = null; e.sim = null; }
            lecture = null;
            maj();
            return;
          }
          const r = reconnue(d);
          if (r.stop) {
            lecture = r.stop[0];
            e.tablette = null; e.sim = null; e.simReconnue = null;
            carte.replaceChildren(stop(...r.stop));
            maj();
            return;
          }
          lecture = null;
          e.tablette = r.t.id;
          e.sim = r.l ? r.l.id : null;
          // Étape « La carte SIM » faite toute seule si tout y est déjà (Tanguy 31/12) : la carte est la bonne.
          e.simReconnue = r.l && !r.illisible ? r.l.id : null;
          choix.value = e.tablette;
          const sous = r.l ? [`Carte SIM ${r.l.iccid ? fin4(r.l.iccid) : simTexte(r.l)} dedans`, r.l.operateur, r.l.statut === 'active' ? 'déjà payée' : null].filter(Boolean).join(', ') + (d.pin ? '. Code PIN : la tablette le retire à l\'étape suivante.' : '.')
            : 'Sans carte SIM, sur la box du client.';
          carte.replaceChildren(carteFaite(`${r.t.ref || r.t.numero} reconnue`, sous));
          maj();
        });
        void arreter;
      },
      pret: (e) => !lecture && !!tablette(e) && !!tablette(e).ref && (internet ? (!!tablette(e).simId || !!e.sim) : !tablette(e).simId),
      pourquoi: () => (lecture ? 'Branchez la bonne tablette, avec la bonne carte SIM.' : 'Branchez la tablette, ou choisissez-la à la main.'),
      async valider(e) {
        // La tablette est réservée pour cette commande (et libère celle choisie avant, s'il y en avait une).
        const avant = stock.find((t) => t.commande === c.id && t.id !== e.tablette);
        if (avant) await appeler('gestionStock', { action: 'modifier', id: avant.id, champs: { commande: null } });
        await appeler('gestionStock', { action: 'modifier', id: e.tablette, champs: { commande: c.id } });
        for (const t of stock) {
          if (t.id === e.tablette) t.commande = c.id;
          else if (t.commande === c.id) t.commande = null;
        }
      },
    },
    {
      cle: 'sim',
      titre: 'Activer la carte SIM',
      texte: null,
      saute: () => !internet,
      contenu(zone, e, maj) {
        const l = simDe(e) || {};
        // Ligne déjà notée (numéro, date, prix) : une carte « Ligne … » et « Modifier », les champs seulement au besoin.
        const notee = !!(l.numero && l.activation && l.prix != null);
        noterLigne = async () => {
          const partie = parties.find((x) => x.cle === 'sim');
          if (!partie.pret(e)) throw new Error('Notez d\'abord le numéro, la date et le prix de la ligne.');
          await partie.valider(e);
        };
        e.simNumero = e.simNumero ?? (l.numero || '');
        e.simActivation = e.simActivation || (l.activation ? new Date(l.activation) : new Date()).toISOString().slice(0, 10);
        // Carte sans prix : celui de la dernière carte du même opérateur, déjà rempli (on le corrige s'il change).
        const prixVu = l.prix != null ? l.prix : (sims.filter((x) => x.prix != null && x.id !== l.id && (!l.operateur || x.operateur === l.operateur))
          .sort((a, b) => (b.activation || 0) - (a.activation || 0))[0] || {}).prix;
        e.simPrix = e.simPrix ?? (prixVu != null ? String(prixVu / 100).replace('.', ',') : '');
        const champ = (libelle, cle, attrs = {}) => {
          const input = creer('input', { value: e[cle], ...attrs });
          input.addEventListener('input', () => { e[cle] = input.value.trim(); maj(); });
          const lab = creer('label', { className: 'pc-champ' }, `${libelle} `);
          lab.append(input);
          return lab;
        };
        const champs = () => [
          creer('p', { className: 'small muted' }, `${simTexte(l) || 'Carte SIM'} : activez la ligne chez l'opérateur si ce n'est pas fait, puis notez-la.`),
          champ('Numéro de la ligne', 'simNumero', { inputMode: 'tel', placeholder: '06…' }),
          champ('Activée le', 'simActivation', { type: 'date' }),
          champ('Prix par mois (€)', 'simPrix', { inputMode: 'decimal', placeholder: 'Ex. : 2,99' })];
        if (!notee || e.simModifier) { zone.append(...champs()); return; }
        const modifier = creer('button', { type: 'button', className: 'link' }, 'Modifier');
        modifier.addEventListener('click', () => { e.simModifier = true; zone.replaceChildren(...champs()); maj(); });
        const date = new Date(`${e.simActivation}T12:00:00`).toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' });
        zone.append(carteFaite(`Ligne ${l.numero}`, [`${l.operateur ? `${l.operateur} · ` : ''}${e.simPrix} € par mois · activée le ${date} · `, modifier]));
      },
      pret: (e) => /^[\d +.]{6,}$/.test(e.simNumero || '') && /^\d{4}-\d{2}-\d{2}$/.test(e.simActivation || '')
        && /^\d+([.,]\d{1,2})?$/.test(e.simPrix || ''),
      pourquoi: () => 'Notez le numéro, la date et le prix de la ligne.',
      async valider(e) {
        const l = simDe(e);
        if (!l) return;
        await appeler('gestionSim', { action: 'modifier', id: l.id, champs: {
          statut: 'active', numero: e.simNumero, activation: Date.parse(`${e.simActivation}T12:00:00`),
          prix: Math.round(Number(e.simPrix.replace(',', '.')) * 100), tablette: e.tablette,
        } });
      },
    },
    {
      // Carte testée par la tablette elle-même (Tanguy, 13/11 ; functions/sim-installation.js) : l'admin envoie un
      // ordre par le code que la tablette garde (écran « On prépare votre tablette… »), la tablette répond, le serveur donne le verdict.
      // « C'est fait » seulement avec un verdict réussi et récent ; le serveur refuse aussi l'envoi sans lui.
      cle: 'sim-installer',
      titre: 'Installer la carte SIM',
      // Une tablette en kiosque ne se redémarre pas au bouton marche/arrêt : volume bas tenu 10 s (Redemarrage, 18/11).
      texte: 'Éteinte : allumez-la. Allumée : redémarrez-la (volume bas tenu 10 secondes, puis « Oui »). Code PIN demandé : 0000.',
      saute: () => !internet,
      contenu(zone, e, maj) {
        simVerdict = null;
        const nomT = nom(e) || 'la tablette';
        const auto = !!e.simReconnue && e.simReconnue === (simDe(e) || {}).id;
        let avance = false;
        const tester = creer('button', { type: 'button', className: 'primary' }, 'Tester la carte');
        const pin = creer('button', { type: 'button', className: 'secondary' }, 'Retirer le code PIN sur la tablette');
        const boutons = creer('div', { className: 'pc-sim-boutons' });
        boutons.append(tester, pin);
        const info = creer('p', { className: 'pc-sim-info', role: 'status' });
        const coches = creer('ul', { className: 'pc-sim-coches', ariaLabel: 'Vérifications de la carte' });
        const message = creer('p', { className: 'pc-sim-message', hidden: true });
        // Numéro d'essai (Tanguy, 17/11) : pendant le test, la tablette lui envoie un SMS puis l'appelle ~20 s.
        const numZone = creer('div', { className: 'pc-sim-numero' });
        // Répondeur de la ligne (##002#, Tanguy 19/11) : ce qu'il en est quand il n'est pas coupé (n'empêche pas l'envoi).
        const repNote = creer('p', { className: 'small muted pc-sim-repondeur', role: 'status', hidden: true });
        // Carte sans ICCID noté (support perdu, Tanguy 05/12) : la tablette l'a lu et le serveur l'a noté sur la carte.
        const iccidNote = creer('p', { className: 'small muted pc-sim-iccid', role: 'status', hidden: true });
        // Test réussi (24/12) : une seule carte « Carte testée » à la place des coches, « Tester à nouveau » à côté.
        const reussite = creer('div');
        zone.append(boutons, info, coches, reussite, message, iccidNote, repNote, numZone);
        let attendue = '';
        let numero = null; // null : pas encore lu ; '' : aucun numéro noté
        let numSaisie = false;
        const numLecture = () => {
          numSaisie = false;
          if (numero == null) { numZone.replaceChildren(); return; }
          const changer = creer('button', { type: 'button', className: 'link pc-sim-numero-lien' }, numero ? 'Changer' : 'Noter mon portable');
          changer.addEventListener('click', numEdition);
          const p = creer('p', { className: 'small muted' },
            numero ? `SMS et appel d'essai vers ${numero}. ` : 'Pour recevoir un SMS et un appel de la tablette pendant le test : ');
          p.append(changer);
          numZone.replaceChildren(p);
        };
        const numEdition = () => {
          numSaisie = true;
          const champ = creer('input', { type: 'tel', inputMode: 'tel', autocomplete: 'tel', placeholder: '06 12 34 56 78', value: numero || '', ariaLabel: 'Portable pour le SMS et l\'appel d\'essai' });
          const garder = creer('button', { type: 'button', className: 'primary' }, 'Enregistrer');
          const annuler = creer('button', { type: 'button', className: 'secondary' }, 'Annuler');
          const aide = creer('p', { className: 'small pc-sim-numero-aide', role: 'status' }, 'Votre portable (06 ou 07). Laissez vide pour tester sans SMS ni appel.');
          const lab = creer('label', { className: 'pc-champ' }, 'Portable pour l\'essai ');
          lab.append(champ);
          const btns = creer('div', { className: 'pc-sim-boutons' });
          btns.append(garder, annuler);
          numZone.replaceChildren(lab, aide, btns);
          let envoiNum = false;
          const enregistrer = async () => {
            if (envoiNum) return;
            const brut = champ.value.trim();
            if (brut && !/^(?:0|\+33\s*|0033\s*)[67](?:[\s.-]*\d){8}$/.test(brut)) {
              aide.textContent = 'Notez un portable qui commence par 06 ou 07, par exemple 06 12 34 56 78.';
              champ.focus();
              return;
            }
            envoiNum = true;
            garder.disabled = true;
            annuler.disabled = true;
            boutonCharge(garder, true);
            aide.textContent = 'Enregistrement…';
            try {
              const r = await appeler('gestionStock', { action: 'simNumero', numero: brut });
              numero = r.numero || '';
              numLecture();
              annoncer(numero ? 'Numéro d\'essai enregistré' : 'Test sans SMS ni appel');
            } catch (err) {
              aide.textContent = err.message;
              garder.disabled = false;
              annuler.disabled = false;
              boutonCharge(garder, false);
              envoiNum = false;
            }
          };
          garder.addEventListener('click', enregistrer);
          annuler.addEventListener('click', numLecture);
          champ.addEventListener('keydown', (ev) => {
            if (ev.key === 'Enter') { ev.preventDefault(); enregistrer(); }
            if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); numLecture(); }
          });
          champ.focus();
        };
        const ligne = (fait, texte) => {
          const li = creer('li', { className: fait ? 'ok' : '' });
          li.append(creer('span', { ariaHidden: 'true' }, fait ? '✓' : ''), creer('em', {}, texte));
          return li;
        };
        const afficher = (r) => {
          const v = r.verdict || {};
          const c = v.coches || {};
          attendue = r.attendue || attendue;
          if (typeof r.numero === 'string' && !numSaisie && r.numero !== numero) { numero = r.numero; numLecture(); }
          simVerdict = v;
          coches.replaceChildren(
            ligne(c.carte, `Bonne carte${attendue ? ` (…${attendue})` : ''}`),
            ligne(c.reseau, `Réseau français (${v.operateur && c.reseau ? v.operateur : 'Orange, SFR, Bouygues, Free…'})`),
            ligne(c.inscrite, 'Inscrite au réseau'),
            ligne(c.internet, `Internet par la carte${c.internet && v.ms != null ? ` (${v.ms} ms)` : ''}`),
            // Test avec numéro d'essai : le SMS et l'appel, avec leur état.
            ...('sms' in c ? [
              ligne(c.sms, c.sms ? `SMS parti${v.sms && v.sms.ms != null ? ` (${(v.sms.ms / 1000).toFixed(1).replace('.', ',')} s)` : ''}`
                : `SMS parti${v.attente ? ' : en cours…' : (v.sms ? ' : pas encore' : '')}`),
              ligne(c.appel, c.appel ? `Appel passé${v.appel && v.appel.secondes != null ? ` (${Math.round(v.appel.secondes)} s)` : ''}`
                : `Appel passé${v.attente ? ' : en cours…' : (v.appel ? ' : pas encore' : '')}`),
            ] : []),
            // Après le test, la tablette coupe le répondeur de sa ligne : coche en plus, jamais bloquante.
            ...(v.repondeur ? [ligne(v.repondeur.ok, `Répondeur coupé${v.repondeur.ok ? '' : (v.repondeur.attente ? ' : en cours…' : ' : pas encore')}`)] : []));
          const reussi = !!v.ok && !v.attente;
          coches.hidden = reussi;
          boutons.hidden = reussi;
          info.hidden = reussi;
          if (reussi) {
            const encore = creer('button', { type: 'button', className: 'link' }, 'Tester à nouveau');
            encore.addEventListener('click', () => ordonner('simTest', encore));
            const resume = [v.operateur, c.internet && v.ms != null ? `internet ${v.ms} ms` : null,
              'sms' in c && c.sms && c.appel ? 'SMS et appel reçus sur votre portable' : null].filter(Boolean).join(' · ');
            reussite.replaceChildren(carteFaite('Carte testée', [resume ? `${resume} · ` : '', encore]));
          } else reussite.replaceChildren();
          const rep = v.repondeur;
          repNote.hidden = !rep || rep.ok || rep.attente || !rep.message;
          repNote.textContent = rep && !rep.ok && !rep.attente ? rep.message || '' : '';
          iccidNote.hidden = !r.iccidAppris;
          iccidNote.textContent = r.iccidAppris ? `ICCID lu par la tablette et noté sur la carte : …${r.iccidAppris}` : '';
          message.hidden = !v.message || reussi;
          // ICCID ni noté ni lu : le message et le lien vers la fiche de la carte (details.simId), comme une erreur.
          // Relu toutes les 3 s : rien n'est refait s'il n'a pas changé (le lien ne disparaît pas sous le clic).
          const cleMessage = `${v.message || ''}|${(v.details && v.details.simId) || ''}`;
          if (message.dataset.cle !== cleMessage) {
            message.dataset.cle = cleMessage;
            afficherErreur(message, v, v.message || '');
          }
          message.classList.toggle('ok', !!v.ok);
          message.classList.toggle('attente', !!v.attente);
          maj();
          // Carte reconnue par le câble et test réussi : l'étape se coche toute seule (Tanguy 31/12), une fois, si tout
          // le reste y est déjà (ligne notée, blocages faits). Sinon « C'est fait » reste à toucher.
          if (auto && reussi && !avance) {
            avance = true;
            setTimeout(() => {
              const b = zone.closest('dialog')?.querySelector('.pc-suivant');
              if (affichee() && b && !b.disabled) b.click();
            }, 1200);
          }
        };
        // Relue toutes les 3 s tant que l'étape est affichée (fiche du stock, par le serveur).
        let lecture = false;
        const relire = async () => {
          if (lecture || !e.tablette) return;
          lecture = true;
          try {
            const r = await httpsCallable(functions, 'gestionStock')({ action: 'simEtat', stock: e.tablette });
            if (affichee()) afficher(r.data);
          } catch (err) {
            console.warn('Carte SIM : état illisible', err);
          }
          lecture = false;
        };
        // Arrêtée quand l'étape change ou que la fenêtre se ferme.
        const affichee = () => zone.isConnected && !!zone.closest('dialog[open]');
        const minuterie = setInterval(() => { if (!affichee()) clearInterval(minuterie); else relire(); }, 3000);
        // Un seul ordre à la fois : le bouton touché dit tout de suite ce qui se passe, le deuxième appui ne fait rien.
        let envoi = false;
        const ordonner = async (type, bouton) => {
          if (envoi) return;
          envoi = true;
          tester.disabled = true;
          pin.disabled = true;
          boutonCharge(bouton, true);
          info.textContent = `Envoi de l'ordre à ${nomT}…`;
          try {
            if (noterLigne) await noterLigne();
            const r = await appeler('gestionStock', { action: 'simOrdre', stock: e.tablette, type });
            // L'heure change à chaque appui : on voit que l'ordre est bien reparti (tests du 30/11).
            const heure = new Date().toLocaleTimeString('fr-FR', { hour: 'numeric', minute: '2-digit' }).replace(':', ' h ');
            info.textContent = r.deja ? `Test déjà demandé à ${r.ref || nomT} : on attend sa réponse.`
              : `Ordre envoyé à ${r.ref || nomT} à ${heure} : ${type === 'simPin' ? 'retrait du code PIN, puis test de la carte' : 'test de la carte'}${r.appel ? ', SMS et appel vers votre portable' : ''}.`;
            afficher({ verdict: r.appel
              ? { attente: true, coches: { sms: false, appel: false }, message: 'La tablette teste la carte, puis envoie un SMS et appelle votre portable (environ une minute)…' }
              : { attente: true, coches: {}, message: 'La tablette teste la carte, quelques secondes…' } });
          } catch (err) {
            // ICCID pas noté, tablette pas reçue… : le message et le lien direct vers la carte SIM ou la tablette,
            // dans un nouvel onglet (Tanguy, 05/12) ; cette étape reste où elle en est.
            afficherErreur(info, err, err.message);
          }
          boutonCharge(bouton, false);
          tester.disabled = false;
          pin.disabled = false;
          envoi = false;
          relire();
        };
        tester.addEventListener('click', () => ordonner('simTest', tester));
        pin.addEventListener('click', () => ordonner('simPin', pin));
        afficher({ verdict: {} });
        message.hidden = true;
        // Carte reconnue par le câble à l'étape 1 : le test part tout seul, sans toucher « Tester la carte ».
        relire().then(() => {
          const ligneNotee = parties.find((x) => x.cle === 'sim').pret(e);
          if (auto && ligneNotee && affichee() && !(simVerdict && (simVerdict.ok || simVerdict.attente))) ordonner('simTest', tester);
        });
      },
      pret: () => !!(simVerdict && simVerdict.ok),
      // Dit sous « C'est fait » éteint (tests du 30/11 : personne ne savait pourquoi il restait gris).
      pourquoi: () => (simVerdict && simVerdict.attente ? 'On attend la réponse de la tablette.' : 'Possible quand le test de la carte est réussi.'),
      async valider(e) {
        // Vérifié encore une fois au moment du clic : un résultat de plus de 10 minutes ne compte plus.
        const r = await appeler('gestionStock', { action: 'simEtat', stock: e.tablette });
        if (!r.verdict || !r.verdict.ok) throw new Error((r.verdict && r.verdict.message) || 'Testez d\'abord la carte.');
      },
    },
    {
      // Hors-forfait bloqué (Tanguy, 19/11 : aucun hors-forfait SIM, jamais) et blocages demandés à l'opérateur (11/11 :
      // seule protection qui tient si quelqu'un contourne l'appli) : une seule case depuis le 24/12, notée sur la carte
      // SIM (horsForfaitBloque, blocages) et plus redemandée. Le serveur refuse l'étiquette, « Colis déposé » et le départ
      // du stock tant que ce n'est pas noté.
      cle: 'operateur',
      titre: 'Chez l\'opérateur',
      sousTitre: 'Chez l\'opérateur',
      texte: 'Espace client de la ligne : bloquez le hors-forfait, les numéros surtaxés, SMS+, Internet+ et l\'étranger. Une fois par carte.',
      // Notée pendant CE parcours : la partie reste affichée (cochée).
      saute: (e) => !internet || (horsForfaitBloque(simDe(e)) && blocagesFaits(simDe(e)) && !(e.faits && e.faits.operateur)),
      cases: ['Hors-forfait et blocages faits'],
      garderCase: true,
      async valider(e) {
        const l = simDe(e);
        if (!l) return;
        if (!horsForfaitBloque(l)) await appeler('gestionSim', { action: 'modifier', id: l.id, champs: { horsForfaitBloque: true } });
        l.horsForfaitBloque = true;
        if (!blocagesFaits(l)) {
          const blocages = Object.fromEntries(BLOCAGES_SIM.map(([k]) => [k, true]));
          await appeler('gestionSim', { action: 'modifier', id: l.id, champs: { blocages } });
          l.blocages = blocages;
        }
      },
    },
    {
      // « Relier à la famille » (Tanguy, 23/12, remplace « Liée à la bonne famille ? ») : la tablette allumée devant soi
      // entre vraiment dans la famille de cette commande, et y reste muette tant qu'elle est chez Papote (serveur,
      // gestionStock « relier », chez-papote.js). Après le test de la carte SIM : il passe par le code de la tablette,
      // fermé une fois dans la famille. Retoucher le bouton ne fait rien de plus.
      cle: 'famille',
      titre: 'Relier à la famille',
      // Seulement pour une famille préparée à la commande (relecture Fable 07/12) : une commande offerte ou prise dans
      // l'appli n'en a pas, sa tablette se relie par le code de la famille ; l'étape la bloquerait pour toujours.
      saute: () => !c.famillePreparee,
      texte: null,
      contenu(zone, e, maj) {
        const bouton = creer('button', { type: 'button', className: 'primary' }, 'Relier à la famille');
        const message = creer('p', { className: 'pc-sim-message', role: 'status', hidden: true });
        const carte = creer('div', { className: 'pc-reliee', role: 'status', hidden: true });
        const afficher = (r) => {
          e.familleOk = !!(r && r.ok && r.prete);
          bouton.hidden = e.familleOk;
          carte.hidden = !e.familleOk;
          message.hidden = !r || e.familleOk;
          message.className = 'pc-sim-message';
          if (e.familleOk) {
            const lignes = creer('div');
            lignes.append(creer('strong', {}, `Reliée à ${r.famille || `la famille de ${r.client || 'ce client'}`}`),
              creer('span', {}, `${r.famille ? '' : 'Le prénom du proche n\'est pas encore choisi. '}Vous pouvez éteindre la tablette.`));
            carte.replaceChildren(creer('span', { className: 'pc-reliee-coche', ariaHidden: 'true' }, '✓'), lignes);
          } else if (r) {
            message.textContent = r.ok ? 'La tablette n\'a pas encore répondu. Laissez-la allumée, puis touchez encore « Relier à la famille ».' : r.message;
          }
          maj();
        };
        bouton.addEventListener('click', async () => {
          bouton.disabled = true;
          boutonCharge(bouton, true);
          message.hidden = false;
          message.className = 'pc-sim-message attente';
          message.textContent = 'La tablette rejoint la famille…';
          try {
            afficher(await appeler('gestionStock', { action: 'relier', stock: e.tablette, commande: c.id }));
          } catch (err) {
            afficher({ ok: false, message: `La tablette n'a pas pu être reliée. ${messageErreur(err)}` });
          }
          bouton.disabled = false;
          boutonCharge(bouton, false);
        });
        zone.append(bouton, message, carte);
        afficher(null);
      },
      pret: (e) => !!e.familleOk,
      pourquoi: () => 'Possible quand la tablette est reliée.',
    },
    {
      // Avant le carton (3e passe, 10/12) : la tablette s'éteint débranchée, posée devant soi, puis va dans sa boîte
      // (avant, on la sortait du carton pour l'éteindre).
      // En kiosque, le bouton marche/arrêt n'a pas de menu : sans cette étape, la tablette partait allumée, et une
      // tablette allumée après « Colis déposé » écrit un nouveau code toutes les 15 min et entre dans la famille dans
      // le carton (abonnement lancé, « tablette débranchée » chez la famille). Étape du 06/12 (relue par Fable le
      // 07/12), remise le 10/12 : la tablette qui porte le bouton (2.99.134 et plus) est celle des tablettes du stock.
      // C'est la tablette qui vérifie la batterie (50 % au moins) et rend le menu pour 10 min, une seule fois.
      cle: 'eteindre',
      // Sur la box, même remise en main propre : éteinte pour le colis, elle oublie le Wi-Fi de Papote et montre chez le
      // client « Bonjour » puis le choix du Wi-Fi.
      saute: (e) => enMain(e) && internet,
      titre: 'Éteindre la tablette',
      sousTitre: 'Éteindre pour le colis',
      texte: () => `${c.famillePreparee ? 'Sur la tablette, touchez' : 'Logo Papote appuyé 5 secondes, puis'} « Éteindre pour le colis ». Sous 50 % de batterie, branchez-la d'abord.`,
      contenu(zone) {
        const aide = creer('details', { className: 'aide-repliee' });
        aide.append(creer('summary', {}, 'Pas de bouton « Éteindre pour le colis » ?'),
          creer('p', { className: 'small muted' }, 'La tablette n\'a pas encore la version qui l\'apporte : rebranchez-la au PC et relancez son installation. Elle dit quoi faire si la version publiée est trop ancienne.'));
        zone.append(aide);
      },
      apres: true,
      cases: ['Éteinte : un appui court ne rallume plus l\'écran'],
    },
    {
      // Main propre : seulement combien de chaque (ces quantités sortent du stock au départ).
      cle: 'articles',
      titre: 'Ce qui part',
      texte: 'Combien de chaque ? Ces quantités sortent du stock. En option : 0 si vous n\'en donnez pas.',
      saute: (e) => !accessoires.length || !enMain(e),
      contenu(zone, e, maj) {
        e.articles = e.articles || prevusParColis(accessoires, c.formule, poses(e));
        const manque = creer('p', { className: 'small texte-ko', role: 'status' });
        const verifier = () => {
          const noms = oublies(accessoires, e.articles, c.formule, poses(e));
          manque.textContent = noms.length ? `Obligatoire : ${noms.join(', ')}.` : '';
          manque.hidden = !noms.length;
        };
        verifier();
        zone.append(listeQuantites(avecPoses(e), e.articles, () => { verifier(); maj(); }), manque);
      },
      pret: (e) => !oublies(accessoires, choisis(e), c.formule, poses(e)).length,
    },
    {
      // « Le colis » (Tanguy, 24/12 ; avant : Ce qui part, La tablette dans le carton, Fermer le colis, Le numéro au
      // feutre) : une ligne par chose, cochée en la mettant dans le carton, avec sa quantité (elle sort du stock au
      // départ). Le numéro lu sur la tablette du carton reste demandé (A14-4) : vérifié au « Colis déposé », car la
      // tablette entre seule dans la famille de SA commande (deux colis préparés ensemble ne doivent pas s'échanger).
      cle: 'colis',
      titre: 'Le colis',
      texte: null,
      saute: enMain,
      contenu(zone, e, maj) {
        e.articles = e.articles || prevusParColis(accessoires, c.formule, poses(e));
        e.coches = e.coches || {};
        const ligneFixe = (cle, texte) => {
          const coche = creer('input', { type: 'checkbox', className: 'pc-coche pc-requis', checked: !!e.coches[cle], ariaLabel: `${texte} : dans le carton` });
          coche.addEventListener('change', () => { e.coches[cle] = coche.checked; maj(); });
          const l = creer('label', { className: 'quantite-ligne avec-coche' });
          l.append(coche, creer('span', {}, texte));
          return l;
        };
        const liste = creer('div', { className: 'quantites' });
        // Le numéro de la tablette n'est pas écrit ici : il est à relire sur la tablette elle-même, plus bas.
        liste.append(ligneFixe('tablette', `La tablette${internet ? ', carte SIM dedans' : ''}`),
          ...fixes().map(([cle, texte]) => ligneFixe(cle, texte)));
        const manque = creer('p', { className: 'small texte-ko', role: 'status' });
        const verifier = () => {
          const noms = oublies(accessoires, e.articles, c.formule, poses(e));
          manque.textContent = noms.length ? `Obligatoire dans le colis : ${noms.join(', ')}.` : '';
          manque.hidden = !noms.length;
        };
        verifier();
        const qtes = listeQuantites(avecPoses(e), e.articles, () => { verifier(); maj(); }, { coches: e.coches });
        liste.append(...qtes.childNodes);
        const lu = creer('input', { placeholder: 'T-003', autocomplete: 'off', value: e.tabletteLue || '', ariaLabel: 'Numéro collé sur la tablette du carton' });
        lu.addEventListener('input', () => { e.tabletteLue = lu.value.trim() || null; maj(); });
        const champ = creer('label', { className: 'pc-champ pc-numero-carton' }, 'Numéro collé sur la tablette du carton ');
        champ.append(lu);
        zone.append(creer('p', { className: 'pc-texte' }, 'Cochez chaque chose en la mettant dans le carton.'), liste, manque, champ);
      },
      cases: () => [`Carton fermé, « ${avecTiret(c.code) || 'le code de la commande'} » et le numéro de la tablette écrits dessus`],
      pret: (e) => {
        const k = e.coches || {};
        const q = choisis(e);
        return !!e.tabletteLue && !oublies(accessoires, q, c.formule, poses(e)).length && !!k.tablette
          && fixes().every(([cle]) => k[cle]) && accessoires.every((a) => !(q[a.id] > 0) || k[a.id]);
      },
      pourquoi: (e) => (!e.tabletteLue ? 'Notez le numéro collé sur la tablette du carton.' : 'Cochez chaque chose mise dans le carton.'),
    },
    {
      cle: 'etiquette',
      saute: enMain,
      titre: 'L\'étiquette',
      texte: 'Au relais, montrez le QR code : ils impriment l\'étiquette et la collent.',
      contenu(zone, e, maj) {
        const bouton = creer('button', { type: 'button', className: 'primary' }, 'Créer l\'étiquette');
        const lien = creer('a', { target: '_blank', rel: 'noopener', className: 'pc-lien' }, 'Ouvrir le QR code');
        const etat = creer('div');
        const annuler = creer('button', { type: 'button', className: 'link small' }, 'Annuler cette étiquette');
        const ailleurs = creer('details');
        ailleurs.append(creer('summary', { className: 'small' }, 'Étiquette faite ailleurs ?'));
        const suivi = creer('input', { placeholder: 'N° de suivi Mondial Relay', autocomplete: 'off' });
        ailleurs.append(suivi);
        const afficher = () => {
          const a = c.etiquettes && c.etiquettes.aller;
          bouton.hidden = !!a;
          // Étiquette prête (24/12) : une carte, le QR code ouvert depuis elle.
          lien.hidden = true;
          if (a && a.url) lien.href = a.url;
          annuler.hidden = !a;
          etat.replaceChildren(...(a ? [carteFaite('Étiquette prête', [`Suivi ${a.suivi || '?'}`, ...(a.url ? [' · ', lien] : [])])] : []));
          if (a && a.url) lien.hidden = false;
          ailleurs.hidden = !!a;
          e.suivi = (a && a.suivi) || suivi.value.trim() || null;
          maj();
        };
        bouton.addEventListener('click', async () => {
          bouton.disabled = true;
          boutonCharge(bouton, true);
          try {
            const r = await appeler('gestionEtiquette', { commande: c.id, sens: 'aller' });
            c.etiquettes = { ...(c.etiquettes || {}), aller: r };
            // Plus d'onglet ouvert tout seul (29/12) : le lien « Étiquette » de la carte l'ouvre dans l'admin.
          } catch (err) {
            prevenir(`L'étiquette n'a pas pu être créée.\n\n${messageErreur(err)}`, { lien: lienErreur(err) });
          }
          bouton.disabled = false;
          boutonCharge(bouton, false);
          afficher();
        });
        annuler.addEventListener('click', async () => {
          if (!await demander('Annuler cette étiquette ?\n\nVous pourrez en créer une nouvelle.', { oui: 'Annuler l\'étiquette', non: 'Garder', danger: true })) return;
          annuler.disabled = true;
          try {
            await patienter('Annulation de l\'étiquette…', () => appeler('gestionAnnulerEtiquette', { commande: c.id, sens: 'aller' }));
            delete c.etiquettes.aller;
          } catch (err) {
            prevenir(`L'étiquette n'a pas pu être annulée.\n\n${messageErreur(err)}`);
          }
          annuler.disabled = false;
          afficher();
        });
        suivi.addEventListener('input', afficher);
        zone.append(bouton, lien, etat, annuler, ailleurs);
        afficher();
      },
      pret: (e) => !!e.suivi,
    },
    {
      cle: 'depot',
      saute: enMain,
      titre: 'Déposer au relais',
      texte: null,
      cases: ['Le colis est déposé au relais'],
      // Sous la case : touché seulement une fois déposé, le client reçoit alors le suivi.
      contenu(zone) { zone.append(creer('p', { className: 'small muted' }, 'Ensuite seulement, « Colis déposé » : le client reçoit le lien de suivi par e-mail.')); },
      apres: true,
      bouton: 'Colis déposé',
      async valider(e) {
        if (!e.departNote) {
          try {
            await httpsCallable(functions, 'tabletteEnvoyee')({ commande: c.id, suivi: e.suivi, ...(e.tabletteLue ? { tablette: e.tabletteLue } : {}) });
          } catch (err) {
            if (err.code?.endsWith('failed-precondition')) throw new Error(err.message);
            throw new Error(err.code?.endsWith('invalid-argument') ? 'Ce numéro de suivi ne semble pas valide.' : 'L\'enregistrement a échoué. Réessayez.');
          }
          e.departNote = e.suivi || true;
        }
        await sortirDuStock(e);
      },
    },
    {
      cle: 'remise',
      saute: (e) => !enMain(e),
      titre: 'Remettre la tablette',
      texte: 'Donnez la tablette à la famille. Ensuite seulement, touchez « Tablette remise » : le client reçoit un e-mail, et ses 30 jours pour changer d\'avis commencent aujourd\'hui.',
      contenu(zone, e) {
        const ul = creer('ul', { className: 'pc-liste' });
        const contenu = [`La tablette ${nom(e)}`, ...articles(e),
          ...(internet ? [`La carte SIM${simTexte(simDe(e)) ? ` ${simTexte(simDe(e))}` : ""}, dans la tablette`] : [])];
        ul.append(...contenu.map((x) => creer('li', {}, x)));
        zone.append(ul);
      },
      cases: ['Tout est remis à la famille'],
      bouton: 'Tablette remise',
      async valider(e) {
        // Un 2e appui après un échec de la sortie du stock : la remise est déjà notée (le serveur refuserait
        // « déjà envoyée »), on ne refait que la sortie du stock.
        if (!e.departNote) {
          try {
            await httpsCallable(functions, 'tabletteEnvoyee')({ commande: c.id, mainPropre: true });
          } catch (err) {
            throw new Error(err.code?.endsWith('failed-precondition') ? err.message : 'L\'enregistrement a échoué. Réessayez.');
          }
          e.departNote = 'main';
        }
        await sortirDuStock(e);
      },
    },
  ];
  return cinqEtapes(parties);
}

// Bouton « Préparer l'envoi » de la page d'une commande (gestion.js).
document.addEventListener('papote:preparer-envoi', (e) => preparerEnvoi(e.detail.commande, e.detail.bouton, e.detail.tablette));

// Réseau d'une carte SIM d'après l'opérateur noté sur sa fiche : 'Bouygues' (B&You compris), 'Free', ou null pour un autre.
function reseauDeCarte(operateur) {
  const o = String(operateur || '').toLowerCase();
  if (/bouygues|b\s*&\s*you|b and you/.test(o)) return 'Bouygues';
  if (/\bfree\b/.test(o)) return 'Free';
  return null;
}

// tablette : celle déjà choisie dans « J'envoie un colis » (colis.js).
async function preparerEnvoi(c, bouton, tablette = null) {
  // Paiement douteux pas encore vérifié : la tablette ne part pas, par aucun des chemins (page « J'envoie un colis » comprise).
  if (c.alerteFraude && !c.alerteFraude.verifieeLe) {
    prevenir('Le paiement de cette commande est à vérifier avant d\'envoyer la tablette.\n\nOuvrez la commande, appelez le client, puis touchez « C\'est vérifié ».',
      { lien: { href: `#commande/${encodeURIComponent(c.id)}`, texte: 'Ouvrir la commande' } });
    return;
  }
  // Le bouton le dit tout de suite (« Préparation… » et une roue) : le stock et les accessoires mettent
  // 1 à 2 s à arriver avant que l'assistant s'ouvre (relecture du 28/10).
  const texte = bouton.textContent;
  bouton.disabled = true;
  const roue = document.createElement('span');
  roue.className = 'spinner';
  bouton.replaceChildren(roue, 'Préparation…');
  let ctx;
  try {
    ctx = await donnees(true);
  } catch (err) {
    prevenir(`Le stock n'a pas pu être lu.\n\n${messageErreur(err)}`);
    bouton.disabled = false;
    bouton.textContent = texte;
    return;
  }
  bouton.disabled = false;
  bouton.textContent = texte;
  const etat = { etape: 0, faits: {}, ...(c.preparation || {}) };
  etat.suivi = etat.suivi || c.etiquettes?.aller?.suivi || null;
  if (!etat.tablette) etat.tablette = ctx.stock.find((t) => t.commande === c.id)?.id || tablette;
  const etapes = etapesEnvoi(c, ctx);
  if (Object.keys(etat.faits || {}).length) etat.etape = etapeDeReprise(etapes, etat);
  const fini = await ouvrirParcours({
    titre: `Envoi à ${c.nom || c.email || c.livraison?.destinataire}`,
    etapes,
    etat,
    sauver: (e) => appeler('gestionParcours', { type: 'envoi', commande: c.id, preparation: e }),
  });
  c.preparation = etat;
  signalerChangement();
  await loadOrders();
  if (fini) loadShipped();
  // Passe « moins de touchers » (24/12) : colis déposé, la commande suivante s'ouvre tout de suite (un lundi à 15 colis,
  // plus de retour à la liste). « Fermer » arrête l'enchaînement.
  // « Colis déposé » en un toucher : « Annuler » quelques secondes (le colis est repris, rien ne part). L'e-mail
  // « en route » attend côté serveur la fin de ce délai (functions/index.js, toujoursDepose).
  const depose = fini && etat.faits && etat.faits.depot;
  const annulerDepot = async () => {
    await patienter('Annulation…', () => appeler('gestionReprendreColis', { commande: c.id }));
    signalerChangement();
    await loadOrders();
    loadShipped();
  };
  if (fini && !tablette) {
    const suivante = [...document.querySelectorAll('#orders li[data-commande]')].find((li) => li.dataset.commande !== c.id);
    const b = suivante && suivante.querySelector('.envoi-suite button');
    if (b) b.click();
  }
  if (depose) {
    // Après l'ouverture de l'envoi suivant (s'il y en a un), pour que la bulle soit dans sa fenêtre.
    for (let i = 0; i < 25 && document.querySelector('#orders li[data-commande]') && !document.querySelector('dialog.parcours[open]'); i++) {
      await new Promise((r) => { setTimeout(r, 100); });
    }
    proposerAnnuler(annulerDepot, `Colis de ${c.nom || c.email || 'ce client'} déposé`);
  }
}

// La tablette de cette commande est-elle chez sa famille ? Même règle que le serveur (functions/famille-preparee.js,
// tabletteDansLaFamille) : famille préparée, la commande a sa famille dès le paiement, c'est l'entrée de la tablette
// qui compte (tabletteRelieeLe) ; avant, la commande reliée (audit du 11/11, point 1).
const tabletteDansLaFamille = (c) => !!c && (c.famillePreparee ? !!c.tabletteRelieeLe : !!c.fid);

// Envoyées mais tablette pas encore entrée dans la famille : suivi du colis, alerte au bout de 20 jours.
async function loadShipped() {
  try {
    const snap = await getDocs(query(collection(db, 'commandes'), where('expedition', '==', 'envoyee')));
    const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }))
      .filter((c) => !tabletteDansLaFamille(c) && !(c.restitution && c.restitution.statut))
      .sort((a, b) => (b.alerteJumelage === true) - (a.alerteJumelage === true)
        || (toDate(a.envoyeeLe)?.getTime() || 0) - (toDate(b.envoyeeLe)?.getTime() || 0));
    $('shipped-empty').hidden = list.length > 0;
    $('shipped').replaceChildren(...list.map((c) => {
      const li = document.createElement('li');
      if (c.alerteJumelage) li.classList.add('alert');
      li.innerHTML = '<strong></strong><span class="muted small"></span><span class="small"></span><a target="_blank" rel="noopener" class="small"></a>';
      titreCommande(li, c.id, orderHead(c));
      ligneVersFiche(li, c.id);
      li.querySelector('span.small:not(.muted)').classList.add('adresse');
      const infos = [`Envoyée ${ago(toDate(c.envoyeeLe))}`, (c.rappels ? `${c.rappels} rappel${c.rappels > 1 ? 's' : ''} envoyé${c.rappels > 1 ? 's' : ''}` : 'aucun rappel envoyé')];
      if (c.alerteJumelage) infos.push('pas jumelée après 20 jours : appeler le client');
      li.querySelector('.muted').textContent = infos.join(' · ');
      li.querySelector('span.adresse').textContent = c.mailErreur ? `E-mail non parti : ${c.mailErreur}` : livraisonTexte(c);
      if (c.mailErreur) li.querySelector('span.adresse').className = 'small texte-ko';
      // a.small (le lien de suivi) : querySelector('a') prenait le titre (nom du client), qui disparaissait.
      const a = li.querySelector('a.small');
      a.href = lienSuivi(c);
      a.textContent = `Suivre le colis ${c.suivi || ''}`;
      // Suite de l'envoi : déposé, reçu par le client (à cocher d'après le suivi), mis en route (jumelage, automatique).
      const recu = c.preparation?.recuLe;
      const suite = document.createElement('ol');
      suite.className = 'suite-envoi small';
      suite.innerHTML = `<li class="fait">Déposé au relais</li><li class="${recu ? 'fait' : 'actuelle'}">Reçu par le client</li><li>Mis en route par le client</li>`;
      li.append(suite);
      if (!recu) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'secondary small-btn';
        b.textContent = 'Le client a reçu le colis';
        b.addEventListener('click', async () => {
          // Passe « erreurs de manip » (04/12) : ce bouton fait partir les 30 jours pour changer d'avis et le premier
          // prélèvement, et rien dans l'admin ne permet de l'annuler. Un appui par erreur ne doit pas suffire.
          if (!await demander(`${c.nom || 'Le client'} a bien reçu le colis ?\n\nSes 30 jours pour changer d'avis et son premier prélèvement partent d'**aujourd'hui**. Ce n'est plus modifiable ensuite.\nSans rien toucher, la date se note seule d'après le suivi du colis.`, { oui: 'Colis reçu' })) return;
          b.disabled = true;
          boutonCharge(b, true);
          try {
            await appeler('gestionParcours', { type: 'recu', commande: c.id });
            suite.children[1].className = 'fait';
            suite.children[2].className = 'actuelle';
            b.remove();
            annoncer('Réception notée');
          } catch (err) {
            prevenir(`Ce n'est pas enregistré.\n\n${messageErreur(err)}`);
            b.disabled = false;
            boutonCharge(b, false);
          }
        });
        li.append(b);
      } else suite.children[2].className = 'actuelle';
      return li;
    }));
  } catch (err) {
    console.warn('Envois illisibles', err);
    $('shipped-empty').hidden = false;
  }
}

// Tablettes incluses à rendre après la fin d'un abonnement (restitution écrite par le serveur).
async function loadReturns() {
  try {
    // Même règle que le compteur de l'accueil (etatCommande, gestion.js) : retour attendu ou échoué,
    // commande non annulée. Une commande comptée par le serveur mais absente de la requête est lue directement.
    const aRendre = (c) => c && c.restitution && ['attendue', 'echec', 'a-recuperer'].includes(c.restitution.statut) && c.expedition !== 'annulee';
    const trouvees = new Map();
    try {
      const snap = await getDocs(query(collection(db, 'commandes'), where('restitution.statut', 'in', ['attendue', 'echec'])));
      for (const d of snap.docs) if (aRendre(d.data())) trouvees.set(d.id, d);
    } catch (err) { console.warn('Restitutions illisibles', err); }
    const serveur = await donnees().then((x) => x.commandes || []).catch(() => []);
    for (const c of serveur.filter(aRendre)) {
      if (trouvees.has(c.id)) continue;
      const d = await getDoc(doc(db, 'commandes', c.id)).catch(() => null);
      if (d && d.exists()) trouvees.set(c.id, d);
    }
    const docs = [...trouvees.values()];
    $('returns-empty').hidden = docs.length > 0;
    $('returns').replaceChildren(...docs.map((d) => {
      const c = d.data();
      const r = c.restitution || {};
      const avant = toDate(r.avant);
      const li = document.createElement('li');
      li.innerHTML = '<strong></strong><span class="muted small"></span><span class="small"></span><span class="small etiq"></span><span class="small remb"></span>';
      titreCommande(li, d.id, c.nom || c.email || 'Client');
      // Information seulement : le retour se coche et l'étiquette se refait sur la page de la commande.
      li.classList.add('cliquable');
      li.addEventListener('click', (e) => { if (!e.target.closest('a')) location.hash = `#commande/${encodeURIComponent(d.id)}`; });
      li.querySelector('.muted').remove();
      li.querySelector('span.small:not(.muted):not(.remb):not(.etiq)').textContent = (r.statut === 'echec'
        ? `Prélèvement échoué${r.erreur ? ` (${r.erreur})` : ''} : à relancer depuis Stripe.`
        : r.statut === 'a-recuperer' ? 'Matériel offert à récupérer.'
          : `À rendre avant le ${avant ? avant.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' }).replace(/(^| )1 /, '$11er ') : '?'}.`)
        + (r.motif === 'retractation' ? ' Rétractation.' : '');
      const e = c.etiquettes && c.etiquettes.retour;
      li.querySelector('.etiq').textContent = r.statut === 'a-recuperer' ? ''
        : e ? `Étiquette envoyée au client${e.livre ? ', colis arrivé' : e.etape ? '' : ', colis pas encore déposé'}.`
          : r.etiquette ? 'Étiquette envoyée au client.' : 'Étiquette de retour : créée automatiquement la nuit suivante.';
      const remb = c.remboursement;
      const rembEl = li.querySelector('.remb');
      if (remb) {
        const montant = remb.montant ? `${(remb.montant / 100).toLocaleString('fr-FR')} €` : '';
        rembEl.textContent = remb.statut === 'echec'
          ? `Remboursement ${montant} échoué${remb.erreur ? ` (${remb.erreur})` : ''} : à rembourser depuis Stripe.`
          : `Remboursement ${montant} : ${remb.statut === 'au-retour' ? 'au retour de la tablette' : remb.statut}.`;
        rembEl.classList.toggle('error', remb.statut === 'echec');
      }
      return li;
    }));
  } catch (err) {
    console.warn('Restitutions illisibles', err);
    $('returns-empty').hidden = false;
  }
}

// Une action de la gestion a changé des commandes (commande offerte, tablette envoyée…) : les listes
// « à envoyer », « en route » et « à récupérer » se relisent sans actualiser la page.
const relireListes = () => { loadOrders(); loadShipped(); loadReturns(); };
document.addEventListener('papote:maj', relireListes);
document.addEventListener('papote:listes', relireListes);

async function load() {
  await choisirBase();
  loadOrders();
  loadShipped();
  loadReturns();
  $('loading-families').hidden = false;
  try {
    const [famSnap, tabletSnap] = await Promise.all([
      getDocs(collection(db, 'families')),
      getDocs(query(collectionGroup(db, 'members'), where('role', '==', 'tablette'))),
    ]);
    const tablets = {};
    for (const d of tabletSnap.docs) {
      const fid = d.ref.parent.parent.id;
      (tablets[fid] = tablets[fid] || []).push({ ...d.data(), membreId: d.id });
    }
    // La famille inventée des examinateurs (functions/compte-demo.js) n'est pas un client : Réglages > Personnes la gère.
    families = await Promise.all(famSnap.docs.filter((d) => d.id !== 'demo-magasins').map(async (d) => {
      const posts = collection(db, 'families', d.id, 'posts');
      const [count, last, people, legacy] = await Promise.all([
        getCountFromServer(posts).then((c) => c.data().count).catch(() => null),
        getDocs(query(posts, orderBy('createdAt', 'desc'), limit(1))).then((s) => toDate(s.docs[0]?.data().createdAt)).catch(() => null),
        getCountFromServer(query(collection(db, 'families', d.id, 'members'), where('role', '==', 'famille'))).then((c) => c.data().count).catch(() => null),
        getCountFromServer(query(posts, where('hasMedia', '==', true))).then((c) => c.data().count).catch(() => 0),
      ]);
      const list = tablets[d.id] || [];
      const latest = (field) => list.reduce((max, t) => {
        const v = toDate(t[field]);
        return v && (!max || v > max) ? v : max;
      }, null);
      return {
        id: d.id, ...d.data(), posts: count, lastPost: last, people, legacy,
        hasTablet: list.length > 0,
        online: latest('lastOnline'),
        active: latest('lastActive'),
        vue: latest('lastSeen'),
        installee: latest('joinedAt'),
        version: list.map((t) => t.appVersion).filter(Boolean).sort().pop() || null,
      };
    }));
    render();
    refreshSim(families, tablets);
  } catch (err) {
    console.error(err);
    $('t-familles').innerHTML = '<tbody><tr><td class="error">Lecture impossible. Ce compte a-t-il les droits d\'administrateur ?</td></tr></tbody>';
  } finally {
    $('loading-families').hidden = true;
  }
}

// Demandes en attente dans une famille : l'administrateur peut les accepter, et désigner le
// propriétaire (par exemple après un changement de compte, quand plus personne ne peut accepter).
async function showPending(f, li) {
  let snap;
  try {
    snap = await getDocs(query(collection(db, 'families', f.id, 'members'), where('status', '==', 'pending')));
  } catch (err) { return; }
  if (snap.empty) return;
  const box = document.createElement('div');
  box.className = 'replace';
  for (const d of snap.docs) {
    const m = d.data();
    const row = el('div', 'membre-ligne');
    const nom = el('span', 'membre-nom', m.name);
    nom.append(el('small', null, `Veut rejoindre la famille${m.email ? ` · ${m.email}` : ''}`));
    const ok = el('button', 'secondary small-btn', 'Accepter');
    ok.type = 'button';
    const accept = async (asOwner) => {
      try {
        await updateDoc(d.ref, { status: 'active' });
        noterGeste(f.id, 'accepte', { nom: m.name });
        if (asOwner) { await updateDoc(doc(db, 'families', f.id), { createdBy: d.id }); noterGeste(f.id, 'proprietaire', { nom: m.name }); }
        row.replaceChildren(el('span', 'membre-nom', asOwner ? `${m.name} est maintenant propriétaire.` : `${m.name} a été accepté.`));
      } catch (err) {
        console.error(err);
        prevenir("Ce n'est pas enregistré.\n\nVérifiez la connexion, puis réessayez.");
      }
    };
    // L'action est attendue (await) : le bouton garde sa roue pendant l'enregistrement et un double appui ne repart pas.
    ok.addEventListener('click', async () => { if (await demander(`Accepter ${m.name} dans la famille de ${f.name} ?\n\n${m.name} verra les photos et les messages de la famille.`, { oui: 'Accepter' })) await accept(false); });
    row.append(nom, ok, menuPoints([
      { libelle: 'Accepter comme propriétaire', faire: async () => { if (await demander(`Accepter ${m.name} comme propriétaire ?\n\n${m.name} entre dans la famille de ${f.name} et en devient le **propriétaire**.`, { oui: 'Accepter comme propriétaire' })) await accept(true); } },
    ], `Actions pour ${m.name}`));
    box.append(row);
  }
  li.append(box);
}

// Membres d'une famille : l'administrateur peut, en secours, nommer ou retirer un responsable,
// changer le payeur (le responsable principal) et retirer un proche (jamais le payeur).
async function toggleMembers(f, li) {
  const out = li.querySelector('.members-out');
  if (!out.hidden) { out.hidden = true; return; }
  out.hidden = false;
  out.textContent = 'Chargement…';
  let snap;
  let fam;
  try {
    [snap, fam] = await Promise.all([
      getDocs(query(collection(db, 'families', f.id, 'members'), where('role', '==', 'famille'))),
      getDoc(doc(db, 'families', f.id)),
    ]);
  } catch (err) {
    console.error(err);
    out.textContent = 'Lecture impossible.';
    return;
  }
  const data = fam.data() || {};
  const admins = new Set(data.admins || []);
  const rerender = () => { out.hidden = true; toggleMembers(f, li); };
  const act = async (fn) => {
    try { await patienter('Enregistrement…', fn); annoncer('Enregistré'); rerender(); } catch (err) { console.error(err); prevenir("Ce n'est pas enregistré.\n\nVérifiez la connexion, puis réessayez."); }
  };
  const famRef = doc(db, 'families', f.id);
  const rows = snap.docs.filter((d) => d.data().status !== 'pending').map((d) => {
    const m = d.data();
    const isOwner = data.createdBy === d.id;
    const isResp = isOwner || admins.has(d.id);
    const row = el('div', 'membre-ligne');
    const nom = el('span', 'membre-nom', m.name);
    const carteManque = isOwner && data.carteAttendue && data.carteAttendue.uid === d.id && data.carteAttendue.commande === (data.abonnement || {}).stripeSubscriptionId;
    nom.append(el('small', null, [isOwner ? 'Responsable principal' : isResp ? 'Responsable' : 'Proche', m.email, carteManque ? 'carte pas encore ajoutée' : null].filter(Boolean).join(' · ')));
    row.append(nom);
    if (isOwner) return row;
    row.append(menuPoints([
      { libelle: isResp ? 'Ne plus le rendre responsable' : 'Rendre responsable', faire: async () => {
        if (!await demander(isResp ? `${m.name} n'est plus responsable ?\n\n${m.name} reste dans la famille de ${f.name}, sans les réglages des responsables.` : `Rendre ${m.name} responsable ?\n\n${m.name} pourra changer les réglages de la famille de ${f.name}.`, { oui: isResp ? 'Retirer le rôle' : 'Rendre responsable' })) return;
        await act(async () => {
          const next = new Set(admins);
          if (isResp) next.delete(d.id); else next.add(d.id);
          await updateDoc(famRef, { admins: [...next] });
          noterGeste(f.id, isResp ? 'plusResponsable' : 'responsable', { nom: m.name });
        });
      } },
      // « Changer le payeur » (Tanguy, 09/12) remplace « Faire propriétaire » : celui qui paie est le responsable
      // principal. Le serveur (gestionChangerPayeur) change ensemble la famille, la commande et la fiche du client chez
      // Stripe ; l'ancien payeur reste simple responsable, et peut ensuite être retiré.
      { libelle: 'Changer le payeur', faire: async () => {
        const nomFactures = await saisir(`${m.name} paiera pour la famille de ${f.name} ?\n\nPapote lui demande sa carte par e-mail (**${m.email || 'son adresse'}**) et dans l'appli. En attendant, la carte de l'ancien payeur est encore prélevée.\nL'ancien payeur reste responsable.\nNom complet pour les factures :`, m.name || '', { oui: 'Changer le payeur' });
        if (nomFactures === null) return;
        let r = null;
        await act(async () => { r = await appeler('gestionChangerPayeur', { fid: f.id, uid: d.id, nom: nomFactures.trim() }); });
        // La commande a changé de nom et d'adresse : le cadre « Commande, client et tablette » se relit.
        if (r) signalerChangement();
        if (r && r.stripe === 'echec') prevenir(`${m.name} est bien le nouveau payeur.\n\nMais Stripe n'a pas pris sa nouvelle adresse : corrigez-la sur la fiche du client dans Stripe.`);
      } },
      { libelle: 'Retirer de la famille', danger: true, faire: async () => {
        if (!await demander(`Retirer ${m.name} de la famille de ${f.name} ?\n\n${m.name} ne verra plus les photos ni les messages.`, { oui: 'Retirer', danger: true })) return;
        await act(async () => {
          if (admins.has(d.id)) { const next = new Set(admins); next.delete(d.id); await updateDoc(famRef, { admins: [...next] }); }
          await deleteDoc(d.ref);
          noterGeste(f.id, 'retire', { nom: m.name });
        });
      } },
    ], `Actions pour ${m.name}`));
    return row;
  });
  out.replaceChildren(...(rows.length ? rows : [Object.assign(document.createElement('p'), { className: 'small muted', textContent: 'Aucun proche.' })]));
}

// Tablette de remplacement : un code d'installation pour cette famille, créé par le serveur (gestionCodeRemplacement).
// Une seule tablette, pendant 7 jours (audit 8, R2 ; Tanguy 12/11) : une deuxième tablette avec le même code est
// refusée. Le code se tape dans la fenêtre d'installation du PC (« J'ai un code de remplacement ») : elle arrive déjà dans la famille, sans écran de bienvenue.
const codeLisible = (c) => `${c.slice(0, 4)}-${c.slice(4)}`;
const dateHeure = (t) => new Date(t).toLocaleString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }).replace(/(^| )1 /, '$11er ');
async function prepareReplacement(f, li) {
  const out = li.querySelector('.replace-out');
  let etat;
  try {
    etat = await patienter('Lecture du code de remplacement…', () => appeler('gestionCodeRemplacement', { fid: f.id, action: 'lire' }));
  } catch (err) {
    console.error(err);
    prevenir(`Le code de remplacement n'a pas pu être lu.\n\nVérifiez la connexion, puis réessayez.`);
    return;
  }
  // Pas encore de code : on le prépare tout de suite. Code en cours, déjà servi ou expiré : on l'affiche.
  if (!etat || !etat.code) {
    if (!await demander(`Préparer un code de remplacement ?\n\nIl installe une nouvelle tablette directement dans la famille de ${f.name}.\nValable pour **une seule tablette**, pendant **7 jours**.`, { oui: 'Préparer le code' })) return;
    etat = await nouveauCode(f);
    if (!etat) return;
  }
  if (!etat.code) { prevenir("Le code n'a pas pu être créé.\n\nVérifiez la connexion, puis réessayez."); return; }
  afficherCode(f, out, etat);
}

// Double clic sur « Nouveau code » : un seul appel à la fois ici, et le serveur rend le même code dans la minute.
let codeEnCreation = false;
async function nouveauCode(f, btn) {
  if (codeEnCreation) return null;
  codeEnCreation = true;
  if (btn) { btn.disabled = true; boutonCharge(btn, true); }
  try {
    return await patienter('Création du code…', () => appeler('gestionCodeRemplacement', { fid: f.id, action: 'nouveau' }));
  } catch (err) {
    console.error(err);
    prevenir(`Le code n'a pas pu être créé.\n\nVérifiez la connexion, puis réessayez.`);
    return null;
  } finally {
    codeEnCreation = false;
    if (btn) { btn.disabled = false; boutonCharge(btn, false); }
  }
}

function afficherCode(f, out, etat) {
  out.hidden = false;
  const lignes = [];
  if (etat.etat === 'valable') {
    lignes.push(el('p', 'code-remplacement', `Code de remplacement : ${codeLisible(etat.code)}`));
    lignes.push(el('p', '', 'Sur le PC : Stocks et envois, « J\'installe une tablette », puis « J\'ai un code de remplacement ».'));
    lignes.push(el('p', 'muted', `Pour une seule tablette, jusqu'au ${dateHeure(etat.expire)}.`));
  } else if (etat.etat === 'utilise') {
    lignes.push(el('p', 'code-remplacement', `Le code ${codeLisible(etat.code)} a servi${etat.utiliseLe ? ` le ${dateHeure(etat.utiliseLe)}` : ''} : la nouvelle tablette est entrée dans la famille. Il ne servira plus.`));
  } else {
    lignes.push(el('p', 'code-remplacement', `Le code ${codeLisible(etat.code)} a expiré${etat.expire ? ` le ${dateHeure(etat.expire)}` : ''} sans servir.`));
  }
  const nouveau = el('button', 'secondary small-btn', 'Nouveau code');
  nouveau.type = 'button';
  let enCours = false;
  nouveau.addEventListener('click', async () => {
    if (enCours) return; // double clic : une seule confirmation, un seul appel
    enCours = true;
    try {
      if (etat.etat === 'valable' && !await demander(`Faire un nouveau code pour ${f.name} ?\n\nL'ancien code **${codeLisible(etat.code)}** ne marchera plus.`, { oui: 'Nouveau code' })) return;
    } finally { enCours = false; }
    const r = await nouveauCode(f, nouveau);
    if (!r) return;
    if (!r.code) { prevenir("Le code n'a pas pu être créé.\n\nVérifiez la connexion, puis réessayez."); return; }
    afficherCode(f, out, r);
    annoncer(r.deja ? 'Code déjà créé à l\'instant' : 'Nouveau code créé');
  });
  const retirer = el('button', 'secondary small-btn danger', "Retirer l'ancienne tablette de la famille");
  retirer.type = 'button';
  retirer.addEventListener('click', () => removeOldTablets(f, retirer));
  out.replaceChildren(...lignes, nouveau, retirer);
}

// À faire une fois la nouvelle tablette installée : l'ancienne ne reçoit plus rien.
async function removeOldTablets(f, btn) {
  const snap = await getDocs(query(collection(db, 'families', f.id, 'members'), where('role', '==', 'tablette')));
  const list = snap.docs.map((d) => ({ ref: d.ref, ...d.data() }))
    .sort((a, b) => (toDate(b.joinedAt)?.getTime() || 0) - (toDate(a.joinedAt)?.getTime() || 0));
  // On garde les fiches de la tablette la plus récente (ses deux comptes, inscrits à la même installation).
  const newest = toDate(list[0]?.joinedAt)?.getTime() || 0;
  const old = list.filter((t) => newest - (toDate(t.joinedAt)?.getTime() || 0) > 10 * 60_000);
  if (!old.length) { prevenir("Aucune ancienne tablette à retirer.\n\nInstallez d'abord la nouvelle."); return; }
  if (!await demander(`Retirer l'ancienne tablette de ${f.name} ?\n\n${old.length > 1 ? `**${old.length} fiches**` : 'Sa fiche'} quitte${old.length > 1 ? 'nt' : ''} la famille. La nouvelle tablette reste.`, { oui: 'Retirer', danger: true })) return;
  btn.disabled = true;
  try {
    for (const t of old) await deleteDoc(t.ref);
    btn.textContent = 'Ancienne tablette retirée';
  } catch (err) {
    console.error(err);
    prevenir('L\'ancienne tablette n\'a pas pu être retirée.\n\nVérifiez la connexion, puis réessayez.');
    btn.disabled = false;
  }
}

// Suppression définitive demandée par le client (à contact@) : le nom retapé confirme. Le serveur refuse
// la famille offerte (Mamie) et une famille dont l'abonnement est en cours (gestionSupprimerFamille).
// Commande offerte partie chez le proche et pas encore close : a-t-on repris la tablette et ses accessoires ?
async function questionMateriel(commandes) {
  const partie = commandes.find((c) => c.offerte && c.expedition !== 'annulee' && !c.restitution
    && !['a-preparer', 'paiement-en-attente'].includes(c.expedition));
  if (!partie) return {};
  const recupere = await demander(`La tablette et ses accessoires sont déjà récupérés ?\n\nSi oui, la tablette revient en stock, à vérifier. Sinon, la commande reste « matériel à récupérer ».`,
    { oui: 'Oui, récupérés', non: 'Pas encore' });
  // Croix, fond ou Échap : on annule tout (pas « Pas encore »).
  if (recupere === null) return { annule: true };
  return { partie, recupere };
}

async function supprimerFamille(f, li, btn, commandes = []) {
  // Matériel pas encore noté (service offert jamais arrêté) : la question est posée ici.
  const { partie, recupere, annule } = await questionMateriel(commandes);
  if (annule) return;
  const nom = await saisir(`Supprimer la famille « ${f.name} » pour toujours ?\n\nMessages, photos, vidéos, rappels et membres : **rien ne pourra être récupéré**.\nPour confirmer, tapez le nom de la famille.`);
  if (nom == null) return;
  const simple = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().replace(/\s+/g, ' ').toLowerCase();
  if (!simple(nom) || simple(nom) !== simple(f.name)) { prevenir('Ce n\'est pas le bon nom.\n\nRien n\'a été supprimé.'); return; }
  btn.disabled = true;
  try {
    await patienter('Suppression de la famille…', () => appeler('gestionSupprimerFamille', { fid: f.id, nom, ...(partie ? { recupere } : {}) }));
    families = families.filter((x) => x.id !== f.id);
    signalerChangement();
    li.remove();
    location.hash = '#clients/familles';
    render();
    prevenir(`La famille « ${f.name} » est supprimée.\n\nToutes ses données sont effacées.`);
  } catch (err) {
    prevenir(`La famille n'a pas pu être supprimée.\n\n${messageErreur(err)}`, { lien: lienErreur(err) });
    btn.disabled = false;
  }
}

// Sans tablette : où en est le colis (families/{fid}.colis, écrit par le serveur), plutôt que « Pas de tablette » pour
// une famille dont la tablette est en préparation ou en route. Abonnement arrêté : la tablette est à rendre, dans son
// carton ou éteinte ; elle n'est pas « hors ligne » (rien à faire de plus que le retour, déjà dans À faire).
const COLIS_FAMILLE = { paiement: 'Paiement en attente', preparation: 'Tablette à préparer', 'en-route': 'Colis en route', arrivee: 'Colis arrivé, pas allumée', annulee: 'Commande annulée' };
function state(f) {
  if (!f.hasTablet) return { cls: 'none', label: COLIS_FAMILLE[f.colis?.etape] || 'Pas de tablette' };
  if (f.abonnement?.statut === 'resilie') return { cls: 'none', label: 'Tablette à rendre' };
  // Avant la date d'arrêt (3e passe, 10/12) : décès déclaré, tablette renvoyée en avance ou déclarée en panne
  // (families/{fid}.fin, écrit par le serveur). Éteinte, elle est sans doute dans son carton : pas « Hors ligne ».
  const fin = { deces: 'Décès déclaré', retour: 'Tablette à rendre', panne: 'En panne, retour attendu' }[f.fin?.etat];
  if (fin && (!f.online || Date.now() - f.online.getTime() > silenceTolereMs(f.veille))) return { cls: 'none', label: fin };
  // Pause hospitalisation en cours (4e passe, 10/12) : éteinte, ce n'est pas une panne de Papote.
  if (f.fin?.etat === 'hospitalisation' && Number(f.fin.jusqua) > Date.now() && (!f.online || Date.now() - f.online.getTime() > silenceTolereMs(f.veille))) {
    return { cls: 'none', label: 'Hospitalisation, tablette éteinte' };
  }
  if (!f.online || Date.now() - f.online.getTime() > silenceTolereMs(f.veille)) return { cls: 'off', label: `Hors ligne, vue ${ago(f.online)}` };
  return { cls: 'on', label: 'En ligne' };
}

let vueFamilles = null; // onglet de la liste des familles (off, on, idle, none, toutes)
// Sans signe de vie depuis 24 h : compté depuis le dernier toucher ou visage vu (21/11 : ne pas toucher n'est pas
// grave), ou depuis l'installation (ou la création de la famille) si rien encore ; une tablette installée aujourd'hui
// n'y est donc pas.
const pasTouchee = (f) => {
  if (!f.hasTablet) return false;
  const signe = [f.active, f.vue].filter(Boolean).sort((a, b) => b - a)[0];
  const depuis = signe || f.installee || toDate(f.createdAt);
  return !!depuis && Date.now() - depuis.getTime() > IDLE_MS;
};
const dansVue = (f) => vueFamilles === 'toutes' || (vueFamilles === 'idle' ? pasTouchee(f) : state(f).cls === vueFamilles);

// Chiffres de l'accueil : chacun ouvre la liste des familles correspondante.
document.querySelectorAll('[data-panneau="accueil"] .stat[data-vue]').forEach((el) => {
  el.tabIndex = 0;
  el.setAttribute('role', 'button');
  const choisir = () => { vueFamilles = el.dataset.vue; location.hash = '#clients/familles'; render(); };
  el.addEventListener('click', choisir);
  el.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); choisir(); } });
});
let ficheFamille = null; // famille ouverte sur sa page

// La famille ouverte est dans l'adresse (#clients/familles/fid) : lien direct depuis la page d'un client.
function familleDeLAdresse() {
  const [page, onglet, fid] = location.hash.slice(1).split('/');
  return page === 'clients' && onglet === 'familles' && fid ? decodeURIComponent(fid) : null;
}
function ouvrirFamille(fid) {
  location.hash = `#clients/familles/${encodeURIComponent(fid)}`;
}
$('famille-retour').addEventListener('click', () => { location.hash = '#clients/familles'; });
window.addEventListener('hashchange', () => {
  if (familleDeLAdresse() === ficheFamille) return;
  ficheFamille = familleDeLAdresse();
  render();
  window.scrollTo(0, 0);
});

// Page d'une famille : ses informations, ses membres, puis ce qu'on peut faire, chaque action expliquée.
const ABONNEMENT_FAMILLE = { offert: 'Offert', actif: 'Actif', impaye: 'Impayé', suspendu: 'Suspendu', resilie: 'Résilié', aucun: 'Aucun' };
function el(tag, classe, texte) {
  const e = document.createElement(tag);
  if (classe) e.className = classe;
  if (texte != null) e.textContent = texte;
  return e;
}
// Luminosité de l'écran en journée (families/{fid}.luminosite, 40 à 100 %). Plus réglable dans l'appli (14/12) :
// l'admin la change à la demande d'une famille (23/12). Absente ou hors bornes : « 70 % (par défaut) ».
function luminositeTexte(v) {
  return Number.isInteger(v) && v >= 40 && v <= 100 ? `${v} %` : '70 % (par défaut)';
}
function carteFamille(f) {
  const s = state(f);
  const tete = el('li', `family card ${s.cls}`);
  const titre = el('div', 'family-head');
  // Le ⋮ dépend des commandes de la famille (retour en cours) : posé dès qu'elles sont lues.
  const place = el('span');
  const abo = f.abonnement?.statut || 'aucun';
  titre.append(el('span', 'dot'), el('h2', null, f.name),
    el('span', `badge ${s.cls === 'on' ? 'ok' : s.cls === 'off' ? 'ko' : 'neutre'}`, s.label),
    el('span', `badge ${['impaye', 'suspendu'].includes(abo) ? 'ko' : ['actif', 'offert'].includes(abo) ? 'info' : 'neutre'}`, `Abonnement : ${(ABONNEMENT_FAMILLE[abo] || 'Aucun').toLowerCase()}`),
    el('span', 'espace'), place);
  // Ce qu'on regarde d'abord, en grand (fiche en gros, 30/12) : la tablette sert-elle, la famille envoie-t-elle.
  const chiffre = (valeur, texte) => { const t = el('div', 'fg-chiffre'); t.append(el('b', null, String(valeur)), el('span', null, texte)); return t; };
  const tuiles = el('div', 'fg-chiffres');
  // « il y a 7 h » : « 7 h » en grand, « depuis… » dessous (le chiffre tient sur un téléphone).
  const depuis = (texte, quoi) => (/^il y a /.test(texte) ? [texte.replace(/^il y a /, ''), `depuis ${quoi}`] : texte === 'jamais' ? ['—', `aucun ${quoi.replace(/^le dernier /, '')}`] : [texte, quoi]);
  tuiles.append(chiffre(...depuis(f.hasTablet ? ago(f.active) : '–', 'le dernier usage')), chiffre(...depuis(ago(f.lastPost), 'le dernier envoi')),
    chiffre(f.people ?? '–', f.people === 1 ? 'proche' : 'proches'));
  // Impayé (30/11) : dit sous le nom, avec qui appeler. « Arrêter l'abonnement » se fait sur la commande.
  const placeImpaye = el('div');
  placeImpaye.hidden = true;
  donnees().then((d) => d).catch(() => ({}))
    .then((d) => {
      const commandes = (d.commandes || []).filter((c) => c.fid === f.id);
      place.replaceWith(menuFamille(f, tete, commandes));
      if (!estImpaye(abo)) return;
      const c = commandes.find((x) => x.expedition !== 'annulee' && !x.offerte) || {};
      const g = (d.familles || []).find((x) => x.id === f.id) || {};
      const bloc = blocImpaye({ statut: abo, graceJusqua: g.graceJusqua, suspenduLe: g.suspenduLe || (abo === 'suspendu' ? g.majLe : null), resiliationLe: g.resiliationLe,
        payeur: c.nom, telephone: c.telephone, email: c.email,
        stripe: c.stripeCustomerId ? `https://dashboard.stripe.com/customers/${encodeURIComponent(c.stripeCustomerId)}` : null });
      // Page de l'admin, dans le même onglet : un bouton qui va à la commande, pas un lien d'alerte (regard neuf 31/12).
      if (c.id) bloc.querySelector('.boutons-impaye')?.append(Object.assign(document.createElement('button'), { type: 'button', className: 'secondary small-btn', textContent: 'Ouvrir la commande', onclick: () => { location.hash = `#commande/${encodeURIComponent(c.id)}`; } }));
      placeImpaye.replaceChildren(bloc);
      placeImpaye.hidden = false;
    });
  // Le nom se corrige au crayon, comme sur les pages tablette et carte SIM.
  // Le nom se voit chez tous les proches : un « Changer » avant, « Annuler » après (Tanguy 09/12).
  const ligneNom = ligneModifiable('Nom', f.name, { valeur: f.name,
    confirmer: (v) => `Renommer la famille « ${f.name} » en « ${String(v).trim()} » ?\n\nLe nouveau nom s'affiche chez tous ses proches.`,
    enregistrer: async (v) => {
    const nom = v.trim();
    if (!nom || nom.length > 40) { prevenir(nom ? 'Ce nom est trop long.\n\n40 caractères au plus.' : 'Il faut un nom.\n\nTapez le nom de la famille.'); return false; }
    try {
      if (nom !== f.name) {
        const avant = f.name;
        await patienter('Changement du nom…', () => updateDoc(doc(db, 'families', f.id), { name: nom }));
        noterGeste(f.id, 'nom', { avant });
      }
      f.name = nom;
      delete $('famille-fiche').dataset.fid;
      render();
      annoncer('Nom changé');
      return true;
    } catch (err) {
      prevenir(`Ce n'est pas enregistré.\n\n${messageErreur(err)}`);
      return false;
    }
  } });
  const infos = [
    ['Code de la famille', f.code ? `${f.code.slice(0, 4)}-${f.code.slice(4)}` : '–'],
    ['Version de Papote', f.version || '–'],
    ['Créée le', toDate(f.createdAt) ? toDate(f.createdAt).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }).replace(/(^| )1 /, '$11er ') : '–'],
  ];
  // Luminosité : touchée, la ligne ouvre la liste de 40 à 100 %. La tablette la prend tout de suite (rev).
  const lumActuelle = Number.isInteger(f.luminosite) && f.luminosite >= 40 && f.luminosite <= 100 ? f.luminosite : null;
  const ligneLum = ligneModifiable('Luminosité de jour', luminositeTexte(f.luminosite), {
    valeur: String(lumActuelle ?? 70),
    titreListe: 'Luminosité de la tablette le jour',
    liste: [100, 90, 80, 70, 60, 50, 40].map((n) => ({ valeur: String(n), titre: `${n} %`,
      detail: n === 70 ? 'Le réglage de départ' : n === 100 ? 'Plein soleil, vue fragile' : n === 40 ? 'Le plus doux' : null })),
    convertir: (v) => { const n = Number(v); if (!Number.isInteger(n) || n < 40 || n > 100) throw new Error('Choisissez une valeur de 40 à 100 %.'); return n; },
    confirmer: (v) => `Mettre l'écran de « ${f.name} » à ${v} % le jour ?\n\nLa tablette change tout de suite. Le soir, elle baisse toujours toute seule.`,
    enregistrer: async (v) => {
      try {
        if (v !== f.luminosite) {
          const avant = Number.isInteger(f.luminosite) ? f.luminosite : null;
          await patienter('Changement de la luminosité…', () => updateDoc(doc(db, 'families', f.id), { luminosite: v, rev: increment(1) }));
          noterGeste(f.id, 'luminosite', { avant });
        }
        f.luminosite = v;
        delete $('famille-fiche').dataset.fid;
        render();
        annoncer('Luminosité changée');
        return true;
      } catch (err) {
        prevenir(`Ce n'est pas enregistré.\n\n${messageErreur(err)}`);
        return false;
      }
    } });
  infos.push(['Luminosité de jour', luminositeTexte(f.luminosite)], ['Photos et messages', String(f.posts ?? '–')]);
  const dl = el('div', 'fg-lignes');
  for (const [k, v] of infos.filter(([, x]) => x && x !== '–')) {
    const l = el('div', 'fg-ligne');
    l.append(el('span', 'fg-libelle', k), el('b', 'fg-valeur', v));
    dl.append(l);
  }
  const boutons = el('div', 'fg-boutons no-print');
  const modifier = el('button', 'secondary fg-bouton', 'Modifier');
  modifier.type = 'button';
  modifier.dataset.modifierFamille = '';
  modifier.addEventListener('click', () => modifierCarte(`Modifier ${f.name}`, [ligneNom[1], ligneLum[1]]));
  boutons.append(modifier);
  // Commande, client et tablette (remplis par gestion.js, remplirLiensFamille) juste sous les chiffres.
  tete.append(titre, placeImpaye, tuiles, ...($('famille-liens') ? [$('famille-liens')] : []), dl, boutons);

  // Membres affichés d'office, avec les demandes « veut rejoindre » en tête.
  const membres = el('li', 'card');
  const sortie = el('div', 'members-out');
  sortie.hidden = true;
  membres.append(el('h2', null, 'Membres'), sortie);
  showPending(f, membres);
  toggleMembers(f, membres);
  // Qui a changé quoi sur cette famille depuis l'admin (nom, responsables, proches, offerte…).
  const changements = el('li');
  changements.append(carteHistorique('famille', f.id));
  return [tete, membres, changements];
}

// Actions sur la famille, rangées dans le ⋮ à côté de son nom, selon où elle en est ; chacune s'explique dans sa
// confirmation. Résiliée : seulement le retour de la tablette, puis la suppression une fois tout rendu.
function menuFamille(f, tete, commandes) {
  const statut = f.abonnement?.statut || 'aucun';
  const offerte = statut === 'offert';
  const paie = ['actif', 'impaye', 'suspendu'].includes(statut);
  const enService = ['actif', 'impaye', 'suspendu', 'offert'].includes(statut);
  const aRendre = commandes.find((c) => c.restitution && ['attendue', 'echec'].includes(c.restitution.statut) && c.expedition !== 'annulee');
  const enCours = commandes.find((c) => !['annulee'].includes(c.expedition) && !c.restitution && ['actif', 'impaye', 'suspendu', 'active', 'trialing', 'past_due'].includes(c.abonnement));
  const items = [
    aRendre ? { libelle: 'Voir le retour de la tablette', faire: () => { location.hash = `#commande/${encodeURIComponent(aRendre.id)}`; } } : null,
    enService && f.hasTablet ? { libelle: 'Préparer une tablette de remplacement', faire: () => prepareReplacement(f, $('famille-actions')) } : null,
    // Offrir : aussi une famille qui paie (son abonnement s'arrête, sans dernier mois ni retour : functions/passer-offerte.js),
    // ou arrêtée dont la tablette est encore chez le proche.
    offerte || statut === 'aucun' || paie || (statut === 'resilie' && aRendre && !aRendre.restitution.recueLe) ? { libelle: offerte ? 'Ne plus offrir le service' : 'Offrir le service', faire: async (b) => {
      if (!await demander(offerte
        ? `Ne plus offrir le service à « ${f.name} » ?\n\nSa tablette se met en pause. La tablette et ses accessoires sont à récupérer. Les photos et messages restent.`
        : paie ? `Offrir le service à « ${f.name} » ?\n\nSon abonnement **s'arrête tout de suite** : plus rien n'est prélevé. ${statut === 'actif' ? '' : 'Les mois en retard **sont effacés** : ils ne seront jamais réclamés. '}La tablette reste chez le proche. Les mois déjà payés ne sont pas remboursés.\nAucun e-mail ne part : prévenez la famille.`
          : aRendre ? `Offrir le service à « ${f.name} » ?\n\nLa famille **ne paiera plus rien** et garde la tablette : son retour n'est plus demandé.`
            : `Offrir le service à « ${f.name} » ?\n\nLa famille **ne paiera rien** et sa tablette ne sera jamais mise en pause.`,
      { oui: offerte ? 'Ne plus offrir' : 'Offrir le service' })) return;
      const { partie, recupere, annule } = offerte ? await questionMateriel(commandes) : {};
      if (annule) return;
      b.disabled = true;
      try {
        await patienter(offerte ? 'Arrêt du service offert…' : 'Mise en place du service offert…',
          () => appeler('gestionFamilleOfferte', { fid: f.id, offerte: !offerte, ...(paie ? { arreter: true } : {}), ...(partie ? { recupere } : {}) }));
        f.abonnement = { ...(f.abonnement || {}), statut: offerte ? 'aucun' : 'offert', ...(paie ? { finPeriode: null, resiliationLe: null, graceJusqua: null, essaiJusqua: null } : {}) };
        signalerChangement();
        render();
        annoncer(offerte ? 'Service plus offert' : 'Service offert');
      } catch (err) {
        prevenir(`Ce n'est pas enregistré.\n\n${messageErreur(err)}`);
        b.disabled = false;
      }
    } } : null,
    // Supprimer : ni abonnement payant en cours, ni tablette encore à rendre (une famille offerte aussi).
    aRendre || enCours || ['actif', 'impaye', 'suspendu'].includes(statut) ? null
      : { libelle: 'Supprimer la famille et ses données', danger: true, faire: (b) => supprimerFamille(f, tete, b, commandes) },
  ].filter(Boolean);
  // Toujours un ⋮, comme sur les autres fiches (23/12), même pour une seule action.
  return items.length ? menuPoints(items, `Actions pour la famille ${f.name}`, { menu: true }) : el('span');
}

// Résultat d'une action (code de remplacement) sous les membres.
function actionsFamille() {
  const carte = el('div', 'card replace-out small');
  carte.hidden = true;
  return carte;
}

function render() {
  const now = Date.now();
  const withTablet = families.filter((f) => f.hasTablet);
  const offline = withTablet.filter((f) => state(f).cls === 'off');

  // Liste par statut (les chiffres servent d'onglets) ; une famille ouverte a sa propre page.
  const rank = { off: 0, on: 1, none: 2 };
  const sorted = families.slice().sort((a, b) => rank[state(a).cls] - rank[state(b).cls] || a.name.localeCompare(b.name));
  const compte = (cls) => families.filter((f) => state(f).cls === cls).length;
  if (!vueFamilles) vueFamilles = compte('off') ? 'off' : 'toutes';
  const onglet = (vue, n, texte, classe) => {
    const el = document.createElement('div');
    el.className = `stat onglet ${classe || ''}${vue === vueFamilles ? ' actif' : ''}`;
    el.tabIndex = 0;
    el.setAttribute('role', 'button');
    el.setAttribute('aria-pressed', String(vue === vueFamilles));
    el.innerHTML = '<span></span><p></p>';
    el.querySelector('span').textContent = n;
    el.querySelector('p').textContent = texte;
    const choisir = () => { vueFamilles = vue; render(); };
    el.addEventListener('click', choisir);
    el.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); choisir(); } });
    return el;
  };
  $('kpi-familles').hidden = !families.length; // aucune famille : pas cinq cases à zéro au-dessus de la phrase
  $('kpi-familles').replaceChildren(
    onglet('off', compte('off'), 'hors ligne', 'warn'),
    onglet('on', compte('on'), 'en ligne', 'ok'),
    ...(vueFamilles === 'idle' || families.some(pasTouchee) ? [onglet('idle', families.filter(pasTouchee).length, 'sans signe de vie 24 h')] : []),
    onglet('none', compte('none'), 'sans tablette en service'),
    onglet('toutes', families.length, 'toutes les familles'),
  );
  const ABOS = { offert: 'Offert', actif: 'Actif', impaye: 'Impayé', suspendu: 'Suspendu', resilie: 'Résilié', aucun: 'Aucun' };
  const table = $('t-familles');
  const tete = ['Famille', 'Code', 'Tablette', 'Abonnement', 'Membres', 'Envois', 'Dernier envoi', 'Version'];
  const lignes = sorted.filter(dansVue).map((f) => {
    const tr = document.createElement('tr');
    tr.tabIndex = 0;
    const cellules = [f.name, f.code ? `${f.code.slice(0, 4)}-${f.code.slice(4)}` : '', state(f).label,
      ABOS[f.abonnement?.statut] || 'Aucun', f.people ?? '–', f.posts ?? '–', ago(f.lastPost), f.version || '–'];
    cellules.forEach((v, n) => {
      const td = document.createElement('td');
      if (n === 0) {
        const dot = document.createElement('span');
        dot.className = `dot ${state(f).cls}`;
        td.append(dot, ' ');
        const b = document.createElement('strong');
        b.textContent = v;
        td.append(b);
      } else td.textContent = v;
      tr.append(td);
    });
    tr.addEventListener('click', () => ouvrirFamille(f.id));
    tr.addEventListener('keydown', (e) => { if (e.key === 'Enter') ouvrirFamille(f.id); });
    return tr;
  });
  const thead = document.createElement('thead');
  thead.innerHTML = `<tr>${tete.map((t) => `<th>${t}</th>`).join('')}</tr>`;
  const tbody = document.createElement('tbody');
  if (lignes.length) tbody.append(...lignes);
  else tbody.innerHTML = families.length ? `<tr><td class="vide" colspan="${tete.length}">Aucune famille ici.</td></tr>`
    : `<tr><td class="vide premier" colspan="${tete.length}"><strong>Aucune famille pour l'instant.</strong></td></tr>`;
  table.classList.toggle('sans-ligne', !families.length);
  table.replaceChildren(thead, tbody);
  rangerTableau(table);
  ficheFamille = familleDeLAdresse();
  const ouverte = families.find((f) => f.id === ficheFamille);
  $('familles-liste').hidden = !!ouverte;
  $('famille-fiche').hidden = !ouverte;
  // Famille ouverte : une page à elle, sans les onglets de la liste.
  document.querySelector('[data-panneau="clients"] .onglets-caches').hidden = !!ouverte;
  if (ouverte && $('famille-fiche').dataset.fid !== ouverte.id + JSON.stringify(ouverte.abonnement || null)) {
    $('famille-fiche').dataset.fid = ouverte.id + JSON.stringify(ouverte.abonnement || null);
    $('families').replaceChildren(...carteFamille(ouverte));
    $('famille-actions').replaceChildren(actionsFamille());
  }
  if (!ouverte) delete $('famille-fiche').dataset.fid;
  const legacy = families.reduce((n, f) => n + (f.legacy || 0), 0);
  $('migrate-count').textContent = legacy
    ? `${legacy} envoi${legacy > 1 ? 's' : ''} encore dans la base (photos, vidéos et anciens vocaux).`
    : 'Tout est déjà dans Storage.';
  $('btn-migrate').disabled = !legacy;
}

// ---------- Transfert vers Storage ----------

function log(line) {
  $('migrate-log').hidden = false;
  $('migrate-log').textContent += `${line}\n`;
  $('migrate-log').scrollTop = $('migrate-log').scrollHeight;
}

async function dataUrlBlob(dataUrl) {
  return (await fetch(dataUrl)).blob();
}

async function migratePost(fid, snap) {
  const post = snap.data();
  const postRef = snap.ref;
  const mediaRef = (kind) => doc(postRef, 'media', kind);
  let blob;
  let ext;
  let field;
  const toDelete = [];
  if (post.type === 'photo') {
    const m = await getDoc(mediaRef('image'));
    if (!m.exists()) return 'sans fichier';
    blob = await dataUrlBlob(m.data().data);
    ext = 'jpg';
    field = 'imageUrl';
    toDelete.push(mediaRef('image'));
  } else if (post.type === 'video') {
    const parts = [];
    for (let i = 0; i < (post.chunks || 0); i++) {
      const part = await getDoc(mediaRef(`video${i}`));
      if (!part.exists()) return 'vidéo incomplète';
      parts.push(part.data().data);
      toDelete.push(mediaRef(`video${i}`));
    }
    blob = await dataUrlBlob(`data:${post.mime || 'video/webm'};base64,${parts.join('')}`);
    ext = (post.mime || '').includes('mp4') ? 'mp4' : 'webm';
    field = 'videoUrl';
  } else {
    return 'ignoré';
  }
  const path = `families/${fid}/media/${snap.id}.${ext}`;
  const fileRef = ref(storage, path);
  await uploadBytes(fileRef, blob, { contentType: blob.type || (ext === 'jpg' ? 'image/jpeg' : `video/${ext}`) });
  const url = await getDownloadURL(fileRef);
  // L'adresse d'abord, puis l'effacement des morceaux : la tablette ne perd jamais l'image.
  const batch = writeBatch(db);
  batch.update(postRef, { [field]: url, storagePath: path, hasMedia: false, chunks: 0 });
  toDelete.forEach((r) => batch.delete(r));
  await batch.commit();
  return `${Math.round(blob.size / 1024)} Ko`;
}

$('btn-migrate').addEventListener('click', async () => {
  if (!await demander('Ranger les anciennes photos et vidéos ?\n\nElles passent dans le nouveau stockage. Les photos restent, seules les anciennes copies sont retirées.', { oui: 'Ranger' })) return;
  $('btn-migrate').disabled = true;
  $('migrate-log').textContent = '';
  let done = 0;
  let failed = 0;
  for (const f of families.filter((x) => x.legacy)) {
    log(`— ${f.name}`);
    const snap = await getDocs(query(collection(db, 'families', f.id, 'posts'), where('hasMedia', '==', true)));
    for (const d of snap.docs) {
      try {
        const result = await migratePost(f.id, d);
        log(`  ${d.data().type} ${d.id} : ${result}`);
        done++;
      } catch (err) {
        console.error(err);
        log(`  ${d.data().type} ${d.id} : ÉCHEC (${err.code || err.message})`);
        failed++;
      }
    }
  }
  log(`Terminé : ${done} traités, ${failed} échecs.`);
  load();
});
