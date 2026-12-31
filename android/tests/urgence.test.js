// SOS sans réponse (ap16, Tanguy 18/12) : « Appeler le 15 » en rouge en haut, « Fermer » en bas, sans confirmation,
// l'écran reste 2 minutes ou jusqu'à ce que Mamie touche l'un des deux (24/12). L'appel du 15 n'est jamais raccroché par la tablette.
// Bulle « Pas de connexion » (ap15, Tanguy 19/12) : touchée, « Que faire ? » ; le Wi-Fi seulement en secours.
// Lancement : node --test android/tests/urgence.test.js
const test = require('node:test');
const assert = require('node:assert');
const { ouvrir, lot } = require('./banc');

const PROCHES = {
  faces: {}, birthdays: [],
  people: [
    { uid: 'julie', name: 'Julie', tel: '0612345678', responsable: false },
    { uid: 'paul', name: 'Paul', tel: '0700000000', responsable: true },
  ],
};
const SIM = { wifi: '', internet: true, mobile: true, sim: true, via: 'mobile' };
const QUINZE = { sortant: true, numero: '15' };

async function tablette(etat = {}, quand = '2026-10-26T10:00:00') {
  const b = await ouvrir(quand, { telephone: true, reseau: SIM, ...etat });
  await b.android('onPosts', lot([], { options: { sos: true } }));
  await b.android('onFamily', PROCHES);
  await b.avancer(8000);
  // Pas d'appel par internet : après les appels par la carte SIM, l'écran de fin tout de suite.
  await b.page.evaluate(() => { delete window.papoteCallFamily; });
  return b;
}
const ecran = async (b) => (await b.texte('.call-out')).replace(/\s+/g, ' ').trim();
async function sansErreur(b) {
  assert.deepStrictEqual((await b.appels('erreurJS')).concat(await b.appels('logError')), [], 'erreurs JavaScript');
}
// SOS : personne ne décroche, pas d'appel par internet (appels.js absent) : l'écran de fin.
async function sosSansReponse(b) {
  await b.toucher('#sos-btn');
  await b.avancer(5500);
  for (let tour = 0; tour < 2; tour++) {
    for (const [uid, name, numero] of [['paul', 'Paul', '0700000000'], ['julie', 'Julie', '0612345678']]) {
      await b.android('onGsm', { etat: 'appel', sortant: true, uid, name, numero });
      await b.avancer(46000);
      await b.android('onGsm', { etat: 'fin', sortant: true, cause: 'raccroche', uid, name, numero });
      await b.avancer(1000);
    }
    await b.avancer(5000); // entre les deux tours
  }
  assert.ok(await b.visible('.urgence-fermer'), 'écran de fin du SOS');
}
const positions = (b) => b.page.evaluate(() => {
  const r = (s) => { const e = document.querySelector(s); if (!e) return null; const x = e.getBoundingClientRect(); return { haut: x.top, bas: x.bottom }; };
  return { quinze: r('.urgence-15'), fermer: r('.urgence-fermer') };
});

test('SOS sans réponse : « Appeler le 15 » au-dessus de « Fermer », l’écran reste', async () => {
  const b = await tablette();
  try {
    await sosSansReponse(b);
    assert.match(await ecran(b), /Votre SOS est parti/);
    assert.doesNotMatch(await ecran(b), /Si c’est grave/, 'le bouton remplace la phrase');
    const p = await positions(b);
    assert.ok(p.quinze && p.fermer, 'les deux boutons');
    assert.ok(p.fermer.haut - p.quinze.bas >= 40, `« Fermer » bien en dessous (${p.fermer.haut} / ${p.quinze.bas})`);
    await b.avancer(60000);
    assert.ok(await b.visible('.call-out'), 'toujours là 1 min après');
    await b.toucher('.urgence-fermer');
    assert.ok(!(await b.visible('.call-out')), 'Fermer : l’accueil');
    assert.deepStrictEqual(await b.appels('phoneEmergency'), [], 'le 15 n’est pas appelé');
    await sansErreur(b);
  } finally { await b.fermer(); }
});

