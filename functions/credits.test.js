// Crédits payés d'avance (credits.js) : un message avant la fin, un quand c'est rechargé, jamais en boucle (Tanguy, 29/12).
const test = require('node:test');
const assert = require('node:assert');
const { Timestamp } = require('firebase-admin/firestore');
const c = require('./credits');
const { soldeOvh } = require('./code-telephone');
const { DOCUMENT_CREDIT } = require('./cle-ia');

const H = 3600e3;
const J = 24 * H;
const T0 = Date.parse('2026-12-29T09:00:00Z');

// Fausse base : fusion en profondeur et FieldValue.increment, comme Firestore.
function base(depart = {}) {
  const docs = new Map(Object.entries(depart));
  const fondre = (a, b) => {
    const r = { ...a };
    for (const [k, v] of Object.entries(b)) {
      if (v && typeof v.operand === 'number') r[k] = (Number(r[k]) || 0) + v.operand;
      else r[k] = v && typeof v === 'object' && v.constructor === Object ? fondre(r[k] || {}, v) : v;
    }
    return r;
  };
  const ref = (p) => ({ p, get: async () => ({ data: () => docs.get(p) }),
    set: async (v, o) => { docs.set(p, o && o.merge ? fondre(docs.get(p) || {}, v) : v); },
    update: async (v) => { docs.set(p, { ...docs.get(p), ...v }); } });
  return { docs, doc: ref, runTransaction: (f) => f({ get: (r) => r.get(), set: (r, v) => { docs.set(r.p, v); } }) };
}
const boite = () => { const l = []; return { l, prevenir: async (titre, detail) => { l.push({ titre, detail: detail.join(' ') }); } }; };
const ovh = (solde, auto = false, seuilAuto = 0) => async () => ({ solde, auto, seuilAuto });

test('SMS : prévenu une fois sous 50, plus rien ensuite, puis une fois quand c\'est rechargé', async () => {
  const db = base(); const { l, prevenir } = boite();
  const tour = (h, solde) => c.verifier(db, { lireSms: ovh(solde), prevenir, maintenant: T0 + h * H });
  await tour(0, 54); await tour(1, 51);
  assert.strictEqual(l.length, 0);
  await tour(2, 50); await tour(3, 49); await tour(4, 12);
  assert.strictEqual(l.length, 1);
  assert.strictEqual(l[0].titre, 'Bientôt plus de SMS : 50 restants');
  await tour(5, 14);
  assert.strictEqual(l.length, 1, 'un SMS rendu n\'est pas une recharge');
  await tour(6, 112);
  assert.deepStrictEqual(l.map((m) => m.titre).slice(1), ['C\'est rechargé : 112 SMS']);
  await tour(7, 111);
  assert.strictEqual(l.length, 2);
});

test('SMS : le seuil suit le rythme des envois (deux semaines d\'avance)', async () => {
  const db = base(); const { l, prevenir } = boite();
  let solde = 400;
  for (let j = 0; j < 15; j++) { await c.verifier(db, { lireSms: ovh(solde), prevenir, maintenant: T0 + j * J }); solde -= 15; }
  assert.strictEqual(l.length, 1);
  assert.match(l[0].titre, /Bientôt plus de SMS : 190 restants/);
  assert.match(l[0].detail, /il en reste pour environ 13 jours/);
  // Les envois se calment : le seuil redescend sous le solde, mais personne n'a rechargé.
  await c.verifier(db, { lireSms: ovh(189), prevenir, maintenant: T0 + 40 * J });
  assert.strictEqual(l.length, 1);
});

test('recharge automatique active : rien si elle passe, prévenu après 24 h sous le seuil d\'OVH', async () => {
  const db = base(); const { l, prevenir } = boite();
  const tour = (h, solde) => c.verifier(db, { lireSms: ovh(solde, true, 100), prevenir, maintenant: T0 + h * H });
  await tour(0, 110); await tour(1, 95); await tour(2, 195); await tour(3, 99);
  await tour(26, 98);
  assert.strictEqual(l.length, 0);
  await tour(27, 97); await tour(28, 96);
  assert.strictEqual(l.length, 1);
  assert.strictEqual(l[0].titre, 'La recharge automatique des SMS n\'est pas passée : 97 restants');
  await tour(29, 196);
  assert.strictEqual(l.at(-1).titre, 'C\'est rechargé : 196 SMS');
});

