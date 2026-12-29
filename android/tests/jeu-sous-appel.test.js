'use strict';
// 25/12 (croisements joués par Fable) : pendant un appel, un rappel ou une photo, la partie de cartes attend sous l'écran ;
// et « Branchez vite la tablette » se voit aussi pendant un appel, sans couvrir un bouton ni un nom.
const { test } = require('node:test');
const assert = require('node:assert');
const { ouvrir, envoi, lot } = require('./banc');

const PROCHES = { faces: {}, birthdays: [], people: [{ uid: 'julie', name: 'Julie', tel: '0612345678', responsable: true }] };
const JULIE = { sortant: false, numero: '0612345678', uid: 'julie', name: 'Julie' };
const OPTIONS = { options: { lecture: true, sos: true, jeux: { paires: true, mots: true } } };

async function demarrer(reglages) {
  const b = await ouvrir('2026-12-28T15:00:00', { telephone: true, push: true, ...reglages });
  await b.android('onStatus', { state: 'ok' });
  await b.android('onPosts', lot([], OPTIONS));
  await b.android('onFamily', PROCHES);
  await b.avancer(8000);
  return b;
}
async function gsm(b, etat, qui) {
  const fini = etat === 'fin';
  await b.etat({ appelGsm: fini ? {} : { etat, ...(qui || JULIE) } });
  await b.android('onGsm', { etat, ...(fini ? { cause: 'raccroche' } : {}), ...(qui || JULIE) });
}
async function jeu(b, id) {
  await b.toucher('.jeux-btn'); await b.avancer(500);
  await b.toucher('[data-loisir=jeux]'); await b.avancer(400);
  await b.toucher('[data-jeu=' + id + ']'); await b.avancer(4000);
}
// La partie telle qu'elle est gardée dans la tablette.
const partie = (b, id) => b.page.evaluate((j) => {
  const g = JSON.parse(localStorage.getItem('papote.jeux') || '{}');
  return JSON.stringify(((g.parties || {})[j] || {}).s || null);
}, id);
// Ce qui est posé et la main de Mamie, sans la consigne : « Belote ! » s'y efface tout seul après 3,5 s, appel ou pas.
const table = (b) => b.page.evaluate(() => {
  const consigne = document.querySelector('#view-jeux .jx-aide').innerText;
  return document.querySelector('#view-jeux').innerText.replace(consigne, '').replace(/\s+/g, ' ');
});

// Belote : Mamie prend, puis joue une carte ; c'est alors aux autres.
async function belotePresqueJouee(b) {
  await jeu(b, 'belote');
  await b.toucher('[data-niveau=classique]'); await b.avancer(600);
  await b.page.evaluate(() => { const p = [...document.querySelectorAll('#view-jeux button')].find((e) => /Prendre/.test(e.innerText)); if (p) p.click(); });
  await b.avancer(6000);
  await b.page.evaluate(() => { for (const c of document.querySelectorAll('#view-jeux .jx-carte-main')) c.click(); });
  await b.avancer(300);
}

test('belote : rien ne se joue sous un appel d’une minute, puis la donne reprend toute seule', async () => {
  const b = await demarrer();
  try {
    await belotePresqueJouee(b);
    await gsm(b, 'sonne');
    await b.avancer(1000);
    const avant = await table(b);
    await b.avancer(3000);
    await gsm(b, 'enLigne');
    await b.avancer(60000);
    assert.strictEqual(await table(b), avant, 'la donne a continué sous l’appel');
    await gsm(b, 'fin');
    await b.avancer(15000);
    assert.notStrictEqual(await table(b), avant, 'après l’appel, la partie devait reprendre');
  } finally { await b.fermer(); }
});

test('belote : une photo reçue devant le jeu fait attendre la partie aussi', async () => {
  const b = await demarrer();
  try {
    await belotePresqueJouee(b);
    await b.android('onPosts', lot([envoi()], OPTIONS));
    await b.avancer(1500);
    assert.ok(await b.visible('#overlay'), 'la photo doit être devant le jeu');
    const avant = await table(b);
    await b.avancer(20000);
    assert.strictEqual(await table(b), avant, 'la donne a continué sous la photo');
  } finally { await b.fermer(); }
});

