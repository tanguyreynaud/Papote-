// Deux semaines de la vie de Mamie, ce qui arrive EN MÊME TEMPS : relecture Fable du 24/12 au soir, tête 3p746z 38cedb92.
// Lancement : node --test android/tests/
const test = require('node:test');
const assert = require('node:assert');
const { ouvrir, lot, envoi } = require('./banc');

const PROCHES = { faces: {}, birthdays: [], people: [
  { uid: 'julie', name: 'Julie', tel: '0612345678', responsable: true }, { uid: 'paul', name: 'Paul', tel: '0700000000' },
] };
const OPT = { options: { lecture: true, sos: true, meteo: true, rappelsAccueil: true, jeux: { paires: true, mots: true } } };
const vus = () => Array.from({ length: 6 }, () => envoi({ seen: true }));

async function tablette(heure, etat = { telephone: true }) {
  const b = await ouvrir(heure, etat);
  await b.android('onStatus', { state: 'ok' });
  await b.android('onPosts', lot(vus(), OPT));
  await b.android('onFamily', PROCHES);
  await b.avancer(8000);
  return b;
}
const toucherEcran = (b) => b.page.evaluate(() => document.dispatchEvent(new Event('touchstart', { bubbles: true })));
const noir = async (b) => (await b.appels('setSleep')).map((a) => a.args[0]);

test('1. Témoin, en journée : 4 minutes à réfléchir devant le défi, il reste à l’écran', async () => {
  const b = await tablette('2026-12-28T15:00:00');
  try {
    await b.toucher('.jeux-btn'); await b.avancer(500);
    await b.toucher('[data-loisir=defi]'); await b.avancer(600);
    await toucherEcran(b);
    await b.avancer(4 * 60000);
    assert.ok(await b.visible('#view-jeux'), 'le défi est encore là');
  } finally { await b.fermer(); }
});

test('2. Après l’heure du coucher, 3 minutes à réfléchir devant le défi : il reste ; après 5 minutes, l’écran s’éteint', async () => {
  const b = await tablette('2026-12-28T22:56:00');
  try {
    await b.toucher('.jeux-btn'); await b.avancer(500);
    await b.toucher('[data-loisir=defi]'); await b.avancer(600);
    for (let i = 0; i < 6; i++) { await toucherEcran(b); await b.avancer(60000); } // elle joue, un toucher par minute, jusqu'à 23 h 02
    await toucherEcran(b);
    assert.ok(await b.visible('#view-jeux'), 'à 23 h 02, en jouant, le défi est là');
    assert.deepStrictEqual(await noir(b), [], 'écran allumé tant qu’elle joue');
    await b.avancer(3 * 60000); // elle réfléchit 3 minutes sans toucher
    assert.ok(await b.visible('#view-jeux'), 'le défi doit rester à l’écran (5 minutes en journée) ; écran éteint : ' + JSON.stringify(await noir(b)));
    await b.avancer(2 * 60000 + 10000);
    assert.ok(await b.visible('#view-home'), 'plus de 5 minutes sans toucher : l’accueil');
    assert.deepStrictEqual(await noir(b), [true], 'et l’écran s’éteint');
  } finally { await b.fermer(); }
});

// Batterie : le bandeau « Pensez à rebrancher la tablette » vit sur l'accueil seulement.
const bandeau = (b) => b.page.evaluate(() => {
  const e = document.querySelector('.power-banner');
  if (!e || e.hidden || !e.getClientRects().length) return '';
  const r = e.getBoundingClientRect(), d = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
  return d && (d === e || e.contains(d)) ? e.textContent.trim() : '';
});

test('3. Témoin, sur l’accueil : débranchée à 15 %, le bandeau « Branchez vite la tablette » se voit', async () => {
  const b = await tablette('2026-12-28T15:00:00');
  try {
    await b.etat({ secteur: false, niveau: 15 });
    await b.avancer(40000);
    assert.match(await bandeau(b), /Branchez vite la tablette/);
  } finally { await b.fermer(); }
});

test('4. Débranchée à 15 % pendant un jeu : l’étiquette passe devant le jeu, revient sur l’accueil, s’en va une fois branchée', async () => {
  const b = await tablette('2026-12-28T15:00:00');
  try {
    await b.toucher('.jeux-btn'); await b.avancer(500);
    await b.toucher('[data-loisir=defi]'); await b.avancer(600);
    await b.etat({ secteur: false, niveau: 15 });
    for (let i = 0; i < 20; i++) { await toucherEcran(b); await b.page.evaluate(() => document.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))); await b.avancer(60000); }
    assert.ok(await b.visible('#view-jeux'), 'elle joue toujours, 20 minutes après');
    await b.etat({ niveau: 4 });
    await b.avancer(60000);
    assert.match(await bandeau(b), /Branchez/, 'à 4 % de batterie, après 20 minutes de jeu débranchée, un message devait se voir');
    // Sans couvrir « Accueil ».
    await b.page.locator('#view-jeux button', { hasText: 'Accueil' }).click();
    await b.avancer(1000);
    assert.ok(await b.visible('#view-home'));
    assert.match(await bandeau(b), /Branchez vite la tablette/, 'sur l’accueil aussi');
    await b.etat({ secteur: true });
    await b.avancer(16000);
    assert.strictEqual(await bandeau(b), '');
  } finally { await b.fermer(); }
});

test('5. Débranchée avec une bonne batterie pendant un jeu : rien ne couvre le jeu', async () => {
  const b = await tablette('2026-12-28T15:00:00');
  try {
    await b.etat({ secteur: false, niveau: 60 });
    await b.toucher('.jeux-btn'); await b.avancer(20000);
    assert.ok(await b.visible('#view-jeux'));
    assert.strictEqual(await bandeau(b), '');
  } finally { await b.fermer(); }
});