test('recharge automatique active et solde presque vide : prévenu tout de suite', async () => {
  const db = base(); const { l, prevenir } = boite();
  await c.verifier(db, { lireSms: ovh(18, true, 100), prevenir, maintenant: T0 });
  assert.strictEqual(l.length, 1);
});

test('solde illisible (clé sans le droit de lire) : dit après 24 h, une fois, puis le retour', async () => {
  const db = base(); const { l, prevenir } = boite();
  const refus = async () => { throw new Error('OVH SMS 403'); };
  for (const h of [0, 1, 23]) await c.verifier(db, { lireSms: refus, prevenir, maintenant: T0 + h * H });
  assert.strictEqual(l.length, 0);
  assert.deepStrictEqual((await c.lire(db, T0 + 23 * H))['ovh-sms'].solde, null);
  for (const h of [24, 25, 80]) await c.verifier(db, { lireSms: refus, prevenir, maintenant: T0 + h * H });
  assert.strictEqual(l.length, 1);
  assert.match(l[0].detail, /OVH a répondu 403/);
  await c.verifier(db, { lireSms: ovh(92), prevenir, maintenant: T0 + 81 * H });
  assert.strictEqual(l.at(-1).titre, 'C\'est revenu : le solde des SMS, 92 restants');
});

test('Claude : solde noté moins les réponses comptées ; prévenu sous 5 $, puis quand le nouveau solde est noté', async () => {
  const db = base(); const { l, prevenir } = boite();
  const reponse = (dollars, t) => c.compter(db, { output_tokens: dollars * 1e5 }, t);
  await reponse(3, T0 - J); // avant la note : déjà dans le solde
  assert.strictEqual((await c.lire(db, T0)).anthropic.aNoter, true);
  await c.verifier(db, { prevenir, maintenant: T0 });
  assert.strictEqual(l.length, 0, 'jamais noté : aucune alerte');
  await c.noterClaude(db, { solde: 20 }, T0);
  await reponse(4, T0 + H);
  assert.strictEqual((await c.lire(db, T0 + H)).anthropic.solde, 16);
  await c.verifier(db, { prevenir, maintenant: T0 + 2 * H });
  assert.strictEqual(l.length, 0);
  await reponse(8, T0 + 3 * H);
  await c.verifier(db, { prevenir, maintenant: T0 + 4 * H }); await c.verifier(db, { prevenir, maintenant: T0 + 5 * H });
  assert.strictEqual(l.length, 1);
  assert.strictEqual(l[0].titre, 'Bientôt plus de crédit Claude : environ 8 $', '15 $ en deux jours : le seuil suit le rythme');
  await c.verifier(db, { prevenir, maintenant: T0 + 60 * J });
  assert.strictEqual(l.length, 1, 'le rythme retombe : pas une recharge');
  await c.noterClaude(db, { solde: 58 }, T0 + 60 * J + H);
  await c.verifier(db, { prevenir, maintenant: T0 + 60 * J + 2 * H });
  assert.strictEqual(l.at(-1).titre, 'C\'est rechargé : environ 58 $ de crédit Claude');
  assert.strictEqual(l.length, 2);
});

test('Claude : prévenu 30 jours avant la fin de validité, et le crédit vaut zéro ce jour-là', async () => {
  const db = base(); const { l, prevenir } = boite();
  const finLe = Date.parse('2027-01-19T11:00:00Z');
  await c.noterClaude(db, { solde: 90, finLe }, T0 - 30 * J);
  await c.verifier(db, { prevenir, maintenant: finLe - 31 * J });
  assert.strictEqual(l.length, 0);
  await c.verifier(db, { prevenir, maintenant: T0 }); await c.verifier(db, { prevenir, maintenant: T0 + H });
  assert.deepStrictEqual(l.map((m) => m.titre), ['Le crédit Claude s\'arrête le 19 janvier 2027']);
  const apres = (await c.lire(db, finLe + H)).anthropic;
  assert.deepStrictEqual([apres.solde, apres.fini, apres.bas], [0, true, true]);
});

