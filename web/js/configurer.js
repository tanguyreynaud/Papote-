// « Configurer votre téléphone » (Tanguy, 23/12) : dans les applis Papote (Android, iPhone) seulement, juste après
// la connexion, avant l'accueil. Une étape par chose qui reste à faire, rien d'autre :
//   Notifications · Appareil photo et micro · Votre numéro (code par SMS) · Le numéro du proche dans les contacts.
// Déjà fait avant : pas d'étape ; tout déjà fait : pas de page.
// « Autoriser » pose directement la question du téléphone ; s'il ne la pose plus (refusée deux fois), la fenêtre
// « Ouvrir les réglages de Papote ». Rien n'est obligatoire : « Plus tard » passe à l'étape suivante.
//
// iPhone, avant la question d'iOS (notifications, caméra) : un seul bouton, « Continuer », sans « Plus tard ». Apple ne veut
// ni « Autoriser » ni sortie sur la page qui précède sa question (Human Interface Guidelines, Privacy, « Pre-alert
// screens »), et refuse des applis pour ça. On dit non dans la question d'iOS : Papote passe à la suite.
//
// L'appli parle par window.PapoteAndroid (Ouverture.java) ou window.PapoteiOS + messageHandlers (ios/, Pont.swift).

import { deOuD, fenetreAutoriser } from './ui.js';
import { poserScene, poserTitre } from './premiers-pas.js';
import { dansAppliAndroid, reglagesPuis } from './appli-android.js';
import { inIosApp, ouvrirReglagesIos, appliIosPrete } from './push.js';
import { messageNotifications, messageMedia, appareil } from './autorisations.js';

const VU_KEY = 'papote.configure';

const dansAppli = () => dansAppliAndroid() || inIosApp();
const ios = () => (inIosApp() ? window.PapoteiOS : {});
const posterIos = (msg) => { try { window.webkit.messageHandlers.papote.postMessage(msg); } catch (e) { /* rien */ } };

/** 'autorise' | 'a-demander' | 'bloque' pour 'notifications' ou 'camera' (appareil photo et micro ensemble). */
export function etatAutorisation(quoi) {
  if (dansAppliAndroid()) {
    try { return window.PapoteAndroid.autorisation(quoi) || 'a-demander'; } catch (e) { return 'a-demander'; }
  }
  const v = quoi === 'notifications' ? ios().notifs : ios().camera;
  return v === 'autorisees' ? 'autorise' : v === 'refusees' ? 'bloque' : 'a-demander';
}

function vus() { try { return JSON.parse(localStorage.getItem(VU_KEY) || '{}') || {}; } catch (e) { return {}; } }
// « Plus tard » ou fermée avec des réglages encore à faire : la page revient aux ouvertures suivantes, au plus une
// fois par jour et trois fois en tout (Tanguy 23/12 : un proche n'avait rien fait la première fois).
const FOIS_MAX = 3;
const ECART = 20 * 3600 * 1000;
function noterVu(uid) {
  const v = vus();
  const avant = v[uid];
  const n = (typeof avant === 'number' ? 1 : (avant && avant.n) || 0) + 1;
  v[uid] = { n, t: Date.now() };
  try { localStorage.setItem(VU_KEY, JSON.stringify(v)); } catch (e) { /* rien */ }
}

// Ce qui reste à faire, dans l'ordre de la page. d : ce que famille.js sait (voir ouvrirConfigurer).
function aFaire(d) {
  const reste = [];
  if (etatAutorisation('notifications') !== 'autorise') reste.push('notifs');
  if (etatAutorisation('camera') !== 'autorise') reste.push('camera');
  // « Je n'en ai pas » répondu dans « Vos informations » : pas redemandé ici (Tanguy, 29/12).
  if (!d.monNumero() && !d.sansNumero?.()) reste.push('tel');
  if (d.contactAFaire()) reste.push('contact');
  return reste;
}

/** La page doit-elle s'ouvrir sur ce téléphone, pour ce compte ? */
export function configurerAFaire(d) {
  if (!dansAppli() || window.PapoteNatif || !d.uid) return false;
  const vu = vus()[d.uid];
  if (vu) {
    const n = typeof vu === 'number' ? 1 : vu.n || 0;
    const t = typeof vu === 'number' ? vu : vu.t || 0;
    if (n >= FOIS_MAX || Date.now() - t < ECART) return false;
  }
  return aFaire(d).length > 0;
}

