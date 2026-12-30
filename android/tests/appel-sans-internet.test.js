// Relecture du 30/12 : tablette sur box, internet coupé, Mamie touche le visage de Julie. « Appel vers Julie… » restait
// 3 minutes puis l'accueil revenait sans un mot, et l'appel partait tout seul bien plus tard, au retour d'internet.
const { test } = require('node:test');
const assert = require('node:assert');
const { ouvrir, envoi, lot } = require('./banc.js');

async function box(internet) {
  const b = await ouvrir('2026-12-30T10:00:00', { telephone: false, ecran: { width: 1340, height: 800 }, reseau: { wifi: 'Box', internet, mobile: false, sim: false } });
  await b.android('onStatus', { state: 'ok' });
  await b.android('onPosts', lot([envoi({ seen: true })]));
  await b.android('onFamily', { faces: {}, birthdays: [], people: [{ uid: 'julie', name: 'Julie', tel: '0612345678' }, { uid: 'paul', name: 'Paul', tel: '0612345679' }] });
  await b.page.evaluate(() => { // Firestore hors ligne : l'écriture ne répond jamais
    window.__partis = 0; window.__raccroches = 0;
    window.papoteCallFamily = () => { window.__partis += 1; return { hangup() { window.__raccroches += 1; } }; };
  });
  await b.avancer(6000);
  await b.toucher('#view-home .call-btn');
  await b.avancer(1000);
  await b.page.evaluate(() => [...document.querySelectorAll('.call-person')].filter((x) => /Julie/.test(x.textContent)).pop().click());
  return b;
}
const ecran = (b) => b.texte('.call-out');

test('internet coupé : dit tout de suite, avec des mots simples, et rien ne part', async () => {
  const b = await box(false);
  try {
    await b.avancer(1500);
    assert.match(await ecran(b), /Pas de connexion pour le moment/);
    assert.strictEqual(await b.page.evaluate(() => window.__partis), 0);
    await b.avancer(6000);
    assert.match(await ecran(b), /Paul/, 'la liste revient');
  } finally { await b.fermer(); }
});

test('internet annoncé mais rien ne répond : dit au bout de 25 s, l’appel est abandonné', async () => {
  const b = await box(true);
  try {
    await b.avancer(5000);
    assert.match(await ecran(b), /Appel vers Julie/);
    await b.avancer(21000);
    assert.match(await ecran(b), /L’appel n’a pas pu partir/);
    assert.strictEqual(await b.page.evaluate(() => window.__raccroches), 1);
  } finally { await b.fermer(); }
});
