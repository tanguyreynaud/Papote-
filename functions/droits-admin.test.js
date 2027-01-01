// Personnes de l'admin et leurs droits (droits-admin.js, 21/12) : qui entre où, l'ajout, le retrait, la 1re connexion.
const test = require('node:test');
const assert = require('node:assert');
const d = require('./droits-admin');

class HttpsError extends Error { constructor(code, message) { super(message); this.code = code; } }
const req = (token, data = {}) => ({ auth: { uid: (token && token.uid) || 'u1', token }, data });

const PROPRIO = { admin: true, email: 'tanguy@mapapote.fr' };
const COLIS = { admin: true, espaces: ['stock'], email: 'lea@exemple.fr' };
const COMPTA = { admin: true, espaces: ['compta'], email: 'marc@exemple.fr' };
const RESP = { admin: true, espaces: ['exploitation', 'stock', 'compta'], responsable: true, email: 'anna@exemple.fr' };

test('le propriétaire (badge d\'origine) entre partout, même dans une fonction sans règle', () => {
  for (const f of [...Object.keys(d.FONCTIONS), 'fonctionInconnue']) assert.ok(d.peut(PROPRIO, f), f);
  assert.strictEqual(d.roleDe(PROPRIO), 'Propriétaire');
});

test('une personne « Stock et envois » : colis, tablettes, achats ; ni résiliation, ni compta, ni réglages', () => {
  for (const f of ['gestionDonnees', 'gestionStock', 'gestionSim', 'gestionEtiquette', 'gestionParcours', 'gestionDepense', 'installationQr']) assert.ok(d.peut(COLIS, f), f);
  for (const f of ['resilierAbonnement', 'familleAdmin', 'gestionCloturer', 'gestionReglages', 'adminPersonnes', 'gestionClients', 'fonctionInconnue']) assert.ok(!d.peut(COLIS, f), f);
  assert.strictEqual(d.roleDe(COLIS), 'Stocks et envois');
  assert.throws(() => d.exigerDroit(req(COLIS), 'resilierAbonnement', HttpsError), (e) => e.code === 'permission-denied' && /ne comprend pas/.test(e.message));
});

test('une personne « Compta » : dépenses et clôture, pas le stock', () => {
  assert.ok(d.peut(COMPTA, 'gestionDepense'));
  assert.ok(d.peut(COMPTA, 'gestionCloturer'));
  assert.ok(!d.peut(COMPTA, 'gestionStock'));
});

test('un responsable entre partout et gère les personnes ; un proche nulle part', () => {
  assert.ok(d.peut(RESP, 'adminPersonnes'));
  assert.ok(d.peut(RESP, 'gestionReglages'));
  assert.strictEqual(d.roleDe(RESP), 'Responsable');
  for (const t of [undefined, {}, { admin: 'true' }, { espaces: ['stock'] }]) {
    assert.ok(!d.peut(t, 'gestionDonnees'));
    assert.throws(() => d.exigerDroit(req(t), 'gestionDonnees', HttpsError), (e) => e.code === 'permission-denied');
  }
});

test('lirePersonne : adresse en minuscules, au moins un espace, responsable = les trois', () => {
  assert.deepStrictEqual(d.lirePersonne({ prenom: ' Léa ', email: ' Lea@Exemple.FR ', espaces: ['stock', 'stock', 'pirate'] }),
    { prenom: 'Léa', nom: '', email: 'lea@exemple.fr', espaces: ['stock'], responsable: false });
  assert.deepStrictEqual(d.lirePersonne({ prenom: 'Anna', email: 'a@b.fr', responsable: true }).espaces, d.ESPACES);
  assert.throws(() => d.lirePersonne({ prenom: 'Léa', email: 'lea@exemple.fr', espaces: [] }), /au moins un espace/);
  assert.throws(() => d.lirePersonne({ prenom: 'Léa', email: 'pas une adresse', espaces: ['stock'] }), /Adresse/);
  assert.throws(() => d.lirePersonne({ email: 'lea@exemple.fr', espaces: ['stock'] }), /prénom/);
});

