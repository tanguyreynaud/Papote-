// SOS qui ne peut pas partir (24/12, relecture Fable box-sos.md, B1 et B2) : ni internet ni réseau téléphonique, ou pas
// de carte SIM. L'écran restait 3 minutes sur « Appel de toute la famille… » puis l'accueil revenait sans un mot. Il le dit
// maintenant en 15 s au plus, la tablette réessaie toute seule 10 minutes, et le SOS part dès que le réseau revient.
// Lancement : node --test android/tests/
const test = require('node:test');
const assert = require('node:assert');
const { ouvrir, lot } = require('./banc');

const PROCHES = { faces: {}, birthdays: [], people: [
  { uid: 'julie', name: 'Julie', tel: '0612345678', responsable: false },
  { uid: 'paul', name: 'Paul', tel: '0700000000', responsable: true },
] };
const reseau = (internet, sim) => ({ wifi: 'Box', internet, mobile: false, sim, via: 'wifi' });
const BOX = { telephone: false, reseau: reseau(false, false) }; // sans carte SIM, box sans internet
const SIM = { telephone: false, reseau: reseau(false, true) }; // carte SIM sans réseau, pas d'internet

// Appel par internet imité ; window.__genre : 'muet' (rien ne répond), 'coupe' (appels.js dit « pas de réseau »),
// 'sonne' (arrivé au serveur). Le reste (décroché, personne) est donné par __fin.
function imiterInternet() {
  window.__internet = [];
  window.__genre = window.__genre || 'muet';
  window.papoteCallFamily = (o) => {
    window.__internet.push(o.sos);
    window.__dernier = o;
    if (window.__genre === 'sonne') setTimeout(() => o.onState('ringing', { names: ['Julie', 'Paul'] }), 300);
    if (window.__genre === 'coupe') setTimeout(() => o.onState('failed', { reseau: true }), 300);
    return { hangup() { window.__internet.push('raccroche'); }, abandon() { window.__internet.push('abandon'); o.onState('missed', {}); } };
  };
  window.__fin = (etat, info) => window.__dernier.onState(etat, info || {});
}
async function tablette(etat, genre = 'muet') {
  const b = await ouvrir('2026-10-26T10:00:00', etat);
  await b.page.evaluate((g) => { window.__genre = g; }, genre);
  await b.page.addInitScript(imiterInternet);
  await b.page.evaluate(imiterInternet);
  await b.android('onPosts', lot([], {}));
  await b.android('onFamily', PROCHES);
  await b.avancer(8000);
  await b.toucher('#sos-btn');
  await b.avancer(5500);
  return b;
}
const genre = (b, g) => b.page.evaluate((x) => { window.__genre = x; }, g);
const internet = (b) => b.page.evaluate(() => window.__internet);
const departs = async (b) => (await internet(b)).filter((x) => typeof x === 'number');
const tel = async (b) => (await b.appels('phoneCall')).map((a) => a.args[0]);
const ecran = async (b) => ((await b.visible('.call-out')) ? (await b.texte('.call-out')).replace(/\s+/g, ' ').trim() : '(accueil)');
const sos = (b) => b.page.evaluate(() => JSON.parse(localStorage.getItem('papote.sos') || 'null'));
async function sansErreur(b) {
  assert.deepStrictEqual((await b.appels('erreurJS')).concat(await b.appels('logError')), [], 'erreurs JavaScript');
}
const ATTENTE_BOX = /Votre SOS n’est pas parti.*téléphone, ou demandez à un voisin.*Si c’est grave, appelez le 15 avec un téléphone\..*La tablette réessaie toute seule\./; // sans carte SIM
const ATTENTE = /SOS pas encore parti.*Pas de réseau\. La tablette réessaie\./;

