// « Loisirs » (24/12) : menu, météo de la semaine avec le saint du jour, quiz (niveaux, parties, médailles, Aide-moi).
// Vérifié : les 900 questions sont bien formées, tout se lit en entier (aucun texte coupé), une partie va jusqu'à la
// médaille, le score est gardé, on n'écrit jamais « faux », la partie commencée se rouvre, rien ne plante.
// Lancement : node --test android/tests/loisirs.test.js
// CAPTURES=dossier : enregistre au passage les vrais écrans (1340x800, double définition).
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { ouvrir, lot, envoi } = require('./banc');

const ASSETS = path.join(__dirname, '..', 'app', 'src', 'main', 'assets');
const donnees = { window: {} };
for (const f of ['loisirs-questions.js', 'loisirs-saints.js']) vm.runInNewContext(fs.readFileSync(path.join(ASSETS, f), 'utf8'), donnees);
const { PapoteQuestions: QUESTIONS, PapoteSaints: SAINTS } = donnees.window;

const PROCHES = { faces: {}, birthdays: [], people: [{ uid: 'julie', name: 'Julie', tel: '0612345678', responsable: true }] };
const JEUX = { options: { lecture: true, sos: true, meteo: true, rappelsAccueil: true, jeux: { paires: true, mots: true } } };
const METEO = {
  current: { temperature_2m: 9.4, weather_code: 2, is_day: 1 },
  daily: {
    time: ['2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03', '2027-01-04'],
    weather_code: [2, 0, 61, 3, 71, 45, 95], temperature_2m_max: [11.2, 12, 8.6, -10.4, 1, 6, 10], temperature_2m_min: [1, 2, 3, 4, 5, 6, 7],
  },
};

async function demarrer(quand, meteo, options) {
  const b = await ouvrir(quand || '2026-12-29T10:00:00', { telephone: true });
  await b.android('onStatus', { state: 'ok' });
  await b.android('onPosts', lot(Array.from({ length: 4 }, () => envoi({ seen: true })), options || JEUX));
  await b.android('onFamily', PROCHES);
  if (meteo) await b.android('onWeather', meteo);
  await b.avancer(2500);
  await b.toucher('.jeux-btn');
  await b.avancer(500);
  return b;
}
const erreurs = async (b) => (await b.appels('erreurJS')).concat(await b.appels('logError')).map((a) => a.args.join(' '));
const quiz = (b) => b.page.evaluate(() => window.PapoteLoisirs.etatQuiz());
const textes = (b, s) => b.page.evaluate((x) => [...document.querySelectorAll('#view-jeux ' + x)].map((e) => e.textContent.trim()), s);
// Rien ne dépasse de sa boîte ni de l'écran.
const debords = (b) => b.page.evaluate(() => (document.getAnimations().forEach((a) => { try { a.finish(); } catch (e) { /* sans fin */ } }), [...document.querySelectorAll('#view-jeux, #view-jeux *')].filter((e) => {
  if (e.closest('svg') || e.closest('.lz-confettis') || (e.parentNode.closest && e.parentNode.closest('.lz-air'))) return false; // décor
  const r = e.getBoundingClientRect(), p = e.closest('.lz-carte, .lz-reponse, .jx-btn, .jx-tuile, .lz-question');
  if (!r.width) return false;
  if (r.right > innerWidth + 1 || r.bottom > innerHeight + 1 || r.left < -1 || r.top < -1) return true;
  if (!p || p === e) return e.scrollWidth > e.clientWidth + 2 && e.clientWidth > 0 && getComputedStyle(e).display !== 'inline';
  const q = p.getBoundingClientRect();
  return r.right > q.right + 1 || r.left < q.left - 1 || r.bottom > q.bottom + 1 || r.top < q.top - 1;
}).map((e) => (e.className || e.tagName) + ' « ' + e.textContent.slice(0, 40) + ' »')));
async function capture(b, nom) {
  assert.deepStrictEqual(await debords(b), [], nom + ' : rien ne dépasse');
  if (!process.env.CAPTURES) return;
  // Les fondus suivent la vraie heure, pas l'horloge du banc.
  await b.page.evaluate(() => document.getAnimations().forEach((a) => { try { a.finish(); } catch (e) { /* animation sans fin */ } }));
  const cdp = await b.page.context().newCDPSession(b.page);
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1340, height: 800, deviceScaleFactor: 2, mobile: false });
  await b.page.screenshot({ path: path.join(process.env.CAPTURES, nom + '.png') });
  await cdp.send('Emulation.clearDeviceMetricsOverride');
}
async function repondre(b, juste) {
  await b.avancer(600);
  const { bonne } = await quiz(b);
  await b.toucher(`.lz-reponse:nth-child(${(juste ? bonne : (bonne + 1) % 3) + 1})`);
  await b.avancer(600);
}
async function jouer(b, justes) {
  for (let i = 0; i < 10; i++) { await repondre(b, i < justes); await b.toucher('.lz-fort'); }
  await b.avancer(600);
}

