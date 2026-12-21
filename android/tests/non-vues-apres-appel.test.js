// Après un appel ou un envoi vu, l'accueil montre d'abord les photos pas encore vues (ap08, Tanguy 17/12 et 21/12) :
// la plus récente d'abord, une par envoi, chacune jusqu'au visage (puis 5 s) ou 20 s au plus, puis le défilement
// habituel reprend. Lancement : node --test android/tests/non-vues-apres-appel.test.js
const test = require('node:test');
const assert = require('node:assert');
const { ouvrir, lot, ORIGIN } = require('./banc');

const PROCHES = { faces: {}, birthdays: [], people: [{ uid: 'julie', name: 'Julie', tel: '0612345678', responsable: false }] };
const t = (h) => Date.parse(`2026-10-26T${h}:00+01:00`);
const photo = (id, h, champs = {}) => ({
  id, type: 'photo', text: '', authorName: 'Julie', authorUid: 'julie', createdAt: t(h), seen: false, hearts: 0,
  image: `${ORIGIN}/photos/${id}.jpg`, images: [], audio: null, video: null, voice: null, announce: null, duration: 0, ...champs,
});
// La plus récente d'abord, comme Android : a et b déjà vues, c et d jamais vues (« sans sonner »).
const POSTS = [photo('a', '09:50', { seen: true }), photo('c', '09:40', { diaporama: true }), photo('b', '09:30', { seen: true }), photo('d', '09:20', { diaporama: true })];
const cadre = (b) => b.page.evaluate(() => {
  const imgs = ['frame-img', 'frame-img-b'].map((id) => document.getElementById(id)).filter(Boolean);
  const dessus = imgs.sort((x, y) => (+y.style.zIndex || 0) - (+x.style.zIndex || 0))[0];
  const m = /photos\/(\w+)\.jpg/.exec(dessus.getAttribute('data-url') || '');
  return m && m[1];
});
async function tablette(etat = {}) {
  const b = await ouvrir('2026-10-26T10:00:00', { telephone: true, ...etat });
  await b.android('onPosts', lot(POSTS));
  await b.android('onFamily', PROCHES);
  await b.avancer(500);
  return b;
}
async function appelFini(b) {
  await b.android('onGsm', { etat: 'sonne', sortant: false, numero: '0612345678', uid: 'julie', name: 'Julie' });
  await b.toucher('.call-answer');
  await b.android('onGsm', { etat: 'enLigne', sortant: false, numero: '0612345678', uid: 'julie', name: 'Julie' });
  await b.avancer(60000);
  await b.android('onGsm', { etat: 'fin', sortant: false, cause: 'raccroche', uid: 'julie', name: 'Julie' });
  for (let i = 0; i < 30 && !(await b.visible('#view-home') && !(await b.visible('.call-out'))); i++) await b.avancer(1000);
  await b.avancer(1500);
}

test('appel fini : d\'abord les photos pas vues, la plus récente d\'abord, 20 s chacune, puis le défilement habituel', async () => {
  const b = await tablette();
  try {
    await appelFini(b);
    assert.strictEqual(await cadre(b), 'c', 'la plus récente pas vue d\'abord');
    await b.avancer(15000);
    assert.strictEqual(await cadre(b), 'c', 'encore là à 15 s (le défilement habituel est de 12 s)');
    await b.avancer(6000);
    assert.strictEqual(await cadre(b), 'd', 'puis l\'autre pas vue');
    await b.avancer(21000);
    const apres = [];
    for (let i = 0; i < 4; i++) { await b.avancer(12000); apres.push(await cadre(b)); }
    assert.ok(apres.some((x) => x === 'a' || x === 'b'), `le défilement habituel reprend (${apres})`);
  } finally { await b.fermer(); }
});

test('appel sonné sans réponse : rien ne change, chaque photo de l\'accueil reste 12 s comme d\'habitude', async () => {
  const b = await tablette();
  try {
    await b.android('onGsm', { etat: 'sonne', sortant: false, numero: '0612345678', uid: 'julie', name: 'Julie' });
    await b.avancer(5000);
    await b.android('onGsm', { etat: 'fin', cause: 'manque', sortant: false, numero: '0612345678', uid: 'julie', name: 'Julie' });
    for (let i = 0; i < 30 && await b.visible('.call-out'); i++) await b.avancer(1000);
    let plusLong = 0, court = 0, avant = null;
    for (let i = 0; i < 40; i++) {
      await b.avancer(1000);
      const x = await cadre(b);
      court = x === avant ? court + 1 : 1;
      avant = x;
      plusLong = Math.max(plusLong, court);
    }
    assert.ok(plusLong <= 13, `une photo reste ${plusLong} s (attendu 12 s)`);
  } finally { await b.fermer(); }
});

test('envoi vu puis fermé par OK : les photos pas vues passent d\'abord', async () => {
  const b = await tablette();
  try {
    await b.android('onPosts', lot([photo('e', '09:59', { text: 'Coucou' }), ...POSTS]));
    await b.avancer(1500);
    assert.ok(await b.visible('#overlay'), 'nouvel envoi en grand');
    await b.avancer(3000);
    await b.toucher('#overlay-close');
    await b.avancer(2500);
    assert.strictEqual(await cadre(b), 'c', 'la plus récente pas vue d\'abord');
  } finally { await b.fermer(); }
});

test('visage vu sur une photo pas vue : « vue », encore 5 s, puis la suivante', async () => {
  const b = await tablette({
    firebase: true, visage: 'faux', code: 'ABCD2345',
    base: { 'invites/ABCD2345': { fid: 'F1', kind: 'tablette' }, 'families/F1': { name: 'Mamie' }, 'families/F1/members/julie': { name: 'Julie', role: 'famille', status: 'active' } },
  });
  try {
    await appelFini(b);
    assert.strictEqual(await cadre(b), 'c');
    await b.etat({ visageVu: true });
    for (let i = 0; i < 20 && !(await b.appels('markSeen')).some((a) => a.args[0] === 'c'); i++) await b.patienter(500);
    assert.ok((await b.appels('markSeen')).some((a) => a.args[0] === 'c'), 'c vue');
    await b.patienter(2000);
    assert.strictEqual(await cadre(b), 'c', 'elle reste un peu pour être regardée');
    await b.patienter(5000);
    assert.strictEqual(await cadre(b), 'd', 'puis la suivante pas vue');
  } finally { await b.fermer(); }
});
