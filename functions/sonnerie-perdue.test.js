// « Votre téléphone ne sonne plus » (sonnerie-perdue.js) : un e-mail quand le dernier téléphone d'un proche ne répond
// plus, un seul rappel au plus tôt 7 jours après, rien pour qui n'a jamais activé les notifications.
const test = require('node:test');
const assert = require('node:assert');
const sonnerie = require('./sonnerie-perdue');
const push = require('./push');
const mail = require('./mail');
push._test.reglerPause(0);

const JOUR = 86400e3;
const T0 = Date.UTC(2026, 11, 3, 10);

// Base imitée : documents par chemin.
function base(docs) {
  const ref = (chemin) => ({
    chemin,
    get: async () => { const copie = chemin in docs ? JSON.parse(JSON.stringify(docs[chemin])) : null; return { exists: !!copie, data: () => copie, get: (c) => (copie || {})[c] }; },
    set: async (d) => { docs[chemin] = d; },
    update: async (d) => {
      for (const [c, v] of Object.entries(d)) {
        const retirer = v && v.constructor && /ArrayRemove/i.test(v.constructor.name || '');
        if (retirer) docs[chemin][c] = (docs[chemin][c] || []).filter((x) => !JSON.stringify(v).includes(x));
        else docs[chemin][c] = v;
      }
    },
  });
  return { docs, doc: ref, getAll: async (...refs) => Promise.all(refs.map((r) => r.get())) };
}
const famille = (jetons = {}) => base({
  'families/f': { name: 'Mamie Jeanne' },
  'families/f/members/paul': { name: 'Paul', role: 'famille', status: 'active', email: 'Paul@Exemple.fr' },
  'families/f/members/julie': { name: 'Julie', role: 'famille', status: 'active', email: 'julie@exemple.fr' },
  ...Object.fromEntries(Object.entries(jetons).map(([u, j]) => [`families/f/members/${u}/private/push`, j])),
});
const boite = () => { const b = []; b.envoyer = async (m) => { b.push(m); }; return b; };
const perime = { success: false, error: { code: 'messaging/registration-token-not-registered' } };
const messagerie = (reponse) => () => ({ sendEachForMulticast: async (m) => ({ responses: m.tokens.map(reponse) }) });

test('décision : un e-mail à la perte, un rappel après 7 jours, puis plus rien', () => {
  let d = sonnerie.decider(null, { perdu: true, maintenant: T0 });
  assert.deepStrictEqual([d.mail, d.rappel, d.etat.mails], [true, false, 1]);
  const e1 = d.etat;
  assert.strictEqual(sonnerie.decider(e1, { perdu: false, maintenant: T0 + 6 * JOUR }).mail, false, 'pas avant 7 jours');
  d = sonnerie.decider(e1, { perdu: false, maintenant: T0 + 7 * JOUR });
  assert.deepStrictEqual([d.mail, d.rappel, d.etat.mails], [true, true, 2]);
  assert.strictEqual(sonnerie.decider(d.etat, { perdu: false, maintenant: T0 + 60 * JOUR }).mail, false, 'jamais de 3e e-mail');
});

test('décision : jamais eu de téléphone branché = jamais d\'e-mail ; rebranché puis reperdu = on recommence, sans rafale', () => {
  assert.deepStrictEqual(sonnerie.decider(null, { perdu: false, maintenant: T0 }), { etat: null, mail: false });
  const apres2 = { perduLe: T0, mails: 2, dernierLe: T0 + 7 * JOUR };
  assert.strictEqual(sonnerie.decider(apres2, { perdu: true, maintenant: T0 + 9 * JOUR }).mail, false, 'reperdu 2 jours après le rappel : rien');
  const d = sonnerie.decider(apres2, { perdu: true, maintenant: T0 + 30 * JOUR });
  assert.deepStrictEqual([d.mail, d.rappel, d.etat.mails], [true, false, 1]);
});

test('décision : l\'e-mail « aucun téléphone n\'a sonné » part déjà : la perte est notée, l\'e-mail vient à l\'envoi suivant', () => {
  const d = sonnerie.decider(null, { perdu: true, sansMail: true, maintenant: T0 });
  assert.deepStrictEqual([d.mail, d.etat.mails, d.etat.perduLe], [false, 0, T0]);
  const suite = sonnerie.decider(d.etat, { perdu: false, maintenant: T0 + 3600e3 });
  assert.deepStrictEqual([suite.mail, suite.rappel], [true, false]);
});

