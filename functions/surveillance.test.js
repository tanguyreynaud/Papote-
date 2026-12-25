// Surveillance (surveillance.js) : battements, page santé, constat et bilan de chaque heure sur une base simulée.
const test = require('node:test');
const assert = require('node:assert');
const { Timestamp } = require('firebase-admin/firestore');
const s = require('./surveillance');

const MIN = 60e3;
const H = 60 * MIN;
const T0 = Date.parse('2026-12-14T10:00:00Z');

function fausseBase(initial = {}) {
  const docs = new Map(Object.entries(initial));
  return {
    docs,
    doc: (chemin) => ({
      get: async () => ({ exists: docs.has(chemin), data: () => docs.get(chemin) }),
      set: async (v, opt) => {
        const avant = docs.get(chemin) || {};
        if (opt && opt.merge) {
          const fus = { ...avant };
          for (const [k, x] of Object.entries(v)) fus[k] = x && typeof x === 'object' && !(x instanceof Timestamp) && avant[k] ? { ...avant[k], ...x } : x;
          docs.set(chemin, fus);
        } else if (opt && opt.mergeFields) {
          const fus = { ...avant };
          for (const k of opt.mergeFields) fus[k] = v[k];
          docs.set(chemin, fus);
        } else docs.set(chemin, v);
      },
    }),
  };
}

const ts = (t) => Timestamp.fromMillis(t);
const tout = { alertesTablettes: ts(T0 - 3 * MIN), tachesHoraires: ts(T0 - 2 * MIN) };

// Lectures par défaut : tout va bien.
function lectures(db, plus = {}) {
  return {
    surveillance: async () => (db.docs.get(s.DOCUMENT) || {}),
    tablettesEnAlerte: async () => [],
    familles: async (fids) => new Map(fids.map((fid) => [fid, { name: `Fam-${fid}`, abonnement: { statut: 'actif' } }])),
    impayes: async () => [],
    alertes: async () => [],
    courriels: async () => [],
    quota: async () => 12,
    cleIa: async () => ({ cle: null, credit: null }),
    sauvegarde: async () => ({ derniereReussie: ts(T0 - 2 * 864e5) }),
    incidents: async () => [],
    tablettesTotal: async () => 1,
    ...plus,
  };
}
// Le bilan à l'heure t, les deux tâches ayant battu juste avant (comme en vrai).
async function bilanA(o, t) {
  await s.battre(o.db, 'alertesTablettes', { maintenant: t - MIN });
  await s.battre(o.db, 'tachesHoraires', { maintenant: t });
  return s.bilanSurveillance({ ...o, maintenant: t });
}
const estActif = (a) => !!a && ['actif', 'impaye', 'offert'].includes(a.statut);

test('battre : note le passage sans effacer l\'autre tâche, et ne lève jamais d\'erreur', async () => {
  const db = fausseBase();
  await s.battre(db, 'alertesTablettes', { maintenant: T0 });
  await s.battre(db, 'tachesHoraires', { maintenant: T0 + MIN });
  const b = db.docs.get(s.DOCUMENT).battements;
  assert.strictEqual(b.alertesTablettes.toMillis(), T0);
  assert.strictEqual(b.tachesHoraires.toMillis(), T0 + MIN);
  await s.battre({ doc: () => ({ set: async () => { throw new Error('base en panne'); } }) }, 'x', { logger: { warn() {} } });
});

test('page santé : ok quand tout tourne, 503 avec des mots neutres sinon', () => {
  assert.deepStrictEqual(s.sante({ battements: tout }, T0), { ok: true, raisons: [] });
  assert.deepStrictEqual(s.sante({}, T0), { ok: true, raisons: [] }, 'avant la première publication : pas de fausse panne');
  assert.deepStrictEqual(s.sante({ battements: { ...tout, alertesTablettes: ts(T0 - 21 * MIN) } }, T0).raisons, ['surveillance-tablettes']);
  assert.deepStrictEqual(s.sante({ battements: { ...tout, tachesHoraires: ts(T0 - 2 * H - 31 * MIN) } }, T0).raisons, ['taches-horaires']);
  assert.strictEqual(s.sante({ battements: { ...tout, tachesHoraires: ts(T0 - 2 * H) } }, T0).ok, true, '1er du mois : tâches longues tolérées');
  assert.deepStrictEqual(s.sante({ battements: tout, sante: { ok: false, raisons: ['courriels'], le: ts(T0 - H) } }, T0).raisons, ['courriels']);
  assert.strictEqual(s.sante({ battements: tout, sante: { ok: false, raisons: ['courriels'], le: ts(T0 - 4 * H) } }, T0).ok, true, 'vieux bilan oublié');
});

