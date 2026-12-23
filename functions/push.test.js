// Notifications vers les téléphones (push.js) : choix des jetons, jetons abîmés, pannes de Google.
const test = require('node:test');
const assert = require('node:assert');
const push = require('./push');
const { envoyer } = push;
push._test.reglerPause(0); // le nouvel essai n'attend pas pendant les essais

// Base imitée : documents de jetons par proche.
function base(jetons) {
  const maj = [];
  return {
    maj,
    // Comme la vraie base : un chemin de document mal formé ou une lecture de zéro document lève.
    doc: (chemin) => {
      if (chemin.split('/').length !== 6 || chemin.split('/').some((x) => !x)) throw new Error(`chemin de document invalide : ${chemin}`);
      return { chemin, update: async (d) => { maj.push({ chemin, champ: Object.keys(d)[0] }); } };
    },
    getAll: async (...refs) => { if (!refs.length) throw new Error('getAll : au moins un document'); return refs.map((r) => {
      const j = jetons[r.chemin.split('/')[3]];
      return { exists: !!j, get: (champ) => (j ? j[champ] : undefined) };
    }); },
  };
}
// Messagerie imitée : `reponse(jeton, numéroDEnvoi)` rend la réponse de Google pour ce jeton.
function messagerie(reponse = () => ({ success: true })) {
  const envois = [];
  const m = () => ({
    sendEachForMulticast: async (message) => {
      envois.push(message);
      if (message.tokens.length > 500) throw new Error('tokens list must not contain more than 500 items');
      if (!message.tokens.length) throw new Error('tokens must be a non-empty array');
      for (const v of Object.values(message.data)) if (typeof v !== 'string') throw new Error('data must only contain string values');
      const responses = message.tokens.map((t) => reponse(t, envois.length));
      return { responses };
    },
  });
  m.envois = envois;
  return m;
}
const perime = { success: false, error: { code: 'messaging/registration-token-not-registered' } };
const indispo = { success: false, error: { code: 'messaging/unavailable' } };

test('push : chaque proche est prévenu par son app Android, sinon par ses navigateurs', async () => {
  const db = base({ julie: { natifs: ['n-julie'], tokens: ['w-julie'] }, marc: { tokens: ['w-marc1', 'w-marc2'] } });
  const m = messagerie();
  const n = await envoyer(db, 'F1', ['julie', 'marc', 'sans-telephone'], { type: 'call', callId: 'c1' }, 60, { messagerie: m });
  assert.strictEqual(n, 3);
  assert.deepStrictEqual(m.envois[0].tokens, ['n-julie', 'w-marc1', 'w-marc2']);
  assert.strictEqual(m.envois[0].android.priority, 'high');
  assert.strictEqual(m.envois[0].android.ttl, 60_000);
  assert.strictEqual(m.envois[0].webpush.headers.TTL, '60');
  assert.strictEqual(m.envois.length, 1);
});

test('push : personne à prévenir, ou aucun jeton : rien n\'est envoyé, 0 téléphone', async () => {
  const m = messagerie();
  assert.strictEqual(await envoyer(base({}), 'F1', [], { type: 'call' }, 60, { messagerie: m }), 0);
  assert.strictEqual(await envoyer(base({}), 'F1', ['julie'], { type: 'call' }, 60, { messagerie: m }), 0);
  assert.strictEqual(await envoyer(base({ julie: { tokens: [] } }), 'F1', ['julie'], { type: 'call' }, 60, { messagerie: m }), 0);
  assert.strictEqual(await envoyer(base({}), 'F1', undefined, { type: 'call' }, 60, { messagerie: m }), 0);
  assert.strictEqual(m.envois.length, 0);
});

test('push : app Android désinstallée (jeton périmé) : jeton oublié, on se rabat sur le navigateur', async () => {
  const db = base({ julie: { natifs: ['vieux'], tokens: ['w-julie'] } });
  const m = messagerie((t) => (t === 'vieux' ? perime : { success: true }));
  const n = await envoyer(db, 'F1', ['julie'], { type: 'call' }, 60, { messagerie: m });
  assert.strictEqual(n, 1);
  assert.deepStrictEqual(m.envois.map((e) => e.tokens), [['vieux'], ['w-julie']]);
  assert.deepStrictEqual(db.maj, [{ chemin: 'families/F1/members/julie/private/push', champ: 'natifs' }]);
});

