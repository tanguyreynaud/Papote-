'use strict';
const test = require('node:test');
const assert = require('node:assert');
const dette = require('./dette');
const mail = require('./mail');

const J = 86400e3;
const T0 = Date.parse('2026-12-01T09:00:00+01:00');

test('dette : étapes J+7 et J+21 (nouvel essai + e-mail), Papote prévenu à J+30, rien une fois réglée', () => {
  const d = (relances) => ({ statut: 'due', le: T0, relances });
  assert.strictEqual(dette.etape(d(0), T0 + 6 * J), null);
  assert.strictEqual(dette.etape(d(0), T0 + 7 * J), 'relance');
  assert.strictEqual(dette.etape(d(1), T0 + 20 * J), null);
  assert.strictEqual(dette.etape(d(1), T0 + 21 * J), 'relance');
  assert.strictEqual(dette.etape(d(2), T0 + 29 * J), null);
  assert.strictEqual(dette.etape(d(2), T0 + 30 * J), 'a-voir');
  assert.strictEqual(dette.etape({ ...d(2), statut: 'a-voir' }, T0 + 40 * J), null);
  assert.strictEqual(dette.etape({ ...d(0), statut: 'reglee' }, T0 + 40 * J), null);
  assert.strictEqual(dette.etape(null, T0), null);
});

// Firestore et Stripe en mémoire.
function monde({ ouvertes, payable = false, relances = 0, le = T0, statut = 'due' }) {
  const doc = { email: 'julie@exemple.fr', nom: 'Julie', fid: 'F1', dette: { statut, montant: 2500, factures: ['in_1'], le, relances } };
  const maj = [];
  const ref = { id: 'sub_1', get: async () => ({ get: (k) => doc[k] }), set: async (m) => Object.assign(doc, m), update: async (m) => { maj.push(m); for (const [k, v] of Object.entries(m)) { const [a, b] = k.split('.'); if (b) doc[a][b] = v; else doc[a] = v; } } };
  const db = {
    collection: () => ({ where: (_c, _o, v) => ({ get: async () => ({ docs: doc.dette.statut === v ? [{ id: 'sub_1', data: () => doc, ref }] : [] }) }) }),
    doc: () => ({ get: async () => ({ exists: true, get: () => 'Mamie Jeanne', data: () => ({ name: 'Mamie Jeanne' }) }) }),
  };
  let factures = ouvertes.map((id) => ({ id, amount_due: 2500, created: 1, hosted_invoice_url: `https://invoice.stripe.com/${id}` }));
  const essais = [];
  const stripe = { subscriptions: { retrieve: async () => ({ id: 'sub_1', status: 'active' }) }, invoices: {
    list: async () => ({ data: factures }),
    pay: async (id) => { essais.push(id); if (payable) { factures = factures.filter((f) => f.id !== id); return {}; } throw new Error('carte refusée'); },
  } };
  const envois = [];
  const alertes = [];
  const logger = { info() {}, warn() {}, error() {} };
  const lancer = (maintenant) => dette.reclamer({ db, stripe, mail, envoyerMail: async (a, c) => envois.push({ a, c }), prevenirPapote: async (t) => alertes.push(t), logger, maintenant });
  return { doc, maj, essais, envois, alertes, lancer };
}

test('dette : J+7, essai refusé → e-mail avec le lien pour régler ; essai réussi → réglée, aucun e-mail', async () => {
  const m = monde({ ouvertes: ['in_1'] });
  await m.lancer(T0 + 7 * J);
  assert.deepStrictEqual(m.essais, ['in_1']);
  assert.strictEqual(m.envois.length, 1);
  assert.strictEqual(m.envois[0].c.subject, 'Il reste 25 € à régler pour Papote');
  assert.match(m.envois[0].c.text, /Régler 25 € : https:\/\/mapapote\.fr\/regler\?c=sub_1&j=[0-9a-f]{32}/);
  assert.strictEqual(m.doc.dette.relances, 1);
  await m.lancer(T0 + 8 * J);
  assert.strictEqual(m.envois.length, 1, 'pas deux rappels');

  const ok = monde({ ouvertes: ['in_1'], payable: true });
  await ok.lancer(T0 + 7 * J);
  assert.strictEqual(ok.doc.dette.statut, 'reglee');
  assert.strictEqual(ok.envois.length, 0);
});

test('dette : réglée par le client entre deux rappels → plus rien ; J+30 sans paiement → Papote prévenu', async () => {
  const regle = monde({ ouvertes: [], relances: 1 });
  await regle.lancer(T0 + 21 * J);
  assert.strictEqual(regle.doc.dette.statut, 'reglee');
  assert.deepStrictEqual([regle.essais.length, regle.envois.length, regle.alertes.length], [0, 0, 0]);

  const m = monde({ ouvertes: ['in_1'], relances: 2 });
  await m.lancer(T0 + 30 * J);
  assert.strictEqual(m.doc.dette.statut, 'a-voir');
  assert.strictEqual(m.alertes.length, 1);
  assert.match(m.alertes[0], /Mois impayés pas réglés : Julie \(25 €\)/);
  assert.strictEqual(m.envois.length, 0);
});

