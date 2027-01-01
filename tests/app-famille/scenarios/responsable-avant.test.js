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

// 4e passe (1er janvier, soir) : la réponse d'une annulation perdue, et deux familles qui attendent leur tablette.
test('« Annuler ma commande », réponse perdue en route : « pas confirmée », puis « Commande annulée », jamais « délai dépassé »', async () => {
  const { t, p, fid } = await entrer('perdue@exemple.fr', { proche: 'Mamie Jeanne' });
  await g.ouvrirProfil(t);
  await p.click('#btn-abo-page');
  await p.locator('#btn-retracter').waitFor();
  // La demande arrive au serveur, sa réponse non ; le réseau ne revient qu'au deuxième essai.
  let coupe = true;
  await t.context.route(/\/(retracter|finDeContrat)$/, async (r) => {
    if (!coupe || r.request().method() === 'OPTIONS') { await r.fallback(); return; }
    if (/retracter$/.test(r.request().url())) await r.fetch().catch(() => {});
    await r.abort();
  });
  await p.click('#btn-retracter');
  const fenetre = p.locator('.dialog-back:not(.closing) .dialog');
  await p.waitForTimeout(600);
  await fenetre.locator('button', { hasText: 'Annuler ma commande' }).click();
  await fenetre.getByText('L\'annulation n\'est pas confirmée').waitFor();
  assert.equal((await g.lire(`families/${fid}`)).abonnement.statut, 'resilie');
  coupe = false;
  await p.waitForTimeout(600);
  await fenetre.locator('button', { hasText: 'Réessayer' }).click();
  await fenetre.getByText('Commande annulée').waitFor();
  assert.match(await fenetre.innerText(), /60\s€ vous sont remboursés/);
  banc.tolerer(t, /./);
});

async function deuxiemeFamille({ t, p, fid }, champs) {
  const moi = (await g.liste(`families/${fid}/members`)).find((m) => m.role !== 'tablette');
  const { id: uid, ...fiche } = moi;
  await s.db.doc('families/deux').set({ ...(await g.lire(`families/${fid}`)), code: 'ZZZZ2222', createdBy: uid, ...champs });
  await s.db.doc(`families/deux/members/${uid}`).set(fiche);
  await g.rechargerAccueil(t, 30000);
  return async (f) => {
    await p.evaluate((x) => window.papoteOuvrir(`/?famille=${x}`), f);
    await p.waitForFunction((x) => localStorage.getItem('papote.fid') === x, f);
    await g.attendreVue(t, 'view-home', 30000);
    await p.waitForTimeout(800);
  };
}

test('deux familles à nommer : le nom de l\'une ne va pas dans la carte de l\'autre', async () => {
  const x = await entrer('deuxnoms@exemple.fr', { proche: null });
  const { t, p, fid } = x;
  const sur = await deuxiemeFamille(x, { name: 'Votre proche', nomAChoisir: true });
  await sur(fid);
  await p.fill('#nom-prepare-input', 'Mamie Jeanne');
  let lacher;
  const tenue = new Promise((ok) => { lacher = ok; });
  await t.context.route(/\/nommerFamillePreparee$/, async (r) => { await tenue; await r.fallback(); });
  await p.click('#nom-prepare-btn');
  await sur('deux');
  const carte = () => p.evaluate(() => [document.getElementById('nom-prepare-input').value, document.getElementById('nom-prepare-btn').disabled, document.getElementById('toast').hidden]);
  assert.deepEqual(await carte(), ['', false, true]);
  lacher();
  await g.attendreBase(async () => (await g.lire(`families/${fid}`)).name === 'Mamie Jeanne', 'nom pas enregistré');
  await p.waitForTimeout(800);
  assert.deepEqual(await carte(), ['', false, true], '« Nom enregistré » dit dans l\'autre famille');
  assert.equal((await g.lire('families/deux')).name, 'Votre proche');
  banc.tolerer(t, /./);
});

test('« Changer de famille » : l\'autre tablette partie, puis allumée, pendant que Papote est ouvert', async () => {
  const x = await entrer('deuxcolis@exemple.fr', { proche: 'Mamie Jeanne' });
  const { t, p, fid } = x;
  const sur = await deuxiemeFamille(x, { name: 'Papi Jean', colis: { etape: 'preparation' }, chezPapote: { k: { uids: ['tab-2'], motif: 'preparation' } } });
  const tablette = s.db.doc('families/deux/members/tab-2');
  await tablette.set({ role: 'tablette', name: 'Papi Jean', status: 'active', pairing: 'k', joinedAt: new Date() });
  await sur(fid);
  const dit = async (etat) => {
    await p.click('#family-switch');
    await p.locator('.dialog-back:not(.closing)', { hasText: etat }).waitFor({ timeout: 8000 });
    await p.keyboard.press('Escape');
    await p.waitForTimeout(600);
  };
  await s.db.doc('families/deux').update({ colis: { etape: 'en-route' } });
  await dit('Tablette en route');
  await s.db.doc('families/deux').update({ colis: s.FieldValue.delete(), chezPapote: s.FieldValue.delete() });
  await tablette.update({ lastOnline: s.Timestamp.now() });
  await dit('Tablette en ligne');
  banc.tolerer(t, /./);
});
