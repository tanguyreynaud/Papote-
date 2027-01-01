// Tablette débranchée (Tanguy, 08/12, essai réel) : « Vérifier la tablette » et le Wi-Fi tournaient sans fin,
// « Redémarrer » semblait marcher alors que la tablette n'était pas connectée. Maintenant :
// - le bouton touché tourne tant qu'on attend la tablette ;
// - 15 s au plus, puis une fenêtre calme (Tanguy, 14/12 : « une popup à chaque fois »), le bouton garde son nom ;
// - tant qu'elle ne répond pas, on ne propose ni « Redémarrer » ni le changement de Wi-Fi ;
// - un redémarrage resté sans réponse est retiré (il ne partira pas plus tard) ;
// - « Obtenir le journal » n'est jamais montré à un responsable.
// La tablette est simulée avec les droits du serveur : ici, elle ne répond que quand le scénario le dit.

const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');
const banc = require('../banc');
const g = require('../gestes');

const { s } = banc;

banc.brancher();

const capture = async (t, nom) => {
  if (!process.env.CAPTURES) return;
  await t.page.waitForTimeout(400);
  await t.page.screenshot({ path: path.join(process.env.CAPTURES, `${nom}.png`) });
};
const ficheTablette = async (fid) => (await g.liste(`families/${fid}/members`)).find((m) => m.role === 'tablette');
const ordres = async (fid, type) => (await g.liste(`families/${fid}/commands`)).filter((c) => c.type === type);
const ordre = (fid, type) => g.attendreBase(async () => (await ordres(fid, type)).find((c) => c.state === 'pending'), `ordre ${type}`);
const verifier = (t) => t.page.locator('#remote-card [data-cmd="status"]');
const redemarrer = (t) => t.page.locator('#remote-card [data-cmd="restart"]');

async function ouvrirDepanner(t) {
  await g.ouvrirTuile(t, 'settings');
  await t.page.locator('#remote-card').waitFor({ state: 'visible' });
  await t.page.click('#remote-card summary');
  await verifier(t).waitFor({ state: 'visible' });
}

