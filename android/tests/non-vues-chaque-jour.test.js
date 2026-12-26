// Une photo pas encore vue est remise en avant sur l'accueil un peu chaque jour pendant 7 jours, même sans appel, message
// ni nouvel envoi (Tanguy, 26/12) : quand Mamie est là (visage, toucher), pas plus d'une fois par heure, et sinon toutes
// les 3 heures en journée. Lancement : node --test android/tests/non-vues-chaque-jour.test.js
const test = require('node:test');
const assert = require('node:assert');
const { ouvrir, lot, ORIGIN } = require('./banc');

const H = 3600000;
const JOUR = 24 * H;
const photo = (id, quand, champs = {}) => ({
  id, type: 'photo', text: '', authorName: 'Julie', authorUid: 'julie', createdAt: Date.parse(`${quand}:00+01:00`), seen: false, hearts: 0,
  image: `${ORIGIN}/photos/${id}.jpg`, images: [], audio: null, video: null, voice: null, announce: null, duration: 0, diaporama: true, ...champs,
});
const VUES = Array.from({ length: 24 }, (_, i) => photo(`v${i}`, `2026-10-25T${String(20 - (i % 12)).padStart(2, '0')}:${i < 12 ? '30' : '00'}`, { seen: true }));
const cadre = (b) => b.page.evaluate(() => {
  const imgs = ['frame-img', 'frame-img-b'].map((id) => document.getElementById(id)).filter(Boolean);
  const dessus = imgs.sort((x, y) => (+y.style.zIndex || 0) - (+x.style.zIndex || 0))[0];
  const m = /photos\/(\w+)\.jpg/.exec(dessus.getAttribute('data-url') || '');
  return m && m[1];
});
// Un toucher sur l'accueil, à côté des boutons.
const touche = (b) => b.page.evaluate(() => document.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })));
async function tablette(posts, heure = '2026-10-26T10:00:00') {
  const b = await ouvrir(heure);
  await b.android('onPosts', lot(posts));
  await b.avancer(1000);
  return b;
}
// Les photos vues à l'accueil pendant `s` secondes, une par changement.
async function defile(b, s) {
  const vues = [];
  for (let i = 0; i < s; i++) { await b.avancer(1000); const x = await cadre(b); if (x !== vues[vues.length - 1]) vues.push(x); }
  return vues;
}
// Le temps passe sans défiler chaque seconde : les minuteries dues ne partent qu'une fois.
const saute = (b, ms) => b.page.clock.fastForward(ms);

test('Mamie touche l\'écran : la vieille photo pas vue, hors des 20 dernières, revient en avant, 20 s, puis pas avant une heure', async () => {
  const b = await tablette([...VUES, photo('p', '2026-10-24T09:00')]);
  try {
    assert.ok(!(await defile(b, 260)).includes('p'), 'avant : jamais dans le défilement habituel (20 dernières photos)');
    await touche(b);
    await b.avancer(3000);
    assert.notStrictEqual(await cadre(b), 'p', 'pas sous son doigt');
    await b.avancer(4000);
    assert.strictEqual(await cadre(b), 'p', 'puis la photo pas vue');
    await b.avancer(15000);
    assert.strictEqual(await cadre(b), 'p', 'elle reste 20 s');
    await b.avancer(20000);
    assert.notStrictEqual(await cadre(b), 'p', 'le défilement habituel reprend');
    await touche(b);
    assert.ok(!(await defile(b, 60)).includes('p'), 'touché de nouveau tout de suite : rien de plus');
    await saute(b, H);
    await touche(b);
    assert.ok((await defile(b, 20)).includes('p'), 'une heure plus tard, elle revient');
  } finally { await b.fermer(); }
});

