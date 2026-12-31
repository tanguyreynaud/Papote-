// Service worker : nécessaire pour que Chrome Android propose l'installation.
// Il garde une copie de l'interface (pages, styles, scripts, Firebase, polices) pour que l'app
// s'ouvre même sans réseau et affiche son message « Pas de connexion » au lieu de la page
// d'erreur du navigateur. Réseau d'abord : en ligne, on sert la dernière version ; réseau muet ou très lent, la
// copie s'ouvre tout de suite et se met à jour derrière (26/12).
// Les données (Firestore, photos) ne passent pas par ici.
// « Partager vers Papote » : les photos ou la vidéo partagées sont gardées dans un cache,
// puis l'app s'ouvre avec ?partage=1 pour les envoyer.
const CACHE = 'papote-app-1';
const FIREBASE = 'https://www.gstatic.com/firebasejs/12.19.0/';
const PRECACHE = [
  '/', 'manifest.webmanifest', 'css/famille.css', 'icons/icon.svg', 'icons/grand-mere.svg', 'icons/grand-pere.svg', 'icons/icon-192.png',
  // Petite icône de la barre du haut d'Android (16/12) : une silhouette blanche sur fond transparent, comme Android
  // l'exige. Avec l'icône en couleur, il n'affichait qu'un carré blanc à la place du logo.
  'icons/badge-96.png', 'icons/tablette-pause.webp',
  'js/page-a-jour.js', 'js/famille.js', 'js/clavier.js', 'js/firebase.js', 'js/ui.js', 'js/dialogue.js', 'js/guide.js', 'js/listes.js', 'js/appel.js',
  'js/push.js', 'js/video.js', 'js/autorisations.js', 'js/boite-noire.js', 'js/agenda.js', 'js/mon-agenda.js', 'js/abonnement.js', 'js/prix-formule.js', 'js/compte.js', 'js/notifs.js',
  'js/parcours.js', 'js/email-correcteur.js', 'js/sim.js', 'js/frequences.js', 'js/gestion-api.js', 'js/silence.js', 'js/messages-rapides.js', 'js/suite.js', 'js/impaye.js', 'js/reclamation.js', 'js/retard.js', 'js/annonce.js', 'vendor/qrcode.js',
  // retour.js manquait (02/12) : après une seule visite, l'appli ne s'ouvrait pas sans réseau (tests/copie-hors-ligne.test.js).
  'js/retour.js', 'js/reactions.js', 'js/zip.js', 'js/villes.js', 'js/ecoute.js', 'js/rafraichir.js', 'js/vieux-navigateur.js', 'js/renfort-voix.js', 'js/tablette-demo.js',
  // Page « Inviter la famille » (29/12) : ce que montre la tablette dessinée.
  'img/tablette-plage.webp', 'img/tablette-pluie.webp', 'img/tablette-repas.webp',
  // Applis Papote (23/12) : pont Android et page « Configurer votre téléphone ».
  'js/appli-android.js', 'js/configurer.js', 'js/moderation.js',
  // Fenêtres « À faire » illustrées (29/12) : leurs images aussi, pour qu'elles s'ouvrent d'un coup, même sans réseau.
  'js/scenes.js', 'css/scenes.css',
  ...['accueil', 'plage', 'pluie', 'qui-0', 'qui-1', 'visage'].map((n) => `scenes/${n}.jpg`),
  // Premiers pas illustrés et grands moments animés (30/12) ; leurs images sont gardées à leur première apparition.
  'js/premiers-pas.js', 'css/premiers-pas.css', 'js/envols.js', 'css/envols.css', 'js/fete.js',
  // Sonneries à écouter sur le téléphone (Réglages, Sonneries) : gardées, pour un « Écouter » sans attente.
  ...['sonnerie_autrefois', 'sonnerie_classique', 'sonnerie_titania', 'sonnerie_defaut'].map((n) => `sons/${n}.mp3`),
  'polices/bricolage.woff2', 'polices/atkinson-400.woff2', 'polices/atkinson-700.woff2',
  ...['app', 'app-check', 'auth', 'firestore', 'functions', 'messaging', 'storage']
    .map((m) => `${FIREBASE}firebase-${m}.js`),
];

