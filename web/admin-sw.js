// Notifications de l'admin sur le téléphone (25/12, functions/push-admin.js) : { type: 'admin', titre, texte, lien }.
// Portée /admin (la page admin.html seulement) : l'appli des familles garde son propre sw.js à la racine. Rien d'autre
// ici : pas de cache, pas de page hors ligne ; ce fichier ne fait qu'afficher et ouvrir.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

self.addEventListener('push', (event) => {
  let data = {};
  try { data = (event.data && event.data.json()) || {}; } catch (e) { /* message illisible */ }
  data = data.data || data;
  const lien = /^#[A-Za-z0-9/_%.-]{1,200}$/.test(String(data.lien || '')) ? data.lien : '#accueil';
  event.waitUntil(self.registration.showNotification(data.titre || 'Papote Admin', {
    body: data.texte || '',
    // Une alerte par lien et par titre : deux alertes « #accueil » différentes ne se remplacent pas (admin-8, point 8).
    tag: `admin-${lien}-${String(data.titre || '').slice(0, 60)}`,
    renotify: true,
    icon: 'icons/admin-192.png',
    badge: 'icons/badge-96.png',
    data: { url: `/admin.html${lien}` },
  }));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = new URL((event.notification.data && event.notification.data.url) || '/admin.html', self.location.origin).href;
  event.waitUntil((async () => {
    const fenetres = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const admin = fenetres.find((w) => new URL(w.url).pathname === '/admin.html');
    if (admin) {
      try { await admin.focus(); } catch (e) { /* rien */ }
      try { await admin.navigate(url); } catch (e) { admin.postMessage({ type: 'admin-aller', url }); }
      return;
    }
    await self.clients.openWindow(url);
  })());
});
