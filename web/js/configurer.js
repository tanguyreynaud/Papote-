// « Configurer votre téléphone » (Tanguy, 23/12) : dans les applis Papote (Android, iPhone) seulement, une fois par
// téléphone, juste après la connexion, avant l'accueil. Une ligne par chose qui reste à faire, rien d'autre :
//   Notifications · Appareil photo et micro · Votre numéro (code par SMS) · Le numéro du proche dans les contacts.
// Déjà fait avant : pas de ligne ; tout déjà fait : pas de page. Fait ici : la ligne passe au vert et reste.
// « Autoriser » pose directement la question du téléphone ; s'il ne la pose plus (refusée deux fois), la fenêtre
// « Ouvrir les réglages de Papote ». Rien n'est obligatoire : « Plus tard » laisse entrer.
//
// L'appli parle par window.PapoteAndroid (Ouverture.java) ou window.PapoteiOS + messageHandlers (ios/, Pont.swift).

import { fenetreAutoriser, dialog } from './ui.js';
import { dansAppliAndroid, reglagesPuis } from './appli-android.js';
import { inIosApp, ouvrirReglagesIos, appliIosPrete } from './push.js';
import { messageNotifications, messageMedia, appareil } from './autorisations.js';

const VU_KEY = 'papote.configure';
const icone = (id) => `<svg aria-hidden="true"><use href="#${id}"/></svg>`;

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
  if (!d.monNumero()) reste.push('tel');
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
 *   uid, nom (prénom du proche de la tablette), monNumero() (numéro vérifié ou ''), ajouterNumero() (fenêtre du
 *   numéro puis du code, promesse), contactAFaire(), telTablette() ('06 12 34 56 78'), noterContact(),
 *   notifsAutorisees() (range le jeton de ce téléphone : il sonnera), toast(texte)
 * }. Rend une promesse tenue quand la page se ferme.
 */
export function ouvrirConfigurer(d) {
  const lignes = aFaire(d);
  if (!lignes.length) return Promise.resolve();
  const etat = Object.fromEntries(lignes.map((k) => [k, 'a']));
  const nom = d.nom || 'votre proche';
  const DEF = {
    notifs: { icone: 'i-bell', titre: 'Notifications', texte: 'Pour savoir quand vos photos sont vues.', bouton: 'Autoriser' },
    camera: { icone: 'i-camera', titre: 'Appareil photo et micro', texte: 'Photos, vidéos et appels.', bouton: 'Autoriser' },
    tel: { icone: 'i-phone', titre: 'Votre numéro', texte: `Pour que ${nom} puisse vous appeler.`, bouton: 'Ajouter' },
    contact: { icone: 'i-user-plus', titre: `Le numéro de ${nom}`, texte: 'Pour reconnaître ses appels.', bouton: 'Enregistrer' },
  };
  const NOMBRES = ['', 'Un réglage', 'Deux réglages', 'Trois réglages', 'Quatre réglages'];

  const page = document.createElement('section');
  page.id = 'configurer';
  page.setAttribute('role', 'dialog');
  page.setAttribute('aria-modal', 'true');
  page.setAttribute('aria-labelledby', 'configurer-titre');
  page.innerHTML = `<h1 id="configurer-titre">Configurer votre téléphone</h1>
    <p class="configurer-intro">${NOMBRES[lignes.length]} pour que Papote marche bien.</p>
    <div class="configurer-lignes"></div>
    <div class="configurer-bas"><button type="button" class="primary configurer-continuer"></button>
    <button type="button" class="link configurer-tard">Plus tard</button></div>`;
  const zone = page.querySelector('.configurer-lignes');
  const continuer = page.querySelector('.configurer-continuer');
  const tard = page.querySelector('.configurer-tard');

  const occupes = new Set();
  function dessiner() {
    zone.replaceChildren(...lignes.map((k) => {
      const v = DEF[k];
      const fait = etat[k] === 'ok';
      const el = document.createElement('div');
      el.className = `configurer-ligne${fait ? ' ok' : ''}`;
      el.dataset.ligne = k;
      el.innerHTML = `<span class="configurer-icone">${icone(fait ? 'i-check' : v.icone)}</span>
        <div class="configurer-mots"><strong></strong>${fait ? '' : '<p></p>'}</div>`;
      el.querySelector('strong').textContent = v.titre;
      if (!fait) {
        el.querySelector('p').textContent = v.texte;
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'primary configurer-bouton';
        b.textContent = v.bouton;
        b.disabled = occupes.has(k);
        b.addEventListener('click', () => agir(k));
        el.append(b);
      }
      return el;
    }));
    const tout = lignes.every((k) => etat[k] === 'ok');
    continuer.textContent = tout ? 'C\'est prêt, continuer' : 'Continuer';
    continuer.classList.toggle('incomplet', !tout);
    tard.hidden = tout;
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
      }
    }
    dessiner();
  }

  // La question du téléphone, et sa réponse. Android : évènement 'papote-autorisation' ; iPhone : 'papote-ios'.
  function demanderAuTelephone(quoi) {
    return new Promise((fini) => {
      const fin = () => { window.removeEventListener('papote-autorisation', surAndroid); window.removeEventListener('papote-ios', surIos); clearTimeout(m); fini(); };
      const surAndroid = (e) => { if (e.detail?.quoi === quoi) fin(); };
      const surIos = () => { if (etatAutorisation(quoi) !== 'a-demander') fin(); };
      const m = setTimeout(fin, 120_000);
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
    if (occupes.has(k)) return;
    occupes.add(k);
    dessiner();
    try {
      if (k === 'notifs' || k === 'camera') {
        const quoi = k === 'notifs' ? 'notifications' : 'camera';
        if (etatAutorisation(quoi) === 'bloque') await versReglages(quoi);
        else await demanderAuTelephone(quoi);
      } else if (k === 'tel') {
        await d.ajouterNumero();
      } else if (k === 'contact') {
        await enregistrerContact();
      }
    } finally {
      occupes.delete(k);
      relire();
    }
  }

  // « Enregistrer » : la fiche contact du téléphone, déjà remplie. Fermée sans enregistrer : peut-être qu'il y est déjà.
  function enregistrerContact() {
    const tel = d.telTablette();
    const intl = `+33${String(tel).replace(/\D/g, '').slice(1)}`;
    const nomContact = `${nom} (Papote)`;
    return new Promise((fini) => {
      const sur = async (e) => {
        window.removeEventListener('papote-contact', sur);
        if (e.detail?.ok) { d.noterContact(); fini(); return; }
        const r = await dialog(`Le numéro de ${nom} est déjà dans vos contacts ?`, [
          { label: 'Oui, il y est déjà', value: true, cls: 'primary' },
          { label: 'Non, réessayer', value: false, cls: 'secondary' },
        ], { title: 'Contact pas enregistré', stack: true });
        if (r) d.noterContact();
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
  dessiner();
  document.body.append(page);
  page.querySelector('h1').focus?.();

  return new Promise((fini) => {
    const fermer = () => {
      noterVu(d.uid);
      clearInterval(minuterie);
      document.removeEventListener('visibilitychange', retour);
      page.classList.add('configurer-sort');
      setTimeout(() => page.remove(), 220);
      fini();
    };
    continuer.addEventListener('click', fermer);
    tard.addEventListener('click', fermer);
  });
}
