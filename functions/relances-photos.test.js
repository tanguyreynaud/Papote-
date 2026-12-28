// Relance « Une photo pour Mamie ? » (relances-photos.js, Tanguy 20/11) : décision sans base, puis la tâche entière
// sur une petite base en mémoire.
const test = require('node:test');
const assert = require('node:assert');
const { decision, decisionCoucou, messageCoucou, ligneNouvelle, varianteCoucou, COUCOUS, message, relancesPhotos, rienRecu, vraiAppel, ordreDuTour, SANS_ENVOI, JOURS_SANS_RIEN } = require('./relances-photos');

const JOUR = 24 * 3600_000;
const T = Date.parse('2026-11-20T17:00:00Z');

test('le proche : 7 jours sans rien envoyer pour pouvoir être relancé (Tanguy, 14/12 ; 2 jours avant) ; 6 jours : non', () => {
  assert.strictEqual(SANS_ENVOI, 7 * JOUR);
  assert.strictEqual(JOURS_SANS_RIEN, 7);
  assert.deepStrictEqual(decision({ dernierEnvoi: T - 7 * JOUR, arrivee: T - 60 * JOUR, etat: null, maintenant: T }), { relancer: true, etat: { le: T, n: 1 } });
  assert.deepStrictEqual(decision({ dernierEnvoi: T - 6 * JOUR, arrivee: T - 60 * JOUR, etat: null, maintenant: T }), { relancer: false, etat: null });
  assert.deepStrictEqual(decision({ dernierEnvoi: T - 2 * JOUR, arrivee: T - 60 * JOUR, etat: null, maintenant: T }), { relancer: false, etat: null });
});

test('arrivé il y a 6 jours, sans envoi : rien ; jamais rien envoyé depuis 7 jours : peut être relancé', () => {
  assert.strictEqual(decision({ dernierEnvoi: null, arrivee: T - 6 * JOUR, etat: null, maintenant: T }).relancer, false);
  assert.strictEqual(decision({ dernierEnvoi: null, arrivee: T - 7 * JOUR, etat: null, maintenant: T }).relancer, true);
  assert.strictEqual(decision({ dernierEnvoi: null, arrivee: null, etat: null, maintenant: T }).relancer, false);
});

test('une par semaine, puis une par mois après 2 relances sans envoi', () => {
  const d = (le, n) => decision({ dernierEnvoi: T - 40 * JOUR, arrivee: T - 90 * JOUR, etat: { le, n }, maintenant: T });
  assert.strictEqual(d(T - 6 * JOUR, 1).relancer, false, '6 jours après la 1re');
  assert.deepStrictEqual(d(T - 7 * JOUR, 1), { relancer: true, etat: { le: T, n: 2 } });
  assert.strictEqual(d(T - 7 * JOUR, 2).relancer, false, 'après 2 : plus chaque semaine');
  assert.strictEqual(d(T - 29 * JOUR, 2).relancer, false);
  assert.deepStrictEqual(d(T - 30 * JOUR, 2), { relancer: true, etat: { le: T, n: 3 } });
  assert.strictEqual(d(T - 30 * JOUR, 5).relancer, true);
});

test('un envoi après la relance remet le compte à zéro', () => {
  assert.deepStrictEqual(decision({ dernierEnvoi: T - JOUR, arrivee: T - 90 * JOUR, etat: { le: T - 10 * JOUR, n: 3 }, maintenant: T }),
    { relancer: false, etat: { le: null, n: 0 } });
  // Envoi après la relance, puis de nouveau rien : rappel possible, le compte repart à 1.
  assert.deepStrictEqual(decision({ dernierEnvoi: T - 8 * JOUR, arrivee: T - 90 * JOUR, etat: { le: T - 20 * JOUR, n: 2 }, maintenant: T }),
    { relancer: true, etat: { le: T, n: 1 } });
});

test('« rien reçu depuis 7 jours » se compte en jours de Paris', () => {
  const soir = Date.parse('2026-12-11T17:00:00Z'); // vendredi 11/12, 18 h
  assert.strictEqual(rienRecu(null, soir), true, 'jamais rien reçu');
  assert.strictEqual(rienRecu(Date.parse('2026-12-11T07:00:00Z'), soir), false, 'ce matin');
  assert.strictEqual(rienRecu(Date.parse('2026-12-09T22:30:00Z'), soir), false, 'avant-hier : plus de rappel dès 2 jours (14/12)');
  assert.strictEqual(rienRecu(Date.parse('2026-12-04T23:30:00Z'), soir), false, 'samedi 5/12 0 h 30 à Paris : il y a 6 jours');
  assert.strictEqual(rienRecu(Date.parse('2026-12-04T22:30:00Z'), soir), true, 'vendredi 4/12 23 h 30 : il y a 7 jours');
  // Samedi 12/12 11 h : un envoi du samedi 5/12 au soir date de 6 jours et demi seulement, mais d'il y a 7 jours de calendrier.
  assert.strictEqual(rienRecu(Date.parse('2026-12-05T19:00:00Z'), Date.parse('2026-12-12T10:00:00Z')), true);
});

