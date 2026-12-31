// Prévenir toutes les familles d'un coup (Tanguy, 30/12) : le bandeau tout de suite, un e-mail à chaque responsable, une
// seule fois, et rien aux familles en deuil ou parties.

const test = require('node:test');
const assert = require('node:assert');
const s = require('./simulation');
const a = require('./acteurs');
const mail = require('../mail');
const { brancher, mailsA } = require('./commun');

brancher();

const PANNE = { titre: 'Panne de Papote', texte: 'Nous la réparons.' };
const agir = (action, d = {}, qui = a.TANGUY) => s.appeler('gestionAnnonce', { action, ...d }, qui);
const envoyer = async (id, d = {}) => { await agir('envoyer', { id, ...PANNE, courriel: true, ...d }); return agir('courriels', { id }); };
const recus = (qui, sujet = PANNE.titre) => mailsA(qui.email).filter((x) => x === sujet).length;
const refuse = (p, code) => assert.rejects(p, (e) => { assert.strictEqual(e.code, code); return true; });

// Une famille écrite directement : ses responsables, puis de simples proches.
async function famille(fid, admins, proches = [], plus = {}) {
  await s.db.doc(`families/${fid}`).set({ name: 'Mamie', code: `C${fid}`, createdBy: admins[0].uid, admins: admins.slice(1).map((p) => p.uid), abonnement: { statut: 'actif' }, ...plus });
  for (const p of [...admins, ...proches]) await a.rejoindre(p, fid);
  await s.calme();
}

async function quatre() {
  const [julie, thomas, anne, marc] = [await s.compte('Julie', 'julie@exemple.fr'), await s.compte('Thomas', 'thomas@exemple.fr'), await s.compte('Anne', 'anne@exemple.fr'), await s.compte('Marc', 'marc@exemple.fr')];
  await famille('f1', [julie, thomas], [anne]);
  await famille('f2', [julie]); // responsable de deux familles : un seul e-mail
  await s.db.doc('families/f4').set({ name: 'Papi', code: 'Cf4', createdBy: 'personne', admins: [], abonnement: { statut: 'actif' } }); // préparée, vide
  await famille('f3', [marc], [], { fin: { etat: 'deces' } });
  s.boite.length = 0;
  return { julie, thomas, anne, marc };
}

test('panne : bandeau pour tous, un e-mail par responsable, jamais deux, rien à une famille en deuil', async () => {
  const p = await quatre();
  const avant = await agir('lire');
  assert.deepStrictEqual([avant.enCours, avant.familles, avant.personnes, avant.messages], [null, 2, 2, []]);
  await agir('envoyer', { id: 'message-1', ...PANNE, courriel: true });
  // Dans la fiche lue par toutes les applis : ni auteur, ni compte de familles.
  assert.deepStrictEqual(Object.keys(await s.lire('config/annonce')).sort(), ['id', 'jusqua', 'le', 'panne', 'pour', 'secours', 'sorte', 'texte', 'titre']);
  assert.strictEqual(s.boite.length, 0, 'les e-mails partent après, la page n\'attend pas');
  // Deux passages en même temps, puis la page qui redemande : une seule fois chacun.
  await Promise.all([agir('courriels', { id: 'message-1' }), agir('courriels', { id: 'message-1' })]);
  await agir('envoyer', { id: 'message-1', ...PANNE, courriel: true });
  const fin = await agir('courriels', { id: 'message-1' });
  assert.deepStrictEqual([recus(p.julie), recus(p.thomas), recus(p.anne), recus(p.marc)], [1, 1, 0, 0]);
  assert.strictEqual(fin.messages.length, 1);
  const { etat, prevus, envoyes, echecs, par } = fin.messages[0];
  assert.deepStrictEqual([etat, prevus, envoyes, echecs, par], ['fini', 2, 2, 0, a.TANGUY.email]);
  assert.ok((await s.db.collection('annonces/message-1/envois').get()).empty, 'aucune trace des adresses');
});

test('chacun lit ce que devient le SOS chez lui : carte SIM, box, et les deux', async () => {
  const [sim, box, deux] = [await s.compte('Sim', 'sim@exemple.fr'), await s.compte('Box', 'box@exemple.fr'), await s.compte('Deux', 'deux@exemple.fr')];
  const surBox = { abonnement: { statut: 'actif', formule: 'wifi' } };
  await famille('f1', [sim, deux]);
  await famille('f2', [box, deux], [], surBox);
  s.boite.length = 0;
  await envoyer('message-1', { sorte: 'tout', pour: 'responsables' });
  const texte = (p) => s.boite.find((m) => m.a === p.email).texte;
  assert.match(texte(sim), /SOS ne sont pas touchés/);
  assert.match(texte(box), /SOS ne marche pas non plus/);
  assert.match(texte(deux), /SOS ne marche pas non plus/);
  const lu = await s.lire('config/annonce');
  assert.deepStrictEqual([lu.sorte, lu.pour, Object.keys(lu.secours).sort()], ['tout', 'responsables', ['box', 'sim']]);
});

