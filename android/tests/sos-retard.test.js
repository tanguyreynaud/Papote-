// SOS jamais parti faute de réseau : la famille l'apprend au retour d'internet (Tanguy, 31/12). Ici, ce que fait la page :
// l'heure notée, oubliée si le SOS part finalement, donnée une seule fois à Android (sosRetard) quand internet revient.
// Lancement : node --test android/tests/
const test = require('node:test');
const assert = require('node:assert');
const { ouvrir, lot } = require('./banc');

const PROCHES = { faces: {}, birthdays: [], people: [
  { uid: 'julie', name: 'Julie', tel: '0612345678', responsable: false },
  { uid: 'paul', name: 'Paul', tel: '0700000000', responsable: true },
] };
const reseau = (internet, sim) => ({ wifi: 'Box', internet, mobile: false, sim, via: 'wifi' });
const BOX = { telephone: false, reseau: reseau(false, false) };
const DEBUT = '2026-12-31T14:10:00';
const MIN = 60000;

function imiterInternet() {
  window.__genre = window.__genre || 'muet';
  window.papoteCallFamily = (o) => {
    window.__dernier = o;
    if (window.__genre === 'sonne') setTimeout(() => o.onState('ringing', { names: ['Julie'] }), 300);
    return { hangup() { }, abandon() { o.onState('missed', {}); } };
  };
  window.__fin = (etat, info) => window.__dernier.onState(etat, info || {});
}
async function tablette(etat = BOX) {
  const b = await ouvrir(DEBUT, etat);
  await b.page.addInitScript(imiterInternet);
  await b.page.evaluate(imiterInternet);
  await b.android('onPosts', lot([], {}));
  await b.android('onFamily', PROCHES);
  await b.avancer(8000);
  return b;
}
const appuyer = async (b) => { await b.toucher('#sos-btn'); await b.avancer(5500); };
const dits = async (b) => (await b.appels('sosRetard')).map((a) => JSON.parse(a.args[0]));
const note = (b) => b.page.evaluate(() => JSON.parse(localStorage.getItem('papote.sosRetard') || 'null'));
const sansErreur = async (b) => assert.deepStrictEqual((await b.appels('erreurJS')).concat(await b.appels('logError')), []);

test('10 min sans internet, puis la box revient une heure après : dit une seule fois, avec l’heure de l’appui', async () => {
  const b = await tablette();
  try {
    const avant = await b.page.evaluate(() => Date.now());
    await appuyer(b);
    await b.avancer(14 * MIN);
    assert.ok(!(await b.visible('.call-out')), 'l’écran s’est fermé seul');
    assert.deepStrictEqual(await dits(b), [], 'rien tant qu’internet est coupé');
    await b.avancer(46 * MIN);
    await b.etat({ reseau: reseau(true, false) });
    await b.avancer(6000);
    const d = await dits(b);
    assert.strictEqual(d.length, 1);
    assert.ok(Math.abs(d[0].debut - avant) < 5000, 'heure de l’appui, pas du retour');
    assert.strictEqual(d[0].sur, true);
    await b.avancer(5 * MIN);
    assert.strictEqual((await dits(b)).length, 1, 'une seule fois');
    await sansErreur(b);
  } finally { await b.fermer(); }
});

test('Internet revient pendant les essais et le SOS sonne : rien de plus à dire', async () => {
  const b = await tablette();
  try {
    await appuyer(b);
    await b.avancer(2 * MIN);
    assert.ok(await note(b));
    await b.page.evaluate(() => { window.__genre = 'sonne'; });
    await b.etat({ reseau: reseau(true, false) });
    await b.avancer(6000);
    assert.match(await b.texte('.call-out'), /Ça sonne/);
    assert.strictEqual(await note(b), null);
    await b.page.evaluate(() => window.__fin('connected', { uid: 'julie', name: 'Julie' }));
    await b.page.evaluate(() => window.__fin('ended'));
    await b.avancer(MIN);
    assert.deepStrictEqual(await dits(b), []);
    await sansErreur(b);
  } finally { await b.fermer(); }
});