test('pageSante : 200 « ok » ou 503, une seule lecture par minute', async () => {
  let lectures = 0;
  let t = T0;
  const db = { doc: () => ({ get: async () => { lectures += 1; return { exists: true, data: () => ({ battements: tout }) }; } }) };
  const page = s.pageSante(db, { horloge: () => t });
  const rep = () => { const r = { code: null, corps: null, set() {}, status(c) { this.code = c; return this; }, send(x) { this.corps = x; } }; return r; };
  const r1 = rep(); await page({}, r1);
  assert.deepStrictEqual([r1.code, r1.corps], [200, 'ok']);
  await page({}, rep()); await page({}, rep());
  assert.strictEqual(lectures, 1);
  t = T0 + 30 * MIN;
  const r2 = rep(); await page({}, r2);
  assert.strictEqual(lectures, 2);
  assert.deepStrictEqual([r2.code, r2.corps], [503, 'en panne : surveillance-tablettes']);
  const r3 = rep();
  await s.pageSante({ doc: () => ({ get: async () => { throw new Error('x'); } }) })({}, r3);
  assert.strictEqual(r3.code, 503);
});

test('constat : tout va bien, toutes les lignes vertes', async () => {
  const db = fausseBase({ [s.DOCUMENT]: { battements: tout } });
  const c = await s.constat(db, { maintenant: T0, lectures: lectures(db), estActif });
  assert.deepStrictEqual(c.lignes.map((l) => `${l.sujet}:${l.etat}`), ['taches:ok', 'tablettes:ok', 'notifications:ok', 'courriels:ok', 'paiements:ok', 'ia:ok', 'incidents:ok', 'sauvegarde:ok']);
  assert.deepStrictEqual(c.problemes, []);
});

test('constat : une lecture ratée donne « impossible à vérifier », pas une erreur', async () => {
  const db = fausseBase({ [s.DOCUMENT]: { battements: tout } });
  const c = await s.constat(db, { maintenant: T0, lectures: lectures(db, { impayes: async () => { throw new Error('index'); } }), estActif });
  assert.deepStrictEqual(c.lignes.find((l) => l.sujet === 'paiements'), { sujet: 'paiements', titre: 'Paiements', etat: 'attention', texte: 'Impossible à vérifier pour l\'instant.' });
});

test('tablettes : muettes ou débranchées une par une = affaire des familles (vert, aucun e-mail), même après 24 h', async () => {
  const db = fausseBase({ [s.DOCUMENT]: { battements: tout } });
  const tablettes = [
    { fid: 'a', uid: 't1', type: 'silence', le: T0 - H, lastOnline: T0 - 2 * H },
    { fid: 'b', uid: 't2', type: 'silence', le: T0 - 25 * H, lastOnline: T0 - 26 * H },
    { fid: 'c', uid: 't3', type: 'debranchee', le: T0 - H, lastOnline: T0 },
    { fid: 'z', uid: 't9', type: 'silence', le: T0 - 90 * H, lastOnline: T0 - 90 * H },
  ];
  const familles = async (fids) => new Map(fids.map((fid) => [fid, { name: `Fam-${fid}`, abonnement: { statut: fid === 'z' ? 'suspendu' : 'actif' } }]));
  const c = await s.constat(db, { maintenant: T0, lectures: lectures(db, { tablettesEnAlerte: async () => tablettes, familles, tablettesTotal: async () => 40 }), estActif });
  const l = c.lignes.find((x) => x.sujet === 'tablettes');
  assert.strictEqual(l.etat, 'ok');
  assert.strictEqual(l.texte, '2 ne répondent plus, 1 débranchée (les familles sont prévenues, rien à faire de votre côté).');
  assert.deepStrictEqual(c.problemes, []);
});