test('« Appeler le 15 » : part sans confirmation, jamais raccroché par la tablette (ni 18 s, ni « messagerie »)', async () => {
  const b = await tablette();
  try {
    await sosSansReponse(b);
    const raccroches = (await b.appels('phoneHangup')).length; // ceux de la chaîne du SOS (18 s chacun)
    await b.toucher('.urgence-15');
    assert.strictEqual((await b.appels('phoneEmergency')).length, 1, 'le 15 est appelé');
    assert.ok((await b.appels('phoneCall')).every((a) => /^0[67]/.test(a.args[0])), 'le 15 ne passe pas par phoneCall');
    assert.match(await ecran(b), /Appel du 15/);
    assert.ok(!(await b.visible('.call-out .call-face')), 'pas de photo');
    await b.etat({ appelGsm: { etat: 'appel', ...QUINZE } });
    await b.android('onGsm', { etat: 'appel', ...QUINZE });
    await b.avancer(3 * 60000); // le SAMU peut faire attendre
    assert.strictEqual((await b.appels('phoneHangup')).length, raccroches, 'pas raccroché pendant l’attente');
    await b.etat({ appelGsm: { etat: 'enLigne', ...QUINZE } });
    await b.android('onGsm', { etat: 'enLigne', ...QUINZE }); // un message d'accueil enregistré décroche vite
    await b.avancer(10 * 60000);
    assert.strictEqual((await b.appels('phoneHangup')).length, raccroches, 'pas pris pour une messagerie');
    assert.match(await ecran(b), /En ligne avec le 15/);
    await b.page.evaluate(() => { window.__etat.appelGsm = {}; });
    await b.android('onGsm', { etat: 'fin', cause: 'raccroche', ...QUINZE });
    assert.match(await ecran(b), /Appel terminé/);
    await b.avancer(5000);
    assert.ok(!(await b.visible('.call-out')), 'puis l’accueil');
    await sansErreur(b);
  } finally { await b.fermer(); }
});

test('Le 15 ne répond pas, ou Mamie raccroche avant : l’écran « Appeler le 15 » revient', async () => {
  const b = await tablette();
  try {
    await sosSansReponse(b);
    await b.avancer(1000);
    const raccroches = (await b.appels('phoneHangup')).length;
    await b.toucher('.urgence-15');
    await b.android('onGsm', { etat: 'appel', ...QUINZE });
    await b.avancer(3000);
    await b.toucher('.call-hangup');
    assert.strictEqual((await b.appels('phoneHangup')).length, raccroches + 1, 'Raccrocher coupe le 15');
    await b.android('onGsm', { etat: 'fin', cause: 'raccroche', ...QUINZE });
    assert.match(await ecran(b), /Le 15 n’a pas répondu/);
    assert.ok(await b.visible('.urgence-15'), 'on peut réessayer');
    await b.avancer(1000);
    await b.etat({ telephoneKo: true });
    await b.toucher('.urgence-15');
    assert.match(await ecran(b), /Appel du 15/, 'Android finit encore l’appel d’avant : on réessaie sans rien dire');
    await b.avancer(6000);
    assert.strictEqual((await b.appels('phoneEmergency')).length, 1 + 11, '10 essais de plus, 500 ms d’écart');
    assert.match(await ecran(b), /L’appel n’a pas pu partir/);
    assert.ok(await b.visible('.urgence-15'));
    await sansErreur(b);
  } finally { await b.fermer(); }
});

test('Tablette sans carte SIM : pas de bouton du 15, la phrase « Si c’est grave, appelez le 15 avec un téléphone. » reste', async () => {
  const b = await tablette({ telephone: false, reseau: { wifi: 'Box', internet: true, mobile: false, sim: false, via: 'wifi' } });
  try {
    await b.page.evaluate(() => {
      window.papoteCallFamily = (o) => { setTimeout(() => o.onState('missed', {}), 1000); return { hangup() {} }; };
    });
    await b.toucher('#sos-btn');
    await b.avancer(5500);
    await b.avancer(2000);
    await b.avancer(5000);
    assert.match(await ecran(b), /Si c’est grave, appelez le 15 avec un téléphone\./);
    assert.ok(!(await b.visible('.urgence-15')), 'pas de bouton');
    assert.ok(await b.visible('.urgence-fermer'));
    await sansErreur(b);
  } finally { await b.fermer(); }
});