self.addEventListener('install', (event) => {
  self.skipWaiting();
  // Chaque fichier à part : un fichier manquant ne doit pas empêcher l'installation.
  event.waitUntil(caches.open(CACHE).then((cache) =>
    Promise.all(PRECACHE.map((url) => cache.add(url).catch(() => {})))));
});
self.addEventListener('activate', (event) => event.waitUntil((async () => {
  const noms = await caches.keys();
  await Promise.all(noms.filter((n) => n.startsWith('papote-app-') && n !== CACHE).map((n) => caches.delete(n)));
  await self.clients.claim();
})()));

// Réseau d'abord, copie gardée en secours. Pour l'ouverture de l'app (navigation), si le réseau n'a pas répondu en
// 1,5 s on sert la copie : l'app vérifie ensuite la connexion elle-même. Avant (Tanguy, 26/12, 4G et Wi-Fi coupés mais
// VPN allumé : le téléphone se croit en ligne et rien ne répond), la page attendait 6 s, puis chaque script et le style
// attendaient à leur tour, sans limite : l'appli restait sur son logo.
const PAGE_MS = 1500;
// Page venue du réseau, puis plus de réponse : large, pour ne jamais mêler un vieux script à une page neuve sur une 4G lente.
const FICHIER_MS = 15000;
// Pages ouvertes sur la copie : tous leurs fichiers viennent d'elle aussi, donc de la même version.
const surCopie = new Set();
async function ouvrirPage(event, cle) {
  const appli = cle === `${self.location.origin}/`; // l'espace admin garde ses 6 s
  const cache = await caches.open(CACHE);
  let copieServie = false;
  const reseau = fetch(event.request).then((rep) => {
    // Réponse arrivée après la copie : la page gardée ne change qu'avec tous ses fichiers (rafraichirCopie).
    if (rep.ok && !copieServie) cache.put(cle, rep.clone()).catch(() => {});
    return rep;
  });
  const arrive = reseau.catch(() => null);
  const premier = await Promise.race([arrive, new Promise((ok) => setTimeout(ok, appli ? PAGE_MS : 6000))]);
  if (premier) return premier;
  const garde = await cache.match(cle, { ignoreSearch: true });
  if (garde && appli) {
    copieServie = true;
    if (event.resultingClientId) surCopie.add(event.resultingClientId);
    event.waitUntil(arrive.then((rep) => (rep && rep.ok ? rafraichirCopie() : null)));
  }
  return garde || (await arrive) || pageHorsLigne();
}
// Le réseau est là, seulement lent : la copie entière est relue, puis remplacée d'un seul coup. L'appli compare ensuite
// les versions et se recharge quand rien n'est en cours (js/famille.js, verifierMiseAJour).
async function rafraichirCopie() {
  try {
    const cache = await caches.open(CACHE);
    const lus = await Promise.all(PRECACHE.filter((u) => !u.startsWith('https://')).map(async (u) => {
      const rep = await fetch(u, { cache: 'no-cache' });
      if (!rep.ok) throw new Error(u);
      await rep.clone().blob(); // reçu jusqu'au bout
      return [new URL(u, self.location.origin).href, rep];
    }));
    await Promise.all(lus.map(([u, rep]) => cache.put(u, rep)));
    for (const w of await self.clients.matchAll({ type: 'window' })) w.postMessage({ type: 'copie-a-jour' });
  } catch (e) { /* réseau reparti : la prochaine ouverture recommence */ }
}
async function reseauDabord(request, cle, client) {
  const cache = await caches.open(CACHE);
  if (client && surCopie.has(client)) {
    const garde = await cache.match(cle, { ignoreSearch: true });
    if (garde) return garde;
  }
  const reseau = fetch(request).then((rep) => {
    if (rep.ok || rep.type === 'opaque') cache.put(cle, rep.clone()).catch(() => {});
    return rep;
  });
  const copie = () => cache.match(cle, { ignoreSearch: true });
  const tropLong = new Promise((ok) => setTimeout(ok, FICHIER_MS)).then(copie);
  const premier = await Promise.race([reseau.catch(() => null), tropLong]);
  if (premier) return premier;
  try {
    return await reseau;
  } catch (e) {
    const garde = await copie();
    if (garde) return garde;
    throw e;
  }
}

