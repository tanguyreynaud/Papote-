// Passe du 01/01/2027 : un rappel de fin de soirée encore à l'écran au passage de minuit. « C'est fait » touché à 0 h 01
// était daté du lendemain : le médicament du lendemain soir passait pour déjà pris et ne sonnait pas.
const { test } = require('node:test');
const assert = require('node:assert');
const { ouvrir, envoi, lot } = require('./banc.js');

const rappel = (plus) => ({ id: 'r1', title: 'Prendre les gouttes', kind: 'medicament', time: '23:58', repeat: 'daily',
  date: '', days: [], lastAck: '', avanceMin: 0, finLe: '', enPauseJusquau: '', voice: '', ...plus });
async function depart(r, heure) {
  const b = await ouvrir(heure, { telephone: true });
  await b.android('onStatus', { state: 'ok' });
  await b.android('onPosts', lot([envoi({ seen: true })], { options: { lecture: true } }));
  await b.android('onReminders', { reminders: [r] });
  return b;
}
const sauter = async (b, min) => { for (let i = 0; i < min; i += 1) { await b.page.clock.fastForward(58000); await b.avancer(2000); } };
const affiche = (b) => b.visible('#reminder-alert');
const confirmations = (b) => b.page.evaluate(() => window.__appels.filter((a) => a.nom === 'ackReminder').map((a) => a.args[1]));

test('médicament de 23 h 58 confirmé après minuit : compté pour la veille, il sonne encore le soir même', async () => {
  const b = await depart(rappel(), '2026-12-30T23:57:00');
  try {
    await sauter(b, 2);
    assert.ok(await affiche(b), 'il sonne à 23 h 58');
    await sauter(b, 2);
    assert.ok(await affiche(b), 'encore là après minuit');
    await b.toucher('#reminder-done');
    await b.avancer(2000);
    assert.ok(!await affiche(b));
    const [dit] = await confirmations(b);
    assert.match(dit, /^2026-12-30 /);
    await b.fermer();
    // Le soir du 31, avec ce que la tablette relit du serveur.
    const c = await depart(rappel({ lastAck: dit }), '2026-12-31T23:57:00');
    try { await sauter(c, 2); assert.ok(await affiche(c), 'le médicament du 31 sonne'); } finally { await c.fermer(); }
  } finally { await b.fermer().catch(() => {}); }
});

test('rappel d’un seul jour à 23 h 58, encore à l’écran à minuit : il ne disparaît pas sous ses yeux', async () => {
  const b = await depart(rappel({ repeat: 'once', date: '2026-12-30' }), '2026-12-30T23:57:00');
  try {
    await sauter(b, 2);
    assert.ok(await affiche(b), 'il sonne à 23 h 58');
    await sauter(b, 2);
    assert.ok(await affiche(b), 'encore là à 0 h 01');
  } finally { await b.fermer(); }
});