test('tablettes : beaucoup de muettes en même temps (seuil proportionnel au parc) = panne de Papote, un e-mail par jour', async () => {
  const db = fausseBase({ [s.DOCUMENT]: { battements: tout } });
  const muettes = (n) => Array.from({ length: n }, (_, i) => ({ fid: `f${i}`, uid: `t${i}`, type: 'silence', le: T0 - H, lastOnline: T0 - 2 * H }));
  // 1 000 tablettes : 99 muettes ne suffisent pas (moins de 10 %), 100 oui.
  let c = await s.constat(db, { maintenant: T0, lectures: lectures(db, { tablettesEnAlerte: async () => muettes(99), tablettesTotal: async () => 1000 }), estActif });
  assert.deepStrictEqual(c.problemes, []);
  c = await s.constat(db, { maintenant: T0, lectures: lectures(db, { tablettesEnAlerte: async () => muettes(100), tablettesTotal: async () => 1000 }), estActif });
  assert.strictEqual(c.lignes.find((x) => x.sujet === 'tablettes').etat, 'panne');
  assert.deepStrictEqual(c.problemes.map((p) => p.titre), ['100 tablettes ne répondent plus en même temps']);
  // Petit parc : il faut au moins 3 tablettes de 3 familles ; 1 tablette sur 1 n'est jamais une panne.
  c = await s.constat(db, { maintenant: T0, lectures: lectures(db, { tablettesEnAlerte: async () => muettes(1), tablettesTotal: async () => 1 }), estActif });
  assert.deepStrictEqual(c.problemes, []);
  c = await s.constat(db, { maintenant: T0, lectures: lectures(db, { tablettesEnAlerte: async () => muettes(3), tablettesTotal: async () => 5 }), estActif });
  assert.strictEqual(c.problemes.length, 1);
});

test('bilan : un e-mail par nouveauté, pas un par heure ; ce qui revient repart ; un impayé n\'en fait plus', async () => {
  const db = fausseBase({ [s.DOCUMENT]: { battements: tout } });
  // Sauvegarde ratée (clé = dernière réussite) : une nouveauté qui revient après une réussite.
  const echec = (reussie) => ({ derniereReussie: ts(reussie), dernierEchec: ts(reussie + MIN), erreur: 'G: absent' });
  let sauvegarde = echec(T0 - 2 * H);
  let alertes = [];
  const envoyes = [];
  const opts = () => ({ db, prevenir: async (titre, detail) => envoyes.push({ titre, detail }), estActif, logger: { error() {}, warn() {} },
    lectures: lectures(db, { sauvegarde: async () => sauvegarde, alertes: async () => alertes, impayes: async () => [{ fid: 'f1', nom: 'Dupont', statut: 'impaye' }] }) });
  await bilanA(opts(), T0);
  assert.deepStrictEqual(envoyes.map((e) => e.titre), ['La sauvegarde de la base a échoué'], 'l\'impayé se règle seul : pas d\'e-mail (08/12)');
  assert.match(envoyes[0].detail[0], /carte « État de Papote »/, 'première ligne (en gras) : quoi faire');
  await bilanA(opts(), T0 + H);
  assert.strictEqual(envoyes.length, 1, 'toujours en échec une heure après : pas de nouvel e-mail');
  sauvegarde = echec(T0 + H);
  alertes = Array.from({ length: 4 }, (_, i) => ({ id: `a${i}`, genre: 'pas-vue', fid: `f${i}`, telephones: 0, le: T0 + H }));
  await bilanA(opts(), T0 + 2 * H);
  assert.strictEqual(envoyes[1].titre, 'Papote : 2 choses à regarder', 'plusieurs nouveautés : un seul e-mail');
  sauvegarde = { derniereReussie: ts(T0 + 2 * H) };
  await bilanA(opts(), T0 + 3 * H);
  sauvegarde = echec(T0 + 3 * H);
  await bilanA(opts(), T0 + 4 * H);
  assert.strictEqual(envoyes.length, 3, 'réussie puis de nouveau en échec : nouvel e-mail');
});
test('bilan : le relevé des mises à jour qui vient d\'être fait sert tel quel, ni lui ni le nombre de tablettes ne sont relus', async () => {
  const db = fausseBase({ [s.DOCUMENT]: { battements: tout } });
  const mails = [];
  const relu = async () => { throw new Error('relu'); };
  const r = await bilanA({
    db, estActif, prevenir: async (titre) => mails.push(titre),
    lectures: lectures(db, { majTablettes: relu, tablettesTotal: relu }),
    releveMaj: { releveLe: T0, publications: {}, fluxEchecs: 3, fluxErreur: 'essai', compte: { total: 40 }, suivis: {} },
  }, T0);
  assert.deepStrictEqual(r.nouveaux.map((c) => c.split(':')[0]), ['maj-flux']);
  assert.strictEqual(mails.length, 1);
});