// Fichiers qui ne changent jamais (Firebase versionné, polices) : la copie suffit.
async function copieDabord(request) {
  const garde = await caches.match(request);
  if (garde) return garde;
  const rep = await fetch(request);
  if (rep.ok || rep.type === 'opaque') {
    const cache = await caches.open(CACHE);
    cache.put(request, rep.clone()).catch(() => {});
  }
  return rep;
}

// Page jamais ouverte en ligne (rare) : un message simple plutôt que l'erreur du navigateur.
function pageHorsLigne() {
  return new Response(`<!doctype html><html lang="fr"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1"><title>Papote</title>
<style>body{margin:0;min-height:100vh;display:flex;flex-direction:column;align-items:center;justify-content:center;
gap:12px;padding:24px;box-sizing:border-box;background:#fdfaf5;color:#24212f;font:18px/1.45 system-ui,sans-serif;text-align:center}
h1{margin:0;font-size:24px}p{margin:0;max-width:22em;color:#5f5a6b}</style></head><body>
<h1>Pas de connexion internet</h1><p>Papote s'ouvrira dès que la connexion reviendra.</p>
<script>addEventListener('online',()=>location.reload());setInterval(()=>{if(navigator.onLine)location.reload()},10000)</script>
</body></html>`, { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
}

async function receiveShare(request) {
  const form = await request.formData();
  const files = form.getAll('media').filter((f) => f && f.size);
  const text = [form.get('title'), form.get('text')].filter(Boolean).join(' ');
  await caches.delete('papote-partage');
  const cache = await caches.open('papote-partage');
  await Promise.all(files.map((f, i) => cache.put(`/partage/${i}`, new Response(f, {
    headers: { 'Content-Type': f.type, 'X-Name': encodeURIComponent(f.name || '') },
  }))));
  await cache.put('/partage/meta', new Response(JSON.stringify({ count: files.length, text })));
  return Response.redirect('/?partage=1', 303);
}

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (event.request.method === 'POST' && url.pathname === '/partage') {
    event.respondWith(receiveShare(event.request));
    return;
  }
  if (event.request.method !== 'GET') return;
  if (url.origin === self.location.origin) {
    // /__/ : connexion Google et réglages Firebase ; ?verif= : test de connexion de l'app.
    // /__natif/ : fichiers donnés par l'appli Android à la page (partage reçu, vidéo prête). L'appli ne répond qu'à la
    // page : demandés d'ici, ils partaient sur internet et n'existaient pas (30/12 : un partage n'ouvrait rien).
    if (/^\/__(natif)?\//.test(url.pathname) || url.searchParams.has('verif')) return;
    // Images des scènes : elles ne changent pas (un nouveau dessin prend un nouveau nom), la copie du téléphone suffit.
    if (url.pathname.startsWith('/scenes/')) { event.respondWith(copieDabord(event.request)); return; }
    const cle = url.origin + (url.pathname === '/index.html' ? '/' : url.pathname);
    if (event.request.mode === 'navigate') event.respondWith(ouvrirPage(event, cle));
    else event.respondWith(reseauDabord(event.request, cle, event.clientId));
  } else if (url.href.startsWith(FIREBASE)) {
    event.respondWith(copieDabord(event.request));
  }
});

// Notifications push (voir js/push.js et la fonction serveur appelsPush) :
//   { type: 'appel', cid, nom }  la tablette appelle : notification qui sonne, « Répondre »
//   { type: 'manque', cid, nom } personne n'a répondu : la sonnerie devient « Appel manqué »
//   { type: 'alerte', urgence: 'sos', fid, quand } SOS sans réponse : ouvre « Rappeler » (?rappeler=1&sos=1)
//   { type: 'essai' }            « Tester la sonnerie » (Réglages, Ce téléphone) : touchée, elle ouvre l'appli avec
//                                ?sonnerie=ok (l'accueil) et l'appli note que ce téléphone sonne (Tanguy, 11/12)
// Places des alertes sur le téléphone (les mêmes que functions/push.js, GROUPES).
// « anniversaire » (16/12) : « C'est l'anniversaire de … » a sa propre place.
// « reaction » (23/12) : « Paul a réagi ❤️ à votre photo » (functions/vu-mamie.js). place : une notification par envoi
// dans son groupe (« Mamie a vu vos 4 photos » ne remplace plus « Mamie a vu votre photo »), discret : sans son.
const GROUPES_ALERTE = ['alerte-tablette', 'alerte-nouvelles', 'alerte-paiement', 'alerte-forfait', 'anniversaire', 'vu', 'reaction'];
const ID_ENVOI = /^[A-Za-z0-9_-]{1,64}$/;
// Une place par famille (première semaine rejouée, 10/12) : un proche de deux familles (ou Tanguy et sa famille d'essai)
// perdait « La tablette de Mamie Emma est débranchée » dès qu'arrivait « La tablette de Papi Jean ne répond plus » (même
// place « alerte-tablette »), et le SOS d'une famille remplaçait celui de l'autre. Dans une même famille, rien ne change.
const parFamille = (place, fid) => (fid ? `${place}-${fid}` : place);
// Fenêtre de l'appli des proches (2e passe notifications, 10/12). L'espace admin (admin.html, gestion.html) est sur la
// même adresse : un proche qui l'avait ouvert (Tanguy) touchait « Mamie vous appelle » et arrivait sur l'admin, qui
// ne sait pas répondre. Seules les pages de l'appli comptent.
const PAGES_ADMIN = /^\/(admin|gestion)(\.html)?$/;
const fenetreAppli = (w) => {
  try {
    const u = new URL(w.url);
    return u.origin === self.location.origin && !PAGES_ADMIN.test(u.pathname);
  } catch (e) { return false; }
};
// L'appli à l'écran sonne-t-elle elle-même pour CET appel ? On le lui demande (relecture du lot v, 10/12). Regarder
// seulement si une fenêtre de l'appli est visible ne suffisait pas : ouverte sur une AUTRE famille (un proche de deux
// familles, ou Tanguy sur une famille d'essai), sur la page de connexion, ou pas encore rechargée, elle ne sonne pas ;
// la notification devenue muette, le téléphone restait silencieux pendant que Mamie appelait. Sans « oui » de la page
// en moins d'une seconde, la notification sonne comme avant.
async function appliSonne(fid, cid) {
  let wins = [];
  try {
    wins = (await self.clients.matchAll({ type: 'window', includeUncontrolled: true }))
      .filter((w) => fenetreAppli(w) && w.visibilityState === 'visible');
  } catch (e) { return false; }
  if (!wins.length || typeof MessageChannel !== 'function') return false;
  const reponses = await Promise.all(wins.map((w) => new Promise((ok) => {
    let canal = null;
    let fini = false;
    const rendre = (oui) => {
      if (fini) return;
      fini = true;
      try { canal.port1.close(); } catch (e) { /* rien */ }
      ok(oui);
    };
    try {
      canal = new MessageChannel();
      canal.port1.onmessage = (e) => rendre(e.data === true);
      w.postMessage({ type: 'sonnez-vous', fid, cid }, [canal.port2]);
      setTimeout(() => rendre(false), 700);
    } catch (e) { rendre(false); }
  })));
  return reponses.some(Boolean);
}

self.addEventListener('push', (event) => {
  event.waitUntil(montrer(event));
});
async function montrer(event) {
  let data = {};
  try { data = (event.data && event.data.json()) || {}; } catch (e) { /* message illisible */ }
  data = data.data || data;
  const nom = data.nom || 'Mamie';
  const tag = `appel-${data.cid || ''}`;
  // Famille du message (passe notifications, 10/12) : un proche de deux familles répondait ou rappelait dans la
  // dernière ouverte, pas dans celle qui appelait.
  const fid = /^[A-Za-z0-9_-]{1,64}$/.test(String(data.fid || '')) ? String(data.fid) : '';
  const famille = fid ? `famille=${encodeURIComponent(fid)}&` : '';
  let shown;
  if (data.type === 'appel') {
    // Appli à l'écran SUR CETTE FAMILLE (2e passe, 10/12 ; relecture du lot v : elle le confirme elle-même, appliSonne) :
    // elle sonne déjà elle-même avec « Répondre » ; le renvoi toutes les 12 s
    // refaisait sonner et vibrer la notification par-dessus. Elle reste affichée, sans bruit (le navigateur exige
    // d'afficher quelque chose à chaque message) ; l'appli la retire dès qu'on répond ou refuse.
    const muet = await appliSonne(fid, String(data.cid || ''));
    shown = self.registration.showNotification(`${nom} vous appelle`, {
      body: 'Touchez pour répondre',
      tag,
      renotify: !muet,
      silent: muet,
      requireInteraction: true,
      // Le plus long qu'Android accepte ; le serveur renvoie l'appel toutes les 12 s tant qu'il
      // sonne, et renotify refait sonner et vibrer le téléphone à chaque fois.
      vibrate: muet ? undefined : [1000, 500, 1000, 500, 1000, 500, 1000, 500, 1000],
      icon: 'icons/icon-192.png',
      badge: 'icons/badge-96.png',
      actions: [{ action: 'repondre', title: 'Répondre' }],
      data: { url: `/?${famille}appel=${encodeURIComponent(data.cid || '')}` },
    });
  } else if (data.type === 'manque') {
    shown = self.registration.showNotification(`Appel manqué de ${nom}`, {
      body: 'Touchez pour rappeler',
      tag,
      renotify: false,
      icon: 'icons/icon-192.png',
      badge: 'icons/badge-96.png',
      actions: [{ action: 'rappeler', title: 'Rappeler' }],
      // « Rappeler » ne vaut que 24 h ; après, la notification ouvre simplement l'app.
      data: { url: `/?${famille}rappeler=1`, rappelJusqua: Date.now() + 24 * 3600_000 },
    });
  } else if (data.type === 'essai') {
    // Essai demandé depuis ce téléphone (functions/sonnerie-essai.js) : sa propre place, il ne remplace rien.
    shown = self.registration.showNotification('Papote : la sonnerie marche.', {
      body: 'Touchez ici.',
      tag: 'essai-sonnerie',
      renotify: true,
      requireInteraction: true,
      vibrate: [500, 250, 500],
      icon: 'icons/icon-192.png',
      badge: 'icons/badge-96.png',
      // L'accueil, pas Réglages : l'essai part aussi tout seul de l'accueil (Tanguy 17/12), où la carte disparaît.
      data: { url: '/?sonnerie=ok' },
    });
  } else if (data.type === 'fin') {
    // Un autre proche a décroché (functions/appels.js, 10/12) : « X vous appelle » restait affichée jusqu'à ce qu'on
    // la touche. Elle est remplacée sans bruit (un navigateur exige d'afficher quelque chose à chaque message).
    shown = self.registration.showNotification(`Appel de ${nom}`, {
      body: 'Un autre proche a répondu.',
      tag,
      renotify: false,
      silent: true,
      icon: 'icons/icon-192.png',
      badge: 'icons/badge-96.png',
      data: { url: `/${fid ? `?famille=${encodeURIComponent(fid)}` : ''}` },
    });
  } else if (data.type === 'alerte' && data.urgence === 'sos') {
    // SOS resté sans réponse : { type: 'alerte', urgence: 'sos', fid, quand, titre, texte } (functions/appels.js).
    // Toucher la notification ouvre la fenêtre « <Prénom> a appuyé sur SOS » et « Rappeler » (Tanguy, 20/11 : avant,
    // on arrivait juste sur l'accueil). Étiquette à part : une autre alerte de la tablette ne la remplace pas.
    const quand = /^\d{1,15}$/.test(String(data.quand || '')) ? String(data.quand) : String(Date.now());
    shown = self.registration.showNotification(data.titre || `${nom} a appuyé sur SOS`, {
      body: data.texte || 'Personne n\'a pu répondre. Rappelez dès que possible.',
      tag: parFamille('alerte-sos', fid),
      renotify: true,
      requireInteraction: true,
      icon: 'icons/icon-192.png',
      badge: 'icons/badge-96.png',
      data: { url: `/?${famille}rappeler=1&sos=1&quand=${quand}` },
    });
  } else {
    // Alerte sur la tablette (débranchée, hors ligne…) : { type: 'alerte', titre, texte }.
    const place = data.type === 'alerte' && data.relance !== 'photo' && ID_ENVOI.test(String(data.place || '')) ? `-${data.place}` : '';
    const post = ID_ENVOI.test(String(data.post || '')) ? `&post=${data.post}` : '';
    shown = self.registration.showNotification(data.titre || 'Papote', {
      body: data.texte || '',
      // Réactions des proches (23/12) : ni son ni vibration ; la mise à jour d'une même photo ne refait rien sonner.
      silent: data.discret === '1',
      // Relance « Une photo pour Mamie ? » (relances-photos.js) : sa propre place, elle ne remplace pas une alerte.
      // Chaque sujet d'alerte a sa place (data.groupe, functions/push.js, 09/12) : « Le paiement a échoué » ou « n'a pas
      // vu vos 3 derniers envois » ne disparaît plus quand arrive « La tablette est débranchée ».
      tag: data.relance === 'photo' ? parFamille('relance-photo', fid)
        : data.type === 'alerte' ? parFamille(GROUPES_ALERTE.includes(data.groupe) ? data.groupe : 'alerte-tablette', fid) + place : undefined,
      icon: 'icons/icon-192.png',
      badge: 'icons/badge-96.png',
      // fid : l'appli s'ouvre sur la bonne famille ; abonnement : sur son abonnement (paiement en retard, pause).
      // « X veut rejoindre la famille » : l'écran des proches, là où l'on accepte (comme le bouton de l'e-mail, 10/12).
      data: { url: data.relance === 'photo' && fid ? `/?famille=${encodeURIComponent(fid)}&envoyer=photo`
        : data.type === 'demande' && fid ? `/?famille=${encodeURIComponent(fid)}&voir=membres`
          // Un écran précis (« C'est l'anniversaire de … » : l'agenda, 16/12), comme functions/push.js et l'appli Android.
          // + l'envoi à faire briller (« Mamie a vu votre photo », réactions, 23/12).
          : fid && /^[a-z]{1,20}$/.test(String(data.voir || '')) ? `/?famille=${encodeURIComponent(fid)}&voir=${data.voir}${post}`
          : `/${fid ? `?famille=${encodeURIComponent(fid)}${data.abonnement ? '&abonnement=1' : ''}` : data.abonnement ? '?abonnement=1' : ''}` },
    });
  }
  return shown;
}

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const info = event.notification.data || {};
  const perime = info.rappelJusqua && Date.now() > info.rappelJusqua;
  const url = new URL((!perime && info.url) || '/', self.location.origin).href;
  event.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    // L'appli déjà ouverte (jamais l'admin) ; la plus en vue d'abord.
    const appli = wins.filter(fenetreAppli);
    const open = appli.find((w) => w.focused) || appli.find((w) => w.visibilityState === 'visible') || appli[0];
    if (open) {
      // Un navigateur peut refuser de mettre la fenêtre devant (Safari d'iPhone selon les versions) : le message part
      // quand même, et l'appli fait ce que dit la notification quand on y revient.
      try { await open.focus(); } catch (e) { /* rien */ }
      open.postMessage({ type: 'appel-ouvert', url });
      return;
    }
    await self.clients.openWindow(url);
  })());
});