test('Sans carte SIM, box sans internet : dit en 15 s, reste à l’écran, et le SOS part dès qu’internet revient', async () => {
  const b = await tablette(BOX);
  try {
    assert.match(await ecran(b), /Appel de toute la famille/);
    await b.avancer(15000);
    assert.match(await ecran(b), ATTENTE_BOX);
    assert.match(await ecran(b), /Internet est coupé/);
    assert.ok(!(await b.visible('.urgence-15')), 'pas de bouton du 15 sans carte SIM');
    await b.avancer(4 * 60000);
    assert.match(await ecran(b), ATTENTE_BOX, 'toujours là : le SOS n’est pas fini');
    assert.ok((await departs(b)).length > 2, 'elle réessaie toute seule');
    // Jamais deux essais à la fois : chacun est abandonné avant le suivant.
    const j = await internet(b);
    j.forEach((x, i) => { if (typeof x === 'number' && i) assert.strictEqual(j[i - 1], 'abandon', JSON.stringify(j)); });
    await genre(b, 'sonne');
    await b.etat({ reseau: reseau(true, false) });
    await b.avancer(3500);
    assert.match(await ecran(b), /Ça sonne….*Chez Julie, Paul/);
    await b.page.evaluate(() => window.__fin('connected', { uid: 'julie', name: 'Julie' }));
    assert.match(await ecran(b), /En ligne avec Julie/);
    const n = (await departs(b)).length;
    await b.avancer(60000);
    assert.strictEqual((await departs(b)).length, n, 'décroché : plus aucun essai');
    assert.strictEqual(await sos(b), null);
    await sansErreur(b);
  } finally { await b.fermer(); }
});

test('Pas de réseau connu tout de suite (appels.js le dit) : l’écran le dit aussitôt, sans attendre 15 s', async () => {
  const b = await tablette(BOX, 'coupe');
  try {
    await b.avancer(1000);
    assert.match(await ecran(b), ATTENTE_BOX);
    await sansErreur(b);
  } finally { await b.fermer(); }
});

test('Carte SIM sans réseau et pas d’internet : même écran, avec le 15 ; la carte SIM revient, SMS et appels partent', async () => {
  const b = await tablette(SIM);
  try {
    await b.avancer(15000);
    assert.match(await ecran(b), ATTENTE);
    assert.ok(await b.visible('.urgence-15'));
    await b.avancer(4 * 60000);
    assert.match(await ecran(b), ATTENTE, 'plus de retour muet à l’accueil au bout de 3 minutes');
    await b.etat({ telephone: true });
    await b.avancer(3500);
    assert.strictEqual((await b.appels('sendSms')).length, 1);
    assert.deepStrictEqual(await tel(b), ['0700000000']);
    assert.match(await ecran(b), /SOS : on appelle Paul/);
    const n = (await departs(b)).length;
    await b.avancer(10000);
    assert.strictEqual((await departs(b)).length, n, 'plus d’essai par internet pendant les appels');
    await sansErreur(b);
  } finally { await b.fermer(); }
});

test('« Fermer » pendant l’attente : l’accueil, les essais continuent, « Ça sonne » revient quand le SOS part', async () => {
  const b = await tablette(BOX);
  try {
    await b.avancer(17000);
    await b.toucher('.urgence-fermer');
    assert.strictEqual(await ecran(b), '(accueil)');
    await b.avancer(2 * 60000);
    assert.strictEqual(await ecran(b), '(accueil)');
    await genre(b, 'sonne');
    await b.etat({ reseau: reseau(true, false) });
    await b.avancer(3500);
    assert.match(await ecran(b), /Ça sonne/);
    await b.avancer(1100);
    await b.page.evaluate(() => window.__fin('missed'));
    await b.avancer(500);
    assert.match(await ecran(b), /Ça sonne encore/, 'la suite normale du SOS');
    await b.page.evaluate(() => window.__fin('missed'));
    assert.match(await ecran(b), /La famille est prévenue/);
    await sansErreur(b);
  } finally { await b.fermer(); }
});

