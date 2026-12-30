const test = require('node:test');
const assert = require('node:assert');
const { envoiVu, vusDuMatin, message, laNuit } = require('./vu-mamie');

// Base factice : fiches par chemin, collections (vusEnAttente, vusFenetre…), getAll, transaction, where('fin', '<=').
function base(docs) {
  const snap = (chemin) => ({ id: chemin.split('/').pop(), exists: chemin in docs, data: () => docs[chemin], get: (k) => (docs[chemin] || {})[k] });
  const d = (chemin) => ({
    chemin,
    get: async () => snap(chemin),
    set: async (v) => { docs[chemin] = v; },
    update: async (v) => { docs[chemin] = { ...docs[chemin], ...v }; },
  });
  const lister = (nom, filtre = () => true) => ({ docs: Object.keys(docs).filter((c) => c.startsWith(`${nom}/`) && c.split('/').length === 2 && filtre(docs[c])).map((c) => ({ id: c.slice(nom.length + 1), data: () => docs[c], ref: { delete: async () => { delete docs[c]; } } })) });
  let file = Promise.resolve(); // transactions l'une après l'autre, comme Firestore (qui rejoue les conflits)
  return {
    docs,
    doc: d,
    getAll: async (...refs) => refs.map((r) => snap(r.chemin)),
    runTransaction: (fn) => (file = file.then(() => fn({ get: (r) => r.get(), set: (r, v) => { docs[r.chemin] = v; }, update: (r, v) => { docs[r.chemin] = { ...docs[r.chemin], ...v }; }, delete: (r) => { delete docs[r.chemin]; } }))),
    collection: (nom) => ({
      get: async () => lister(nom),
      where: (champ, op, val) => ({ get: async () => lister(nom, (v) => v && v[champ] <= val) }),
    }),
  };
}
const JOUR = Date.parse('2026-12-19T13:32:00Z'); // 14 h 32 à Paris
const NUIT = Date.parse('2026-12-19T22:30:00Z'); // 23 h 30 à Paris
const cree = { toMillis: () => Date.parse('2026-12-19T09:05:00Z') };

test('textes : 5 photos, une photo, vidéo, message ; jamais une réponse de la tablette ni un envoi sans auteur', () => {
  assert.deepStrictEqual(message({ type: 'photo', authorUid: 'e', photos: [1, 2, 3, 4, 5], createdAt: cree }, 'Mamie Emma', JOUR),
    { titre: 'Mamie Emma a vu vos 5 photos', texte: 'Envoyées aujourd\'hui à 10 h 05', voir: 'photos' });
  assert.strictEqual(message({ type: 'photo', authorUid: 'e', createdAt: cree }, 'Mamie Emma', JOUR).titre, 'Mamie Emma a vu votre photo');
  assert.strictEqual(message({ type: 'video', authorUid: 'e', createdAt: cree }, 'Mamie Emma', JOUR).voir, 'videos');
  assert.strictEqual(message({ type: 'message', authorUid: 'e', createdAt: cree }, 'Mamie Emma', JOUR).texte, 'Envoyé aujourd\'hui à 10 h 05');
  assert.strictEqual(message({ type: 'photo', authorUid: 'e', createdAt: cree }, 'Mamie Emma', JOUR + 24 * 3600e3).texte, 'Envoyée hier à 10 h 05');
  assert.strictEqual(message({ type: 'reply', authorUid: 'tab' }, 'Mamie', JOUR), null);
  assert.strictEqual(message({ type: 'photo' }, 'Mamie', JOUR), null);
  assert.ok(laNuit(NUIT) && laNuit(Date.parse('2026-12-19T06:30:00Z')) && !laNuit(JOUR) && !laNuit(Date.parse('2026-12-19T07:00:00Z')));
});

