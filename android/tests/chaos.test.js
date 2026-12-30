// Garde-fous (29/10/2026) : la tablette ne reste jamais figée sur un écran d'appel ou de SOS.
// Essais « de chaos » : des événements dans le désordre (appel téléphone sans fin, fin en double,
// visio qui ne répond jamais, touchers au hasard, page rechargée en plein appel…), puis plus rien :
// l'accueil doit revenir tout seul, sans erreur JavaScript. Et une vraie conversation n'est jamais coupée.
// Lancement : node --test android/tests/
const test = require('node:test');
const assert = require('node:assert');
const { ouvrir, lot, envoi } = require('./banc');

const PROCHES = {
  faces: {}, birthdays: [],
  people: [
    { uid: 'julie', name: 'Julie', tel: '0612345678', responsable: true },
    { uid: 'anne', name: 'Anne', tel: '' }, // sans numéro : appelée par internet
  ],
};

const MIN = 60000;

// Appels par internet imités : papoteCallFamily ne répond jamais (bloqué), état réglable.
function visioImitee() {
  window.__visio = { etat: '', appels: 0, remises: 0, onState: null };
  window.papoteCallFamily = (o) => { window.__visio.appels++; window.__visio.onState = o.onState; window.__visio.etat = 'actif'; return { hangup() { window.__visio.etat = ''; } }; };
  window.papoteAppelsEtat = () => window.__visio.etat;
  window.papoteAppelsReset = () => { window.__visio.remises++; window.__visio.etat = ''; };
}

async function tablette(heure = '2026-10-26T10:00:00') {
  const b = await ouvrir(heure, { telephone: true });
  await b.page.evaluate(visioImitee);
  await b.android('onPosts', lot([]));
  await b.android('onFamily', PROCHES);
  await b.avancer(500);
  return b;
}

async function sansErreur(b) {
  const erreurs = (await b.appels('erreurJS')).concat(await b.appels('logError'));
  assert.deepStrictEqual(erreurs, [], 'erreurs JavaScript');
}

const ecranAppel = (b) => b.page.evaluate(() => {
  const vis = (e) => !!e && !e.hidden && !e.closest('[hidden]') && getComputedStyle(e).display !== 'none';
  const out = [...document.querySelectorAll('.call-out')].some(vis);
  return out || vis(document.getElementById('call-ring')) || vis(document.getElementById('call-view'));
});

const choisir = (b, prenom) => b.page.evaluate((p) => [...document.querySelectorAll('.call-person')].find((e) => e.textContent.includes(p)).click(), prenom);

test('Une conversation téléphone de 20 min, écran immobile, n’est jamais coupée', async () => {
  const b = await tablette();
  try {
    await b.toucher('#view-home .call-btn');
    await choisir(b, 'Julie');
    await b.android('onGsm', { etat: 'appel', sortant: true, uid: 'julie', name: 'Julie' });
    await b.avancer(6000); // un vrai décroché : avant 4,5 s, ce serait sa messagerie
    await b.etat({ appelGsm: { etat: 'enLigne', sortant: true, uid: 'julie', name: 'Julie' } });
    await b.android('onGsm', { etat: 'enLigne', sortant: true, uid: 'julie', name: 'Julie' });
    await b.avancer(20 * MIN);
    assert.match(await b.texte('.call-out'), /En ligne avec Julie/);
    assert.strictEqual((await b.appels('gardeFou')).length, 0);
    assert.strictEqual((await b.appels('phoneHangup')).length, 0, 'jamais raccroché');
    await sansErreur(b);
  } finally { await b.fermer(); }
});