// Fausse base et faux comptes Google.
function banc() {
  const docs = new Map();
  const comptes = new Map([['tanguy@mapapote.fr', { uid: 't', customClaims: { admin: true } }]]);
  const revoques = [];
  const entrees = [];
  const ref = (id) => ({
    get: async () => ({ exists: docs.has(id), data: () => docs.get(id), id }),
    set: async (v, o) => { docs.set(id, o && o.merge ? { ...(docs.get(id) || {}), ...v } : v); },
    delete: async () => { docs.delete(id); },
  });
  const db = () => ({ collection: () => ({ doc: ref, get: async () => ({ docs: [...docs].map(([id, v]) => ({ id, data: () => v })) }) }) });
  const auth = () => ({
    getUserByEmail: async (e) => { if (!comptes.has(e)) throw new Error('absent'); return comptes.get(e); },
    getUser: async (uid) => [...comptes.values()].find((c) => c.uid === uid),
    setCustomUserClaims: async (uid, c) => { [...comptes.values()].find((x) => x.uid === uid).customClaims = c; },
    updateUser: async (uid, c) => { entrees.push([uid, c]); },
    revokeRefreshTokens: async (uid) => { revoques.push(uid); },
    createCustomToken: async (uid) => `jeton-${uid}`,
  });
  const activer = d.brancherActiver({ db, auth, HttpsError, maintenant: () => 5, oublierTelephones: async () => {} });
  return { docs, comptes, revoques, entrees, db, auth, activer };
}

const GOOGLE = (email) => ({ email, email_verified: true, firebase: { sign_in_provider: 'google.com' } });

test('ajouter puis retirer : badges posés à la première connexion seulement, retirés et session coupée au retrait', async () => {
  const b = banc();
  b.comptes.set('lea@exemple.fr', { uid: 'l', customClaims: {} });
  const personnes = d.brancherPersonnes({ db: b.db, auth: b.auth, HttpsError, maintenant: () => 1 });
  const r = await personnes(req(PROPRIO, { action: 'ajouter', prenom: 'Léa', email: 'lea@exemple.fr', espaces: ['stock'] }));
  assert.deepStrictEqual(r, { ok: true, active: false });
  assert.deepStrictEqual(b.comptes.get('lea@exemple.fr').customClaims, {}, 'un compte déjà ouvert à cette adresse ne reçoit rien');
  assert.deepStrictEqual(await b.activer({ auth: { uid: 'l', token: GOOGLE('lea@exemple.fr') } }), { ok: true, jeton: 'jeton-l' });
  assert.deepStrictEqual(b.revoques.splice(0), ['l'], 'les autres connexions sont fermées');
  // Déjà entrée : un changement de droits est posé tout de suite.
  assert.deepStrictEqual(await personnes(req(PROPRIO, { action: 'modifier', prenom: 'Léa', email: 'lea@exemple.fr', espaces: ['compta'] })), { ok: true, active: true });
  assert.deepStrictEqual(b.comptes.get('lea@exemple.fr').customClaims, { admin: true, espaces: ['compta'], responsable: false });
  await assert.rejects(personnes(req(PROPRIO, { action: 'ajouter', prenom: 'Léa', email: 'lea@exemple.fr', espaces: ['stock'] })), (e) => e.code === 'already-exists');
  const liste = await personnes(req(PROPRIO, { action: 'lister' }));
  assert.strictEqual(liste.personnes.length, 1);
  await personnes(req(PROPRIO, { action: 'retirer', email: 'lea@exemple.fr' }));
  assert.deepStrictEqual(b.comptes.get('lea@exemple.fr').customClaims, {});
  assert.deepStrictEqual(b.revoques, ['l']);
  assert.strictEqual(b.docs.size, 0);
});

test('personne ne touche au propriétaire, ne se retire soi-même, et seul un responsable gère les personnes', async () => {
  const b = banc();
  b.docs.set('anna@exemple.fr', { prenom: 'Anna', email: 'anna@exemple.fr', espaces: d.ESPACES, responsable: true });
  const personnes = d.brancherPersonnes({ db: b.db, auth: b.auth, HttpsError });
  await assert.rejects(personnes(req(RESP, { action: 'ajouter', prenom: 'T', email: 'tanguy@mapapote.fr', espaces: ['compta'] })), (e) => e.code === 'failed-precondition');
  assert.deepStrictEqual(b.comptes.get('tanguy@mapapote.fr').customClaims, { admin: true });
  await assert.rejects(personnes(req(RESP, { action: 'retirer', email: 'anna@exemple.fr' })), (e) => e.code === 'failed-precondition');
  await assert.rejects(personnes(req(COLIS, { action: 'lister' })), (e) => e.code === 'permission-denied');
});