test('Toujours rien 10 min après l’appui : l’écran le dit, se ferme tout seul 2 min après, plus aucun essai', async () => {
  const b = await tablette(BOX);
  try {
    await b.avancer(10 * 60000 + 3000);
    assert.match(await ecran(b), /Votre SOS n’est pas parti.*La tablette a arrêté d’essayer/);
    assert.strictEqual(await sos(b), null);
    const n = (await departs(b)).length;
    await b.avancer(105000);
    assert.match(await ecran(b), /Votre SOS n’est pas parti/);
    await b.avancer(20000);
    assert.strictEqual(await ecran(b), '(accueil)');
    await b.etat({ reseau: reseau(true, false) });
    await b.avancer(30000);
    assert.strictEqual((await departs(b)).length, n);
    await sansErreur(b);
  } finally { await b.fermer(); }
});

test('Le 1er essai a sonné, puis internet se coupe : « Personne n’a encore répondu », et le 2e essai part au retour', async () => {
  const b = await tablette({ telephone: false, reseau: reseau(true, false) }, 'sonne');
  try {
    await b.avancer(1000);
    assert.match(await ecran(b), /Ça sonne/);
    await genre(b, 'muet');
    await b.etat({ reseau: reseau(false, false) });
    await b.avancer(30000);
    await b.page.evaluate(() => window.__fin('missed'));
    await b.avancer(16000);
    assert.match(await ecran(b), /Personne n’a encore répondu.*La tablette réessaie/);
    await genre(b, 'sonne');
    await b.etat({ reseau: reseau(true, false) });
    await b.avancer(3500);
    assert.match(await ecran(b), /Ça sonne encore/);
    assert.strictEqual((await departs(b)).pop(), 2, 'le 2e essai : la famille sera alertée');
    await sansErreur(b);
  } finally { await b.fermer(); }
});

test('Téléphone oui, internet non, personne ne décroche en deux tours : « La famille a reçu votre SOS », pas 3 min de silence', async () => {
  const b = await tablette({ telephone: true, reseau: reseau(false, true) });
  try {
    for (let i = 0; i < 4; i++) {
      await b.android('onGsm', { etat: 'fin' });
      await b.avancer(6000);
    }
    assert.deepStrictEqual(await departs(b), [2], 'après les deux tours, l’appel par internet');
    await b.avancer(16000);
    assert.match(await ecran(b), /La famille a reçu votre SOS/);
    await b.avancer(60000);
    assert.strictEqual((await tel(b)).length, 4, 'les deux tours ne recommencent pas');
    await sansErreur(b);
  } finally { await b.fermer(); }
});

test('Même cas, SMS pas parti : la tablette réessaie par internet, sans refaire les deux tours', async () => {
  const b = await tablette({ telephone: true, smsKo: true, reseau: reseau(false, true) });
  try {
    await b.avancer(12000); // le premier appel a eu le temps de sonner
    for (let i = 0; i < 4; i++) {
      await b.android('onGsm', { etat: 'fin' });
      await b.avancer(6000);
    }
    await b.avancer(16000);
    assert.match(await ecran(b), /Personne n’a encore répondu.*réessaie/);
    await b.avancer(60000);
    assert.strictEqual((await tel(b)).length, 4);
    await genre(b, 'sonne');
    await b.etat({ reseau: reseau(true, true) });
    await b.avancer(3500);
    assert.match(await ecran(b), /Ça sonne encore/);
    await sansErreur(b);
  } finally { await b.fermer(); }
});

test('Appel du 15 pendant l’attente : aucun essai ne passe par-dessus ; le 15 a répondu, le SOS s’arrête', async () => {
  const b = await tablette(SIM);
  try {
    await b.avancer(17000);
    await genre(b, 'sonne');
    await b.toucher('.urgence-15');
    await b.etat({ appelGsm: { etat: 'enLigne', sortant: true, urgence: true } });
    await b.android('onGsm', { etat: 'enLigne', sortant: true, urgence: true });
    const n = (await departs(b)).length;
    await b.etat({ reseau: reseau(true, true) });
    await b.avancer(60000);
    assert.strictEqual((await departs(b)).length, n);
    assert.match(await ecran(b), /15/);
    await b.etat({ appelGsm: {} });
    await b.android('onGsm', { etat: 'fin', sortant: true, urgence: true });
    await b.avancer(30000);
    assert.strictEqual((await departs(b)).length, n);
    assert.strictEqual(await sos(b), null);
    await sansErreur(b);
  } finally { await b.fermer(); }
});