for (const [id, coup] of [['rami', 'Rami'], ['jetons', 'Jetons']]) {
  test(coup + ' : l’ordinateur attend la fin de l’appel pour jouer', async () => {
    const b = await demarrer();
    try {
      await jeu(b, id);
      await b.toucher('[data-niveau=classique]');
      // Mamie pioche (et jette, au rami) : c'est à l'ordinateur.
      if (id === 'jetons') {
        await b.toucher('.jx-finir');
        // Le jeton pioché peut permettre de poser (règle du 25/12) : c'est alors encore à Mamie, qui dit « J'ai fini ».
        if (await b.visible('.jx-finir')) await b.toucher('.jx-finir');
      } else { await b.toucher('[data-rami=pioche]'); await b.toucher('.jx-carte-main'); await b.toucher('.jx-jeter'); }
      await b.avancer(200);
      const avant = await partie(b, id);
      assert.match(avant, /"tour":1/, 'c’est à l’ordinateur');
      await gsm(b, 'sonne');
      await b.avancer(3000);
      await gsm(b, 'enLigne');
      await b.avancer(20000);
      assert.strictEqual(await partie(b, id), avant, 'l’ordinateur a joué sous l’appel');
      await gsm(b, 'fin');
      await b.avancer(15000);
      assert.notStrictEqual(await partie(b, id), avant, 'après l’appel, l’ordinateur devait jouer');
    } finally { await b.fermer(); }
  });
}

test('Jetons : pioche vide et rien à poser, le tour de Mamie ne passe pas tout seul sous un appel', async () => {
  const b = await demarrer();
  try {
    await jeu(b, 'jetons');
    await b.toucher('[data-niveau=classique]');
    await b.page.evaluate(() => {
      const g = JSON.parse(localStorage.getItem('papote.jeux')), s = g.parties.jetons.s;
      s.pioche = []; s.table = []; s.tour = 0; s.aPose = [false, false];
      s.mains = [[{ id: 901, v: 4, c: 'B' }, { id: 902, v: 9, c: 'R' }], [{ id: 903, v: 5, c: 'N' }, { id: 904, v: 8, c: 'V' }]];
      g.parties.jetons.commence = true;
      localStorage.setItem('papote.jeux', JSON.stringify(g));
    });
    await b.page.reload();
    await b.android('onStatus', { state: 'ok' });
    await b.android('onPosts', lot([], OPTIONS));
    await b.android('onFamily', PROCHES);
    await b.avancer(8000);
    await b.toucher('.jeux-btn');
    await b.avancer(500);
    const avant = await partie(b, 'jetons');
    assert.match(avant, /"tour":0/);
    await gsm(b, 'sonne');
    await b.avancer(2000);
    await gsm(b, 'enLigne');
    await b.avancer(20000);
    assert.strictEqual(await partie(b, 'jetons'), avant, 'le tour a passé sous l’appel');
    await gsm(b, 'fin');
    await b.avancer(20000);
    assert.notStrictEqual(await partie(b, 'jetons'), avant, 'après l’appel, la partie devait finir');
  } finally { await b.fermer(); }
});

for (const id of ['dames', 'dominos']) {
  test(id + ' : l’ordinateur attend la fin de l’appel pour jouer', async () => {
    const b = await demarrer();
    try {
      await jeu(b, id);
      await b.toucher('[data-niveau=classique]');
      await b.avancer(1500);
      // Mamie joue (« Aide-moi » choisit le coup) ou pioche, jusqu'à ce que ce soit à l'ordinateur.
      for (let i = 0; i < 12 && !/"tour":1/.test(await partie(b, id)); i++) {
        await b.page.evaluate((dames) => {
          const toucher = (s) => { const e = document.querySelector(s); if (e) e.click(); return !!e; };
          if (dames) { toucher('.jx-aide-moi'); toucher('.jx-da-but.conseil') || toucher('.jx-da-but'); return; }
          if (toucher('.jx-piocher:not([hidden])')) return;
          if (!document.querySelector('.jx-do-table .jx-do-pose')) { toucher('.jx-carte-main.choisie'); return; }
          toucher('.jx-aide-moi'); toucher('.jx-do-but.conseil');
        }, id === 'dames');
      }
      const avant = await partie(b, id);
      assert.match(avant, /"tour":1/, 'c’est à l’ordinateur');
      await gsm(b, 'sonne');
      for (let i = 0; i < 40; i++) await b.avancer(500);
      assert.strictEqual(await partie(b, id), avant, 'l’ordinateur a joué sous l’appel');
      await gsm(b, 'fin');
      for (let i = 0; i < 30; i++) await b.avancer(500);
      assert.notStrictEqual(await partie(b, id), avant, 'après l’appel, l’ordinateur devait jouer');
    } finally { await b.fermer(); }
  });
}

