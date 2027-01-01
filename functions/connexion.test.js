const test = require('node:test');
const assert = require('node:assert');
const mail = require('./mail');
const connexion = require('./connexion');

const { adresseValide, retourPermis, compterEnvoi, adresseAppelant, LIMITES_CONNEXION } = connexion;

// Base en mémoire : doc(), runTransaction() avec getAll et set, assez pour les compteurs.
function fausseBase() {
  const docs = new Map();
  const snap = (chemin) => ({ exists: docs.has(chemin), get: (c) => (docs.get(chemin) || {})[c] });
  return {
    docs,
    doc(chemin) { return { chemin, get: async () => snap(chemin), set: async (d) => { docs.set(chemin, d); }, collection: (c) => ({ doc: (id) => this.doc(`${chemin}/${c}/${id}`) }) }; },
    collectionGroup: () => ({ where: () => ({ get: async () => ({ docs: [] }) }) }),
    runTransaction: async (f) => {
      const ecritures = [];
      const r = await f({
        getAll: async (...refs) => refs.map((x) => snap(x.chemin)),
        set: (ref, d) => ecritures.push([ref.chemin, d]),
        update: (ref, d) => ecritures.push([ref.chemin, { ...docs.get(ref.chemin), ...d }]),
        delete: (ref) => ecritures.push([ref.chemin, null]),
      });
      for (const [c, d] of ecritures) { if (d === null) docs.delete(c); else docs.set(c, d); }
      return r;
    },
  };
}

function banc() {
  const db = fausseBase();
  const envois = [];
  const liens = [];
  const journal = [];
  const auth = {
    getUserByEmail: async () => { throw Object.assign(new Error('inconnu'), { code: 'auth/user-not-found' }); },
    generateSignInWithEmailLink: async (email, reglages) => {
      liens.push({ email, reglages });
      return `https://papote-famille.firebaseapp.com/__/auth/action?mode=signIn&oobCode=CODE${liens.length}&continueUrl=${encodeURIComponent(reglages.url)}`;
    },
  };
  const f = connexion.creer({
    db, auth, mail, envoyerMail: async (a, contenu) => { envois.push({ a, contenu }); },
    logger: { warn: (...m) => journal.push(m.join(' ')), error: (...m) => journal.push(m.join(' ')) },
  });
  const appeler = (data, ip = '203.0.113.7') => f({ data, rawRequest: { headers: { 'x-forwarded-for': `1.2.3.4, ${ip}` }, ip: '10.0.0.1' } });
  return { db, envois, liens, journal, appeler, auth };
}

const RETOUR = 'https://app.mapapote.fr/?lien=1';