test('dette : les e-mails ne disent plus « plus rien ne sera prélevé » tant qu\'une somme reste due', () => {
  const d = { statut: 'due', montant: 5000, lien: 'https://mapapote.fr/regler?c=sub_1&j=0' };
  const recue = mail.tabletteRecue({ nom: 'Julie', rembourse: 0, dette: d }).text;
  assert.doesNotMatch(recue, /plus rien ne sera prélevé/);
  assert.match(recue, /Il reste seulement 50 € d'abonnement à régler/);
  assert.match(recue, /Régler 50 € : https:\/\/mapapote\.fr\/regler/);
  assert.match(mail.tabletteRecue({ nom: 'Julie', rembourse: 0 }).text, /plus rien ne sera prélevé/, 'sans dette : inchangé');
  const arret = mail.resiliationEnregistree({ nom: 'Julie', famille: 'Mamie Jeanne', le: T0, tablettePretee: true, parPapote: true, impaye: true, montant: 15000, dette: d }).text;
  assert.doesNotMatch(arret, /restent à régler\./);
  assert.match(arret, /50 € à régler avant le [\s\S]*l'abonnement Papote de Mamie Jeanne continue[\s\S]*Sans règlement, aucun nouveau mois ne sera prélevé[\s\S]*150 €/);
  assert.match(arret, /Régler 50 € : https:\/\/mapapote\.fr\/regler/);
  assert.strictEqual(dette.enCours({ dette: d }), true);
  assert.strictEqual(dette.enCours({ dette: { ...d, statut: 'reglee' } }), false);
});

test('dette : après un décès, ni essai ni rappel ; Papote décide, prévenu une seule fois', async () => {
  const m = monde({ ouvertes: ['in_1'] });
  m.doc.motif = 'deces';
  await m.lancer(T0 + 1 * J);
  await m.lancer(T0 + 7 * J);
  await m.lancer(T0 + 30 * J);
  assert.deepStrictEqual([m.essais.length, m.envois.length, m.alertes.length], [0, 0, 1]);
  assert.match(m.alertes[0], /après un décès : Julie/);
  assert.strictEqual(m.doc.dette.statut, 'a-voir');
});

test('filet de nuit : une facture pas payée est suivie ou montrée, jamais oubliée', () => {
  const vieille = (T0 - 10 * J) / 1000;
  const f = (id, plus) => ({ subscription: id, amount_due: 2990, created: vieille, ...plus });
  const abo = (id, statut, plus) => ({ stripeSubscriptionId: id, statut, ...plus });
  const vues = dette.oubliees({
    maintenant: T0,
    factures: [f('sub_due'), f('sub_pause'), f('sub_delai'), f('sub_offerte'), f('sub_annulee'), f('sub_recent', { created: (T0 - 2 * J) / 1000 }), f('sub_zero', { amount_due: 0 }),
      f('sub_actif'), f('sub_actif'), f('sub_bloque'), f('sub_deux'), f(null, { metadata: { commande: 'sub_fini', dernierMois: '1' } }), f('sub_inconnu'), f(null)],
    commandes: [{ id: 'sub_due', dette: { statut: 'due', montant: 2990 } }, { id: 'sub_pause', fid: 'p' }, { id: 'sub_delai', fid: 'd' }, { id: 'sub_offerte', offerte: true }, { id: 'sub_annulee', expedition: 'annulee' },
      { id: 'sub_recent' }, { id: 'sub_zero' }, { id: 'sub_actif', fid: 'a' }, { id: 'sub_bloque', fid: 'b' }, { id: 'sub_deux', fid: 'a' }, { id: 'sub_fini', fid: 'effacee', dette: { statut: 'reglee', montant: 2990 } }],
    familles: [{ id: 'p', abonnement: abo('sub_pause', 'suspendu') }, { id: 'd', abonnement: abo('sub_delai', 'impaye', { graceJusqua: T0 + J }) }, { id: 'a', abonnement: abo('sub_actif', 'actif') },
      { id: 'b', abonnement: abo('sub_bloque', 'impaye', { graceJusqua: T0 - 3 * J }) }],
  });
  assert.deepStrictEqual(vues.map((l) => [l.commande, l.montant]), [['sub_actif', 5980], ['sub_bloque', 2990], ['sub_deux', 2990], ['sub_fini', 2990], [null, 5980]]);
});