test('appel de Mamie : le seul téléphone de Paul est périmé, Julie sonne → Paul reçoit l\'e-mail, une seule fois', async () => {
  const db = famille({ paul: { tokens: ['vieux'] }, julie: { tokens: ['bon'] } });
  const b = boite();
  const debranche = (d, fid, proches, o) => sonnerie.prevenir(d, fid, proches, { ...o, maintenant: T0, envoyer: b.envoyer });
  const m = messagerie((t) => (t === 'vieux' ? perime : { success: true }));
  const n = await push.envoyer(db, 'f', ['paul', 'julie'], { type: 'appel' }, 45, { messagerie: m, debranche });
  assert.strictEqual(n, 1);
  assert.strictEqual(b.length, 1);
  assert.strictEqual(b[0].a, 'paul@exemple.fr');
  assert.match(b[0].contenu.subject, /ne sonne plus/);
  assert.match(b[0].contenu.html, /Mamie Jeanne/);
  assert.match(b[0].contenu.html, /Bonjour Paul/);
  // Le bouton ouvre « Mon profil » (là où est « Notifications »), dans la bonne famille (lien direct, 07/12).
  assert.match(b[0].contenu.html, /href="https:\/\/app\.mapapote\.fr\/\?famille=f&amp;reglages=1"/);
  // Les reprises de la sonnerie (toutes les quelques secondes) et les appels des jours suivants : rien de plus.
  db.docs['families/f/members/paul/private/push'].tokens = [];
  await push.envoyer(db, 'f', ['paul', 'julie'], { type: 'appel' }, 45, { messagerie: m, debranche });
  assert.strictEqual(b.length, 1);
});

test('aucun téléphone n\'a sonné pour cet appel : pas de 2e e-mail en même temps ; il part à l\'envoi suivant', async () => {
  const db = famille({ paul: { tokens: ['vieux'] } });
  const b = boite();
  const debranche = (d, fid, proches, o) => sonnerie.prevenir(d, fid, proches, { ...o, maintenant: T0, envoyer: b.envoyer });
  const n = await push.envoyer(db, 'f', ['paul'], { type: 'appel' }, 45, { messagerie: messagerie(() => perime), debranche });
  assert.strictEqual(n, 0);
  assert.strictEqual(b.length, 0);
  db.docs['families/f/members/paul/private/push'].tokens = [];
  await push.envoyer(db, 'f', ['paul'], { type: 'manque' }, 45, { messagerie: messagerie(() => perime), debranche });
  assert.strictEqual(b.length, 1);
});

test('proche qui n\'a jamais activé les notifications, tablette, proche en attente : aucun e-mail', async () => {
  const db = famille({ julie: { tokens: [] } });
  db.docs['families/f/members/tab'] = { name: 'Tablette', role: 'tablette', email: '' };
  db.docs['families/f/members/tab/private/push'] = { natifs: ['t'] };
  db.docs['families/f/members/ana'] = { name: 'Ana', role: 'famille', status: 'pending', email: 'ana@exemple.fr' };
  db.docs['families/f/members/ana/private/push'] = { tokens: ['a'] };
  const b = boite();
  const debranche = (d, fid, proches, o) => sonnerie.prevenir(d, fid, proches, { ...o, maintenant: T0, envoyer: b.envoyer });
  await push.envoyer(db, 'f', ['paul', 'julie', 'tab', 'ana'], { type: 'alerte' }, 45, { messagerie: messagerie(() => perime), debranche });
  assert.strictEqual(b.length, 0);
});

test('un e-mail qui ne part pas, une base qui ne répond pas : la sonnerie n\'échoue jamais', async () => {
  const db = famille({ paul: { tokens: ['vieux'] }, julie: { tokens: ['bon'] } });
  const debranche = (d, fid, proches, o) => sonnerie.prevenir(d, fid, proches, { ...o, envoyer: async () => { throw new Error('SMTP'); } });
  const m = messagerie((t) => (t === 'vieux' ? perime : { success: true }));
  assert.strictEqual(await push.envoyer(db, 'f', ['paul', 'julie'], { type: 'appel' }, 45, { messagerie: m, debranche }), 1);
  assert.strictEqual(await push.envoyer(db, 'f', ['paul', 'julie'], { type: 'appel' }, 45, { messagerie: m, debranche: async () => { throw new Error('panne'); } }), 1);
});

test('textes : objet court, prénom, adresse à donner, rappel annoncé comme le dernier', () => {
  const un = mail.telephoneNeSonnePlus({ prenom: 'Paul', nom: 'Mamie Jeanne', email: 'paul@exemple.fr' });
  const deux = mail.telephoneNeSonnePlus({ prenom: 'Paul', nom: 'Mamie Jeanne', email: 'paul@exemple.fr', rappel: true });
  assert.match(un.html, /Quand Mamie Jeanne vous appelle depuis sa tablette, votre téléphone ne sonne plus/);
  assert.match(un.html, /paul@exemple\.fr/);
  assert.match(deux.html, /dernier rappel/);
  for (const c of [un, deux, mail.relancePhoto({ prenom: 'Paul', nom: 'Mamie Jeanne' }), mail.alerteProche({ titre: 'Pas de nouvelles de Mamie Jeanne depuis 2 jours', texte: 'Un petit appel ?' })]) {
    assert.doesNotMatch(c.html, /refus|bloqu/i);
    assert.ok(c.html.includes('app.mapapote.fr'));
  }
});
