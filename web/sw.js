// Service worker : nécessaire pour que Chrome Android propose l'installation.
// Il garde une copie de l'interface (pages, styles, scripts, Firebase, polices) pour que l'app
// s'ouvre même sans réseau et affiche son message « Pas de connexion » au lieu de la page
// d'erreur du navigateur. Réseau d'abord : en ligne, on sert toujours la dernière version.
// Les données (Firestore, photos) ne passent pas par ici.
// « Partager vers Papote » : les photos ou la vidéo partagées sont gardées dans un cache,
// puis l'app s'ouvre avec ?partage=1 pour les envoyer.
const CACHE = 'papote-app-1';
const FIREBASE = 'https://www.gstatic.com/firebasejs/12.19.0/';
const PRECACHE = [
  '/', 'manifest.webmanifest', 'css/famille.css', 'icons/icon.svg', 'icons/icon-192.png',
  'js/famille.js', 'js/clavier.js', 'js/firebase.js', 'js/ui.js', 'js/dialogue.js', 'js/guide.js', 'js/listes.js', 'js/appel.js',
  'js/push.js', 'js/video.js', 'js/filmer.js', 'js/autorisations.js', 'js/boite-noire.js', 'js/agenda.js', 'js/abonnement.js', 'js/compte.js', 'js/notifs.js',
  'js/parcours.js', 'js/email-correcteur.js', 'js/sim.js', 'js/frequences.js', 'js/gestion-api.js', 'js/silence.js', 'js/impaye.js', 'vendor/qrcode.js',
  // retour.js manquait (02/12) : après une seule visite, l'appli ne s'ouvrait pas sans réseau (tests/copie-hors-ligne.test.js).
  'js/retour.js', 'js/zip.js',
  // Chapitres de js/famille.js (rangé le 04/12) : chacun doit être ici, sinon l'appli ne s'ouvre plus sans réseau.
  'js/famille/00-debut.js', 'js/famille/01-invitations-de-l-accueil-une.js', 'js/famille/02-rejoindre-creer.js',
  'js/famille/03-navigation-l-accueil-et-une.js', 'js/famille/04-besoin-d-aide-l-assistant.js', 'js/famille/05-photos-et-videos-galerie.js',
  'js/famille/06-visionneuse.js', 'js/famille/07-messages.js', 'js/famille/08-premiere-ouverture-regler-la-tablette.js',
  'js/famille/09-tout-telecharger-photos-videos-et.js', 'js/famille/10-ajouter-une-photo-ou-une.js',
  'js/famille/11-partager-vers-papote-depuis-la.js', 'js/famille/12-envois-en-attente-de-reseau.js',
  'js/famille/13-fichiers-dans-firebase-storage.js', 'js/famille/14-support.js', 'js/famille/15-nettoyage-rester-dans-le-quota.js',
  'js/famille/16-reglages.js', 'js/famille/17-appel-video.js', 'js/famille/18-mamie-appelle-audio.js', 'js/famille/19-sos-suivi-en-direct-un.js',
  'js/famille/20-famille-nom-de-la-personne.js', 'js/famille/21-apparence-clair-sombre-ou-automatique.js', 'js/famille/22-abonnement.js',
  'js/famille/23-boutons-de-l-assistant-bulle.js', 'js/famille/24-fin-de-contrat-annulation-de.js',
  'js/famille/25-tablette-a-distance-responsables.js', 'js/famille/26-reglages-chaque-valeur-s-affiche.js',
  'js/famille/27-supprimer-la-famille-et-toutes.js', 'js/famille/28-ajouter-a-l-ecran-d.js', 'js/famille/29-veille-activite-de-la-tablette.js',
  'js/famille/30-demarrage.js', 'js/famille/31-connexion-et-choix-de-la.js', 'js/famille/32-code-a-6-chiffres-appli.js',
  'js/famille/33-barres-de-defilement-visibles.js', 'js/famille/etat.js', 'js/famille/liens.js',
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

// Réseau d'abord, copie gardée en secours. Pour l'ouverture de l'app (navigation), si le
// réseau traîne plus de 6 s on sert la copie : l'app vérifie ensuite la connexion elle-même.
async function reseauDabord(request, cle, attente) {
  const cache = await caches.open(CACHE);
  const reseau = fetch(request).then((rep) => {
    if (rep.ok || rep.type === 'opaque') cache.put(cle, rep.clone()).catch(() => {});
    return rep;
  });
  const copie = () => cache.match(cle, { ignoreSearch: true });
  if (attente) {
    const viteFait = new Promise((ok) => setTimeout(ok, attente)).then(copie);
    const premier = await Promise.race([reseau.catch(() => null), viteFait]);
    if (premier) return premier;
  }
  try {
    return await reseau;
  } catch (e) {
    const garde = await copie();
    if (garde) return garde;
    if (request.mode === 'navigate') return pageHorsLigne();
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
    if (url.pathname.startsWith('/__/') || url.searchParams.has('verif')) return;
    const nav = event.request.mode === 'navigate';
    const cle = url.origin + (url.pathname === '/index.html' ? '/' : url.pathname);
    event.respondWith(reseauDabord(event.request, cle, nav ? 6000 : 0));
  } else if (url.href.startsWith(FIREBASE)) {
    event.respondWith(copieDabord(event.request));
  }
});

