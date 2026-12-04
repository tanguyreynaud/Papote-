// gestion.js, chapitre 14 : Agir sur une tablette à distance (page de la tablette)
import { silenceTolereMs } from '../silence.js';
import {
  demander, saisir, prevenir, menuPoints, menusDansLaPage, annoncer, boutonCharge, patienter, ligneModifiable,
} from '../dialogue.js';
import { getApp } from 'https://www.gstatic.com/firebasejs/12.19.0/firebase-app.js';
import { getAuth } from 'https://www.gstatic.com/firebasejs/12.19.0/firebase-auth.js';
import { appeler, donnees as lireDonnees, signalerChangement, messageErreur } from '../gestion-api.js';
import {
  getFirestore, doc, collection, getDoc, setDoc, updateDoc, deleteDoc, onSnapshot, serverTimestamp, increment,
} from 'https://www.gstatic.com/firebasejs/12.19.0/firebase-firestore.js';
import { texteBloquee, reseauMobile, reseauAVoir, reseauVuDe, noterReseauVu, modePush } from '../sim.js';
import { $ } from './00-debut.js';
import { euros, jour, pluriel, codeCommande, h, stat, badge } from './01-mise-en-forme.js';
import { envoyerPieces, GENRES_PIECE, choisirGenre, prendreFichiers, lienPiece } from './03-pieces-jointes.js';
import { alerteEnGras } from './04-etat.js';
import { afficherFiche } from './05-navigation.js';
import { chargerDonnees, afficherTout } from './06-chargement.js';
import {
  etatTablette, classeEtat, DISPONIBLES, dansUneFamille, pasAVendre, tabletteLibre, badgesInstallation,
} from './08-calculs.js';
import { afficherAccueil } from './09-accueil.js';
import { simDuKit } from './10-commandes.js';
import { fin4, saisieEnCours } from './12-lignes-sim.js';
import { ilYA, afficherBatterie, blocAlertes, blocGardeFous } from './13-accessoires.js';
import {
  enregistrer, recevoirTablette, lierCourrielsAFaire, lierCourrielsRegles, lierMarquerReseauVu, lierOuvrirTablette,
  lierRemplirTablette, lierFichesAchetees, lierListeAchats, lierLienAchat,
} from './liens.js';
import {
  donnees, fixerDonnees, stopReleves, fixerStopReleves, stopOrdre, fixerStopOrdre, membreTablette,
  fixerMembreTablette, familleTablette, fixerFamilleTablette,
} from './etat.js';

lierCourrielsAFaire(courrielsAFaire);
lierCourrielsRegles(courrielsRegles);
lierMarquerReseauVu(marquerReseauVu);
lierOuvrirTablette(ouvrirTablette);
lierRemplirTablette(remplirTablette);
lierFichesAchetees(fichesAchetees);
lierListeAchats(listeAchats);
lierLienAchat(lienAchat);

// ---------- Agir sur une tablette à distance (page de la tablette) ----------
// Les ordres passent par families/{fid}/commands, comme ceux de l'app famille : le serveur réveille la
// tablette par notification (reveilOrdre), elle exécute et écrit le résultat dans le même document. Un
// ordre coûte quelques Ko à la tablette ; rien n'est ajouté à ses tours réguliers. Les « derniers relevés »
// viennent de sa fiche de membre, qu'elle met à jour avec son signal « en ligne » (rien de plus).

let bddAdmin = null;
// Base Firestore : celle d'origine, ou celle que config/base désigne (bascule en Europe), comme admin.js.
async function bdd() {
  if (bddAdmin) return bddAdmin;
  const app = getApp('admin');
  let d = getFirestore(app);
  try {
    const c = (await getDoc(doc(d, 'config', 'base'))).data() || {};
    if (typeof c.database === 'string' && c.database && c.database !== '(default)') d = getFirestore(app, c.database);
  } catch (e) { console.warn('config/base illisible, base d\'origine gardée', e); }
  bddAdmin = d;
  return d;
}

const heure = (d = new Date()) => d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
const relieeAUneFamille = (t) => !!(t && t.fid && t.tabletUid);

// Ordres disponibles : { type, titre, sous(t), attente (ms avant « pas de réponse »), confirmer(t) → extra ou null }.
const ORDRES = [
  { type: 'restart', titre: 'Redémarrer', sous: () => 'Elle dit quand Papote est revenue', attente: 240_000,
    confirmer: (t) => demander(`Redémarrer ${nomTablette(t)} ? Elle sera indisponible une minute, puis dira si Papote est bien revenue verrouillée.`, { oui: 'Redémarrer' }).then((ok) => (ok ? {} : null)) },
  { type: 'status', titre: 'État complet maintenant', sous: () => 'Wifi, internet, carte SIM, batterie, version', attente: 120_000 },
  { type: 'journal', titre: 'Lire le journal', sous: () => 'Ses 200 dernières lignes, à l\'instant', attente: 120_000 },
  { type: 'maj', titre: 'Mettre à jour maintenant', sous: (t, m) => (m && m.appVersion ? `Version ${m.appVersion} installée` : 'Vérifie la version publiée'), attente: 120_000 },
  { type: 'recharger', titre: 'Recharger l\'écran', sous: () => 'Si l\'écran semble figé, sans redémarrer', attente: 120_000 },
  { type: 'volumes', titre: 'Volumes', sous: (t, m, f) => (f ? `Général ${f.volume ?? 'auto'} · appel ${f.volumeAppel ?? 100} · sonnerie ${f.volumeSonnerie ?? 100}` : 'Général, appel, sonnerie'), choix: true },
  { type: 'verrouiller', titre: 'Verrouiller (perdue ou volée)', sous: () => 'Écran « tablette verrouillée », plus rien ne répond ; photos et données gardées', attente: 120_000, danger: true },
  { type: 'deverrouiller', titre: 'Déverrouiller', sous: () => 'Papote revient tel quel sur la tablette', attente: 120_000 },
  { type: 'usine', titre: 'Remettre à zéro', sous: () => 'Réglages d\'usine, tout est effacé', attente: 120_000, danger: true },
];
// Ordres qui exigent le n° de série de la tablette (elle refuse sinon) : l'admin le retape pour confirmer.
const AVEC_SERIE = {
  usine: (t) => `Remettre ${nomTablette(t)} à zéro, à distance ? TOUT est effacé sur la tablette (Papote, photos, réglages) : elle revient comme neuve, à réinstaller.`,
  verrouiller: (t) => `Verrouiller ${nomTablette(t)}, à distance ? Elle affichera « Cette tablette est verrouillée » avec notre adresse, plus rien ne répondra (ni appels, ni SOS). Les photos et données de la famille restent sur le serveur. Réversible avec « Déverrouiller ».`,
  deverrouiller: (t) => `Déverrouiller ${nomTablette(t)} ? Papote revient tel quel.`,
};
const nomTablette = (t) => (t.ref ? `la tablette ${t.ref}` : 'cette tablette');

