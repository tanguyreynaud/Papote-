// famille.js, chapitre 25 : Tablette à distance (responsables)
import { getDocs } from 'https://www.gstatic.com/firebasejs/12.19.0/firebase-firestore.js';
import {
  db, doc, deleteDoc, collection, onSnapshot, writeBatch, serverTimestamp, bumpRev, toDate,
} from '../firebase.js';
import { askConfirm } from '../ui.js';
import { $ } from './00-debut.js';
import { showError, toast } from './01-invitations-de-l-accueil-une.js';
import { empiler, amFamilyAdmin } from './04-besoin-d-aide-l-assistant.js';
import {
  renderRadioCarte, ago, tabletteEnLigne, lierArreterSuiviWifi, lierRenderWifi, lierRenderRemote,
} from './liens.js';
import { session, stopScan, fixerStopScan, tabletMembers, authUser } from './etat.js';

lierArreterSuiviWifi(arreterSuiviWifi);
lierRenderWifi(renderWifi);
lierRenderRemote(renderRemote);

// ---------- Tablette à distance (responsables) ----------
// families/{fid}/commands/{cid} : la tablette exécute la commande à sa prochaine synchro
// (le changement de rev l'appelle tout de suite), puis écrit state, result et doneAt.

let stopCommand = null;

// La tablette visée : sa fiche la plus récemment en ligne (elle en a deux, synchro et appels).
function targetTablet() {
  return tabletMembers.filter((m) => m.lastOnline)
    .sort((a, b) => toDate(b.lastOnline) - toDate(a.lastOnline))[0] || tabletMembers[0] || null;
}

function showRemote(text, cls = '') {
  $('remote-result').textContent = text;
  $('remote-result').className = `remote-result ${cls}`;
  $('remote-result-box').hidden = !text;
  // Le résultat est sous les boutons, parfois hors de l'écran : on l'amène sous les yeux (banc du 19/11).
  if (text) requestAnimationFrame(() => $('remote-result-box').scrollIntoView?.({ block: 'nearest', behavior: 'smooth' }));
}

async function sendCommand(type, extra = {}) {
  const tablet = targetTablet();
  if (!tablet) { showRemote("Aucune tablette n'est reliée à cette famille.", 'warn'); return; }
  const ref2 = doc(collection(db, 'families', session.fid, 'commands'));
  const batch = writeBatch(db);
  batch.set(ref2, {
    type, target: tablet.id, createdBy: session.uid, createdAt: serverTimestamp(), state: 'pending', ...extra,
  });
  bumpRev(batch, session.fid);
  try {
    await batch.commit();
  } catch (err) {
    console.error(err);
    showRemote("La demande n'est pas partie. Vérifiez la connexion.", 'warn');
    return;
  }
  // Hors ligne : ce n'est pas une erreur, la demande attend la tablette (banc du 19/11 : en rouge, elle inquiétait).
  showRemote(tabletteEnLigne() ? 'Envoyé, en attente de la tablette…'
    : "C'est noté : la tablette le fera dès qu'elle retrouvera internet.");
  stopCommand?.();
  let timer = setTimeout(() => showRemote("La tablette n'a pas encore répondu. Elle le fera dès qu'elle retrouvera internet.", 'warn'), 90_000);
  stopCommand = onSnapshot(ref2, (snap) => {
    const cmd = snap.data();
    if (!cmd || cmd.state === 'pending') return;
    // La tablette redémarre : elle dira elle-même quand Papote est revenue (jusqu'à 4 min).
    if (cmd.state === 'running') {
      showRemote(cmd.result || 'La tablette redémarre…');
      clearTimeout(timer);
      timer = setTimeout(() => showRemote("La tablette n'est pas encore revenue. Si elle reste éteinte, vérifiez son chargeur.", 'warn'), 240_000);
      return;
    }
    clearTimeout(timer);
    stopCommand?.();
    stopCommand = null;
    showRemote(cmd.result || (cmd.state === 'done' ? 'C\'est fait.' : 'La tablette n\'a pas pu le faire.'), cmd.state === 'done' ? 'ok' : 'warn');
    // Résultat affiché : la commande n'a plus besoin d'être gardée.
    deleteDoc(ref2).catch(() => {});
  }, (err) => console.warn('Commande illisible', err));
}

