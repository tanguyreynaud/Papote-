const test = require('node:test');
const assert = require('node:assert');
const { fautPrevenir, surSuppression } = require('./retrait-proche');
const mail = require('./mail');

const famille = { name: 'Mamie Jeanne', createdBy: 'julie', admins: ['marc'] };
const paul = { role: 'famille', status: 'active', name: 'Paul', email: 'paul@exemple.fr' };

test('fautPrevenir : seulement un proche actif retiré par un responsable', () => {
  assert.strictEqual(fautPrevenir({ uid: 'paul', fiche: paul, famille, auteur: 'julie' }), true);
  assert.strictEqual(fautPrevenir({ uid: 'paul', fiche: paul, famille, auteur: 'marc' }), true);
  // Il part de lui-même.
  assert.strictEqual(fautPrevenir({ uid: 'paul', fiche: paul, famille, auteur: 'paul' }), false);
  // Un responsable qui part de lui-même.
  assert.strictEqual(fautPrevenir({ uid: 'marc', fiche: { ...paul, name: 'Marc' }, famille, auteur: 'marc' }), false);
  // Ménage du serveur (pas d'auteur), compte inconnu de la famille.
  assert.strictEqual(fautPrevenir({ uid: 'paul', fiche: paul, famille, auteur: '' }), false);
  assert.strictEqual(fautPrevenir({ uid: 'paul', fiche: paul, famille, auteur: undefined }), false);
  assert.strictEqual(fautPrevenir({ uid: 'paul', fiche: paul, famille, auteur: 'inconnu' }), false);
  // Demande refusée, tablette, fiche sans adresse, famille effacée.
  assert.strictEqual(fautPrevenir({ uid: 'paul', fiche: { ...paul, status: 'pending' }, famille, auteur: 'julie' }), false);
  assert.strictEqual(fautPrevenir({ uid: 't', fiche: { role: 'tablette', email: 'x@y.fr' }, famille, auteur: 'julie' }), false);
  assert.strictEqual(fautPrevenir({ uid: 'paul', fiche: { ...paul, email: undefined }, famille, auteur: 'julie' }), false);
  assert.strictEqual(fautPrevenir({ uid: 'paul', fiche: paul, famille: null, auteur: 'julie' }), false);
});

test('surSuppression : un seul e-mail, au proche retiré ; rien, et aucune lecture, quand il part de lui-même', async () => {
  const partis = [];
  let lectures = 0;
  const db = { doc: () => ({ get: async () => { lectures++; return { exists: true, data: () => famille }; } }) };
  const base = { db, fid: 'f1', uid: 'paul', fiche: paul, mail, envoyer: async (a, c) => { partis.push([a, c]); }, logger: { info() {} } };
  assert.strictEqual(await surSuppression({ ...base, auteur: 'paul' }), false);
  assert.strictEqual(await surSuppression({ ...base, auteur: undefined }), false);
  assert.strictEqual(lectures, 0);
  assert.strictEqual(await surSuppression({ ...base, auteur: 'inconnu' }), false);
  assert.strictEqual(partis.length, 0);
  assert.strictEqual(await surSuppression({ ...base, auteur: 'julie' }), true);
  assert.strictEqual(partis.length, 1);
  assert.strictEqual(partis[0][0], 'paul@exemple.fr');
});

test('l\'e-mail : neutre, sans reproche ni nom de celui qui a retiré, avec comment revenir', () => {
  const m = mail.retireDeLaFamille({ prenom: 'Paul', famille: 'Mamie Jeanne' });
  assert.strictEqual(m.subject, 'Vous ne faites plus partie de la famille de Mamie Jeanne');
  assert.match(m.text, /Bonjour Paul,/);
  assert.match(m.text, /ne reçoit plus/);
  assert.match(m.text, /inviter de nouveau/);
  assert.doesNotMatch(m.text, /refus|bloqu|supprim|exclu|Julie/i);
  assert.match(m.text, /Demandez à notre assistant/);
  // Sans nom de famille connu : la phrase tient quand même.
  assert.match(mail.retireDeLaFamille({}).subject, /la famille de votre proche/);
});