// « Appeler » ne propose plus de visio sortante (920cdf6) : reste ce qui passe encore par internet, le SOS d'une tablette
// sans carte SIM dont la visio ne répond jamais. Depuis le 24/12, il n'y a plus 3 min de silence puis l'accueil sans un
// mot : l'écran dit que rien n'est parti, la tablette réessaie 10 min, le dit encore, et se ferme 2 min après.
test('SOS par internet (sans carte SIM), visio qui ne répond jamais : l\'écran le dit, réessaie, puis se ferme tout seul', async () => {
  const b = await ouvrir('2026-10-26T10:00:00', { telephone: false });
  try {
    await b.page.evaluate(visioImitee);
    await b.android('onPosts', lot([]));
    await b.android('onFamily', PROCHES);
    await b.avancer(500);
    await b.toucher('#sos-btn');
    await b.avancer(6000);
    assert.ok(await b.page.evaluate(() => window.__visio.appels) >= 1, 'le SOS appelle par internet');
    assert.ok(await ecranAppel(b), 'un écran de SOS est ouvert');
    await b.avancer(20000);
    assert.match(await b.texte('.call-out'), /Votre SOS n’est pas parti/);
    await b.avancer(5 * MIN);
    assert.match(await b.texte('.call-out'), /Votre SOS n’est pas parti/, 'l\'écran reste pendant les essais');
    assert.ok(await b.page.evaluate(() => window.__visio.appels) >= 4, 'un essai muet est remplacé par un neuf');
    let revenu = false;
    for (let i = 0; i < 18 && !revenu; i++) { // 10 min d'essais après l'appui, puis 2 min d'écran de fin
      await b.avancer(30000);
      revenu = await b.visible('#view-home') && !(await ecranAppel(b));
    }
    assert.ok(revenu, 'l\'accueil revient tout seul');
    assert.strictEqual(await b.page.evaluate(() => window.__visio.etat), '', 'plus aucun appel ouvert');
    const essais = await b.page.evaluate(() => window.__visio.appels);
    await b.avancer(2 * MIN);
    assert.strictEqual(await b.page.evaluate(() => window.__visio.appels), essais, 'plus aucun essai');
    assert.strictEqual((await b.appels('gardeFou')).length, 0, 'jamais un écran bloqué');
    await sansErreur(b);
  } finally { await b.fermer(); }
});

test('Le pouls part au démarrage puis toutes les 20 s (chien de garde Android)', async () => {
  const b = await tablette();
  try {
    const avant = (await b.appels('pouls')).length;
    assert.ok(avant >= 1, 'pouls au démarrage');
    await b.avancer(MIN);
    assert.strictEqual((await b.appels('pouls')).length - avant, 3);
  } finally { await b.fermer(); }
});

// Rechargement de la semaine : la nuit du samedi au dimanche vers 3 h (choix de Tanguy, 30/10).
// Le 1/11/2026 est un dimanche ; samedi 31/10 à 14 h + 12 h 59 = dimanche 2 h 59.
const chargementsDe = (b) => {
  const n = { v: 0 };
  b.page.on('framenavigated', (f) => { if (f === b.page.mainFrame()) n.v++; });
  return n;
};

test('Dimanche vers 3 h, la page repart à neuf (une fois), seulement si rien n’est en cours', async () => {
  const b = await tablette('2026-10-31T14:00:00');
  try {
    const n = chargementsDe(b);
    await b.page.clock.fastForward('12:59:00');
    await b.avancer(30 * 1000);
    assert.strictEqual(n.v, 0, 'pas avant 3 h');
    await b.avancer(2 * MIN);
    await new Promise((r) => setTimeout(r, 2000)); // le rechargement se fait après coup
    assert.strictEqual(n.v, 1, 'rechargée à 3 h');
    await b.page.evaluate(visioImitee);
    await b.android('onPosts', lot([]));
    await b.android('onFamily', PROCHES);
    await b.avancer(10 * MIN);
    await new Promise((r) => setTimeout(r, 2000));
    assert.strictEqual(n.v, 1, 'une seule fois');
  } finally { await b.fermer(); }
});

test('Les autres nuits, pas de rechargement à 3 h', async () => {
  const b = await tablette('2026-11-02T14:00:00'); // lundi : la nuit suivante est celle du mardi
  try {
    const n = chargementsDe(b);
    await b.page.clock.fastForward('12:59:00');
    await b.avancer(5 * MIN);
    await new Promise((r) => setTimeout(r, 2000));
    assert.strictEqual(n.v, 0);
  } finally { await b.fermer(); }
});

