// Mises à jour des tablettes : une version publiée que personne ne prend doit se voir (08/12). node --test
const test = require('node:test');
const assert = require('node:assert');
const m = require('./maj-tablettes');

const H = 3600e3;
const T0 = Date.UTC(2026, 11, 8, 18, 0, 0); // 8 décembre, 19 h à Paris
const flux = (stable, test) => ({ stable: { code: stable, nom: `2.99.${stable - 107}` }, test: { code: test, nom: `2.99.${test - 107}` }, erreurs: [] });
// Tablette d'avant (ne remonte que son nom de version) ou d'après (remonte canal, code, raison).
const ancienne = (cle, version, lastOnline) => ({ cle, version, lastOnline, maj: null });
const nouvelle = (cle, code, canal, lastOnline, etat) => ({ cle, version: `2.99.${code - 107}`, lastOnline, maj: { canal, code, etat: etat || null, etatLe: etat ? T0 : null } });

// Rejoue des relevés heure par heure ; rend le document et le constat de la dernière heure.
function heures(n, tablettes, f, avant = {}, debut = T0) {
  let doc = avant;
  let t = debut;
  for (let i = 0; i < n; i++) {
    t = debut + i * H;
    doc = m.releve({ tablettes: typeof tablettes === 'function' ? tablettes(t, i) : tablettes.map((x) => ({ ...x, lastOnline: x.lastOnline === 'en-ligne' ? t - 60e3 : x.lastOnline })), flux: typeof f === 'function' ? f(i) : f, avant: doc, maintenant: t });
  }
  return { doc, t, c: m.constatMaj(doc, t) };
}

test('versions comparées par nombres, pas par lettres', () => {
  assert.ok(m.comparer('2.99.132', '2.99.133') < 0);
  assert.ok(m.comparer('2.99.99', '2.99.100') < 0);
  assert.strictEqual(m.comparer('2.99.133', '2.99.133'), 0);
  assert.ok(m.comparer(null, '2.74') < 0);
  assert.ok(m.comparer('2.100', '2.99.133') > 0);
});

test('fichier de version : lu comme la tablette (avec ou sans marque d\'en-tête), refusé s\'il est incomplet', () => {
  assert.deepStrictEqual(m.lireEntree('﻿{"versionCode":240,"versionName":"2.99.133","url":"x","sha256":"y"}'), { code: 240, nom: '2.99.133' });
  assert.throws(() => m.lireEntree('{"versionCode":"240","versionName":"2.99.133"}'));
  assert.throws(() => m.lireEntree('{"versionCode":240}'));
  assert.throws(() => m.lireEntree('<html>'));
});

test('fluxEnLigne : un fichier qui ne répond pas est noté, l\'autre reste lu', async () => {
  const chercher = async (url) => (url.endsWith('version.json')
    ? { ok: true, text: async () => '{"versionCode":239,"versionName":"2.99.132"}' }
    : { ok: false, status: 404 });
  const f = await m.fluxEnLigne({ chercher });
  assert.deepStrictEqual(f.stable, { code: 239, nom: '2.99.132' });
  assert.strictEqual(f.test, null);
  assert.deepStrictEqual(f.erreurs, ['version-test.json : réponse 404']);
});

