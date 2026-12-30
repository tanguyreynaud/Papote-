// Essai du son (Réglages > Volumes de la tablette). Tanguy, 29/12 : « il y a un décalage […] ça met ça sonne alors que ce n'est
// même pas en même temps », « on respecte pas la règle de tout dans la popup », « il y a pas de stop c'est normal ? ».
// Puis : « on est dans une fenêtre qui ouvre une fenêtre ». « Volumes de la tablette » est UNE fenêtre : les trois barres,
// l'essai sur la ligne (« Faire sonner » devient « Arrêter ») et un seul « Enregistrer ».
// Et l'écoute des sonneries sur le téléphone, qui rappelle de monter le son.
// La tablette est simulée avec les droits du serveur : elle ne répond que quand le scénario le dit.

const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');
const banc = require('../banc');
const g = require('../gestes');

const { s } = banc;

banc.brancher();

const capture = async (t, nom) => {
  if (!process.env.CAPTURES) return;
  await t.page.waitForTimeout(500);
  await t.page.screenshot({ path: path.join(process.env.CAPTURES, `${nom}.png`) });
};
const ordres = async (fid) => (await g.liste(`families/${fid}/commands`)).filter((c) => c.type === 'son');
const plusDOrdre = (fid) => g.attendreBase(async () => (await ordres(fid)).length === 0, 'aucune demande gardée, pour aucun des comptes de la tablette');
const fenetre = (t) => t.page.locator('.dialog-back:not(.closing) .dialog-reglage');
const ligne = (t, quoi = 'sonnerie') => fenetre(t).locator('.setup-son-ligne', { has: t.page.locator(`[data-essai="${quoi}"]`) });
const dit = (t, texte, quoi) => ligne(t, quoi).locator('.volume-aide', { hasText: texte }).waitFor({ timeout: 20_000 });
const bouton = (t, quoi) => ligne(t, quoi).locator('.volume-essai');
// Une main laisse passer 0,6 s (un double appui n'arrête pas ce qu'il vient de lancer).
async function toucher(t, mot, quoi) {
  await t.page.waitForTimeout(650);
  assert.strictEqual(await bouton(t, quoi).innerText(), mot);
  await bouton(t, quoi).click();
}
async function ouvrir(t) {
  await t.page.click('#volume-card .setting-modify');
  await fenetre(t).waitFor();
}
// La page de la tablette répond avec SON compte, pas celui d'Android (le seul à écrire lastOnline).
async function ordre(fid) {
  const android = (await g.liste(`families/${fid}/members`)).filter((m) => m.role === 'tablette' && m.lastOnline).map((m) => m.id);
  return g.attendreBase(async () => { const l = (await ordres(fid)).filter((c) => c.state === 'pending'); return l.find((c) => !android.includes(c.target)) || l[0]; }, 'essai demandé');
}
const repondre = (fid, id, donnees) => s.db.doc(`families/${fid}/commands/${id}`).update(donnees);

async function famille() {
  const julie = await banc.telephone('Julie');
  const { fid, tab } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  const tabs = (await g.liste(`families/${fid}/members`)).filter((m) => m.role === 'tablette');
  await s.db.doc(`families/${fid}/members/${tabs[0].id}`).update({ lastOnline: s.Timestamp.now() });
  await g.ouvrirTuile(julie, 'settings');
  await julie.page.locator('#view-settings', { hasText: 'En ligne' }).first().waitFor();
  return { julie, fid, tab };
}

