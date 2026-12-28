// Quand quelque chose ne répond pas (Tanguy 23/12, fil « Prévenir quand Papote ne répond pas ») : un message clair
// et « Réessayer », sans tout refaire. Code SMS refusé par OVH : « Ce n'est pas votre faute » ; appel qui ne démarre
// pas : « Réessayer » relance l'appel sans redemander « Appeler … en vidéo ? ».

const test = require('node:test');
const assert = require('node:assert');
const banc = require('../banc');
const g = require('../gestes');
const tablette = require('../tablette');

banc.brancher();

const fenetre = (t) => t.page.locator('.dialog-back:not(.closing) .dialog');

test('Code SMS : OVH refuse l\'envoi → « Ce n\'est pas votre faute » + Réessayer, qui envoie le code', async () => {
  const julie = await banc.telephone('Julie');
  const { fid, tab } = await g.familleInstallee(julie, { email: 'julie-sms@exemple.fr', prenom: 'Julie' });
  await banc.s.db.doc(`families/${fid}/members/${tab.tabletUid}`).update({ telephone: '06 98 76 54 32' });
  const fiche = (await banc.s.db.collection(`families/${fid}/members`).get()).docs.find((d) => d.get('email') === 'julie-sms@exemple.fr');
  await julie.page.evaluate(() => localStorage.setItem('papote.telephone', 'aucun'));
  await fiche.ref.update({ telephone: '' });
  await julie.page.reload();
  await g.attendreVue(julie, 'view-home');
  await julie.page.waitForFunction(() => document.querySelector('#tile-phone')?.dataset.sansNumero === '1');
  await julie.page.click('#tile-phone');
  await fenetre(julie).filter({ hasText: 'Votre numéro de portable' }).waitFor();
  await julie.page.fill('#fen-tel', '0611223344');
  banc.pannes.set('demanderCodeTelephone', { code: 500, status: 'INTERNAL', message: 'sms', details: { raison: 'ovh' } });
  await fenetre(julie).locator('button', { hasText: 'Recevoir le code par SMS' }).click();
  const panne = fenetre(julie).filter({ hasText: 'Ce n\'est pas votre faute' });
  await panne.waitFor();
  assert.match(await panne.innerText(), /Le SMS n'est pas parti\.[\s\S]*nous sommes prévenus/);
  // OVH revient : « Réessayer » renvoie le code, la fenêtre du code s'ouvre.
  banc.pannes.delete('demanderCodeTelephone');
  await panne.locator('button', { hasText: 'Réessayer' }).click();
  await fenetre(julie).filter({ hasText: 'Tapez le code reçu par SMS' }).waitFor();
  assert.ok(await g.codeEnvoye('0611223344'), 'le code est parti');
  banc.tolerer(julie, /demanderCodeTelephone|Code du numéro|status of 500|INTERNAL/);
});

test('Appel qui ne démarre pas : « Fermer » / « Réessayer » ; Réessayer relance l\'appel sans redemander', async () => {
  const julie = await banc.telephone('Julie');
  const { fid, tab } = await g.familleInstallee(julie, { email: 'julie-appel@exemple.fr', prenom: 'Julie' });
  await tablette.ouvrir(fid, tab);
  // Une seule panne : la première offre de l'appel échoue (comme un réseau qui lâche au départ).
  await julie.page.evaluate(() => {
    const demander = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
    window.__cameras = [];
    navigator.mediaDevices.getUserMedia = async (c) => { const flux = await demander(c); window.__cameras.push(...flux.getTracks()); return flux; };
    const vrai = RTCPeerConnection.prototype.createOffer;
    let une = true;
    RTCPeerConnection.prototype.createOffer = function (...a) {
      if (une) { une = false; return Promise.reject(new Error('panne simulée')); }
      return vrai.apply(this, a);
    };
  });
  banc.prevoirIncidents(/panne simulée/);
  await julie.page.locator('#tile-call:not([disabled]):not(.tile-off):not(.tile-occupee)').waitFor();
  await julie.page.click('#tile-call');
  assert.match(await g.texteFenetre(julie), /Appeler Mamie Emma en vidéo/);
  await g.repondre(julie, 'Appeler');
  const rate = fenetre(julie).filter({ hasText: 'L\'appel n\'a pas pu démarrer' });
  await rate.waitFor();
  assert.deepStrictEqual(await julie.page.evaluate(() => [window.__cameras.length > 0, window.__cameras.filter((p) => p.readyState === 'live').length]), [true, 0], 'caméra et micro éteints après l\'échec');
  assert.deepStrictEqual(await rate.locator('button').allInnerTexts().then((l) => l.map((x) => x.trim()).filter((x) => x && x !== '×' && x !== '✕')).then((l) => l.sort()), ['Fermer', 'Réessayer']);
  await rate.locator('button', { hasText: 'Réessayer' }).click();
  // Pas de 2e « Appeler … en vidéo ? » : l'appel part tout de suite.
  await julie.page.locator('#call').waitFor({ state: 'visible' });
  await g.attendreBase(async () => (await g.liste(`families/${fid}/calls`)).length > 0, 'appel parti');
  banc.tolerer(julie, /panne simulée|Appel non démarré/);
});