test('vu le jour : une notification à l\'auteur seul, une seule fois ; vu la nuit : attend 8 h', async () => {
  const db = base({ 'families/F': { name: 'Mamie Emma' }, 'families/F/members/emmanuel': { status: 'active' }, 'families/F/posts/p': { type: 'photo', authorUid: 'emmanuel', photos: [1, 2], createdAt: cree } });
  const envois = [];
  const pousser = async (_db, fid, uids, data) => { envois.push({ fid, uids, data }); return 1; };
  const post = { type: 'photo', authorUid: 'emmanuel', photos: [1, 2], createdAt: cree };
  assert.strictEqual(await envoiVu({ db, fid: 'F', pid: 'p', avant: post, apres: { ...post, seenAt: 1 }, maintenant: JOUR, pousser }), 'envoye');
  assert.deepStrictEqual(envois[0].uids, ['emmanuel']);
  assert.strictEqual(envois[0].data.titre, 'Mamie Emma a vu vos 2 photos');
  assert.strictEqual(envois[0].data.groupe, 'vu');
  // Déjà vu avant (un bisou, une autre écriture) : rien de plus.
  assert.strictEqual(await envoiVu({ db, fid: 'F', pid: 'p', avant: { ...post, seenAt: 1 }, apres: { ...post, seenAt: 1, x: 1 }, maintenant: JOUR, pousser }), 'rien');
  assert.strictEqual(envois.length, 1);
  // La nuit : rien ne part, l'envoi attend ; à 8 h, il part et la file se vide.
  assert.strictEqual(await envoiVu({ db, fid: 'F', pid: 'p', avant: post, apres: { ...post, seenAt: 1 }, maintenant: NUIT, pousser }), 'attente');
  assert.strictEqual(envois.length, 1);
  assert.ok(db.docs['vusEnAttente/F_p']);
  assert.strictEqual(await vusDuMatin({ db, maintenant: Date.parse('2026-12-20T07:00:00Z'), pousser }), 1);
  assert.strictEqual(envois[1].data.texte, 'Envoyées hier à 10 h 05');
  assert.ok(!db.docs['vusEnAttente/F_p']);
});

test('auteur retiré de la famille : personne n\'est prévenu, ni le jour ni le matin', async () => {
  const post = { type: 'photo', authorUid: 'parti', createdAt: cree };
  const db = base({ 'families/F': { name: 'Mamie Emma' }, 'families/F/posts/p': post, 'vusEnAttente/F_p': { fid: 'F', pid: 'p', uid: 'parti' } });
  const envois = [];
  const pousser = async () => { envois.push(1); return 1; };
  assert.strictEqual(await envoiVu({ db, fid: 'F', pid: 'p', avant: post, apres: { ...post, seenAt: 1 }, maintenant: JOUR, pousser }), 'rien');
  assert.strictEqual(await vusDuMatin({ db, maintenant: JOUR, pousser }), 0);
  assert.strictEqual(envois.length, 0);
  assert.ok(!db.docs['vusEnAttente/F_p'], 'file vidée quand même');
});

// ── Regroupement (23/12, maquette notifications-photos-23-12) ──
const { vusGroupes, messageGroupe, messageReactions, reactionAjoutee, nouvelleReaction, FENETRE_MS } = require('./vu-mamie');
const paris = (hhmm) => Date.parse(`2026-12-23T${hhmm}:00+01:00`);