test('Page relancée pendant l’attente : l’écran revient, le SOS part au retour du réseau ; un nouvel appui repart de zéro', async () => {
  const b = await tablette(BOX);
  try {
    await b.avancer(20000);
    await b.page.addInitScript((r) => { Object.assign(window.__etat, { reseau: r }); window.__genre = 'muet'; }, reseau(false, false));
    await b.page.reload();
    await b.android('onPosts', lot([], {}));
    await b.android('onFamily', PROCHES);
    await b.avancer(2500);
    assert.match(await ecran(b), ATTENTE_BOX);
    await b.avancer(1000);
    await b.toucher('.urgence-fermer');
    await b.avancer(6000);
    await b.toucher('#sos-btn');
    await b.avancer(2000);
    assert.match(await ecran(b), /L’appel part dans/, 'le décompte n’est pas couvert par l’ancien essai');
    await b.toucher('.sos-cancel');
    await b.avancer(5000);
    await genre(b, 'sonne');
    await b.etat({ reseau: reseau(true, false) });
    const n = (await departs(b)).length;
    await b.avancer(40000);
    assert.strictEqual((await departs(b)).length, n, '« Annuler » : plus rien ne part');
    await sansErreur(b);
  } finally { await b.fermer(); }
});

test('Box coupée, Android le sait déjà : dit en 4 s, le même essai continue sans rien doubler', async () => {
  const b = await tablette(BOX);
  try {
    assert.match(await ecran(b), /Appel de toute la famille/);
    await b.avancer(4000);
    assert.match(await ecran(b), ATTENTE_BOX);
    assert.deepStrictEqual(await internet(b), [1], 'le premier essai n’est ni abandonné ni doublé');
    await b.page.evaluate(() => window.__fin('ringing', { names: ['Julie', 'Paul'] })); // il aboutit quand même
    assert.match(await ecran(b), /Ça sonne….*Chez Julie, Paul/);
    await b.avancer(15000);
    assert.match(await ecran(b), /Ça sonne…/, 'ça sonne : plus rien ne revient dire que le SOS n’est pas parti');
    assert.deepStrictEqual(await internet(b), [1]);
    await sansErreur(b);
  } finally { await b.fermer(); }
});

test('Android se trompe (internet marche) : l’appel sonne avant les 4 s, l’écran n’inquiète jamais', async () => {
  const b = await tablette(BOX, 'sonne');
  try {
    for (let i = 0; i < 10; i++) {
      await b.avancer(1000);
      assert.match(await ecran(b), /Ça sonne…/);
    }
    await sansErreur(b);
  } finally { await b.fermer(); }
});

test('Internet vu par Android mais rien ne passe : pas avant 15 s, et l’écran ne dit pas « Internet est coupé »', async () => {
  const b = await tablette({ telephone: false, reseau: reseau(true, false) });
  try {
    await b.avancer(8000);
    assert.match(await ecran(b), /Appel de toute la famille/);
    await b.avancer(7000);
    assert.match(await ecran(b), ATTENTE_BOX);
    assert.match(await ecran(b), /L’appel ne passe pas/);
    assert.doesNotMatch(await ecran(b), /Internet est coupé/);
    await sansErreur(b);
  } finally { await b.fermer(); }
});

test('Un proche appelle pendant l’attente sans être décroché : l’écran revient avec les mots de la box', async () => {
  const b = await tablette(BOX);
  try {
    await b.avancer(5000);
    await b.android('onGsm', { etat: 'sonne', uid: 'julie', name: 'Julie', numero: '0612345678' });
    await b.avancer(2000);
    await b.android('onGsm', { etat: 'fin' });
    await b.avancer(5000);
    assert.match(await ecran(b), ATTENTE_BOX);
    await sansErreur(b);
  } finally { await b.fermer(); }
});