test('réparé : remplace la panne et arrête ses e-mails ; retirer ne touche pas un message plus récent', async () => {
  const p = await quatre();
  await agir('envoyer', { id: 'message-1', ...PANNE, courriel: true });
  await agir('envoyer', { id: 'message-2', titre: 'Papote remarche', texte: 'C\'est réparé.', courriel: false });
  await agir('courriels', { id: 'message-1' });
  assert.strictEqual(recus(p.julie), 0);
  assert.strictEqual((await agir('retirer', { id: 'message-1' })).enCours.id, 'message-2');
  assert.strictEqual((await agir('retirer', { id: 'message-2' })).enCours, null);
  assert.strictEqual(await s.lire('config/annonce'), undefined);
  // Une page restée sur l'ancien numéro : jamais « envoyé » si rien n'est publié.
  await refuse(agir('envoyer', { id: 'message-2', ...PANNE, courriel: true }), 'failed-precondition');
  assert.strictEqual(await s.lire('config/annonce'), undefined);
  // Sans e-mail demandé, aucun ne part, même à l'heure suivante.
  await s.tache('courrielsAReessayer');
  assert.strictEqual(s.boite.length, 0);
});

test('e-mails en panne : nouvel essai à l\'heure suivante, trois au plus ; page fermée avant l\'envoi : ils partent seuls', async () => {
  const p = await quatre();
  const vrai = mail.expedier;
  let casse = true;
  mail.expedier = async (o) => { if (casse && o.a === p.thomas.email) throw new Error('refusé'); return vrai(o); };
  try {
    const r = await envoyer('message-1');
    assert.deepStrictEqual([r.messages[0].etat, r.messages[0].envoyes, r.messages[0].echecs], ['encours', 1, 1]);
    casse = false;
    await s.tache('courrielsAReessayer');
    assert.deepStrictEqual([recus(p.julie), recus(p.thomas)], [1, 1]);
    assert.strictEqual((await agir('lire')).messages[0].etat, 'fini');

    casse = true;
    await agir('envoyer', { id: 'message-2', ...PANNE, courriel: true });
    for (let i = 0; i < 4; i++) await s.tache('courrielsAReessayer');
    const m = (await agir('lire')).messages[0];
    assert.deepStrictEqual([m.id, m.etat, m.envoyes, m.echecs], ['message-2', 'fini', 1, 1]);
    assert.deepStrictEqual([recus(p.julie), recus(p.thomas)], [2, 1]);
  } finally { mail.expedier = vrai; }
});

test('oublié : le bandeau s\'en va après 3 jours, et un e-mail en retard d\'une demi-journée ne part plus', async () => {
  const p = await quatre();
  await agir('envoyer', { id: 'message-1', ...PANNE, courriel: true });
  s.avancer(0.6);
  await s.tache('courrielsAReessayer');
  assert.strictEqual(recus(p.julie), 0);
  const m = (await agir('lire')).messages[0];
  assert.deepStrictEqual([m.etat, m.envoyes, m.echecs], ['fini', 0, 2]);
  s.avancer(2.5);
  assert.strictEqual((await agir('lire')).enCours, null);
});