test('Tablette débranchée mais vue il y a un instant : le bouton tourne, 15 s, une fenêtre calme, plus de « Redémarrer » ni de Wi-Fi', async () => {
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  const tab = await ficheTablette(fid);
  await s.db.doc(`families/${fid}/members/${tab.id}`).update({ lastOnline: s.Timestamp.now(), wifi: { ssid: 'Livebox-Emma' } });
  await ouvrirDepanner(julie);
  // Vue à l'instant : tout est proposé.
  await redemarrer(julie).waitFor({ state: 'visible' });
  await julie.page.locator('#wifi-modify').waitFor({ state: 'visible' });
  // Un responsable ne voit jamais « Obtenir le journal ».
  assert.ok(await julie.page.locator('#btn-logs').isHidden(), 'journal caché pour un responsable');
  await capture(julie, '1-tablette-vue');

  // 1. « Vérifier la tablette » : le bouton tourne, un mot dit qu'on attend.
  const debut = Date.now();
  await verifier(julie).click();
  await julie.page.locator('#remote-card [data-cmd="status"][data-retour]').waitFor();
  // Rien d'écrit sous les boutons pendant l'attente (Tanguy, 14/12) : la roue suffit.
  assert.ok(await julie.page.locator('#remote-result-box').isHidden(), 'rien sous les boutons');
  await capture(julie, '2-verifier-en-attente');
  const premier = await ordre(fid, 'status');
  // 15 s au plus : une fenêtre calme.
  await julie.page.locator('#remote-tablet', { hasText: 'La tablette ne répond pas pour le moment.' }).waitFor({ timeout: 20_000 });
  const duree = Date.now() - debut;
  assert.ok(duree >= 14_000 && duree < 19_000, `réponse attendue 15 s (${duree} ms)`);
  // Une fenêtre le dit (Tanguy, 14/12 : « une popup à chaque fois ») ; le bouton garde son nom.
  const fen = julie.page.locator('.dialog-etat-tablette');
  await fen.locator('.dialog-title', { hasText: 'La tablette ne répond pas' }).waitFor();
  assert.match(await fen.innerText(), /Vérifiez sur place qu'elle est allumée et branchée\./);
  assert.deepStrictEqual(await fen.locator('.dialog-buttons button').allInnerTexts(), ['OK']);
  await capture(julie, '3-ne-repond-pas-fenetre');
  await fen.locator('button', { hasText: 'OK' }).click();
  await fen.waitFor({ state: 'detached' });
  assert.strictEqual(await verifier(julie).innerText(), 'Vérifier la tablette');
  assert.ok(!(await verifier(julie).getAttribute('data-retour')), 'la roue s\'arrête');
  assert.ok(await julie.page.locator('#remote-result-box').isHidden(), 'rien sous les boutons');
  const couleur = await julie.page.locator('#remote-tablet').evaluate((e) => getComputedStyle(e).color);
  const [r, v] = couleur.match(/\d+/g).map(Number);
  assert.ok(!(r > 150 && v < 100), `texte pas rouge (${couleur})`);
  // Ce qui n'a pas de sens sans la tablette n'est plus proposé.
  assert.ok(await redemarrer(julie).isHidden(), '« Redémarrer » retiré');
  assert.ok(await julie.page.locator('#wifi-modify').isHidden(), 'Wi-Fi : plus de « Modifier »');
  assert.doesNotMatch(await julie.page.locator('#wifi-current').innerText(), /se règle/); // « Aucun » ou le dernier réseau connu (Tanguy 19/12)
  assert.match(await julie.page.locator('#remote-tablet').innerText(), /La tablette ne répond pas pour le moment\.\s+Vérifiez sur place qu'elle est allumée et branchée\./);
  assert.strictEqual(await julie.page.locator('#tablette-etat').innerText(), 'Ne répond pas pour le moment');
  await capture(julie, '3-ne-repond-pas');

  // 2. On retouche « Vérifier » : même attente ; l'ancienne demande est retirée, une seule reste.
  await verifier(julie).click();
  await julie.page.locator('#remote-card [data-cmd="status"][data-retour]').waitFor();
  await g.attendreBase(async () => !(await ordres(fid, 'status')).some((c) => c.id === premier.id), 'première demande retirée');
  const second = await ordre(fid, 'status');
  await fen.locator('.dialog-title', { hasText: 'La tablette ne répond pas' }).waitFor({ timeout: 20_000 });
  await fen.locator('button', { hasText: 'OK' }).click();
  await fen.waitFor({ state: 'detached' });

  // 3. La tablette, lente, répond juste après les 15 s : sa réponse s'affiche, tout revient.
  await s.db.doc(`families/${fid}/commands/${second.id}`).update({ state: 'done', result: 'Wifi « Maison », internet OK, carte SIM présente (réseau 4G, Orange LTE bande 20 -97 dBm). Batterie 87 % (en charge). Version 2.99.135, canal normal.', doneAt: s.FieldValue.serverTimestamp() });
  // Sa réponse arrive en mots de tous les jours, dans une fenêtre (Tanguy, 11/12) : ni bande, ni dBm, ni canal.
  const etat = julie.page.locator('.dialog-etat-tablette');
  await etat.locator('.dialog-title', { hasText: 'La tablette va bien' }).waitFor();
  const lu = await etat.innerText();
  assert.match(lu, /« Maison »/);
  assert.match(lu, /87 %, en charge/);
  assert.doesNotMatch(lu, /dBm|bande|canal|internet OK/);
  await etat.locator('button', { hasText: 'OK' }).click();
  await etat.waitFor({ state: 'detached' });
  assert.strictEqual(await verifier(julie).innerText(), 'Vérifier la tablette');
  await redemarrer(julie).waitFor({ state: 'visible' });
  await julie.page.locator('#wifi-modify').waitFor({ state: 'visible' });
  await g.attendreBase(async () => (await ordres(fid, 'status')).length === 0, 'plus aucune demande gardée');
  await capture(julie, '4-elle-repond');

  // 4. « Redémarrer » sur une tablette qui vient d'être débranchée : confirmé, le bouton tourne, 15 s, puis on dit
  // qu'elle n'a pas redémarré, et la demande est retirée (elle ne redémarrera pas plus tard, à l'improviste).
  await redemarrer(julie).click();
  assert.match(await g.texteFenetre(julie), /Redémarrer la tablette de .+ \? Elle s'éteint et se rallume toute seule : Papote revient en une à quatre minutes\./);
  await g.repondre(julie, 'Redémarrer');
  const restart = await ordre(fid, 'restart');
  const rep = julie.page.locator('.dialog-back:not(.closing) .dialog'); // la même fenêtre, de la question à la réponse (29/12)
  await rep.locator('button.tourne').waitFor();
  await rep.locator('.dialog-title', { hasText: 'La tablette n\'a pas redémarré' }).waitFor({ timeout: 20_000 });
  await g.attendreBase(async () => !(await ordres(fid, 'restart')).some((c) => c.id === restart.id), 'redémarrage retiré');
  assert.ok(await redemarrer(julie).isHidden(), '« Redémarrer » retiré de nouveau');
  await capture(julie, '5-pas-redemarre');
  await g.repondre(julie, 'Fermer');
  assert.strictEqual(await verifier(julie).innerText(), 'Vérifier la tablette');
});

test('Tablette hors ligne depuis des heures : « pas connectée » dit clairement, seulement « Vérifier la tablette »', async () => {
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  const tab = await ficheTablette(fid);
  // 4 h : au-delà de la tolérance de nuit (3 h, silence.js), quelle que soit l'heure du banc.
  const ilYa4h = s.Timestamp.fromMillis(Date.now() - 4 * 3600_000);
  await s.db.doc(`families/${fid}/members/${tab.id}`).update({ lastOnline: ilYa4h, lastActive: ilYa4h, wifi: { ssid: 'Livebox-Emma' } });
  await ouvrirDepanner(julie);
  assert.match(await julie.page.locator('#remote-tablet').innerText(), /La tablette n'est pas connectée\.\s+Vue il y a 4 h\. Vérifiez sur place qu'elle est allumée et branchée\./);
  assert.ok(await redemarrer(julie).isHidden(), 'pas de « Redémarrer »');
  assert.ok(await julie.page.locator('#wifi-modify').isHidden(), 'pas de changement de Wi-Fi');
  assert.strictEqual(await julie.page.locator('#remote-resume').innerText(), 'Vérifier');
  assert.ok(await julie.page.locator('#btn-logs').isHidden());
  // Plus de promesse « ces actions partiront à son retour ».
  assert.doesNotMatch(await julie.page.locator('#remote-card').innerText(), /partiront|à son retour/);
  await capture(julie, '6-pas-connectee');
  // « Vérifier » reste possible (elle est peut-être revenue) : même attente, même mot.
  await verifier(julie).click();
  await julie.page.locator('#remote-card [data-cmd="status"][data-retour]').waitFor();
  const fen = julie.page.locator('.dialog-etat-tablette');
  await fen.locator('.dialog-title', { hasText: 'La tablette ne répond pas' }).waitFor({ timeout: 20_000 });
  await fen.locator('button', { hasText: 'OK' }).click();
  assert.strictEqual(await verifier(julie).innerText(), 'Vérifier la tablette');
  // Elle revient (rebranchée) : son signe de vie suffit à tout reproposer.
  await s.db.doc(`families/${fid}/members/${tab.id}`).update({ lastOnline: s.Timestamp.fromMillis(Date.now() + 2000) });
  await redemarrer(julie).waitFor({ state: 'visible' });
  await julie.page.locator('#wifi-modify').waitFor({ state: 'visible' });
});

test('Wi-Fi, tablette débranchée : la recherche tourne 15 s au plus, une fenêtre avec « Réessayer », le mot de passe ne part pas dans le vide', async () => {
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  const tab = await ficheTablette(fid);
  await s.db.doc(`families/${fid}/members/${tab.id}`).update({ lastOnline: s.Timestamp.now(), wifi: { ssid: 'Livebox-Emma' } });
  await g.ouvrirTuile(julie, 'settings');
  await julie.page.locator('#wifi-current', { hasText: 'Livebox-Emma' }).waitFor();
  const debut = Date.now();
  await julie.page.click('#wifi-modify');
  await julie.page.locator('#wifi-scan-info .spinner-inline').waitFor();
  await capture(julie, '7-wifi-cherche');
  const scan = await ordre(fid, 'wifiScan');
  // Une fenêtre (Tanguy, 14/12 : « une popup à chaque fois ») : « Fermer » et « Réessayer », rien d'écrit dans la feuille.
  const fen = julie.page.locator('.dialog-etat-tablette');
  await fen.locator('.dialog-title', { hasText: 'La tablette ne répond pas' }).waitFor({ timeout: 20_000 });
  const duree = Date.now() - debut;
  assert.ok(duree >= 14_000 && duree < 19_000, `recherche arrêtée à 15 s (${duree} ms)`);
  assert.match(await fen.innerText(), /Vérifiez sur place qu'elle est allumée et branchée\./);
  assert.deepStrictEqual(await fen.locator('.dialog-buttons button').allInnerTexts(), ['Fermer', 'Réessayer']);
  assert.strictEqual((await julie.page.locator('#wifi-scan-info').innerText()).trim(), '');
  assert.strictEqual(await julie.page.locator('#btn-wifi-scan').innerText(), 'Chercher à nouveau');
  await capture(julie, '8-wifi-ne-repond-pas');

  // « Réessayer » : la tablette, rebranchée, répond ; on choisit un réseau, elle est débranchée de nouveau.
  await fen.locator('button', { hasText: 'Réessayer' }).click();
  await fen.waitFor({ state: 'detached' });
  await julie.page.locator('#wifi-scan-info .spinner-inline').waitFor();
  await g.attendreBase(async () => !(await ordres(fid, 'wifiScan')).some((c) => c.id === scan.id), 'première recherche retirée');
  const scan2 = await ordre(fid, 'wifiScan');
  await s.db.doc(`families/${fid}/commands/${scan2.id}`).update({
    state: 'done', doneAt: s.Timestamp.now(), reseaux: [{ ssid: 'Freebox-Jardin', security: 'wpa2', signal: 3 }],
  });
  const ligne = julie.page.locator('#wifi-list .wifi-item', { hasText: 'Freebox-Jardin' });
  await ligne.locator('.wifi-choice').click();
  await ligne.locator('input.mdp-wifi').fill('bon-mot-de-passe');
  await ligne.locator('button[type=submit]').click();
  const cmd = await ordre(fid, 'wifi');
  await ligne.locator('.wifi-statut .spinner-inline').waitFor();
  await ligne.locator('.wifi-statut strong', { hasText: 'La tablette ne répond pas' }).waitFor({ timeout: 20_000 });
  assert.match(await ligne.locator('.wifi-statut').innerText(), /Rien n'a changé\. Vérifiez sur place qu'elle est allumée et branchée\./);
  assert.ok(await ligne.locator('button[type=submit]').isEnabled(), 'on peut réessayer');
  assert.strictEqual(await ligne.locator('input.mdp-wifi').inputValue(), 'bon-mot-de-passe', 'pas à retaper pour réessayer');
  // L'ordre et le mot de passe sont retirés : la tablette ne changera pas de réseau plus tard.
  await g.attendreBase(async () => !(await s.db.doc(`families/${fid}/commands/${cmd.id}`).get()).exists, 'ordre retiré');
  await g.attendreBase(async () => !(await s.db.doc(`families/${fid}/commands/${cmd.id}/secret/wifi`).get()).exists, 'mot de passe retiré');
  await julie.page.click('#wifi-close');
  await julie.page.locator('#sheet-wifi').waitFor({ state: 'hidden' });
  assert.ok(await julie.page.locator('#wifi-modify').isHidden(), 'Wi-Fi : plus de « Modifier » tant qu\'elle ne répond pas');
});

test('Wi-Fi, recherche sans réponse : « Fermer » referme aussi la feuille, on revient sur Réglages', async () => {
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  const tab = await ficheTablette(fid);
  await s.db.doc(`families/${fid}/members/${tab.id}`).update({ lastOnline: s.Timestamp.now(), wifi: { ssid: 'Livebox-Emma' } });
  await g.ouvrirTuile(julie, 'settings');
  await julie.page.click('#wifi-modify');
  const scan = await ordre(fid, 'wifiScan');
  await s.db.doc(`families/${fid}/commands/${scan.id}`).update({ state: 'failed', result: 'Aucun réseau wifi trouvé autour de la tablette.', doneAt: s.Timestamp.now() });
  const fen = julie.page.locator('.dialog-etat-tablette');
  await fen.locator('.dialog-title', { hasText: 'La tablette n\'a pas pu chercher les réseaux' }).waitFor();
  await fen.locator('button', { hasText: 'Fermer' }).click();
  await julie.page.locator('#sheet-wifi').waitFor({ state: 'hidden' });
});

test('Barre du bas : Accueil, Photos, Aide, et Réglages tout à droite', async () => {
  const julie = await banc.telephone('Julie');
  await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  assert.deepStrictEqual(await julie.page.locator('#nav .nav-item').allInnerTexts(), ['Accueil', 'Photos', 'Aide', 'Réglages']);
  const places = await julie.page.locator('#nav .nav-item').evaluateAll((l) => l.map((b) => Math.round(b.getBoundingClientRect().left)));
  assert.deepStrictEqual([...places].sort((a, b) => a - b), places, 'dans cet ordre à l\'écran');
  await capture(julie, '9-barre-du-bas');
});