test('Pas de rechargement du dimanche pendant un appel téléphone', async () => {
  const b = await tablette('2026-10-31T14:00:00');
  try {
    const n = chargementsDe(b);
    await b.page.clock.fastForward('12:50:00');
    await b.etat({ appelGsm: { etat: 'enLigne', sortant: false, uid: 'julie', name: 'Julie' } });
    await b.android('onGsm', { etat: 'sonne', uid: 'julie', name: 'Julie' });
    await b.android('onGsm', { etat: 'enLigne', uid: 'julie', name: 'Julie' });
    await b.avancer(20 * MIN);
    await new Promise((r) => setTimeout(r, 2000));
    assert.strictEqual(n.v, 0);
  } finally { await b.fermer(); }
});

// ---------- Chaos ----------

// Tirage reproductible (graine) : un échec se rejoue à l'identique.
function hasard(graine) {
  let s = graine >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

async function chaos(graine) {
  const r = hasard(graine);
  const un = (liste) => liste[Math.floor(r() * liste.length)];
  const b = await tablette();
  const journal = [];
  try {
    for (let i = 0; i < 120; i++) {
      const geste = un(['gsm', 'gsm', 'gsm', 'android', 'toucher', 'toucher', 'toucher', 'envoi', 'visio', 'temps', 'temps', 'recharger']);
      journal.push(geste);
      if (geste === 'gsm') {
        const qui = un([{ uid: 'julie', name: 'Julie' }, { uid: null, name: '' }]);
        await b.android('onGsm', { etat: un(['sonne', 'appel', 'enLigne', 'fin', 'fin', 'bidon']), sortant: r() < 0.5, cause: un(['occupe', 'erreur', 'raccroche', undefined]), ...qui });
      } else if (geste === 'android') {
        // Ce qu'Android répond à « où en est l'appel ? » : parfois un appel, souvent rien.
        await b.etat({ appelGsm: r() < 0.3 ? { etat: un(['appel', 'enLigne', 'sonne']), uid: 'julie', name: 'Julie' } : {} });
      } else if (geste === 'toucher') {
        await b.page.evaluate((x) => {
          const vis = (e) => !e.hidden && !e.closest('[hidden]') && getComputedStyle(e).display !== 'none' && !e.disabled;
          const boutons = [...document.querySelectorAll('.call-out button, #view-home button, #call-ring button, #overlay button, #call-view button')].filter(vis);
          if (boutons.length) boutons[Math.floor(x * boutons.length)].click();
        }, r());
      } else if (geste === 'envoi') {
        await b.android('onPosts', lot([envoi()]));
      } else if (geste === 'visio') {
        await b.page.evaluate((x) => {
          const v = window.__visio;
          if (!v.onState) return;
          const etats = ['ringing', 'connected', 'ended', 'missed', 'busy', 'failed'];
          const e = etats[Math.floor(x * etats.length)];
          v.etat = e === 'connected' ? 'connecte' : e === 'ringing' ? 'actif' : '';
          v.onState(e, { uid: 'anne', name: 'Anne' });
        }, r());
      } else if (geste === 'temps') {
        await b.avancer(Math.floor(r() * 70000));
      } else if (geste === 'recharger') {
        // Page rechargée en plein milieu (rechargement du chien de garde, mémoire…).
        await b.page.reload();
        await b.page.evaluate(visioImitee);
        await b.android('onPosts', lot([]));
        await b.android('onFamily', PROCHES);
      }
      await b.avancer(200);
    }
    // Plus rien : Android sans appel, aucune visio, personne ne touche l'écran.
    await b.etat({ appelGsm: {} });
    await b.page.evaluate(() => { window.__visio.etat = ''; });
    // 7 min (avant : 5) : un SOS lancé juste avant le calme fait deux tours d'appels SIM avant l'appel par internet
    // (Tanguy, 11/12), puis le garde-fou des 3 min ; la graine 1 dépassait les 5 min de 10 s.
    await b.avancer(7 * MIN);
    assert.ok(!(await ecranAppel(b)), `écran d'appel resté affiché (graine ${graine}, gestes : ${journal.join(' ')})`);
    await sansErreur(b);
  } finally { await b.fermer(); }
}

for (const graine of [1, 29, 1029, 2026, 77]) {
  test(`Chaos (graine ${graine}) : 120 événements dans le désordre, puis l’écran d’appel finit toujours par se fermer`, () => chaos(graine));
}
