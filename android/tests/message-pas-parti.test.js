// « Un message lui dit que vous avez appelé. » (appel par internet sans réponse) : écrit seulement quand le serveur a
// bien reçu l'appel (Tanguy, 25/12 : jamais un message affirmé sans en être sûr). appels.js donne info.note, une
// promesse : vrai quand la fin de l'appel est enregistrée, faux si elle est refusée, en attente sans réseau.
// Lancement : node --test android/tests/
const test = require('node:test');
const assert = require('node:assert');
const { ouvrir, lot } = require('./banc');

// Carte SIM pas prête : la tablette appelle Luc par internet. note : 'jamais' (sans réseau), true, false, ou absente.
async function sansReponse(note) {
  const b = await ouvrir('2026-11-19T10:00:00', {});
  await b.android('onPosts', lot([], {}));
  await b.android('onFamily', { faces: {}, birthdays: [], people: [{ uid: 'luc', name: 'Luc', tel: '0600000000' }, { uid: 'julie', name: 'Julie', tel: '0612345678' }] });
  await b.avancer(8000);
  await b.page.evaluate(() => {
    window.papoteCallFamily = (o) => { window.__etat = o.onState; return { hangup() {} }; };
  });
  await b.toucher('#view-home .call-btn');
  await b.avancer(700); // le temps de viser un visage (double appui écarté, 01/01/2027)
  await b.page.evaluate(() => [...document.querySelectorAll('.call-person')].find((e) => e.textContent.includes('Luc')).click());
  await b.page.evaluate((n) => {
    window.__etat('ringing', {});
    window.__etat('missed', n === 'absente' ? {} : { note: n === 'jamais' ? new Promise((oui) => { window.__recu = oui; }) : Promise.resolve(n) });
  }, note);
  await b.avancer(500);
  return b;
}
const ecran = async (b) => (await b.texte('.call-out')).replace(/\s+/g, ' ').trim();

test('sans réponse, réseau coupé pendant la sonnerie : la tablette ne promet pas de message', async () => {
  const b = await sansReponse('jamais');
  try {
    assert.match(await ecran(b), /Luc n’a pas pu répondre/);
    assert.doesNotMatch(await ecran(b), /Un message lui dit/);
    // Le réseau revient tout de suite : reçu, la phrase s'ajoute.
    await b.page.evaluate(() => window.__recu(true));
    await b.avancer(100);
    assert.match(await ecran(b), /Luc n’a pas pu répondre ?Un message lui dit que vous avez appelé/);
  } finally { await b.fermer(); }
});

test('sans réponse, fin d’appel refusée : pas de promesse ; reçue ou refusée par le proche : la phrase est là', async () => {
  for (const [note, dit] of [[false, false], [true, true], ['absente', true]]) {
    const b = await sansReponse(note);
    try {
      assert.match(await ecran(b), /Luc n’a pas pu répondre/);
      assert.strictEqual(/Un message lui dit/.test(await ecran(b)), dit, `note ${note}`);
    } finally { await b.fermer(); }
  }
});