test('soir du 08/12 rejoué : version de test 240 publiée, T-003 (canal normal, 239) ne la prend pas → e-mail au bout de 6 h', () => {
  const t003 = [ancienne('fam/t003', '2.99.132', 'en-ligne')];
  // 5 heures : rien encore (la tablette est à jour pour SON canal, le test peut être en cours).
  let r = heures(6, t003, flux(239, 240));
  assert.deepStrictEqual(r.c.problemes, []);
  assert.strictEqual(r.c.ligne.etat, 'ok');
  assert.match(r.c.ligne.texte, /La tablette a la version de son canal \(2\.99\.132, en test : 2\.99\.133 sur 0\)/);
  // 6 heures après la première vue de la version de test : personne ne l'a prise.
  r = heures(7, t003, flux(239, 240));
  assert.strictEqual(r.c.problemes.length, 1);
  assert.strictEqual(r.c.problemes[0].cle, 'maj-test-personne:240');
  assert.strictEqual(r.c.problemes[0].titre, 'La version de test 2.99.133 n\'a été prise par aucune tablette');
  assert.match(r.c.problemes[0].detail, /Aucune tablette n'est sur le canal test : personne ne peut la recevoir\./);
  assert.match(r.c.problemes[0].detail, /demander à Claude de la donner à toutes les tablettes/);
  assert.strictEqual(r.c.ligne.etat, 'panne');
  // La clé ne change pas d'heure en heure : un seul e-mail (surveillance.js, « signales »).
  assert.strictEqual(heures(12, t003, flux(239, 240)).c.problemes[0].cle, 'maj-test-personne:240');
});

test('version de test prise par une tablette de test : rien à signaler', () => {
  const r = heures(9, [nouvelle('fam/essai', 241, 'test', 'en-ligne'), nouvelle('fam/mamie', 240, 'stable', 'en-ligne')], flux(240, 241));
  assert.deepStrictEqual(r.c.problemes, []);
  assert.strictEqual(r.c.ligne.etat, 'ok');
  assert.match(r.c.ligne.texte, /Les 2 tablettes ont la version de leur canal \(2\.99\.133, en test : 2\.99\.134 sur 1\)/);
});

test('28/12 rejoué : version de test prise par une tablette sans famille (T-004) → pas d\'e-mail, et ça reste su', async () => {
  const mamie = [nouvelle('fam/mamie', 253, 'stable', T0)];
  const f = flux(253, 258);
  const codes = [{ tabletUid: 't004', version: 258 }, { tabletUid: 't004', version: 258 }, { tabletUid: 'mamie', version: 258 }, { tabletUid: 'autre', version: 253 }];
  let lectures = 0;
  const db = { collection: (c) => ({ where: (champ, op, v) => ({ limit: () => ({ get: async () => {
    assert.deepStrictEqual([c, champ, op], ['pairings', 'version', '>=']);
    lectures++;
    return { docs: codes.filter((x) => x.version >= v).map((x) => ({ get: (k) => x[k] })) };
  } }) }) }) };
  const reliees = new Set(['mamie']);
  const sansFamille = await m.testSansFamille({ db, flux: f, avant: {}, reliees });
  assert.strictEqual(sansFamille, 1); // une tablette, pas un code ; celle d'une famille est déjà comptée ailleurs
  const doc = m.releve({ tablettes: mamie, flux: f, maintenant: T0, sansFamille });
  const r = heures(8, mamie, f, doc);
  assert.deepStrictEqual(r.c.problemes, []);
  assert.match(r.c.ligne.texte, /en test : 2\.99\.151 sur 1\)/);
  // Déjà vue : plus de lecture. Version de test suivante : on repart de zéro.
  assert.strictEqual(await m.testSansFamille({ db, flux: f, avant: r.doc, reliees }), 0);
  assert.strictEqual(lectures, 1);
  assert.strictEqual(await m.testSansFamille({ db, flux: flux(253, 259), avant: r.doc, reliees }), 0);
  assert.strictEqual(lectures, 2);
  assert.strictEqual(heures(7, mamie, flux(253, 259), r.doc, T0 + 8 * H).c.problemes[0].cle, 'maj-test-personne:259');
  // Pas de version de test en cours : rien à chercher ; base en panne : le relevé continue.
  assert.strictEqual(await m.testSansFamille({ db, flux: flux(258, 258), avant: {}, reliees }), 0);
  assert.strictEqual(lectures, 2);
  assert.strictEqual(await m.testSansFamille({ db: { collection: () => { throw new Error('panne'); } }, flux: f, avant: {}, reliees }), 0);
});

