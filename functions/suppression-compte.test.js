// « Supprimer mon compte » (suppression-compte.js) : les raisons de ne pas supprimer (pures). La suppression elle-même
// est jouée sur une vraie base dans parcours/suppression-compte.parcours.js.
const test = require('node:test');
const assert = require('node:assert');
const { refus, commandePayee } = require('./suppression-compte');

const f = (statut, payeur = 'julie@x.fr', plus = {}) => ({ fid: 'F1', nom: 'Mamie Jo', proprietaireEmail: payeur, abonnement: statut ? { statut } : null, ...plus });

test('suppression : non autorisée tant que le proche paie un abonnement en cours', () => {
  for (const s of ['actif', 'impaye', 'suspendu']) assert.match(refus([f(s)], 'julie@x.fr'), /Résiliez-le d'abord/);
  assert.match(refus([f('actif', 'Julie@X.fr')], 'julie@x.fr'), /de Mamie Jo/);
  assert.match(refus([f('actif', 'julie@x.fr', { nom: 'Odette' })], 'julie@x.fr'), /d'Odette/);
  assert.strictEqual(refus([f('resilie')], 'julie@x.fr'), null);
  assert.strictEqual(refus([f('actif', 'marc@x.fr')], 'julie@x.fr'), null);
  assert.strictEqual(refus([f(null)], 'julie@x.fr'), null);
  assert.strictEqual(refus([f('actif')], ''), null); // compte sans adresse : jamais payeur
});

test('suppression : celui qui paie est aussi reconnu par l\'adresse de la commande (famille sans proprietaireEmail)', () => {
  assert.match(refus([f('actif', null, { emailCommande: 'Julie@x.fr' })], 'julie@x.fr'), /Résiliez-le d'abord/);
  assert.strictEqual(refus([f('actif', null, { emailCommande: 'marc@x.fr' })], 'julie@x.fr'), null);
});

test('suppression : abonnement déjà résilié qui court encore : on dit quand ce sera possible, sans redemander de résilier', () => {
  const r = refus([f('actif', 'julie@x.fr', { abonnement: { statut: 'actif', resiliationLe: new Date('2027-01-12T10:00:00Z') } })], 'julie@x.fr');
  assert.match(r, /s'arrête le 12 janvier/);
  assert.doesNotMatch(r, /Résiliez/);
});

test('suppression : commande payée pas encore reliée à une famille', () => {
  assert.strictEqual(commandePayee({ statutStripe: 'active' }), true);
  assert.strictEqual(commandePayee({ expedition: 'a-preparer' }), true);
  assert.strictEqual(commandePayee({ statutStripe: 'canceled', expedition: 'livree' }), false);
  assert.strictEqual(commandePayee({ statutStripe: 'active', expedition: 'annulee' }), false);
  assert.strictEqual(commandePayee({ offerte: true, expedition: 'a-preparer' }), false);
  assert.match(refus([], 'julie@x.fr', [{ statutStripe: 'trialing' }]), /commande Papote en cours/);
  assert.strictEqual(refus([], 'julie@x.fr', [{ statutStripe: 'canceled' }]), null);
});

test('suppression : le seul responsable d\'une famille où il reste des proches en nomme un autre d\'abord', () => {
  const seul = { nom: 'Mamie Jo', responsable: true, autresResponsables: [], autresProches: 2 };
  assert.match(refus([seul], 'julie@x.fr'), /seul responsable de la famille de Mamie Jo.*Rendre responsable/);
  assert.strictEqual(refus([{ ...seul, autresResponsables: ['u2'] }], 'julie@x.fr'), null);
  assert.strictEqual(refus([{ ...seul, autresProches: 0 }], 'julie@x.fr'), null); // seul dans la famille : il peut partir
  assert.strictEqual(refus([{ ...seul, responsable: false }], 'julie@x.fr'), null);
});

test('suppression : un responsable, même s\'il ne paie pas, ne part pas tant que l\'abonnement n\'est pas résilié (Tanguy, 05/12)', () => {
  const r = (abonnement, plus = {}) => ({ nom: 'Mamie Jo', proprietaireEmail: 'marc@x.fr', responsable: true, autresResponsables: ['u2'], autresProches: 2, abonnement, ...plus });
  for (const statut of ['actif', 'impaye', 'suspendu']) assert.match(refus([r({ statut })], 'julie@x.fr'), /responsable de la famille de Mamie Jo.*abonnement est en cours/);
  assert.strictEqual(refus([r({ statut: 'actif', resiliationLe: new Date('2027-01-12T10:00:00Z') })], 'julie@x.fr'), null); // résiliation demandée
  assert.strictEqual(refus([r({ statut: 'resilie' })], 'julie@x.fr'), null);
  assert.strictEqual(refus([r({ statut: 'offert' })], 'julie@x.fr'), null);
  assert.strictEqual(refus([r({ statut: 'actif' }, { responsable: false })], 'julie@x.fr'), null); // simple proche
});

test('suppression : aucun texte ne dit « refusé »', () => {
  const textes = [
    refus([f('actif')], 'julie@x.fr'),
    refus([], 'julie@x.fr', [{ statutStripe: 'active' }]),
    refus([{ nom: 'A', responsable: true, autresResponsables: [], autresProches: 1 }], ''),
    refus([{ nom: 'A', responsable: true, autresResponsables: ['u2'], autresProches: 1, abonnement: { statut: 'actif' } }], ''),
  ];
  for (const t of textes) assert.doesNotMatch(t, /refus/i);
});

test('suppression : le créateur et celui qui paie ne sont pas envoyés demander qu\'on leur retire leur rôle (7e passe, 10/12)', () => {
  const r = (plus = {}) => ({ nom: 'Mamie Jo', proprietaireEmail: 'marc@x.fr', responsable: true, autresResponsables: ['u2'], autresProches: 2, abonnement: { statut: 'actif' }, ...plus });
  assert.match(refus([r()], 'julie@x.fr'), /demandez à un autre responsable de vous retirer ce rôle/);
  for (const plus of [{ createur: true }, { payeur: true }]) {
    const t = refus([r(plus)], 'julie@x.fr');
    assert.match(t, /abonnement est en cours\. Résiliez-le d'abord dans « Abonnement »\. Ensuite/);
    assert.doesNotMatch(t, /retirer ce rôle/);
  }
});