test('Internet revient mais l’appel ne passe toujours pas : dit seulement quand le SOS a fini d’essayer', async () => {
  const b = await tablette();
  try {
    await appuyer(b);
    await b.avancer(2 * MIN);
    await b.etat({ reseau: reseau(true, false) });
    await b.avancer(4 * MIN);
    assert.deepStrictEqual(await dits(b), [], 'il peut encore partir');
    await b.avancer(5 * MIN);
    assert.strictEqual((await dits(b)).length, 1);
    await sansErreur(b);
  } finally { await b.fermer(); }
});

test('Tablette relancée pendant la coupure : l’heure est gardée', async () => {
  const b = await tablette();
  try {
    await appuyer(b);
    await b.avancer(MIN);
    const n = await note(b);
    await b.page.reload();
    await b.android('onPosts', lot([], {}));
    await b.android('onFamily', PROCHES);
    await b.avancer(12 * MIN);
    assert.deepStrictEqual(await note(b), n);
    await b.etat({ reseau: reseau(true, false) });
    await b.avancer(6000);
    assert.deepStrictEqual(await dits(b), [n]);
  } finally { await b.fermer(); }
});

test('Deux appuis, le deuxième annulé : le premier est dit quand même, à sa première heure', async () => {
  const b = await tablette();
  try {
    await appuyer(b);
    await b.avancer(MIN);
    const n = await note(b);
    await b.toucher('.urgence-fermer');
    await b.avancer(2000);
    await b.toucher('#sos-btn');
    await b.avancer(1500);
    await b.toucher('.sos-cancel');
    await b.avancer(5000);
    await b.etat({ reseau: reseau(true, false) });
    await b.avancer(6000);
    assert.deepStrictEqual(await dits(b), [n]);
    await sansErreur(b);
  } finally { await b.fermer(); }
});

test('Deux SOS perdus à une heure d’écart : la famille lit l’heure du dernier', async () => {
  const b = await tablette();
  try {
    await appuyer(b);
    await b.avancer(60 * MIN);
    const premier = await note(b);
    await appuyer(b);
    await b.avancer(14 * MIN);
    await b.etat({ reseau: reseau(true, false) });
    await b.avancer(6000);
    const d = await dits(b);
    assert.strictEqual(d.length, 1);
    assert.ok(d[0].debut - premier.debut >= 60 * MIN);
    await sansErreur(b);
  } finally { await b.fermer(); }
});

test('Tablette retirée de la famille pendant la coupure : rien n’est dit à la famille suivante', async () => {
  for (const depart of ['onLeave', 'onFamilyLost']) {
    const b = await tablette();
    try {
      await appuyer(b);
      await b.avancer(14 * MIN);
      assert.ok(await note(b));
      // La page oublie la famille, puis se recharge (onLeave : 8 s au plus sans internet).
      const rechargee = b.page.waitForEvent('load');
      await b.android(depart, {}).catch(() => {});
      await b.avancer(9000).catch(() => {});
      await rechargee;
      assert.strictEqual(await note(b), null, depart);
      await b.etat({ reseau: reseau(true, false) });
      await b.avancer(MIN);
      assert.deepStrictEqual(await dits(b), [], depart);
    } finally { await b.fermer(); }
  }
});

test('Julie appelle en vidéo au retour d’internet : rien n’est dit tant que ça sonne', async () => {
  const b = await tablette();
  try {
    await appuyer(b);
    await b.avancer(14 * MIN);
    await b.page.evaluate(() => { window.__appel = 'sonne'; window.papoteAppelsEtat = () => window.__appel; });
    await b.etat({ reseau: reseau(true, false) });
    await b.avancer(30000);
    assert.deepStrictEqual(await dits(b), []);
    await b.page.evaluate(() => { window.__appel = ''; });
    await b.avancer(6000);
    assert.strictEqual((await dits(b)).length, 1);
    await sansErreur(b);
  } finally { await b.fermer(); }
});