test('l\'e-mail de connexion : français, vouvoiement, bouton avec le lien, rien d\'anglais', () => {
  const lien = 'https://papote-famille.firebaseapp.com/__/auth/action?mode=signIn&oobCode=ABC&continueUrl=x';
  const m = mail.lienConnexion({ email: 'julie@exemple.fr', lien });
  assert.strictEqual(m.subject, 'Votre lien pour ouvrir Papote');
  assert.match(m.html, /Me connecter à Papote&nbsp;→<\/a>/);
  assert.ok(m.html.includes(`href="${mail.echapper(lien)}"`), 'le bouton mène au lien');
  assert.match(m.text, /Me connecter à Papote : https:\/\/papote-famille\.firebaseapp\.com\/__\/auth\/action\?mode=signIn&oobCode=ABC/);
  assert.match(m.text, /Ce lien marche une seule fois, pendant 1 heure\./);
  assert.match(m.text, /Si vous n'avez rien demandé, ignorez cet e-mail\./);
  // Rien qui inquiète (Tanguy, 03/12) : ni mot de passe, ni compte, ni adresse.
  assert.doesNotMatch(m.text + m.html, /mot de passe|compte|julie@exemple\.fr/);
  // Texte brut (3e relecture, 10/12) : plus de « Touchez ce lien » sans lien ; l'adresse est déjà sur la ligne du bouton.
  assert.match(m.html, /Le bouton ne marche pas&nbsp;\? Touchez ce lien&nbsp;: <a [^>]*>me connecter à Papote<\/a>/);
  assert.doesNotMatch(m.text, /Touchez ce lien/);
  // Jamais l'adresse brute visible dans le HTML : elle élargissait tout l'e-mail sur iPhone (Mail Orange).
  assert.ok(!m.html.includes(`>${mail.echapper(lien)}<`), 'pas d\'adresse brute affichée');
  // L'ordre : le lien de secours et « rien demandé » sous le bouton.
  assert.ok(m.html.indexOf('Ouvrir l\'appli Papote&nbsp;→') < m.html.indexOf('Si vous n'), 'sous le bouton');
  assert.doesNotMatch(m.text + m.html, /Hello|We received|sign in|Thanks|Your Papote team/i);
  assert.doesNotMatch(m.text, /\btu\b|\bton\b|\bta\b/i);
  assert.ok(!mail.estConfort(m), 'jamais retenu quand le quota baisse');
  assert.ok(!mail.estMarketing(m) && !m.headers, 'e-mail de service : pas de désinscription');
  // Adresse piégée : échappée.
  assert.doesNotMatch(mail.lienConnexion({ email: '<b>x@y.fr', lien }).html, /<b>x@y/);
});

test('adresses : valides en minuscules, les autres refusées', () => {
  assert.strictEqual(adresseValide('  Julie@Exemple.FR '), 'julie@exemple.fr');
  for (const mauvaise of ['', 'julie', 'julie@exemple', 'julie@exemple.f', 'ju lie@exemple.fr', `${'a'.repeat(120)}@exemple.fr`, null, 42, ['a@b.fr']]) {
    assert.strictEqual(adresseValide(mauvaise), null, String(mauvaise));
  }
});

test('adresse de retour : seulement l\'appli (localhost avec les émulateurs)', () => {
  assert.strictEqual(retourPermis('https://app.mapapote.fr/?lien=1', false), 'https://app.mapapote.fr/?lien=1');
  assert.strictEqual(retourPermis('https://papote-famille.web.app/?lien=1', false), 'https://papote-famille.web.app/?lien=1');
  assert.strictEqual(retourPermis('http://localhost:5000/?lien=1', true), 'http://localhost:5000/?lien=1');
  for (const r of [
    'http://localhost:5000/?lien=1', 'http://app.mapapote.fr/?lien=1', 'https://app.mapapote.fr.pirate.com/', 'https://pirate.com/?app.mapapote.fr',
    'https://evil@app.mapapote.fr/', 'https://app.mapapote.fr:8443/', 'javascript:alert(1)', 'https://mapapote.fr/', '', null, 'pas une adresse',
  ]) assert.strictEqual(retourPermis(r, false), null, String(r));
  assert.strictEqual(retourPermis('https://pirate.com/', true), null);
});

test('envoi : lien fabriqué avec les réglages de l\'appli, e-mail à la bonne adresse, réponse sans rien révéler', async () => {
  const b = banc();
  assert.deepStrictEqual(await b.appeler({ email: 'Julie@Exemple.fr', retour: RETOUR }), { ok: true });
  // L'adresse vérifiée voyage dans le retour : l'appli connecte sans « Confirmez votre adresse » (Tanguy, 03/12).
  assert.deepStrictEqual(b.liens, [{ email: 'julie@exemple.fr', reglages: { url: `${RETOUR}&adresse=julie%40exemple.fr`, handleCodeInApp: true } }]);
  // Celle du serveur, quoi qu'ait écrit l'appli ; les autres réglages du retour (« appli=1 ») sont gardés.
  assert.strictEqual(connexion.retourAvecAdresse(`${RETOUR}&adresse=autre%40x.fr&appli=1`, 'julie@exemple.fr'), `${RETOUR}&adresse=julie%40exemple.fr&appli=1`);
  assert.strictEqual(b.envois.length, 1);
  assert.strictEqual(b.envois[0].a, 'julie@exemple.fr');
  assert.strictEqual(b.envois[0].contenu.subject, 'Votre lien pour ouvrir Papote');
  assert.match(b.envois[0].contenu.text, /oobCode=CODE1/);
  // Les compteurs ne gardent ni l'adresse e-mail ni l'adresse internet en clair.
  const cles = [...b.db.docs.keys()].join(' ');
  assert.doesNotMatch(cles, /julie|203\.0\.113/);
  assert.ok(cles.includes('limites/connexion-total'));
});

test('adresse refusée et retour refusé : rien ne part, rien n\'est compté', async () => {
  const b = banc();
  await assert.rejects(b.appeler({ email: 'julie@exemple', retour: RETOUR }), (e) => e.code === 'invalid-argument');
  await assert.rejects(b.appeler({ email: 'julie@exemple.fr', retour: 'https://pirate.com/?lien=1' }), (e) => e.code === 'invalid-argument');
  await assert.rejects(b.appeler({ email: 'julie@exemple.fr' }), (e) => e.code === 'invalid-argument');
  assert.strictEqual(b.envois.length + b.liens.length + b.db.docs.size, 0);
});

test('limite : 3 par heure pour une adresse, puis de nouveau une heure plus tard', async () => {
  const b = banc();
  const vrai = Date.now;
  let t = Date.parse('2026-11-20T10:00:00Z');
  Date.now = () => t;
  try {
    for (let i = 0; i < LIMITES_CONNEXION.parAdresse; i++) await b.appeler({ email: 'julie@exemple.fr', retour: RETOUR });
    await assert.rejects(b.appeler({ email: 'julie@exemple.fr', retour: RETOUR }), (e) => e.code === 'resource-exhausted' && /une heure/.test(e.message));
    assert.strictEqual(b.envois.length, 3);
    // Une autre adresse passe toujours.
    await b.appeler({ email: 'paul@exemple.fr', retour: RETOUR });
    assert.strictEqual(b.envois.length, 4);
    t += 61 * 60 * 1000;
    await b.appeler({ email: 'julie@exemple.fr', retour: RETOUR });
    assert.strictEqual(b.envois.length, 5);
  } finally {
    Date.now = vrai;
  }
});

test('limite : 10 par heure depuis une même adresse internet, 300 pour tout Papote', async () => {
  const b = banc();
  for (let i = 0; i < LIMITES_CONNEXION.parIp; i++) await b.appeler({ email: `p${i}@exemple.fr`, retour: RETOUR });
  await assert.rejects(b.appeler({ email: 'autre@exemple.fr', retour: RETOUR }), (e) => e.code === 'resource-exhausted');
  // Une autre adresse internet passe ; X-Forwarded-For : c'est le dernier élément qui compte (le premier est écrit par l'appelant).
  await b.appeler({ email: 'autre@exemple.fr', retour: RETOUR }, '198.51.100.1');
  assert.strictEqual(b.envois.length, LIMITES_CONNEXION.parIp + 1);
  const g = banc();
  for (let i = 0; i < LIMITES_CONNEXION.total; i++) await g.appeler({ email: `p${i}@exemple.fr`, retour: RETOUR }, `198.51.100.${i}`);
  await assert.rejects(g.appeler({ email: 'x@exemple.fr', retour: RETOUR }, '192.0.2.1'), (e) => e.code === 'resource-exhausted');
  assert.strictEqual(g.envois.length, LIMITES_CONNEXION.total);
});

test('compterEnvoi et adresseAppelant (purs)', () => {
  const T = 1_000_000_000;
  assert.deepStrictEqual(compterEnvoi(null, 3, T), [T]);
  assert.deepStrictEqual(compterEnvoi([T - 3_700_000, T - 10, 'x'], 2, T), [T - 10, T]);
  assert.strictEqual(compterEnvoi([T - 3, T - 2, T - 1], 3, T), null);
  assert.strictEqual(adresseAppelant({ headers: { 'x-forwarded-for': 'faux, 203.0.113.9' } }), '203.0.113.9');
  assert.strictEqual(adresseAppelant({ headers: {}, ip: '127.0.0.1' }), '127.0.0.1');
});

test('panne du lien ou de l\'e-mail : erreur claire, jamais de repli', async () => {
  const b = banc();
  b.auth.generateSignInWithEmailLink = async () => { throw new Error('quota'); };
  await assert.rejects(b.appeler({ email: 'julie@exemple.fr', retour: RETOUR }), (e) => e.code === 'unavailable');
  const c = connexion.creer({
    db: fausseBase(), auth: { generateSignInWithEmailLink: async () => 'https://x/lien' }, mail,
    envoyerMail: async () => { throw new Error('SMTP'); }, logger: { warn() {}, error() {} },
  });
  await assert.rejects(c({ data: { email: 'julie@exemple.fr', retour: RETOUR }, rawRequest: { headers: {} } }), (e) => e.code === 'unavailable');
});

test('plafond du jour : au-delà de 1 000 liens, rien ne part de Papote et l\'appli reçoit « repli » (Tanguy, 27/11)', async () => {
  const b = banc();
  const jour = new Intl.DateTimeFormat('fr-CA', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  b.db.docs.set(`limites/connexion-jour-${jour}`, { n: LIMITES_CONNEXION.parJour - 1 });
  assert.deepStrictEqual(await b.appeler({ email: 'julie@exemple.fr', retour: RETOUR }), { ok: true });
  assert.strictEqual(b.envois.length, 1);
  assert.strictEqual(b.db.docs.get(`limites/connexion-jour-${jour}`).n, LIMITES_CONNEXION.parJour);
  assert.deepStrictEqual(await b.appeler({ email: 'paul@exemple.fr', retour: RETOUR }), { ok: true, repli: true });
  assert.strictEqual(b.envois.length, 1, 'aucun e-mail de Papote au-delà du plafond');
  assert.strictEqual(b.liens.length, 1, 'aucun lien fabriqué au-delà du plafond');
  assert.match(b.journal.join('\n'), /plafond du jour atteint/);
});

test('réserve des e-mails urgents entamée : repli aussi, même sous le plafond du jour', async () => {
  const envois = [];
  const f = connexion.creer({
    db: fausseBase(), auth: { generateSignInWithEmailLink: async () => 'https://x/lien' }, mail,
    envoyerMail: async (a) => { envois.push(a); }, logger: { warn() {}, error() {} }, reserveEntamee: async () => true,
  });
  assert.deepStrictEqual(await f({ data: { email: 'julie@exemple.fr', retour: RETOUR }, rawRequest: { headers: {} } }), { ok: true, repli: true });
  assert.strictEqual(envois.length, 0);
});

// ---------- Code à 6 chiffres : appli installée sur l'écran d'accueil d'un iPhone (Tanguy, 03/12) ----------

function bancCode() {
  const b = banc();
  const comptes = new Map();
  const fermes = []; // comptes dont les connexions ouvertes ont été fermées
  b.auth.createCustomToken = async (uid) => `jeton-${uid}`;
  const auth = {
    getUserByEmail: async (e) => { if (!comptes.has(e)) throw Object.assign(new Error('absent'), { code: 'auth/user-not-found' }); return comptes.get(e); },
    createUser: async (c) => { const u = { uid: `u${comptes.size + 1}`, ...c }; comptes.set(c.email, u); return u; },
    getUser: async (uid) => { const u = [...comptes.values()].find((x) => x.uid === uid); if (!u) throw Object.assign(new Error('absent'), { code: 'auth/user-not-found' }); return u; },
    updateUser: async (uid, c) => { for (const u of comptes.values()) if (u.uid === uid) Object.assign(u, c); },
    revokeRefreshTokens: async (uid) => { fermes.push(uid); },
    createCustomToken: async (uid) => `jeton-${uid}`,
  };
  const f = connexion.creerParCode({ db: b.db, auth, logger: { warn: () => {}, error: () => {} } });
  const entrer = (data, ip = '203.0.113.7') => f({ data, rawRequest: { headers: { 'x-forwarded-for': ip } } });
  const codeRecu = () => /^(\d{3}) (\d{3}) : votre code Papote$/.exec(b.envois[b.envois.length - 1].contenu.subject).slice(1).join('');
  return { ...b, comptes, fermes, entrer, codeRecu };
}

test('code à 6 chiffres : demandé par l\'appli iPhone, l\'e-mail porte le code et aucun lien ; le bon code connecte une seule fois', async () => {
  const b = bancCode();
  assert.deepStrictEqual(await b.appeler({ email: 'Julie@Exemple.fr', retour: RETOUR, code: true }), { ok: true, code: true });
  assert.strictEqual(b.liens.length, 0, 'aucun lien fabriqué');
  const m = b.envois[0].contenu;
  assert.match(m.subject, /^\d{3} \d{3} : votre code Papote$/);
  assert.match(m.text, /Tapez ce code dans l'appli Papote :\n\n\d{3} \d{3}\n/);
  assert.match(m.text, /une seule fois, pendant 15 minutes/);
  assert.doesNotMatch(m.text + m.html, /mot de passe|compte|julie@exemple\.fr|oobCode/);
  const code = b.codeRecu();
  // Le code n'est pas gardé en clair.
  assert.ok(![...b.db.docs.values()].some((d) => JSON.stringify(d).includes(code)), 'seule l\'empreinte est gardée');
  // Tapé avec une espace : accepté. Compte créé, adresse vérifiée.
  assert.deepStrictEqual(await b.entrer({ email: 'julie@exemple.fr', code: `${code.slice(0, 3)} ${code.slice(3)}` }), { jeton: 'jeton-u1' });
  assert.strictEqual(b.comptes.get('julie@exemple.fr').emailVerified, true);
  // Une seule fois.
  await assert.rejects(b.entrer({ email: 'julie@exemple.fr', code }), (e) => e.code === 'not-found' && /ne marche plus/.test(e.message));
});

test('code à 6 chiffres : compte existant retrouvé ; mauvais code refusé ; 5 essais ratés détruisent le code ; code d\'une autre adresse refusé', async () => {
  const b = bancCode();
  b.comptes.set('paul@exemple.fr', { uid: 'paul', email: 'paul@exemple.fr', emailVerified: false });
  await b.appeler({ email: 'paul@exemple.fr', retour: RETOUR, code: true });
  const code = b.codeRecu();
  const faux = code === '000000' ? '000001' : '000000';
  // Le code de Paul ne connecte pas Julie.
  await assert.rejects(b.entrer({ email: 'julie@exemple.fr', code }), (e) => e.code === 'not-found');
  await assert.rejects(b.entrer({ email: 'paul@exemple.fr', code: faux }), (e) => e.code === 'permission-denied' && /pas le bon code/.test(e.message));
  assert.deepStrictEqual(await b.entrer({ email: 'paul@exemple.fr', code }), { jeton: 'jeton-paul' });
  assert.strictEqual(b.comptes.get('paul@exemple.fr').emailVerified, true);
  // 5 essais ratés : le code est détruit, même le bon ne marche plus.
  await b.appeler({ email: 'paul@exemple.fr', retour: RETOUR, code: true });
  const code2 = b.codeRecu();
  const faux2 = code2 === '000000' ? '000001' : '000000';
  for (let i = 0; i < connexion.ESSAIS_CODE - 1; i++) await assert.rejects(b.entrer({ email: 'paul@exemple.fr', code: faux2 }), (e) => e.code === 'permission-denied');
  await assert.rejects(b.entrer({ email: 'paul@exemple.fr', code: faux2 }), (e) => e.code === 'not-found');
  await assert.rejects(b.entrer({ email: 'paul@exemple.fr', code: code2 }), (e) => e.code === 'not-found');
  // Code incomplet : refusé sans rien compter.
  await assert.rejects(b.entrer({ email: 'paul@exemple.fr', code: '123' }), (e) => e.code === 'invalid-argument');
});

test('code à 6 chiffres : périmé après 15 minutes ; 20 vérifications par heure depuis une même adresse internet', async () => {
  const b = bancCode();
  await b.appeler({ email: 'julie@exemple.fr', retour: RETOUR, code: true });
  const code = b.codeRecu();
  const vrai = Date.now;
  Date.now = () => vrai() + connexion.CODE_MS + 1000;
  try {
    await assert.rejects(b.entrer({ email: 'julie@exemple.fr', code }), (e) => e.code === 'not-found');
  } finally { Date.now = vrai; }
  for (let i = 0; i < connexion.VERIFS_PAR_IP; i++) await assert.rejects(b.entrer({ email: `x${i}@exemple.fr`, code: '123456' }, '198.51.100.9'), (e) => e.code === 'not-found');
  await assert.rejects(b.entrer({ email: 'x@exemple.fr', code: '123456' }, '198.51.100.9'), (e) => e.code === 'resource-exhausted');
});

test('code à 6 chiffres : sans « code: true », ou sur un serveur qui ne sait pas faire de jeton, c\'est le lien comme avant', async () => {
  const b = banc();
  assert.deepStrictEqual(await b.appeler({ email: 'julie@exemple.fr', retour: RETOUR, code: true }), { ok: true });
  assert.strictEqual(b.liens.length, 1);
});

// Passe sécurité du 04/12. Quelqu'un ouvre d'avance un compte à l'adresse de Julie, avec un mot de passe à lui
// (adresse jamais vérifiée : il n'entre nulle part). Julie arrive ensuite avec son code : sans ménage, le compte
// devenait « vérifié » et l'autre entrait derrière elle avec son mot de passe.
test('code à 6 chiffres : un compte ouvert d\'avance par un autre à cette adresse perd son mot de passe et ses connexions', async () => {
  const b = bancCode();
  b.comptes.set('julie@exemple.fr', { uid: 'piege', email: 'julie@exemple.fr', emailVerified: false, password: 'connu-de-l-autre' });
  await b.appeler({ email: 'julie@exemple.fr', retour: RETOUR, code: true });
  assert.deepStrictEqual(await b.entrer({ email: 'julie@exemple.fr', code: b.codeRecu() }), { jeton: 'jeton-piege' });
  const compte = b.comptes.get('julie@exemple.fr');
  assert.strictEqual(compte.emailVerified, true);
  assert.notStrictEqual(compte.password, 'connu-de-l-autre', 'le mot de passe de l\'autre ne marche plus');
  assert.ok(compte.password.length >= 40, 'remplacé par un mot de passe au hasard, long');
  assert.deepStrictEqual(b.fermes, ['piege'], 'ses connexions déjà ouvertes sont fermées');
  // Un compte déjà vérifié (le cas de tous les jours) n'est pas touché : ni mot de passe, ni connexions fermées.
  b.comptes.set('paul@exemple.fr', { uid: 'paul', email: 'paul@exemple.fr', emailVerified: true });
  await b.appeler({ email: 'paul@exemple.fr', retour: RETOUR, code: true });
  await b.entrer({ email: 'paul@exemple.fr', code: b.codeRecu() });
  assert.strictEqual(b.comptes.get('paul@exemple.fr').password, undefined);
  assert.deepStrictEqual(b.fermes, ['piege']);
});

// 4e passe de sécurité (01/01). Un compte jamais vérifié est remis à neuf avant l'envoi d'un lien ; celui d'une tablette,
// jamais vérifié lui non plus, garde son mot de passe : sinon n'importe qui pourrait la couper en demandant un lien.
test('lien de connexion : compte jamais vérifié repris avant l\'envoi, jamais celui d\'une tablette ni un compte vérifié', async () => {
  const b = banc();
  const comptes = [
    { uid: 'attente', email: 'julie@exemple.fr', emailVerified: false, providerData: [{ providerId: 'password' }, { providerId: 'google.com', email: 'paul@exemple.fr' }] },
    { uid: 'tablette', email: 'tablette-abc@tablettes.papote-famille.web.app', emailVerified: false },
    { uid: 'nadia', email: 'nadia@exemple.fr', emailVerified: true },
  ];
  const touches = [];
  b.auth.getUserByEmail = async (e) => comptes.find((c) => c.email === e);
  b.auth.updateUser = async (uid, c) => { touches.push([uid, c.providersToUnlink, c.password.length >= 40]); };
  b.auth.revokeRefreshTokens = async (uid) => { touches.push([uid, 'fermé']); };
  for (const c of comptes) assert.deepStrictEqual(await b.appeler({ email: c.email, retour: RETOUR }), { ok: true });
  assert.deepStrictEqual(touches, [['attente', ['google.com'], true], ['attente', 'fermé']]);
  assert.strictEqual(b.envois.length, 3, 'le lien part toujours');
});

test('code à 6 chiffres : compte de démonstration des examinateurs Apple/Google (reglages/compte-demo), et lui seul', async () => {
  const b = bancCode();
  // Fermée : un code inventé ne connecte personne, et la page le dit au lieu d'annoncer un e-mail qui n'arrivera pas.
  const fermee = (e) => e.code === 'failed-precondition' && /démonstration est fermée/.test(e.message) && e.details.raison === 'demo';
  await assert.rejects(b.entrer({ email: 'examen.abcdefgh23@mapapote.fr', code: '246810' }), fermee);
  await assert.rejects(b.appeler({ email: 'examen.abcdefgh23@mapapote.fr', retour: RETOUR }), fermee);
  assert.strictEqual(b.envois.length, 0);
  // Sa famille est en place : la connexion n'a rien à réparer.
  b.db.docs.set('families/demo-magasins', {});
  b.db.docs.set('families/demo-magasins/members/demo-magasins-examinateur', {});
  b.db.docs.set('families/demo-magasins/members/demo-magasins-tablette', { lastOnline: { toMillis: () => Date.now() } });
  b.db.docs.set('families/demo-magasins/members/demo-magasins-thomas', {});
  b.db.docs.set('reglages/compte-demo', { email: 'examen.abcdefgh23@mapapote.fr', h: connexion.empreinte('examen.abcdefgh23@mapapote.fr', '246810') });
  // Demandé depuis Android ou un navigateur (sans « code: true ») : la page reçoit quand même « code », pour le taper.
  assert.deepStrictEqual(await b.appeler({ email: 'examen.abcdefgh23@mapapote.fr', retour: RETOUR }), { ok: true, code: true });
  // Aucun e-mail (l'adresse n'a pas de boîte), et pas de limite de 3 par heure : plusieurs examens se suivent.
  for (let i = 0; i < 6; i++) await b.appeler({ email: 'examen.abcdefgh23@mapapote.fr', retour: RETOUR }, `203.0.113.${i}`);
  assert.strictEqual(b.envois.length, 0);
  assert.deepStrictEqual(await b.entrer({ email: 'examen.abcdefgh23@mapapote.fr', code: '246 810' }), { jeton: 'jeton-demo-magasins-examinateur' });
  // Réutilisable (les examinateurs se reconnectent), mais pas pour une autre adresse ni avec un autre code.
  assert.deepStrictEqual(await b.entrer({ email: 'examen.abcdefgh23@mapapote.fr', code: '246810' }), { jeton: 'jeton-demo-magasins-examinateur' });
  await assert.rejects(b.entrer({ email: 'julie@exemple.fr', code: '246810' }), (e) => e.code === 'not-found');
  await assert.rejects(b.entrer({ email: 'examen.abcdefgh23@mapapote.fr', code: '111111' }), (e) => e.code === 'permission-denied');
  // Le bon code ne compte pas dans les vérifications par heure (toute une équipe derrière une seule adresse internet) ;
  // un code faux compte toujours.
  const bureau = '198.51.100.20';
  for (let i = 0; i < connexion.VERIFS_PAR_IP + 5; i++) await b.entrer({ email: 'examen.abcdefgh23@mapapote.fr', code: '246810' }, bureau);
  for (let i = 0; i < connexion.VERIFS_PAR_IP; i++) await assert.rejects(b.entrer({ email: 'examen.abcdefgh23@mapapote.fr', code: '111111' }, bureau), (e) => e.code === 'permission-denied');
  await assert.rejects(b.entrer({ email: 'examen.abcdefgh23@mapapote.fr', code: '111111' }, bureau), (e) => e.code === 'resource-exhausted');
  // Réglage écrit par erreur avec l'adresse d'une vraie personne : le code fixe n'ouvre pas son compte.
  b.comptes.set('paul@exemple.fr', { uid: 'paul', email: 'paul@exemple.fr', emailVerified: true });
  b.db.docs.set('reglages/compte-demo', { email: 'paul@exemple.fr', h: connexion.empreinte('paul@exemple.fr', '246810') });
  await assert.rejects(b.entrer({ email: 'paul@exemple.fr', code: '246810' }), (e) => e.code === 'not-found');
});

test('le lien de connexion passe sur app.mapapote.fr, en français (Outlook, 07/12)', () => {
  const f = 'https://papote-famille.firebaseapp.com/__/auth/action?apiKey=k&mode=signIn&oobCode=c&continueUrl=https%3A%2F%2Fapp.mapapote.fr%2F%3Flien%3D1&lang=en';
  const u = new URL(connexion.lienSurNotreDomaine(f));
  assert.strictEqual(u.origin, 'https://app.mapapote.fr');
  assert.strictEqual(u.pathname, '/__/auth/action');
  assert.strictEqual(u.searchParams.get('lang'), 'fr');
  assert.strictEqual(u.searchParams.get('oobCode'), 'c');
  assert.strictEqual(u.searchParams.get('continueUrl'), 'https://app.mapapote.fr/?lien=1');
  // Toute autre forme reste telle quelle.
  assert.strictEqual(connexion.lienSurNotreDomaine('https://exemple.fr/x'), 'https://exemple.fr/x');
  assert.strictEqual(connexion.lienSurNotreDomaine('pas une adresse'), 'pas une adresse');
});

// ---------- Billet de la page « Merci » (09/12) ----------

function bancBillet({ comptes = {} } = {}) {
  const db = fausseBase();
  const docs = db.docs;
  const base = { ...db, doc: (chemin) => ({ chemin, id: chemin.split('/').pop(), set: async (d) => { docs.set(chemin, d); } }) };
  const faits = [];
  const absent = () => Object.assign(new Error('absent'), { code: 'auth/user-not-found' });
  const auth = {
    getUserByEmail: async (e) => { if (!comptes[e]) throw absent(); return comptes[e]; },
    getUser: async (uid) => Object.values(comptes).find((c) => c.uid === uid),
    createUser: async (c) => { comptes[c.email] = { uid: `u-${c.email}`, ...c }; return comptes[c.email]; },
    setCustomUserClaims: async (uid, c) => { faits.push(['marques', uid, c]); Object.values(comptes).find((x) => x.uid === uid).customClaims = c; },
    revokeRefreshTokens: async (uid) => { faits.push(['fermer', uid]); },
    createCustomToken: async (uid) => `jeton-${uid}`,
  };
  const logger = { warn: () => {}, error: () => {} };
  const commande = { famillePreparee: true, fid: 'F1', email: 'julie@exemple.fr' };
  docs.set('commandes/sub_1', commande);
  const donner = (plus = {}) => connexion.donnerBillet({ db: base, auth, logger }, { commandeId: 'sub_1', commande: docs.get('commandes/sub_1'), payeLe: Date.now() - 60000, ...plus });
  const entrer = (billet, ip = '203.0.113.9') => connexion.creerParBillet({ db: base, auth, logger })({ data: { billet }, rawRequest: { headers: { 'x-forwarded-for': ip } } });
  return { docs, auth, faits, comptes, donner, entrer };
}

test('billet : donné dans l\'heure du paiement, pour une famille préparée, jamais deux fois', () => {
  const c = { famillePreparee: true, fid: 'F1', email: 'julie@exemple.fr' };
  const t = Date.now();
  assert.strictEqual(connexion.billetPermis({ commande: c, payeLe: t - 60000, maintenant: t }), true);
  assert.strictEqual(connexion.billetPermis({ commande: c, payeLe: t - connexion.BILLET_APRES_PAIEMENT_MS, maintenant: t }), false, 'plus d\'une heure après');
  assert.strictEqual(connexion.billetPermis({ commande: { ...c, billetServiLe: 1 }, payeLe: t, maintenant: t }), false, 'déjà servi');
  assert.strictEqual(connexion.billetPermis({ commande: { ...c, famillePreparee: false }, payeLe: t, maintenant: t }), false);
  assert.strictEqual(connexion.billetPermis({ commande: { ...c, email: null }, payeLe: t, maintenant: t }), false);
  assert.strictEqual(connexion.billetPermis({ commande: { ...c, expedition: 'annulee' }, payeLe: t, maintenant: t }), false);
  assert.strictEqual(connexion.billetPermis({ commande: null, payeLe: t, maintenant: t }), false);
});

test('billet : celui qui vient de payer est connecté, une seule fois, et le compte porte la marque « billet »', async () => {
  const b = bancBillet();
  const billet = await b.donner();
  assert.match(billet, /^[a-f0-9]{32}\.[A-Za-z0-9_-]{40,50}$/);
  assert.ok(![...b.docs.values()].some((d) => JSON.stringify(d).includes(billet.split('.')[1])), 'seule l\'empreinte est gardée');
  const r = await b.entrer(billet);
  assert.strictEqual(r.jeton, 'jeton-u-julie@exemple.fr');
  assert.strictEqual(b.comptes['julie@exemple.fr'].emailVerified, true);
  assert.deepStrictEqual(b.comptes['julie@exemple.fr'].customClaims, { billet: true, billetFid: 'F1' });
  assert.ok(b.docs.get('commandes/sub_1').billetServiLe, 'la commande note que le billet a servi');
  assert.deepStrictEqual(await b.entrer(billet), { ok: false }, 'une seule fois');
  assert.strictEqual(await b.donner(), null, 'plus de billet pour cette commande');
});

test('billet : jamais pour une adresse qui a déjà un compte', async () => {
  const b = bancBillet({ comptes: { 'julie@exemple.fr': { uid: 'u1', email: 'julie@exemple.fr', emailVerified: true } } });
  assert.strictEqual(await b.donner(), null);
  // Compte apparu entre le billet et son usage : pas de connexion non plus.
  const c = bancBillet();
  const billet = await c.donner();
  c.comptes['julie@exemple.fr'] = { uid: 'u1', email: 'julie@exemple.fr', emailVerified: true };
  assert.deepStrictEqual(await c.entrer(billet), { ok: false });
  assert.strictEqual(c.faits.length, 0);
});

test('billet : faux, mal formé, trop vieux ou remplacé par un plus récent, rien', async () => {
  const b = bancBillet();
  const premier = await b.donner();
  const second = await b.donner();
  assert.deepStrictEqual(await b.entrer(premier), { ok: false }, 'un seul billet vivant par commande');
  assert.deepStrictEqual(await b.entrer(`${second.split('.')[0]}.${'A'.repeat(43)}`), { ok: false });
  assert.deepStrictEqual(await b.entrer('n\'importe quoi'), { ok: false });
  assert.deepStrictEqual(await b.entrer(undefined), { ok: false });
  const cle = [...b.docs.keys()].find((k) => k.startsWith('limites/billet-'));
  b.docs.set(cle, { ...b.docs.get(cle), expireLe: { toMillis: () => Date.now() - 1 } });
  assert.deepStrictEqual(await b.entrer(second), { ok: false }, 'trop vieux');
  assert.ok(!b.comptes['julie@exemple.fr'], 'aucun compte créé');
});

test('boîte prouvée : la marque « billet » tombe, les autres restent, mot de passe et connexions d\'avant partent', async () => {
  const b = bancBillet({ comptes: { 'julie@exemple.fr': { uid: 'u1', email: 'julie@exemple.fr', customClaims: { billet: true, billetFid: 'F1', admin: true },
    providerData: [{ providerId: 'password' }, { providerId: 'google.com', email: 'paul@exemple.fr' }, { providerId: 'phone' }] } } });
  const compte = b.comptes['julie@exemple.fr'];
  b.auth.updateUser = async (uid, c) => { b.faits.push(['entrees', uid, c]); };
  const f = connexion.creerBoiteProuvee({ db: b.base, auth: b.auth, logger: { error: () => {}, warn: () => {} } });
  const jeton = (par, data = {}) => ({ data, auth: { uid: 'u1', token: { email: 'julie@exemple.fr', email_verified: true, firebase: { sign_in_provider: par } } } });
  for (const par of ['custom', 'anonymous', 'password', 'google.com', 'facebook.com', undefined]) assert.deepStrictEqual(await f(jeton(par)), { ok: false }, String(par));
  assert.deepStrictEqual(await f({}), { ok: false });
  assert.strictEqual(b.faits.length, 0, 'rien n\'a bougé');
  compte.providerData[1].email = 'Julie@exemple.fr';
  assert.deepStrictEqual(await f(jeton('google.com')), { jeton: 'jeton-u1' });
  assert.deepStrictEqual(b.faits.map((x) => x[0]), ['entrees', 'fermer', 'marques']);
  assert.ok(b.faits[0][2].password.length >= 40);
  assert.deepStrictEqual(b.faits[0][2].providersToUnlink, ['phone'], 'son compte Google reste');
  assert.deepStrictEqual(b.faits[2], ['marques', 'u1', { admin: true }]);
  assert.deepStrictEqual(await f(jeton('google.com')), { ok: false }, 'déjà fait');
});