test('la maquette : 1re tout de suite, les deux suivantes ensemble 2 h après ; rien de perdu', async () => {
  const posts = {
    p1: { type: 'photo', authorUid: 'julie', createdAt: paris('09:10') },
    p2: { type: 'photo', authorUid: 'julie', photos: [1, 2, 3, 4], createdAt: paris('09:45') },
    p3: { type: 'video', authorUid: 'julie', createdAt: paris('10:20') },
  };
  const db = base({ 'families/F': { name: 'Mamie' }, 'families/F/members/julie': { status: 'active' } });
  for (const [k, v] of Object.entries(posts)) db.docs[`families/F/posts/${k}`] = v;
  const envois = [];
  const pousser = async (_db, fid, uids, data) => { envois.push({ uids, data }); return 1; };
  const voir = async (pid, hhmm) => {
    db.docs[`families/F/posts/${pid}`] = { ...posts[pid], seenAt: paris(hhmm) };
    return envoiVu({ db, fid: 'F', pid, avant: posts[pid], apres: db.docs[`families/F/posts/${pid}`], maintenant: paris(hhmm), pousser });
  };
  assert.strictEqual(await voir('p1', '10:02'), 'envoye');
  assert.deepStrictEqual(envois[0].data, { type: 'alerte', groupe: 'vu', fid: 'F', titre: 'Mamie a vu votre photo', texte: 'Envoyée aujourd\'hui à 9 h 10', voir: 'photos', place: 'p1', post: 'p1' });
  assert.strictEqual(await voir('p2', '10:40'), 'groupe');
  assert.strictEqual(await voir('p3', '11:15'), 'groupe');
  assert.strictEqual(envois.length, 1, 'rien ne part pendant la fenêtre');
  // Toutes les 5 minutes : rien avant la fin de la fenêtre.
  assert.strictEqual(await vusGroupes({ db, maintenant: paris('12:00'), pousser }), 0);
  assert.strictEqual(await vusGroupes({ db, maintenant: paris('12:05'), pousser }), 1);
  assert.deepStrictEqual(envois[1].uids, ['julie']);
  assert.strictEqual(envois[1].data.titre, 'Mamie a vu vos 4 photos et votre vidéo');
  assert.strictEqual(envois[1].data.texte, 'Vues entre 10 h 40 et 11 h 15');
  assert.strictEqual(envois[1].data.voir, 'photos');
  assert.strictEqual(envois[1].data.place, 'p2', 'sa propre place : ne remplace pas la première');
  assert.ok(!db.docs['vusFenetre/F_julie'], 'fenêtre fermée');
  // Une heure plus tard, un nouvel envoi vu repart tout de suite.
  db.docs['families/F/posts/p4'] = { type: 'message', authorUid: 'julie', createdAt: paris('12:30') };
  posts.p4 = db.docs['families/F/posts/p4'];
  assert.strictEqual(await voir('p4', '13:00'), 'envoye');
  assert.strictEqual(envois[2].data.titre, 'Mamie a vu votre message');
});

test('fenêtre avec un seul envoi en plus : son texte habituel ; fenêtre vide : rien', async () => {
  const db = base({
    'families/F': { name: 'Mamie' }, 'families/F/members/j': { status: 'active' },
    'families/F/posts/a': { type: 'video', authorUid: 'j', createdAt: paris('09:00'), seenAt: paris('10:30') },
    'vusFenetre/F_j': { fid: 'F', uid: 'j', debut: paris('10:00'), fin: paris('12:00'), pids: ['a'] },
    'vusFenetre/F_k': { fid: 'F', uid: 'k', debut: paris('10:00'), fin: paris('12:00'), pids: [] },
  });
  const envois = [];
  assert.strictEqual(await vusGroupes({ db, maintenant: paris('12:01'), pousser: async (_d, _f, _u, data) => { envois.push(data); } }), 1);
  assert.strictEqual(envois[0].titre, 'Mamie a vu votre vidéo');
  assert.strictEqual(envois[0].texte, 'Envoyée aujourd\'hui à 9 h 00');
  assert.ok(!db.docs['vusFenetre/F_k']);
});

test('fenêtre rouverte pendant la tâche des 5 minutes : la nouvelle reste, les envois de l\'ancienne partent', async () => {
  const db = base({
    'families/F': { name: 'Mamie' }, 'families/F/members/j': { status: 'active' },
    'families/F/posts/a': { type: 'photo', authorUid: 'j', createdAt: paris('09:00'), seenAt: paris('10:30') },
    'vusFenetre/F_j': { fid: 'F', uid: 'j', debut: paris('10:00'), fin: paris('12:00'), pids: ['a'] },
  });
  // Un envoi vu juste après la lecture des fenêtres finies.
  const lire = db.collection;
  const nouvelle = { fid: 'F', uid: 'j', debut: paris('12:00'), fin: paris('14:00'), pids: [] };
  db.collection = (nom) => ({ ...lire(nom), where: (...q) => ({ get: async () => {
    const snap = await lire(nom).where(...q).get();
    const lus = snap.docs.map((x) => ({ ...x, data: ((v) => () => v)(x.data()) }));
    db.docs['vusFenetre/F_j'] = nouvelle;
    return { docs: lus };
  } }) });
  const envois = [];
  assert.strictEqual(await vusGroupes({ db, maintenant: paris('12:00'), pousser: async (_d, _f, _u, data) => { envois.push(data); } }), 1);
  assert.strictEqual(envois.length, 1);
  assert.deepStrictEqual(db.docs['vusFenetre/F_j'], nouvelle);
});

