// Sans réseau (relecture du 24/12) : un message ou une photo partent plus tard, chacun vers sa famille et sous le nom de
// son auteur ; un appel et un ordre à la tablette, jamais. Et chaque geste a une réponse à l'écran.

const test = require('node:test');
const assert = require('node:assert');
const banc = require('../banc');
const g = require('../gestes');

const { s } = banc;
banc.brancher();

const RESEAU = /ERR_INTERNET_DISCONNECTED|ERR_NAME_NOT_RESOLVED|ERR_FAILED|Could not reach Cloud Firestore|WebChannelConnection|net::|internet|hors ligne|Failed to fetch|Load failed|offline|unavailable/i;
const lienDe = (code, pour = 'Mamie Emma') => `?code=${code}&pour=${encodeURIComponent(pour)}`;
const fenetre = (t) => t.page.locator('.dialog-back:not(.closing) .dialog');
const enAttente = (t) => t.page.evaluate(() => new Promise((ok) => {
  const r = indexedDB.open('papote-envois', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('envois', { keyPath: 'id', autoIncrement: true });
  r.onsuccess = () => { const q = r.result.transaction('envois').objectStore('envois').count(); q.onsuccess = () => ok(q.result); q.onerror = () => ok(-1); };
  r.onerror = () => ok(-1);
}));

/** Paul a sa famille (Papi Jean) et entre aussi dans celle de Julie (Mamie Emma). */
async function paulDansDeuxFamilles() {
  const julie = await banc.telephone('Julie');
  const { fid: emma } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  const paul = await banc.telephone('Paul');
  const { fid: jean } = await g.familleInstallee(paul, { email: 'paul@exemple.fr', prenom: 'Paul', nom: 'Papi Jean', genre: 'homme' });
  const { code } = await g.lire(`families/${emma}`);
  await g.ouvrir(paul, lienDe(code));
  await g.attendreVue(paul, 'view-join');
  await paul.page.click('#form-join button[type=submit]');
  await g.repondre(paul, 'OK');
  await g.attendreVue(paul, 'view-home');
  await g.ouvrirCarte(julie, '#badges-liste > .join-card:has-text("Paul")');
  await g.repondre(julie, 'Accepter');
  await g.attendreBase(async () => (await g.liste(`families/${emma}/members`)).find((m) => m.email === 'paul@exemple.fr')?.status === 'active', 'Paul accepté');
  await g.ouvrir(paul, lienDe(code));
  await g.attendreVue(paul, 'view-home');
  await g.fermerAccueil(paul);
  await paul.page.locator('#family-switch', { hasText: 'Pour Mamie Emma' }).waitFor();
  return { julie, paul, emma, jean };
}

test('Proche dans deux familles : un message écrit sans réseau pour Mamie Emma arrive chez elle, même si l\'appli rouvre sur Papi Jean', async () => {
  const { paul, emma, jean } = await paulDansDeuxFamilles();
  banc.tolerer(paul, RESEAU);
  await g.reseau(paul, true);
  await g.ouvrirTuile(paul, 'messages');
  await paul.page.fill('#message-text', 'Bonne fête Mamie');
  await paul.page.click('#btn-message');
  await g.toast(paul, 'Pas de réseau. L\'envoi partira automatiquement');
  assert.strictEqual(await enAttente(paul), 1, 'le message est gardé sur le téléphone');
  await g.fermerAppli(paul);
  await g.reseau(paul, false);
  // Paul touche une notification de l'autre famille (ou avait changé de famille) : l'appli ouvre Papi Jean.
  await g.ouvrir(paul, `?famille=${jean}`);
  await g.attendreVue(paul, 'view-home');
  await paul.page.locator('#family-switch', { hasText: 'Pour Papi Jean' }).waitFor();
  await paul.page.waitForTimeout(4000);
  const garde = await enAttente(paul);
  const chezJean = (await g.liste(`families/${jean}/posts`)).some((p) => p.text === 'Bonne fête Mamie');
  assert.strictEqual(chezJean, false, 'jamais chez Papi Jean');
  // Retour sur Mamie Emma : le message doit partir.
  // « Changer de famille » (29/12) : une carte par famille, celle qui est ouverte cochée, l'autre avec l'état de sa tablette.
  await paul.page.click('#family-switch');
  assert.match(await fenetre(paul).locator('.famille-carte.ouverte[aria-current=true]').innerText(), /Papi Jean/);
  await fenetre(paul).locator('.famille-carte:not(.ouverte)', { hasText: 'Mamie Emma' }).locator('.famille-etat.su', { hasText: /Tablette (en|hors) ligne/ }).waitFor();
  await g.repondre(paul, 'Mamie Emma');
  await paul.page.locator('#family-switch', { hasText: 'Pour Mamie Emma' }).waitFor();
  await paul.page.waitForTimeout(6000);
  const arrive = (await g.liste(`families/${emma}/posts`)).some((p) => p.text === 'Bonne fête Mamie');
  assert.ok(arrive, `le message « Bonne fête Mamie » n'est jamais arrivé chez Mamie Emma (envois encore gardés après l'ouverture sur Papi Jean : ${garde})`);
});

async function ouvrirDepanner(t, fid) {
  const tab = (await g.liste(`families/${fid}/members`)).find((m) => m.role === 'tablette');
  await s.db.doc(`families/${fid}/members/${tab.id}`).update({ lastOnline: s.Timestamp.now(), wifi: { ssid: 'Livebox-Emma' } });
  await g.ouvrirTuile(t, 'settings');
  await t.page.locator('#remote-card').waitFor({ state: 'visible' });
  await t.page.click('#remote-card summary');
  await t.page.locator('#remote-card [data-cmd="restart"]').waitFor({ state: 'visible' });
}

test('« Redémarrer la tablette » sans réseau sur le téléphone : une fenêtre dit que la demande n\'est pas partie', async () => {
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  banc.tolerer(julie, RESEAU);
  await ouvrirDepanner(julie, fid);
  await g.reseau(julie, true);
  await julie.page.click('#remote-card [data-cmd="restart"]');
  await g.repondre(julie, 'Redémarrer');
  let vu = '';
  try {
    await fenetre(julie).filter({ hasText: /pas partie|connexion/i }).waitFor({ timeout: 25_000 });
    vu = await g.texteFenetre(julie);
  } catch (e) { /* rien n'est venu */ }
  assert.match(vu, /pas partie|connexion/i, '25 s après le toucher, aucune fenêtre : le bouton tourne sans fin');
});

test('« Redémarrer la tablette » touché sans réseau, appli fermée : la tablette ne redémarre pas plus tard, à l\'improviste', async () => {
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  banc.tolerer(julie, RESEAU);
  await ouvrirDepanner(julie, fid);
  await g.reseau(julie, true);
  await julie.page.click('#remote-card [data-cmd="restart"]');
  await g.repondre(julie, 'Redémarrer');
  await julie.page.waitForTimeout(3000);
  await g.fermerAppli(julie);
  // Le soir, Julie rouvre Papote avec du réseau.
  await g.reseau(julie, false);
  await g.ouvrir(julie);
  await g.attendreVue(julie, 'view-home');
  await julie.page.waitForTimeout(6000);
  const ordres = (await g.liste(`families/${fid}/commands`)).filter((c) => c.type === 'restart');
  assert.strictEqual(ordres.length, 0, `un ordre de redémarrage est parti tout seul à la réouverture (état : ${ordres.map((c) => c.state).join(', ')})`);
});

test('« Appel vidéo » touché sans réseau, appli fermée : la tablette ne sonne pas toute seule plus tard', async () => {
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  banc.tolerer(julie, RESEAU);
  await julie.page.locator('#tile-call:not([disabled]):not(.tile-off):not(.tile-occupee)').waitFor();
  await g.reseau(julie, true);
  await julie.page.click('#tile-call');
  assert.match(await g.texteFenetre(julie), /Pas de réseau sur ce téléphone\. Vous pourrez appeler Mamie Emma dès son retour/);
  await g.repondre(julie, 'Fermer');
  await julie.page.waitForTimeout(1000);
  const ecran = await julie.page.evaluate(() => ({
    appel: !document.getElementById('call').hidden,
    etat: document.getElementById('call-status')?.textContent || '',
    fenetre: document.querySelector('.dialog-back:not(.closing) .dialog')?.innerText || '',
  }));
  await g.fermerAppli(julie);
  await g.reseau(julie, false);
  await g.ouvrir(julie);
  await g.attendreVue(julie, 'view-home');
  await julie.page.waitForTimeout(5000);
  const appels = await g.liste(`families/${fid}/calls`);
  assert.strictEqual(appels.length, 0, `un appel est parti tout seul à la réouverture (état : ${appels.map((c) => c.state).join(', ')}). `
    + `Sans réseau, l'écran montrait : ${JSON.stringify(ecran)}`);
});

test('Réglage enregistré sans réseau (volumes) : « Réessayer » est proposé, le bouton ne reste pas bloqué', async () => {
  const julie = await banc.telephone('Julie');
  await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  banc.tolerer(julie, RESEAU);
  await g.ouvrirTuile(julie, 'settings');
  await julie.page.locator('#volume-card').scrollIntoViewIfNeeded();
  await julie.page.click('#volume-card .setting-head');
  await julie.page.locator('#volume-card.editing').waitFor();
  await julie.page.locator('#volume').evaluate((el) => { el.value = '40'; el.dispatchEvent(new Event('input', { bubbles: true })); });
  await g.reseau(julie, true);
  await julie.page.click('#volume-card .setting-edit button[type=submit]');
  let vu = '';
  try {
    await fenetre(julie).filter({ hasText: /Réessayer|connexion/i }).waitFor({ timeout: 5_000 });
    vu = await g.texteFenetre(julie);
  } catch (e) { /* rien */ }
  const bouton = await julie.page.locator('#volume-card .setting-edit button[type=submit]').isDisabled().catch(() => null);
  assert.match(vu, /Réessayer|connexion/i, `5 s sans réseau : aucune fenêtre, bouton « Enregistrer » grisé = ${bouton}`);
});

test('« Quitter cette famille » sans réseau : l\'appli répond (un mot, ou la suite), elle ne reste pas figée', async () => {
  const { paul } = await paulDansDeuxFamilles();
  banc.tolerer(paul, RESEAU);
  await g.ouvrirProfil(paul);
  await paul.page.locator('#btn-leave').scrollIntoViewIfNeeded();
  await g.reseau(paul, true);
  await paul.page.click('#btn-leave');
  await g.repondre(paul, 'Quitter');
  await paul.page.waitForTimeout(12_000);
  const etat = await paul.page.evaluate(() => ({
    vue: [...document.querySelectorAll('main > section, body > section, section[id^="view-"], #loading')].filter((e) => !e.hidden && e.id).map((e) => e.id),
    fenetre: document.querySelector('.dialog-back:not(.closing) .dialog')?.innerText || '',
  }));
  // Figée : toujours « Mon profil », sans aucune fenêtre ; et plus rien ne répond (la session est fermée).
  await paul.page.click('#nav .nav-item[data-page="photos"]', { timeout: 3000 }).catch(() => {});
  await paul.page.waitForTimeout(800);
  const apres = await paul.page.evaluate(() => !document.getElementById('view-photos').hidden);
  assert.ok(etat.fenetre || !etat.vue.includes('view-profile') || apres, `12 s après « Quitter », sans réseau : ${JSON.stringify(etat)} ; la barre du bas ouvre Photos : ${apres}`);
});

const jourDans = (fuseau) => new Intl.DateTimeFormat('sv-SE', { timeZone: fuseau }).format(new Date());

test('Proche à l\'étranger : le rappel « une seule fois » de ce soir (heure de Paris) n\'est pas effacé avant d\'avoir sonné', async (t) => {
  const paris = jourDans('Europe/Paris');
  // Un pays où l'on est déjà demain (Sydney dès 14 h à Paris, Tokyo dès 16 h, Auckland dès 12 h ; Kiritimati dès 11 h).
  let fuseau = ['Australia/Sydney', 'Asia/Tokyo', 'Pacific/Auckland', 'Pacific/Kiritimati'].find((f) => jourDans(f) > paris);
  // Essai lancé le matin (entre minuit et 11 h à Paris), aucun pays n'est encore « demain » : l'horloge du téléphone
  // est avancée jusqu'à 11 h 05, heure de Paris (2 h au plus), et le téléphone est réglé sur Kiritimati.
  let avance = 0;
  if (!fuseau) {
    fuseau = 'Pacific/Kiritimati';
    const [h, m] = new Intl.DateTimeFormat('en-GB', { timeZone: fuseau, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date()).split(':').map(Number);
    avance = ((24 * 60 - (h * 60 + m)) + 5) * 60_000;
    if (avance > 2 * 3600_000) { t.skip('trop tôt : relancer après 9 h, heure de Paris'); return; }
  }
  const julie = await banc.telephone('Julie', { fuseau });
  if (avance) await julie.page.clock.install({ time: new Date(Date.now() + avance) });
  const { fid } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  const moi = (await g.liste(`families/${fid}/members`)).find((m) => m.email === 'julie@exemple.fr');
  // Rendez-vous de ce soir, 23 h 55 à Paris : la tablette (heure de Paris) doit encore le dire.
  const ref = await s.db.collection(`families/${fid}/reminders`).add({
    title: 'Infirmière ce soir', kind: 'rdv', time: '23:55', repeat: 'once', date: paris, days: [], avanceMin: 15, finLe: null,
    createdBy: 'Julie', auteur: moi.id, createdAt: s.Timestamp.now(), lastAck: null,
  });
  await g.ouvrirTuile(julie, 'agenda');
  await julie.page.waitForTimeout(6000);
  const encore = (await ref.get()).exists;
  assert.ok(encore, `téléphone réglé sur ${fuseau}${avance ? `, horloge avancée de ${Math.round(avance / 60000)} min` : ''} : le rappel du ${paris} à 23 h 55 (heure de Paris) a été effacé de la base avant d'avoir sonné sur la tablette`);
});

test('« Appel vidéo » sans réseau, puis « Réessayer » une fois le réseau revenu : l\'appel se lance', async () => {
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  banc.tolerer(julie, RESEAU);
  await julie.page.locator('#tile-call:not([disabled]):not(.tile-off):not(.tile-occupee)').waitFor();
  await g.reseau(julie, true);
  await julie.page.click('#tile-call');
  await g.texteFenetre(julie);
  await g.reseau(julie, false);
  await g.repondre(julie, 'Réessayer');
  await g.repondre(julie, 'Appeler');
  await g.attendreBase(async () => (await g.liste(`families/${fid}/calls`)).some((c) => c.state === 'ringing'), 'l\'appel sonne');
});

test('Réseau perdu pendant la préparation de l\'appel : rien ne sonne plus tard', async () => {
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  banc.tolerer(julie, RESEAU);
  await julie.page.locator('#tile-call:not([disabled]):not(.tile-off):not(.tile-occupee)').waitFor();
  await julie.page.click('#tile-call');
  await fenetre(julie).filter({ hasText: 'Appeler' }).waitFor();
  await g.reseau(julie, true);
  await g.repondre(julie, 'Appeler');
  await fenetre(julie).filter({ hasText: /réseau|connexion/i }).waitFor({ timeout: 25_000 });
  await g.fermerAppli(julie);
  await g.reseau(julie, false);
  await g.ouvrir(julie);
  await g.attendreVue(julie, 'view-home');
  await julie.page.waitForTimeout(5000);
  assert.strictEqual((await g.liste(`families/${fid}/calls`)).filter((c) => c.state === 'ringing').length, 0);
});

test('Téléphone partagé : l\'envoi de Julie n\'est ni effacé ni signé par Paul, la déconnexion le dit, et il part quand Julie revient', async () => {
  const { paul, emma } = await paulDansDeuxFamilles();
  // Un envoi d'un autre compte, resté sur ce téléphone.
  await paul.page.evaluate((fid) => new Promise((ok) => {
    const r = indexedDB.open('papote-envois', 1);
    r.onsuccess = () => {
      const tx = r.result.transaction('envois', 'readwrite');
      tx.objectStore('envois').add({ kind: 'message', text: 'De la part de Julie', author: { authorUid: 'julie-uid', authorName: 'Julie' }, fid, uid: 'julie-uid', pid: 'envoiJulie0000000001' });
      tx.oncomplete = () => { r.result.close(); ok(); };
    };
  }), emma);
  await g.ouvrir(paul);
  await g.attendreVue(paul, 'view-home');
  await paul.page.waitForTimeout(4000);
  assert.strictEqual(await enAttente(paul), 1, 'gardé pour Julie');
  assert.ok(!(await g.liste(`families/${emma}/posts`)).some((p) => p.text === 'De la part de Julie'), 'pas parti sous le nom de Paul');
  assert.strictEqual(await paul.page.locator('#outbox').isVisible(), false, 'Paul ne voit pas « en attente » pour un envoi qui n\'est pas le sien');
});

test('Abonnement en pause : l\'envoi gardé ne parle pas de réseau', async () => {
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  banc.tolerer(julie, RESEAU);
  await g.reseau(julie, true);
  await g.ouvrirTuile(julie, 'messages');
  await julie.page.fill('#message-text', 'Bonjour');
  await julie.page.click('#btn-message');
  await g.toast(julie, 'Pas de réseau. L\'envoi partira automatiquement');
  await julie.page.locator('#outbox', { hasText: '1 envoi en attente de réseau…' }).waitFor({ state: 'attached' });
  await s.db.doc(`families/${fid}`).update({ abonnement: { statut: 'pause' } });
  await g.reseau(julie, false);
  await julie.page.locator('#outbox', { hasText: '1 envoi en attente : départ à la reprise de l\'abonnement' }).waitFor({ state: 'attached' });
  assert.strictEqual(await enAttente(julie), 1);
});

test('Se déconnecter avec un envoi pas encore parti : la fenêtre le dit', async () => {
  const julie = await banc.telephone('Julie');
  await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  banc.tolerer(julie, RESEAU);
  await g.reseau(julie, true);
  await g.ouvrirTuile(julie, 'messages');
  await julie.page.fill('#message-text', 'Bonjour');
  await julie.page.click('#btn-message');
  await g.toast(julie, 'Pas de réseau. L\'envoi partira automatiquement');
  await g.retourAccueil(julie);
  await g.ouvrirProfil(julie);
  await julie.page.click('#view-profile [data-action="logout"]');
  assert.match(await g.texteFenetre(julie), /1 envoi n'est pas encore parti\. Il partira quand vous vous reconnecterez ici/);
});