/**
 * Ouvre la page. d = {
 *   uid, nom (prénom du proche de la tablette), photo() (sa photo ou null), monNumero() (numéro vérifié ou ''),
 *   sansNumero() (« Je n'en ai pas » déjà répondu), ajouterNumero() (fenêtre du numéro puis du code, promesse), contactAFaire(), telTablette() ('06 12 34 56 78'),
 *   noterContact(), notifsAutorisees() (range le jeton de ce téléphone : il sonnera)
 * }. Rend une promesse tenue quand la page se ferme.
 *
 * Une étape par écran (Tanguy 23/12), en scène depuis le 30/12 : titre, dessin qui raconte l'étape, une seule action.
 * Étape faite : le bouton passe au vert, puis l'étape suivante arrive. « Plus tard » passe à la suivante, la flèche
 * revient à la précédente. Tout fait : « Tout est prêt ! ».
 */
export function ouvrirConfigurer(d) {
  const lignes = aFaire(d);
  if (!lignes.length) return Promise.resolve();
  const etat = Object.fromEntries(lignes.map((k) => [k, 'a']));
  const nom = d.nom || 'votre proche';
  const DEF = {
    notifs: { titre: `Sachez quand ${nom} voit vos photos`,
      texte: 'Papote vous prévient dès qu\'elles sont vues.',
      bouton: 'Autoriser les notifications' },
    camera: { titre: `Appelez ${nom} en vidéo`,
      texte: 'Papote a besoin de la caméra et du micro, aussi pour envoyer photos et vidéos.', bouton: 'Autoriser la caméra et le micro' },
    tel: { titre: `${nom} pourra vous appeler`,
      texte: 'Sa tablette appellera ce numéro. Un code par SMS le confirme.', bouton: 'Ajouter mon numéro' },
    contact: { titre: 'Reconnaissez ses appels',
      texte: `Le nom ${deOuD(nom)}${nom} s'affichera quand sa tablette vous appelle.`, bouton: 'Enregistrer son numéro' },
  };
  const bouger = !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

  const page = document.createElement('section');
  page.id = 'configurer';
  page.className = 'pas pas-plein';
  page.setAttribute('role', 'dialog');
  page.setAttribute('aria-modal', 'true');
  page.setAttribute('aria-labelledby', 'configurer-titre');
  page.innerHTML = `<button type="button" class="pas-retour" aria-label="Retour" hidden><svg aria-hidden="true"><use href="#i-back"/></svg></button>
    <div class="pas-etapes configurer-points" aria-hidden="true">${lignes.length > 1 ? lignes.map(() => '<i></i>').join('') : ''}</div>
    <p class="configurer-etape sr-only" aria-live="polite"></p>
    <div class="pas-corps">
      <div class="pas-haut"><h1 id="configurer-titre" tabindex="-1"></h1><p class="pas-phrase configurer-texte"></p></div>
      <div class="pas-scene"></div>
    </div>
    <div class="pas-pied">
      <button type="button" class="primary configurer-action"></button>
      <button type="button" class="link configurer-tard">Plus tard</button>
    </div>`;
  const $ = (sel) => page.querySelector(sel);
  const corps = $('.pas-corps');
  const action = $('.configurer-action');
  const tard = $('.configurer-tard');
  const points = [...page.querySelectorAll('.configurer-points i')];
  const photo = d.photo?.() || '';

  let ici = 0; // l'étape à l'écran ; lignes.length = « Tout est prêt ! »
  let occupe = false;
  let enRelais = false;
  const QUESTION = { notifs: 'notifications', camera: 'camera' };
  const posees = new Set(); // question déjà posée ici : « Plus tard » revient, on n'est jamais coincé
  const avantQuestionIos = (k) => inIosApp() && !!QUESTION[k] && !posees.has(k) && etatAutorisation(QUESTION[k]) === 'a-demander';
  // Revenir en arrière sur une étape déjà faite n'a pas de sens : la flèche mène à la précédente encore à faire.
  const avant = () => { for (let i = Math.min(ici, lignes.length) - 1; i >= 0; i--) if (etat[lignes[i]] !== 'ok') return i; return -1; };

  function peindre() {
    const fin = ici >= lignes.length;
    page.dataset.etape = fin ? 'fin' : lignes[ici];
    const def = fin ? { titre: 'Tout est prêt !', texte: `${nom} peut vous appeler, et vous ne raterez rien.`, bouton: 'Commencer' } : DEF[lignes[ici]];
    points.forEach((p, i) => { p.className = etat[lignes[i]] === 'ok' ? 'fait' : i === ici ? 'ici' : ''; });
    $('.configurer-etape').textContent = fin ? 'C\'est prêt' : lignes.length > 1 ? `Étape ${ici + 1} sur ${lignes.length}` : '';
    const unSeul = !fin && avantQuestionIos(lignes[ici]);
    $('.pas-retour').hidden = fin || unSeul || avant() < 0;
    poserTitre($('h1'), def.titre, def.titre.includes(nom) ? nom : '');
    $('.configurer-texte').textContent = def.texte;
    poserScene($('.pas-scene'), fin ? 'fin' : lignes[ici], { nom, photo, tel: d.telTablette?.() || '' });
    action.textContent = unSeul ? 'Continuer' : def.bouton;
    action.classList.toggle('attente', occupe);
    action.classList.remove('fait');
    // Le numéro du proche : peut-être déjà dans ses contacts → « Déjà fait » à la place de « Plus tard » (Tanguy 23/12).
    tard.textContent = !fin && lignes[ici] === 'contact' ? 'Déjà fait' : 'Plus tard';
    tard.hidden = fin || unSeul;
  }

  // L'étape suivante encore à faire (après celle-ci), sinon la fin si tout est fait, sinon fermer.
  function prochaine() {
    for (let i = ici + 1; i < lignes.length; i++) if (etat[lignes[i]] !== 'ok') return i;
    return lignes.every((k) => etat[k] === 'ok') ? lignes.length : -1;
  }

  // Passer à l'étape i : l'écran actuel s'efface, le suivant arrive (son titre et sa scène s'animent d'eux-mêmes).
  async function aller(i) {
    if (i < 0) { fermer(); return; }
    if (bouger) await corps.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 140, easing: 'ease-in', fill: 'forwards' }).finished.catch(() => {});
    ici = i;
    peindre();
    page.scrollTop = 0;
    corps.getAnimations().forEach((a) => a.cancel());
    if (bouger) corps.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200, easing: 'ease-out' });
    $('h1').focus({ preventScroll: true });
  }

  // Étape faite : bouton vert, un temps pour la voir, puis la suivante.
  async function reussie() {
    if (enRelais) return;
    enRelais = true;
    action.classList.add('attente', 'fait');
    action.textContent = 'C\'est fait';
    if (points[ici]) points[ici].className = 'fait';
    await new Promise((r) => setTimeout(r, bouger ? 650 : 300));
    // Libre seulement une fois l'étape suivante à l'écran : une relecture pendant le fondu comptait celle-ci deux fois et
    // sautait la suivante (29/12).
    try { await aller(prochaine()); } finally { enRelais = false; }
  }

  // Relit ce que le téléphone et la fiche disent maintenant (retour des réglages, code SMS validé…).
  function relire() {
    for (const k of lignes) {
      if (etat[k] === 'ok') continue;
      const fait = k === 'notifs' ? etatAutorisation('notifications') === 'autorise'
        : k === 'camera' ? etatAutorisation('camera') === 'autorise'
        : k === 'tel' ? !!d.monNumero()
        : !d.contactAFaire();
      if (fait) {
        etat[k] = 'ok';
        if (k === 'notifs') d.notifsAutorisees?.();
        const i = lignes.indexOf(k);
        if (i !== ici && points[i]) points[i].className = 'fait';
      }
    }
    if (ici < lignes.length && etat[lignes[ici]] === 'ok' && !occupe) reussie();
  }

  // La question du téléphone, et sa réponse. Android : évènement 'papote-autorisation' ; iPhone : 'papote-ios'.
  function demanderAuTelephone(quoi) {
    return new Promise((fini) => {
      const fin = () => { window.removeEventListener('papote-autorisation', surAndroid); window.removeEventListener('papote-ios', surIos); clearTimeout(m); fini(); };
      const surAndroid = (e) => { if (e.detail?.quoi === quoi) fin(); };
      const surIos = () => { if (etatAutorisation(quoi) !== 'a-demander') fin(); };
      const m = setTimeout(fin, inIosApp() ? 20_000 : 120_000); // ensuite, relire() suit la réponse
      window.addEventListener('papote-autorisation', surAndroid);
      window.addEventListener('papote-ios', surIos);
      if (dansAppliAndroid()) {
        try { window.PapoteAndroid.demander(quoi); } catch (e) { fin(); }
      } else if (quoi === 'notifications') {
        // iPhone : enablePush pose la question d'iOS et range le jeton (push.js).
        Promise.resolve(d.notifsAutorisees?.()).finally(fin);
      } else {
        posterIos({ action: 'camera' });
      }
    });
  }

  // Refusée pour de bon : la fenêtre « Ouvrir les réglages de Papote » (Android) ou le chemin des Réglages (iPhone).
  async function versReglages(quoi) {
    const a = appareil();
    const v = quoi === 'notifications' ? messageNotifications(nom, a)
      : messageMedia({ camera: 'bloque', micro: etatAutorisation('camera') === 'bloque' ? 'bloque' : 'autorise' }, 'photo', a, true);
    if (!v.bouton) v.bouton = a.ios ? 'Ouvrir les réglages' : 'C\'est fait';
    if (a.ios) v.bouton = 'Ouvrir les réglages';
    await fenetreAutoriser(v, () => (dansAppliAndroid()
      ? reglagesPuis(() => null)
      : new Promise((ok) => { ouvrirReglagesIos(); const vu = () => { if (document.visibilityState === 'visible') { document.removeEventListener('visibilitychange', vu); appliIosPrete(); setTimeout(ok, 300); } }; document.addEventListener('visibilitychange', vu); }))
      .then(() => ({ getTracks: () => [] })));
  }

  async function agir(k) {
    if (occupe || enRelais) return;
    occupe = true;
    let refusIos = false;
    action.classList.add('attente');
    try {
      if (k === 'notifs' || k === 'camera') {
        const quoi = k === 'notifs' ? 'notifications' : 'camera';
        if (etatAutorisation(quoi) === 'bloque') await versReglages(quoi);
        else {
          const premiere = avantQuestionIos(k);
          await demanderAuTelephone(quoi);
          posees.add(k);
          if (premiere) refusIos = etatAutorisation(quoi) === 'bloque';
        }
      } else if (k === 'tel') {
        await d.ajouterNumero();
      } else if (k === 'contact') {
        await enregistrerContact();
      }
    } finally {
      occupe = false;
      if (!enRelais) action.classList.remove('attente');
      // Non répondu à la question d'iOS : on n'insiste pas, l'étape suivante. Pas de réponse : « Plus tard » est là.
      if (refusIos) aller(prochaine());
      else { if (inIosApp() && QUESTION[k] && etatAutorisation(QUESTION[k]) !== 'autorise') peindre(); relire(); }
    }
  }

  // « Enregistrer » : la fiche contact du téléphone, déjà remplie. Fermée sans enregistrer : peut-être qu'il y est déjà.
  function enregistrerContact() {
    const tel = d.telTablette();
    const intl = `+33${String(tel).replace(/\D/g, '').slice(1)}`;
    const nomContact = `${nom} (Papote)`;
    return new Promise((fini) => {
      const sur = (e) => {
        window.removeEventListener('papote-contact', sur);
        // Fiche fermée sans enregistrer : on reste sur l'étape (« Déjà fait » dessous s'il y est déjà).
        if (e.detail?.ok) d.noterContact();
        fini();
      };
      window.addEventListener('papote-contact', sur);
      if (dansAppliAndroid()) {
        try { window.PapoteAndroid.contact(nomContact, intl); } catch (e) { window.removeEventListener('papote-contact', sur); fini(); }
      } else {
        posterIos({ action: 'contact', nom: nomContact, tel: intl });
      }
    });
  }

  const retour = () => { if (document.visibilityState === 'visible') relire(); };
  const minuterie = setInterval(relire, 1500);
  document.addEventListener('visibilitychange', retour);
  document.body.append(page); // d'abord dans la page : la scène se mesure
  peindre();
  $('h1').focus({ preventScroll: true });

  let fini;
  const promesse = new Promise((r) => { fini = r; });
  let ferme = false;
  function fermer() {
    if (ferme) return;
    ferme = true;
    noterVu(d.uid);
    clearInterval(minuterie);
    document.removeEventListener('visibilitychange', retour);
    page.classList.add('configurer-sort');
    setTimeout(() => page.remove(), 220);
    fini();
  }
  action.addEventListener('click', () => { if (ici >= lignes.length) fermer(); else agir(lignes[ici]); });
  $('.pas-retour').addEventListener('click', () => { const i = avant(); if (!enRelais && !occupe && i >= 0) aller(i); });
  tard.addEventListener('click', () => {
    if (enRelais || occupe) return;
    if (lignes[ici] === 'contact') { d.noterContact(); relire(); return; }
    aller(prochaine());
  });
  return promesse;
}