const JULIE = { etat: 'sonne', uid: 'julie', name: 'Julie', numero: '0612345678' };
async function apresDeuxTours(etat) {
  const b = await tablette({ telephone: true, reseau: reseau(false, true), ...etat });
  await b.avancer(12000); // le premier appel a eu le temps de sonner
  for (let i = 0; i < 4; i++) { await b.android('onGsm', { etat: 'fin' }); await b.avancer(i < 3 ? 6000 : 600); }
  assert.deepStrictEqual(await departs(b), [2]);
  return b;
}

test('Carte SIM, après les deux tours : l’essai par internet garde ses 15 s, même si Android dit internet coupé', async () => {
  const b = await apresDeuxTours();
  try {
    await b.avancer(7000);
    assert.deepStrictEqual(await internet(b), [2], 'pas abandonné à 4 s');
    await b.page.evaluate(() => window.__fin('ringing', { names: ['Julie'] }));
    assert.match(await ecran(b), /Ça sonne encore/);
    await sansErreur(b);
  } finally { await b.fermer(); }
});

test('Julie rappelle pendant cet essai : « Décrocher » reste ; décrochée, le SOS est fini, rien ne repart', async () => {
  const b = await apresDeuxTours();
  try {
    await b.avancer(5000);
    await b.etat({ appelGsm: JULIE });
    await b.android('onGsm', JULIE);
    for (let i = 0; i < 18; i++) {
      await b.avancer(1000);
      assert.match(await ecran(b), /Julie.*Décrocher/, 'seconde ' + i);
    }
    await b.etat({ appelGsm: { ...JULIE, etat: 'enLigne' } });
    await b.android('onGsm', { ...JULIE, etat: 'enLigne' });
    await b.avancer(10000);
    assert.match(await ecran(b), /En ligne avec Julie/);
    assert.strictEqual(await sos(b), null);
    await b.etat({ appelGsm: {} });
    await b.android('onGsm', { ...JULIE, etat: 'fin' });
    await b.avancer(30000);
    assert.strictEqual(await ecran(b), '(accueil)');
    assert.deepStrictEqual(await departs(b), [2]);
    await sansErreur(b);
  } finally { await b.fermer(); }
});

test('Julie rappelle pendant cet essai, pas décrochée, SMS pas parti : les essais reprennent', async () => {
  const b = await apresDeuxTours({ smsKo: true });
  try {
    await b.avancer(5000);
    await b.etat({ appelGsm: JULIE });
    await b.android('onGsm', JULIE);
    await b.avancer(18000);
    assert.match(await ecran(b), /Julie.*Décrocher/);
    await b.etat({ appelGsm: {} });
    await b.android('onGsm', { ...JULIE, etat: 'fin' });
    await genre(b, 'sonne');
    await b.etat({ reseau: reseau(true, true) });
    await b.avancer(10000);
    assert.match(await ecran(b), /Ça sonne encore/);
    await sansErreur(b);
  } finally { await b.fermer(); }
});

test('Le téléphone revient pendant le premier essai : deux tours, jamais trois', async () => {
  const b = await tablette(SIM);
  try {
    await b.avancer(17000);
    await b.etat({ telephone: true });
    await b.avancer(3500);
    for (let i = 0; i < 4; i++) { await b.android('onGsm', { etat: 'fin' }); await b.avancer(6000); }
    await b.avancer(30000);
    assert.strictEqual((await tel(b)).length, 4);
    assert.strictEqual((await b.appels('sendSms')).length, 1);
    await sansErreur(b);
  } finally { await b.fermer(); }
});