test('bilan : e-mail à Papote raté = réessayé l\'heure suivante, et la page santé passe au rouge', async () => {
  const db = fausseBase({ [s.DOCUMENT]: { battements: tout } });
  let panne = true;
  const envoyes = [];
  const sauvegarde = { derniereReussie: ts(T0 - 2 * H), dernierEchec: ts(T0 - H), erreur: 'G: absent' };
  const opts = { db, prevenir: async (t) => { if (panne) throw new Error('Brevo'); envoyes.push(t); }, lectures: lectures(db, { sauvegarde: async () => sauvegarde }), estActif, logger: { error() {}, warn() {} } };
  const r = await bilanA(opts, T0);
  assert.strictEqual(r.envoye, false);
  assert.deepStrictEqual(s.sante(db.docs.get(s.DOCUMENT), T0 + MIN).raisons, ['courriels']);
  panne = false;
  await bilanA(opts, T0 + H);
  assert.strictEqual(envoyes.length, 1);
  assert.strictEqual(s.sante(db.docs.get(s.DOCUMENT), T0 + H + MIN).ok, true);
});
test('alerte reçue par aucun téléphone dans une famille : rien pour Papote, e-mail de secours à la famille tant que la tablette est muette', async () => {
  const db = fausseBase({ [s.DOCUMENT]: { battements: tout } });
  const alertes = [
    { id: 'a1', genre: 'silence', fid: 'f1', tablette: 't1', telephones: 0, le: T0 - 20 * MIN },
    { id: 'a2', genre: 'debranchee', fid: 'f2', tablette: 't2', telephones: 0, le: T0 - 30 * MIN },
    { id: 'a3', genre: 'impaye', fid: 'f3', telephones: 0, le: T0 - 30 * MIN },
    { id: 'a4', genre: 'pas-vue', fid: 'f4', telephones: 2, le: T0 - 30 * MIN },
  ];
  // Muette depuis 3 h : notification sans téléphone il y a 1 h 20 (Tanguy, 14/12 : e-mail vers 3 h, pas avant).
  const enAlerte = [{ fid: 'f1', uid: 't1', type: 'silence', le: T0 - 80 * MIN, lastOnline: T0 - 180 * MIN, parSim: true }];
  const envoyes = [];
  const secours = [];
  const opts = {
    db, estActif, logger: { error() {}, warn() {} },
    lectures: lectures(db, { alertes: async () => alertes, tablettesEnAlerte: async () => enAlerte }),
    prevenir: async (titre, detail) => envoyes.push({ titre, detail }),
    responsables: async (fid) => [`resp-${fid}`],
    secourir: async (fid, uids, m) => { secours.push({ fid, uids, m }); return 1; },
    // Le vrai texte : la tablette est sur sa carte SIM, l'e-mail de secours ne parle pas de Wi-Fi (comme la notification).
    messageTablette: (type, nom, tablette) => require('./alertes').message(type, nom, false, !!(tablette && tablette.parSim)),
  };
  const r = await bilanA(opts, T0);
  assert.deepStrictEqual(envoyes, [], 'affaire de famille : aucun e-mail à Papote (Tanguy, 08/12)');
  assert.deepStrictEqual(secours, [{ fid: 'f1', uids: ['resp-f1'], m: { titre: 'La tablette de Fam-f1 ne répond plus', texte: 'Est-elle bien branchée sur son chargeur ?' } }], 'f2 rebranchée depuis : pas d\'e-mail');
  assert.strictEqual(r.secours, 1);
  const c = await s.constat(db, { maintenant: T0, lectures: opts.lectures, estActif });
  assert.deepStrictEqual(c.lignes.find((l) => l.sujet === 'notifications'), { sujet: 'notifications', titre: 'Notifications des familles', etat: 'ok', texte: '3 alertes en 24 h. Elles arrivent.' });
  await bilanA(opts, T0 + H);
  assert.strictEqual(secours.length, 1, 'une seule fois par épisode');
});

