// Applis Android et iPhone (25/12) : ce que Google Play et Apple exigent d'une appli où l'on partage des photos et des
// messages, même en famille. Règles acceptées à la connexion, « Signaler » dans « ⋮ » d'un membre (vraie fonction
// declarationChat), jamais sur une photo ni un message (Tanguy, 28/12), « Masquer ses envois » (sur ce téléphone seulement), « Supprimer mon compte » avec ses envois
// (vraie fonction supprimerMonCompte). Dans un navigateur, rien de tout cela ne se voit.
// CAPTURES=<dossier> : garde les vrais écrans (avant / après pour Tanguy).

const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');
const banc = require('../banc');
const g = require('../gestes');

banc.brancher();
const { s } = banc;
const API = 'https://europe-west1-papote-famille.cloudfunctions.net/';

async function capture(t, nom) {
  if (!process.env.CAPTURES) return;
  await t.page.waitForTimeout(500);
  await t.page.screenshot({ path: path.join(process.env.CAPTURES, `${nom}.png`) });
}

async function dansLAppliAndroid(t) {
  await t.context.addInitScript(() => {
    const ua = `${navigator.userAgent} PapoteAndroid/1.2`;
    Object.defineProperty(navigator, 'userAgent', { get: () => ua, configurable: true });
    window.PapoteAndroid = {
      autorisation: () => 'autorise', demander: () => {}, reglages: () => {}, contact: () => {}, limitePhotos: () => {}, envoi: () => {}, version: () => '1.2',
    };
    try { localStorage.setItem('papote-configurer', JSON.stringify({ fois: 3 })); } catch (e) { /* page pas encore là */ }
  });
}

// declarationChat branchée sur la vraie fonction ; reglage.coupe = le réseau ne répond pas.
async function brancherSignalement(t, reglage) {
  const envois = [];
  await t.context.route(`${API}declarationChat`, async (r) => {
    const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'content-type, authorization', 'access-control-allow-methods': 'POST, OPTIONS' };
    if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: cors });
    if (reglage.coupe) return r.abort('connectionfailed');
    const corps = JSON.parse(r.request().postData());
    envois.push(corps);
    const rep = await s.requete('declarationChat', { corps, entetes: { authorization: r.request().headers().authorization || '' } });
    return r.fulfill({ status: rep.statut, headers: { ...cors, 'content-type': 'application/json' }, body: rep.texte });
  });
  return envois;
}
const fenetre = (t) => t.page.locator('.dialog-back:not(.closing) .dialog');

async function famille(t1, t2, mails) {
  const { fid } = await g.familleInstallee(t1, { email: mails[0], prenom: 'Julie' });
  await g.rejoindre(t1, fid, t2, { email: mails[1], prenom: 'Paul' });
  const membres = await g.liste(`families/${fid}/members`);
  const uid = (e) => membres.find((m) => m.email === e).id;
  return { fid, julie: uid(mails[0]), paul: uid(mails[1]) };
}
const poser = (fid, id, uid, nom, plus) => s.db.doc(`families/${fid}/posts/${id}`).set({ authorUid: uid, authorName: nom, createdAt: new Date(), ...plus });