document.querySelectorAll('[data-cmd]').forEach((btn) => btn.addEventListener('click', async () => {
  // Hors ligne, on le dit avant (tests IA du 21/11 : « une minute » faisait croire que la tablette redémarrait tout de suite).
  const question = tabletteEnLigne()
    ? 'Redémarrer la tablette ? Elle sera indisponible une minute.'
    : "Redémarrer la tablette ? Elle est hors ligne et ne redémarrera qu'une fois reconnectée. Vérifiez d'abord, sur place, qu'elle est branchée.";
  // Une ancienne réponse (« Demande envoyée… ») ne reste pas affichée derrière la nouvelle question.
  if (btn.dataset.cmd === 'restart') showRemote('');
  if (btn.dataset.cmd === 'restart' && !await askConfirm(question, tabletteEnLigne() ? 'Redémarrer' : 'Envoyer la demande')) return;
  // Attendue : le bouton tourne et ne se touche plus tant que l'ordre part (sinon un double clic envoyait 2 ordres).
  await sendCommand(btn.dataset.cmd);
}));

// Journal de la tablette : ses dernières lignes d'erreur, envoyées au plus toutes les heures
// (et juste après une demande d'état).
$('btn-logs').addEventListener('click', async () => {
  if (!$('logs-box').hidden) { $('logs-box').hidden = true; return; }
  $('logs-box').hidden = false;
  $('logs-info').textContent = 'Chargement…';
  $('logs').textContent = '';
  try {
    const snap = await getDocs(collection(db, 'families', session.fid, 'logs'));
    const latest = snap.docs.map((d) => d.data())
      .sort((a, b) => (toDate(b.updatedAt)?.getTime() || 0) - (toDate(a.updatedAt)?.getTime() || 0))[0];
    if (!latest) { $('logs-info').textContent = "La tablette n'a encore envoyé aucun journal."; return; }
    $('logs-info').textContent = `Envoyé ${ago(toDate(latest.updatedAt).getTime())}${latest.version ? ` · version ${latest.version}` : ''}. Touchez « Vérifier la tablette » pour en recevoir un tout neuf.`;
    $('logs').textContent = latest.lines || '(vide)';
  } catch (err) {
    console.error(err);
    $('logs-info').textContent = "Le journal n'a pas pu être lu.";
  }
});

// Chaque encadré (état, journal, Wi-Fi) se ferme par sa croix.
document.querySelectorAll('[data-close]').forEach((btn) => btn.addEventListener('click', () => {
  $(btn.dataset.close).hidden = true;
}));

// Wi-Fi : une fenêtre comme celle d'un téléphone. La tablette cherche les réseaux (commande
// wifiScan, réponse reseaux [{ ssid, security, signal 0-4 }]) ; on touche un réseau, on tape
// le mot de passe s'il en faut un, et « Se connecter » envoie la commande wifi.

function wifiCourant() { return tabletMembers.map((m) => m.wifi?.ssid).find(Boolean) || null; }

function barres(signal) {
  const n = Math.max(1, Math.min(4, signal || 1));
  return `<span class="bars" aria-label="Signal ${n} sur 4">${[1, 2, 3, 4].map((i) => `<i class="${i <= n ? 'on' : ''}"></i>`).join('')}</span>`;
}

let wifiOuvertLe = 0;
function ouvrirWifi() {
  if (!$('sheet-wifi').hidden) return; // déjà ouverte (double clic) : pas de 2e recherche de réseaux
  wifiOuvertLe = Date.now();
  $('sheet-wifi').hidden = false;
  empiler({ page: 'settings', sheet: true });
  chercherReseaux();
}
$('wifi-modify').addEventListener('click', ouvrirWifi);
// Le titre ou le réseau actuel touchés : comme « Modifier » ; tablette hors ligne : le mot reste affiché, un rappel en bas.
document.querySelectorAll('#wifi-card .rg-ico, #wifi-card h2, #wifi-current').forEach((el) => el.addEventListener('click', () => {
  if (!$('wifi-modify').hidden) ouvrirWifi();
  else toast('Tablette hors ligne : le Wi-Fi se change directement sur la tablette.');
}));
$('wifi-close').addEventListener('click', () => history.back());
// Le 2e clic d'un double clic sur « Modifier » tombe sur le voile : il ne referme pas la fenêtre à peine ouverte.
$('sheet-wifi').addEventListener('click', (e) => { if (e.target === $('sheet-wifi') && Date.now() - wifiOuvertLe > 500) history.back(); });