test('e-mail de secours pas trop tôt (Tanguy, 14/12) : débranchée vers 4 h, muette vers 3 h, et seulement de 8 h à 20 h', async () => {
  const secours = [];
  const essai = async ({ type, depuis, a = T0 }) => {
    const db = fausseBase({ [s.DOCUMENT]: { battements: tout } });
    const alertes = [{ id: 'a1', genre: type, fid: 'f1', tablette: 't1', telephones: 0, le: a - depuis }];
    const enAlerte = [{ fid: 'f1', uid: 't1', type, le: a - depuis, lastOnline: a - 5 * H }];
    secours.length = 0;
    await bilanA({
      db, estActif, logger: { error() {}, warn() {} },
      lectures: lectures(db, { alertes: async () => alertes, tablettesEnAlerte: async () => enAlerte }),
      prevenir: async () => {}, responsables: async (fid) => [`resp-${fid}`],
      secourir: async (fid) => { secours.push(fid); return 1; },
      messageTablette: (t, nom) => ({ titre: `${t} ${nom}`, texte: '…' }),
    }, a);
    return secours.length;
  };
  // Débranchée : notification à 1 h ; e-mail 3 h plus tard (4 h débranchée), pas avant.
  assert.strictEqual(await essai({ type: 'debranchee', depuis: 179 * MIN }), 0, 'débranchée depuis 3 h 59 : pas encore');
  assert.strictEqual(await essai({ type: 'debranchee', depuis: 3 * H }), 1);
  // Muette : notification à 1 h 40 ; e-mail 1 h 20 plus tard (3 h sans nouvelles).
  assert.strictEqual(await essai({ type: 'silence', depuis: 79 * MIN }), 0);
  assert.strictEqual(await essai({ type: 'silence', depuis: 80 * MIN }), 1);
  // Le soir (22 h à Paris) : rien ; le bilan du matin enverra si c'est toujours le cas.
  assert.strictEqual(await essai({ type: 'debranchee', depuis: 4 * H, a: Date.parse('2026-12-14T21:00:00Z') }), 0);
});

test('notifications : beaucoup d\'alertes sans téléphone dans plusieurs familles = panne des notifications, un seul e-mail par jour', async () => {
  const db = fausseBase({ [s.DOCUMENT]: { battements: tout } });
  // 10 alertes en 24 h, 3 sans téléphone dans 3 familles : 30 %, au seuil.
  const alertes = Array.from({ length: 10 }, (_, i) => ({ id: `a${i}`, genre: 'pas-vue', fid: `f${i}`, telephones: i < 3 ? 0 : 1, le: T0 - (i + 1) * MIN }));
  const envoyes = [];
  const opts = { db, estActif, logger: { error() {}, warn() {} }, lectures: lectures(db, { alertes: async () => alertes }), prevenir: async (t) => envoyes.push(t) };
  await bilanA(opts, T0);
  await bilanA(opts, T0 + H);
  assert.deepStrictEqual(envoyes, ['Les notifications des familles n\'arrivent plus']);
  // 3 sans téléphone mais dans une seule famille : pas une panne de Papote.
  const uneFamille = alertes.map((a) => ({ ...a, fid: a.telephones === 0 ? 'f0' : a.fid }));
  const c = await s.constat(db, { maintenant: T0, lectures: lectures(db, { alertes: async () => uneFamille }), estActif });
  assert.deepStrictEqual(c.problemes, []);
});

test('e-mails : 3 en attente = envoyeur en panne (rouge, page santé rouge) ; 2 000 dans la journée = e-mail d\'emballement', async () => {
  const db = fausseBase({ [s.DOCUMENT]: { battements: tout } });
  const courriels = [{ statut: 'a-reessayer' }, { statut: 'a-reessayer' }, { statut: 'reessai-en-cours' }, { statut: 'a-faire' }];
  const envoyes = [];
  await s.bilanSurveillance({ db, estActif, logger: { error() {}, warn() {} }, maintenant: T0, prevenir: async (t, d) => envoyes.push({ t, d }),
    lectures: lectures(db, { courriels: async () => courriels, quota: async () => 2051 }) });
  assert.strictEqual(envoyes[0].t, 'Papote : 2 choses à regarder');
  assert.match(envoyes[0].d.join(' '), /Les e-mails ne partent plus.*Beaucoup d'e-mails aujourd'hui : 2051/);
  assert.deepStrictEqual(s.sante(db.docs.get(s.DOCUMENT), T0 + MIN).raisons, ['courriels']);
  const c = await s.constat(db, { maintenant: T0, lectures: lectures(db, { courriels: async () => courriels.slice(3), quota: async () => 40 }), estActif });
  assert.deepStrictEqual(c.lignes.find((l) => l.sujet === 'courriels'), { sujet: 'courriels', titre: 'E-mails', etat: 'attention', texte: '1 perdu (voir À faire), 40 aujourd\'hui.' });
});

test('surveillance des tablettes arrêtée : e-mail ; tâches de chaque heure arrêtées : seulement la page santé', async () => {
  const db = fausseBase({ [s.DOCUMENT]: { battements: { alertesTablettes: ts(T0 - H), tachesHoraires: ts(T0 - 3 * H) } } });
  const envoyes = [];
  await s.bilanSurveillance({ db, estActif, logger: { error() {}, warn() {} }, maintenant: T0, prevenir: async (t) => envoyes.push(t), lectures: lectures(db) });
  assert.deepStrictEqual(envoyes, ['La surveillance des tablettes ne tourne plus']);
  const c = await s.constat(db, { maintenant: T0, lectures: lectures(db), estActif });
  assert.strictEqual(c.lignes[0].etat, 'panne');
  assert.match(c.lignes[0].texte, /Arrêtée : la surveillance des tablettes.*Arrêtée : les tâches de chaque heure/);
});