test('1re connexion : badges posés seulement pour une adresse ajoutée, entrée par Google', async () => {
  const b = banc();
  b.docs.set('lea@exemple.fr', { prenom: 'Léa', email: 'lea@exemple.fr', espaces: ['stock'], responsable: false });
  b.comptes.set('lea@exemple.fr', { uid: 'l', email: 'lea@exemple.fr', customClaims: { billet: true, billetFid: 'F1', stk: { F1: 1 } }, providerData: [{ providerId: 'google.com', email: 'pirate@exemple.fr' }] });
  b.comptes.set('pirate@exemple.fr', { uid: 'p', customClaims: {} });
  const entrer = (uid, token) => b.activer({ auth: { uid, token } });
  assert.deepStrictEqual(await entrer('p', GOOGLE('pirate@exemple.fr')), { ok: false });
  assert.deepStrictEqual(await entrer('l', { ...GOOGLE('lea@exemple.fr'), email_verified: false }), { ok: false });
  for (const par of ['custom', 'password', 'anonymous']) {
    assert.deepStrictEqual(await entrer('l', { ...GOOGLE('lea@exemple.fr'), firebase: { sign_in_provider: par } }), { ok: false }, par);
  }
  assert.deepStrictEqual(await entrer('l', { email: 'lea@exemple.fr', email_verified: true }), { ok: false });
  assert.ok(!b.comptes.get('lea@exemple.fr').customClaims.admin);
  // Compte ouvert en payant avec son adresse, et le compte Google d'un autre relié dessus : ce n'est pas elle.
  assert.deepStrictEqual(await entrer('l', GOOGLE('lea@exemple.fr')), { ok: false });
  assert.deepStrictEqual([b.revoques, b.entrees], [[], []]);
  b.comptes.get('lea@exemple.fr').providerData[0].email = 'lea@exemple.fr';
  assert.deepStrictEqual(await entrer('l', GOOGLE('Lea@exemple.fr')), { ok: true, jeton: 'jeton-l' });
  assert.ok(b.entrees[0][1].password, 'un mot de passe posé par un autre est remplacé');
  assert.deepStrictEqual(b.comptes.get('lea@exemple.fr').customClaims, { stk: { F1: 1 }, admin: true, espaces: ['stock'], responsable: false });
  assert.strictEqual(b.docs.get('lea@exemple.fr').uid, 'l');
});

// Relecture du 21/12.
test('sans nom de fonction : fermé aux personnes ajoutées (propriétaire et responsable seuls)', () => {
  assert.throws(() => d.exigerDroit(req(COLIS), undefined, HttpsError), (e) => e.code === 'permission-denied');
  assert.throws(() => d.exigerDroit(req(COMPTA), '', HttpsError), (e) => e.code === 'permission-denied');
  assert.doesNotThrow(() => d.exigerDroit(req(PROPRIO), undefined, HttpsError));
  assert.doesNotThrow(() => d.exigerDroit(req(RESP), undefined, HttpsError));
});

test('fiche abîmée (sans espaces) : aucun badge, jamais celui du propriétaire', async () => {
  assert.strictEqual(d.badgesDe({ prenom: 'X' }), null);
  assert.strictEqual(d.badgesDe({ espaces: ['autre'] }), null);
  assert.deepStrictEqual(d.badgesDe({ espaces: ['stock', 'autre'] }), { admin: true, espaces: ['stock'], responsable: false });
  assert.deepStrictEqual(d.badgesDe({ responsable: true }), { admin: true, espaces: d.ESPACES, responsable: true });
  const b = banc();
  b.docs.set('lea@exemple.fr', { prenom: 'Léa', email: 'lea@exemple.fr' });
  b.comptes.set('lea@exemple.fr', { uid: 'l', customClaims: {} });
  assert.deepStrictEqual(await b.activer({ auth: { uid: 'l', token: GOOGLE('lea@exemple.fr') } }), { ok: false });
  assert.deepStrictEqual(b.comptes.get('lea@exemple.fr').customClaims, {});
});

test('adresse avec « / » refusée (elle sert d\'identifiant de fiche)', () => {
  assert.throws(() => d.lirePersonne({ prenom: 'X', email: 'a/b@exemple.fr', espaces: ['stock'] }), /Adresse/);
});

test('vieux chemin d\'installation (reserverTablette, nommerFamille) : fermé aux personnes ajoutées', () => {
  for (const f of ['reserverTablette', 'nommerFamille']) {
    assert.strictEqual(d.peut(COLIS, f), false);
    assert.strictEqual(d.peut(COMPTA, f), false);
    assert.strictEqual(d.peut(PROPRIO, f), true);
    assert.strictEqual(d.peut(undefined, f), false);
  }
  // Plus aucun « token.admin === true » écrit à la main dans installation.js.
  const texte = require('node:fs').readFileSync(require('node:path').join(__dirname, 'installation.js'), 'utf8');
  assert.ok(!/token\.admin\s*===\s*true/.test(texte));
});