// L'étiquette est devant l'appel (rien ne la couvre) et ne touche ni un bouton, ni un nom, ni la petite image de Mamie.
const etiquette = (b) => b.page.evaluate(() => {
  const e = document.querySelector('.power-banner');
  if (!e || !e.offsetParent && getComputedStyle(e).position !== 'fixed' || e.hasAttribute('hidden')) return { vue: false };
  const r = e.getBoundingClientRect();
  const dessus = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
  const gene = [];
  for (const x of document.querySelectorAll('.call-out button, .call-out .call-title, .call-out .call-sub, #call-ring button, #call-ring p, #call-view button, #call-local, #micro-coupe')) {
    const q = x.getBoundingClientRect();
    if (q.width && q.height && q.left < r.right && q.right > r.left && q.top < r.bottom && q.bottom > r.top) gene.push(x.id || x.className);
  }
  return { vue: r.width > 0 && !!dessus && e.contains(dessus), texte: e.textContent.trim(), gene };
});
const VUE = { vue: true, texte: 'Branchez vite la tablette', gene: [] };

test('batterie presque vide pendant un appel par la carte SIM : dit devant l’appel, retiré avec lui ou au branchement', async () => {
  const b = await demarrer({ secteur: false, niveau: 8 });
  const LONG = { ...JULIE, uid: 'mc', name: 'Marie-Christine' };
  try {
    for (const qui of [JULIE, LONG]) {
      await gsm(b, 'sonne', qui);
      await b.avancer(2000);
      assert.deepStrictEqual(await etiquette(b), VUE, 'sonnerie, ' + qui.name);
      await gsm(b, 'enLigne', qui);
      await b.avancer(3000);
      assert.deepStrictEqual(await etiquette(b), VUE, 'en ligne, ' + qui.name);
      await gsm(b, 'fin', qui);
      await b.avancer(12000);
      assert.strictEqual(await b.page.evaluate(() => document.querySelector('.power-banner').parentNode.id), 'view-home', 'l’appel fini, elle revient à l’accueil');
    }
    await gsm(b, 'sonne');
    await b.avancer(1000);
    await b.etat({ secteur: true });
    await b.android('onPower', { plugged: true });
    assert.ok(!(await b.visible('.power-banner')), 'branchée : elle part tout de suite');
  } finally { await b.fermer(); }
});

test('batterie presque vide pendant un appel vidéo : ni sur la petite image de Mamie, ni sur « a coupé son micro »', async () => {
  const b = await demarrer({ secteur: false, niveau: 8 });
  try {
    await b.avancer(16000);
    for (const gauche of [false, true]) for (const micro of [false, true]) {
      await b.page.evaluate(([g, m]) => {
        document.body.classList.toggle('cam-left', g);
        const l = document.getElementById('micro-coupe');
        l.textContent = 'Marie-Christine a coupé son micro';
        l.toggleAttribute('hidden', !m);
        document.getElementById('call-view').removeAttribute('hidden');
        document.getElementById('call-out-hangup').removeAttribute('hidden');
      }, [gauche, micro]);
      await b.avancer(500);
      assert.deepStrictEqual(await etiquette(b), VUE, 'caméra à gauche : ' + gauche + ', micro coupé : ' + micro);
    }
  } finally { await b.fermer(); }
});

test('batterie presque vide pendant le SOS : rien ne vient sur ses écrans', async () => {
  const b = await demarrer({ secteur: false, niveau: 8 });
  try {
    await b.avancer(16000);
    await b.toucher('.sos-btn');
    await b.avancer(2000);
    assert.ok(await b.visible('.call-out'), 'l’écran du SOS doit être ouvert');
    assert.strictEqual((await etiquette(b)).vue, false);
    await b.avancer(20000);
    assert.strictEqual((await etiquette(b)).vue, false);
  } finally { await b.fermer(); }
});
