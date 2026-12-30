// Relecture du 30/12 : « Pas de connexion » touché, puis l'écran du Wi-Fi laissé ouvert. Il passait devant tout et ne se
// fermait qu'au retour d'internet : un proche qui appelait sonnait sans « Décrocher », un rappel s'ouvrait dessous.
const { test } = require('node:test');
const assert = require('node:assert');
const { ouvrir, envoi, lot } = require('./banc.js');

async function wifiOuvert() {
  const b = await ouvrir('2026-12-30T10:00:00', { telephone: true, ecran: { width: 1340, height: 800 } });
  await b.android('onStatus', { state: 'ok' });
  await b.android('onPosts', lot([envoi({ seen: true })]));
  await b.android('onFamily', { faces: {}, birthdays: [], people: [{ uid: 'julie', name: 'Julie', tel: '0612345678' }] });
  await b.page.evaluate(() => { window.__etat.reseau = { wifi: '', internet: false, mobile: false, sim: false }; });
  await b.avancer(100000);
  await b.toucher('.net-banner');
  await b.avancer(1000);
  assert.ok(await b.visible('.welcome'), 'écran du Wi-Fi ouvert');
  return b;
}
// Ce que le doigt touche vraiment au milieu de l'élément.
const touchable = (b, sel) => b.page.evaluate((s) => {
  const e = [...document.querySelectorAll(s)].filter((x) => x.getBoundingClientRect().width)[0];
  if (!e) return false;
  const r = e.getBoundingClientRect(), d = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
  return !!d && (e.contains(d) || d.contains(e) && d !== document.body);
}, sel);

test('écran du Wi-Fi ouvert : un proche appelle, « Décrocher » est devant', async () => {
  const b = await wifiOuvert();
  try {
    await b.android('onGsm', { etat: 'sonne', sortant: false, numero: '0612345678', uid: 'julie', name: 'Julie' });
    await b.avancer(1500);
    const vu = await b.page.evaluate(() => {
      const e = [...document.querySelectorAll('button')].find((x) => /Décrocher/.test(x.textContent) && x.getBoundingClientRect().width);
      const r = e.getBoundingClientRect(), d = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return e.contains(d);
    });
    assert.ok(vu, '« Décrocher » se touche');
  } finally { await b.fermer(); }
});

test('écran du Wi-Fi oublié : il se ferme au bout de 3 minutes, et le rappel qui attendait s’affiche', async () => {
  const b = await wifiOuvert();
  try {
    await b.android('onReminders', { reminders: [{ id: 'r1', title: 'Prendre les gouttes', kind: 'medicament', time: '10:02', repeat: 'daily', date: '', days: [], lastAck: '', avanceMin: 0, finLe: '', enPauseJusquau: '', voice: '' }] });
    await b.avancer(60000);
    assert.ok(!(await b.visible('#reminder-alert')), 'il ne sonne pas dessous');
    await b.avancer(150000);
    assert.ok(!(await b.visible('.welcome')), 'l’accueil est revenu');
    assert.ok(await b.visible('#reminder-alert'));
    assert.ok(await touchable(b, '#reminder-done'), '« C’est fait » se touche');
  } finally { await b.fermer(); }
});

test('mot de passe en cours de saisie : l’écran du Wi-Fi reste', async () => {
  const b = await wifiOuvert();
  try {
    for (let i = 0; i < 5; i += 1) {
      await b.avancer(60000);
      await b.page.evaluate(() => document.dispatchEvent(new Event('input')));
    }
    assert.ok(await b.visible('.welcome'));
  } finally { await b.fermer(); }
});

test('famille reliée sans aucune photo, tablette rallumée box éteinte : l’écran du Wi-Fi ne bloque pas les rappels', async () => {
  const b = await ouvrir('2026-12-30T10:00:00', { telephone: true, reseau: { wifi: '', internet: false, mobile: false, sim: false } });
  try {
    await b.android('onStatus', { state: 'ok' });
    await b.android('onFamily', { faces: {}, birthdays: [], people: [{ uid: 'julie', name: 'Julie', tel: '0612345678' }] });
    await b.android('onReminders', { reminders: [{ id: 'r1', title: 'Prendre les gouttes', kind: 'medicament', time: '10:02', repeat: 'daily', date: '', days: [], lastAck: '', avanceMin: 0, finLe: '', enPauseJusquau: '', voice: '' }] });
    await b.avancer(20000);
    assert.ok(await b.visible('.welcome'), 'l’écran du Wi-Fi s’ouvre tout seul');
    await b.avancer(200000);
    assert.ok(!(await b.visible('.welcome')), 'l’accueil est revenu');
    assert.ok(await touchable(b, '#reminder-done'), 'le rappel sonne');
  } finally { await b.fermer(); }
});

test('écran du Wi-Fi ouvert : la sonnerie et l’écran d’un appel vidéo passent devant', async () => {
  const b = await wifiOuvert();
  try {
    const devant = await b.page.evaluate(() => ['call-ring', 'call-view'].map((id) => {
      const e = document.getElementById(id);
      e.hidden = false;
      const d = document.elementFromPoint(innerWidth / 2, innerHeight / 2);
      const ok = e.contains(d);
      e.hidden = true;
      return ok;
    }));
    assert.deepStrictEqual(devant, [true, true]);
  } finally { await b.fermer(); }
});