test('e-mail pas parti : le message repart à l\'heure suivante', async () => {
  const db = base(); const { l, prevenir } = boite();
  await assert.rejects(c.verifier(db, { lireSms: ovh(10), prevenir: async () => { throw new Error('smtp'); }, maintenant: T0 }));
  await c.verifier(db, { lireSms: ovh(10), prevenir, maintenant: T0 + H });
  await c.verifier(db, { lireSms: ovh(10), prevenir, maintenant: T0 + 2 * H });
  assert.strictEqual(l.length, 1);
});

test('crédit vraiment épuisé : « c\'est revenu » dès qu\'une réponse passe, une fois', async () => {
  const ts = (t) => Timestamp.fromMillis(t);
  const db = base({ [DOCUMENT_CREDIT]: { alerteLe: ts(T0), dernierRefusLe: ts(T0 + H) } }); const { l, prevenir } = boite();
  await c.verifier(db, { prevenir, maintenant: T0 + 2 * H });
  assert.strictEqual(l.length, 0);
  await c.compter(db, { input_tokens: 10 }, T0 + 3 * H);
  await c.verifier(db, { prevenir, maintenant: T0 + 4 * H }); await c.verifier(db, { prevenir, maintenant: T0 + 5 * H });
  assert.deepStrictEqual(l.map((m) => m.titre), ['C\'est revenu : le crédit Claude']);
});

test('OVH : lecture signée du solde ; recharge éteinte quand rien n\'est réglé ; clé refusée = erreur sans secret', async () => {
  const cles = JSON.stringify({ ak: 'a', as: 'secret', ck: 'k', compte: 'sms-x-1' });
  let vu;
  const rep = (corps, status = 200) => async (url, o) => { vu = { url, o }; return { ok: status === 200, status, json: async () => corps }; };
  assert.deepStrictEqual(await soldeOvh(cles, rep({ creditsLeft: 92, automaticRecreditAmount: null, creditThresholdForAutomaticRecredit: 0 }), () => 1),
    { solde: 92, auto: false, seuilAuto: 0 });
  assert.strictEqual(vu.url, 'https://eu.api.ovh.com/1.0/sms/sms-x-1');
  assert.strictEqual(vu.o.method, 'GET');
  assert.strictEqual(vu.o.headers['X-Ovh-Signature'], '$1$' + require('crypto').createHash('sha1').update('secret+k+GET+https://eu.api.ovh.com/1.0/sms/sms-x-1++1').digest('hex'));
  assert.strictEqual((await soldeOvh(cles, rep({ creditsLeft: 80, automaticRecreditAmount: 100, creditThresholdForAutomaticRecredit: 100 }))).auto, true);
  await assert.rejects(soldeOvh(cles, rep({}, 403)), /^Error: OVH SMS 403$/);
});

test('lignes « À faire » et « État de Papote »', async () => {
  const sms = c.etatSms({ solde: 92, luLe: T0, jours: {} }, T0);
  const claude = c.etatClaude({ note: 98.4, noteLe: T0, totalAuNote: 0 }, null, T0);
  assert.deepStrictEqual([c.ligneAFaire('ovh-sms', sms), c.ligneAFaire('anthropic', claude)], [null, null]);
  assert.deepStrictEqual(c.ligne({ 'ovh-sms': sms, anthropic: claude }), { sujet: 'credits', titre: 'Crédits', etat: 'ok', texte: '92 SMS, environ 98 $ de crédit Claude.' });
  assert.strictEqual(c.ligneAFaire('ovh-sms', c.etatSms({ solde: 40, luLe: T0 }, T0)), 'SMS : 40 restants, à recharger chez OVH');
  assert.strictEqual(c.ligneAFaire('anthropic', c.etatClaude(null, null, T0)), 'Crédit Claude : solde à noter une fois');
});
