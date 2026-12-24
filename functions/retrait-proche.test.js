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

test('oublierAnniversaire : l\'anniversaire ajouté tout seul part avec le proche, la tablette relit l\'agenda', async () => {
  const { oublierAnniversaire } = require('./retrait-proche');
  const docs = new Map([['families/f1/birthdays/membre-paul', { name: 'Paul' }], ['families/f1/birthdays/b1', { name: 'Paul' }]]);
  const revs = [];
  const db = {
    doc: (chemin) => ({
      get: async () => ({ exists: docs.has(chemin) }),
      delete: async () => { docs.delete(chemin); },
      update: async (v) => { revs.push([chemin, v]); },
    }),
  };
  const increment = (n) => ({ inc: n });
  assert.strictEqual(await oublierAnniversaire({ db, fid: 'f1', uid: 'paul', fiche: paul, increment }), true);
  assert.ok(!docs.has('families/f1/birthdays/membre-paul'));
  // Celui ajouté à la main par un autre proche reste.
  assert.ok(docs.has('families/f1/birthdays/b1'));
  assert.deepStrictEqual(revs, [['families/f1', { rev: { inc: 1 } }]]);
  // Déjà parti, tablette, fiche absente : rien, pas de compteur bougé pour rien.
  assert.strictEqual(await oublierAnniversaire({ db, fid: 'f1', uid: 'paul', fiche: paul, increment }), false);
  assert.strictEqual(await oublierAnniversaire({ db, fid: 'f1', uid: 't', fiche: { role: 'tablette' }, increment }), false);
  assert.strictEqual(await oublierAnniversaire({ db, fid: 'f1', uid: 'paul', fiche: null, increment }), false);
  assert.strictEqual(revs.length, 1);
  // Famille effacée en entier : le compteur introuvable ne fait pas échouer.
  docs.set('families/f2/birthdays/membre-paul', {});
  const db2 = { doc: (c) => ({ ...db.doc(c), update: async () => { throw new Error('NOT_FOUND'); } }) };
  assert.strictEqual(await oublierAnniversaire({ db: db2, fid: 'f2', uid: 'paul', fiche: paul, increment }), true);
});

test('oublierTelephones : les jetons de notification partent avec le proche, sauf s\'il est déjà revenu', async () => {
  const { oublierTelephones } = require('./retrait-proche');
  const effaces = [];
  // Deux jetons rangés sous sa fiche, lus puis effacés par lot.
  const base = (exists) => {
    let restants = ['j1', 'j2'];
    const coll = (chemin) => ({ limit: () => ({ get: async () => {
      const docs = restants.map((id) => ({ ref: `${chemin}/${id}` }));
      return { empty: !docs.length, size: docs.length, docs };
    } }) });
    return {
      doc: (chemin) => ({ get: async () => ({ exists }), collection: (nom) => coll(`${chemin}/${nom}`) }),
      batch: () => { const l = []; return { delete: (r) => l.push(r), commit: async () => { effaces.push(...l); restants = []; } }; },
    };
  };
  assert.strictEqual(await oublierTelephones({ db: base(false), fid: 'f1', uid: 'paul' }), true);
  assert.deepStrictEqual(effaces, ['families/f1/members/paul/private/j1', 'families/f1/members/paul/private/j2']);
  assert.strictEqual(await oublierTelephones({ db: base(true), fid: 'f1', uid: 'paul' }), false);
  assert.strictEqual(effaces.length, 2);
});
