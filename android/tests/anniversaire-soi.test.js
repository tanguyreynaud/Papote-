// Anniversaire de la personne elle-même (Tanguy, 21/12) : Sync.java ajoute aux anniversaires { id: 'personne', soi: true }
// tiré de families/{fid}.naissance. La tablette dit « Joyeux anniversaire ! », jamais « c'est l'anniversaire de
// Mamie Emma », et ne propose pas de s'appeler soi-même.
// Lancement : node --test android/tests/anniversaire-soi.test.js
const test = require('node:test');
const assert = require('node:assert');
const { ouvrir, lot, envoi } = require('./banc');

const OPTIONS = { options: { lecture: true, sos: true, meteo: true, rappelsAccueil: true } };
const SOI = { id: 'personne', name: 'Mamie Emma', day: 14, month: 12, year: 1941, soi: true, photo: null, voix: null, voixTexte: '' };
const famille = (birthdays) => ({ faces: {}, birthdays, people: [{ uid: 'julie', name: 'Julie', tel: '0612345678', responsable: true }] });

test('son anniversaire : « Joyeux anniversaire ! », sans âge, OK seul ; bandeau « Joyeux anniversaire ! »', async () => {
  const b = await ouvrir('2026-12-14T09:01:00', { telephone: true, push: true });
  try {
    await b.android('onStatus', { state: 'ok' });
    await b.android('onPosts', lot([envoi({ seen: true })], OPTIONS));
    await b.android('onFamily', famille([SOI]));
    await b.avancer(40000);
    assert.ok(await b.visible('#bday-alert'), 'carte du matin');
    assert.strictEqual(await b.texte('#bday-age'), 'Toute la famille vous souhaite');
    assert.strictEqual(await b.texte('#bday-text'), 'un joyeux anniversaire !');
    assert.ok(!/ans/.test(await b.texte('#bday-alert')), 'pas d\'âge sur sa carte');
    assert.ok(!(await b.visible('#bday-call')), 'pas de « Appeler »');
    assert.ok(!(await b.visible('#bday-face')), 'pas de photo');
    await b.toucher('#bday-ok');
    await b.avancer(1500);
    assert.ok(await b.visible('#bday-banner'), 'bandeau sur l\'accueil');
    assert.strictEqual(await b.texte('#bday-banner-text'), 'Joyeux anniversaire !');
  } finally { await b.fermer(); }
});

test('son anniversaire et celui de Léo le même jour : bandeau des deux, chaque carte à sa façon', async () => {
  const b = await ouvrir('2026-12-14T09:01:00', { telephone: true, push: true });
  try {
    await b.android('onStatus', { state: 'ok' });
    await b.android('onPosts', lot([envoi({ seen: true })], OPTIONS));
    await b.android('onFamily', famille([{ id: 'b1', name: 'Léo', day: 14, month: 12, year: 2019 }, SOI]));
    await b.avancer(40000);
    const textes = [];
    for (let i = 0; i < 2; i++) {
      for (let t = 0; t < 120 && !(await b.visible('#bday-alert')); t++) await b.avancer(1000);
      textes.push(await b.texte('#bday-text'));
      await b.toucher('#bday-ok');
      await b.avancer(1500);
    }
    assert.deepStrictEqual(textes.sort(), ['Aujourd\'hui, c\'est l\'anniversaire de Léo !', 'un joyeux anniversaire !']);
    assert.match(await b.texte('#bday-banner-text'), /^Joyeux anniversaire ! Anniversaire de Léo$/);
  } finally { await b.fermer(); }
});
