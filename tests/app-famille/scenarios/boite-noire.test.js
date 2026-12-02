// La boîte noire de l'appli (web/js/boite-noire.js, nuit du 02/12) : ce qu'un proche ne peut pas raconter (« le
// bouton ne fait rien ») est noté pour l'admin. Trois cas : un bouton couvert par quelque chose d'invisible, un bouton
// touché sans que rien ne change, une erreur du programme. Et rien n'est noté quand tout va bien.

const test = require('node:test');
const assert = require('node:assert');
const banc = require('../banc');
const g = require('../gestes');

banc.brancher();

const notes = () => banc.appels.filter((a) => a.nom === 'incidentAppel' && /^appli-/.test(a.data?.raison || '')).map((a) => `${a.data.raison} : ${a.data.detail}`);
const attendreNote = async (motif) => {
  for (let i = 0; i < 80; i++) {
    const n = notes().find((x) => motif.test(x));
    if (n) return n;
    await new Promise((r) => setTimeout(r, 100));
  }
  assert.fail(`aucune note ${motif} (notes : ${JSON.stringify(notes())})`);
};

test('Boîte noire : un bouton couvert par une couche invisible, un bouton sans effet et une erreur du programme sont notés', async () => {
  const julie = await banc.telephone('Julie');
  await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  const p = julie.page;
  // 1. Parcours normal : ouvrir Photos, la feuille d'envoi, la refermer. Rien n'est noté.
  await g.ouvrirTuile(julie, 'photos');
  await p.click('.fab[data-add="photo"]');
  await p.locator('#sheet-post').waitFor({ state: 'visible' });
  await p.goBack();
  await p.locator('#sheet-post').waitFor({ state: 'hidden' });
  await p.waitForTimeout(2500);
  assert.deepStrictEqual(notes(), [], 'rien de noté quand tout va bien');
  // 2. Une couche invisible reste posée sur toute la page : le bouton « + » ne reçoit plus le toucher.
  await p.evaluate(() => {
    const c = Object.assign(document.createElement('div'), { id: 'couche-fantome' });
    c.style.cssText = 'position:fixed;inset:0;z-index:9999';
    document.body.append(c);
  });
  const fab = await p.locator('.fab[data-add="photo"]').boundingBox();
  await p.mouse.click(fab.x + fab.width / 2, fab.y + fab.height / 2);
  const couvert = await attendreNote(/^appli-toucher-couvert/);
  assert.match(couvert, /view-photos/, 'la page est notée');
  assert.match(couvert, /fab.*est couvert par div#couche-fantome/, 'le bouton et ce qui le couvre sont nommés');
  await p.evaluate(() => document.getElementById('couche-fantome').remove());
  // 3. Un bouton dont le toucher ne change rien à l'écran.
  await p.evaluate(() => {
    const b = Object.assign(document.createElement('button'), { id: 'bouton-muet', type: 'button', textContent: 'Muet' });
    b.style.cssText = 'position:fixed;top:80px;left:20px;z-index:9999';
    document.body.append(b);
  });
  await p.click('#bouton-muet');
  assert.match(await attendreNote(/^appli-toucher-sans-effet/), /button#bouton-muet « Muet »/);
  // 4. Une erreur du programme, invisible sur un téléphone.
  await p.evaluate(() => setTimeout(() => { throw new Error('panne inventée pour l\'essai'); }, 0));
  assert.match(await attendreNote(/^appli-erreur/), /panne inventée/);
  banc.tolererBoiteNoire(/couche-fantome|bouton-muet|panne inventée/);
  banc.tolerer(julie, /panne inventée/);
});