// « Vu » sur l'alerte réseau d'une tablette : gardé sur sa fiche de membre (reseauVu, firestore.rules), l'alerte quitte
// l'accueil et ne revient que si le réseau empire (sim.js, reseauAVoir). Depuis l'accueil (menu ⋮) ou sa page.
// Lignes « e-mail perdu » (functions/courriels-perdus.js, lignesAFaire) : mêmes groupes, même ordre que le serveur,
// avec les fiches de chaque groupe pour « Réglé ».
function courrielsAFaire() {
  const textes = donnees.courrielsAFaire || [];
  const groupes = new Map();
  for (const c of (donnees.courrielsPerdus || []).filter((x) => x && x.statut === 'a-faire')) {
    if (!groupes.has(c.a)) groupes.set(c.a, []);
    groupes.get(c.a).push(c);
  }
  return [...groupes.values()].map((liste, i) => ({
    texte: textes[i] || `E-mail non reçu par ${liste[0].a}`, ids: liste.map((c) => c.id),
    commande: (liste.find((c) => c.commande) || {}).commande || null,
  }));
}

async function courrielsRegles(ids) {
  try {
    await patienter('Ligne notée comme réglée…', async () => {
      for (const id of ids) await appeler('gestionCourrielTraite', { id });
    });
    donnees.courrielsPerdus = (donnees.courrielsPerdus || []).filter((c) => !ids.includes(c.id));
    const restants = courrielsAFaire().length;
    donnees.courrielsAFaire = (donnees.courrielsAFaire || []).slice(0, restants);
    afficherAccueil();
    annoncer('Réglé');
    chargerDonnees().catch(() => null);
  } catch (e) {
    prevenir(`La ligne n'a pas pu être notée comme réglée (${messageErreur(e)}).`);
  }
}

async function marquerReseauVu(fid, uid, r, bouton = null) {
  if (bouton) { if (bouton.disabled) return; bouton.disabled = true; boutonCharge(bouton, true); }
  const vu = reseauVuDe(r);
  try {
    await patienter('Alerte réseau notée comme vue…', async () => updateDoc(doc(await bdd(), 'families', fid, 'members', uid), { reseauVu: vu }));
    noterReseauVu(fid, vu);
    annoncer('Alerte vue');
  } catch (e) {
    prevenir(`L'alerte n'a pas pu être notée comme vue (${messageErreur(e)}).`);
  } finally {
    if (bouton) { bouton.disabled = false; boutonCharge(bouton, false); }
  }
}

// Réseau mobile chez le client : état du service, antennes entendues (la plus forte d'abord), alerte éventuelle.
function blocReseau(r, { vu = null, fid = null, uid = null } = {}) {
  if (!r) return null;
  const aVoir = reseauAVoir(r, vu);
  const quand = vu && vu.le ? new Date(vu.le).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' }) : null;
  let bouton = null;
  if (aVoir && fid && uid) {
    bouton = h('button', { type: 'button', class: 'secondary small-btn no-print', title: 'L\'alerte quitte l\'accueil et ne revient que si le réseau empire',
      onclick: () => marquerReseauVu(fid, uid, r, bouton) }, 'Vu');
  }
  return h('div', { class: 'reseau-mobile' },
    h('h3', {}, 'Réseau mobile chez le client'),
    r.alerte && aVoir ? alerteEnGras(r.alerte, bouton) : null,
    r.alerte && !aVoir ? h('p', { class: 'small' }, r.alerte,
      h('span', { class: 'muted' }, ` · vu${quand ? ` le ${quand}` : ''}, l'alerte ne revient que si le réseau empire`)) : null,
    r.service ? h('p', { class: 'small' }, `Carte SIM : ${r.service}`) : null,
    r.antennes.length
      ? h('ul', { class: 'small' }, ...r.antennes.map((a) => h('li', {}, a.texte, a.utilisee ? h('span', { class: 'muted' }, ' · utilisée') : null)))
      // Carte bloquée : la tablette ne lit plus ses antennes, rien à dire de plus.
      : r.bloquee ? null : h('p', { class: 'muted small' }, 'Aucune antenne listée (position coupée sur la tablette, ou pas encore relevé).'));
}

// Réveil de la tablette (sim.js, modePush) : une ligne lisible, en rouge quand il faut s'en occuper ; rien pour les
// tablettes qui ne l'envoient pas encore.
function lignePush(p) {
  if (!p) return null;
  return h('p', { class: p.alerte ? 'error push-mode' : 'small push-mode' }, `Notifications : ${p.texte}`,
    p.alerte ? ' · push en panne depuis plus de 24 h' : null);
}

// Fiche de membre de la tablette, en direct : en ligne, batterie, carte SIM, version.
function blocReleves(zone, t) {
  if (stopReleves) { stopReleves(); fixerStopReleves(null); }
  fixerMembreTablette(null);
  fixerFamilleTablette(null);
  zone.hidden = !relieeAUneFamille(t);
  $('dt-pli-reseau').hidden = true;
  if (zone.hidden) return;
  zone.replaceChildren(h('div', { class: 'card' }, h('p', { class: 'muted small' }, 'Lecture de la fiche de la tablette…')));
  const dessiner = () => {
    const m = membreTablette || {};
    const b = m.battery || {};
    const sim = m.sim || null;
    const ms = (v) => (v && typeof v.toMillis === 'function' ? v.toMillis() : v || null);
    const enLigne = ms(m.lastOnline);
    const signal = sim && sim.signal >= 0 ? `${sim.signal} / 4` : null;
    const mo = sim && sim.dataMoisMo >= 0 ? sim.dataMoisMo : null;
    // Forfait de la ligne notée dans le stock (1 Go sinon) : la data du mois se lit par rapport à lui.
    const ligne = donnees.sims.find((x) => x.id === t.simId);
    const go = ligne && ligne.go != null ? ligne.go : 1;
    const part = mo != null && go ? Math.round((mo / (go * 1024)) * 100) : null;
    // Une ligne absente (null) ne doit pas s'écrire « null » : replaceChildren écrit tout ce qu'on lui donne.
    // Le souci de réseau en bandeau tout en haut, puis les quatre chiffres ; le détail des antennes est une ligne repliée plus bas.
    const reseau = blocReseau(reseauMobile(sim), { vu: m.reseauVu || null, fid: t.fid, uid: t.tabletUid });
    // L'alerte (p.error) et l'état de la carte restent visibles dans le relevé ; seules les antennes sont repliées plus bas.
    const alerte = reseau && reseau.querySelector(':scope > p.error');
    const souci = alerte ? h('div', { class: 'reseau-mobile alerte-reseau' }, alerte) : null;
    const etatCarte = reseau ? h('div', { class: 'reseau-mobile etat-reseau' }, ...[...reseau.children].filter((x) => x.tagName === 'P' && !x.classList.contains('muted'))) : null;
    const retard = enLigne && Date.now() - enLigne > silenceTolereMs(familleTablette && familleTablette.veille);
    zone.replaceChildren(...[
      souci,
      h('h2', { class: 'sr-only' }, 'En ce moment'),
      h('div', { class: 'card' }, h('div', { class: 'stats tuiles quatre' },
        stat(enLigne ? ilYA(enLigne) : '—', 'dernier signe de vie', retard ? 'ne répond plus ?' : 'en ligne', retard ? 'warn' : null),
        stat(b.level != null ? `${b.level} %` : '—', 'batterie', b.charging ? 'sur le chargeur' : 'débranchée', b.charging === false ? 'warn' : null),
        sim && sim.bloquee ? stat('Carte SIM', texteBloquee(sim).replace('Carte SIM ', ''), null, 'warn') : stat(sim ? (sim.reseau || sim.operateur || 'Carte SIM') : 'Wi-Fi', sim ? [sim.operateur !== sim.reseau ? sim.operateur : null, signal ? `signal ${signal}` : null].filter(Boolean).join(' · ') || 'carte SIM' : 'pas de carte SIM'),
        sim && mo != null
          ? stat(mo >= 1024 ? `${String(Math.round(mo / 102.4) / 10).replace('.', ',')} Go` : `${mo} Mo`, `utilisés sur ${String(go).replace('.', ',')} Go ce mois`, part != null ? `${part} % du forfait` : null, part >= 88 ? 'warn' : null)
          : stat(m.appVersion || '—', 'version de Papote')),
      sim && mo != null ? h('p', { class: 'muted small ligne-version' }, `Version de Papote : ${m.appVersion || 'inconnue'}`) : null,
      etatCarte && etatCarte.children.length ? etatCarte : null,
      lignePush(modePush(sim))),
    ].filter(Boolean));
    const antennes = reseau ? reseau.querySelectorAll('li').length : 0;
    const detailReseau = !!reseau && !!reseau.querySelector('ul, p');
    $('dt-pli-reseau').hidden = !detailReseau;
    if (detailReseau) {
      $('dt-n-reseau').textContent = antennes ? pluriel(antennes, 'antenne') : 'détail';
      $('dt-reseau').replaceChildren(reseau, h('p', { class: 'muted small' }, 'Envoyés par la tablette quand elle est en ligne ; la page se met à jour toute seule.'));
    }
    rafraichirSousTitres();
  };
  bdd().then((d) => {
    if ($('dt-releves') !== zone || tabletteOuverte !== t.id) return;
    fixerStopReleves(onSnapshot(doc(d, 'families', t.fid, 'members', t.tabletUid), (snap) => {
      fixerMembreTablette(snap.exists() ? snap.data() : {});
      dessiner();
    }, (err) => {
      console.warn('Fiche de la tablette illisible', err);
      zone.replaceChildren(h('div', { class: 'card' }, h('p', { class: 'muted small' }, `Fiche de la tablette illisible (${messageErreur(err)}).`)));
    }));
    getDoc(doc(d, 'families', t.fid)).then((snap) => { fixerFamilleTablette(snap.exists() ? snap.data() : {}); rafraichirSousTitres(); }).catch(() => null);
  });
}