test('push : « fin d\'appel » pour l\'app seulement, renvoi de sonnerie pour les navigateurs seulement', async () => {
  const db = base({ julie: { natifs: ['n-julie'], tokens: ['w-julie'] }, marc: { tokens: ['w-marc'] } });
  const m = messagerie();
  assert.strictEqual(await envoyer(db, 'F1', ['julie', 'marc'], { type: 'fin' }, 60, { natifsSeulement: true, messagerie: m }), 1);
  assert.deepStrictEqual(m.envois[0].tokens, ['n-julie']);
  const m2 = messagerie();
  assert.strictEqual(await envoyer(db, 'F1', ['julie', 'marc'], { type: 'call' }, 60, { websSeulement: true, messagerie: m2 }), 1);
  assert.deepStrictEqual(m2.envois[0].tokens, ['w-marc'], 'Julie sonne déjà par son app');
});

test('push : jetons abîmés dans la base (vide, nombre, objet, texte seul) : ignorés, les bons partent', async () => {
  const db = base({
    julie: { tokens: ['', 12, null, { a: 1 }, 'w-julie', 'x'.repeat(5000)] },
    marc: { tokens: 'w-marc-seul' },
    lea: { natifs: [null, ''], tokens: ['w-lea'] },
    tom: { tokens: { pas: 'une liste' } },
  });
  const m = messagerie();
  const n = await envoyer(db, 'F1', ['julie', 'marc', 'lea', 'tom'], { type: 'alerte' }, 600, { messagerie: m });
  assert.strictEqual(n, 3);
  assert.deepStrictEqual(m.envois[0].tokens, ['w-julie', 'w-marc-seul', 'w-lea'], 'Léa n\'a pas vraiment l\'app : son navigateur est prévenu');
});

test('push : le même jeton rangé deux fois, ou chez deux proches : une seule sonnerie', async () => {
  const db = base({ julie: { tokens: ['commun', 'commun', 'w-julie'] }, marc: { tokens: ['commun'] } });
  const m = messagerie();
  const n = await envoyer(db, 'F1', ['julie', 'marc', 'julie'], { type: 'call' }, 60, { messagerie: m });
  assert.strictEqual(n, 2);
  assert.deepStrictEqual(m.envois[0].tokens, ['commun', 'w-julie']);
});

test('push : un identifiant de proche abîmé n\'empêche pas de prévenir les autres', async () => {
  const db = base({ julie: { tokens: ['w-julie'] } });
  const m = messagerie();
  const n = await envoyer(db, 'F1', [null, '', 'a/b', 42, 'julie'], { type: 'alerte' }, 600, { messagerie: m });
  assert.strictEqual(n, 1);
});

test('push : les données partent toujours en texte (un nombre ferait refuser tout le message)', async () => {
  const db = base({ julie: { tokens: ['w-julie'] } });
  const m = messagerie();
  const n = await envoyer(db, 'F1', ['julie'], { type: 'alerte', jours: 3, vrai: true, vide: null, absent: undefined, texte: 'ok' }, 600, { messagerie: m });
  assert.strictEqual(n, 1);
  assert.deepStrictEqual(m.envois[0].data, { type: 'alerte', jours: '3', vrai: 'true', texte: 'ok' });
});

test('push : plus de 500 jetons : envoyés par paquets de 500', async () => {
  const jetons = {};
  const uids = [];
  for (let i = 0; i < 101; i += 1) { uids.push(`u${i}`); jetons[`u${i}`] = { tokens: Array.from({ length: 10 }, (_, k) => `j${i}-${k}`) }; }
  const m = messagerie();
  const n = await envoyer(base(jetons), 'F1', uids, { type: 'call' }, 60, { messagerie: m });
  assert.strictEqual(n, 1010);
  assert.deepStrictEqual(m.envois.map((e) => e.tokens.length), [500, 500, 10]);
});