test('Android ne peut pas s’en charger tout de suite : gardé et redemandé', async () => {
  const b = await tablette({ ...BOX, sosRetardKo: true });
  try {
    await appuyer(b);
    await b.avancer(11 * MIN);
    await b.etat({ reseau: reseau(true, false) });
    await b.avancer(6000);
    assert.ok(await note(b));
    await b.etat({ sosRetardKo: false });
    await b.avancer(6000);
    assert.strictEqual(await note(b), null);
  } finally { await b.fermer(); }
});

test('Décompte annulé, ou SOS parti normalement : rien n’est noté', async () => {
  const b = await tablette({ telephone: false, reseau: reseau(true, false) });
  try {
    await b.toucher('#sos-btn');
    await b.avancer(1500);
    await b.toucher('.sos-cancel');
    await b.avancer(5000);
    await b.page.evaluate(() => { window.__genre = 'sonne'; });
    await appuyer(b);
    await b.avancer(MIN);
    assert.strictEqual(await note(b), null);
    assert.deepStrictEqual(await dits(b), []);
  } finally { await b.fermer(); }
});

test('Julie appelle en vidéo pendant les essais et n’est pas décrochée : le SOS repart et sonne, sans annonce en plus', async () => {
  const b = await tablette();
  try {
    await appuyer(b);
    await b.avancer(MIN);
    await b.etat({ reseau: reseau(true, false) });
    await b.avancer(4000);
    await b.page.evaluate(() => { window.__a = 'sonne'; window.papoteAppelsEtat = () => window.__a; window.Papote.sosPlaceVisio('Julie'); });
    await b.avancer(20000);
    await b.page.evaluate(() => { window.__a = ''; window.__genre = 'sonne'; window.Papote.essaiAppel('julie', 'Julie'); });
    await b.avancer(20000);
    assert.match(await b.texte('.call-out'), /Ça sonne/);
    assert.deepStrictEqual(await dits(b), []);
    assert.strictEqual(await note(b), null);
    await sansErreur(b);
  } finally { await b.fermer(); }
});

test('Internet revenu mais horloge encore fausse : dit une fois l’heure remise, ou 10 min après au plus tard', async () => {
  const b = await tablette();
  try {
    await appuyer(b);
    await b.avancer(13 * MIN);
    await b.etat({ ecartHeure: 3 * 24 * 60 * MIN });
    await b.avancer(MIN + 1000);
    await b.etat({ reseau: reseau(true, false) });
    await b.avancer(3 * MIN);
    assert.deepStrictEqual(await dits(b), []);
    await b.etat({ ecartHeure: 0 });
    await b.avancer(MIN + 6000);
    assert.strictEqual((await dits(b)).length, 1);
    await b.etat({ reseau: reseau(false, false) });
    await appuyer(b);
    await b.avancer(13 * MIN);
    await b.etat({ ecartHeure: 3 * 24 * 60 * MIN });
    await b.avancer(MIN + 1000);
    await b.etat({ reseau: reseau(true, false) });
    await b.avancer(12 * MIN);
    assert.strictEqual((await dits(b)).length, 2);
    await sansErreur(b);
  } finally { await b.fermer(); }
});

test('Tablette éteinte pendant des appels bloqués : rien n’avait sonné, c’est dit ; un appel a sonné ou le SMS est parti : non', async () => {
  for (const [extra, attendu] of [[{}, true], [{ joint: true }, false], [{ sms: true }, false]]) {
    const b = await tablette();
    try {
      await b.page.evaluate((x) => { const debut = Date.now() - 20 * 60000; localStorage.setItem('papote.sos', JSON.stringify({ phase: 'tel', debut, maj: debut, liste: [], ...x })); }, extra);
      await b.page.reload();
      await b.android('onPosts', lot([], {}));
      await b.android('onFamily', PROCHES);
      await b.avancer(6000);
      assert.strictEqual(!!(await note(b)), attendu, JSON.stringify(extra));
    } finally { await b.fermer(); }
  }
});