// Les sous-titres des boutons (version installée, volumes) suivent les relevés.
function rafraichirSousTitres() {
  const zone = $('dt-agir-menu');
  const t = donnees && donnees.stock.find((x) => x.id === tabletteOuverte);
  if (!t) return;
  zone.querySelectorAll('button[data-ordre]:not(:disabled) small').forEach((el) => {
    const o = ORDRES.find((x) => x.type === el.parentElement.dataset.ordre);
    if (o) el.textContent = o.sous(t, membreTablette, familleTablette);
  });
}

// Boutons d'action, chacun avec son retour visible : « Un instant… » puis le résultat daté (ou « pas de réponse »).
function blocAgir(zone, t) {
  if (stopOrdre) { stopOrdre(); fixerStopOrdre(null); }
  // Les ordres à distance sont rangés dans le menu « Actions » en haut de la page ; cette carte n'apparaît que
  // pour montrer leur réponse (ou la saisie des volumes, ou le journal).
  zone.hidden = true;
  $('dt-agir-menu').replaceChildren();
  if (!relieeAUneFamille(t)) return;
  const retour = h('div', { class: 'retour-ordre', hidden: true, role: 'status' });
  const detail = h('div', { hidden: true });
  const choix = h('div', { class: 'choix-ordre', hidden: true });
  const boutons = new Map();
  const occuper = (actif) => boutons.forEach((b) => { b.disabled = actif; });
  const montrer = (texte, classe) => {
    zone.hidden = false;
    retour.hidden = false;
    retour.className = `retour-ordre ${classe || ''}`;
    retour.textContent = texte;
  };
  const RARES = ['verrouiller', 'usine'];
  const bouton = (o) => {
    const b = h('button', { type: 'button', class: o.danger ? 'danger' : null, 'data-ordre': o.type },
      o.titre, h('small', {}, o.sous(t, membreTablette, familleTablette)));
    if (o.type === 'usine' && !['revenue', 'perdue', 'a-reparer', 'hors-service'].includes(t.etat)) {
      b.disabled = true;
      b.querySelector('small').textContent = 'Seulement une tablette revenue, perdue, à réparer ou hors service';
    }
    b.addEventListener('click', () => lancerOrdre(o, b));
    boutons.set(o.type, b);
    return b;
  };
  // Tablette volée : un seul geste coupe son identité (fonction tabletteVolee, functions/tablette-volee.js).
  const volee = h('button', { type: 'button', class: 'danger', 'data-volee': '' },
    'Tablette volée : tout couper', h('small', {}, 'Verrouille (ou efface), sort de la famille, désactive ses comptes'));
  volee.addEventListener('click', () => couperTablette(volee));
  boutons.set('volee', volee);
  const menu = h('div', { class: 'menu-actions', 'data-texte': 'Actions', 'data-titre': 'Actions à distance sur la tablette' },
    h('p', { 'data-section': '' }, 'À distance (réponse en moins d\'une minute)'),
    ...ORDRES.filter((o) => !RARES.includes(o.type)).map(bouton),
    h('p', { 'data-section': '' }, 'Perdue ou volée'),
    ...ORDRES.filter((o) => RARES.includes(o.type)).map(bouton),
    volee);
  $('dt-agir-menu').append(menu);
  menusDansLaPage($('dt-agir-menu'));
  zone.replaceChildren(h('h2', {}, 'Action à distance'), choix, retour, detail);

  async function lancerOrdre(o, b) {
    detail.hidden = true;
    if (o.type === 'volumes') return choisirVolumes();
    let extra = {};
    if (o.confirmer) {
      extra = await o.confirmer(t);
      if (!extra) return;
    }
    if (AVEC_SERIE[o.type]) {
      const serie = t.numero || t.serieAndroid;
      if (!serie) { prevenir(`Impossible de « ${o.titre} » à distance. Le n° de série de cette tablette n\'est pas noté sur sa fiche, et la tablette l\'exige.`); return; }
      const saisi = await saisir(`${AVEC_SERIE[o.type](t)}\n\nPour confirmer, retapez son numéro :`, '', { oui: o.titre });
      if (saisi == null) return;
      if ((saisi || '').trim().toUpperCase() !== String(t.ref || serie).toUpperCase()) { prevenir('Numéro différent : rien n\'a été fait.'); return; }
      extra = { serie };
    }
    await envoyer(o, b, o.type === 'journal' ? 'status' : o.type, extra);
  }

  // Ordre verrouiller (ou usine) envoyé AVANT de sortir la tablette de sa famille, fiches membre supprimées, compte
  // des appels désactivé, jetons révoqués, clé App Check retirée, fiche « perdue » ; le compte de la tablette est
  // désactivé dès qu'elle a exécuté l'ordre. Le serveur cherche la tablette par son n° de série Android.
  async function couperTablette(b) {
    detail.hidden = true;
    if (!t.serieAndroid) { prevenir('Impossible de la couper à distance. Le n° de série Android de cette tablette n\'est pas noté sur sa fiche.'); return; }
    const effacer = await demander(`Effacer aussi tout le contenu de ${nomTablette(t)} ?\n\nTablette volée ou perdue pour de bon : la remise à zéro efface tout. Si on compte la retrouver, la verrouiller suffit.`, { oui: 'Remettre à zéro', non: 'Verrouiller seulement', danger: true });
    const saisi = await saisir(`Tout couper sur ${nomTablette(t)} ?\n\nElle reçoit l'ordre de ${effacer ? 'tout effacer (remise à zéro)' : 'se verrouiller'}, sort de sa famille (plus aucune photo ni message), ses comptes sont désactivés et la fiche passe en « Perdue ». Pour la remettre en service, il faudra la réinstaller.\n\nPour confirmer, retapez son numéro :`, '', { oui: 'Tout couper' });
    if (saisi == null) return;
    if ((saisi || '').trim().toUpperCase() !== String(t.ref || t.serieAndroid).toUpperCase()) { prevenir('Numéro différent : rien n\'a été fait.'); return; }
    occuper(true);
    boutonCharge(b, true);
    montrer(`Un instant… coupure de ${nomTablette(t)} demandée à ${heure()}.`, 'en-attente');
    try {
      const r = await appeler('tabletteVolee', { serie: t.serieAndroid, effacer: effacer === true });
      const morceaux = [
        r.ordre ? `ordre « ${effacer ? 'Remettre à zéro' : 'Verrouiller'} » envoyé` : 'aucun ordre (tablette déjà hors famille)',
        `${r.membres || 0} fiche(s) membre supprimée(s)`,
        `${(r.desactives || []).length} compte(s) désactivé(s)`,
        `${r.cles || 0} clé(s) App Check retirée(s)`,
        'fiche passée en « Perdue »',
      ];
      boutonCharge(b, false);
      montrer(`✓ ${heure()} · ${morceaux.join(', ')}.${r.attente ? ` ${r.attente}` : ''}${(r.erreurs || []).length ? ` À vérifier : ${r.erreurs.join(' ; ')}` : ''} Pensez à suspendre la carte SIM (Lyca).`, 'ok');
      signalerChangement();
    } catch (err) {
      occuper(false);
      boutonCharge(b, false);
      montrer(`La tablette n'a pas pu être coupée (${messageErreur(err)}).`, 'ko');
    }
  }

  async function envoyer(o, b, type, extra) {
    occuper(true);
    boutonCharge(b, true);
    const demandeA = heure();
    montrer(`Un instant… « ${o.titre} » demandé à ${demandeA}, la tablette se réveille.`, 'en-attente');
    let ref = null;
    try {
      const d = await bdd();
      const uid = getAuth(getApp('admin')).currentUser.uid;
      ref = doc(collection(d, 'families', t.fid, 'commands'));
      await setDoc(ref, { type, target: t.tabletUid, createdBy: uid, createdAt: serverTimestamp(), state: 'pending', ...extra });
      // Marqueur de changement de la famille : une tablette d'avant la 2.99.99 ne relit ses ordres qu'à ce signal.
      await updateDoc(doc(d, 'families', t.fid), { rev: increment(1) }).catch(() => null);
    } catch (err) {
      occuper(false);
      boutonCharge(b, false);
      montrer(`L'ordre n'a pas pu être envoyé (${messageErreur(err)}).`, 'ko');
      return;
    }
    const fini = (texte, classe) => {
      if (stopOrdre) { stopOrdre(); fixerStopOrdre(null); }
      clearTimeout(minuterie);
      occuper(false);
      boutonCharge(b, false);
      montrer(texte, classe);
    };
    let minuterie = setTimeout(() => {
      fini(`Pas de réponse après ${Math.round((o.attente || 120_000) / 60_000)} min : la tablette est peut-être éteinte ou sans réseau. Elle fera « ${o.titre} » dès qu'elle se reconnectera.`, 'ko');
    }, o.attente || 120_000);
    fixerStopOrdre(onSnapshot(ref, async (snap) => {
      const c = snap.data();
      if (!c || c.state === 'pending') return;
      if (c.state === 'running') { montrer(`${heure()} · ${c.result || 'La tablette redémarre…'} Papote dira quand elle est revenue.`, 'en-attente'); return; }
      const ok = c.state === 'done';
      let texte = c.result || (ok ? 'C\'est fait.' : 'La tablette n\'a pas pu le faire.');
      if (o.type === 'journal' && ok) texte = await montrerJournal(texte);
      fini(`${ok ? '✓' : '✗'} ${heure()} · ${texte}`, ok ? 'ok' : 'ko');
      deleteDoc(ref).catch(() => null); // résultat affiché : l'ordre n'a plus besoin d'être gardé
    }, (err) => fini(`Résultat illisible (${messageErreur(err)}).`, 'ko')));
  }

  // Journal : la tablette vient de l'envoyer avec son état (ordre « status »), on le lit dans families/{fid}/logs.
  async function montrerJournal(etat) {
    try {
      const d = await bdd();
      const snap = await getDoc(doc(d, 'families', t.fid, 'logs', t.tabletUid));
      const lignes = snap.exists() ? snap.get('lines') || '' : '';
      const quand = snap.exists() && snap.get('updatedAt') && snap.get('updatedAt').toDate ? snap.get('updatedAt').toDate() : null;
      detail.hidden = false;
      zone.hidden = false;
      detail.replaceChildren(
        h('p', { class: 'small muted' }, `Journal de la tablette${quand ? ` (envoyé le ${quand.toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })})` : ''} · ${lignes ? lignes.split('\n').length : 0} lignes, la plus récente en bas.`),
        h('pre', { class: 'journal-tablette' }, lignes || 'Journal vide.'));
      return `${etat} Journal reçu, ci-dessous.`;
    } catch (err) {
      return `${etat} Journal illisible (${messageErreur(err)}).`;
    }
  }

  // Volumes (10 à 100) : mêmes réglages que la famille (families/{fid}.volume…), la tablette les relit au réveil.
  function choisirVolumes() {
    const f = familleTablette || {};
    const champ = (nom, valeur, libelle) => {
      const input = h('input', { type: 'number', min: 10, max: 100, step: 5, value: valeur ?? '', name: nom, 'aria-label': libelle, placeholder: 'auto' });
      return [h('label', { class: 'small' }, `${libelle} `, input), input];
    };
    const [lg, ig] = champ('volume', f.volume, 'Général');
    const [la, ia] = champ('volumeAppel', f.volumeAppel ?? 100, 'Appel');
    const [ls, is] = champ('volumeSonnerie', f.volumeSonnerie ?? 100, 'Sonnerie');
    const appliquer = h('button', { type: 'button', class: 'primary small-btn' }, 'Appliquer');
    appliquer.addEventListener('click', async () => {
      const champs = { rev: increment(1) };
      for (const [cle, input] of [['volume', ig], ['volumeAppel', ia], ['volumeSonnerie', is]]) {
        if (input.value === '') continue;
        const v = Number(input.value);
        if (!Number.isInteger(v) || v < 10 || v > 100) { montrer('Chaque volume va de 10 à 100.', 'ko'); return; }
        champs[cle] = v;
      }
      boutonCharge(appliquer, true);
      try {
        const d = await bdd();
        await updateDoc(doc(d, 'families', t.fid), champs);
        fixerFamilleTablette({ ...f, ...champs, rev: undefined });
        rafraichirSousTitres();
        montrer(`✓ ${heure()} · Volumes enregistrés : la tablette les applique à son réveil (notification envoyée).`, 'ok');
        choix.hidden = true;
      } catch (err) {
        montrer(`Volumes non enregistrés (${messageErreur(err)}).`, 'ko');
      } finally {
        boutonCharge(appliquer, false);
      }
    });
    const annuler = h('button', { type: 'button', class: 'secondary small-btn', onclick: () => { choix.hidden = true; if (retour.hidden) zone.hidden = true; } }, 'Annuler');
    choix.hidden = false;
    zone.hidden = false;
    choix.replaceChildren(h('strong', {}, 'Volumes'), lg, la, ls, h('span', { class: 'choix-boutons' }, appliquer, annuler));
    ig.focus();
  }
}