test('fenêtre finie la nuit : ses envois rejoignent ceux de 8 h ; le matin, une seule notification « Vues cette nuit »', async () => {
  const db = base({
    'families/F': { name: 'Mamie' }, 'families/F/members/j': { status: 'active' },
    'families/F/posts/a': { type: 'photo', authorUid: 'j', createdAt: paris('20:00'), seenAt: paris('21:30') },
    'families/F/posts/b': { type: 'photo', authorUid: 'j', createdAt: paris('20:05'), seenAt: paris('23:10') },
    'families/F/posts/c': { type: 'message', authorUid: 'j', createdAt: paris('20:10'), seenAt: paris('23:12') },
    'vusFenetre/F_j': { fid: 'F', uid: 'j', debut: paris('21:00'), fin: paris('23:00'), pids: ['a'] },
  });
  const envois = [];
  const pousser = async (_d, _f, _u, data) => { envois.push(data); };
  assert.strictEqual(await vusGroupes({ db, maintenant: paris('23:00'), pousser }), 0);
  assert.ok(db.docs['vusEnAttente/F_a']);
  for (const pid of ['b', 'c']) {
    const apres = db.docs[`families/F/posts/${pid}`];
    assert.strictEqual(await envoiVu({ db, fid: 'F', pid, avant: { ...apres, seenAt: null }, apres, maintenant: paris('23:12'), pousser }), 'attente');
  }
  const matin = Date.parse('2026-12-24T08:00:00+01:00');
  assert.strictEqual(await vusDuMatin({ db, maintenant: matin, pousser }), 1);
  assert.strictEqual(envois.length, 1);
  assert.strictEqual(envois[0].titre, 'Mamie a vu vos 2 photos et votre message');
  assert.strictEqual(envois[0].texte, 'Vus cette nuit');
  // La notification du matin ouvre une fenêtre : ce qui est vu à 8 h 30 attend 10 h.
  assert.strictEqual(db.docs['vusFenetre/F_j'].fin, matin + FENETRE_MS);
});

test('deux envois vus au même instant : un seul part en premier', async () => {
  const db = base({ 'families/F': { name: 'Mamie' }, 'families/F/members/j': { status: 'active' } });
  const envois = [];
  const pousser = async (_d, _f, _u, data) => { envois.push(data); };
  const p = { type: 'photo', authorUid: 'j', createdAt: paris('09:00') };
  const r = await Promise.all(['a', 'b', 'c'].map((pid) => envoiVu({ db, fid: 'F', pid, avant: p, apres: { ...p, seenAt: 1 }, maintenant: paris('10:00'), pousser })));
  assert.deepStrictEqual(r.sort(), ['envoye', 'groupe', 'groupe']);
  assert.strictEqual(envois.length, 1);
  assert.deepStrictEqual(db.docs['vusFenetre/F_j'].pids.sort(), ['b', 'c']);
});

test('textes regroupés : vidéos seules, messages seuls, même minute', () => {
  const v = (h) => ({ type: 'video', authorUid: 'j', seenAt: paris(h) });
  assert.deepStrictEqual(messageGroupe([v('10:40'), v('10:40')], 'Mamie Emma', paris('12:00')), { titre: 'Mamie Emma a vu vos 2 vidéos', texte: 'Vues à 10 h 40', voir: 'videos' });
  const m = (h) => ({ type: 'message', authorUid: 'j', seenAt: paris(h) });
  assert.deepStrictEqual(messageGroupe([m('10:40'), m('11:00'), m('11:05')], 'Mamie', paris('12:00')), { titre: 'Mamie a vu vos 3 messages', texte: 'Vus entre 10 h 40 et 11 h 05', voir: 'messages' });
  assert.strictEqual(messageGroupe([{ type: 'photo', authorUid: 'j' }, v('10:00'), m('10:01')], 'Mamie', paris('12:00')).titre, 'Mamie a vu votre photo, votre vidéo et votre message');
  assert.strictEqual(messageGroupe([{ type: 'reply', authorUid: 't' }], 'Mamie', paris('12:00')), null);
});

