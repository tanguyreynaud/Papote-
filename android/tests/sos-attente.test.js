// SOS sans réseau, correction e7f6f13d (branche m1w1xp) : relecture Fable du 24/12 au soir.
// Ces essais jouent le VRAI appels.js et le VRAI tablette.js ensemble (base imitée par faux-firebase.js), ce que
// sos-sans-reseau.test.js ne fait pas (il imite appels.js).
// Lancement : node --test android/tests/
const test = require('node:test');
const assert = require('node:assert');
const { ouvrir, lot } = require('./banc');

const BOX = { telephone: false, reseau: { wifi: 'Box', internet: false, mobile: false, sim: false, via: 'wifi' } };
const FAMILLE = {
  ...BOX,
  firebase: true,
  code: 'ABCD2345',
  base: {
    'invites/ABCD2345': { fid: 'F1', kind: 'tablette' },
    'families/F1': { name: 'Mamie' },
    'families/F1/members/julie': { name: 'Julie', role: 'famille', status: 'active' },
  },
};
const PROCHES = { faces: {}, birthdays: [], people: [{ uid: 'julie', name: 'Julie', tel: '', responsable: true }] };

// Le serveur ne répond plus : toute écriture d'un appel est refusée comme le fait Firestore hors ligne pour une
// transaction (code « unavailable »). Les micros ouverts par la page sont comptés.
const couper = (b) => b.page.evaluate(() => {
  if (!window.__ecrireVrai) window.__ecrireVrai = window.__fs.ecrire.bind(window.__fs);
  window.__refus = 0;
  window.__fs.ecrire = (chemin, donnees) => {
    if (/^families\/F1\/calls\/[^/]+$/.test(chemin)) { window.__refus++; const e = new Error('hors ligne'); e.code = 'unavailable'; throw e; }
    return window.__ecrireVrai(chemin, donnees);
  };
});
const retablir = (b) => b.page.evaluate(() => { window.__fs.ecrire = window.__ecrireVrai; });
const compterMicros = (b) => b.page.evaluate(() => {
  window.__micros = [];
  const vrai = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
  navigator.mediaDevices.getUserMedia = async (c) => { const s = await vrai(c); window.__micros.push(s); return s; };
});
const microsOuverts = (b) => b.page.evaluate(() => window.__micros.filter((s) => s.getTracks().some((t) => t.readyState === 'live')).length);
const appelsEcrits = (b) => b.page.evaluate(() => [...window.__fs.docs.keys()].filter((k) => /^families\/F1\/calls\/[^/]+$/.test(k)));
const ecran = async (b) => ((await b.visible('.call-out')) ? (await b.texte('.call-out')).replace(/\s+/g, ' ').trim() : '(accueil)');

async function tablette(options = {}) {
  const b = await ouvrir('2026-10-26T10:00:00', FAMILLE);
  await b.android('onPosts', lot([], options));
  await b.android('onFamily', PROCHES);
  await b.avancer(4000);
  await compterMicros(b);
  return b;
}

test('1. Vrai appels.js : sans serveur, l’écran le dit ; au retour, l’appel « SOS » est écrit et sonne', async () => {
  const b = await tablette();
  try {
    await couper(b);
    await b.toucher('#sos-btn');
    await b.avancer(5500);
    await b.patienter(1500);
    assert.match(await ecran(b), /Votre SOS n’est pas parti.*La tablette réessaie toute seule\./);
    assert.match(await ecran(b), /Si c’est grave, appelez le 15 avec un téléphone\./);
    assert.deepStrictEqual(await appelsEcrits(b), [], 'rien n’est gardé en attente dans la base');
    await retablir(b);
    await b.etat({ reseau: { ...BOX.reseau, internet: true } });
    await b.avancer(20000);
    await b.patienter(1500);
    const ids = await appelsEcrits(b);
    assert.strictEqual(ids.length, 1, 'un seul appel écrit au retour');
    const appel = await b.lire(ids[0]);
    assert.match(appel.calleeName, /^SOS/);
    assert.strictEqual(appel.state, 'ringing');
    assert.match(await ecran(b), /Ça sonne/);
  } finally { await b.fermer(); }
});

test('2. Chaque essai refusé referme son micro', async () => {
  const b = await tablette();
  try {
    await couper(b);
    await b.toucher('#sos-btn');
    await b.avancer(5500);
    await b.patienter(1500);
    for (let i = 0; i < 4; i++) { await b.avancer(16000); await b.patienter(700); }
    const essais = await b.page.evaluate(() => window.__refus);
    assert.ok(essais >= 3, 'plusieurs essais ont été refusés : ' + essais);
    assert.strictEqual(await microsOuverts(b), 0, 'micros restés ouverts après ' + essais + ' essais refusés');
  } finally { await b.fermer(); }
});

test('3. Tablette verrouillée, « Fermer » pendant l’attente : le SOS part au retour du réseau, par-dessus le verrou', async () => {
  const b = await tablette({ perdue: true });
  try {
    await couper(b);
    await b.toucher('.perdue-sos');
    await b.avancer(5500);
    await b.patienter(1500);
    assert.match(await ecran(b), /Votre SOS n’est pas parti/);
    await b.avancer(1000);
    await b.toucher('.urgence-fermer');
    assert.ok(await b.visible('.perdue-screen'), '« Fermer » : le verrou revient');
    await b.avancer(35000); // des essais sont refusés pendant ce temps
    await b.patienter(700);
    await retablir(b);
    await b.etat({ reseau: { ...BOX.reseau, internet: true } });
    await b.avancer(40000);
    await b.patienter(1500);
    assert.strictEqual((await appelsEcrits(b)).length, 1, 'le SOS devait partir au retour du réseau ; écran : ' + await ecran(b));
    assert.match(await ecran(b), /Ça sonne/);
    assert.ok(await b.page.evaluate(() => !!document.elementFromPoint(300, 200).closest('.call-out')), 'l’écran du SOS est devant le verrou');
  } finally { await b.fermer(); }
});

test('4. Tablette verrouillée relancée pendant l’attente du réseau téléphonique : le verrou reste, sans écran de SOS', async () => {
  const b = await tablette({ perdue: true });
  try {
    await b.page.evaluate(() => {
      const t = Date.now();
      localStorage.setItem('papote.sos', JSON.stringify({ debut: t, maj: t, phase: 'attente-gsm', verrou: true }));
    });
    await b.page.reload();
    await b.android('onPosts', lot([], { perdue: true }));
    await b.android('onFamily', PROCHES);
    await b.avancer(5000);
    assert.strictEqual((await b.page.evaluate(() => JSON.parse(localStorage.getItem('papote.sos')).phase)), 'attente-gsm');
    assert.ok(await b.visible('.perdue-screen'), 'le verrou couvre toujours la tablette');
  } finally { await b.fermer(); }
});