// Page d'une tablette : informations, achat, documents, historique.
let tabletteOuverte = null;
function ouvrirTablette(id) {
  location.hash = `#tablette/${encodeURIComponent(id)}`;
}
// Lien vers la page d'une famille (son nom), ou rien si la famille n'est pas connue.
function lienFamille(fid) {
  const f = fid && (donnees.familles || []).find((x) => x.id === fid);
  return f ? h('a', { href: `#clients/familles/${encodeURIComponent(fid)}` }, f.nom || f.name || 'Famille') : null;
}

function remplirTablette(id) {
  const t = donnees.stock.find((x) => x.id === id);
  if (!t) {
    $('dt-titre').textContent = 'Tablette introuvable';
    $('dt-infos').replaceChildren(h('p', {}, 'Elle a peut-être été supprimée.'));
    return;
  }
  // Même tablette déjà affichée : ne pas effacer ce qui est en cours de saisie.
  const f = $('f-tablette');
  tabletteOuverte = t.id;
  f.dataset.charge = t.id;
  const nom = [t.ref, t.numero || t.modele].filter(Boolean).join(' · ') || 'sans nom';
  $('dt-titre').textContent = t.ref ? `Tablette ${t.ref}` : `Tablette ${nom}`;
  const etatAffiche = etatTablette(t);
  $('dt-etat').replaceChildren(badge(donnees.etats[etatAffiche] || etatAffiche, classeEtat(etatAffiche)));
  document.title = `Papote · Tablette ${t.ref || ''}`.trim();
  const c = t.commande && donnees.commandes.find((x) => x.id === t.commande);
  // Chaque information se modifie seule (petit crayon) ; l'état change par les boutons d'action.
  const ligne = (k, v) => (v ? [h('dt', {}, k), h('dd', {}, v)] : []);
  const changerTablette = (champs) => enregistrerTablette(() => appeler('gestionStock', { action: 'modifier', id: t.id, champs }));
  const modif = (libelle, affiche, champ, opts = {}) => ligneModifiable(libelle, affiche, { ...opts,
    enregistrer: (v) => changerTablette({ [champ]: v }) });
  // Carte SIM : une ligne du registre libre (avec numéro ou ICCID), ou l'ancienne saisie gardée telle quelle.
  const simsPossibles = donnees.sims.filter((l) => l.id === t.simId || (!l.tablette && l.statut !== 'resiliee' && (l.numero || l.iccid)));
  const actions = actionsTablette(t, c);
  const infos = $('dt-infos');
  if (!(infos.dataset.id === t.id && saisieEnCours(infos))) {
    infos.dataset.id = t.id;
    // Deux cartes côte à côte : chez qui elle est, ce qu'elle est (maquette du 20/11). La frise est au-dessus.
    const groupe = (titre, ...lignes) => (lignes.flat().length
      ? h('section', { class: 'card fiche-groupe' }, h('h2', {}, titre), h('dl', { class: 'fiche kv' }, ...lignes)) : null);
    infos.replaceChildren(...[
      groupe('Chez qui',
      // Jumelée sans commande (tablette de test) : elle reste dans sa famille, hors du stock à vendre, rien à faire.
      ...ligne('Famille', DISPONIBLES.includes(t.etat) && dansUneFamille(t) ? badge(pasAVendre(t), 'info') : lienFamille(t.fid)),
      // Attribuée à une commande par « Préparer l'envoi » (SIM, accessoires, étiquette), pas à la main.
      ...ligne('Commande', c ? h('a', { href: `#commande/${encodeURIComponent(c.id)}` }, `Commande ${codeCommande(c.code)}${c.offerte ? ' (offerte)' : ''}`) : dansUneFamille(t) ? null : h('span', { class: 'muted' }, 'pas encore attribuée')),
      ...ligne('Client', c && c.email ? h('a', { href: `#client/${encodeURIComponent(c.email.toLowerCase())}` }, c.nom || c.email) : c ? c.nom : null),
      ...ligne('Site', ligneVente(t)),
      ),
      groupe('La tablette',
      ...(fichesAchetees(t).length
        // Fiche créée à l'installation faute d'achat « En stock » : on choisit la tablette achetée qu'elle est
        // vraiment (la fiche de l'achat prend le T-0… et le n° de série, celle-ci disparaît).
        ? ligneModifiable('Achat', badge('aucun achat lié', 'neutre'), {
          valeur: '', options: [['', 'Choisir la tablette achetée…'], ...fichesAchetees(t).map((x) => [x.id, libelleAchetee(x)])],
          enregistrer: (v) => (v ? enregistrerTablette(async () => {
            await appeler('gestionParcours', { type: 'lier', id: v, ref: t.ref });
            $('f-tablette').dataset.charge = '';
            ouvrirTablette(v);
          }, `${t.ref} rattachée à son achat`, 'Rattachement à l\'achat…') : Promise.resolve(false)),
        })
        : modif('Achat', t.depense ? ligneAchatTablette(t) : badge('aucun achat lié', 'neutre'), 'depense', {
          valeur: t.depense || '', liste: listeAchats(), titreListe: 'Choisir l\'achat', convertir: (v) => v || null })),
      ...modif('N° de série', t.numero || t.serieAndroid, 'numero', { valeur: t.numero || t.serieAndroid, vide: 'pas encore noté' }),
      ...modif('Modèle', t.modele, 'modele', { valeur: t.modele }),
      ...ligneModifiable('Carte SIM', simDuKit(t), {
        vide: 'aucune', valeur: t.simId || (t.sim ? 'ancienne' : ''),
        options: [['', 'Aucune'], ...(t.sim && !t.simId ? [['ancienne', `${t.sim} (ancienne saisie)`]] : []),
          ...simsPossibles.map((l) => [l.id, [l.numero || `ICCID ${fin4(l.iccid)}`, l.operateur, donnees.statutsSim[l.statut]].filter(Boolean).join(' · ')])],
        enregistrer: (v) => enregistrerTablette(async () => {
          if (v === 'ancienne') return;
          if (v) await appeler('gestionSim', { action: 'modifier', id: v, champs: { tablette: t.id } });
          else if (t.simId) await appeler('gestionSim', { action: 'modifier', id: t.simId, champs: { tablette: null } });
          else if (t.sim) await appeler('gestionStock', { action: 'modifier', id: t.id, champs: { sim: null, simOperateur: null, simCout: null } });
        }),
      }),
      ...ligne('Accessoires', (t.accessoires || []).join(', ')),
      ...ligne('Installation', ligneInstallation(t)),
      ...modif('Notes', t.notes, 'notes', { valeur: t.notes, long: true, vide: 'aucune' })),
    ].filter(Boolean));
  }
  $('dt-frise').replaceChildren(friseTablette(t, actions.bouton));
  afficherDocumentsTablette(t);
  // Relevés en direct et actions à distance : redessinés seulement si on change de tablette (un ordre en
  // cours garde son retour affiché quand les données se relisent).
  const cleAgir = [t.id, t.fid || '', t.tabletUid || '', t.etat || ''].join('|');
  if ($('dt-agir').dataset.id !== cleAgir) {
    $('dt-agir').dataset.id = cleAgir;
    blocReleves($('dt-releves'), t);
    blocAgir($('dt-agir'), t);
  }
  afficherBatterie(t);
  const alertesTablette = (donnees.alertes || []).filter((a) => a.fiche === t.id);
  blocAlertes($('dt-alertes'), alertesTablette, { titre: 'Alertes' });
  blocGardeFous($('dt-gardefous'), t);
  // Lignes repliées : le nombre se lit sans ouvrir.
  $('dt-pli-alertes').hidden = $('dt-alertes').hidden;
  $('dt-n-alertes').textContent = alertesTablette.length ? `${alertesTablette.length} en ${donnees.alertesJours || 90} jours` : 'aucune';
  $('dt-pli-gardefous').hidden = $('dt-gardefous').hidden;
  $('dt-n-gardefous').textContent = (t.gardeFous || []).length ? String(t.gardeFous.length) : 'aucun';
  $('dt-historique').replaceChildren(...historiqueLisible(t).reverse().map(([le, texte]) => h('li', {},
    h('span', { class: 'quand' }, new Date(le).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })), ' ', texte)));
  $('dt-n-historique').textContent = $('dt-historique').children.length ? pluriel($('dt-historique').children.length, 'ligne') : 'vide';
  if (!$('dt-historique').children.length) $('dt-historique').append(h('li', {}, 'Rien de noté pour l\'instant.'));
  $('dt-actions').replaceChildren(actions.menu);
  f.querySelector('.f-msg').hidden = true;
}