// ── Réactions ──
const avecReactions = (r) => ({ type: 'photo', authorUid: 'julie', createdAt: paris('09:10'), reactions: r });
const re = (nom, e, h) => ({ nom, e, le: paris(h) });

test('textes des réactions : 1, 2, 4 proches ; jamais sa propre réaction ; vidéo ; pas de message écrit', () => {
  const t = paris('11:00');
  assert.deepStrictEqual(messageReactions(avecReactions({ paul: re('Paul', '❤️', '09:30') }), t),
    { titre: 'Paul a réagi ❤️ à votre photo', texte: 'Envoyée aujourd\'hui à 9 h 10', voir: 'photos' });
  assert.deepStrictEqual(messageReactions(avecReactions({ anais: re('Anaïs', '😂', '09:50'), paul: re('Paul', '❤️', '09:30') }), t),
    { titre: 'Paul et Anaïs ont réagi ❤️😂', texte: 'À votre photo envoyée aujourd\'hui à 9 h 10', voir: 'photos' });
  const quatre = { paul: re('Paul', '❤️', '09:30'), anais: re('Anaïs', '😂', '09:50'), marc: re('Marc', '❤️', '11:00'), lea: re('Léa', '❤️', '11:00'), julie: re('Julie', '🔥', '11:00') };
  assert.strictEqual(messageReactions(avecReactions(quatre), t).titre, 'Paul, Anaïs et 2 autres ont réagi ❤️😂');
  assert.strictEqual(messageReactions(avecReactions({ julie: re('Julie', '❤️', '09:30') }), t), null, 'sa propre réaction : rien');
  assert.strictEqual(messageReactions({ ...avecReactions({ paul: re('Paul', '😮', '09:30') }), type: 'video' }, t).titre, 'Paul a réagi 😮 à votre vidéo');
  assert.strictEqual(messageReactions({ ...avecReactions({ paul: re('Paul', '😮', '09:30') }), type: 'message' }, t), null);
});

test('réaction : notification discrète à l\'auteur, même place à chaque fois ; retirée ou la sienne : rien ; la nuit : 8 h', async () => {
  const db = base({ 'families/F': { name: 'Mamie' }, 'families/F/members/julie': { status: 'active' } });
  const envois = [];
  const pousser = async (_d, fid, uids, data) => { envois.push({ uids, data }); };
  const a0 = avecReactions({});
  const a1 = avecReactions({ paul: re('Paul', '❤️', '09:30') });
  assert.ok(nouvelleReaction(a0, a1));
  assert.strictEqual(await reactionAjoutee({ db, fid: 'F', pid: 'p', avant: a0, apres: a1, maintenant: paris('09:30'), pousser }), 'envoye');
  assert.deepStrictEqual(envois[0], { uids: ['julie'], data: { type: 'alerte', groupe: 'reaction', fid: 'F', titre: 'Paul a réagi ❤️ à votre photo', texte: 'Envoyée aujourd\'hui à 9 h 10', voir: 'photos', place: 'p', post: 'p', discret: '1' } });
  const a2 = avecReactions({ paul: re('Paul', '❤️', '09:30'), anais: re('Anaïs', '😂', '09:50') });
  await reactionAjoutee({ db, fid: 'F', pid: 'p', avant: a1, apres: a2, maintenant: paris('09:50'), pousser });
  assert.strictEqual(envois[1].data.place, 'p');
  assert.strictEqual(envois[1].data.titre, 'Paul et Anaïs ont réagi ❤️😂');
  // Retirée, ou l'auteur qui réagit à sa propre photo : rien.
  assert.strictEqual(await reactionAjoutee({ db, fid: 'F', pid: 'p', avant: a2, apres: a1, maintenant: paris('10:00'), pousser }), 'rien');
  assert.strictEqual(await reactionAjoutee({ db, fid: 'F', pid: 'p', avant: a1, apres: avecReactions({ ...a1.reactions, julie: re('Julie', '🔥', '10:00') }), maintenant: paris('10:00'), pousser }), 'rien');
  assert.strictEqual(envois.length, 2);
  // La nuit : attend 8 h, puis une seule notification avec toutes les réactions.
  db.docs['families/F/posts/p'] = a2;
  assert.strictEqual(await reactionAjoutee({ db, fid: 'F', pid: 'p', avant: a1, apres: a2, maintenant: paris('23:30'), pousser }), 'attente');
  assert.strictEqual(envois.length, 2);
  assert.strictEqual(await vusDuMatin({ db, maintenant: Date.parse('2026-12-24T08:00:00+01:00'), pousser }), 1);
  assert.strictEqual(envois[2].data.discret, '1');
  assert.ok(!db.docs['reactionsEnAttente/F_p']);
});