test('volumes : une seule fenêtre, « La tablette sonne » quand elle sonne vraiment, « Arrêter » à la même place, un seul « Enregistrer »', async () => {
  const { julie, fid } = await famille();
  await capture(julie, 'volumes-0-page');
  await ouvrir(julie);
  await capture(julie, 'volumes-1-ouverte');
  await julie.page.locator('#volume-sonnerie').fill('90');
  assert.strictEqual((await ordres(fid)).length, 0, 'glisser une barre ne fait rien sonner');
  const place = async () => { const b = await bouton(julie).boundingBox(); return [b.x, b.y, b.width].map(Math.round); };
  // La fenêtre a fini de s'ouvrir (elle glisse) : deux mesures pareilles de suite.
  let avant = await place();
  for (let i = 0; i < 20; i += 1) { await julie.page.waitForTimeout(150); const p = await place(); if (p.join() === avant.join()) break; avant = p; }
  await toucher(julie, 'Faire sonner');
  await dit(julie, 'On attend la tablette…');
  await bouton(julie).click(); // double appui : n'arrête pas
  await capture(julie, 'volumes-2-attente');
  let o = await ordre(fid);
  assert.deepStrictEqual([o.quoi, o.volume], ['sonnerie', 90]);
  await julie.page.waitForTimeout(2000);
  await dit(julie, 'On attend la tablette…'); // elle ne sonne pas encore : on ne le dit pas
  await repondre(fid, o.id, { state: 'running' });
  await dit(julie, 'La tablette sonne à 90 %.');
  assert.deepStrictEqual(await place(), avant, 'le bouton n\'a pas bougé');
  await capture(julie, 'volumes-3-sonne');
  await julie.page.waitForTimeout(4000);
  await dit(julie, 'La tablette sonne à 90 %.'); // tant qu'elle n'a pas dit que c'est fini
  await toucher(julie, 'Arrêter');
  await dit(julie, 'Arrêté. C\'était à 90 %.');
  await plusDOrdre(fid);
  await capture(julie, 'volumes-4-arrete');
  // On ajuste et on refait sonner, au même endroit.
  await julie.page.locator('#volume-sonnerie').fill('60');
  await dit(julie, 'Quand un proche appelle');
  await toucher(julie, 'Faire sonner');
  o = await ordre(fid);
  assert.strictEqual(o.volume, 60, 'le nouveau volume');
  await repondre(fid, o.id, { state: 'running' });
  await dit(julie, 'La tablette sonne à 60 %.');
  // Essayer une autre ligne arrête la première.
  await toucher(julie, 'Faire parler', 'voix');
  await dit(julie, 'Quand un proche appelle');
  await g.attendreBase(async () => { const l = await ordres(fid); return l.length > 0 && l.every((c) => c.quoi === 'voix'); }, 'un seul essai à la fois');
  o = await ordre(fid);
  assert.match(o.parle, /c'est Julie\. Vous m'entendez bien \?/);
  await repondre(fid, o.id, { state: 'running' });
  await dit(julie, 'La tablette parle à 80 %.', 'voix');
  await repondre(fid, o.id, { state: 'done', result: 'fini' });
  await dit(julie, 'Fini. C\'était à 80 %.', 'voix');
  await plusDOrdre(fid);
  assert.strictEqual(await julie.page.locator('.dialog-back:not(.closing)').count(), 1, 'jamais une fenêtre par-dessus');
  assert.strictEqual(await julie.page.locator('#toast').isVisible(), false, 'rien en bas de l\'écran');
  // Un toucher à côté ne ferme pas : le réglage n'est pas perdu.
  await julie.page.mouse.click(5, 5);
  await julie.page.waitForTimeout(400);
  assert.strictEqual(await fenetre(julie).count(), 1);
  // « Enregistrer » enregistre, ferme, et la page le montre.
  await fenetre(julie).locator('button', { hasText: 'Enregistrer' }).click();
  await fenetre(julie).waitFor({ state: 'detached' });
  await julie.page.locator('#volume-card.dit .reglage-etat', { hasText: 'Volumes enregistrés' }).waitFor();
  await capture(julie, 'volumes-5-enregistre');
  assert.strictEqual((await g.lire(`families/${fid}`)).volumeSonnerie, 60);
  await julie.page.locator('#volume-text', { hasText: 'Sonnerie 60 · Vidéos 80' }).waitFor();
  // Fermée sans enregistrer pendant le son : la tablette se tait, rien n'est enregistré.
  await ouvrir(julie);
  await julie.page.locator('#volume-appel').fill('40');
  await toucher(julie, 'Faire parler', 'appel');
  o = await ordre(fid);
  await repondre(fid, o.id, { state: 'running' });
  await dit(julie, 'La tablette parle à 40 %.', 'appel');
  await fenetre(julie).locator('.dialog-croix').click(); // un volume changé : la même fenêtre demande d'abord
  await fenetre(julie).locator('.quitter-mot').waitFor();
  await julie.page.waitForTimeout(600);
  await fenetre(julie).locator('button', { hasText: 'Ne pas enregistrer' }).click();
  await plusDOrdre(fid);
  assert.notStrictEqual((await g.lire(`families/${fid}`)).volumeAppel, 40);
  await ouvrir(julie);
  assert.notStrictEqual(await julie.page.inputValue('#volume-appel'), '40');
});

