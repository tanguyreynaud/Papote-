// Page Photos, 3e passe (01/01) : ce qui arrive pendant qu'une photo part ou se regarde (SOS, appel de Mamie, photo retirée
// par un autre proche) ; photo mise de côté puis Papote rouvert par une notification ; image à fond transparent ;
// téléphone plein ; autre famille ouverte.
const test = require('node:test');
const assert = require('node:assert');
const banc = require('../banc');
const g = require('../gestes');
const tablette = require('../tablette');

const { s } = banc;
banc.brancher();

const pause = (ms) => new Promise((r) => setTimeout(r, ms));
const DEPOT = /\/v0\/b\/[^/]+\/o\?name=/;
// Les fichiers n'arrivent qu'une fois la vanne ouverte : l'envoi reste en route le temps voulu.
async function vanne(t) {
  let ouvrir;
  const ouverte = new Promise((r) => { ouvrir = r; });
  let vues = 0;
  await t.context.route(DEPOT, async (route) => { vues++; await ouverte; await route.fallback(); });
  return { ouvrir, arrivee: async () => { for (let i = 0; i < 100 && !vues; i++) await pause(100); assert.ok(vues, 'l\'envoi a commencé'); } };
}
const choisir = async (t, fichiers, legende) => {
  await t.page.click('.fab[data-add="photo"]');
  await t.page.locator('#sheet-post').waitFor();
  await t.page.setInputFiles('#in-photo-gallery', fichiers);
  await t.page.locator('#btn-send:not([disabled])').waitFor();
  if (legende) await t.page.fill('#post-text', legende);
};
const nombre = async (fid, texte) => (await g.liste(`families/${fid}/posts`)).filter((p) => p.text === texte).length;

test('SOS ou appel de Mamie pendant un envoi : rien ne les ferme, et la photo partie ne reste pas à envoyer', async () => {
  const julie = await banc.telephone('Julie');
  const { fid, tab } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  const p = julie.page;
  const fichier = await g.photo({ texte: 'A' });
  const fenetre = p.locator('.dialog-back:not(.closing) .dialog');
  const sos = (valeur) => s.db.doc(`families/${fid}/members/${tab.tabletUid}`).update({ sos: valeur });
  await g.ouvrirTuile(julie, 'photos');

  // Le SOS s'ouvre pendant l'envoi ; l'envoi se termine : la fenêtre du SOS reste, celle de l'envoi se ferme.
  let v = await vanne(julie);
  await choisir(julie, fichier, 'Pendant le SOS');
  await p.click('#btn-send');
  await v.arrivee();
  await sos({ debut: Date.now(), fin: '', uid: '', nom: '' });
  await fenetre.waitFor();
  const texte = await g.texteFenetre(julie);
  v.ouvrir();
  await g.attendreBase(async () => await nombre(fid, 'Pendant le SOS') === 1, 'photo partie');
  await p.waitForFunction(() => !document.getElementById('form-post').classList.contains('busy'));
  await pause(1200);
  assert.strictEqual(await fenetre.count(), 1, 'la fenêtre du SOS est toujours là');
  assert.strictEqual(await g.texteFenetre(julie), texte);
  assert.strictEqual(await p.locator('.envol').count(), 0, 'aucune animation par-dessus le SOS');
  assert.strictEqual(await p.locator('#sheet-post').isVisible(), false, 'la fenêtre d\'envoi est fermée');

  // Une photo en grand, retirée par un autre proche pendant le SOS : la photo se ferme, pas le SOS.
  await sos({ debut: Date.now() - 1000, fin: 'termine', uid: '', nom: '' });
  await p.keyboard.press('Escape');
  if (await fenetre.count()) await fenetre.locator('button').last().click();
  await fenetre.waitFor({ state: 'detached' });
  const id = (await g.liste(`families/${fid}/posts`)).find((x) => x.text === 'Pendant le SOS').id;
  await p.locator(`[data-post="${id}"] .shot-frame`).first().click();
  await p.locator('#viewer').waitFor();
  await sos({ debut: Date.now() + 5, fin: '', uid: '', nom: '' });
  await fenetre.waitFor();
  await s.db.doc(`families/${fid}/posts/${id}`).delete();
  await p.locator('#viewer').waitFor({ state: 'hidden', timeout: 8000 }).catch(() => {});
  await pause(800);
  assert.strictEqual(await fenetre.count(), 1, 'le SOS reste ouvert quand la photo est retirée');
  assert.strictEqual(await p.locator('#viewer').isVisible(), false, 'la photo retirée n\'est plus en grand');
  await sos(null);
  await p.keyboard.press('Escape');
  if (await fenetre.count()) await fenetre.locator('button').last().click();
  await fenetre.waitFor({ state: 'detached' });
  assert.strictEqual(await g.vue(julie), 'view-photos');

  // Mamie appelle pendant l'envoi.
  const mamie = await tablette.ouvrir(fid, tab);
  v = await vanne(julie);
  await choisir(julie, fichier, 'Pendant l\'appel');
  await p.click('#btn-send');
  await v.arrivee();
  const cid = await tablette.appeler(mamie, {});
  await p.locator('#incoming').waitFor();
  v.ouvrir();
  await g.attendreBase(async () => await nombre(fid, 'Pendant l\'appel') === 1, 'photo partie');
  await p.waitForFunction(() => !document.getElementById('form-post').classList.contains('busy'));
  await pause(1200);
  assert.strictEqual(await p.locator('#incoming').isVisible(), true, 'ça sonne toujours');
  await tablette.ref(mamie, cid).update({ state: 'missed', endedAt: s.FieldValue.serverTimestamp() });
  await p.locator('#incoming').waitFor({ state: 'hidden' });
  await pause(500);
  assert.strictEqual(await p.locator('#sheet-post').isVisible(), false, 'la photo partie n\'attend plus dans la fenêtre');
  assert.strictEqual(await g.vue(julie), 'view-photos');
  await mamie.arreterRelais?.();
});

