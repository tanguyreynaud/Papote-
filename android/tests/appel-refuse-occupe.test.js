// Un appel refusé parce qu'un autre est en cours (SOS par internet, puis Mamie appelle un proche) ne doit pas toucher à
// celui qui est en cours : avant (31/12), son « refusé » effaçait l'appel en cours de la page et coupait le son en mode appel.
// Lancement : node --test android/tests/
const test = require('node:test');
const assert = require('node:assert');
const { ouvrir, lot } = require('./banc');

test('appel refusé « occupé » : l\'appel en cours reste en cours et garde le son en mode appel', async () => {
  const b = await ouvrir('2026-12-31T10:00:00', {
    firebase: true,
    code: 'ABCD2345',
    base: {
      'invites/ABCD2345': { fid: 'F1', kind: 'tablette' },
      'families/F1': { name: 'Mamie' },
      'families/F1/members/julie': { name: 'Julie', role: 'famille', status: 'active' },
    },
  });
  try {
    await b.android('onPosts', lot([]));
    await b.avancer(8000);
    await b.page.evaluate(() => {
      window.__un = []; window.__deux = [];
      window.__appelUn = window.papoteCallFamily({ sos: 1, onState: (s) => window.__un.push(s) });
    });
    await b.patienter(1500);
    assert.ok((await b.page.evaluate(() => window.__un)).includes('ringing'), 'le premier appel sonne');
    await b.vider();
    await b.page.evaluate(() => { window.papoteCallFamily({ to: 'julie', toName: 'Julie', onState: (s) => window.__deux.push(s) }); });
    await b.patienter(500);
    assert.deepStrictEqual(await b.page.evaluate(() => window.__deux), ['busy']);
    assert.strictEqual(await b.page.evaluate(() => window.papoteAppelsEtat()), 'actif', 'le premier est toujours en cours');
    assert.deepStrictEqual(await b.appels('inCall'), [], 'le son reste en mode appel');
    await b.page.evaluate(() => window.__appelUn.hangup());
    await b.patienter(500);
    assert.strictEqual(await b.page.evaluate(() => window.papoteAppelsEtat()), '');
    assert.deepStrictEqual((await b.appels('inCall')).map((a) => a.args[0]), [false], 'puis rendu à la fin du premier');
  } finally { await b.fermer(); }
});