test('tablette de test en ligne qui ne prend pas la version de test : e-mail avec SA raison, à la 6e heure seulement', () => {
  const tab = [nouvelle('fam/essai', 240, 'test', 'en-ligne', 'Installation refusée par Android (5) : signature différente')];
  assert.deepStrictEqual(heures(5, tab, flux(240, 241)).c.problemes, []);
  assert.match(heures(5, tab, flux(240, 241)).c.ligne.texte, /1 tablette n'a pas encore la dernière version/);
  const r = heures(6, tab, flux(240, 241));
  const p = r.c.problemes.find((x) => x.cle === 'maj:fam/essai:241');
  assert.ok(p);
  assert.match(p.titre, /pas à jour : version 2\.99\.133 au lieu de 2\.99\.134/);
  assert.match(p.detail, /canal \(test\)/);
  assert.match(p.detail, /Ce que dit la tablette \(le .*\) : « Installation refusée par Android \(5\) : signature différente »\./);
  assert.match(p.detail, /« Mettre à jour maintenant »/);
});

test('version pour toutes : la tablette d\'un client en ligne qui reste sur l\'ancienne → e-mail ; journal cité si elle ne dit rien', () => {
  const r = heures(6, [ancienne('fam/mamie', '2.99.132', 'en-ligne')], flux(240, 240));
  r.doc.suivis['fam/mamie'].famille = 'Mamie Emma';
  r.doc.suivis['fam/mamie'].journal = '08/12 20:01:12  Mise à jour impossible après 3 essais : java.io.IOException: HTTP 404';
  const c = m.constatMaj(r.doc, r.t);
  assert.strictEqual(c.problemes.length, 1);
  assert.strictEqual(c.problemes[0].titre, 'Tablette de la famille Mamie Emma pas à jour : version 2.99.132 au lieu de 2.99.133');
  assert.match(c.problemes[0].detail, /canal \(normal, supposé : elle ne remonte pas encore son canal\)/);
  assert.match(c.problemes[0].detail, /Dernière ligne de son journal : « 08\/12 20:01:12 {2}Mise à jour impossible après 3 essais/);
});

test('tablette éteinte : pas d\'e-mail, les heures hors ligne ne comptent pas ; à son retour, 6 heures en ligne', () => {
  const eteinte = [ancienne('fam/mamie', '2.99.132', T0 - 5 * H)];
  let r = heures(48, eteinte, flux(240, 240));
  assert.deepStrictEqual(r.c.problemes, []);
  assert.strictEqual(r.c.ligne.etat, 'attention');
  assert.match(r.c.ligne.texte, /1 tablette éteinte ou sans réseau la prendra à son retour/);
  // Rallumée : 5 heures en ligne ne suffisent pas, la 6e déclenche.
  r = heures(5, [ancienne('fam/mamie', '2.99.132', 'en-ligne')], flux(240, 240), r.doc, T0 + 48 * H);
  assert.deepStrictEqual(r.c.problemes, []);
  r = heures(6, [ancienne('fam/mamie', '2.99.132', 'en-ligne')], flux(240, 240), heures(48, eteinte, flux(240, 240)).doc, T0 + 48 * H);
  assert.strictEqual(r.c.problemes.length, 1);
});

test('tablette qui prend la version : oubliée ; nouvelle version publiée : le compte repart de zéro', () => {
  const tab = (code) => [nouvelle('fam/mamie', code, 'stable', 'en-ligne')];
  let r = heures(4, tab(239), flux(240, 240));
  assert.strictEqual(m.passages(r.doc.suivis['fam/mamie'], r.t), 4);
  r = heures(1, tab(240), flux(240, 240), r.doc, T0 + 4 * H);
  assert.deepStrictEqual(r.doc.suivis, {});
  assert.strictEqual(r.c.ligne.texte, 'La tablette a la version de son canal (2.99.133).');
  // 4 passages sur la 240, puis la 241 est publiée : pas d'alerte à l'heure suivante.
  r = heures(4, tab(239), flux(240, 240));
  r = heures(3, tab(239), flux(241, 241), r.doc, T0 + 4 * H);
  assert.strictEqual(m.passages(r.doc.suivis['fam/mamie'], r.t), 3);
  assert.deepStrictEqual(r.c.problemes, []);
});

test('fichiers de version illisibles : rien pendant 2 heures, e-mail à la 3e, et ce qu\'on savait reste vrai', () => {
  const panne = { stable: null, test: null, erreurs: ['version.json : réponse 503', 'version-test.json : réponse 503'] };
  const base = heures(1, [nouvelle('fam/mamie', 240, 'stable', 'en-ligne')], flux(240, 240)).doc;
  let r = heures(2, [nouvelle('fam/mamie', 240, 'stable', 'en-ligne')], panne, base, T0 + H);
  assert.deepStrictEqual(r.c.problemes, []);
  assert.strictEqual(r.doc.publications.stable.code, 240);
  r = heures(3, [nouvelle('fam/mamie', 240, 'stable', 'en-ligne')], panne, base, T0 + H);
  assert.strictEqual(r.c.problemes.length, 1);
  assert.match(r.c.problemes[0].cle, /^maj-flux:\d{4}-\d\d-\d\d$/);
  assert.match(r.c.problemes[0].detail, /aucune tablette ne peut se mettre à jour/);
  // Revenus : le compteur retombe.
  r = heures(1, [nouvelle('fam/mamie', 240, 'stable', 'en-ligne')], flux(240, 240), r.doc, T0 + 4 * H);
  assert.deepStrictEqual(r.c.problemes, []);
  assert.strictEqual(r.c.ligne.etat, 'ok');
});

test('pas encore de relevé, aucune tablette, relevé arrêté', () => {
  assert.strictEqual(m.constatMaj(null, T0).ligne.etat, 'ok');
  assert.match(m.constatMaj(null, T0).ligne.texte, /Pas encore de relevé/);
  const vide = heures(1, [], flux(239, 239));
  assert.strictEqual(vide.c.ligne.texte, 'Aucune tablette en service. Version publiée : 2.99.132.');
  assert.strictEqual(m.constatMaj(vide.doc, T0 + 25 * H).ligne.etat, 'ok', 'réécrit seulement s\'il change : un vieux relevé n\'est pas une panne');
  assert.strictEqual(m.pareil(vide.doc, { ...vide.doc, releveLe: T0 + H }), true);
  assert.strictEqual(m.pareil(vide.doc, { ...vide.doc, fluxEchecs: 1 }), false);
  // Le relevé échoue (noterEchec) : dit tout de suite sur la ligne, e-mail au bout de 3 heures ; un relevé réussi l'efface.
  const echec = { ...vide.doc, echecDepuis: T0 + H, echecErreur: 'base injoignable' };
  let arrete = m.constatMaj(echec, T0 + 2 * H);
  assert.strictEqual(arrete.ligne.etat, 'attention');
  assert.match(arrete.ligne.texte, /^Relevé arrêté depuis le 8 décembre/);
  assert.deepStrictEqual(arrete.problemes, []);
  arrete = m.constatMaj(echec, T0 + 4 * H);
  assert.strictEqual(arrete.problemes.length, 1);
  assert.match(arrete.problemes[0].cle, /^maj-releve:/);
  assert.match(arrete.problemes[0].detail, /base injoignable/);
  assert.strictEqual(m.pareil(echec, heures(1, [], flux(239, 239), echec, T0 + 5 * H).doc), false, 'le relevé suivant réécrit, sans l\'échec');
});

test('journal d\'une tablette d\'avant : dernière ligne qui parle de mise à jour', () => {
  assert.strictEqual(m.ligneJournal('08/12 10:00:00  Démarrage\n08/12 10:01:00  Mise à jour 239 -> 240\n08/12 10:02:00  Mise à jour refusée (5) : signature\n08/12 11:00:00  Écran éteint'),
    '08/12 10:02:00  Mise à jour refusée (5) : signature');
  assert.strictEqual(m.ligneJournal('08/12 10:00:00  Démarrage'), null);
  assert.strictEqual(m.ligneJournal(undefined), null);
});

test('coût : une tablette en retard qui ne bouge pas ne fait pas réécrire le relevé d\'heure en heure', () => {
  const tab = [nouvelle('fam/mamie', 239, 'stable', 'en-ligne')];
  const un = heures(1, tab, flux(240, 240));
  const cinq = heures(4, tab, flux(240, 240), un.doc, T0 + H);
  assert.strictEqual(m.pareil(un.doc, cinq.doc), true);
  // Coupée 2 heures puis revenue : les heures d'avant comptent toujours (5 + 1 = 6 passages en ligne).
  const coupee = heures(2, [nouvelle('fam/mamie', 239, 'stable', T0)], flux(240, 240), cinq.doc, T0 + 5 * H);
  assert.strictEqual(m.passages(coupee.doc.suivis['fam/mamie'], coupee.t), 5);
  assert.deepStrictEqual(coupee.c.problemes, []);
  const revenue = heures(1, tab, flux(240, 240), coupee.doc, T0 + 7 * H);
  assert.strictEqual(m.passages(revenue.doc.suivis['fam/mamie'], revenue.t), 6);
  assert.strictEqual(revenue.c.problemes.length, 1);
});

test('20/12 : tablette sans Wi-Fi qui attend 3 jours avant la carte SIM → pas d\'e-mail pendant l\'attente, e-mail ensuite', () => {
  const etat = 'Version 2.99.143 disponible : téléchargement en Wi-Fi, ou par la carte SIM le 23 décembre sans Wi-Fi d\'ici là';
  const t003 = [nouvelle('fam/t003', 249, 'stable', 'en-ligne', etat)];
  // 10 heures en ligne sans la version : elle attend le Wi-Fi, c'est voulu.
  let r = heures(10, t003, flux(250, 250));
  assert.deepStrictEqual(r.c.problemes, []);
  // 3 jours et 7 heures plus tard, toujours pas prise : là, c'est un vrai souci.
  r = heures(3 * 24 + 7, t003, flux(250, 250));
  assert.strictEqual(r.c.problemes.length, 1);
  assert.match(r.c.problemes[0].titre, /pas à jour : version 2\.99\.142 au lieu de 2\.99\.143/);
  // Sans cette phrase (autre raison), l'e-mail part toujours au bout de 6 heures.
  r = heures(7, [nouvelle('fam/t003', 249, 'stable', 'en-ligne', 'Téléchargement impossible')], flux(250, 250));
  assert.strictEqual(r.c.problemes.length, 1);
});