// Vendable par le site ou pas (Tanguy, 25/11) : une tablette ajoutée au stock n'est pas vendue tant qu'il ne l'a
// pas mise en vente (functions/stock.js). Seulement pour une tablette libre du stock.
function ligneVente(t) {
  if (!tabletteLibre(t)) return null;
  const enVente = t.enVente !== false;
  const bouton = h('button', { type: 'button', class: 'secondary small-btn', onclick: async (e) => {
    const b = e.currentTarget;
    if (b.disabled) return;
    b.disabled = true;
    boutonCharge(b, true);
    try {
      await enregistrerTablette(() => appeler('gestionStock', { action: 'modifier', id: t.id, champs: { enVente: !enVente } }),
        enVente ? 'Retirée de la vente' : 'Mise en vente');
    } finally {
      b.disabled = false;
      boutonCharge(b, false);
    }
  } }, enVente ? 'Retirer de la vente' : 'Mettre en vente');
  return h('div', { class: 'ligne-vente' }, badge(enVente ? 'En vente' : 'Pas en vente', enVente ? 'ok' : 'neutre'), bouton);
}

// Installée par QR : critères manquants (la tablette n'est pas refusée, l'administrateur décide), SIM avec code PIN,
// tablette d'essai. « Garder quand même » la remet en vente ; sinon, la passer « Hors service » (menu ⋮).
function ligneInstallation(t) {
  const badges = badgesInstallation(t);
  if (!badges.length && !(t.installation && t.installation.par === 'qr')) return null;
  const detail = t.horsCriteres && (t.horsCriteres.detail || []).length ? h('div', { class: 'small' }, t.horsCriteres.detail.join(' · ')) : null;
  const quand = t.installation && t.installation.le ? h('div', { class: 'small muted' },
    `Installée par QR le ${new Date(t.installation.le).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })}${t.android ? `, Android ${t.android}` : ''}${t.iccid ? `, ICCID ${t.iccid}` : ''}`) : null;
  const garder = t.horsCriteres ? h('button', { type: 'button', class: 'secondary small-btn', onclick: async (e) => {
    const b = e.currentTarget;
    if (b.disabled) return;
    b.disabled = true;
    boutonCharge(b, true);
    try {
      await enregistrerTablette(() => appeler('gestionStock', { action: 'modifier', id: t.id, champs: { horsCriteres: null } }), 'Tablette gardée');
    } finally {
      b.disabled = false;
      boutonCharge(b, false);
    }
  } }, 'Garder quand même') : null;
  return h('div', {}, badges.length ? h('div', { class: 'alertes' }, ...badges) : null, detail, quand, garder);
}

