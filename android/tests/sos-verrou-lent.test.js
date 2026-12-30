// SOS sans réseau, correction 5ccb71ee (branche m1w1xp) : relecture Fable du 24/12 au soir.
// Tablette verrouillée, « Fermer » pendant l'attente, puis le réseau revient LENTEMENT (l'écriture de l'appel met 5 s).
// appels.js coupe tout appel en cours quand la tablette est en pause ou verrouillée (veille toutes les 2 s) : l'essai
// du SOS, parti derrière le verrou, était coupé avant d'avoir sonné.
// Lancement : node --test android/tests/
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { ouvrir, lot } = require('./banc');

const BOX = { telephone: false, reseau: { wifi: 'Box', internet: false, mobile: false, sim: false, via: 'wifi' } };
const FAMILLE = {
  ...BOX, firebase: true, code: 'ABCD2345',
  base: {
    'invites/ABCD2345': { fid: 'F1', kind: 'tablette' },
    'families/F1': { name: 'Mamie' },
    'families/F1/members/julie': { name: 'Julie', role: 'famille', status: 'active' },
  },
};
const PROCHES = { faces: {}, birthdays: [], people: [{ uid: 'julie', name: 'Julie', tel: '', responsable: true }] };
// Le même faux Firebase, avec une transaction qui met window.__lenteur millisecondes à répondre.
const LENT = fs.readFileSync(path.join(__dirname, 'faux-firebase.js'), 'utf8')
  .replace('const r = await fn(tx);', 'const r = await fn(tx); if (window.__lenteur) await new Promise((ok) => setTimeout(ok, window.__lenteur));');
assert.ok(/__lenteur/.test(LENT), 'faux-firebase.js a changé : adapter la preuve');

const couper = (b) => b.page.evaluate(() => {
  window.__ecrireVrai = window.__fs.ecrire.bind(window.__fs);
  window.__fs.ecrire = (chemin, donnees) => {
    if (/^families\/F1\/calls\/[^/]+$/.test(chemin)) { const e = new Error('hors ligne'); e.code = 'unavailable'; throw e; }
    return window.__ecrireVrai(chemin, donnees);
  };
});
const appelsEcrits = (b) => b.page.evaluate(() => [...window.__fs.docs.keys()].filter((k) => /^families\/F1\/calls\/[^/]+$/.test(k)));
const ecran = async (b) => ((await b.visible('.call-out')) ? (await b.texte('.call-out')).replace(/\s+/g, ' ').trim() : '(accueil)');

async function jouer(verrou) {
  const options = verrou ? { perdue: true } : {};
  const b = await ouvrir('2026-10-26T10:00:00', FAMILLE);
  try {
    await b.page.route('**/vendor/firebase/*', (route) => route.fulfill({ body: LENT, contentType: 'text/javascript' }));
    await b.page.reload();
    await b.android('onPosts', lot([], options));
    await b.android('onFamily', PROCHES);
    await b.avancer(4000);
    await couper(b);
    await b.toucher(verrou ? '.perdue-sos' : '#sos-btn');
    await b.avancer(5500);
    await b.patienter(1500);
    assert.match(await ecran(b), /Votre SOS n’est pas parti/);
    await b.avancer(1000);
    await b.toucher('.urgence-fermer');
    // Le réseau revient, lent : l'écriture de l'appel met 5 secondes.
    await b.page.evaluate(() => { window.__fs.ecrire = window.__ecrireVrai; window.__lenteur = 5000; });
    await b.etat({ reseau: { ...BOX.reseau, internet: true } });
    for (let i = 0; i < 8; i++) { await b.avancer(5000); await b.patienter(400); }
    const ids = await appelsEcrits(b);
    const etats = [];
    for (const id of ids) etats.push((await b.lire(id)).state);
    assert.ok(etats.includes('ringing') && /Ça sonne/.test(await ecran(b)),
      'le SOS devait sonner au retour du réseau ; appels écrits : ' + JSON.stringify(etats) + ' ; écran : ' + await ecran(b));
  } finally { await b.fermer(); }
}

test('1. Témoin, tablette non verrouillée : réseau lent au retour, le SOS sonne', () => jouer(false));
test('2. Tablette verrouillée : réseau lent au retour, le SOS sonne aussi', () => jouer(true));