test('Bouton du 15 enlevé par la famille : le SOS marche pareil, la phrase remplace le bouton, remis il revient', async () => {
  const b = await tablette();
  try {
    await b.android('onPosts', lot([], { options: { sos: true, quinze: false } }));
    await sosSansReponse(b);
    assert.match(await ecran(b), /La famille a reçu votre SOS/);
    assert.match(await ecran(b), /Si c’est grave, appelez le 15/);
    assert.ok(!(await b.visible('.urgence-15')), 'pas de bouton');
    await b.avancer(1000);
    await b.toucher('.urgence-fermer');
    assert.ok(!(await b.visible('.call-out')), 'Fermer : l’accueil');
    assert.deepStrictEqual(await b.appels('phoneEmergency'), []);
    await b.android('onPosts', lot([], { options: { sos: true, quinze: true } }));
    await sosSansReponse(b);
    assert.ok(await b.visible('.urgence-15'), 'remis : il revient');
    await sansErreur(b);
  } finally { await b.fermer(); }
});

test('Bulle « Pas de connexion » touchée : « Que faire ? », Fermer, Wi-Fi en secours, se ferme au retour du réseau', async () => {
  const RIEN = { wifi: '', internet: false, mobile: false, sim: true, via: 'aucun' };
  const b = await tablette({ telephone: false, reseau: RIEN });
  try {
    await b.avancer(70000);
    assert.match(await b.texte('.net-banner'), /^\s*Pas de connexion\s*$/);
    await b.toucher('.net-banner');
    const t = (await b.texte('.sans-connexion')).replace(/\s+/g, ' ');
    assert.match(t, /Pas de connexion/);
    assert.match(t, /Posez la tablette près d’une fenêtre\./);
    assert.match(t, /En secours : se connecter à un Wi-Fi/);
    await b.toucher('.sc-fermer');
    assert.ok(!(await b.visible('.sans-connexion')), 'Fermer');
    await b.toucher('.net-banner');
    await b.toucher('.sans-connexion'); // à côté de la fenêtre
    assert.ok(!(await b.visible('.sans-connexion')), 'toucher à côté ferme aussi (le bouton SOS n’est pas caché)');
    await b.toucher('.net-banner');
    await b.etat({ reseau: SIM });
    await b.avancer(4000);
    assert.ok(!(await b.visible('.sans-connexion')), 'connexion revenue : fermée seule');
    assert.ok(!(await b.visible('.net-banner')));
    await sansErreur(b);
  } finally { await b.fermer(); }
});

test('Page relancée pendant l’appel du 15 : il reste un appel du 15 (jamais raccroché, l’écran du 15 revient à la fin)', async () => {
  const b = await tablette();
  try {
    await b.etat({ appelGsm: { etat: 'enLigne', sortant: true, numero: '15', urgence: true } });
    await b.android('onGsm', { etat: 'enLigne', sortant: true, numero: '15', urgence: true });
    assert.match(await ecran(b), /En ligne avec le 15/);
    await b.avancer(10 * 60000);
    assert.deepStrictEqual(await b.appels('phoneHangup'), []);
    await b.page.evaluate(() => { window.__etat.appelGsm = {}; });
    await b.android('onGsm', { etat: 'fin', cause: 'raccroche', sortant: true, numero: '15', urgence: true });
    assert.match(await ecran(b), /Appel terminé/);
    await sansErreur(b);
  } finally { await b.fermer(); }
});

// --- 24/12 (Tanguy) : l'écran de fin se ferme par « Fermer » ou seul après 2 minutes, jamais autrement ---
const RAPPEL = { reminders: [{ id: 'r1', title: 'Prendre le médicament du midi', kind: 'medicament', time: '12:00', repeat: 'daily', days: [], avanceMin: 0 }] };
const veilles = async (b) => (await b.appels('setSleep')).filter((a) => a.args[0] === true).length;