// ── Le cœur de Mamie ──
const { coeurDonne, nouveauCoeur, messageCoeur } = require('./vu-mamie');

test('cœur : tout de suite à l\'auteur, à la place de « a vu » ; les suivants mettent à jour sans son ; pas répété 2 h après', async () => {
  const db = base({ 'families/F': { name: 'Mamie Emma' }, 'families/F/members/j': { status: 'active' } });
  const envois = [];
  const pousser = async (_d, _f, uids, data) => { envois.push({ uids, data }); };
  const P = { a: { type: 'photo', authorUid: 'j', createdAt: paris('09:10'), hearts: 0 }, b: { type: 'photo', authorUid: 'j', photos: [1, 2], createdAt: paris('09:20'), hearts: 0 }, c: { type: 'video', authorUid: 'j', createdAt: paris('09:30'), hearts: 0 } };
  const ecrire = (pid, champs) => { const avant = P[pid]; P[pid] = { ...avant, ...champs }; db.docs[`families/F/posts/${pid}`] = P[pid]; return { db, fid: 'F', pid, avant, apres: P[pid], pousser }; };
  await envoiVu({ ...ecrire('a', { seenAt: paris('10:00') }), maintenant: paris('10:00') });
  assert.strictEqual(await coeurDonne({ ...ecrire('a', { hearts: 1, seenAt: paris('10:01') }), maintenant: paris('10:01') }), 'envoye');
  assert.deepStrictEqual(envois[1], { uids: ['j'], data: { type: 'alerte', groupe: 'vu', fid: 'F', titre: 'Mamie Emma a adoré votre photo ❤️', texte: 'Envoyée aujourd\'hui à 9 h 10', voir: 'photos', place: 'a', post: 'a' } });
  assert.strictEqual(envois[0].data.place, 'a', 'même place que « a vu »');
  assert.strictEqual(await envoiVu({ ...ecrire('b', { seenAt: paris('10:05') }), maintenant: paris('10:05') }), 'groupe');
  assert.strictEqual(await coeurDonne({ ...ecrire('b', { hearts: 1 }), maintenant: paris('10:06') }), 'mise à jour');
  assert.strictEqual(envois[2].data.titre, 'Mamie Emma a adoré vos 3 photos ❤️');
  assert.strictEqual(envois[2].data.place, 'a');
  assert.strictEqual(envois[2].data.discret, '1');
  assert.strictEqual(await envoiVu({ ...ecrire('c', { seenAt: paris('10:10') }), maintenant: paris('10:10') }), 'groupe');
  assert.strictEqual(await vusGroupes({ db, maintenant: paris('12:05'), pousser }), 1);
  assert.strictEqual(envois[3].data.titre, 'Mamie Emma a vu votre vidéo', 'la photo aimée n\'est pas annoncée deux fois');
  assert.strictEqual(envois.length, 4);
  // Un cœur l'après-midi : une nouvelle notification, avec le son.
  assert.strictEqual(await coeurDonne({ ...ecrire('c', { hearts: 1 }), maintenant: paris('15:00') }), 'envoye');
  assert.ok(!envois[4].data.discret);
});

