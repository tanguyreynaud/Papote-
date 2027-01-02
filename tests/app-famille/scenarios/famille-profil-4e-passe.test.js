// La famille, Mon profil, Abonnement, 4e passe du 01/01 : retour arrière depuis la page de paiement, rôle de responsable
// retiré pendant une question, famille changée pendant qu'un prénom ou une invitation part.

const test = require('node:test');
const assert = require('node:assert');
const banc = require('../banc');
const g = require('../gestes');

banc.brancher();
const { s } = banc;
const JULIE = 'julie@exemple.fr';
const PAUL = 'paul@exemple.fr';

// Julie et Paul dans la famille de Mamie Emma ; Julie aussi dans celle de Papi Jean.
async function deuxFamilles({ responsable = true, paul = false } = {}) {
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email: JULIE, prenom: 'Julie' });
  const uid = (await g.liste(`families/${fid}/members`)).find((m) => m.email === JULIE).id;
  let uidPaul = null;
  if (paul) uidPaul = await g.rejoindre(julie, fid, await banc.telephone('Paul'), { email: PAUL, prenom: 'Paul', verifier: false });
  const fiche = await g.lire(`families/${fid}/members/${uid}`);
  await s.db.doc('families/papi').set({ name: 'Papi Jean', createdBy: responsable ? uid : 'marc', admins: [], code: 'ZZZZYYYY', rev: 1,
    abonnement: { statut: 'actif', formule: 'sim', tablette: 'incluse', stripeCustomerId: 'cus_papi', stripeSubscriptionId: 'sub_papi', finPeriode: new Date(Date.now() + 20 * 864e5) } });
  if (!responsable) await s.db.doc('families/papi/members/marc').set({ name: 'Marc', role: 'famille', status: 'active', uid: 'marc', email: 'marc@exemple.fr' });
  await s.db.doc(`families/papi/members/${uid}`).set({ ...fiche, role: 'famille', status: 'active' });
  return { julie, fid, uid, uidPaul, p: julie.page };
}
const inviter = (fid, email, nom) => s.db.doc(`families/${fid}/invitations/${email}`)
  .set({ email, fid, familyName: nom, invitedBy: 'Julie', createdAt: new Date() });
const ouverteSur = (t, nom) => t.page.locator('#family-title, #family-switch').filter({ visible: true, hasText: `Pour ${nom}` }).first().waitFor();
const toucherNotification = (t, url) => t.page.evaluate((u) => {
  navigator.serviceWorker.dispatchEvent(new MessageEvent('message', { data: { type: 'appel-ouvert', url: u } }));
}, url);
const fenetre = (p, texte) => p.locator('.dialog-back:not(.closing) .dialog', texte ? { hasText: texte } : {});

test('Retour arrière depuis la page de paiement : la fenêtre se referme tout de suite', async () => {
  const { julie, p } = await deuxFamilles();
  await s.db.doc('families/papi').update({ proprietaireEmail: 'marc@exemple.fr', payeurUid: 'marc' });
  // La page de paiement : la même adresse, avec une ancre. La nôtre reste donc là, comme au retour arrière.
  await p.route(/\/payerALaPlace$/, async (r) => (r.request().method() !== 'POST' ? r.continue()
    : r.fulfill({ json: { result: { url: `${banc.origine}/?famille=papi#stripe` } }, headers: { 'access-control-allow-origin': '*' } })));
  await g.ouvrir(julie, '?famille=papi');
  await ouverteSur(julie, 'Papi Jean');
  await g.ouvrirProfil(julie);
  await p.click('#btn-abo-page');
  await p.evaluate(() => { history.replaceState(history.state, '', '/?famille=papi'); });
  await p.click('#btn-payer-a-la-place');
  await p.waitForTimeout(700);
  await fenetre(p).locator('button', { hasText: 'Continuer' }).click();
  await p.waitForFunction(() => location.hash === '#stripe');
  await p.waitForTimeout(800);
  assert.strictEqual(await fenetre(p).count(), 1, 'occupée tant que la page de paiement s\'ouvre');
  await p.evaluate(() => dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })));
  await p.waitForFunction(() => !document.querySelector('.dialog-back:not(.closing)'), null, { timeout: 5000 });
});