test('Écran de fin du SOS : un rappel attend sa fermeture (2 min), puis s’affiche et sonne ; le SOS est là ensuite', async () => {
  const b = await tablette({}, '2026-10-26T11:55:20');
  try {
    await sosSansReponse(b); // 11 h 58 min 40 environ
    await b.android('onReminders', RAPPEL);
    const avant = (await b.appels('alert')).length;
    await b.page.clock.runFor(Math.max(0, await b.page.evaluate(() => new Date(2026, 9, 26, 12, 0, 20) - new Date())));
    assert.ok(await b.visible('.urgence-15'), 'midi passé : l’écran du SOS est encore là');
    assert.ok(!(await b.visible('#reminder-alert')), 'le rappel attend');
    await b.avancer(100000);
    assert.ok(!(await b.visible('.call-out')), 'fermé tout seul');
    assert.ok(await b.visible('#reminder-alert'), 'le rappel s’affiche');
    assert.ok((await b.appels('alert')).length > avant, 'et sonne');
    assert.doesNotMatch(await b.page.evaluate(() => document.body.innerText), /Appeler le 15/, 'nulle part ailleurs');
    await b.toucher('#reminder-done');
    await b.avancer(2000);
    await b.toucher('#sos-btn');
    await b.avancer(500);
    assert.ok(await b.visible('.call-out'), 'le SOS repart après le rappel');
    await sansErreur(b);
  } finally { await b.fermer(); }
});

test('Écran de fin du SOS le soir : fermé après 2 min, la nuit vient ; un toucher, puis SOS', async () => {
  const b = await tablette({}, '2026-10-26T22:57:00');
  try {
    await sosSansReponse(b);
    for (let i = 0; i < 9; i++) await b.avancer(60000);
    assert.ok(!(await b.visible('.call-out')), 'fermé');
    assert.ok(await veilles(b) > 0, 'veille de la nuit');
    assert.doesNotMatch(await b.page.evaluate(() => document.body.innerText), /Appeler le 15/);
    await b.page.mouse.click(640, 400); // l'écran noir se rallume
    await b.avancer(2000);
    await b.toucher('#sos-btn');
    await b.avancer(500);
    assert.ok(await b.visible('.call-out'), 'le SOS marche la nuit');
    await sansErreur(b);
  } finally { await b.fermer(); }
});

test('Écran de fin du SOS : l’appel manqué d’un proche le laisse revenir, l’appel décroché non', async () => {
  const b = await tablette();
  const JULIE = { sortant: false, uid: 'julie', name: 'Julie', numero: '0612345678', connu: true };
  const appel = async (decroche) => {
    await b.etat({ appelGsm: { etat: 'sonne', ...JULIE } });
    await b.android('onGsm', { etat: 'sonne', ...JULIE });
    await b.avancer(3000);
    if (decroche) {
      await b.etat({ appelGsm: { etat: 'enLigne', ...JULIE } });
      await b.android('onGsm', { etat: 'enLigne', ...JULIE });
      await b.avancer(150000); // plus long que les 2 minutes : l'appel n'est pas coupé
      assert.ok(await b.visible('.call-out'), 'toujours en ligne');
    }
    await b.page.evaluate(() => { window.__etat.appelGsm = {}; });
    await b.android('onGsm', { etat: 'fin', cause: decroche ? 'raccroche' : 'manque', ...JULIE });
    await b.avancer(6000);
  };
  try {
    await sosSansReponse(b);
    await b.avancer(2000);
    await appel(false);
    assert.ok(await b.visible('.urgence-15'), 'manqué : l’écran revient');
    await appel(true);
    assert.ok(!(await b.visible('.urgence-15')), 'elle a parlé à quelqu’un : l’accueil');
    await sansErreur(b);
  } finally { await b.fermer(); }
});

test('Écran de fin du SOS : appel vidéo d’un proche décroché, l’écran ne revient pas après l’appel', async () => {
  const b = await tablette();
  const vue = (oui) => b.page.evaluate((o) => { document.getElementById('call-view').hidden = !o; }, oui);
  try {
    await sosSansReponse(b);
    await vue(true); // l'écran de l'appel vidéo (appels.js) par-dessus
    await b.page.evaluate(() => window.Papote.appelAbouti('julie', 'Julie'));
    await b.avancer(20000);
    assert.ok(await b.visible('.urgence-fermer'), 'rien ne bouge pendant l’appel');
    await vue(false);
    await b.avancer(2000);
    assert.ok(!(await b.visible('.call-out')), 'appel fini : l’accueil');
    await sansErreur(b);
  } finally { await b.fermer(); }
});