test('push : Google ne répond pas au premier essai : le deuxième passe, le téléphone sonne', async () => {
  const db = base({ julie: { tokens: ['w-julie'] } });
  let essais = 0;
  const hoquet = () => ({ sendEachForMulticast: async (msg) => { essais += 1; if (essais === 1) throw new Error('socket hang up'); return { responses: msg.tokens.map(() => ({ success: true })) }; } });
  assert.strictEqual(await envoyer(db, 'F1', ['julie'], { type: 'call' }, 60, { messagerie: hoquet }), 1);
  assert.strictEqual(essais, 2);
});

test('push : Google en panne aux deux essais : l\'erreur remonte, aucun jeton oublié', async () => {
  const db = base({ julie: { tokens: ['w-julie'] } });
  let essais = 0;
  const panne = () => ({ sendEachForMulticast: async () => { essais += 1; throw new Error('getaddrinfo ENOTFOUND fcm.googleapis.com'); } });
  await assert.rejects(envoyer(db, 'F1', ['julie'], { type: 'call' }, 60, { messagerie: panne }), /ENOTFOUND/);
  assert.strictEqual(essais, 2, 'un seul nouvel essai');
  assert.deepStrictEqual(db.maj, []);
});

test('push : erreur passagère sur un seul jeton : lui seul est réessayé, une fois', async () => {
  const db = base({ julie: { tokens: ['w-julie'] }, marc: { tokens: ['w-marc'] } });
  const m = messagerie((t, envoi) => (t === 'w-marc' && envoi === 1 ? indispo : { success: true }));
  const n = await envoyer(db, 'F1', ['julie', 'marc'], { type: 'call' }, 60, { messagerie: m });
  assert.strictEqual(n, 2);
  assert.deepStrictEqual(m.envois.map((e) => e.tokens), [['w-julie', 'w-marc'], ['w-marc']], 'Julie ne sonne pas deux fois');
  assert.deepStrictEqual(db.maj, []);
});

test('push : erreur passagère qui dure : le jeton est gardé pour la prochaine fois', async () => {
  const db = base({ julie: { tokens: ['w-julie'] } });
  const m = messagerie(() => indispo);
  assert.strictEqual(await envoyer(db, 'F1', ['julie'], { type: 'call' }, 60, { messagerie: m }), 0);
  assert.strictEqual(m.envois.length, 2);
  assert.deepStrictEqual(db.maj, []);
});

test('push : app Android en erreur passagère (pas périmée) : le navigateur de secours est quand même prévenu', async () => {
  const db = base({ julie: { natifs: ['n-julie'], tokens: ['w-julie'] } });
  const m = messagerie((t) => (t === 'n-julie' ? indispo : { success: true }));
  assert.strictEqual(await envoyer(db, 'F1', ['julie'], { type: 'call' }, 60, { messagerie: m }), 1);
  assert.deepStrictEqual(db.maj, [], 'le jeton de l\'app est gardé');
});

test('push : jeton refusé par Google comme invalide : oublié lui aussi', async () => {
  const db = base({ julie: { tokens: ['casse', 'w-julie'] } });
  const m = messagerie((t) => (t === 'casse' ? { success: false, error: { code: 'messaging/invalid-registration-token' } } : { success: true }));
  assert.strictEqual(await envoyer(db, 'F1', ['julie'], { type: 'alerte' }, 600, { messagerie: m }), 1);
  assert.deepStrictEqual(db.maj, [{ chemin: 'families/F1/members/julie/private/push', champ: 'tokens' }]);
});

test('push : « fin d\'appel » (app seulement) avec un jeton d\'app périmé : pas de repli sur le navigateur', async () => {
  const db = base({ julie: { natifs: ['vieux'], tokens: ['w-julie'] } });
  const m = messagerie((t) => (t === 'vieux' ? perime : { success: true }));
  assert.strictEqual(await envoyer(db, 'F1', ['julie'], { type: 'fin' }, 60, { natifsSeulement: true, messagerie: m }), 0);
  assert.deepStrictEqual(m.envois.map((e) => e.tokens), [['vieux']], 'le navigateur ne reçoit pas un message qu\'il ne comprend pas');
});