// Notifications push (voir js/push.js et la fonction serveur appelsPush) :
//   { type: 'appel', cid, nom }  la tablette appelle : notification qui sonne, « Répondre »
//   { type: 'manque', cid, nom } personne n'a répondu : la sonnerie devient « Appel manqué »
//   { type: 'alerte', urgence: 'sos', fid, quand } SOS sans réponse : ouvre « Rappeler » (?rappeler=1&sos=1)
self.addEventListener('push', (event) => {
  let data = {};
  try { data = (event.data && event.data.json()) || {}; } catch (e) { /* message illisible */ }
  data = data.data || data;
  const nom = data.nom || 'Mamie';
  const tag = `appel-${data.cid || ''}`;
  let shown;
  if (data.type === 'appel') {
    shown = self.registration.showNotification(`${nom} vous appelle`, {
      body: 'Touchez pour répondre',
      tag,
      renotify: true,
      requireInteraction: true,
      // Le plus long qu'Android accepte ; le serveur renvoie l'appel toutes les 12 s tant qu'il
      // sonne, et renotify refait sonner et vibrer le téléphone à chaque fois.
      vibrate: [1000, 500, 1000, 500, 1000, 500, 1000, 500, 1000],
      silent: false,
      icon: 'icons/icon-192.png',
      badge: 'icons/icon-192.png',
      actions: [{ action: 'repondre', title: 'Répondre' }],
      data: { url: `/?appel=${encodeURIComponent(data.cid || '')}` },
    });
  } else if (data.type === 'manque') {
    shown = self.registration.showNotification(`Appel manqué de ${nom}`, {
      body: 'Touchez pour la rappeler',
      tag,
      renotify: false,
      icon: 'icons/icon-192.png',
      badge: 'icons/icon-192.png',
      actions: [{ action: 'rappeler', title: 'Rappeler' }],
      // « Rappeler » ne vaut que 24 h ; après, la notification ouvre simplement l'app.
      data: { url: '/?rappeler=1', rappelJusqua: Date.now() + 24 * 3600_000 },
    });
  } else if (data.type === 'alerte' && data.urgence === 'sos') {
    // SOS resté sans réponse : { type: 'alerte', urgence: 'sos', fid, quand, titre, texte } (functions/appels.js).
    // Toucher la notification ouvre la fenêtre « <Prénom> a appuyé sur SOS » et « Rappeler » (Tanguy, 20/11 : avant,
    // on arrivait juste sur l'accueil). Étiquette à part : une autre alerte de la tablette ne la remplace pas.
    const quand = /^\d{1,15}$/.test(String(data.quand || '')) ? String(data.quand) : String(Date.now());
    const famille = data.fid ? `famille=${encodeURIComponent(data.fid)}&` : '';
    shown = self.registration.showNotification(data.titre || `${nom} a appuyé sur SOS`, {
      body: data.texte || 'Personne n\'a pu répondre. Rappelez dès que possible.',
      tag: 'alerte-sos',
      renotify: true,
      requireInteraction: true,
      icon: 'icons/icon-192.png',
      badge: 'icons/icon-192.png',
      data: { url: `/?${famille}rappeler=1&sos=1&quand=${quand}` },
    });
  } else {
    // Alerte sur la tablette (débranchée, hors ligne…) : { type: 'alerte', titre, texte }.
    shown = self.registration.showNotification(data.titre || 'Papote', {
      body: data.texte || '',
      // Relance « Une photo pour Mamie ? » (relances-photos.js) : sa propre place, elle ne remplace pas une alerte.
      tag: data.relance === 'photo' ? 'relance-photo' : data.type === 'alerte' ? 'alerte-tablette' : undefined,
      icon: 'icons/icon-192.png',
      badge: 'icons/icon-192.png',
      // fid : l'appli s'ouvre sur la bonne famille ; abonnement : sur son abonnement (paiement en retard, pause).
      data: { url: data.relance === 'photo' && data.fid ? `/?famille=${encodeURIComponent(data.fid)}&envoyer=photo`
        : `/${data.fid ? `?famille=${encodeURIComponent(data.fid)}${data.abonnement ? '&abonnement=1' : ''}` : data.abonnement ? '?abonnement=1' : ''}` },
    });
  }
  event.waitUntil(shown);
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const info = event.notification.data || {};
  const perime = info.rappelJusqua && Date.now() > info.rappelJusqua;
  const url = new URL((!perime && info.url) || '/', self.location.origin).href;
  event.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const open = wins.find((w) => new URL(w.url).origin === self.location.origin);
    if (open) {
      await open.focus();
      open.postMessage({ type: 'appel-ouvert', url });
      return;
    }
    await self.clients.openWindow(url);
  })());
});