test('personne de repéré : elle revient quand même au bout de 3 heures, sans son', async () => {
  const b = await tablette([...VUES, photo('p', '2026-10-24T09:00')]);
  try {
    await saute(b, 2 * H);
    assert.ok(!(await defile(b, 30)).includes('p'), 'pas encore à 2 h');
    await b.vider();
    await saute(b, H);
    assert.ok((await defile(b, 20)).includes('p'), 'remise en avant à 3 h');
    assert.ok(!(await b.visible('#overlay')), 'sur l\'accueil, pas en grand');
    assert.deepStrictEqual((await b.appels()).filter((a) => /^(ring|speak|carillonRetour|audio|playVoice)$/.test(a.nom)), [], 'aucun son');
  } finally { await b.fermer(); }
});

test('chaque jour pendant 7 jours, puis plus, même après un rechargement de la page', async () => {
  const b = await tablette([...VUES, photo('p', '2026-10-24T09:00')]);
  const revient = async () => { await touche(b); return (await defile(b, 30)).includes('p'); };
  try {
    for (let j = 0; j < 7; j++) {
      assert.ok(await revient(), `jour ${j + 1} : remise en avant`);
      if (j === 3) {
        await b.page.reload();
        await b.android('onPosts', lot([...VUES, photo('p', '2026-10-24T09:00')]));
        await b.avancer(1000);
      }
      await saute(b, JOUR - 60000);
      await b.avancer(2000);
    }
    await saute(b, 10 * 60000);
    await b.avancer(150000); // le passage du matin, s'il y en avait un, serait fini
    assert.ok(!(await revient()), 'après la semaine : seulement sa place habituelle');
  } finally { await b.fermer(); }
});

test('beaucoup de photos pas vues : 5 par passage, et ce ne sont pas toujours les mêmes ; vue, une photo ne revient plus', async () => {
  const pas = Array.from({ length: 8 }, (_, i) => photo(`p${i}`, `2026-10-24T${String(20 - i).padStart(2, '0')}:00`));
  const b = await tablette([...VUES, ...pas]);
  try {
    await touche(b);
    const un = (await defile(b, 115)).filter((x) => /^p/.test(x));
    assert.deepStrictEqual(un, ['p0', 'p1', 'p2', 'p3', 'p4'], 'les 5 plus récentes');
    await b.android('onPosts', lot([...VUES, ...pas.map((p) => (p.id === 'p6' ? { ...p, seen: true } : p))]));
    await saute(b, H);
    await touche(b);
    const deux = (await defile(b, 115)).filter((x) => /^p/.test(x));
    assert.deepStrictEqual(deux, ['p5', 'p7', 'p0', 'p1', 'p2'], 'd\'abord celles pas encore remises en avant');
  } finally { await b.fermer(); }
});

test('la nuit et sous un envoi en grand : rien', async () => {
  const b = await tablette([...VUES, photo('p', '2026-10-24T09:00')], '2026-10-26T21:00:00');
  try {
    await b.android('onPosts', lot([photo('e', '2026-10-26T20:59', { diaporama: false }), ...VUES, photo('p', '2026-10-24T09:00')]));
    await b.avancer(1500);
    assert.ok(await b.visible('#overlay'), 'nouvel envoi en grand');
    await touche(b);
    assert.ok(!(await defile(b, 30)).includes('p'), 'l\'envoi garde l\'écran');
    await saute(b, 2.5 * H);
    await b.avancer(5000);
    await saute(b, 3 * H);
    assert.ok(!(await defile(b, 30)).includes('p'), 'la nuit, rien ne bouge');
  } finally { await b.fermer(); }
});

test('tout est vu : la caméra et l\'accueil restent comme avant', async () => {
  const b = await tablette(VUES);
  try {
    await touche(b);
    const vues = await defile(b, 50);
    assert.ok(vues.length <= 6, `une photo toutes les 12 s (${vues})`);
    assert.strictEqual(await b.page.evaluate(() => localStorage.getItem('papote.photosPasVues')), null, 'rien de noté');
  } finally { await b.fermer(); }
});