test('essai du son : tablette occupée, trop tard, appel, muette, hors ligne, téléphone sans réseau ; tablette pas encore à jour', async () => {
  const { julie, fid } = await famille();
  await ouvrir(julie);
  for (const [reponse, mot] of [
    [{ state: 'failed', result: 'occupee' }, 'La tablette est en appel.'], [{ state: 'failed', result: 'ancienne' }, 'Demande arrivée trop tard.'],
    [{ state: 'failed', result: 'son' }, 'Le son n\'a pas pu être joué.'], [{ state: 'done', result: 'appel' }, 'Essai arrêté : un appel arrive'],
  ]) {
    await toucher(julie, 'Faire sonner');
    const o = await ordre(fid);
    await repondre(fid, o.id, reponse);
    await dit(julie, mot);
    await plusDOrdre(fid);
  }
  // Tablette d'avant : « fait » sans détail, quand elle commence. Le bouton est grisé, elle ne sait pas se taire.
  await toucher(julie, 'Faire sonner');
  const o = await ordre(fid);
  await repondre(fid, o.id, { state: 'done' });
  await dit(julie, 'La tablette sonne à');
  assert.strictEqual(await bouton(julie).isDisabled(), true);
  await dit(julie, 'Fini.');
  assert.strictEqual(await bouton(julie).isDisabled(), false);
  await toucher(julie, 'Faire sonner');
  await ordre(fid);
  await dit(julie, 'La tablette ne répond pas.');
  await capture(julie, 'volumes-6-ne-repond-pas');
  await plusDOrdre(fid); // elle ne sonnera pas plus tard, à l'improviste
  // Hors ligne : dit tout de suite, rien de demandé.
  for (const m of (await g.liste(`families/${fid}/members`)).filter((x) => x.role === 'tablette')) await s.db.doc(`families/${fid}/members/${m.id}`).update({ lastOnline: s.FieldValue.delete() });
  await julie.page.locator('#tablette-etat', { hasText: 'Hors ligne' }).waitFor({ state: 'attached' });
  await toucher(julie, 'Faire sonner');
  await dit(julie, 'La tablette est hors ligne.');
  assert.strictEqual((await ordres(fid)).length, 0);
  await julie.page.context().setOffline(true);
  await toucher(julie, 'Faire sonner');
  await dit(julie, 'Pas de réseau sur ce téléphone.');
  // « Enregistrer » sans réseau : dit dans la même fenêtre, le réglage est toujours là.
  await julie.page.locator('#volume-sonnerie').fill('45');
  await fenetre(julie).locator('button', { hasText: 'Enregistrer' }).click();
  await fenetre(julie).locator('p', { hasText: 'Pas enregistré. Vérifiez la connexion' }).waitFor();
  assert.strictEqual(await julie.page.inputValue('#volume-sonnerie'), '45');
  await julie.page.context().setOffline(false);
});

test('réglages du son : la réponse de la tablette s\'écrit sur la ligne du réglage ; écouter une sonnerie rappelle de monter le son du téléphone', async () => {
  const { julie, fid } = await famille();
  const tabs = (await g.liste(`families/${fid}/members`)).filter((m) => m.role === 'tablette');
  const prend = () => Promise.all(tabs.map((m) => s.db.doc(`families/${fid}/members/${m.id}`).update({ reglagesVus: s.FieldValue.serverTimestamp(), lastOnline: s.FieldValue.serverTimestamp() })));
  await prend();
  await julie.page.waitForTimeout(600);
  await julie.page.click('#sons-card .setting-modify');
  const son = julie.page.locator('#sons-appel .son-ligne').nth(1);
  const mot = son.getByText('Vous n\'entendez rien ? Montez le son de votre téléphone.');
  assert.strictEqual(await mot.count(), 0, 'seulement pendant l\'écoute');
  await son.locator('.son-essai').click();
  await mot.waitFor();
  await capture(julie, 'sonnerie-1-ecoute');
  await son.locator('.son-essai').click();
  await mot.waitFor({ state: 'detached' });
  await son.locator('label').click();
  await julie.page.click('[data-reglage="sons-card"] button[type=submit]');
  await julie.page.locator('#sons-card > .reglage-etat.attente', { hasText: 'La tablette applique le réglage…' }).waitFor();
  await capture(julie, 'sonnerie-2-applique');
  await prend();
  await julie.page.locator('#sons-card > .reglage-etat:not(.attente)', { hasText: 'C\'est fait : la tablette a pris le réglage.' }).waitFor();
  await capture(julie, 'sonnerie-3-fait');
  assert.strictEqual(await julie.page.locator('#toast').isVisible(), false, 'rien en bas de l\'écran');
  await julie.page.locator('#sons-value', { hasText: 'Téléphone d\'autrefois' }).waitFor({ timeout: 8000 }); // la valeur revient
  await julie.page.click('#opt-lecture-ligne .toggle-text');
  await g.texteFenetre(julie);
  await julie.page.waitForTimeout(600);
  await g.repondre(julie, 'Couper');
  await g.faitBref(julie, 'Lecture à voix haute coupée');
});