test('une panne reste affichée jusqu\'à « réparé », rappelée à 9 h une fois par jour ; un autre message part seul', async () => {
  await quatre();
  // Heures fixes, autour du passage à l'heure d'hiver (25/10) : le service directement, pas l'horloge du jour.
  const annonces = require('../annonces').brancher({ db: s.db, logger: { warn() {}, error() {} }, envoyer: async () => {}, permis: async (n) => n, compter: async () => {}, enPause: async () => new Set() });
  const a9 = (jour, heure, decalage) => Date.parse(`${jour}T${heure}:00${decalage}`);
  const mails = [];
  const passer = (t, rappeler = async (l) => { mails.push(l.depuis); }) => annonces.suivre(rappeler, t);
  const publier = (id, d, t, plus = {}) => annonces.publier(id, { ...PANNE, ...d }, { courriel: false, par: 'x', ...plus }, t);
  await publier('message-1', { panne: true }, a9('2026-10-23', '08:00', '+02:00'));
  await passer(a9('2026-10-23', '10:00', '+02:00'));
  assert.deepStrictEqual(mails, [], 'rien le jour même');
  await passer(a9('2026-10-24', '08:00', '+02:00'));
  assert.deepStrictEqual(mails, [], 'pas avant 9 h');
  await Promise.all([passer(a9('2026-10-24', '09:00', '+02:00')), passer(a9('2026-10-24', '09:00', '+02:00'))]);
  await passer(a9('2026-10-24', '10:00', '+02:00'));
  assert.deepStrictEqual(mails, ['depuis hier']);
  await passer(a9('2026-10-25', '08:00', '+01:00'));
  // Envoi raté : redemandé à l'heure suivante.
  await assert.rejects(passer(a9('2026-10-25', '09:00', '+01:00'), async () => { throw new Error('refusé'); }), /refusé/);
  await passer(a9('2026-10-25', '10:00', '+01:00'));
  assert.deepStrictEqual(mails, ['depuis hier', 'depuis 2 jours']);
  // Une faute corrigée : même début, pas de 2e rappel ce jour-là.
  await publier('message-2', { panne: true, titre: 'Papote ne marche pas' }, a9('2026-10-25', '10:30', '+01:00'), { corrige: 'message-1' });
  await passer(a9('2026-10-25', '11:00', '+01:00'));
  for (const j of ['26', '27', '28', '29', '30']) await passer(a9(`2026-10-${j}`, '09:00', '+01:00'));
  assert.deepStrictEqual(mails.slice(2), [3, 4, 5, 6, 7].map((n) => `depuis ${n} jours`));
  const soir = a9('2026-10-30', '20:00', '+01:00');
  const e = await annonces.etat(soir);
  assert.deepStrictEqual([e.enCours.id, e.enCours.panne, e.aFaire.depuis], ['message-2', true, 'depuis 7 jours'], 'toujours là après 3 jours');
  await publier('message-3', { panne: false, titre: 'Papote remarche' }, soir);
  assert.strictEqual((await annonces.etat(soir)).aFaire, null);
  for (const j of ['31', '32', '33']) await passer(Date.parse('2026-10-31T08:00:00Z') + (Number(j) - 31) * 864e5);
  assert.strictEqual((await annonces.etat(soir + 3.1 * 864e5)).enCours, null);
  assert.strictEqual(mails.length, 7);
});

test('panne annoncée : la tâche de chaque heure écrit à Papote, l\'admin et le récap du lundi le disent', async () => {
  await quatre();
  await agir('envoyer', { id: 'message-1', ...PANNE, panne: true, courriel: false });
  s.avancer(2);
  for (let h = 0; h < 4; h++) { s.avancer(0.2); await s.tache('courrielsAReessayer'); }
  assert.ok(mailsA('contact@mapapote.fr').includes('« Panne de Papote » : c\'est réparé ?'));
  assert.match((await s.appeler('gestionDonnees', {}, a.TANGUY)).annonceAFaire.depuis, /^depuis [23] jours$/);
  s.boite.length = 0;
  await s.tache('gestionRecap');
  assert.match(s.boite.map((m) => m.texte).join(' '), /« Panne de Papote » : c'est réparé \? Les familles lisent ce message/);
  await agir('retirer', { id: 'message-1' });
  assert.strictEqual((await s.appeler('gestionDonnees', {}, a.TANGUY)).annonceAFaire, null);
});

test('réservé aux responsables de l\'admin ; l\'essai n\'arrive qu\'à celui qui le demande', async () => {
  const p = await quatre();
  for (const action of ['lire', 'essai', 'envoyer', 'courriels', 'retirer']) await refuse(agir(action, { id: 'message-1', ...PANNE }, p.julie), 'permission-denied');
  await refuse(agir('envoyer', { id: '../config', ...PANNE }), 'invalid-argument');
  await refuse(agir('envoyer', { id: 'message-1', titre: '', texte: 'x' }), 'invalid-argument');
  await refuse(agir('tout'), 'invalid-argument');
  await agir('essai', PANNE);
  assert.deepStrictEqual(s.boite.map((m) => m.a), [a.TANGUY.email]);
  // Essai raté : dit clairement, et jamais renvoyé tout seul une heure plus tard.
  const vrai = mail.expedier;
  mail.expedier = async () => { throw new Error('refusé'); };
  try { await refuse(agir('essai', PANNE), 'failed-precondition'); } finally { mail.expedier = vrai; }
  await s.tache('courrielsAReessayer');
  assert.strictEqual(s.boite.length, 1);
  assert.strictEqual(await s.lire('config/annonce'), undefined);
});