test('Rôle de responsable retiré pendant la question : la réponse le dit, sans accuser la connexion', async () => {
  const { julie, fid, uid, uidPaul, p } = await deuxFamilles({ paul: true, responsable: false });
  await s.db.doc(`families/papi/members/${uidPaul}`).set({ ...(await g.lire(`families/${fid}/members/${uidPaul}`)), status: 'active' });
  await inviter('papi', 'oncle@exemple.fr', 'Papi Jean');
  const role = async (admins) => { await s.db.doc('families/papi').update({ admins }); await p.waitForTimeout(900); };
  await role([uid]);
  await g.ouvrir(julie, '?famille=papi');
  await ouverteSur(julie, 'Papi Jean');
  await g.ouvrirFamille(julie);
  const reponse = async () => {
    await fenetre(p, 'Vous n\'êtes plus responsable de cette famille.').waitFor({ timeout: 15_000 });
    assert.strictEqual(await fenetre(p).locator('button', { hasText: 'Réessayer' }).count(), 0, 'pas de « Réessayer » inutile');
    await p.waitForTimeout(700); // un toucher trop tôt après la réponse est ignoré
    await fenetre(p).locator('button', { hasText: 'Fermer' }).click();
    await p.waitForTimeout(600);
  };
  for (const quoi of ['Retirer de la famille', 'Rendre responsable']) {
    await role([uid]);
    await p.click(`#members li[data-uid="${uidPaul}"] .member-more`);
    await g.repondre(julie, quoi, { suite: true });
    await p.waitForTimeout(700);
    await role([]);
    await fenetre(p).locator('button.primary').click();
    await reponse();
  }
  await role([uid]);
  await p.click('#btn-invite-famille');
  await g.attendreVue(julie, 'view-invite');
  await p.locator('#invitations-sent li button', { hasText: 'Annuler' }).click();
  await p.waitForTimeout(700);
  await role([]);
  await fenetre(p).locator('button', { hasText: 'Oui, annuler' }).click();
  await reponse();
  assert.ok(await g.lire(`families/papi/members/${uidPaul}`), 'Paul est toujours là');
  assert.ok(await g.lire('families/papi/invitations/oncle@exemple.fr'), 'l\'invitation aussi');
  banc.tolerer(julie, /permission|false for/i);
});

test('Prénom enregistré pendant un changement de famille : l\'anniversaire de la première famille suit', async () => {
  const { julie, fid, uid, p } = await deuxFamilles();
  for (const f of [fid, 'papi']) {
    await s.db.doc(`families/${f}/birthdays/membre-${uid}`).set({ name: 'Julie', day: 12, month: 5, year: 1985, createdBy: 'Julie', auteur: uid, createdAt: new Date() });
  }
  let ms = 0;
  await julie.context.route(/(127\.0\.0\.1|localhost):8\d{3}\//, async (r) => {
    if (ms) await new Promise((x) => { setTimeout(x, ms); });
    return r.fallback().catch(() => {});
  });
  await g.ouvrir(julie, `?famille=${fid}`);
  await ouverteSur(julie, 'Mamie Emma');
  await g.ouvrirProfil(julie);
  await p.click('#my-name-card .setting-modify');
  await p.waitForTimeout(600);
  await p.fill('#my-name', 'Juliette');
  ms = 700;
  await p.locator('#form-my-name button[type=submit]').click();
  await p.waitForTimeout(80);
  await toucherNotification(julie, '/?famille=papi&voir=photos');
  await p.waitForTimeout(6000);
  ms = 0;
  // La notification ouvre les photos de Papi Jean : le nom de la famille est sur l'accueil, derrière.
  await p.locator('#family-title, #family-switch').filter({ hasText: 'Pour Papi Jean' }).first().waitFor({ state: 'attached' });
  const noms = async (f) => [(await g.lire(`families/${f}/members/${uid}`)).name, (await g.lire(`families/${f}/birthdays/membre-${uid}`)).name];
  let emma;
  for (let i = 0; i < 30; i++) { emma = await noms(fid); if (emma.every((n) => n === 'Juliette')) break; await p.waitForTimeout(500); }
  assert.deepStrictEqual(emma, ['Juliette', 'Juliette'], 'prénom et anniversaire chez Mamie Emma');
  assert.deepStrictEqual(await noms('papi'), ['Julie', 'Julie'], 'rien de changé chez Papi Jean');
});

test('E-mail d\'invitation en panne et famille changée : le lien partagé reste celui de la première', async () => {
  const { julie, fid, p } = await deuxFamilles();
  await p.addInitScript(() => { window.__part = []; navigator.share = async (x) => { window.__part.push(x); }; });
  await g.ouvrir(julie, `?famille=${fid}`);
  await ouverteSur(julie, 'Mamie Emma');
  await g.ouvrirFamille(julie);
  await p.click('#btn-invite-famille');
  await g.attendreVue(julie, 'view-invite');
  await p.route(/\/inviterParEmail$/, async (r) => {
    if (r.request().method() !== 'POST') return r.continue();
    await new Promise((x) => { setTimeout(x, 3000); });
    return r.fulfill({ status: 500, json: { error: { status: 'INTERNAL', message: 'x' } }, headers: { 'access-control-allow-origin': '*' } });
  });
  await p.fill('#invite-email', 'tante@exemple.fr');
  await p.click('#form-invite button[type=submit]');
  await p.waitForTimeout(700);
  await fenetre(p).locator('button', { hasText: 'Inviter' }).click();
  await p.waitForTimeout(600);
  await toucherNotification(julie, '/?famille=papi&voir=photos');
  await p.waitForFunction(() => window.__part.length, null, { timeout: 20_000 });
  const [part] = await p.evaluate(() => window.__part);
  const { code } = await g.lire(`families/${fid}`);
  assert.match(part.text, /Mamie Emma/);
  assert.ok(part.url.replace('-', '').includes(`code=${code}`), `${part.url} porte le code ${code}`);
  banc.tolerer(julie, /inviterParEmail|INTERNAL|500/i);
});