test('le tour : le plus ancien envoi d\'abord ; à égalité, relancé il y a le plus longtemps', () => {
  const ids = (l) => ordreDuTour(l).map((x) => x.id);
  assert.deepStrictEqual(ids([{ id: 'a', depuis: 5 }, { id: 'b', depuis: 2 }, { id: 'c', depuis: 9 }]), ['b', 'a', 'c']);
  assert.deepStrictEqual(ids([{ id: 'a', depuis: 5, le: 30 }, { id: 'b', depuis: 5, le: 10 }, { id: 'c', depuis: 5 }]), ['c', 'b', 'a']);
  assert.deepStrictEqual(ids([{ id: 'b', depuis: 5 }, { id: 'a', depuis: 5 }]), ['a', 'b']);
});

test('texte clair et concret : le fait, puis quoi faire ; sans reproche personnel ni accord au féminin (Tanguy, 09/12)', () => {
  assert.deepStrictEqual(message('Papi Jean', 7), {
    titre: 'Papi Jean n\'a rien reçu depuis 7 jours',
    texte: 'Envoyez-lui une photo de votre journée : elle s\'affiche tout de suite sur sa tablette.',
  });
  assert.strictEqual(message('Mamie Emma', 9).titre, 'Mamie Emma n\'a rien reçu depuis 9 jours');
  // Jamais moins que le seuil de 7 jours dans le texte.
  assert.strictEqual(message('Mamie Emma', 2).titre, 'Mamie Emma n\'a rien reçu depuis 7 jours');
  // Jamais rien reçu, ou plus d'un mois : pas de compte qu'on ne connaît pas.
  assert.strictEqual(message('Mamie Emma', null).titre, 'Mamie Emma n\'a rien reçu depuis longtemps');
  assert.strictEqual(message('Mamie Emma', 45).titre, 'Mamie Emma n\'a rien reçu depuis longtemps');
  assert.strictEqual(message(null, 8).titre, 'Votre proche n\'a rien reçu depuis 8 jours');
  for (const j of [7, 9, 30, null]) {
    const t = message('Mamie Emma', j);
    assert.ok(!/pas envoyé|contente|vous n'avez|idée de photo/i.test(`${t.titre} ${t.texte}`));
    assert.ok(t.titre.length <= 42, `titre court : ${t.titre}`);
  }
});

// ---------- La tâche entière, sur une base en mémoire ----------

function base(docs) {
  const d = new Map(Object.entries(docs));
  const ecrits = [];
  const snap = (chemin) => ({
    id: chemin.split('/').pop(), exists: d.has(chemin), ref: ref(chemin),
    data: () => d.get(chemin), get: (k) => (d.get(chemin) || {})[k],
  });
  const ref = (chemin) => ({
    path: chemin,
    collection: (nom) => coll(`${chemin}/${nom}`),
    get: async () => snap(chemin),
    update: async (v) => { ecrits.push({ chemin, v }); d.set(chemin, { ...d.get(chemin), ...v }); },
  });
  const coll = (chemin, filtre = () => true) => ({
    doc: (id) => ref(`${chemin}/${id}`),
    where: (champ, op, val) => coll(chemin, (x) => filtre(x) && (op !== '>=' || (x[champ] && x[champ] >= val))),
    get: async () => ({ docs: [...d.keys()].filter((k) => k.startsWith(`${chemin}/`) && !k.slice(chemin.length + 1).includes('/') && filtre(d.get(k))).map(snap) }),
  });
  return { collection: (nom) => coll(nom), ecrits, d };
}

function famille(o = {}) {
  const vue = new Date(T - 3600_000);
  return {
    'families/f1': { name: 'Mamie Emma', abonnement: { statut: 'actif' }, ...(o.famille || {}) },
    'families/f1/members/tab': { role: 'tablette', lastOnline: new Date(T - 60_000), lastSeen: o.pasVue ? new Date(T - 10 * JOUR) : vue, lastActive: o.pasVue ? new Date(T - 10 * JOUR) : vue, joinedAt: new Date(T - 90 * JOUR) },
    'families/f1/members/julie': { role: 'famille', name: 'Julie', joinedAt: new Date(T - 90 * JOUR) },
    'families/f1/members/paul': { role: 'famille', name: 'Paul', joinedAt: new Date(T - 90 * JOUR) },
    'families/f1/members/ana': { role: 'famille', name: 'Ana', status: 'pending', joinedAt: new Date(T - 90 * JOUR) },
    'families/f1/posts/p1': { type: 'photo', authorUid: 'julie', createdAt: new Date(T - 7 * JOUR) },
    'families/f1/posts/p2': { type: 'message', authorUid: 'paul', createdAt: new Date(T - 9 * JOUR) },
    ...(o.docs || {}),
  };
}
const sansPause = { collection: () => ({ where: () => ({ get: async () => ({ docs: [] }) }) }) };

// Les jours suivants, la tablette répond toujours et la personne a été vue il y a une heure.
function vivante(db, quand) {
  const vue = new Date(quand - 3600_000);
  db.d.set('families/f1/members/tab', { ...db.d.get('families/f1/members/tab'), lastOnline: new Date(quand - 60_000), lastSeen: vue, lastActive: vue });
}

async function lancer(docs, maintenant = T) {
  const db = base(docs);
  const coll = db.collection;
  db.collection = (nom) => (nom === 'commandes' ? sansPause.collection() : coll(nom));
  const envois = [];
  const pousser = async (_db, fid, uids, data) => { envois.push({ fid, uids, data }); return 1; };
  const n = await relancesPhotos({ hasard: () => 0, db, maintenant, pousser });
  const suite = async (quand) => { vivante(db, quand); return relancesPhotos({ hasard: () => 0, db, maintenant: quand, pousser }); };
  return { n, envois, db, suite };
}
const post = (id, auteur, il_y_a) => ({ [`families/f1/posts/${id}`]: { type: 'photo', authorUid: auteur, createdAt: new Date(T - il_y_a) } });

test('tâche : rien reçu depuis 7 jours → un seul proche, celui dont l\'envoi est le plus ancien (Paul) ; pas Julie, ni Ana (en attente), ni la tablette', async () => {
  const { n, envois, db, suite } = await lancer(famille());
  assert.strictEqual(n, 1);
  assert.deepStrictEqual(envois.map((e) => e.uids), [['paul']]);
  assert.deepStrictEqual(envois[0].data, { type: 'alerte', relance: 'photo', fid: 'f1', titre: 'Mamie Emma n\'a rien reçu depuis 7 jours', texte: 'Envoyez-lui une photo de votre journée : elle s\'affiche tout de suite sur sa tablette.' });
  assert.ok(Object.values(envois[0].data).every((v) => typeof v === 'string'), 'données FCM en chaînes');
  assert.strictEqual(db.d.get('families/f1/members/paul').relancePhotos.n, 1);
  assert.strictEqual(db.d.get('families/f1/members/julie').relancePhotos, undefined);
  // Le lendemain (samedi), toujours rien : c'est le tour de Julie, et le compte des jours suit.
  assert.strictEqual(await suite(T + JOUR), 1);
  assert.deepStrictEqual(envois.map((e) => e.uids.join()), ['paul', 'julie']);
  assert.strictEqual(envois[1].data.titre, 'Mamie Emma n\'a rien reçu depuis 8 jours');
  // Le surlendemain : tout le monde a eu son rappel cette semaine, plus personne.
  assert.strictEqual(await suite(T + 2 * JOUR), 0);
  // Une semaine après, toujours rien : Paul de nouveau.
  assert.strictEqual(await suite(T + 7 * JOUR), 1);
  assert.strictEqual(envois[2].uids.join(), 'paul');
  assert.strictEqual(envois[2].data.titre, 'Mamie Emma n\'a rien reçu depuis 14 jours');
});

test('tâche : Mamie a reçu quelque chose dans les 7 derniers jours, de n\'importe qui → personne n\'est relancé, même Paul (9 jours)', async () => {
  assert.strictEqual((await lancer(famille({ docs: post('p3', 'julie', 3 * 3600_000) }))).n, 0, 'ce matin');
  assert.strictEqual((await lancer(famille({ docs: post('p3', 'julie', 30 * 3600_000) }))).n, 0, 'hier midi');
  assert.strictEqual((await lancer(famille({ docs: post('p3', 'julie', 6 * JOUR) }))).n, 0, 'il y a 6 jours');
  // Ce que la tablette envoie elle-même ne compte pas comme « reçu ».
  assert.strictEqual((await lancer(famille({ docs: post('p3', 'tab', 3 * 3600_000) }))).n, 1);
});

test('tâche : un appel décroché d\'au moins une minute, dans les 7 derniers jours, suspend le rappel ; manqué, refusé ou trop court : non', async () => {
  const appel = (o) => ({ 'families/f1/calls/c1': { callerUid: 'julie', state: 'ended', createdAt: new Date(T - 20 * 3600_000), endedAt: new Date(T - 20 * 3600_000 + 5 * 60_000), answer: { type: 'answer' }, ...o } });
  assert.strictEqual((await lancer(famille({ docs: appel() }))).n, 0, 'cinq minutes hier soir');
  assert.strictEqual((await lancer(famille({ docs: appel({ answer: null, state: 'missed' }) }))).n, 1, 'manqué');
  assert.strictEqual((await lancer(famille({ docs: appel({ answer: null, state: 'declined' }) }))).n, 1, 'refusé');
  assert.strictEqual((await lancer(famille({ docs: appel({ endedAt: new Date(T - 20 * 3600_000 + 20_000) }) }))).n, 1, 'raccroché après 20 s');
  assert.strictEqual((await lancer(famille({ docs: appel({ endedAt: null, state: 'accepted' }) }))).n, 1, 'jamais fini : on ne sait pas');
  assert.strictEqual((await lancer(famille({ docs: appel({ createdAt: new Date(T - 6 * JOUR), endedAt: new Date(T - 6 * JOUR + 5 * 60_000) }) }))).n, 0, 'il y a 6 jours');
  // Un appel d'il y a 7 jours ne suspend plus rien ; et le texte ne compte que les envois (7 jours), pas l'appel.
  const { n, envois } = await lancer(famille({ docs: appel({ createdAt: new Date(T - 7 * JOUR), endedAt: new Date(T - 7 * JOUR + 5 * 60_000) }) }));
  assert.strictEqual(n, 1);
  assert.strictEqual(envois[0].data.titre, 'Mamie Emma n\'a rien reçu depuis 7 jours');
  assert.strictEqual(vraiAppel(null), null);
});

test('tâche : six proches arrivés le même jour → un par jour, jamais deux le même jour', async () => {
  const docs = famille();
  delete docs['families/f1/posts/p1']; delete docs['families/f1/posts/p2'];
  for (const id of ['a', 'b', 'c', 'd']) docs[`families/f1/members/${id}`] = { role: 'famille', name: id, joinedAt: new Date(T - 90 * JOUR) };
  const { n, envois, suite } = await lancer(docs);
  assert.strictEqual(n, 1);
  for (let j = 1; j <= 6; j += 1) assert.ok((await suite(T + j * JOUR)) <= 1);
  assert.deepStrictEqual(envois.slice(0, 6).map((e) => e.uids.join()).sort(), ['a', 'b', 'c', 'd', 'julie', 'paul']);
  assert.strictEqual(envois.length, 6, 'le 7e jour : personne (une semaine pile pour le premier → rappel le jour d\'après)');
});

test('tâche : « Petits rappels » coupé chez Paul → il est sauté, le rappel du jour va à Julie', async () => {
  const { n, envois, db } = await lancer(famille({ docs: { 'families/f1/members/paul/private/push': { tokens: ['t'], rappelsPhotos: false } } }));
  assert.strictEqual(n, 1);
  assert.deepStrictEqual(envois.map((e) => e.uids.join()), ['julie']);
  assert.strictEqual(db.d.get('families/f1/members/paul').relancePhotos, undefined);
});

test('tâche : un envoi depuis le dernier rappel remet le compte du proche à zéro, même un jour sans rappel', async () => {
  const docs = famille({ docs: post('p3', 'paul', 3 * 3600_000) });
  docs['families/f1/members/paul'].relancePhotos = { le: new Date(T - 3 * JOUR), n: 2 };
  const { n, db } = await lancer(docs);
  assert.strictEqual(n, 0);
  assert.strictEqual(db.d.get('families/f1/members/paul').relancePhotos, null);
});

test('tâche : rien si tout le monde a coupé « Petits rappels », si la personne n\'a pas été vue, si l\'abonnement est arrêté, ou sans téléphone atteint', async () => {
  const coupe = { tokens: ['t'], rappelsPhotos: false };
  assert.strictEqual((await lancer(famille({ docs: { 'families/f1/members/paul/private/push': coupe, 'families/f1/members/julie/private/push': coupe } }))).n, 0);
  assert.strictEqual((await lancer(famille({ pasVue: true }))).n, 0);
  assert.strictEqual((await lancer(famille({ famille: { abonnement: { statut: 'resilie' } } }))).n, 0);
  // Tablette déclarée en panne (6e passe « états de transition », 10/12) : pas de « elle le voit tout de suite ».
  assert.strictEqual((await lancer(famille({ famille: { fin: { etat: 'panne' } } }))).n, 0);
  const db = base(famille());
  const coll = db.collection;
  db.collection = (nom) => (nom === 'commandes' ? sansPause.collection() : coll(nom));
  assert.strictEqual(await relancesPhotos({ hasard: () => 0, db, maintenant: T, pousser: async () => 0, ecrire: async () => 0 }), 0);
  assert.strictEqual(db.d.get('families/f1/members/paul').relancePhotos, undefined, 'rien noté : on réessaiera');
});

test('tâche : aucun téléphone atteint → la relance part par e-mail, au même rythme (Tanguy, 03/12)', async () => {
  const db = base(famille());
  const coll = db.collection;
  db.collection = (nom) => (nom === 'commandes' ? sansPause.collection() : coll(nom));
  const mails = [];
  const ecrire = async (d, fid, uids, contenuPour) => {
    const c = contenuPour({ get: (champ) => ({ name: 'Paul' })[champ] });
    mails.push({ fid, uids, sujet: c.subject, html: c.html });
    return 1;
  };
  assert.strictEqual(await relancesPhotos({ hasard: () => 0, db, maintenant: T, pousser: async () => 0, ecrire }), 1);
  assert.deepStrictEqual(mails.map((m) => [m.fid, m.uids.join()]), [['f1', 'paul']]);
  assert.strictEqual(mails[0].sujet, 'Mamie Emma n\'a rien reçu depuis 7 jours');
  assert.match(mails[0].html, /Envoyez-lui une photo de votre journée/);
  assert.match(mails[0].html, /Me rappeler d’envoyer/);
  // « Ne plus recevoir ces rappels » ouvre « Mon profil », où est le réglage (lien direct, 08/12).
  assert.match(mails[0].html, /<a href="https:\/\/app\.mapapote\.fr\/\?famille=f1&amp;reglages=1"[^>]*>Ne plus recevoir ces rappels<\/a>/);
  // Le bouton « Envoyer une photo » mène droit à l'envoi d'une photo, dans la bonne famille (lien direct, 07/12).
  assert.match(mails[0].html, /href="https:\/\/app\.mapapote\.fr\/\?famille=f1&amp;envoyer=photo"/);
  assert.ok(db.d.get('families/f1/members/paul').relancePhotos, 'relance notée : pas d\'autre e-mail avant une semaine');
  // Le lendemain : le suivant du tour (Julie), pas Paul une deuxième fois.
  vivante(db, T + 86400e3);
  assert.strictEqual(await relancesPhotos({ hasard: () => 0, db, maintenant: T + 86400e3, pousser: async () => 0, ecrire }), 1);
  assert.deepStrictEqual(mails.map((m) => m.uids.join()), ['paul', 'julie']);
  vivante(db, T + 2 * 86400e3);
  assert.strictEqual(await relancesPhotos({ hasard: () => 0, db, maintenant: T + 2 * 86400e3, pousser: async () => 0, ecrire }), 0);
});

test('e-mail « première photo » : deux jours après la commande (J+2), une fois, seulement pour une famille préparée (07/12)', () => {
  const { premierePhotoDue } = require('./relances-photos');
  const H = 3600_000;
  const t0 = Date.UTC(2026, 11, 7, 9);
  const c = { creeLe: { toMillis: () => t0 }, email: 'a@b.fr', famillePreparee: true, fid: 'F1', expedition: 'a-preparer' };
  assert.strictEqual(premierePhotoDue(c, t0 + 25 * H), false, 'pas le lendemain');
  assert.strictEqual(premierePhotoDue(c, t0 + 49 * H), true, 'J+2 au matin');
  assert.strictEqual(premierePhotoDue({ ...c, expedition: 'envoyee' }, t0 + 49 * H), true, 'colis déjà parti : toujours utile');
  assert.strictEqual(premierePhotoDue({ ...c, premierePhotoMail: 'inutile' }, t0 + 49 * H), false, 'une seule fois');
  assert.strictEqual(premierePhotoDue({ ...c, famillePreparee: false }, t0 + 49 * H), false);
  assert.strictEqual(premierePhotoDue({ ...c, expedition: 'envoyee', tabletteRelieeLe: {} }, t0 + 49 * H), false, 'tablette déjà branchée (main propre) : le texte serait faux');
  assert.strictEqual(premierePhotoDue({ ...c, offerte: true }, t0 + 49 * H), false);
  assert.strictEqual(premierePhotoDue({ ...c, expedition: 'annulee' }, t0 + 49 * H), false);
  assert.strictEqual(premierePhotoDue({ ...c, expedition: 'paiement-en-attente' }, t0 + 49 * H), false, 'pas avant le paiement');
  assert.strictEqual(premierePhotoDue(c, t0 + 6 * 24 * H), false, 'tâche manquée : trop tard');
  const m = require('./mail').premierePhoto({ nom: 'Julie', proche: 'Mamie Emma', lien: 'https://app.mapapote.fr/?code=ABCD' });
  assert.match(m.subject, /Mamie Emma/);
  assert.match(m.html, /attendra Mamie Emma sur sa tablette/);
  assert.match(require('./mail').premierePhoto({ nom: 'Julie' }).subject, /première photo/);
});

test('rappel photo : la 2e ligne change au hasard, jamais deux fois la même de suite, toujours neutre (Tanguy, 14/12)', () => {
  const { variante, TEXTES } = require('./relances-photos');
  assert.ok(TEXTES.length >= 6);
  assert.strictEqual(new Set(TEXTES).size, TEXTES.length);
  for (let precedente = 0; precedente < TEXTES.length; precedente += 1) {
    for (const h of [0, 0.2, 0.5, 0.99999]) {
      const v = variante(precedente, () => h);
      assert.notStrictEqual(v, precedente);
      assert.ok(v >= 0 && v < TEXTES.length);
    }
  }
  // Sur un vrai tirage, toutes les phrases sortent.
  const vues = new Set();
  let v;
  for (let i = 0; i < 500; i += 1) { v = variante(v); vues.add(v); }
  assert.strictEqual(vues.size, TEXTES.length);
  for (const t of TEXTES) {
    assert.doesNotMatch(t, /\b(la rappeler|la voir|elle a|seule|contente|ravie)\b/i, `neutre : ${t}`);
    assert.match(t, /tablette|plaisir/);
  }
  assert.strictEqual(message('Mamie Emma', 2, 3).texte, TEXTES[3]);
});

test('rappel photo : chaque famille à une seule heure par jour, qui change d\'un jour et d\'une famille à l\'autre', () => {
  const { aSonHeure, CRENEAUX } = require('./relances-photos');
  const H = 3600e3;
  // Lundi 14/12/2026 et samedi 19/12/2026, minuit à Paris (23 h UTC la veille).
  const lundi = Date.parse('2026-12-13T23:00:00Z');
  const samedi = Date.parse('2026-12-18T23:00:00Z');
  const heures = new Map();
  for (let f = 0; f < 200; f += 1) {
    for (const [jour, liste] of [[lundi, CRENEAUX.semaine], [samedi, CRENEAUX.weekend]]) {
      const oui = liste.filter((h) => aSonHeure(`famille${f}`, jour + h * H, true));
      assert.strictEqual(oui.length, 1, 'une seule heure par jour');
      heures.set(`${f}:${jour}`, oui[0]);
      assert.strictEqual(aSonHeure(`famille${f}`, jour + 15 * H, true), false, 'jamais hors des créneaux');
    }
  }
  const lundis = [...heures].filter(([k]) => k.endsWith(`:${lundi}`)).map(([, h]) => h);
  for (const h of CRENEAUX.semaine) assert.ok(lundis.filter((x) => x === h).length > 40, `assez de familles à ${h} h`);
  // Une famille ne tombe pas toujours à la même heure sur deux semaines.
  const jours = Array.from({ length: 10 }, (_, j) => lundi + j * 86400e3);
  const sesHeures = new Set(jours.map((j) => [...CRENEAUX.semaine, ...CRENEAUX.weekend].find((h) => aSonHeure('famille1', j + h * H, true))));
  assert.ok(sesHeures.size >= 3);
  // Sans créneau (essais, lancement à la main) : toujours.
  assert.strictEqual(aSonHeure('famille1', lundi + 3 * H, false), true);
});

// ---------- Le petit coucou personnel (Tanguy, 15/12 : « les gens oublient ») ----------

test('coucou : 14 jours sans rien envoyer ni appeler ; puis 14, 14, 30, 30, 60 jours s\'il n\'en fait rien ; un envoi remet à zéro', () => {
  const arrivee = T - 90 * JOUR;
  assert.strictEqual(decisionCoucou({ dernierEnvoi: T - 13 * JOUR, arrivee, maintenant: T }).coucou, false);
  assert.strictEqual(decisionCoucou({ dernierEnvoi: T - 14 * JOUR, arrivee, maintenant: T }).coucou, true);
  assert.strictEqual(decisionCoucou({ dernierEnvoi: null, arrivee: T - 13 * JOUR, maintenant: T }).coucou, false, 'arrivé il y a 13 jours');
  // Relancé par le tour il y a 10 jours : pas de coucou en plus.
  assert.strictEqual(decisionCoucou({ dernierEnvoi: null, arrivee, tour: T - 10 * JOUR, maintenant: T }).coucou, false);
  const attentes = [];
  let etat = null;
  let t = T;
  for (let i = 0; i < 6; i += 1) {
    let j = 0;
    while (!decisionCoucou({ dernierEnvoi: null, arrivee, etat, maintenant: t + j * JOUR }).coucou) j += 1;
    t += j * JOUR;
    if (i) attentes.push(j);
    etat = decisionCoucou({ dernierEnvoi: null, arrivee, etat, maintenant: t }).etat;
  }
  assert.deepStrictEqual(attentes, [14, 14, 30, 30, 60]);
  // Une photo envoyée après le dernier coucou : le compte repart de zéro.
  assert.deepStrictEqual(decisionCoucou({ dernierEnvoi: t + JOUR, arrivee, etat, maintenant: t + 2 * JOUR }).etat, { le: null, n: 0 });
});

test('coucou : un texte mignon, sans reproche ni compte de jours, neutre pour un Papi', () => {
  const m = messageCoucou('Papi Jean');
  assert.strictEqual(m.titre, 'Et si vous faisiez sourire Papi Jean ?');
  for (let v = 0; v < COUCOUS.length; v += 1) {
    const x = messageCoucou('Mamie Emma', v);
    assert.ok(x.titre.length <= 48, x.titre);
    assert.ok(`${x.titre} ${x.texte}`.includes('Mamie Emma'), 'le nom est dit');
    assert.match(x.texte, /photo/, 'toujours une photo');
    assert.ok(!/message|quelques mots|vidéo/i.test(x.texte), x.texte);
    assert.ok(!/pas envoyé|vous n'avez|depuis|\bjours\b|oubli|ravie|contente|\belle le\b/i.test(`${x.titre} ${x.texte}`), x.titre);
  }
  // 1er coucou : la 1re variante ; ensuite jamais deux fois la même de suite.
  assert.strictEqual(varianteCoucou(undefined), 0);
  for (let p = 0; p < COUCOUS.length; p += 1) for (const h of [0, 0.5, 0.99]) assert.notStrictEqual(varianteCoucou(p, () => h), p);
  assert.strictEqual(messageCoucou(null).titre, 'Et si vous faisiez sourire votre proche ?');
});

// Mamie reçoit les photos de Julie chaque jour ; Paul n'a rien envoyé depuis 20 jours : avant, personne ne le lui
// rappelait jamais (le tour ne part que quand Mamie n'a rien reçu du tout).
function familleAvecJulie(o = {}) {
  const docs = famille(o);
  docs['families/f1/posts/p1'] = { type: 'photo', authorUid: 'julie', createdAt: new Date(T - 5 * 3600_000) };
  docs['families/f1/posts/p2'] = { type: 'photo', authorUid: 'paul', createdAt: new Date(T - 20 * JOUR) };
  return docs;
}

test('tâche : Mamie reçoit des photos de Julie, Paul rien depuis 20 jours → un petit coucou à Paul seul, puis pas avant 14 jours', async () => {
  const { n, envois, db, suite } = await lancer(familleAvecJulie());
  assert.strictEqual(n, 1);
  assert.deepStrictEqual(envois.map((e) => e.uids.join()), ['paul']);
  assert.deepStrictEqual(envois[0].data, { type: 'alerte', relance: 'photo', fid: 'f1', ...messageCoucou('Mamie Emma') });
  assert.strictEqual(db.d.get('families/f1/members/paul').rappelPerso.n, 1);
  assert.strictEqual(db.d.get('families/f1/members/paul').relancePhotos, undefined, 'le tour n\'est pas touché');
  // Julie continue d'envoyer chaque jour.
  for (let j = 1; j <= 14; j += 1) {
    db.d.set(`families/f1/posts/j${j}`, { type: 'photo', authorUid: 'julie', createdAt: new Date(T + j * JOUR - 3600_000) });
    const k = await suite(T + j * JOUR);
    assert.strictEqual(k, j === 14 ? 1 : 0, `jour ${j}`);
  }
  assert.deepStrictEqual(envois.map((e) => e.uids.join()), ['paul', 'paul']);
  assert.strictEqual(envois[1].data.titre, 'Vous manquez à Mamie Emma', 'le 2e coucou change de phrase');
});

test('tâche : un appel décroché de Paul compte comme un envoi pour le coucou', async () => {
  const docs = familleAvecJulie({ docs: { 'families/f1/calls/c1': { callerUid: 'tab', calleeUid: 'paul', createdAt: new Date(T - 3 * JOUR), endedAt: new Date(T - 3 * JOUR + 10 * 60_000), answer: { type: 'answer' } } } });
  assert.strictEqual((await lancer(docs)).n, 0);
});

test('tâche : jamais un coucou le jour du rappel du tour ; deux proches oubliés → un par jour', async () => {
  // Mamie n'a rien reçu depuis 20 jours : le tour part (Julie, la plus ancienne), pas de coucou en plus ce jour-là.
  const docs = famille();
  docs['families/f1/posts/p1'] = { type: 'photo', authorUid: 'julie', createdAt: new Date(T - 21 * JOUR) };
  docs['families/f1/posts/p2'] = { type: 'photo', authorUid: 'paul', createdAt: new Date(T - 20 * JOUR) };
  const { n, envois, suite } = await lancer(docs);
  assert.strictEqual(n, 1);
  assert.strictEqual(envois[0].data.titre, 'Mamie Emma n\'a rien reçu depuis 20 jours');
  // Le lendemain : le tour va à Paul ; toujours un seul message par famille et par jour.
  assert.strictEqual(await suite(T + JOUR), 1);
  assert.deepStrictEqual(envois.map((e) => e.uids.join()), ['julie', 'paul']);
  // Deux proches oubliés pendant que Mamie reçoit d'un troisième : un coucou par jour, pas deux.
  const d2 = familleAvecJulie();
  d2['families/f1/members/zoe'] = { role: 'famille', name: 'Zoé', joinedAt: new Date(T - 90 * JOUR) };
  const r = await lancer(d2);
  assert.strictEqual(r.n, 1);
  assert.strictEqual(await r.suite(T + JOUR), 1);
  assert.deepStrictEqual(r.envois.map((e) => e.uids.join()).sort(), ['paul', 'zoe']);
});

test('tâche : coucou coupé avec « Petits rappels », et par e-mail quand aucun téléphone n\'est atteint', async () => {
  assert.strictEqual((await lancer(familleAvecJulie({ docs: { 'families/f1/members/paul/private/push': { tokens: ['t'], rappelsPhotos: false } } }))).n, 0);
  const db = base(familleAvecJulie());
  const coll = db.collection;
  db.collection = (nom) => (nom === 'commandes' ? sansPause.collection() : coll(nom));
  const mails = [];
  const ecrire = async (d, fid, uids, contenuPour) => { const c = contenuPour({ get: () => 'Paul' }); mails.push({ uids, sujet: c.subject, html: c.html }); return 1; };
  assert.strictEqual(await relancesPhotos({ hasard: () => 0, db, maintenant: T, pousser: async () => 0, ecrire }), 1);
  assert.strictEqual(mails[0].sujet, 'Et si vous faisiez sourire Mamie Emma ?');
  assert.match(mails[0].html, /même toute simple/);
  assert.match(mails[0].html, /envoyer=photo/);
  // Tanguy 16/12 : l'e-mail dit depuis quand Paul n'a pas donné de nouvelles (sa photo d'il y a 20 jours).
  assert.match(mails[0].html, /Votre dernière nouvelle à Mamie Emma date de 20 jours\./);
});

test('coucou : la ligne « Votre dernière nouvelle date de… » de l\'e-mail', () => {
  assert.strictEqual(ligneNouvelle('Mamie Emma', T - 15 * JOUR, T - 90 * JOUR, T), 'Votre dernière nouvelle à Mamie Emma date de 15 jours.');
  // Rien relu sur le dernier mois, arrivé depuis longtemps : « plus d'un mois ».
  assert.strictEqual(ligneNouvelle('Papi Jean', null, T - 90 * JOUR, T), 'Votre dernière nouvelle à Papi Jean date de plus d\'un mois.');
  // Jamais rien envoyé depuis une arrivée récente : pas de ligne (ce serait un reproche).
  assert.strictEqual(ligneNouvelle('Mamie Emma', null, T - 20 * JOUR, T), null);
  assert.strictEqual(ligneNouvelle(null, T - 15 * JOUR, null, T), 'Votre dernière nouvelle à votre proche date de 15 jours.');
});