// App iPhone (ios/, 05/12) : jetons « ios », prévenus comme un navigateur mais avec le texte de la notification.
test('push : app iPhone : envoi à part avec le texte de la notification (bloc apns), comme le navigateur', async () => {
  const db = base({ julie: { ios: ['i-julie'] }, marc: { tokens: ['w-marc'] } });
  const m = messagerie();
  const n = await envoyer(db, 'F1', ['julie', 'marc'], { type: 'appel', cid: 'c1', fid: 'F1', nom: 'Mamie' }, 45, { messagerie: m });
  assert.strictEqual(n, 2);
  assert.strictEqual(m.envois.length, 2);
  assert.deepStrictEqual(m.envois[0].tokens, ['w-marc']);
  assert.strictEqual(m.envois[0].apns, undefined);
  const ios = m.envois[1];
  assert.deepStrictEqual(ios.tokens, ['i-julie']);
  assert.strictEqual(ios.apns.payload.aps.alert.title, 'Mamie vous appelle');
  assert.strictEqual(ios.apns.payload.aps['interruption-level'], 'time-sensitive');
  assert.strictEqual(ios.apns.payload.lien, '/?appel=c1&famille=F1');
  assert.strictEqual(ios.apns.headers['apns-collapse-id'], 'appel-c1');
  assert.strictEqual(ios.data.type, 'appel');
});

test('push : app iPhone : jamais les messages réservés à l\'app Android (connexion)', async () => {
  const db = base({ julie: { ios: ['i-julie'], natifs: ['n-julie'] } });
  const m = messagerie();
  await envoyer(db, 'F1', ['julie'], { type: 'connexion', cid: 'c1', connexion: 'secret' }, 45, { messagerie: m, natifsSeulement: true });
  assert.deepStrictEqual(m.envois.map((e) => e.tokens), [['n-julie']]);
});

test('push : app iPhone : « fin » (un autre proche a décroché) part en message discret, pour retirer « X vous appelle »', async () => {
  const db = base({ julie: { ios: ['i-julie'] }, marc: { tokens: ['w-marc'] } });
  const m = messagerie();
  await envoyer(db, 'F1', ['julie', 'marc'], { type: 'fin', cid: 'c1' }, 60, { messagerie: m, natifsSeulement: true });
  assert.deepStrictEqual(m.envois.map((e) => e.tokens), [['i-julie']], 'le navigateur ne le reçoit toujours pas');
  const e = m.envois[0];
  assert.strictEqual(e.apns.headers['apns-push-type'], 'background');
  assert.strictEqual(e.apns.payload.aps['content-available'], 1);
  assert.strictEqual(e.apns.payload.aps.alert, undefined);
  assert.deepStrictEqual([e.data.type, e.data.cid], ['fin', 'c1']);
});

test('push : app iPhone : jeton périmé oublié, et le proche compte comme sans téléphone', async () => {
  const db = base({ julie: { ios: ['i-julie'] } });
  const m = messagerie(() => perime);
  const sans = [];
  const n = await envoyer(db, 'F1', ['julie'], { type: 'alerte', titre: 'Tablette débranchée', texte: 'x' }, 60, { messagerie: m, debranche: async (_db, _fid, s) => { sans.push(...s); } });
  assert.strictEqual(n, 0);
  assert.deepStrictEqual(db.maj, [{ chemin: 'families/F1/members/julie/private/push', champ: 'ios' }]);
  assert.deepStrictEqual(sans, [{ uid: 'julie', perdu: true }]);
});