test('chat et IA, erreurs des applis, sauvegarde : sur le tableau, sans e-mail de plus', async () => {
  const db = fausseBase({ [s.DOCUMENT]: { battements: tout } });
  const c = await s.constat(db, { maintenant: T0, estActif, lectures: lectures(db, {
    cleIa: async () => ({ cle: T0 - H, credit: null }),
    incidents: async () => [...Array(8).fill('erreur-appli'), 'appli-selecteur', 'sans-reponse', 'sans-reponse'],
    sauvegarde: async () => ({ derniereReussie: ts(T0 - 10 * 864e5) }),
  }) });
  const par = Object.fromEntries(c.lignes.map((l) => [l.sujet, l]));
  assert.deepStrictEqual([par.ia.etat, par.ia.texte], ['panne', 'Clé Anthropic refusée : le chat répond « indisponible ».']);
  assert.deepStrictEqual([par.incidents.etat, par.incidents.texte], ['attention', '9 erreurs de l\'appli, 2 appels ratés en 24 h.']);
  assert.strictEqual(par.sauvegarde.etat, 'panne');
  assert.deepStrictEqual(c.problemes, []);
});

test('sauvegarde : un échec noté par le PC = un e-mail dans l\'heure, une fois ; une réussite ensuite efface l\'alerte', async () => {
  const db = fausseBase({ [s.DOCUMENT]: { battements: tout } });
  let sauvegarde = { derniereReussie: ts(T0 - 7 * 864e5), dernierEchec: ts(T0 - 20 * MIN), erreur: 'dossier G:\\Mon Drive\\PapoteSauvegardes introuvable' };
  const envoyes = [];
  const opts = { db, estActif, logger: { error() {}, warn() {} }, prevenir: async (t, d) => envoyes.push({ t, d }), lectures: lectures(db, { sauvegarde: async () => sauvegarde }) };
  await bilanA(opts, T0);
  assert.deepStrictEqual(envoyes.map((e) => e.t), ['La sauvegarde de la base a échoué']);
  assert.match(envoyes[0].d[1], /introuvable\. La dernière réussie date du 7 décembre/);
  await bilanA(opts, T0 + H);
  assert.strictEqual(envoyes.length, 1, 'le même échec ne repart pas');
  let c = await s.constat(db, { maintenant: T0 + H, lectures: opts.lectures, estActif });
  assert.strictEqual(c.lignes.find((l) => l.sujet === 'sauvegarde').etat, 'panne');
  sauvegarde = { ...sauvegarde, derniereReussie: ts(T0 + 2 * H) };
  c = await s.constat(db, { maintenant: T0 + 3 * H, lectures: opts.lectures, estActif });
  assert.match(c.lignes.find((l) => l.sujet === 'sauvegarde').texte, /^À jour : dernière le 14 décembre/);
  sauvegarde = { ...sauvegarde, dernierEchec: ts(T0 + 4 * H), erreur: 'quota' };
  await bilanA(opts, T0 + 5 * H);
  assert.strictEqual(envoyes.length, 2, 'nouvel échec : nouvel e-mail');
});

