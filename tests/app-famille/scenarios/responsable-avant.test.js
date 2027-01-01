// Celui qui a payé, avant l'arrivée de la tablette (31/12) : l'accueil d'attente ne laisse jamais place à l'accueil entier
// (« Appel vidéo », « Messages »), ni sur un réseau lent, ni quand il se coupe ; deux touchers rapides n'en font qu'un.
const test = require('node:test');
const assert = require('node:assert/strict');
const banc = require('../banc');
const g = require('../gestes');

banc.brancher();
const { s, acteurs } = banc;

test('attente de la tablette : réseau lent, réseau coupé, deux touchers, puis « La tablette est arrivée »', async () => {
  const email = 'julie@exemple.fr';
  await acteurs.commanderEtPayer({ email, nom: 'Julie Martin', proche: 'Mamie Jeanne' });
  await s.calme();
  const julie = await banc.telephone('Julie');
  const p = julie.page;
  await g.toucherLeLien(p, g.adresseDuLienMail((await g.codesEmail(email))[0]));
  await g.attendreVue(julie, 'view-moi', 30000);
  await g.remplirMoi(julie, { prenom: 'Julie' });
  await g.attendreVue(julie, 'view-home', 30000);
  const attente = () => p.waitForSelector('body.attente-tab #attente-tablette:not([hidden])', { timeout: 20000 });
  await attente();
  const fid = await p.evaluate(() => localStorage.getItem('papote.fid'));

  // Tout ce que montre l'accueil, image par image : l'accueil entier est noté s'il apparaît, même un instant.
  await p.addInitScript(() => {
    window.vus = [];
    let avant = '';
    setInterval(() => {
      const h = document.getElementById('view-home');
      const etat = !h || h.hidden ? '' : document.body.classList.contains('attente-tab') ? 'attente' : 'entier';
      if (etat && etat !== avant) window.vus.push(etat);
      avant = etat;
    }, 20);
  });
  const vus = () => p.evaluate(() => window.vus);

  // Réseau lent : chaque écoute de la base met 2,5 s.
  await s.db.doc(`families/${fid}`).update({ colis: { etape: 'en-route' } });
  let lent = 2500;
  await julie.context.route(/google\.firestore\.v1\.Firestore\/Listen\/channel/, async (r) => {
    if (lent) await new Promise((o) => { setTimeout(o, lent); });
    await r.fallback().catch(() => {});
  });
  await p.reload();
  await g.attendreVue(julie, 'view-home', 60000);
  await p.waitForTimeout(8000);
  assert.deepEqual(await vus(), ['attente'], 'réseau lent : l\'accueil entier est apparu');
  lent = 0;

  // Réseau coupé pendant que l'appli est ouverte, puis revenu.
  await julie.context.setOffline(true);
  await p.waitForTimeout(3000);
  assert.deepEqual(await vus(), ['attente'], 'réseau coupé : l\'accueil entier est apparu');
  await julie.context.setOffline(false);
  await p.waitForTimeout(1000);

  // Deux touchers rapides sur « Inviter la famille » : la page s'ouvre, « Partager le lien » n'est pas touché.
  await p.evaluate(() => { window.partages = 0; document.addEventListener('click', (e) => { if (e.target.closest?.('#view-home') === null) window.partages++; }); });
  const b = await p.locator('#attente-inviter').boundingBox();
  await p.mouse.click(b.x + b.width / 2, b.y + b.height / 2);
  await p.waitForTimeout(200);
  await p.mouse.click(b.x + b.width / 2, b.y + b.height / 2);
  await g.attendreVue(julie, 'view-invite');
  assert.equal(await p.evaluate(() => window.partages), 0, 'le 2e toucher a compté sur la page « Inviter »');
  await p.goBack();
  await attente();

  // Colis retiré : la phrase dit d'allumer la tablette. Puis elle entre dans la famille : l'accueil entier revient.
  await s.db.doc(`families/${fid}`).update({ colis: { etape: 'arrivee' } });
  await p.waitForFunction(() => /3\ssecondes sur le bouton d'allumage/.test(document.getElementById('attente-tablette').textContent), null, { timeout: 15000 });
  await s.db.doc(`families/${fid}/members/tab-jeanne`).set({ role: 'tablette', name: 'Mamie Jeanne', status: 'active', joinedAt: new Date() });
  await p.waitForSelector('body:not(.attente-tab) #view-home:not([hidden])', { timeout: 15000 });
  banc.tolerer(julie, /./);
});

// 3e passe (1er janvier).
async function entrer(email, options = {}, tel = {}) {
  await acteurs.commanderEtPayer({ email, nom: 'Julie Martin', ...options });
  await s.calme();
  const t = await banc.telephone('Julie', tel);
  await g.toucherLeLien(t.page, g.adresseDuLienMail((await g.codesEmail(email))[0]));
  await g.attendreVue(t, 'view-moi', 30000);
  await g.remplirMoi(t, { prenom: 'Julie' });
  await g.attendreVue(t, 'view-home', 30000);
  await s.calme();
  return { t, p: t.page, fid: await t.page.evaluate(() => localStorage.getItem('papote.fid')) };
}
const tuilesVues = (p) => p.evaluate(() => ['tile-call', 'btn-invite'].filter((id) => document.getElementById(id).offsetWidth)
  .concat([...document.querySelectorAll('#view-home [data-page="messages"], #view-home [data-page="agenda"]')].filter((e) => e.offsetWidth).map((e) => e.dataset.page)));

test('nom pas encore donné : sa carte seule, ni « Messages » ni « Appel vidéo » avant l\'arrivée', async () => {
  const { t, p } = await entrer('nom@exemple.fr', { proche: null });
  await p.locator('#nom-prepare').waitFor({ timeout: 15000 });
  await p.waitForSelector('body.attente-tab');
  assert.ok(await p.locator('#attente-tablette').isHidden());
  assert.deepEqual(await tuilesVues(p), []);
  await p.fill('#nom-prepare-input', 'Mamie Jeanne');
  await p.click('#nom-prepare-btn');
  await p.locator('#attente-tablette').waitFor();
  assert.ok(await p.locator('#nom-prepare').isHidden());
  banc.tolerer(t, /Could not reach/);
});

test('appli ouverte alors que le serveur ne répond pas : l\'attente, pas l\'accueil entier', async () => {
  const { t, p, fid } = await entrer('muet@exemple.fr', { proche: 'Mamie Jeanne' });
  await g.rechargerAccueil(t, 30000);
  await p.waitForTimeout(2000); // la copie du téléphone s'écrit
  await s.db.doc(`families/${fid}`).update({ colis: { etape: 'en-route' } });
  await p.waitForTimeout(1500); // la copie le sait aussi
  await t.context.route(/google\.firestore\.v1/, (r) => r.abort());
  const q = await t.context.newPage();
  await p.close();
  await q.goto(p.url());
  await q.waitForSelector('#view-home:not([hidden])', { timeout: 40000 });
  assert.ok(await q.locator('#attente-tablette').isVisible(), 'l\'accueil entier prend la place de l\'attente');
  assert.deepEqual(await tuilesVues(q), []);
  // Une copie peut dater d'avant l'arrivée : elle ne fait pas dire « en route » (05/12). Le serveur revenu, c'est dit.
  assert.doesNotMatch(await q.locator('#attente-tablette').innerText(), /en route/);
  await t.context.unroute(/google\.firestore\.v1/);
  await q.locator('#attente-titre', { hasText: 'en route' }).waitFor({ timeout: 40000 });
  t.page = q;
  banc.tolerer(t, /./);
});

test('commande annulée en route, tablette allumée quand même : jamais « La tablette est arrivée »', async () => {
  const { t, p, fid } = await entrer('annule@exemple.fr', { proche: 'Mamie Jeanne' });
  await p.locator('#attente-tablette').waitFor();
  await p.evaluate(() => {
    window.mots = [];
    new MutationObserver(() => window.mots.push(document.getElementById('toast').textContent)).observe(document.getElementById('toast'), { childList: true, characterData: true, subtree: true });
  });
  await s.db.doc(`families/${fid}`).update({ colis: { etape: 'en-route' }, 'abonnement.statut': 'resilie' });
  await p.waitForSelector('body:not(.attente-tab)', { timeout: 15000 });
  await s.db.doc(`families/${fid}/members/tab-jeanne`).set({ role: 'tablette', name: 'Mamie Jeanne', status: 'active', joinedAt: new Date() });
  await p.waitForTimeout(2500);
  assert.ok(!(await p.evaluate(() => window.mots)).some((m) => /arrivée/.test(m)));
  banc.tolerer(t, /./);
});