test('Box revenue juste après l’appui, premier essai muet : un essai neuf part vite ; la phrase suit l’état d’internet', async () => {
  const b = await tablette(BOX);
  try {
    await b.avancer(500);
    await b.etat({ reseau: reseau(true, false) });
    await b.avancer(18500);
    assert.deepStrictEqual(await internet(b), [1, 'abandon', 1]);
    assert.match(await ecran(b), /L’appel ne passe pas/);
    await b.etat({ reseau: reseau(false, false) });
    await b.avancer(3500);
    assert.match(await ecran(b), /Internet est coupé/);
    await sansErreur(b);
  } finally { await b.fermer(); }
});

const raccrocheSeule = async (b) => { await b.etat({ appelGsm: {} }); await b.android('onGsm', { ...JULIE, etat: 'fin' }); };
const sonneJulie = async (b) => { await b.etat({ appelGsm: JULIE }); await b.android('onGsm', JULIE); };
for (const smsKo of [false, true]) {
  for (const duree of [9000, 20000]) {
    test('Julie rappelle ' + duree / 1000 + ' s, pas décrochée, toujours pas d’internet, SMS ' + (smsKo ? 'pas parti' : 'parti') + ' : l’écran du SOS vient et reste', async () => {
      const b = await apresDeuxTours({ smsKo });
      try {
        await b.avancer(3000);
        await sonneJulie(b);
        await b.avancer(duree);
        assert.match(await ecran(b), /Décrocher/);
        await raccrocheSeule(b);
        await b.avancer(9000);
        const attendu = smsKo ? /Personne n’a encore répondu.*Appeler le 15/ : /La famille a reçu votre SOS.*Appeler le 15/;
        assert.match(await ecran(b), attendu);
        await b.avancer(60000);
        assert.match(await ecran(b), attendu, 'elle reste');
        await sansErreur(b);
      } finally { await b.fermer(); }
    });
  }
}

test('« Ça sonne » chez la famille et Julie rappelle : rien ne recouvre son appel, ni la fin de l’essai', async () => {
  const b = await apresDeuxTours();
  try {
    await b.avancer(1000);
    await sonneJulie(b);
    await b.avancer(1000);
    await b.page.evaluate(() => window.__fin('ringing', { names: ['Julie', 'Paul'] }));
    assert.match(await ecran(b), /Julie.*Décrocher/);
    await b.page.evaluate(() => window.__fin('missed'));
    assert.match(await ecran(b), /Julie.*Décrocher/);
    await raccrocheSeule(b);
    await b.avancer(5000);
    assert.match(await ecran(b), /La famille est prévenue/);
    await sansErreur(b);
  } finally { await b.fermer(); }
});

test('« Ça sonne » retenu par l’appel de Julie : il revient si elle raccroche ; décrochée, la famille ne sonne plus', async () => {
  const b = await apresDeuxTours();
  try {
    await b.avancer(1000);
    await b.page.evaluate(() => window.__fin('ringing', { names: ['Paul'] }));
    await sonneJulie(b);
    await b.page.evaluate(() => window.__fin('ringing', { names: ['Julie', 'Paul'] }));
    await b.avancer(3000);
    assert.match(await ecran(b), /Julie.*Décrocher/);
    await raccrocheSeule(b);
    await b.avancer(5000);
    assert.match(await ecran(b), /Ça sonne encore….*Chez Julie, Paul/);
    await sonneJulie(b);
    await b.etat({ appelGsm: { ...JULIE, etat: 'enLigne' } });
    await b.android('onGsm', { ...JULIE, etat: 'enLigne' });
    assert.deepStrictEqual(await internet(b), [2, 'abandon']);
    await b.avancer(70000);
    assert.match(await ecran(b), /En ligne avec Julie.*Raccrocher/);
    await raccrocheSeule(b);
    await b.avancer(30000);
    assert.strictEqual(await ecran(b), '(accueil)');
    await sansErreur(b);
  } finally { await b.fermer(); }
});

test('Le téléphone revient et Julie appelle aussitôt : aucun appel à Paul par-dessus son « Décrocher »', async () => {
  const b = await tablette(SIM);
  try {
    await b.avancer(4000);
    await b.etat({ telephone: true });
    await sonneJulie(b);
    await b.avancer(10000);
    assert.match(await ecran(b), /Julie.*Décrocher/);
    assert.deepStrictEqual(await tel(b), []);
    await raccrocheSeule(b);
    await b.avancer(5000);
    assert.deepStrictEqual(await tel(b), ['0700000000'], 'pas décrochée : le SOS reprend');
    await sansErreur(b);
  } finally { await b.fermer(); }
});

