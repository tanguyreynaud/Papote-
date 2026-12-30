// Vérification du 30/12 (relecteur neuf) : un appel vidéo arrive alors que la connexion vient de tomber (box qui
// redémarre, passage du Wi-Fi à la carte SIM). Le vrai SDK Firestore ne dit pas d'erreur : il rend une liste vide tirée de
// sa mémoire (metadata.fromCache), constaté avec le SDK rangé dans la tablette contre l'émulateur Firestore.
const test = require('node:test');
const assert = require('node:assert');
const { ouvrir, lot } = require('./banc');

const FAMILLE = { firebase: true, push: true, code: 'ABCD2345', base: {
  'invites/ABCD2345': { fid: 'F1', kind: 'tablette' },
  'families/F1': { name: 'Mamie' },
  'families/F1/members/julie': { name: 'Julie', role: 'famille', status: 'active' },
  'families/F1/members/paul': { name: 'Paul', role: 'famille', status: 'active' },
} };
async function tablette() {
  const b = await ouvrir('2026-12-24T19:00:00', FAMILLE);
  await b.android('onPosts', lot([]));
  await b.avancer(3000);
  b.couper = (oui) => b.page.evaluate((x) => { window.__fs.coupe = x; }, oui);
  b.appel = (id, uid, nom) => b.ecrire(`families/F1/calls/${id}`, { callerUid: uid, callerName: nom, state: 'ringing', offer: { type: 'offer', sdp: '' }, answer: null, createdAt: { __serverTimestamp: true }, endedAt: null });
  return b;
}

test('réveil reçu mais lecture faite sans réseau : l’appel sonne dès que le réseau revient', async () => {
  const b = await tablette();
  try {
    await b.couper(true);
    await b.appel('c1', 'julie', 'Julie');
    await b.android('onPush', { type: 'appel' });
    await b.avancer(5000);
    assert.ok(!(await b.visible('#call-ring')));
    await b.couper(false);
    await b.avancer(2500);
    assert.ok(await b.visible('#call-ring'), 'Julie sonne');
    assert.match(await b.texte('#ring-name'), /Julie/);
  } finally { await b.fermer(); }
});

test('réseau jamais revenu : la relecture s’arrête d’elle-même après une minute', async () => {
  const b = await tablette();
  try {
    await b.couper(true);
    await b.appel('c1', 'julie', 'Julie');
    await b.android('onPush', { type: 'appel' });
    await b.avancer(75_000);
    await b.couper(false);
    await b.avancer(10_000);
    assert.ok(!(await b.visible('#call-ring')), 'l’appelant a déjà raccroché : rien ne sonne');
  } finally { await b.fermer(); }
});

test('le réseau tombe juste après le début de la sonnerie : elle continue', async () => {
  const b = await tablette();
  try {
    await b.page.evaluate(() => { window.__fs.coupeApresLecture = true; });
    await b.appel('c1', 'julie', 'Julie');
    await b.android('onPush', { type: 'appel' });
    await b.avancer(3000);
    assert.ok(await b.visible('#call-ring'), 'ça sonne toujours');
  } finally { await b.fermer(); }
});

test('Julie sonne, Paul appelle, réseau perdu à ce moment-là : Julie sonne toujours', async () => {
  const b = await tablette();
  try {
    await b.appel('c1', 'julie', 'Julie');
    await b.android('onPush', { type: 'appel' });
    await b.avancer(1000);
    assert.ok(await b.visible('#call-ring'));
    await b.couper(true);
    await b.android('onPush', { type: 'appel' });
    await b.avancer(1000);
    assert.ok(await b.visible('#call-ring'), 'pas coupée par une lecture vide');
    assert.match(await b.texte('#ring-name'), /Julie/);
  } finally { await b.fermer(); }
});
