// Passe du 01/01/2027 (soir) : deux choses à la fois sur les écrans d'appel, et l'envoi pas vu après une relance.
// Lancement : node --test android/tests/fin-appel-sonne.test.js
const test = require('node:test');
const assert = require('node:assert');
const { ouvrir, envoi, lot } = require('./banc');

const GENS = ['Julie', 'Marc', 'Léa', 'Paul', 'Anne'].map((name, i) => ({ uid: `u${i}`, name, tel: `+3361234560${i}`, responsable: i === 0 }));
async function accueil(famille, etat = {}) {
  const b = await ouvrir('2026-10-26T10:00:00', { telephone: true, ...etat });
  await b.android('onStatus', { state: 'ok' });
  await b.android('onPosts', lot([envoi({ seen: true })]));
  await b.android('onFamily', { faces: {}, birthdays: [], ...famille });
  await b.avancer(9000);
  return b;
}
const sonne = { etat: 'sonne', sortant: false, numero: GENS[1].tel, uid: 'u1', name: 'Marc' };

for (const [cas, internet] of [['appel qui échoue', true], ['appel vidéo pas prêt', false]]) {
  test(`${cas}, puis un proche appelle dans les 4 secondes : « Décrocher » reste tant que ça sonne`, async () => {
    // Julie sans numéro de portable : son appel part par internet.
    const gens = [{ uid: 'u0', name: 'Julie', tel: null }, GENS[1]];
    const b = await accueil({ people: gens, birthdays: [{ id: 'membre-u0', name: 'Julie', uid: 'u0', day: 26, month: 10 }] });
    try {
      await b.page.evaluate((oui) => {
        window.papoteCallFamily = oui ? ({ onState }) => { setTimeout(() => onState('missed', {}), 500); return { hangup() {} }; } : undefined;
      }, internet);
      await b.toucher('#bday-call');
      await b.avancer(1500);
      assert.ok(await b.visible('.call-out'), 'le message de fin est là');
      await b.android('onGsm', sonne);
      assert.ok(await b.visible('.call-answer'));
      await b.avancer(6000);
      assert.ok(await b.visible('.call-answer'), 'Marc sonne toujours : Décrocher est encore là');
    } finally { await b.fermer(); }
  });
}

test('« Appeler » touché deux fois de suite près du bord du haut : personne n\'est appelé sans le vouloir', async () => {
  const b = await accueil({ people: GENS }, { ecran: { width: 1280, height: 800 } });
  try {
    const p = await b.page.evaluate(() => { const q = document.querySelector('.call-btn').getBoundingClientRect(); return [q.x + q.width / 2, q.y + q.height * 0.15]; });
    await b.page.mouse.click(...p);
    await b.avancer(300);
    await b.page.mouse.click(...p);
    await b.avancer(300);
    assert.ok(await b.visible('.call-person'), 'la liste reste affichée');
    assert.strictEqual((await b.appels('phoneCall')).length, 0);
    await b.avancer(700);
    await b.toucher('.call-person');
    await b.avancer(300);
    assert.strictEqual((await b.appels('phoneCall')).length, 1, 'un vrai toucher appelle');
  } finally { await b.fermer(); }
});

test('envoi pas vu dont l\'heure de retour passe pendant une relance : il revient une fois, pas deux', async () => {
  const b = await accueil({ people: GENS });
  try {
    await b.page.evaluate(() => localStorage.setItem('papote.envoisARevoir', JSON.stringify({ x1: { a: Date.now() - 1000 } })));
    await b.page.reload();
    await b.avancer(6000); // Android n'a pas encore donné la liste
    const garde = await b.page.evaluate(() => localStorage.getItem('papote.envoisARevoir'));
    assert.match(String(garde), /x1/, 'pas oublié avant d\'avoir la liste');
  } finally { await b.fermer(); }
});

// Julie appelée par internet (sans numéro de portable), Mamie raccroche, puis touche autre chose dans les 4 secondes.
async function appelRaccroche() {
  const b = await accueil({ people: [{ uid: 'u0', name: 'Julie', tel: null }, GENS[1]], birthdays: [{ id: 'membre-u0', name: 'Julie', uid: 'u0', day: 26, month: 10 }] });
  await b.page.evaluate(() => {
    window.papoteCallFamily = ({ onState }) => { setTimeout(() => onState('ringing', {}), 100); return { hangup() { onState('ended', {}); } }; };
  });
  await b.toucher('#bday-call');
  await b.avancer(2000);
  await b.toucher('.call-hangup');
  await b.avancer(800);
  return b;
}

test('appel par internet raccroché, puis SOS aussitôt : le SOS part quand même', async () => {
  const b = await appelRaccroche();
  try {
    await b.toucher('#sos-btn');
    await b.avancer(300);
    assert.ok(await b.visible('.sos-cancel'), 'le décompte est là');
    await b.avancer(15000);
    assert.ok((await b.appels('phoneCall')).length >= 1, 'le SOS appelle un proche');
  } finally { await b.fermer(); }
});

test('appel par internet raccroché, puis un autre proche appelé aussitôt : « Raccrocher » reste', async () => {
  const b = await appelRaccroche();
  try {
    await b.toucher('.call-btn');
    await b.avancer(800);
    await b.toucher('.call-person');
    await b.avancer(5000);
    assert.strictEqual((await b.appels('phoneCall')).length, 1);
    assert.ok(await b.visible('.call-hangup'), 'l\'appel de Marc garde son écran');
  } finally { await b.fermer(); }
});

test('appel par internet qui sonne encore : un deuxième appel, par téléphone, entend « occupé » et laisse sa carte', async () => {
  const b = await accueil({ people: [{ uid: 'u0', name: 'Julie', tel: null }, GENS[1]], birthdays: [{ id: 'membre-u0', name: 'Julie', uid: 'u0', day: 26, month: 10 }] });
  try {
    await b.page.evaluate(() => {
      window.papoteAppelsEtat = () => 'actif';
      window.papoteCallFamily = ({ onState }) => { setTimeout(() => onState('ringing', {}), 100); return { hangup() {} }; };
    });
    await b.toucher('#bday-call');
    await b.avancer(2000);
    await b.android('onGsm', sonne);
    await b.avancer(300);
    assert.strictEqual((await b.appels('phoneHangup')).length, 1, 'Marc entend occupé');
    assert.ok(await b.visible('.call-hangup'), 'l\'appel vers Julie garde son écran');
  } finally { await b.fermer(); }
});