// Où en est la tablette : les étapes de son parcours habituel, l'étape actuelle en couleur.
// Hors de ce parcours (retour, réparation, perdue…), son état seul.
const PARCOURS_TABLETTE = [['commandee', 'Commandée'], ['en-stock', 'En stock'], ['preparee', 'Préparée'], ['envoyee', 'Envoyée'], ['chez-client', 'Chez le client']];
// bouton : l'action qui fait passer à l'étape suivante, placée juste après l'étape actuelle.
function friseTablette(t, bouton) {
  const etat = etatTablette(t);
  const i = PARCOURS_TABLETTE.findIndex(([k]) => k === etat);
  if (i < 0) {
    // L'état est déjà écrit à côté du nom (en-tête de la page) : ici, seulement l'action.
    return h('div', { class: 'frise-tablette' }, bouton);
  }
  // Étapes en ronds reliés (✓ pour les étapes passées), l'action suivante en dessous.
  return h('div', { class: 'etapes-tablette' },
    h('ol', { class: 'stepper' }, ...PARCOURS_TABLETTE.map(([, texte], j) => h('li', {
      class: j < i ? 'fait' : j === i ? 'actuelle' : null, 'aria-current': j === i ? 'step' : null,
    }, h('span', { class: 'rond', 'aria-hidden': 'true' }, j < i ? '✓' : String(j + 1)), h('span', { class: 'libelle' }, texte)))),
    bouton ? h('div', { class: 'etape-action' }, bouton) : null);
}

// Changements d'état permis, en miroir de SUITES dans functions/gestion.js.
const SUITES = {
  commandee: ['en-stock'],
  'en-stock': ['preparee', 'envoyee', 'a-reparer', 'hors-service', 'perdue'],
  preparee: ['en-stock', 'envoyee', 'a-reparer', 'hors-service', 'perdue'],
  envoyee: ['chez-client', 'en-retour', 'revenue', 'perdue'],
  'chez-client': ['en-retour', 'revenue', 'perdue', 'hors-service'],
  'en-retour': ['revenue', 'perdue'],
  revenue: ['en-stock', 'a-reparer', 'hors-service', 'perdue'],
  'a-reparer': ['en-stock', 'hors-service', 'perdue'],
  perdue: ['revenue'],
  'hors-service': [],
};
const transitionPermise = (de, vers) => de === vers || !de || (SUITES[de] || []).includes(vers);

