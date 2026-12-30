// Relecture du 30/12 : un rappel déplacé plus tard le même jour gardait la marque de son ancienne heure (« vu »,
// « déjà montré deux fois », « annonce passée ») et ne sonnait plus du tout à la nouvelle.
const { test } = require('node:test');
const assert = require('node:assert');
const { ouvrir, envoi, lot } = require('./banc.js');

const rappel = (plus) => ({ id: 'r1', title: 'Prendre les gouttes', kind: 'medicament', time: '10:02', repeat: 'daily',
  date: '', days: [], lastAck: '', avanceMin: 0, finLe: '', enPauseJusquau: '', voice: '', ...plus });
async function depart(r) {
  const b = await ouvrir('2026-12-30T10:00:00', { telephone: true });
  await b.android('onStatus', { state: 'ok' });
  await b.android('onPosts', lot([envoi({ seen: true })], { options: { lecture: true } }));
  await b.android('onReminders', { reminders: [r] });
  return b;
}
// Les longues attentes d'un bond, minute par minute (chaque seconde simulée prendrait des minutes).
const sauter = async (b, min) => { for (let i = 0; i < min; i += 1) { await b.page.clock.fastForward(58000); await b.avancer(2000); } };
const affiche = (b) => b.visible('#reminder-alert');

test('manqué deux fois, puis déplacé à 11 h 30 par la famille : il sonne à 11 h 30', async () => {
  const b = await depart(rappel());
  try {
    await sauter(b, 3);
    assert.ok(await affiche(b), 'il sonne à 10 h 02');
    await sauter(b, 45);
    assert.ok(!await affiche(b));
    await b.android('onReminders', { reminders: [rappel({ time: '11:30' })] });
    await sauter(b, 44);
    assert.ok(await affiche(b), 'il sonne à sa nouvelle heure');
  } finally { await b.fermer(); }
});

test('rendez-vous noté à l’annonce, puis repoussé : la nouvelle heure est annoncée', async () => {
  const rdv = (plus) => rappel({ title: 'Coiffeur', kind: 'rdv', repeat: 'once', date: '2026-12-30', time: '10:15', avanceMin: 15, ...plus });
  const b = await depart(rdv());
  try {
    await b.avancer(60000);
    assert.ok(await affiche(b), 'annoncé à 10 h');
    await b.toucher('#reminder-done');
    await b.avancer(2000);
    assert.ok(!await affiche(b));
    const lastAck = '2026-12-30 10:01';
    await sauter(b, 20);
    assert.ok(!await affiche(b), 'noté : il ne sonne pas à 10 h 15');
    await b.android('onReminders', { reminders: [rdv({ time: '11:00', lastAck })] });
    await sauter(b, 26);
    assert.ok(await affiche(b), 'la nouvelle heure est annoncée');
  } finally { await b.fermer(); }
});

test('médicament pris (« C’est fait »), puis heure changée : il ne resonne pas le même jour (jamais deux prises)', async () => {
  const b = await depart(rappel());
  try {
    await sauter(b, 3);
    await b.toucher('#reminder-done');
    await b.avancer(2000);
    await b.android('onReminders', { reminders: [rappel({ time: '10:20', lastAck: '2026-12-30 10:03' })] });
    await sauter(b, 20);
    assert.ok(!await affiche(b));
  } finally { await b.fermer(); }
});

test('déplacé plus tard pendant qu’il est à l’écran : il se ferme et revient à la nouvelle heure', async () => {
  const b = await depart(rappel());
  try {
    await sauter(b, 3);
    assert.ok(await affiche(b));
    await b.android('onReminders', { reminders: [rappel({ time: '10:30' })] });
    await b.avancer(1000);
    assert.ok(!await affiche(b), 'plus l’heure : il s’en va');
    await sauter(b, 28);
    assert.ok(await affiche(b), 'il sonne à 10 h 30');
  } finally { await b.fermer(); }
});