test('cœur sur un message écrit : qui a adoré, et quoi', () => {
  const m = messageCoeur([{ type: 'message', authorUid: 'j', createdAt: paris('09:10') }], 'Mamie Emma', paris('10:00'));
  assert.deepStrictEqual([m.titre, m.texte, m.voir], ['Mamie Emma a adoré votre message ❤️', 'Envoyé aujourd\'hui à 9 h 10', 'messages']);
  assert.strictEqual(messageCoeur([{ type: 'photo', authorUid: 'j' }, { type: 'message', authorUid: 'j' }], '', paris('10:00')).titre, 'Votre proche a adoré votre photo et votre message ❤️');
});

test('cœur la nuit : le matin, « a adoré » et « a vu » séparés ; un cœur annoncé le soir n\'est pas redit', async () => {
  const db = base({
    'families/F': { name: 'Mamie' }, 'families/F/members/j': { status: 'active' },
    'families/F/posts/soir': { type: 'photo', authorUid: 'j', hearts: 1, seenAt: paris('21:30') },
    'families/F/posts/b': { type: 'photo', authorUid: 'j', hearts: 0, seenAt: paris('22:10') },
    'vusFenetre/F_j': { fid: 'F', uid: 'j', fin: paris('23:00'), pids: ['soir', 'b'] },
    'coeursFenetre/F_j': { fid: 'F', uid: 'j', fin: paris('23:30'), pids: ['soir'] },
  });
  const envois = [];
  const pousser = async (_d, _f, _u, data) => { envois.push(data); };
  await vusGroupes({ db, maintenant: paris('23:00'), pousser });
  assert.ok(!db.docs['vusEnAttente/F_soir'] && db.docs['vusEnAttente/F_b']);
  const c = { type: 'video', authorUid: 'j', hearts: 1, seenAt: 1 };
  db.docs['families/F/posts/c'] = c;
  assert.strictEqual(await coeurDonne({ db, fid: 'F', pid: 'c', avant: { ...c, hearts: 0, seenAt: null }, apres: c, maintenant: paris('23:12'), pousser }), 'attente');
  assert.strictEqual(await vusDuMatin({ db, maintenant: Date.parse('2026-12-24T08:00:00+01:00'), pousser }), 2);
  assert.deepStrictEqual(envois.map((e) => e.titre), ['Mamie a adoré votre vidéo ❤️', 'Mamie a vu votre photo']);
  assert.ok(!db.docs['coeursFenetre/F_j'], 'fenêtre d\'hier effacée');
});

test('cœur : jamais deux fois pour le même envoi, ni pour une réponse, ni à un proche parti', async () => {
  const p = { type: 'photo', authorUid: 'j', hearts: 0 };
  assert.ok(nouveauCoeur(p, { ...p, hearts: 1 }));
  assert.ok(nouveauCoeur({ type: 'photo', authorUid: 'j' }, { ...p, hearts: 1 }), 'ancien envoi sans le champ');
  assert.ok(!nouveauCoeur({ ...p, hearts: 1 }, { ...p, hearts: 2 }));
  assert.ok(!nouveauCoeur({ ...p, hearts: 1 }, { ...p, hearts: 1, seenAt: 1 }));
  assert.ok(!nouveauCoeur({ type: 'reply', authorUid: 't' }, { type: 'reply', authorUid: 't', hearts: 1 }));
  assert.strictEqual(messageCoeur([], 'Mamie', paris('10:00')), null);
  const db = base({ 'families/F': { name: 'Mamie' } });
  assert.strictEqual(await coeurDonne({ db, fid: 'F', pid: 'p', avant: p, apres: { ...p, hearts: 1 }, maintenant: paris('10:00'), pousser: async () => assert.fail('parti') }), 'rien');
});