// Historique en phrases : [date, texte], du plus ancien au plus récent, sans les doublons sans information.
function historiqueLisible(t) {
  const lignes = [];
  let avant = null;
  for (const x of (t.historique || []).filter((y) => y.le).sort((a, b) => a.le - b.le)) {
    const c = x.commande && donnees.commandes.find((y) => y.id === x.commande);
    const pour = c ? ` (commande ${codeCommande(c.code)})` : '';
    let texte = null;
    if (avant && x.etat === avant) {
      if (x.sim) texte = `Carte SIM ${x.sim} mise dedans`;
      else if (x.accessoires && x.accessoires.length) texte = `${x.remplacement ? 'Remplacement envoyé' : 'Accessoires'} : ${x.accessoires.join(', ')}`;
      else if (x.motif) texte = x.motif.charAt(0).toUpperCase() + x.motif.slice(1);
    } else {
      texte = {
        commandee: 'Commandée chez le vendeur',
        'en-stock': !avant ? 'Ajoutée au stock' : avant === 'commandee' ? 'Reçue du vendeur, mise en stock'
          : avant === 'revenue' ? 'Vérifiée, remise en stock' : avant === 'a-reparer' ? 'Réparée, remise en stock'
            : x.motif === 'commande annulée' || x.motif === 'commande offerte annulée' ? 'Libérée : commande annulée' : 'Remise en stock',
        preparee: `Préparée pour l'envoi${pour}`,
        envoyee: x.remplacement ? `Envoyée en remplacement${pour}` : `Envoyée au client${pour}`,
        'chez-client': `Reçue par le client${pour}`,
        'en-retour': `Sur le chemin du retour${pour}`,
        revenue: avant === 'perdue' ? 'Retrouvée, à vérifier' : `Revenue, à vérifier${pour}`,
        'a-reparer': 'Mise à réparer',
        'hors-service': 'Déclarée hors service',
        perdue: 'Déclarée perdue',
      }[x.etat] || donnees.etats[x.etat] || x.etat;
      if (x.motif && !/annulée|reçue/.test(x.motif) && !texte.includes(x.motif)) texte += ` : ${x.motif}`;
    }
    if (texte) lignes.push([x.le, texte]);
    avant = x.etat;
  }
  return lignes;
}

async function ajouterFichierTablette(t) {
  const genre = await choisirGenre();
  if (!genre) return;
  const fichiers = await prendreFichiers(genre);
  if (!fichiers.length) return;
  // La facture d'achat va avec l'achat (dépense) quand il existe : elle y sert aussi pour la comptabilité.
  const [collection, id] = genre === 'facture' && t.depense ? ['depenses', t.depense] : ['stock', t.id];
  await enregistrerTablette(() => envoyerPieces(collection, id, fichiers, genre), fichiers.length > 1 ? 'Fichiers ajoutés' : 'Fichier ajouté', fichiers.length > 1 ? 'Envoi des fichiers…' : 'Envoi du fichier…');
}

// Documents propres à la tablette (la facture d'achat est montrée avec l'achat).
function afficherDocumentsTablette(t) {
  // Tous les documents au même endroit : ceux de l'achat (facture, confirmation) puis ceux de la tablette.
  const achat = t.depense && donnees.depenses.find((d) => d.id === t.depense);
  const genre = (p, deLAchat) => (p.genre ? GENRES_PIECE[p.genre]
    : deLAchat ? (/confirmation/i.test(p.nom) ? 'Confirmation de commande' : 'Facture d\'achat') : 'Document');
  const docs = [...((achat && achat.pieces) || []).map((p) => [p, 'depenses', achat.id, true]),
    ...(t.pieces || []).map((p) => [p, 'stock', t.id, false])];
  $('dt-pieces').replaceChildren(...docs.map(([p, collection, id, deLAchat]) => h('li', {},
    h('span', { class: 'muted' }, `${genre(p, deLAchat)} : `), lienPiece(p),
    h('button', { type: 'button', class: 'crayon no-print', title: `Retirer « ${p.nom} »`, 'aria-label': `Retirer « ${p.nom} »`, onclick: () => retirerPiece(collection, id, p) }, '✕'))));
  $('dt-n-pieces').textContent = docs.length ? String(docs.length) : 'aucun';
  if (!$('dt-pieces').children.length) $('dt-pieces').append(h('li', { class: 'muted small' }, 'Aucun document pour l\'instant.'));
}

// Colonne « Achat » de la liste du stock : la commande chez le vendeur (Tanguy, 2026-10-22 : chaque tablette
// doit en avoir une), en rouge si elle manque. Le lien ouvre l'achat, pas la tablette.
function celluleAchat(t) {
  if (!t.depense) return badge('aucun achat lié', 'neutre');
  const achat = donnees.depenses.find((d) => d.id === t.depense);
  const texte = [t.fournisseur || (achat && achat.fournisseur), achat && achat.numero ? `n° ${achat.numero}` : null]
    .filter(Boolean).join(' ') || 'voir l\'achat';
  return h('a', { href: `#depense/${encodeURIComponent(t.depense)}`, onclick: (e) => e.stopPropagation() }, texte);
}

// Achats possibles pour un lien (les plus récents d'abord) : [id, libellé] pour une liste déroulante.
// Tablette créée par l'installation sans achat (T-0… sans prix) : les fiches d'achat encore libres
// (« Commandée » ou « En stock », pas installées, sans commande) qu'elle peut être.
function fichesAchetees(t) {
  if (!t.ref || t.depense || t.prixAchat != null || t.acheteeLe || t.commande) return [];
  return donnees.stock.filter((x) => x.id !== t.id && ['commandee', 'en-stock'].includes(x.etat) && !x.ref && !x.serieAndroid
    && !x.commande && (x.depense || x.prixAchat != null || x.acheteeLe));
}
const libelleAchetee = (x) => [x.modele || 'Tablette', x.fournisseur, x.acheteeLe ? `achetée le ${jour(x.acheteeLe)}` : null,
  donnees.etats[x.etat] || x.etat, x.numero ? `n° ${x.numero}` : null].filter(Boolean).join(' · ');

// Les mêmes achats pour la fenêtre de choix (Tanguy 27/11 : le menu déroulant était un mur de texte gris) :
// vendeur et libellé en gras, montant à droite, date et n° de commande en petit. aucun : ajoute « Aucun achat lié ».
function listeAchats(aucun = true) {
  return [...(aucun ? [{ valeur: '', titre: 'Aucun achat lié' }] : []),
    ...[...donnees.depenses].sort((a, b) => (b.date || 0) - (a.date || 0)).slice(0, 150).map((d) => ({
      valeur: d.id,
      titre: [d.fournisseur, d.libelle].filter(Boolean).join(' · ') || 'Achat',
      droite: euros(d.montant),
      detail: [jour(d.date), d.numero ? `commande n° ${d.numero}` : null].filter(Boolean).join(' · '),
    }))];
}
// Lien vers un achat (vendeur et n° de commande), ou le badge rouge s'il n'y en a pas.
function lienAchat(id) {
  if (!id) return badge('aucun achat lié', 'neutre');
  const d = donnees.depenses.find((x) => x.id === id);
  return h('a', { href: `#depense/${encodeURIComponent(id)}`, onclick: (e) => e.stopPropagation() },
    (d && ([d.fournisseur, d.numero ? `n° ${d.numero}` : null].filter(Boolean).join(' ') || d.libelle)) || 'voir l\'achat');
}

// Achat de la tablette, en une ligne de la fiche : vendeur, prix, date, et si la facture manque encore.
// Le détail est sur la page de l'achat.
function ligneAchatTablette(t) {
  if (!t.depense) {
    return h('span', { class: 'muted' }, 'inconnu : transférez la facture du vendeur à factures@mapapote.fr');
  }
  const achat = donnees.depenses.find((d) => d.id === t.depense);
  return h('span', {},
    h('a', { href: `#depense/${encodeURIComponent(t.depense)}` },
      [t.fournisseur || (achat && achat.fournisseur), t.prixAchat != null ? euros(t.prixAchat) : null, t.acheteeLe ? `le ${jour(t.acheteeLe)}` : null]
        .filter(Boolean).join(', ') || 'voir l\'achat'),
    achat && achat.confirmation ? [' ', badge('facture pas encore reçue', 'info')] : null);
}