test('Appli : signaler quelqu\'un depuis « ⋮ » (réseau coupé puis « Réessayer »), masquer la personne, la remontrer ; dans un navigateur, rien', async () => {
  const julie = await banc.telephone('Julie');
  const paul = await banc.telephone('Paul');
  const { fid, julie: uJulie, paul: uPaul } = await famille(julie, paul, ['julie.sig@exemple.fr', 'paul.sig@exemple.fr']);
  await poser(fid, 'mj', uJulie, 'Julie', { type: 'message', text: 'Le petit a marché' });
  await poser(fid, 'mp', uPaul, 'Paul', { type: 'message', text: 'Message de Paul' });

  // Navigateur : ni « ⋮ » pour un simple proche, ni « Signaler ».
  await g.ouvrirFamille(paul);
  assert.strictEqual(await paul.page.locator('li.member-row .member-more').count(), 0, 'navigateur : rien de neuf');

  await dansLAppliAndroid(paul);
  const reglage = { coupe: true };
  const envois = await brancherSignalement(paul, reglage);
  await paul.page.goto(`${banc.origine}/`);
  await g.attendreVue(paul, 'view-home', 30_000);
  await paul.page.evaluate(() => document.querySelector('#configurer')?.remove());

  // Un message : appui long, rien de plus qu'avant. « Signaler » est dans « ⋮ » de Julie, Réglages > La famille.
  await g.ouvrirTuile(paul, 'messages');
  await paul.page.locator('li.msg', { hasText: 'Le petit a marché' }).waitFor();
  await g.appuiLong(paul, 'li.msg[data-post="mj"]');
  await paul.page.locator('.reac-menu').waitFor();
  assert.strictEqual(await paul.page.locator('.reac-menu', { hasText: 'Signaler' }).count(), 0, 'pas sur un message');
  await paul.page.keyboard.press('Escape');
  await paul.page.locator('.reac-voile').waitFor({ state: 'detached' });
  await paul.page.goto(`${banc.origine}/`);
  await g.attendreVue(paul, 'view-home', 30_000);
  await paul.page.evaluate(() => document.querySelector('#configurer')?.remove());
  await g.ouvrirFamille(paul);
  const ligne = paul.page.locator(`li.member-row[data-uid="${uJulie}"]`);
  await capture(paul, 'famille-membres');
  await ligne.locator('.member-more').click();
  await fenetre(paul).getByRole('button', { name: 'Signaler' }).waitFor();
  await capture(paul, 'proche-menu');
  await fenetre(paul).getByRole('button', { name: 'Signaler' }).click();
  await fenetre(paul).getByText('Signaler Julie').waitFor();
  await fenetre(paul).getByRole('button', { name: 'Insultes ou harcèlement' }).click();
  await fenetre(paul).getByText('n\'est pas parti').waitFor();
  banc.tolerer(paul, /declarationChat/); // la coupure jouée exprès
  reglage.coupe = false;
  await fenetre(paul).getByRole('button', { name: 'Réessayer' }).click();
  await fenetre(paul).getByText('C\'est signalé').waitFor();
  await capture(paul, 'signaler-fait');
  assert.strictEqual(envois.length, 1);
  const fiches = (await s.db.collection('declarations').where('motif', '==', 'signalement').get()).docs.map((d) => d.data());
  assert.strictEqual(fiches.length, 1, 'arrivé à l\'équipe');
  assert.strictEqual(fiches[0].auteur.uid, uPaul);
  const lu = JSON.stringify(fiches[0].reponses);
  for (const mot of ['Insultes ou harcèlement', uJulie]) assert.ok(lu.includes(mot), mot);

  // « Masquer ses envois » dans la même fenêtre : le message part de ce téléphone, pas de la base ; survit au rechargement.
  // Boutons arrivés juste après « Réessayer » : la fenêtre ignore exprès un 2e toucher pendant une demi-seconde (ui.js).
  await paul.page.waitForTimeout(700);
  await fenetre(paul).getByRole('button', { name: 'Masquer ses envois' }).click();
  await ligne.getByText('Envois masqués').waitFor();
  assert.ok((await s.db.doc(`families/${fid}/posts/mj`).get()).exists, 'la tablette ne change pas');
  await paul.page.goto(`${banc.origine}/`);
  await g.attendreVue(paul, 'view-home', 30_000);
  await paul.page.evaluate(() => document.querySelector('#configurer')?.remove());
  await g.ouvrirTuile(paul, 'messages');
  await paul.page.locator('li.msg[data-post="mp"]').waitFor();
  assert.strictEqual(await paul.page.locator('li.msg[data-post="mj"]').count(), 0, 'message de Julie masqué');
  await paul.page.goto(`${banc.origine}/`);
  await g.attendreVue(paul, 'view-home', 30_000);
  await paul.page.evaluate(() => document.querySelector('#configurer')?.remove());
  await g.ouvrirFamille(paul);
  await ligne.getByText('Envois masqués').waitFor();
  await ligne.locator('.member-more').click();
  await fenetre(paul).getByRole('button', { name: 'Remontrer ses envois' }).waitFor();
  assert.strictEqual(await fenetre(paul).getByRole('button', { name: /responsable|Retirer/ }).count(), 0, 'un simple proche ne gère pas les autres');
  await fenetre(paul).getByRole('button', { name: 'Remontrer ses envois' }).click();
  await ligne.getByText('Envois masqués').waitFor({ state: 'detached' });
});