// Relecture Fable (04/12) : les trois trous d'anti-rafale et l'e-mail de secours jamais refait.
test('anti-rafale : une lecture ratée d\'une heure ne refait pas partir les e-mails déjà envoyés', async () => {
  const db = fausseBase({ [s.DOCUMENT]: { battements: tout } });
  const echec = { derniereReussie: ts(T0 - 2 * H), dernierEchec: ts(T0 - H), erreur: 'G: absent' };
  let sauvegarde = async () => echec;
  const envoyes = [];
  const opts = () => ({ db, prevenir: async (t) => envoyes.push(t), lectures: lectures(db, { sauvegarde }), estActif, logger: { error() {}, warn() {} } });
  await bilanA(opts(), T0);
  sauvegarde = async () => { throw new Error('base indisponible'); };
  await bilanA(opts(), T0 + H);
  sauvegarde = async () => echec;
  await bilanA(opts(), T0 + 2 * H);
  assert.deepStrictEqual(envoyes, ['La sauvegarde de la base a échoué'], 'toujours le même échec : un seul e-mail');
});
test('anti-rafale : e-mails bloqués qui vont et viennent autour du seuil = un seul e-mail par jour', async () => {
  const db = fausseBase({ [s.DOCUMENT]: { battements: tout } });
  const trois = [{ statut: 'a-reessayer' }, { statut: 'a-reessayer' }, { statut: 'a-reessayer' }];
  const envoyes = [];
  const opts = (courriels) => ({ db, prevenir: async (t) => envoyes.push(t), lectures: lectures(db, { courriels: async () => courriels }), estActif, logger: { error() {}, warn() {} } });
  await bilanA(opts(trois), T0);
  await bilanA(opts(trois.slice(1)), T0 + H);
  await bilanA(opts(trois), T0 + 2 * H);
  await bilanA(opts(trois.slice(1)), T0 + 3 * H);
  await bilanA(opts(trois), T0 + 4 * H);
  assert.deepStrictEqual(envoyes, ['Les e-mails ne partent plus']);
});

test('sauvegarde : plusieurs essais ratés de suite (allumage, midi) = un seul e-mail', async () => {
  const db = fausseBase({ [s.DOCUMENT]: { battements: tout } });
  const reussie = ts(T0 - 7 * 864e5);
  let sauvegarde = { derniereReussie: reussie, dernierEchec: ts(T0 - 20 * MIN), erreur: 'G: absent' };
  const envoyes = [];
  const opts = { db, estActif, logger: { error() {}, warn() {} }, prevenir: async (t) => envoyes.push(t), lectures: lectures(db, { sauvegarde: async () => sauvegarde }) };
  await bilanA(opts, T0);
  sauvegarde = { ...sauvegarde, dernierEchec: ts(T0 + 2 * H) };
  await bilanA(opts, T0 + 3 * H);
  sauvegarde = { ...sauvegarde, dernierEchec: ts(T0 + 26 * H) };
  await bilanA(opts, T0 + 27 * H);
  assert.deepStrictEqual(envoyes, ['La sauvegarde de la base a échoué']);
});

test('e-mail de secours : aucun parti (Brevo en panne) = réessayé l\'heure suivante', async () => {
  const db = fausseBase({ [s.DOCUMENT]: { battements: tout } });
  const alertes = [{ id: 'a1', genre: 'silence', fid: 'f1', tablette: 't1', telephones: 0, le: T0 - 20 * MIN }];
  const enAlerte = [{ fid: 'f1', uid: 't1', type: 'silence', le: T0 - 80 * MIN, lastOnline: T0 - 180 * MIN }];
  let partis = 0;
  const essais = [];
  const opts = {
    db, estActif, logger: { error() {}, warn() {} },
    lectures: lectures(db, { alertes: async () => alertes, tablettesEnAlerte: async () => enAlerte }),
    prevenir: async () => {}, responsables: async (fid) => [`resp-${fid}`],
    secourir: async (fid) => { essais.push(fid); return partis; },
    messageTablette: (type, nom) => ({ titre: `${type} ${nom}`, texte: '…' }),
  };
  await bilanA(opts, T0);
  partis = 1;
  await bilanA(opts, T0 + H);
  await bilanA(opts, T0 + 2 * H);
  assert.deepStrictEqual(essais, ['f1', 'f1'], 'raté puis réussi, puis plus rien');
});

test('appels : une liaison jamais faite sans relais = e-mail une fois par jour, ligne rouge ; avec relais = rien', async () => {
  const db = fausseBase({ [s.DOCUMENT]: { battements: tout } });
  const avec = await s.constat(db, { maintenant: T0, estActif, lectures: lectures(db, { incidents: async () => ['liaison-video', 'lent'] }) });
  assert.deepStrictEqual(avec.problemes, []);
  const lect = lectures(db, { incidents: async () => ['liaison-video sans-relais', 'liaison-audio sans-relais', 'lent'] });
  const c = await s.constat(db, { maintenant: T0, estActif, lectures: lect });
  assert.strictEqual(c.problemes.length, 1);
  assert.match(c.problemes[0].cle, /^relais:\d{4}-\d\d-\d\d$/);
  assert.strictEqual(c.problemes[0].titre, 'Appels vidéo : le relais ne répond pas');
  const ligne = c.lignes.find((l) => l.sujet === 'incidents');
  assert.deepStrictEqual([ligne.etat, ligne.texte], ['panne', '3 appels ratés en 24 h. Le relais des appels vidéo ne répond pas.']);
  // Deux bilans de suite : un seul e-mail.
  const envoyes = [];
  const opts = { db, prevenir: async (t) => { envoyes.push(t); }, lectures: lect, estActif, maintenant: T0 };
  await s.bilanSurveillance(opts);
  await s.bilanSurveillance({ ...opts, maintenant: T0 + 10 * MIN });
  assert.deepStrictEqual(envoyes, ['Appels vidéo : le relais ne répond pas']);
});