// Actions de la page tablette hors formulaire : l'erreur s'affiche même si le formulaire est replié.
// texte : carte « … en cours » pour les actions du ⋮ et de la frise (un crayon a déjà sa roue dans son bouton).
async function enregistrerTablette(action, annonce, texte) {
  const f = $('f-tablette');
  const ok = texte ? await patienter(texte, () => enregistrer(f, action, annonce)) : await enregistrer(f, action, annonce);
  if (!ok && f.hidden) prevenir(f.querySelector('.f-msg').textContent);
  return ok;
}

async function detacherAchat() {
  if (!await demander('Cet achat a été rattaché à la mauvaise tablette ? Le prix, la date et la facture quittent cette fiche et passent sur une nouvelle tablette « En stock » (celle qui arrivera). Rien n\'est supprimé : la dépense reste dans la comptabilité.', { oui: 'Détacher l\'achat' })) return;
  await enregistrerTablette(async () => {
    const r = await appeler('gestionStock', { action: 'detacherAchat', id: tabletteOuverte });
    $('f-tablette').dataset.charge = '';
    if (r && r.id) ouvrirTablette(r.id);
  }, 'Achat détaché', 'Détachement de l\'achat…');
}

$('f-tablette').addEventListener('submit', async (e) => {
  e.preventDefault();
  const f = e.target;
  const t = donnees.stock.find((x) => x.id === tabletteOuverte);
  const simId = f.simId.value;
  const ok = await enregistrer(f, async () => {
    await appeler('gestionStock', {
      action: 'modifier',
      id: tabletteOuverte,
      champs: {
        numero: f.numero.value, modele: f.modele.value, etat: f.etat.value, commande: f.commande.value || null,
        notes: f.notes.value,
        // Ancienne saisie retirée : la fiche n'a plus de ligne.
        ...(simId === '' && t.sim && !t.simId ? { sim: null, simOperateur: null, simCout: null } : {}),
      },
    });
    f.dataset.charge = '';
    if (simId && simId !== 'ancienne' && simId !== t.simId) {
      await appeler('gestionSim', { action: 'modifier', id: simId, champs: { tablette: tabletteOuverte } });
    } else if (!simId && t.simId) {
      await appeler('gestionSim', { action: 'modifier', id: t.simId, champs: { tablette: null } });
    }
  });
  if (ok) f.hidden = true;
});

// Actions de la tablette selon où elle en est : l'étape suivante en bouton, le reste dans le ⋮.
function actionsTablette(t, c) {
  const changer = (etat, question, champs = {}) => async () => {
    if (question && !await demander(question, { oui: 'Confirmer' })) return;
    await enregistrerTablette(() => appeler('gestionStock', { action: 'modifier', id: t.id, champs: { etat, ...champs } }), 'Tablette mise à jour', 'Changement d\'état…');
  };
  const nom = t.ref || t.numero || 'cette tablette';
  const retour = c && c.restitution && ['attendue', 'echec', 'a-recuperer'].includes(c.restitution.statut);
  let principal = null;
  if (t.etat === 'commandee') {
    // La vraie réception : vérification du carton, n° de série, installation ; elle passe « En stock » au passage.
    principal = ['Le colis est arrivé', () => recevoirTablette(t.id)];
  } else if (['en-stock', 'preparee'].includes(t.etat) && c && c.expedition === 'a-preparer') {
    principal = ['Préparer l\'envoi', (e) => document.dispatchEvent(new CustomEvent('papote:preparer-envoi', { detail: { commande: c, bouton: e.currentTarget } }))];
  } else if (['envoyee', 'chez-client', 'en-retour'].includes(t.etat) && retour) {
    // Le colis se coche sur la page de la commande (ce qui manque y est prélevé au client).
    principal = ['Tablette revenue', () => { location.hash = `#commande/${encodeURIComponent(c.id)}`; }];
  } else if (t.etat === 'revenue') {
    // Jamais de retour au stock sans remise à zéro (audit du départ, 11/11) : le serveur la refuse sans cette confirmation.
    principal = ['Remise à zéro faite, remettre en stock', changer('en-stock', `${nom} est remise à zéro ?\n\nRéglages d'usine faits et tablette prête à repartir. Sans remise à zéro, les photos de l'ancienne famille restent dessus.\n\nElle redevient libre dans le stock.`, { commande: null, remiseAZero: true })];
  } else if (t.etat === 'a-reparer') {
    principal = ['Réparée et remise à zéro, remettre en stock', changer('en-stock', `${nom} est réparée et remise à zéro ?\n\nRéglages d'usine faits. Elle redevient libre dans le stock.`, { commande: null, remiseAZero: true })];
  }
  const jamaisServi = t.etat === 'en-stock' && !t.commande && (t.historique || []).length <= 1;
  const peut = (etat) => t.etat !== etat && transitionPermise(t.etat, etat);
  const menu = menuPoints([
    { libelle: 'Ajouter un fichier', faire: () => ajouterFichierTablette(t) },
    t.depense ? { libelle: 'Détacher l\'achat (mauvaise tablette)', faire: detacherAchat } : null,
    t.etat === 'perdue' ? { libelle: 'Retrouvée', faire: changer('revenue', `${nom} est retrouvée ? Elle passe « Revenue », à vérifier avant de repartir.`) } : null,
    peut('a-reparer') ? { libelle: 'Mettre à réparer', faire: changer('a-reparer', `Mettre ${nom} à réparer ? Elle ne repart plus tant qu'elle n'est pas réparée.`) } : null,
    peut('hors-service') ? { libelle: 'Déclarer hors service', danger: true, faire: changer('hors-service', `${nom} est hors service ? Elle sort du parc et ne pourra plus être jumelée.`) } : null,
    peut('perdue') ? { libelle: 'Déclarer perdue', danger: true, faire: changer('perdue', `${nom} est perdue ? Elle sort du parc et ne pourra plus être jumelée.`) } : null,
    jamaisServi ? { libelle: 'Supprimer la fiche (créée par erreur)', danger: true, faire: supprimerFicheTablette } : null,
  ], `Actions pour ${nom}`);
  // L'étape suivante se place dans la frise « Où est-elle ? », le reste dans le ⋮ en haut.
  return { bouton: principal ? h('button', { type: 'button', class: 'primary small-btn no-print', onclick: principal[1] }, principal[0], ' ›') : null, menu };
}
$('dt-annuler').addEventListener('click', () => {
  const f = $('f-tablette');
  f.hidden = true;
  f.dataset.charge = '';
  remplirTablette(tabletteOuverte);
});

async function supprimerFicheTablette() {
  if (!await demander('Supprimer cette fiche du stock ? À faire seulement si la tablette n\'existe pas.', { oui: 'Supprimer la fiche', danger: true })) return;
  const ok = await enregistrerTablette(async () => {
    await appeler('gestionStock', { action: 'supprimer', id: tabletteOuverte });
  }, 'Fiche supprimée', 'Suppression de la fiche…');
  if (ok) location.hash = '#stock/tablettes';
}

async function retirerPiece(collection, id, piece) {
  if (!await demander(`Retirer « ${piece.nom} » ?`, { oui: 'Retirer', danger: true })) return;
  try {
    await patienter('Retrait du fichier…', async () => {
      await appeler('gestionPiece', { action: 'retirer', collection, id, chemin: piece.chemin });
      fixerDonnees(await lireDonnees(true));
    });
    annoncer('Fichier retiré');
    afficherTout();
    if (collection === 'stock') afficherFiche();
  } catch (e) {
    prevenir(messageErreur(e));
  }
}


export { ouvrirTablette };