test('Appli : règles à la connexion ; rien de plus sous une photo ; compte supprimé avec ses envois', async () => {
  const julie = await banc.telephone('Julie');
  const paul = await banc.telephone('Paul');
  const { fid, julie: uJulie, paul: uPaul } = await famille(julie, paul, ['julie.regles@exemple.fr', 'paul.regles@exemple.fr']);
  const image = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300"><rect width="400" height="300" fill="#8bb"/></svg>')}`;
  await poser(fid, 'pj', uJulie, 'Julie', { type: 'photo', thumb: image, text: 'Le jardin' });
  await poser(fid, 'pp', uPaul, 'Paul', { type: 'photo', thumb: image });

  const neuf = await banc.telephone('Léa');
  await g.ouvrir(neuf);
  await g.attendreVue(neuf, 'view-login', 30_000);
  assert.strictEqual(await neuf.page.locator('#login-regles').isVisible(), false, 'navigateur : pas de ligne');
  await capture(neuf, 'connexion-avant');
  await dansLAppliAndroid(neuf);
  await neuf.page.reload();
  await g.attendreVue(neuf, 'view-login', 30_000);
  await neuf.page.locator('#login-regles').waitFor();
  assert.strictEqual(await neuf.page.locator('#login-regles a').first().getAttribute('href'), 'https://mapapote.fr/regles.html');
  await capture(neuf, 'connexion-apres');

  // Une photo en grand, dans l'appli : les mêmes boutons que dans un navigateur.
  await dansLAppliAndroid(paul);
  await paul.page.goto(`${banc.origine}/`);
  await g.attendreVue(paul, 'view-home', 30_000);
  await paul.page.evaluate(() => document.querySelector('#configurer')?.remove());
  await g.ouvrirTuile(paul, 'photos');
  await paul.page.locator('li.shot[data-post="pj"] .shot-frame').first().click();
  await paul.page.locator('#viewer').waitFor();
  assert.strictEqual(await paul.page.locator('#viewer', { hasText: 'Signaler' }).count(), 0, 'pas sur une photo');

  // Paul s'en va et emporte ses envois ; ceux de Julie restent.
  await paul.page.goto(`${banc.origine}/`);
  await g.attendreVue(paul, 'view-home', 30_000);
  await paul.page.evaluate(() => document.querySelector('#configurer')?.remove());
  await g.ouvrirProfil(paul);
  await paul.page.click('#btn-donnees');
  await paul.page.click('#btn-supprimer-compte');
  await fenetre(paul).getByText('C\'est définitif').waitFor();
  assert.strictEqual(await fenetre(paul).getByRole('checkbox').isChecked(), false, 'sans rien cocher, la famille garde ses envois');
  await capture(paul, 'compte-choix');
  await fenetre(paul).getByText('Effacer aussi mes photos').click();
  await capture(paul, 'compte-confirmer');
  await g.repondre(paul, 'Supprimer');
  await g.attendreVue(paul, 'view-login', 30_000);
  assert.strictEqual((await s.db.doc(`families/${fid}/posts/pp`).get()).exists, false, 'ses envois sont partis');
  assert.ok((await s.db.doc(`families/${fid}/posts/pj`).get()).exists, 'ceux de Julie restent');
});