test('appels : la lecture marque « sans relais » seulement les liaisons jamais faites', async () => {
  const docs = [{ raison: 'liaison-video', relais: false }, { raison: 'liaison-audio', relais: true }, { raison: 'erreur-appli', relais: false }, { raison: 'lent' }]
    .map((d) => ({ get: (k) => d[k] }));
  const db = { collection: () => ({ where: () => ({ limit: () => ({ get: async () => ({ docs }) }) }) }) };
  assert.deepStrictEqual(await s.lecturesPar(db).incidents(0), ['liaison-video sans-relais', 'liaison-audio', 'erreur-appli', 'lent']);
});

// ---------- 23/12 : panne d'Anthropic et codes SMS dans « État de Papote » ----------
test('État de Papote : Anthropic en panne (3 échecs dans l\'heure) et OVH qui refuse les SMS', async () => {
  const s = require('./surveillance');
  const T = Date.parse('2026-12-23T10:00:00Z');
  const vide = async () => [];
  const lectures = {
    surveillance: async () => ({}), tablettesEnAlerte: vide, familles: async () => new Map(), impayes: vide, alertes: vide, courriels: vide,
    quota: async () => 0, sauvegarde: async () => null, incidents: vide, tablettesTotal: async () => 1,
    cleIa: async () => ({ cle: null, credit: null, echecs: [T - 50 * 60_000, T - 20 * 60_000, T - 60_000] }),
    smsOvh: async () => ({ echec: T - 3600_000, succes: T - 5 * 3600_000, cause: 'OVH a répondu 403' }),
  };
  const c = await s.constat({}, { maintenant: T, lectures, estActif: () => true });
  const ia = c.lignes.find((l) => l.sujet === 'ia');
  assert.strictEqual(ia.etat, 'panne');
  assert.match(ia.texte, /Anthropic ne répond pas \(3 échecs/);
  const sms = c.lignes.find((l) => l.sujet === 'sms');
  assert.strictEqual(sms.etat, 'panne');
  assert.match(sms.texte, /OVH refuse l'envoi \(OVH a répondu 403\)/);
  // Un SMS est reparti depuis, et les échecs d'Anthropic ont plus d'une heure : tout redevient vert.
  const ok = await s.constat({}, { maintenant: T + 2 * 3600_000, lectures: { ...lectures, smsOvh: async () => ({ echec: T - 3600_000, succes: T }) }, estActif: () => true });
  assert.strictEqual(ok.lignes.find((l) => l.sujet === 'ia').etat, 'ok');
  assert.strictEqual(ok.lignes.find((l) => l.sujet === 'sms').etat, 'ok');
});

test('tâche de chaque heure en erreur : rien à la première, un e-mail et une ligne rouge à partir de deux de suite', async () => {
  const db = fausseBase({ [s.DOCUMENT]: { battements: tout, taches: { rates: { restitutions: { n: 1, le: T0 - H } } } } });
  const un = await s.constat(db, { maintenant: T0, lectures: lectures(db), estActif });
  assert.strictEqual(un.lignes[0].etat, 'ok');
  assert.deepStrictEqual(un.problemes, []);
  db.docs.get(s.DOCUMENT).taches.rates.restitutions.n = 2;
  const deux = await s.constat(db, { maintenant: T0, lectures: lectures(db), estActif });
  assert.strictEqual(deux.lignes[0].etat, 'panne');
  assert.match(deux.lignes[0].texte, /En échec : les rappels de retour et les prélèvements du matin \(2 fois de suite/);
  assert.deepStrictEqual(deux.problemes.map((p) => p.cle), ['tache-ratee:restitutions']);
  const { PLANNING } = require('./taches');
  for (const nom of Object.keys(PLANNING)) {
    db.docs.get(s.DOCUMENT).taches.rates = { [nom]: { n: 3, le: T0 } };
    const c = await s.constat(db, { maintenant: T0, lectures: lectures(db), estActif });
    assert.notStrictEqual(c.problemes[0].titre, `Une tâche automatique échoue : ${nom}`, `${nom} a un nom lisible`);
  }
});