// Changer le wifi (A36, Tanguy 12/11) : la tablette ne quitte son wifi que si le nouveau donne internet, et
// n'oublie jamais l'ancien. La fenêtre reste ouverte et montre le vrai résultat qu'elle renvoie (issue).
// Le mot de passe ne va pas dans l'ordre (lisible des autres responsables) mais dans commands/{id}/secret/wifi :
// lisible de la seule tablette, effacé par elle dès qu'elle l'a lu, illisible au bout d'une heure (firestore.rules).
const ISSUES_WIFI = {
  connectee: { titre: 'Connectée', ok: true },
  deja: { titre: 'Connectée', ok: true },
  'mot-de-passe': { titre: 'Mot de passe refusé' },
  introuvable: { titre: 'Réseau introuvable' },
  'sans-internet': { titre: 'Pas d\'internet sur ce réseau' },
  echec: { titre: 'Connexion impossible' },
};
const WIFI_ATTENTE_MS = 90_000; // l'ordre n'est pas pris (tablette hors ligne)
const WIFI_ESSAI_MS = 180_000; // la tablette essaie (60 s au plus), revient sur l'ancien réseau (30 s), répond
let stopWifi = null;

function arreterSuiviWifi() {
  stopWifi?.();
  stopWifi = null;
}

async function connecter(r, password, statut) {
  const tablet = targetTablet();
  if (!tablet) throw new Error('Aucune tablette');
  const cmdRef = doc(collection(db, 'families', session.fid, 'commands'));
  const secretRef = doc(db, 'families', session.fid, 'commands', cmdRef.id, 'secret', 'wifi');
  const batch = writeBatch(db);
  batch.set(cmdRef, {
    type: 'wifi', target: tablet.id, createdBy: session.uid, createdAt: serverTimestamp(), state: 'pending',
    ssid: r.ssid, security: r.security,
  });
  if (r.security !== 'open') {
    batch.set(secretRef, { password, createdBy: session.uid, expireAt: new Date(Date.now() + 3_600_000) });
  }
  bumpRev(batch, session.fid);
  await batch.commit();
  const dire = (texte, cls = '', titre = '') => {
    statut.hidden = false;
    statut.className = `wifi-statut ${cls}`;
    statut.replaceChildren();
    if (titre) {
      const t = document.createElement('strong');
      t.textContent = titre;
      statut.append(t, document.createElement('br'));
    }
    statut.append(texte);
  };
  const effacer = () => {
    deleteDoc(cmdRef).catch(() => {});
    if (r.security !== 'open') deleteDoc(secretRef).catch(() => {}); // déjà effacé par la tablette, d'habitude
  };
  dire('Envoyé, en attente de la tablette…', 'attente');
  arreterSuiviWifi();
  let pris = false;
  let timer = setTimeout(() => {
    // Jamais prise : l'ordre est retiré (la tablette ne changera pas de réseau plus tard, à l'improviste).
    arreterSuiviWifi();
    effacer();
    dire('La tablette n\'a pas reçu la demande. Rien n\'a changé : réessayez quand elle sera en ligne.', '', 'Pas de réponse');
    statut.dispatchEvent(new CustomEvent('fini', { detail: { ok: false } }));
  }, WIFI_ATTENTE_MS);
  const unsub = onSnapshot(cmdRef, (snap) => {
    const cmd = snap.data();
    if (!cmd || cmd.state === 'pending') return;
    if (cmd.state === 'running') {
      if (pris) return;
      pris = true;
      dire(cmd.result || `La tablette essaie « ${r.ssid} »…`, 'attente');
      clearTimeout(timer);
      timer = setTimeout(() => dire(`La tablette n'a pas encore répondu. Elle reste sur son ancien Wi-Fi tant que « ${r.ssid} » ne marche pas.`, 'attente'), WIFI_ESSAI_MS);
      return;
    }
    clearTimeout(timer);
    arreterSuiviWifi();
    const issue = ISSUES_WIFI[cmd.issue] || (cmd.state === 'done' ? ISSUES_WIFI.connectee : ISSUES_WIFI.echec);
    dire(cmd.result || '', issue.ok ? 'ok' : 'refus', issue.titre);
    effacer();
    statut.dispatchEvent(new CustomEvent('fini', { detail: { ok: !!issue.ok } }));
  }, (err) => console.warn('Ordre wifi illisible', err));
  stopWifi = () => {
    clearTimeout(timer);
    unsub();
    // Fenêtre fermée avant que la tablette prenne l'ordre : il est retiré avec le mot de passe.
    if (!pris) effacer();
  };
}