test('questions et saints : 3 niveaux, 30 parties de 10 questions de thèmes différents, aucune en double ; 366 jours', () => {
  const vues = new Set();
  assert.deepStrictEqual([...QUESTIONS.niveaux].map((n) => n.nom), ['Classique', 'Relevé', 'Expert']);
  for (const n of QUESTIONS.niveaux) for (let k = 0; k < 30; k++) {
    const p = QUESTIONS.partie(n.id, k);
    assert.strictEqual(p.length, 10, `${n.nom} ${k + 1}`);
    assert.strictEqual(new Set([...p].map((q) => q.theme)).size, 10);
    for (const q of p) {
      assert.ok(!vues.has(q.q), 'en double : ' + q.q); vues.add(q.q);
      const r = [q.bonne, ...q.autres];
      assert.ok(r.every((x) => x.trim() === x && x.length > 0) && new Set(r.map((x) => x.toLowerCase())).size === 3, q.q);
      assert.ok(!/['"]/.test(q.q + r.join('')), 'apostrophes françaises : ' + q.q);
      // Une phrase à raconter après chacune des 100 premières questions du premier niveau.
      if (n.id === 'facile' && k < 10) assert.ok(q.plus && q.plus.length <= 90 && /[.!]$/.test(q.plus) && !/['"]/.test(q.plus), 'phrase : ' + q.q);
    }
  }
  assert.strictEqual(vues.size, 900);
  [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31].forEach((l, m) => {
    for (let j = 1; j <= l; j++) assert.ok(SAINTS.du(m, j), `${j}/${m + 1}`);
    assert.strictEqual(SAINTS.du(m, l + 1), '');
  });
  assert.strictEqual(SAINTS.du(11, 24), 'Sainte Adèle');
  assert.strictEqual(SAINTS.du(11, 25), 'Noël');
});

// Règle de Tanguy (24/12) : jamais de défilement au doigt, toujours des boutons. Ce qui ne tient pas passe en pages.
test('jamais de défilement au doigt dans Loisirs et les jeux', () => {
  for (const f of ['loisirs.css', 'jeux.css']) {
    assert.doesNotMatch(fs.readFileSync(path.join(ASSETS, f), 'utf8'), /overflow(-[xy])?\s*:\s*(auto|scroll)|overflow-scrolling/, f);
  }
});

test('menu Loisirs : défi, Jeux, Journal du jour, Météo, Quiz ; « Accueil » en haut à droite, « Retour » en bas à gauche, partout au même endroit ; météo coupée par la famille : pas de tuile', async () => {
  const b = await demarrer(null, METEO);
  try {
    assert.deepStrictEqual(await textes(b, '.lz-tuile .jx-nom'), ['Le défi du jour', 'Jeux', 'Journal du jour', 'Météo', 'Quiz']);
    await capture(b, 'vrai-1-menu');
    const place = (s) => b.page.evaluate((x) => { const r = document.querySelector(x).getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom].map(Math.round); }, s);
    const accueil = await place('.jx-accueil');
    assert.ok(accueil[1] < 60 && accueil[2] > await b.page.evaluate(() => innerWidth) - 60, 'en haut à droite');
    assert.strictEqual(await b.visible('.jx-bas'), false, 'les tuiles prennent toute la place');
    await b.toucher('[data-loisir=jeux]');
    await b.toucher('[data-jeu=mots]');
    await b.toucher('[data-niveau=classique]');
    await b.avancer(500);
    assert.deepStrictEqual(await place('.jx-accueil'), accueil, 'dans un jeu');
    await b.toucher('.jx-bas .jx-btn'); // Retour : le choix du niveau
    assert.deepStrictEqual(await place('.jx-accueil'), accueil, 'choix du niveau');
    await b.toucher('.jx-bas .jx-btn'); // Retour : les jeux
    await b.toucher('.jx-bas .jx-btn'); // Loisirs
    for (const quoi of ['defi', 'jeux', 'journal', 'meteo', 'quiz']) {
      await b.toucher(`[data-loisir=${quoi}]`);
      await b.avancer(500);
      assert.deepStrictEqual(await place('.jx-accueil'), accueil, quoi);
      assert.strictEqual(await b.texte('.jx-bas .jx-btn'), 'Retour', quoi);
      assert.ok((await place('.jx-bas .jx-btn'))[0] < 60, quoi + ' : « Retour » contre le bord gauche');
      assert.deepStrictEqual(await debords(b), [], quoi);
      await b.toucher('.jx-bas .jx-btn');
      await b.avancer(500);
      assert.strictEqual((await textes(b, '.lz-tuile')).length, 5, 'retour au menu Loisirs');
    }
    await b.toucher('.jx-accueil');
    assert.ok(await b.visible('#view-home'));
    await b.android('onPosts', lot([], { options: { ...JEUX.options, meteo: false } }));
    await b.toucher('.jeux-btn');
    assert.deepStrictEqual(await textes(b, '.lz-tuile .jx-nom'), ['Le défi du jour', 'Jeux', 'Journal du jour', 'Quiz']);
    assert.deepStrictEqual(await erreurs(b), []);
  } finally { await b.fermer(); }
});

test('météo : le jour, le saint, six jours suivants (nouvel an compris) ; vieille météo ou pas de météo sans rien inventer', async () => {
  let b = await demarrer(null, METEO);
  try {
    await b.toucher('[data-loisir=meteo]');
    await b.avancer(500);
    assert.deepStrictEqual(await textes(b, '.lz-aujourdhui > *:not(.lz-air)'), ['Mardi29 décembre', '9°', 'Saint David']);
    assert.deepStrictEqual(await textes(b, '.lz-semaine .lz-jour'), ['Mercredi', 'Jeudi', 'Vendredi', 'Samedi', 'Dimanche', 'Lundi']);
    assert.deepStrictEqual(await textes(b, '.lz-semaine .lz-degres'), ['12°', '9°', '-10°', '1°', '6°', '10°']);
    await capture(b, 'vrai-2-meteo');
    // Une météo neuve arrive pendant qu'on regarde : l'écran suit.
    await b.android('onWeather', { ...METEO, current: { ...METEO.current, temperature_2m: 14 } });
    assert.strictEqual(await b.texte('.lz-aujourdhui .lz-degres'), '14°');
    // Ancien format (sans dates, deux jours) : demain seulement.
    const vieux = JSON.parse(JSON.stringify(METEO)); delete vieux.daily.time; vieux.daily.weather_code.length = 2;
    await b.android('onWeather', vieux);
    assert.deepStrictEqual(await textes(b, '.lz-semaine .lz-jour'), ['Mercredi']);
    assert.deepStrictEqual(await erreurs(b), []);
  } finally { await b.fermer(); }
  b = await demarrer('2027-01-01T10:00:00', null);
  try {
    await b.toucher('[data-loisir=meteo]');
    assert.deepStrictEqual(await textes(b, '.lz-aujourdhui > *:not(.lz-air)'), ['Vendredi1er janvier', 'Jour de l’An']);
    assert.strictEqual(await b.texte('.lz-choisir-ville'), 'Choisir ma ville');
    assert.deepStrictEqual(await debords(b), []);
    assert.deepStrictEqual(await erreurs(b), []);
  } finally { await b.fermer(); }
});

test('météo : sans ville, elle choisit la sienne par le code postal ; elle peut en changer ; ni vieille météo, ni impasse', async () => {
  const b = await demarrer('2026-12-29T10:00:00');
  const taper = async (c) => { for (const x of c) await b.toucher(`[data-chiffre="${x}"]`); };
  const derniere = async () => (await b.appels('meteoChercher')).pop().args;
  const villes = (n) => Array.from({ length: n }, (_, i) => ({ nom: i ? 'Saint-Julien-en-Saint-Alban ' + i : 'Aubenas', detail: '07200 · Ardèche', lat: 44.6, lon: 4.4 }));
  try {
    await b.toucher('[data-loisir=meteo]'); await b.avancer(500);
    assert.strictEqual(await b.texte('.lz-choisir-ville'), 'Choisir ma ville');
    assert.ok(!(await b.visible('.lz-changer-ville')));
    await capture(b, 'ville-1-sans');
    await b.toucher('.lz-choisir-ville'); await b.avancer(500);
    await taper('07200');
    assert.deepStrictEqual(await derniere(), ['07200', 1]);
    assert.strictEqual(await b.texte('.lz-ville-mot'), 'On cherche…');
    await capture(b, 'ville-2-code');
    // Rien trouvé, puis internet qui ne répond pas : on le dit, on efface et on recommence.
    await b.android('onVilles', { n: 1, villes: [] });
    assert.match(await b.texte('.lz-ville-mot'), /On ne trouve pas/);
    assert.deepStrictEqual(await debords(b), []);
    await b.toucher('[data-chiffre=Effacer]'); await taper('0');
    await b.avancer(21000);
    assert.match(await b.texte('.lz-ville-mot'), /n’a pas abouti/);
    await b.toucher('[data-chiffre=Effacer]'); await taper('0');
    await b.android('onVilles', { n: 2, villes: villes(1) }); // réponse d'avant : laissée
    assert.strictEqual(await b.texte('.lz-ville-mot'), 'On cherche…');
    await b.android('onVilles', { n: 3, villes: villes(8) }); await b.avancer(500);
    assert.strictEqual((await textes(b, '.lz-commune')).length, 6);
    assert.deepStrictEqual(await debords(b), []);
    await capture(b, 'ville-3-liste');
    await b.toucher('.df-aprespage'); await b.avancer(300);
    assert.strictEqual((await textes(b, '.lz-commune')).length, 2);
    await b.toucher('.df-avantpage'); await b.avancer(300);
    await b.toucher('.lz-commune'); await b.avancer(500);
    assert.deepStrictEqual((await b.appels('meteoChoose')).map((a) => a.args), [['Aubenas', 44.6, 4.4]]);
    assert.strictEqual(await b.texte('.lz-attente'), 'La météo arrive bientôt.');
    await b.android('onWeather', METEO); await b.avancer(500);
    assert.strictEqual(await b.texte('.lz-ma-ville'), 'Aubenas');
    assert.strictEqual((await textes(b, '.lz-semaine .lz-carte')).length, 6);
    await capture(b, 'ville-4-meteo');
    // « Changer de ville » : le temps de l'ancienne disparaît tout de suite.
    await b.toucher('.lz-changer-ville'); await b.avancer(300);
    await taper('69006');
    await b.android('onVilles', { n: 4, villes: [{ nom: 'Lyon', detail: '69006 · Rhône', lat: 45.7, lon: 4.8 }] }); await b.avancer(500);
    assert.strictEqual(await b.texte('.jx-titre'), 'C’est bien ici ?');
    await capture(b, 'ville-5-une');
    await b.toucher('.lz-commune'); await b.avancer(500);
    assert.strictEqual((await textes(b, '.lz-semaine .lz-carte')).length, 0);
    assert.strictEqual(await b.texte('.lz-ma-ville'), 'Lyon');
    assert.ok(!(await b.visible('.lz-choisir-ville')));
    assert.deepStrictEqual(await erreurs(b), []);
  } finally { await b.fermer(); }
});

test('quiz : niveau, partie 1, bonne et mauvaise réponse, Aide-moi, médaille gardée, record ; jamais « faux »', async () => {
  const b = await demarrer(null, METEO);
  try {
    await b.toucher('[data-loisir=quiz]');
    await b.avancer(500);
    assert.deepStrictEqual(await textes(b, '.lz-nom'), ['Classique', 'Relevé', 'Expert']);
    await b.toucher('[data-niveau=facile]');
    await b.avancer(500);
    assert.strictEqual((await textes(b, '[data-partie]')).length, 10);
    await b.toucher('[data-partie="1"]');
    await b.avancer(600);
    await capture(b, 'vrai-5-question');
    // Les trois réponses de la même couleur.
    const couleurs = () => b.page.evaluate(() => [...document.querySelectorAll('.lz-reponse')].map((e) => getComputedStyle(e).backgroundColor));
    assert.strictEqual(new Set(await couleurs()).size, 1);
    // « Aide-moi » enlève une mauvaise réponse, l'étoile compte quand même.
    await b.toucher('.lz-aide');
    await b.avancer(600);
    const q = await quiz(b);
    const retiree = await b.page.evaluate(() => [...document.querySelectorAll('.lz-reponse')].findIndex((e) => e.className.includes('retiree')));
    assert.ok(retiree >= 0 && retiree !== q.bonne);
    assert.ok(!(await b.visible('.lz-aide')), 'une seule aide par question');
    await capture(b, 'vrai-6-aide-moi');
    await repondre(b, true);
    assert.strictEqual((await quiz(b)).etoiles, 1);
    await capture(b, 'vrai-7-bonne-reponse');
    assert.strictEqual(await b.visible('.lz-dit'), false, 'bien répondu : rien à préciser');
    // Répondu : retoucher une réponse ne change rien.
    await b.toucher('.lz-reponse:not(.bonne):not(.retiree)');
    assert.strictEqual((await quiz(b)).etoiles, 1);
    await b.toucher('.lz-fort');
    await repondre(b, false);
    assert.strictEqual((await quiz(b)).etoiles, 1);
    assert.strictEqual(await b.page.evaluate(() => document.querySelectorAll('.lz-reponse.bonne').length), 1, 'la bonne est montrée');
    // Pas la bonne : dit en toutes lettres et par une croix, pas seulement par la couleur (Tanguy, 29/12).
    assert.strictEqual(await b.texte('.lz-theme'), 'Ce n’était pas ça');
    assert.strictEqual(await b.texte('.lz-reponse.touchee .lz-dit'), 'Votre réponse');
    assert.strictEqual(await b.texte('.lz-reponse.bonne .lz-dit'), 'La bonne réponse');
    assert.ok(await b.visible('.lz-reponse.touchee .lz-coche'));
    assert.doesNotMatch(await b.texte('#view-jeux'), /faux|perdu|erreur|dommage/i);
    // « Accueil » puis « Loisirs » : la question en cours est toujours là, aussi après un redémarrage de la page.
    await b.toucher('.jx-accueil');
    await b.page.reload();
    await b.android('onWeather', METEO);
    await b.android('onStatus', { state: 'ok' });
    await b.android('onPosts', lot([], JEUX));
    await b.android('onFamily', PROCHES);
    await b.avancer(6000);
    await b.toucher('.jeux-btn');
    await b.avancer(600);
    assert.strictEqual((await quiz(b)).question, 2);
    assert.ok(await b.visible('.lz-reponse.bonne'));
    await b.toucher('.lz-fort');
    for (let i = 0; i < 8; i++) { await repondre(b, i < 5); await b.toucher('.lz-fort'); }
    await b.avancer(600);
    assert.strictEqual(await b.texte('.lz-bravo'), 'Médaille de bronze !');
    assert.strictEqual(await b.texte('.lz-score'), '6 sur 10');
    // Rejouer et faire mieux : or et record ; refaire moins bien ne retire rien.
    await b.toucher('.lz-rejouer');
    await jouer(b, 9);
    assert.strictEqual(await b.texte('.lz-bravo'), 'Médaille d’or !');
    assert.strictEqual(await b.texte('.lz-record'), 'Nouveau record !');
    await capture(b, 'vrai-8-medaille-or');
    await b.toucher('.lz-rejouer');
    await jouer(b, 2);
    assert.strictEqual(await b.texte('.lz-bravo'), 'Partie terminée');
    assert.strictEqual(await b.texte('.lz-record'), 'Meilleur score : 9');
    assert.deepStrictEqual(await debords(b), []);
    await b.toucher('.lz-fort'); // Partie suivante
    await jouer(b, 7);
    await b.toucher('.lz-fort');
    await jouer(b, 5);
    await b.toucher('.lz-retour');
    await b.avancer(600);
    assert.strictEqual(await b.page.evaluate(() => document.querySelector('.lz-suite').getAttribute('data-partie')), '4', 'la suite est mise en avant');
    await capture(b, 'vrai-4-parties');
    // Les 30 parties, dix par dix ; on revient sur la dizaine de la partie jouée.
    const numeros = async () => (await textes(b, '[data-partie] .lz-num')).join(' ');
    const pages = () => b.page.evaluate(() => ['.df-avantpage', '.df-aprespage'].map((q) => document.querySelector(q).style.visibility !== 'hidden'));
    assert.deepStrictEqual(await pages(), [false, true]);
    for (const [bouton, premiers, ou] of [['.df-aprespage', '11 12', [true, true]], ['.df-aprespage', '21 22', [true, false]], ['.df-avantpage', '11 12', [true, true]], ['.df-avantpage', '1 2', [false, true]]]) {
      await b.toucher(bouton);
      await b.avancer(500);
      assert.ok((await numeros()).startsWith(premiers + ' '), await numeros());
      assert.deepStrictEqual(await pages(), ou);
      assert.deepStrictEqual(await debords(b), []);
    }
    await b.toucher('.df-aprespage');
    await b.toucher('[data-partie="12"]');
    assert.strictEqual(await b.texte('.lz-retour'), 'Retour');
    await b.toucher('.lz-retour');
    assert.ok((await numeros()).startsWith('11 '));
    await b.toucher('.lz-retour');
    await b.avancer(600);
    assert.deepStrictEqual(await textes(b, '.lz-compte'), ['3 médailles', '', '']);
    await capture(b, 'vrai-3-niveaux');
    assert.deepStrictEqual(JSON.parse(await b.page.evaluate(() => localStorage.getItem('papote.quiz'))).scores.facile, [9, 7, 5]);
    assert.deepStrictEqual(await erreurs(b), []);
  } finally { await b.fermer(); }
});

// Un essai par niveau : 300 questions chacun, avant et après la réponse.
for (const n of ['facile', 'moyen', 'difficile']) test(`quiz ${n} : les 300 questions tiennent en entier ; un toucher trop rapide ne répond pas ; 30 médailles`, async () => {
  const b = await demarrer(null, METEO);
  const clic = (s) => b.page.evaluate((x) => document.querySelector(x).click(), s);
  try {
    await b.toucher('[data-loisir=quiz]');
    await b.avancer(500);
    await clic(`[data-niveau=${n}]`);
    const mauvais = [];
    for (let k = 1; k <= 30; k++) {
      if (k === 11 || k === 21) await clic('.df-aprespage');
      await clic(`[data-partie="${k}"]`);
      if (k === 1) {
        await clic('.lz-reponse');
        assert.ok(!(await b.visible('.lz-fort')), 'doigt encore posé : pas de réponse');
      }
      for (let i = 0; i < 10; i++) {
        await b.avancer(450);
        mauvais.push(...(await debords(b)));
        await clic(`.lz-reponse:nth-child(${(await quiz(b)).bonne + 1})`);
        mauvais.push(...(await debords(b)));
        await b.avancer(450);
        await clic('.lz-fort');
      }
      await clic('.lz-retour');
    }
    await clic('.lz-retour');
    assert.deepStrictEqual([...new Set(mauvais)], []);
    assert.ok((await textes(b, '.lz-compte')).includes('30 médailles'));
    assert.deepStrictEqual(await erreurs(b), []);
  } finally { await b.fermer(); }
});

test('le soir : le quiz et la météo passent en sombre', async () => {
  const b = await demarrer('2026-12-29T21:30:00', METEO);
  try {
    assert.ok(await b.page.evaluate(() => document.body.classList.contains('night')));
    await b.toucher('[data-loisir=meteo]');
    await b.avancer(500);
    await capture(b, 'vrai-9-meteo-soir');
    await b.toucher('.lz-retour');
    await b.toucher('[data-loisir=quiz]');
    await b.toucher('[data-niveau=moyen]');
    await b.toucher('[data-partie="1"]');
    await repondre(b, false);
    await capture(b, 'vrai-10-quiz-soir');
    assert.deepStrictEqual(await erreurs(b), []);
  } finally { await b.fermer(); }
});

test('animations : rien ne reste après, la fête s\'en va, et sans elles les jeux marchent pareil', async () => {
  for (const sans of [false, true]) {
    const b = await demarrer(null, METEO);
    try {
      if (sans) await b.page.evaluate(() => { delete Element.prototype.animate; });
      await b.toucher('[data-loisir=jeux]');
      await b.toucher('[data-jeu=paires]');
      await b.toucher('[data-niveau=classique]');
      const cles = await b.page.evaluate(() => [...document.querySelectorAll('.jx-face')].map((f) => f.innerHTML + f.style.backgroundImage));
      for (const c of new Set(cles)) for (const [i, x] of cles.entries()) if (x === c) await b.page.evaluate((k) => document.querySelectorAll('.jx-carte')[k].click(), i);
      await b.avancer(1700);
      assert.strictEqual(await b.visible('.an-fete'), !sans, 'la fête');
      await b.avancer(4000);
      assert.ok(!(await b.visible('.an-fete')), 'la fête est finie');
      // Partie finie, puis une neuve : pas de deuxième fête.
      await b.toucher('.jx-bas .jx-btn');
      assert.strictEqual(await b.texte('[data-niveau=classique] .lz-compte'), '9 coups');
      await b.toucher('[data-niveau=classique]');
      await b.avancer(700);
      assert.ok(!(await b.visible('.an-fete')));
      await b.toucher('.jx-bas .jx-btn');
      await b.toucher('.jx-bas .jx-btn');
      // Une donne de belote entière : aucune copie de carte oubliée, chaque carte visible une seule fois.
      await b.toucher('[data-jeu=belote]');
      await b.toucher('[data-niveau=classique]');
      for (let i = 0; i < 260 && !(await b.visible('.jx-autre')); i++) {
        await b.page.evaluate(() => { const e = document.querySelector('[data-prendre], .jx-bel-main .jx-carte-main:not(.interdite)'); if (e && /^(À vous|Prenez|Choisissez)/.test(document.querySelector('.jx-aide').textContent)) e.click(); });
        await b.avancer(950);
        const ids = await b.page.evaluate(() => [...document.querySelectorAll('.jx-corps [data-id]')].map((e) => e.getAttribute('data-id')));
        assert.strictEqual(new Set(ids).size, ids.length);
      }
      assert.ok(await b.visible('.jx-autre'), 'la donne va au bout');
      await b.avancer(5000);
      assert.strictEqual(await b.page.evaluate(() => document.querySelectorAll('.an-copie, .an-fete, .an-vol').length), 0);
      assert.deepStrictEqual(await erreurs(b), []);
    } finally { await b.fermer(); }
  }
});

test('mots mêlés : thèmes de 20 mots sans doublon, de 3 à 10 lettres', () => {
  const src = fs.readFileSync(path.join(ASSETS, 'jeux.js'), 'utf8');
  const themes = vm.runInNewContext(/var THEMES = (\[[\s\S]*?\n {2}\]);/.exec(src)[1]);
  assert.ok(themes.length >= 22);
  for (const [nom, l] of themes) {
    const m = l.split(' ');
    assert.strictEqual(new Set(m).size, 20, nom);
    assert.ok(m.every((x) => /^[A-Z]{3,10}$/.test(x)), nom);
  }
});

test('quiz : la phrase à raconter se lit en entier après chaque réponse, bonne ou non', async () => {
  const b = await demarrer();
  try {
    await b.toucher('[data-loisir=quiz]');
    await b.toucher('[data-niveau=facile]');
    for (let k = 1; k <= 10; k++) {
      await b.avancer(600);
      await b.toucher(`[data-partie="${k}"]`);
      for (let i = 0; i < 10; i++) {
        assert.deepStrictEqual(await textes(b, '.lz-plus'), [], 'rien avant la réponse');
        await repondre(b, i % 3 > 0);
        const [plus] = await textes(b, '.lz-plus');
        assert.strictEqual(plus, QUESTIONS.partie('facile', k - 1)[i].plus);
        await (k === 1 && i < 2 ? capture(b, 'vrai-7-phrase-' + i) : assert.deepStrictEqual(await debords(b), [], plus));
        await b.toucher('.lz-fort');
      }
      await b.avancer(600);
      await b.toucher('.lz-retour');
    }
    assert.deepStrictEqual(await erreurs(b), []);
  } finally { await b.fermer(); }
});

test('quiz : « Retour » au milieu d\'une partie ne perd rien, même si on en commence une autre', async () => {
  const b = await demarrer(null, METEO);
  try {
    const repondre = async () => { await b.avancer(600); const { bonne } = await b.page.evaluate(() => window.PapoteLoisirs.etatQuiz()); await b.page.evaluate((k) => document.querySelectorAll('.lz-reponse')[k].click(), bonne); };
    const retour = () => b.page.evaluate(() => [...document.querySelectorAll('.jx-bas .jx-btn')].find((e) => e.textContent === 'Retour').click());
    const etat = () => b.page.evaluate(() => window.PapoteLoisirs.etatQuiz());
    await b.toucher('[data-loisir=quiz]');
    await b.toucher('[data-niveau=facile]');
    await b.toucher('[data-partie="1"]');
    await repondre(); await b.avancer(600); await b.toucher('.jx-bas .plein');
    await repondre(); // deux étoiles, question 2 répondue
    const avant = await etat(), question = await b.texte('.lz-question h2');
    await retour();
    assert.strictEqual(await b.texte('[data-partie="1"] .lz-reprendre'), 'Reprendre');
    await b.toucher('[data-partie="2"]');
    await repondre();
    await b.toucher('.jx-accueil');
    await b.toucher('.jeux-btn');
    assert.strictEqual((await etat()).etoiles, 1, 'la partie 2, rouverte directement');
    await retour(); await retour(); await retour();
    await b.toucher('[data-loisir=quiz]');
    await b.toucher('[data-niveau=facile]');
    await b.toucher('[data-partie="1"]');
    assert.deepStrictEqual(await etat(), avant);
    assert.strictEqual(await b.texte('.lz-question h2'), question);
  } finally { await b.fermer(); }
});

// ---------- Journal du jour (loisirs-journal.js, un fichier par mois : loisirs-journal-01.js…) ----------
// MOIS=02 : les écrans d'un seul mois (la lecture des textes les prend toujours tous).
const jrn = { window: {} };
const FICHIERS_MOIS = fs.readdirSync(ASSETS).filter((f) => /^loisirs-journal-\d\d\.js$/.test(f)).sort();
for (const f of ['loisirs-journal.js', ...FICHIERS_MOIS]) vm.runInNewContext(fs.readFileSync(path.join(ASSETS, f), 'utf8'), jrn);
const { PapoteJournalMois: MOIS, PapoteJournal: JOURNAL } = jrn.window;
const TEXTES = Object.assign({}, ...Object.values(MOIS).map((m) => m.jours));
const DATES = Object.keys(TEXTES);

test('journal : dates justes, six rubriques, deux pages, longueurs, dessins, apostrophes françaises', () => {
  const titres = new Set();
  for (const f of FICHIERS_MOIS) {
    const m = f.slice(-5, -3);
    assert.ok(MOIS[m], f);
    assert.ok(Object.keys(MOIS[m].jours).every((d) => d.startsWith(m + '-')), f + ' : une date d\'un autre mois');
    for (const n of Object.keys(MOIS[m].dessins)) assert.ok(!JOURNAL.dessins[n], f + ' : dessin déjà commun, ' + n);
  }
  for (const d of DATES) {
    assert.match(d, /^(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/);
    assert.deepStrictEqual(Object.keys(TEXTES[d]).sort(), [...JOURNAL.rubriques].map((r) => r[0]).sort(), d);
    // Femme, Homme et Ce jour-là : liés à la date, et la première page le dit (Tanguy, 24/12).
    const [m, j] = d.split('-').map(Number);
    const enClair = `${j === 1 ? '1er' : j} ${['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'][m - 1]}`;
    for (const id of ['femme', 'homme', 'jour']) assert.ok(TEXTES[d][id].pages[0][1].includes(enClair), `${d} ${id} : « ${enClair} » attendu`);
    for (const [id, h] of Object.entries(TEXTES[d])) {
      assert.ok(JOURNAL.dessins[h.dessin] || MOIS[d.slice(0, 2)].dessins[h.dessin], d + ' ' + id + ' : dessin ' + h.dessin);
      assert.strictEqual(h.pages.length, 2, d + ' ' + id);
      for (const [titre, texte] of h.pages) {
        assert.ok(titre.length <= 38 && texte.length <= 235, `${d} ${id} « ${titre} » : ${titre.length}, ${texte.length}`);
        assert.ok(!/['"<>]/.test(titre + texte), d + ' ' + id + ' : ' + titre);
        assert.match(texte, /[.!?]( »)?$/);
      }
      assert.ok(!titres.has(h.pages[0][0]), 'en double : ' + h.pages[0][0]);
      titres.add(h.pages[0][0]);
    }
  }
});

test('journal : on lit tout de suite en suite, page par page, rien de coupé ; un jour sans histoires : pas de tuile', async () => {
  const serres = [];
  for (const d of DATES.filter((x) => !process.env.MOIS || x.startsWith(process.env.MOIS + '-'))) {
    const b = await demarrer(`2027-${d}T10:00:00`, METEO);
    try {
      assert.deepStrictEqual(await textes(b, '.lz-tuile .jx-nom'), ['Le défi du jour', 'Jeux', 'Journal du jour', 'Météo', 'Quiz']);
      await capture(b, `journal-${d}-00`);
      await b.toucher('[data-loisir=journal]');
      await b.avancer(500);
      assert.strictEqual(await b.texte('.jx-titre'), 'Journal du jour');
      assert.strictEqual((await textes(b, '.jx-tuile')).length, 6);
      await capture(b, `journal-${d}-01`);
      let n = 0;
      for (const [id, nom] of JOURNAL.rubriques) {
        assert.ok(!(await b.visible(`[data-rubrique=${id}] .lz-lu`)), 'pas encore lue');
        await b.toucher(`[data-rubrique=${id}]`);
        for (let p = 0; p < 2; p++) {
          await b.avancer(500);
          assert.strictEqual(await b.texte('.jx-titre'), nom);
          assert.strictEqual((await b.texte('.lz-texte h2')).replace(/\u00a0/g, ' '), TEXTES[d][id].pages[p][0]);
          assert.strictEqual(await b.texte('.lz-page-num'), `Page ${p + 1} sur 2`);
          // Titre, texte et numéro de page ne se touchent pas.
          const r = await b.page.evaluate(() => [...document.querySelectorAll('.lz-texte > *')].map((e) => [e.offsetTop, e.offsetTop + e.offsetHeight]));
          if (!(r[0][1] + 4 < r[1][0] && r[1][1] + 30 < r[2][0])) serres.push(d + ' ' + TEXTES[d][id].pages[p][0]);
          await capture(b, `journal-${d}-${10 + n++}`);
          if (!p) { assert.strictEqual(await b.texte('.lz-fort'), 'Lire la suite'); assert.ok(!(await b.visible('.lz-avant'))); await b.toucher('.lz-fort'); }
        }
        assert.ok(!(await b.visible('.lz-fort')), 'la dernière page : « Page précédente », rien d’autre à lire');
        assert.strictEqual(await b.texte('.lz-avant'), 'Page précédente');
        if (id === 'femme') {
          await b.toucher('.lz-avant');
          assert.strictEqual(await b.texte('.lz-page-num'), 'Page 1 sur 2');
          await b.toucher('.lz-fort');
        }
        await b.toucher('.lz-retour'); // de la page 2, droit au journal
        assert.strictEqual(await b.texte('.jx-titre'), 'Journal du jour');
        assert.strictEqual(await b.texte(`[data-rubrique=${id}] .lz-lu`), 'Lu');
      }
      await capture(b, `journal-${d}-22`);
      await b.toucher('.lz-retour');
      assert.strictEqual((await textes(b, '.lz-tuile')).length, 5);
      assert.deepStrictEqual(await erreurs(b), []);
    } finally { await b.fermer(); }
  }
  assert.deepStrictEqual(serres, []);
});

test('journal : même avec des lettres un peu plus larges (autre tablette), titre, texte et numéro de page ne se touchent pas', async () => {
  // Le 4 février, page 2 : sur une autre machine le titre passait sur deux lignes et le texte touchait « Page 2 sur 2 » (25/12).
  for (const [d, id] of [['02-04', 'nature'], ['04-17', 'region'], ['12-07', 'nature'], ['12-09', 'femme']]) for (const large of ['.004em', '.012em', '.02em']) {
    const b = await demarrer(`2027-${d}T10:00:00`, METEO);
    try {
      await b.page.addStyleTag({ content: `.lz-texte > * { letter-spacing: ${large}; }` });
      await b.toucher('[data-loisir=journal]');
      await b.avancer(500);
      await b.toucher(`[data-rubrique=${id}]`);
      for (let p = 0; p < 2; p++) {
        await b.avancer(500);
        const r = await b.page.evaluate(() => [...document.querySelectorAll('.lz-texte > *')].map((e) => [e.offsetTop, e.offsetTop + e.offsetHeight]));
        assert.ok(r[0][1] + 4 < r[1][0] && r[1][1] + 30 < r[2][0], `${d} ${id} page ${p + 1}, lettres ${large} : ${JSON.stringify(r)}`);
        if (!p) await b.toucher('.lz-fort');
      }
    } finally { await b.fermer(); }
  }
});

test('journal : le mois suivant est lu dès la veille, sans redémarrer la tablette', async () => {
  const b = await demarrer('2027-12-31T10:00:00', METEO);
  try {
    await b.page.waitForFunction(() => window.PapoteJournalMois && window.PapoteJournalMois['01']);
    assert.deepStrictEqual(await b.page.evaluate(() => [...document.querySelectorAll('script[src*="loisirs-journal-"]')].map((s) => s.getAttribute('src'))),
      ['loisirs-journal-12.js', 'loisirs-journal-01.js']);
  } finally { await b.fermer(); }
});