test('push : textes iPhone identiques à ceux du navigateur (web/sw.js), liens sûrs', () => {
  const { pourIphone, apnsPour } = push;
  assert.deepStrictEqual(pourIphone({ type: 'manque', cid: 'c2', nom: 'Papi' }), { titre: 'Appel manqué de Papi', texte: 'Touchez pour rappeler', lien: '/?rappeler=1', groupe: 'appel-c2', urgent: false });
  const sos = pourIphone({ type: 'alerte', urgence: 'sos', fid: 'F1', quand: '123', nom: 'Mamie' });
  assert.strictEqual(sos.lien, '/?famille=F1&rappeler=1&sos=1&quand=123');
  assert.strictEqual(sos.urgent, true);
  assert.strictEqual(pourIphone({ type: 'alerte', relance: 'photo', fid: 'F1', titre: 'Une photo ?' }).lien, '/?famille=F1&envoyer=photo');
  assert.strictEqual(pourIphone({ type: 'alerte', titre: 'Paiement', abonnement: '1' }).lien, '/?abonnement=1');
  // Identifiants mal formés : jamais recopiés dans le lien.
  assert.strictEqual(pourIphone({ type: 'appel', cid: '../x', fid: 'a&b=c' }).lien, '/?appel=');
  assert.strictEqual(pourIphone({ type: 'fin', cid: 'c1' }), null);
  assert.strictEqual(apnsPour({ type: 'fin' }, 60).headers['apns-push-type'], 'background');
});

test('push : secours par e-mail déjà prévu (« pas vue », paiement) : pas de « votre téléphone ne sonne plus » dans la même minute (4e relecture, 10/12)', async () => {
  for (const [secours, attendu] of [[true, true], [false, false]]) {
    const db = base({ julie: { ios: ['i-julie'] } });
    const options = [];
    await envoyer(db, 'F1', ['julie'], { type: 'alerte', titre: 'Pas vue', texte: 'x' }, 60, { secoursParMail: secours, messagerie: messagerie(() => perime), debranche: async (_db, _fid, _s, o) => { options.push(o); } });
    assert.deepStrictEqual(options, [{ sansMail: attendu }]);
  }
});

test('alertes : chaque sujet a sa place sur le téléphone, un groupe inconnu retombe sur la place des alertes de la tablette', () => {
  const groupe = (d) => push.pourIphone({ type: 'alerte', titre: 'T', ...d }).groupe;
  assert.strictEqual(groupe({}), 'alerte-tablette');
  assert.strictEqual(groupe({ groupe: 'alerte-paiement' }), 'alerte-paiement');
  assert.strictEqual(groupe({ groupe: 'alerte-nouvelles' }), 'alerte-nouvelles');
  assert.strictEqual(groupe({ groupe: 'alerte-forfait' }), 'alerte-forfait');
  assert.strictEqual(groupe({ groupe: 'nimporte-quoi' }), 'alerte-tablette');
  assert.strictEqual(groupe({ groupe: 'alerte-paiement', relance: 'photo' }), 'relance-photo');
  assert.strictEqual(push.pourIphone({ type: 'demande', titre: 'T', groupe: 'alerte-paiement' }).groupe, '');
  assert.strictEqual(push.apnsPour({ type: 'alerte', titre: 'T', groupe: 'alerte-paiement' }, 60).headers['apns-collapse-id'], 'alerte-paiement');
});

// Passe notifications (10/12).
test('push : « fin » aux navigateurs seulement (ni app Android, ni app iPhone), sans e-mail « ne sonne plus »', async () => {
  const db = base({ julie: { natifs: ['n-julie'], tokens: ['w-julie'] }, marc: { tokens: ['w-marc'], ios: ['i-marc'] }, lea: {} });
  const m = messagerie();
  const perdus = [];
  const n = await envoyer(db, 'F1', ['julie', 'marc', 'lea'], { type: 'fin', cid: 'c1' }, 60, { navigateursSeulement: true, messagerie: m, debranche: async (...a) => perdus.push(a) });
  assert.strictEqual(n, 1);
  assert.deepStrictEqual(m.envois.flatMap((e) => e.tokens), ['w-marc']);
  assert.strictEqual(perdus.length, 0);
});

test('push : aucun téléphone atteint et l\'appelant écrit lui-même : pas de 2e e-mail « ne sonne plus » en même temps', async () => {
  const db = base({ julie: { tokens: ['w-julie'] } });
  const vus = [];
  const debranche = async (db_, fid, sans, o) => vus.push(o.sansMail);
  await envoyer(db, 'F1', ['julie'], { type: 'alerte', titre: 'T' }, 60, { messagerie: messagerie(() => perime), debranche, secoursParMail: true });
  await envoyer(base({ julie: { tokens: ['w-julie'] } }), 'F1', ['julie'], { type: 'alerte', titre: 'T' }, 60, { messagerie: messagerie(() => perime), debranche });
  assert.deepStrictEqual(vus, [true, false]);
});

