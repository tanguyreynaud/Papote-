// Première connexion des autres proches, 2e passe (31/12) : la demande refusée appli fermée se dit à la réouverture,
// le lien d'une autre famille ouvert pendant l'attente n'est plus oublié, l'attente dit pour quelle famille.

const test = require('node:test');
const assert = require('node:assert');
const banc = require('../banc');
const g = require('../gestes');

banc.brancher();
const { s } = banc;

test('Demande refusée pendant que l\'appli était fermée : dit une fois à la réouverture', async () => {
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  const { code } = await g.lire(`families/${fid}`);
  const kevin = await banc.telephone('Kevin');
  await g.inscrire(kevin, 'kevin@exemple.fr', 'Kevin', { genre: 'homme', suite: `?code=${code}&pour=Mamie%20Emma` });
  await g.attendreVue(kevin, 'view-join');
  await kevin.page.click('#form-join button[type=submit]');
  await g.attendreVue(kevin, 'view-pending');
  assert.match(await kevin.page.locator('#pending-phrase').innerText(), /famille de Mamie Emma doit vous accepter/);
  await kevin.page.goto('about:blank');
  const { id } = (await g.liste(`families/${fid}/members`)).find((m) => m.name === 'Kevin');
  await s.db.doc(`families/${fid}/members/${id}`).delete();

  // Téléphone sans réponse du serveur sur sa fiche : rien n'est annoncé (voir verifierAttente). Ici, il répond.
  await kevin.page.goto(`${banc.origine}/`);
  await g.attendreVue(kevin, 'view-join');
  assert.match(await g.texteFenetre(kevin), /Votre demande n'a pas été acceptée pour le moment/);
  await kevin.page.goto(`${banc.origine}/`);
  await g.attendreVue(kevin, 'view-join');
  await kevin.page.waitForTimeout(800);
  assert.strictEqual(await kevin.page.locator('.dialog-back').count(), 0, 'une seule fois');
});

test('En attente dans la mauvaise famille, puis le bon lien : proposé, la flèche ramène à l\'attente, « Rejoindre » change de famille', async () => {
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  const { code } = await g.lire(`families/${fid}`);
  await s.db.doc('families/aaa-autre').set({ name: 'Papi Louis', code: 'ZZZZ2222', createdBy: 'x' });
  await s.db.doc('invites/ZZZZ2222').set({ fid: 'aaa-autre', createdBy: 'x' });
  const marc = await banc.telephone('Marc');
  const p = marc.page;
  await g.inscrire(marc, 'marc@exemple.fr', 'Marc', { genre: 'homme', suite: '?code=ZZZZ2222&pour=Papi%20Louis' });
  await g.attendreVue(marc, 'view-join');
  await p.click('#form-join button[type=submit]');
  await g.attendreVue(marc, 'view-pending');

  const lien = `${banc.origine}/?code=${code}&pour=Mamie%20Emma`;
  await p.goto(lien);
  await g.attendreVue(marc, 'view-join');
  assert.match(await p.locator('#join-title').innerText(), /Mamie\s+Emma/);
  await p.click('#btn-join-back');
  await g.attendreVue(marc, 'view-pending');
  assert.match(await p.locator('#pending-phrase').innerText(), /Papi Louis/);

  // Lien changé entre-temps : le code se corrige, la flèche ramène aussi à l'attente.
  await p.goto(`${banc.origine}/?code=YYYY3333&pour=Tata`);
  await g.attendreVue(marc, 'view-join');
  assert.ok(await p.locator('#join-code').isVisible());
  await p.click('#btn-join-back');
  await g.attendreVue(marc, 'view-pending');

  await p.goto(lien);
  await g.attendreVue(marc, 'view-join');
  await p.click('#form-join button[type=submit]');
  await g.attendreVue(marc, 'view-pending');
  assert.match(await p.locator('#pending-phrase').innerText(), /Mamie Emma/);
  await g.ouvrirCarte(julie, '#badges-liste > .join-card:has-text("Marc")');
  await g.repondre(julie, 'Accepter', { fait: 'Marc a rejoint la famille' });
  await g.attendreVue(marc, 'view-home');
});

test('Demande dans une 2e famille refusée appli fermée : dit sur l\'accueil', async () => {
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  const { id: uid } = (await g.liste(`families/${fid}/members`)).find((m) => m.name === 'Julie');
  await julie.page.evaluate((u) => localStorage.setItem('papote.attente', JSON.stringify({ uid: u, fid: 'aaa-autre', pour: 'Papi Louis' })), uid);
  await julie.page.goto(`${banc.origine}/`);
  await g.attendreVue(julie, 'view-home');
  await julie.page.getByText('Votre demande n\'a pas été acceptée pour le moment').waitFor();
});
