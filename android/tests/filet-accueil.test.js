// Filet d'accueil (09/12/2026) : aucune fenêtre ne reste pour toujours. Si rien ne change et que personne
// ne touche l'écran pendant 7 minutes, tout est refermé et l'accueil revient, même quand la fin normale de
// la fenêtre ne vient jamais (vidéo qui ne dit jamais « finie », anniversaire sans « OK »).
// Lancement : node --test android/tests/filet-accueil.test.js
const test = require('node:test');
const assert = require('node:assert');
const { ouvrir, lot, envoi } = require('./banc');

const MIN = 60000;

async function sansErreur(b) {
  const erreurs = (await b.appels('erreurJS')).concat(await b.appels('logError'));
  assert.deepStrictEqual(erreurs, [], 'erreurs JavaScript');
}

const gardeFous = async (b) => (await b.appels('gardeFou')).map((a) => String(a.args[0]));

test('Vidéo qui ne finit jamais (lecteur figé) : refermée, accueil revenu en moins de 10 min (vidéo d’1 min)', async () => {
  const b = await ouvrir();
  try {
    const v = envoi({ type: 'video', image: null, video: 'https://appassets.androidplatform.net/photos/v.mp4', text: 'Le spectacle', duration: 60 });
    await b.android('onPosts', lot([v]));
    await b.avancer(3000);
    assert.ok(await b.visible('#overlay'));
    await b.page.evaluate(() => window.__visage()); // elle est vue : la vidéo démarre toute seule
    await b.avancer(20000);
    const lancees = (await b.appels('playVideo')).length + (await b.appels('playVideoAt')).length;
    assert.ok(lancees > 0, 'la vidéo a démarré');
    // Android ne dit jamais que la vidéo est finie.
    await b.avancer(6 * MIN);
    assert.ok(await b.visible('#overlay'), 'pas refermée trop tôt');
    await b.avancer(3 * MIN);
    assert.ok(!(await b.visible('#overlay')), 'envoi refermé');
    assert.ok(await b.visible('#view-home'));
    assert.ok((await b.appels('stopVideo')).length > 0, 'vidéo arrêtée côté Android');
    assert.ok((await gardeFous(b)).some((m) => /fenêtre restée 7 min sans changement/.test(m)), 'noté au journal');
    // Et elle ne revient pas en boucle.
    await b.avancer(10 * MIN);
    assert.ok(!(await b.visible('#overlay')));
    assert.ok(!(await gardeFous(b)).some((m) => /page rechargée/.test(m)), 'pas de rechargement');
    await sansErreur(b);
  } finally { await b.fermer(); }
});

// Depuis le 10/12 (journée de Mamie, 4e passe), la carte d'anniversaire a sa propre fin (durée d'affichage, 5 min sans
// réglage) : le filet n'a plus à la fermer, ni à envoyer d'alerte urgente.
test('Anniversaire sans « OK » : refermé seul après la durée d’affichage, sans le filet, le bandeau reste à l’accueil', async () => {
  const b = await ouvrir();
  try {
    await b.android('onPosts', lot([]));
    await b.android('onFamily', { faces: {}, people: [], birthdays: [{ id: 'b1', name: 'Léa', day: 26, month: 10, year: 2016 }] });
    await b.avancer(500);
    assert.ok(await b.visible('#bday-alert'));
    await b.avancer(4 * MIN);
    assert.ok(await b.visible('#bday-alert'), 'pas refermé trop tôt');
    await b.avancer(2 * MIN);
    assert.ok(!(await b.visible('#bday-alert')), 'refermé');
    assert.deepStrictEqual((await gardeFous(b)).filter((m) => /fenêtre restée/.test(m)), [], 'le filet n’a pas eu à servir');
    assert.ok(await b.visible('#bday-banner'));
    await b.avancer(10 * MIN);
    assert.ok(!(await b.visible('#bday-alert')), 'pas deux fois');
    await sansErreur(b);
  } finally { await b.fermer(); }
});

test('Un toucher remet le compte à zéro ; une photo normale garde sa durée d’affichage', async () => {
  const b = await ouvrir();
  try {
    await b.android('onPosts', lot([]));
    await b.android('onFamily', { faces: {}, people: [], birthdays: [{ id: 'b1', name: 'Léa', day: 26, month: 10, year: 2016 }] });
    await b.avancer(500);
    await b.avancer(4 * MIN);
    await b.page.evaluate(() => document.getElementById('bday-text').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })));
    await b.avancer(4 * MIN);
    assert.ok(await b.visible('#bday-alert'), 'touché il y a 4 min : toujours là (8 min en tout)');
    await b.toucher('#bday-ok');
    await b.android('onPosts', lot([envoi({ text: 'Coucou' })]));
    await b.avancer(3000);
    assert.ok(await b.visible('#overlay'));
    await b.avancer(5 * MIN + 5000); // durée d'affichage (5 min sans réglage) : fermée par sa fin normale
    assert.ok(!(await b.visible('#overlay')));
    assert.deepStrictEqual((await gardeFous(b)).filter((m) => /fenêtre restée/.test(m)), [], 'le filet n’a pas eu à servir');
    await sansErreur(b);
  } finally { await b.fermer(); }
});