// Essai réel sur la T-004 (31/12) : carte SIM dont l'opérateur bloque appels et SMS (fin « occupé » en une seconde), Wi-Fi coupé.
test('Ligne bloquée par l’opérateur, pas d’internet : « SOS pas encore parti », jamais « ça sonne » ni « Personne n’a répondu »', async () => {
  const b = await tablette({ telephone: true, reseau: reseau(false, true), smsKo: true });
  const vus = [];
  const voir = async () => vus.push(await ecran(b));
  try {
    for (let i = 0; i < 4; i++) {
      const numero = (await tel(b)).slice(-1)[0];
      await b.android('onGsm', { etat: 'appel', sortant: true, numero });
      await voir();
      await b.avancer(1000);
      await b.android('onGsm', { etat: 'fin', sortant: true, numero, cause: 'occupe' });
      await b.avancer(i % 2 ? 6000 : 600);
      await voir();
    }
    await b.avancer(16000);
    await voir();
    assert.match(vus.slice(-1)[0], ATTENTE);
    assert.ok(!vus.some((x) => /sonne|répondu/.test(x)), vus.join(' | '));
    // La famille l'apprendra au retour d'internet si rien ne part.
    assert.ok(await b.page.evaluate(() => localStorage.getItem('papote.sosRetard')));
    // Le Wi-Fi revient : le SOS part, plus rien à annoncer.
    await genre(b, 'sonne');
    await b.etat({ reseau: reseau(true, true) });
    await b.avancer(4000);
    assert.match(await ecran(b), /Ça sonne encore/);
    assert.strictEqual(await b.page.evaluate(() => localStorage.getItem('papote.sosRetard')), null);
    await sansErreur(b);
  } finally { await b.fermer(); }
});

test('Ligne bloquée et box qui ne revient pas : au bout de 10 minutes, « SOS pas parti »', async () => {
  const b = await tablette({ telephone: true, reseau: reseau(false, true), smsKo: true });
  try {
    for (let i = 0; i < 4; i++) { await b.android('onGsm', { etat: 'fin', cause: 'occupe' }); await b.avancer(i % 2 ? 6000 : 600); }
    await b.avancer(10 * 60000);
    assert.match(await ecran(b), /SOS pas parti.*Réessayez plus tard/);
    await sansErreur(b);
  } finally { await b.fermer(); }
});

const bloquer = async (b) => { for (let i = 0; i < 4; i++) { await b.android('onGsm', { etat: 'fin', cause: 'occupe' }); await b.avancer(i % 2 ? 6000 : 600); } };
const retard = (b) => b.page.evaluate(() => localStorage.getItem('papote.sosRetard'));

test('Ligne bloquée, puis le SMS finit par partir : l’écran le dit, et la famille n’est pas prévenue une deuxième fois', async () => {
  for (const apres of [false, true]) { // pendant le SOS, ou une fois la tablette arrêtée d'essayer
    const b = await tablette({ telephone: true, reseau: reseau(false, true), smsEtat: 'attente' });
    try {
      await bloquer(b);
      await b.avancer(16000);
      assert.match(await ecran(b), ATTENTE);
      assert.ok(await retard(b));
      if (apres) await b.avancer(10 * 60000);
      await b.etat({ smsEtat: 'parti' });
      await b.avancer(4000);
      if (!apres) assert.match(await ecran(b), /La famille a reçu votre SOS/);
      await b.etat({ reseau: reseau(true, true) });
      await b.avancer(12000);
      assert.strictEqual(await retard(b), null);
      assert.deepStrictEqual(await b.appels('sosRetard'), []);
      await sansErreur(b);
    } finally { await b.fermer(); }
  }
});