function ligneReseau(r, actuel) {
  const li = document.createElement('li');
  li.className = 'wifi-item';
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'wifi-choice';
  b.innerHTML = '<span class="wifi-text"><span class="wifi-name"></span><span class="wifi-state"></span></span><span class="wifi-meta"></span>';
  b.querySelector('.wifi-name').textContent = r.ssid;
  b.querySelector('.wifi-name').title = r.ssid;
  b.querySelector('.wifi-state').textContent = actuel ? 'Connectée' : '';
  b.querySelector('.wifi-meta').innerHTML = (r.security === 'open' ? '' : '<svg><use href="#i-lock"/></svg>') + barres(r.signal);
  li.append(b);
  b.setAttribute('aria-expanded', 'false');
  // Double appui : le 2e toucher (moins de 0,4 s après) ne referme pas ce que le 1er vient d'ouvrir.
  let toucheLe = 0;
  const doublon = () => { const maintenant = Date.now(); const oui = maintenant - toucheLe < 400; if (!oui) toucheLe = maintenant; return oui; };
  // Réseau actuel : touché, il répond par un mot (Tanguy, 17/11 : il ne faisait rien). La tablette ne sait pas
  // oublier un réseau sur ordre (Sync.java : wifi, wifiScan) ; on dit comment en changer, sans rien couper.
  if (actuel) {
    li.classList.add('wifi-actuel');
    b.addEventListener('click', () => {
      if (doublon()) return;
      const ouvert = li.querySelector('.wifi-join');
      document.querySelectorAll('.wifi-join').forEach((x) => x.remove());
      document.querySelectorAll('.wifi-choice[aria-expanded="true"]').forEach((x) => x.setAttribute('aria-expanded', 'false'));
      if (ouvert) return;
      b.setAttribute('aria-expanded', 'true');
      const info = document.createElement('div');
      info.className = 'wifi-join wifi-info';
      info.setAttribute('role', 'status');
      const p1 = document.createElement('p');
      p1.textContent = `La tablette est connectée à « ${r.ssid} ». Pour changer de réseau, touchez-en un autre dans la liste : elle ne quitte celui-ci que si le nouveau marche.`;
      info.append(p1);
      li.append(info);
    });
    return li;
  }
  b.addEventListener('click', () => {
    if (doublon()) return;
    const ouvert = li.querySelector('.wifi-join');
    document.querySelectorAll('.wifi-join').forEach((x) => x.remove());
    document.querySelectorAll('.wifi-choice[aria-expanded="true"]').forEach((x) => x.setAttribute('aria-expanded', 'false'));
    if (ouvert) return;
    b.setAttribute('aria-expanded', 'true');
    const form = document.createElement('form');
    form.className = 'wifi-join';
    form.innerHTML = (r.security === 'open'
      ? '<p class="muted small">Réseau ouvert, sans mot de passe.</p>'
      : '<input type="password" autocomplete="off" placeholder="Mot de passe" aria-label="Mot de passe du Wi-Fi" required>')
      + '<button type="submit" class="primary wide">Se connecter</button><p class="error small" hidden></p>'
      + '<p class="wifi-statut" role="status" aria-live="polite" hidden></p>';
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const input = form.querySelector('input');
      const err = form.querySelector('.error');
      if (input && input.value.length < 8) { showError(err, 'Le mot de passe Wi-Fi fait au moins 8 caractères.'); return; }
      form.querySelector('button').disabled = true;
      err.hidden = true;
      const statut = form.querySelector('.wifi-statut');
      statut.addEventListener('fini', (ev) => {
        // Refusé : on peut corriger le mot de passe et réessayer ; réussi : le mot de passe tapé est effacé.
        if (input) input.value = '';
        form.querySelector('button').disabled = ev.detail.ok;
        if (!ev.detail.ok) input?.focus();
      }, { once: true });
      try {
        await connecter(r, input?.value || '', statut);
      } catch (error) {
        console.error(error);
        showError(err, "L'envoi a échoué. Vérifiez la connexion.");
        form.querySelector('button').disabled = false;
      }
    });
    li.append(form);
    form.querySelector('input')?.focus();
  });
  return li;
}