test('photo mise de côté, puis Papote ouvert par « Une photo pour Mamie ? » : elle est toujours là', async () => {
  const julie = await banc.telephone('Julie');
  await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  await g.ouvrirTuile(julie, 'photos');
  await choisir(julie, await g.photo({ texte: 'B' }), 'Gardée');
  await julie.page.goBack();
  await g.toast(julie, 'Gardé pour plus tard');
  await pause(500);
  await g.fermerAppli(julie);
  await g.ouvrir(julie, '?envoyer=photo');
  await julie.page.locator('#sheet-post').waitFor();
  await pause(800);
  assert.strictEqual(await julie.page.locator('#previews .preview').count(), 1, 'la photo gardée');
  assert.strictEqual(await julie.page.inputValue('#post-text'), 'Gardée');
});

test('image à fond transparent : fond blanc ; téléphone plein sans réseau : la photo reste dans la fenêtre', async () => {
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  const p = julie.page;
  const png = Buffer.from(await p.evaluate(() => { const c = document.createElement('canvas'); c.width = 300; c.height = 200; const x = c.getContext('2d'); x.fillStyle = '#000'; x.fillRect(140, 90, 20, 20); return c.toDataURL('image/png').split(',')[1]; }), 'base64');
  await g.ouvrirTuile(julie, 'photos');
  await choisir(julie, { name: 'dessin.png', mimeType: 'image/png', buffer: png }, 'Dessin');
  const coin = await p.locator('#previews img').evaluate(async (i) => { await i.decode(); const c = document.createElement('canvas'); c.width = i.naturalWidth; c.height = i.naturalHeight; const x = c.getContext('2d'); x.drawImage(i, 0, 0); return [...x.getImageData(5, 5, 1, 1).data]; });
  assert.ok(coin[0] > 240, `fond ${coin}`);

  // Plus de place sur le téléphone et pas de réseau : rien n'est gardé ailleurs, la photo ne doit pas disparaître.
  await p.evaluate(() => {
    const ajouter = IDBObjectStore.prototype.add;
    window.__rendre = () => { IDBObjectStore.prototype.add = ajouter; };
    IDBObjectStore.prototype.add = function plein(...v) { const r = ajouter.apply(this, v); this.transaction.abort(); return r; };
  });
  await g.reseau(julie, true);
  await p.click('#btn-send');
  assert.match(await g.texteFenetre(julie), /L'envoi a échoué/);
  await p.locator('.dialog-back:not(.closing) .dialog button').last().click();
  await pause(600);
  assert.strictEqual(await p.locator('#previews .preview').count(), 1, 'la photo est toujours là');
  assert.strictEqual(await p.inputValue('#post-text'), 'Dessin');
  await p.evaluate(() => window.__rendre());
  await g.reseau(julie, false);
  await p.click('#btn-send');
  await g.attendreBase(async () => await nombre(fid, 'Dessin') === 1, 'photo partie');
  await p.locator('#sheet-post').waitFor({ state: 'hidden' });
  banc.tolerer(julie, /console\.error : null|AbortError|écriture abandonnée|ERR_INTERNET_DISCONNECTED|Failed to fetch|net::|WebChannel|Could not reach/);
});

test('autre famille ouverte, puis plus de réseau : jamais les photos de la famille d\'avant', async () => {
  const premier = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(premier, { email: 'julie@exemple.fr', prenom: 'Julie' });
  await g.ouvrirProfil(premier);
  await premier.page.click('#view-profile [data-action="other-family"]');
  await g.attendreVue(premier, 'view-join');
  const jean = await g.installer(premier, await g.tabletteAllumee({ commande: { email: 'julie@exemple.fr' } }), { nom: 'Papi Jean' });
  await g.fermerAccueil(premier);
  for (const [f, texte] of [[fid, 'Chez Emma'], [jean, 'Chez Jean']]) {
    await s.db.collection(`families/${f}/posts`).add({ type: 'photo', text: texte, authorUid: 'anne', authorName: 'Anne', createdAt: s.Timestamp.now(),
      seenAt: null, hearts: 0, image: null, hasMedia: true, thumb: 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAAAAAAALAAAAAABAAEAAAIBRAA7', imageUrl: 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAAAAAAALAAAAAABAAEAAAIBRAA7' });
  }
  // Un autre téléphone de Julie : il n'a encore rien lu de la deuxième famille qu'il ouvre.
  const julie = await banc.telephone('Julie, tablette du salon');
  const p = julie.page;
  await g.seConnecter(julie, 'julie@exemple.fr');
  await g.attendreVue(julie, 'view-home');
  await p.waitForTimeout(1500);
  await g.fermerAccueil(julie);
  const emma = /Emma/.test(await p.locator('#family-switch').innerText());
  const [avant, apres] = emma ? ['Chez Emma', 'Papi Jean'] : ['Chez Jean', 'Mamie Emma'];
  await g.ouvrirTuile(julie, 'photos');
  await p.locator('#photos .shot', { hasText: avant }).waitFor();
  await g.retourAccueil(julie);
  await p.click('#family-switch');
  await g.repondre(julie, apres);
  await p.locator('#family-switch', { hasText: `Pour ${apres}` }).waitFor();
  // Retirées dès l'entrée, sans attendre l'ouverture de la page ni la réponse du serveur.
  assert.strictEqual(await p.locator('#photos .shot', { hasText: avant }).count(), 0, 'la famille d\'avant n\'est plus dans la page');
  await g.reseau(julie, true);
  await g.ouvrirTuile(julie, 'photos');
  await pause(1500);
  assert.strictEqual(await p.locator('#photos .shot', { hasText: avant }).count(), 0, 'rien de la famille d\'avant');
  await g.reseau(julie, false);
  await p.locator('#photos .shot', { hasText: emma ? 'Chez Jean' : 'Chez Emma' }).waitFor();
  banc.tolerer(julie, /ERR_INTERNET_DISCONNECTED|Failed to fetch|net::|WebChannel|Could not reach|unavailable/);
});

test('deux familles, on change pendant un envoi et un téléchargement : chacune garde le sien', async () => {
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  await g.ouvrirProfil(julie);
  await julie.page.click('#view-profile [data-action="other-family"]');
  await g.attendreVue(julie, 'view-join');
  const jean = await g.installer(julie, await g.tabletteAllumee({ commande: { email: 'julie@exemple.fr' } }), { nom: 'Papi Jean' });
  await g.fermerAccueil(julie);
  const p = julie.page;
  const changer = async (nom) => {
    await g.retourAccueil(julie);
    await p.click('#family-switch');
    await g.repondre(julie, nom);
    await p.locator('#family-switch', { hasText: `Pour ${nom}` }).waitFor();
    await g.attendreVue(julie, 'view-home');
    await pause(800);
  };
  await p.locator('#family-switch', { hasText: 'Papi Jean' }).waitFor();
  await g.ouvrirTuile(julie, 'photos');

  // Photo mise de côté chez Papi : elle ne passe pas chez Mamie.
  await choisir(julie, await g.photo({ texte: 'P' }), 'Pour Papi plus tard');
  await p.goBack();
  await pause(600);

  // Le téléchargement des photos de Papi est en route, rien n'arrive.
  let lacher;
  const bloque = new Promise((r) => { lacher = r; });
  const retenir = async (route) => { if (route.request().method() === 'GET') await bloque; await route.fallback().catch(() => {}); };
  await julie.context.route(/\/v0\/b\/[^/]+\/o\/.*alt=media/, retenir);
  await p.click('#btn-photos-zip');
  await p.locator('.zip-btn').first().click();
  await p.locator('.zip-btn.zip-encours').waitFor();
  await p.click('#zip-close');
  await p.locator('#sheet-zip').waitFor({ state: 'hidden' });

  await changer('Mamie Emma');
  lacher();
  await g.ouvrirTuile(julie, 'photos');

  // Envoi pour Mamie, fenêtre refermée, on passe chez Papi avant la fin.
  const v = await vanne(julie);
  await p.click('.fab[data-add="photo"]');
  await p.locator('#sheet-post').waitFor();
  assert.strictEqual(await p.locator('#previews .preview').count(), 0, 'rien de Papi chez Mamie');
  await p.setInputFiles('#in-photo-gallery', await g.photo({ texte: 'M' }));
  await p.locator('#btn-send:not([disabled])').waitFor();
  await p.fill('#post-text', 'Pour Mamie');
  await p.click('#btn-send');
  await v.arrivee();
  await p.click('#post-close');
  await changer('Papi Jean');
  v.ouvrir();
  await g.attendreBase(async () => await nombre(fid, 'Pour Mamie') === 1, 'photo chez Mamie');
  await g.toast(julie, 'envoyée à Mamie Emma');
  assert.strictEqual(await nombre(jean, 'Pour Mamie'), 0);

  await g.ouvrirTuile(julie, 'photos');
  assert.match(await p.locator('#btn-photos-zip').innerText(), /Tout télécharger/);
  await p.click('#btn-photos-zip');
  await p.locator('.zip-btn').first().waitFor();
  assert.strictEqual(await p.locator('.zip-btn').first().innerText(), 'Télécharger', 'pas « en cours » pour toujours');
  await p.click('#zip-close');
});

test('photo mise de côté pour une famille : ouvrir l\'autre famille ne l\'efface pas', async () => {
  const julie = await banc.telephone('Julie');
  await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  await g.ouvrirProfil(julie);
  await julie.page.click('#view-profile [data-action="other-family"]');
  await g.attendreVue(julie, 'view-join');
  await g.installer(julie, await g.tabletteAllumee({ commande: { email: 'julie@exemple.fr' } }), { nom: 'Papi Jean' });
  await g.fermerAccueil(julie);
  await g.ouvrirTuile(julie, 'photos');
  await choisir(julie, await g.photo({ texte: 'P' }), 'Pour Papi');
  await julie.page.goBack();
  await pause(600);
  await g.retourAccueil(julie);
  for (const nom of ['Mamie Emma', 'Papi Jean']) {
    await julie.page.click('#family-switch');
    await g.repondre(julie, nom);
    await julie.page.locator('#family-switch', { hasText: `Pour ${nom}` }).waitFor();
    await pause(1500);
    await g.fermerAppli(julie);
    await g.ouvrir(julie);
    await g.attendreVue(julie, 'view-home');
    await pause(2500);
  }
  await g.ouvrirTuile(julie, 'photos');
  await julie.page.click('.fab[data-add="photo"]');
  await julie.page.locator('#sheet-post').waitFor();
  assert.strictEqual(await julie.page.locator('#previews .preview').count(), 1, 'la photo de Papi est toujours là');
});
