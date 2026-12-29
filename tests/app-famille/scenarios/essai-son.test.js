// « Sur la tablette » (Réglages > Volumes). Tanguy, 29/12 : « il y a un décalage […] ça met ça sonne alors que ce n'est
// même pas en même temps », « on respecte pas la règle de tout dans la popup », « il y a pas de stop c'est normal ? ».
// Une seule fenêtre, qui dit « La tablette sonne » quand la tablette répond qu'on l'entend, avec « Arrêter ».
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
const fenetre = (t) => t.page.locator('.dialog-back:not(.closing) .dialog-camera');
const titre = (t, texte) => fenetre(t).locator('.dialog-title', { hasText: texte }).waitFor({ timeout: 20_000 });
const essai = (t, quoi = 'sonnerie') => t.page.locator(`#volume-card .volume-essai[data-essai="${quoi}"]`).click();
// Une main laisse passer 0,6 s (la fenêtre ignore le double appui).
async function toucher(t, libelle) {
  const b = fenetre(t).locator('button', { hasText: libelle }).first();
  await b.waitFor();
  await t.page.waitForTimeout(600);
  await b.click();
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

test('essai du son : la fenêtre dit « La tablette sonne » quand elle sonne vraiment, « Arrêter » la fait taire, tout reste dans la fenêtre', async () => {
  const { julie, fid } = await famille();
  await julie.page.click('#volume-card .setting-modify');
  await julie.page.locator('#volume-sonnerie').fill('90');
  await capture(julie, 'essai-1-volumes');
  await essai(julie);
  await titre(julie, 'Faire sonner la tablette ?');
  assert.match(await g.texteFenetre(julie), /La tablette de Mamie Emma va sonner chez elle, au volume choisi : 90 %\./);
  assert.strictEqual((await ordres(fid)).length, 0, 'rien de demandé avant');
  await capture(julie, 'essai-2-question');
  await toucher(julie, 'Faire sonner');
  await titre(julie, 'On attend la tablette…');
  await capture(julie, 'essai-3-attente');
  let o = await ordre(fid);
  assert.deepStrictEqual([o.quoi, o.volume], ['sonnerie', 90]);
  await julie.page.waitForTimeout(3000);
  assert.doesNotMatch(await g.texteFenetre(julie), /sonne$|La tablette sonne/m, 'elle ne sonne pas encore : on ne le dit pas');
  await repondre(fid, o.id, { state: 'running' });
  await titre(julie, 'La tablette sonne');
  assert.strictEqual(await fenetre(julie).evaluate((e) => (e.closest('.joue') || e).classList.contains('joue')), true);
  await capture(julie, 'essai-4-sonne');
  await julie.page.waitForTimeout(4000);
  await titre(julie, 'La tablette sonne'); // tant qu'elle n'a pas dit que c'est fini
  await toucher(julie, 'Arrêter');
  await titre(julie, 'C\'est bon, le volume ?');
  assert.match(await g.texteFenetre(julie), /Son arrêté\. Il était à 90 %\./);
  await capture(julie, 'essai-5-arrete');
  await plusDOrdre(fid);
  assert.strictEqual(await fenetre(julie).locator('input[type=range]').isVisible(), false, 'la barre seulement après « Non »');
  // « Non » : on ajuste ici même ; la barre de la ligne derrière suit.
  await toucher(julie, 'Non');
  await titre(julie, 'Réglez le volume');
  assert.strictEqual(await fenetre(julie).locator('input[type=range]').inputValue(), '90');
  await fenetre(julie).locator('input[type=range]').fill('60');
  await fenetre(julie).locator('.setup-son-val', { hasText: '60 %' }).waitFor();
  assert.strictEqual(await julie.page.inputValue('#volume-sonnerie'), '60');
  assert.strictEqual(await julie.page.locator('#volume-sonnerie-val').innerText(), '60 %');
  await capture(julie, 'essai-5b-regle');
  await toucher(julie, 'Faire sonner à nouveau');
  o = await ordre(fid);
  assert.strictEqual(o.volume, 60, 'le nouveau volume');
  assert.strictEqual(await fenetre(julie).locator('input[type=range]').isVisible(), false, 'pas de barre pendant le son');
  await repondre(fid, o.id, { state: 'running' });
  await titre(julie, 'La tablette sonne');
  await repondre(fid, o.id, { state: 'done', result: 'fini' });
  await titre(julie, 'C\'est bon, le volume ?');
  await capture(julie, 'essai-6-fini');
  await plusDOrdre(fid);
  assert.strictEqual(await julie.page.locator('#toast').isVisible(), false, 'rien en bas de l\'écran');
  // « Oui » : enregistré tout de suite, dit sur sa ligne ; les autres barres attendent toujours « Enregistrer ».
  await julie.page.locator('#volume').fill('35');
  await toucher(julie, 'Oui');
  await fenetre(julie).waitFor({ state: 'detached' }); // elle se ferme, sans une fenêtre de plus
  await julie.page.locator('#form-volume .volume-aide', { hasText: 'Enregistré : 60 %.' }).waitFor();
  await capture(julie, 'essai-6b-enregistre');
  const fam = await g.lire(`families/${fid}`);
  assert.strictEqual(fam.volumeSonnerie, 60);
  assert.notStrictEqual(fam.volume, 35);
  await julie.page.locator('#form-volume .volume-aide', { hasText: 'Quand la tablette sonne pour un appel' }).waitFor();
  assert.strictEqual(await julie.page.locator('#volume-card .volume-essai[data-essai="sonnerie"]').innerText(), 'Sur la tablette');
  // Fermée par sa croix pendant le son : la tablette se tait aussi.
  await essai(julie, 'voix');
  await toucher(julie, 'Faire parler');
  o = await ordre(fid);
  assert.match(o.parle, /c'est Julie\. Vous m'entendez bien \?/);
  await repondre(fid, o.id, { state: 'running' });
  await titre(julie, 'La tablette parle');
  await julie.page.waitForTimeout(600);
  await fenetre(julie).locator('.dialog-croix').click();
  await plusDOrdre(fid);
  // Quitter : la barre des vidéos, pas enregistrée, est signalée ; une fois remise, plus rien à enregistrer.
  await fenetre(julie).waitFor({ state: 'detached' });
  await julie.page.locator('#nav [data-tab="home"], #nav .nav-item').first().click();
  assert.match(await g.texteFenetre(julie), /Enregistrer vos changements/);
  await julie.page.waitForTimeout(600);
  await julie.page.locator('.dialog-back:not(.closing) .dialog-croix').click();
  await julie.page.locator('#volume').fill('80');
  await julie.page.waitForTimeout(600);
  await julie.page.locator('#nav [data-tab="home"], #nav .nav-item').first().click();
  await g.attendreVue(julie, 'view-home');
});

test('essai du son : tablette occupée, trop tard, appel, muette, hors ligne, téléphone sans réseau ; tablette pas encore à jour', async () => {
  const { julie, fid } = await famille();
  await julie.page.click('#volume-card .setting-modify');
  await essai(julie);
  await toucher(julie, 'Faire sonner');
  for (const [reponse, mot] of [
    [{ state: 'failed', result: 'occupee' }, 'La tablette est occupée'], [{ state: 'failed', result: 'ancienne' }, 'La demande est arrivée trop tard'],
    [{ state: 'failed', result: 'son' }, 'Le son n\'a pas pu être joué'], [{ state: 'done', result: 'appel' }, 'Essai arrêté'],
  ]) {
    const o = await ordre(fid);
    await repondre(fid, o.id, reponse);
    await titre(julie, mot);
    await plusDOrdre(fid);
    await toucher(julie, 'Réessayer');
  }
  // Tablette d'avant : « fait » sans détail, quand elle commence. Pas d'« Arrêter », elle ne sait pas se taire.
  const o = await ordre(fid);
  await repondre(fid, o.id, { state: 'done' });
  await titre(julie, 'La tablette sonne');
  assert.strictEqual(await fenetre(julie).locator('button', { hasText: 'Arrêter' }).count(), 0);
  await titre(julie, 'C\'est bon, le volume ?');
  await toucher(julie, 'Non');
  await toucher(julie, 'Faire sonner à nouveau');
  await ordre(fid);
  await titre(julie, 'La tablette ne répond pas');
  await capture(julie, 'essai-7-ne-repond-pas');
  await plusDOrdre(fid); // elle ne sonnera pas plus tard, à l'improviste
  // Hors ligne : dit tout de suite, rien de demandé.
  for (const m of (await g.liste(`families/${fid}/members`)).filter((x) => x.role === 'tablette')) await s.db.doc(`families/${fid}/members/${m.id}`).update({ lastOnline: s.FieldValue.delete() });
  await julie.page.locator('#tablette-etat', { hasText: 'Hors ligne' }).waitFor({ state: 'attached' });
  await toucher(julie, 'Réessayer');
  await titre(julie, 'La tablette est hors ligne');
  assert.strictEqual((await ordres(fid)).length, 0);
  await julie.page.context().setOffline(true);
  await toucher(julie, 'Réessayer');
  await titre(julie, 'Pas de réseau sur ce téléphone');
  await julie.page.context().setOffline(false);
});

test('réglages du son : la réponse de la tablette s\'écrit sur la ligne du réglage ; écouter une sonnerie rappelle de monter le son du téléphone', async () => {
  const { julie, fid } = await famille();
  const tabs = (await g.liste(`families/${fid}/members`)).filter((m) => m.role === 'tablette');
  const prend = () => Promise.all(tabs.map((m) => s.db.doc(`families/${fid}/members/${m.id}`).update({ reglagesVus: s.FieldValue.serverTimestamp(), lastOnline: s.FieldValue.serverTimestamp() })));
  await prend();
  await julie.page.waitForTimeout(600);
  await julie.page.click('#sons-card .setting-modify');
  const ligne = julie.page.locator('#sons-appel .son-ligne').nth(1);
  const mot = ligne.getByText('Vous n\'entendez rien ? Montez le son de votre téléphone.');
  assert.strictEqual(await mot.count(), 0, 'seulement pendant l\'écoute');
  await ligne.locator('.son-essai').click();
  await mot.waitFor();
  await capture(julie, 'sonnerie-1-ecoute');
  await ligne.locator('.son-essai').click();
  await mot.waitFor({ state: 'detached' });
  await ligne.locator('label').click();
  await julie.page.click('#sons-card .setting-edit button[type=submit]');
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
  await julie.page.locator('#opt-lecture-ligne .reglage-etat', { hasText: 'La tablette applique le réglage…' }).waitFor();
  await capture(julie, 'lecture-applique');
  await prend();
  await julie.page.locator('#opt-lecture-ligne .reglage-etat', { hasText: 'C\'est fait' }).waitFor();
});