async function chercherReseaux() {
  const tablet = targetTablet();
  const info = $('wifi-scan-info');
  $('wifi-list').replaceChildren();
  $('btn-wifi-scan').hidden = true;
  if (!tablet) { info.textContent = "Aucune tablette n'est reliée à cette famille."; return; }
  const cmdRef = doc(collection(db, 'families', session.fid, 'commands'));
  const batch = writeBatch(db);
  batch.set(cmdRef, { type: 'wifiScan', target: tablet.id, createdBy: session.uid, createdAt: serverTimestamp(), state: 'pending' });
  bumpRev(batch, session.fid);
  try {
    await batch.commit();
  } catch (err) {
    console.error(err);
    info.textContent = "La demande n'a pas pu être envoyée. Vérifiez la connexion.";
    $('btn-wifi-scan').hidden = false;
    return;
  }
  info.innerHTML = '<span class="spinner-inline"></span>La tablette cherche les réseaux autour d\'elle…';
  stopScan?.();
  const timer = setTimeout(() => {
    stopScan?.();
    fixerStopScan(null);
    info.textContent = "La tablette n'a pas répondu.";
    $('btn-wifi-scan').hidden = false;
    deleteDoc(cmdRef).catch(() => {});
  }, 60_000);
  fixerStopScan(onSnapshot(cmdRef, (snap) => {
    const cmd = snap.data();
    if (!cmd || cmd.state === 'pending') return;
    clearTimeout(timer);
    stopScan?.();
    fixerStopScan(null);
    deleteDoc(cmdRef).catch(() => {});
    $('btn-wifi-scan').hidden = false;
    const vus = new Map();
    for (const r of cmd.reseaux || []) {
      if (r?.ssid && (!vus.has(r.ssid) || (r.signal || 0) > (vus.get(r.ssid).signal || 0))) vus.set(r.ssid, r);
    }
    const actuel = wifiCourant();
    const reseaux = [...vus.values()]
      .map((r) => ({ ...r, security: ['wpa2', 'wpa3', 'open'].includes(r.security) ? r.security : 'wpa2' }))
      .sort((x, y) => (y.ssid === actuel) - (x.ssid === actuel) || (y.signal || 0) - (x.signal || 0));
    if (cmd.state !== 'done') { info.textContent = 'La tablette n\'a pas pu chercher les réseaux.'; return; }
    if (!reseaux.length) { info.textContent = 'Aucun réseau trouvé autour de la tablette.'; return; }
    info.textContent = 'Réseaux autour de la tablette';
    $('wifi-list').replaceChildren(...reseaux.map((r) => ligneReseau(r, r.ssid === actuel)));
  }, (err) => console.warn('Recherche Wi-Fi illisible', err)));
}
$('btn-wifi-scan').addEventListener('click', chercherReseaux);

// Réseau actuel (la tablette le publie sur sa fiche : wifi = { ssid }). Hors ligne, elle ne
// recevrait pas le changement : il se fait alors directement sur la tablette.
function renderWifi() {
  if (session.family) renderRadioCarte();
  const enLigne = tabletteEnLigne();
  $('wifi-modify').hidden = !enLigne;
  $('wifi-current').textContent = enLigne
    ? (wifiCourant() || 'Réseau actuel pas encore connu')
    // Même diagnostic que le bandeau de l'accueil (banc du 19/11 : les deux messages se contredisaient).
    : 'Tablette hors ligne : le Wi-Fi se règle sur la tablette.';
}


// Journal de la tablette : lignes techniques, pour l'équipe Papote seulement (compte admin).
let siteAdmin = { uid: null, oui: false };
async function renderLogsButton() {
  if (authUser && siteAdmin.uid !== authUser.uid) {
    let oui = false;
    try { oui = !!(await authUser.getIdTokenResult()).claims?.admin; } catch (e) { /* rien */ }
    siteAdmin = { uid: authUser.uid, oui };
  }
  $('btn-logs').hidden = !authUser || siteAdmin.uid !== authUser.uid || !siteAdmin.oui;
}

function renderRemote() {
  const admin = amFamilyAdmin();
  const tablet = targetTablet();
  $('remote-card').hidden = !admin || !tablet;
  $('wifi-card').hidden = !admin || !tablet;
  renderWifi();
  $('group-tablet').hidden = !admin;
  $('group-connexion').hidden = !tablet;
  const vue = tablet?.lastOnline ? toDate(tablet.lastOnline) : null;
  $('tablette-etat').className = `rg-etat${tablet && tabletteEnLigne() ? ' en-ligne' : ''}`;
  $('tablette-etat').textContent = !tablet ? 'Pas encore de tablette reliée'
    : tabletteEnLigne() ? `En ligne${vue ? ` ${ago(vue.getTime())}` : ''}`
      : `Hors ligne${vue ? `, vue ${ago(vue.getTime())}` : ''}`;
  renderLogsButton();
  if (tablet) {
    const online = tablet.lastOnline ? toDate(tablet.lastOnline) : null;
    // Hors ligne : dit que les actions attendront son retour (banc du 19/11 : on croyait qu'elles agissaient tout de suite).
    // Hors ligne, une seule explication : celle qui dit ce qui va se passer (Tanguy, 24/11 : deux textes à la suite).
    $('remote-tablet').textContent = !tabletteEnLigne()
      ? `Tablette hors ligne${online ? ` (vue ${ago(online.getTime())})` : ''} : ces actions partiront à son retour.`
      : online ? `Tablette vue en ligne ${ago(online.getTime())}.` : 'Tablette reliée.';
  }
}


export { targetTablet, wifiCourant, renderWifi, renderRemote };