test('push : iPhone, appel manqué et demande ouvrent la bonne famille et le bon écran', () => {
  assert.strictEqual(push.pourIphone({ type: 'manque', cid: 'c2', fid: 'F1', nom: 'Papi' }).lien, '/?famille=F1&rappeler=1');
  assert.strictEqual(push.pourIphone({ type: 'demande', fid: 'F1', titre: 'Léa veut rejoindre la famille' }).lien, '/?famille=F1&voir=membres');
  assert.strictEqual(push.pourIphone({ type: 'alerte', fid: 'F1', titre: 'La tablette ne répond plus' }).lien, '/?famille=F1');
});

test('deux familles : chaque alerte, relance et SOS garde sa place sur l\'iPhone (première semaine rejouée, 10/12)', () => {
  const groupe = (d) => push.pourIphone({ type: 'alerte', titre: 'T', ...d }).groupe;
  assert.strictEqual(groupe({ fid: 'F1' }), 'alerte-tablette-F1');
  assert.strictEqual(groupe({ fid: 'F2' }), 'alerte-tablette-F2');
  assert.strictEqual(groupe({ fid: 'F1', groupe: 'alerte-nouvelles' }), 'alerte-nouvelles-F1');
  assert.strictEqual(groupe({ fid: 'F1', relance: 'photo' }), 'relance-photo-F1');
  assert.strictEqual(groupe({ fid: 'F1', urgence: 'sos' }), 'alerte-sos-F1');
  assert.strictEqual(groupe({ fid: '../x' }), 'alerte-tablette');
  assert.strictEqual(push.pourIphone({ type: 'demande', fid: 'F1', titre: 'T' }).groupe, '');
});

test('iPhone : « C\'est l\'anniversaire de … » ouvre l\'agenda, à sa propre place (16/12)', () => {
  const n = require('./push').pourIphone({ type: 'alerte', groupe: 'anniversaire', voir: 'agenda', fid: 'F1', titre: 'C\'est l\'anniversaire de Léo aujourd\'hui', texte: 'x' });
  assert.strictEqual(n.lien, '/?famille=F1&voir=agenda');
  assert.strictEqual(n.groupe, 'anniversaire-F1');
  assert.strictEqual(require('./push').pourIphone({ type: 'alerte', voir: '../x', fid: 'F1', titre: 't' }).lien, '/?famille=F1');
});

test('iPhone : « vu » et réactions ont une place par envoi ; réaction sans son (passive) ; lien vers l\'envoi', () => {
  const { pourIphone: iph, apnsPour: apns } = require('./push');
  const vu = iph({ type: 'alerte', groupe: 'vu', fid: 'F', titre: 'Mamie a vu votre photo', texte: 'x', voir: 'photos', place: 'p1', post: 'p1' });
  assert.strictEqual(vu.groupe, 'vu-F-p1');
  assert.strictEqual(vu.lien, '/?famille=F&voir=photos&post=p1');
  assert.strictEqual(vu.discret, false);
  assert.strictEqual(apns({ type: 'alerte', groupe: 'vu', fid: 'F', titre: 't', place: 'p1' }, 60).payload.aps.sound, 'default');
  const r = apns({ type: 'alerte', groupe: 'reaction', fid: 'F', titre: 'Paul a réagi ❤️ à votre photo', texte: 'x', voir: 'photos', place: 'p1', post: 'p1', discret: '1' }, 60);
  assert.strictEqual(r.headers['apns-collapse-id'], 'reaction-F-p1');
  assert.strictEqual(r.payload.aps.sound, undefined);
  assert.strictEqual(r.payload.aps['interruption-level'], 'passive');
  // Un identifiant d'envoi mal formé n'entre ni dans la place ni dans le lien.
  const mal = iph({ type: 'alerte', groupe: 'vu', fid: 'F', titre: 't', voir: 'photos', place: 'a/b', post: '<x>' });
  assert.strictEqual(mal.groupe, 'vu-F');
  assert.strictEqual(mal.lien, '/?famille=F&voir=photos');
});
