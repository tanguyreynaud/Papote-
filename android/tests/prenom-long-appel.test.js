// Passe du 01/01/2027 : « Marie-Bernadette » et « Jean-Christophe » débordaient de la carte sur les écrans d'appel et de
// SOS, et se perdaient sur la photo à côté (le prénom ne se coupe plus au tiret depuis le 29/12, mais ne rapetissait pas).
const test = require('node:test');
const assert = require('node:assert');
const { ouvrir, lot } = require('./banc');

const NOMS = ['Marie-Bernadette', 'Jean-Christophe', 'Abcdefghijklmnopqrstuvwxyz'];
// Avec sa photo : la carte n'a que la moitié de l'écran.
const PHOTO = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200"><rect width="200" height="200" fill="teal"/></svg>');
const famille = (name) => ({ faces: { p1: PHOTO }, birthdays: [], people: [{ uid: 'p1', name, tel: '0612345678', responsable: true }] });

// Le texte écrit (pas sa boîte) doit tenir dans la colonne de la carte blanche, à gauche du visage.
const mesure = (b, sel) => b.page.evaluate((s) => {
  const e = [...document.querySelectorAll(s)].find((x) => x.getClientRects().length);
  const range = document.createRange(); range.selectNodeContents(e);
  const r = [...range.getClientRects()], p = e.closest('.call-screen, .call-out'), c = getComputedStyle(p), bord = parseFloat(c.paddingLeft);
  return { texte: e.textContent, gauche: Math.min(...r.map((x) => x.left)), droite: Math.max(...r.map((x) => x.right)),
    de: bord, a: bord + parseFloat(c.gridTemplateColumns), taille: parseFloat(getComputedStyle(e).fontSize) };
}, sel);
function tient(m) { assert.ok(m.gauche >= m.de && m.droite <= m.a, 'dans la carte : ' + JSON.stringify(m)); }

test('appel par la carte SIM : le prénom long tient dans la carte, qu’il sonne ou qu’on se parle ; un court garde sa taille', async () => {
  const b = await ouvrir('2026-12-31T10:00:00', { telephone: true });
  try {
    await b.android('onPosts', lot([]));
    const tailles = {};
    for (const nom of ['Julie', ...NOMS]) {
      await b.android('onFamily', famille(nom));
      await b.android('onGsm', { etat: 'sonne', sortant: false, numero: '0612345678', uid: 'p1', name: nom });
      await b.avancer(300);
      const m = await mesure(b, '.call-out .call-title');
      tient(m); tailles[nom] = m.taille;
      await b.android('onGsm', { etat: 'enLigne', sortant: false, numero: '0612345678', uid: 'p1', name: nom });
      await b.avancer(300);
      tient(await mesure(b, '.call-out .call-title'));
      await b.android('onGsm', { etat: 'fin', sortant: false, numero: '0612345678', uid: 'p1', name: nom });
      await b.avancer(8000);
    }
    assert.ok(tailles['Marie-Bernadette'] < tailles.Julie && tailles['Marie-Bernadette'] > tailles.Julie * 0.7, JSON.stringify(tailles));
  } finally { await b.fermer(); }
});

test('appel vidéo : le prénom long tient, puis un prénom court reprend la grande taille', async () => {
  const b = await ouvrir('2026-12-31T10:00:00', { telephone: true });
  try {
    await b.android('onPosts', lot([]));
    await b.page.evaluate((f) => { const i = document.getElementById('ring-caller'); i.src = f; i.hidden = false; }, PHOTO);
    const sonner = async (nom) => {
      await b.page.evaluate((n) => { document.getElementById('call-ring').hidden = true; document.getElementById('ring-name').textContent = n; document.getElementById('call-ring').hidden = false; }, nom);
      await b.avancer(100);
      const m = await mesure(b, '#ring-name');
      tient(m);
      return m.taille;
    };
    const court = await sonner('Julie');
    for (const nom of NOMS) assert.ok(await sonner(nom) < court);
    assert.strictEqual(await sonner('Julie'), court);
  } finally { await b.fermer(); }
});
