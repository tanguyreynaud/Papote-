// Compte ouvert par la page « Merci » avec l'adresse d'un autre : payer ne prouve pas la boîte e-mail. Vrais jetons de
// l'émulateur, comme un téléphone : mot de passe posé sur le compte, compte Google d'un autre relié, lien d'un e-mail.

const test = require('node:test');
const assert = require('node:assert');
const admin = require('firebase-admin');
const s = require('./simulation');
const a = require('./acteurs');

const { brancher, commande } = require('./commun');

brancher();

async function api(chemin, corps) {
  const r = await fetch(`http://${process.env.FIREBASE_AUTH_EMULATOR_HOST}/identitytoolkit.googleapis.com/v1/accounts:${chemin}?key=simulation`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ returnSecureToken: true, ...corps }),
  });
  const j = await r.json();
  if (!r.ok) throw new Error(j.error && j.error.message);
  return j;
}
const google = (sub, email) => ({
  requestUri: 'http://localhost', returnIdpCredential: true,
  postBody: `providerId=google.com&id_token=${encodeURIComponent(JSON.stringify({ sub, email, email_verified: true }))}`,
});
async function prouver(idToken, data = {}) {
  const token = await admin.auth().verifyIdToken(idToken);
  return s.fonctions.boiteProuvee.run({ auth: { uid: token.uid, token }, data });
}
const marques = async (email) => (await admin.auth().getUserByEmail(email)).customClaims || {};
// Le dernier lien de connexion reçu dans cette boîte.
const codeRecu = (email) => {
  const codes = s.boite.filter((m) => m.a === email).map((m) => /oobCode=([\w-]+)/.exec(`${m.texte} ${m.html || ''}`)).filter(Boolean);
  return codes.length ? codes[codes.length - 1][1] : null;
};

// Quelqu'un paie avec l'adresse d'un autre et entre par la page « Merci ».
async function payerAvecLAdresseDe(email) {
  const { session, abonnement } = await a.commanderEtPayer({ email, nom: 'Paul Payeur' });
  const billet = new URL((await s.requete('codeCommande', { query: { session } })).json.famille).searchParams.get('billet');
  const { jeton } = await s.appeler('connexionParBillet', { billet });
  return { idToken: (await api('signInWithCustomToken', { token: jeton })).idToken, fid: (await commande(abonnement)).fid };
}

test('un mot de passe posé sur le compte ne prouve pas la boîte e-mail', async () => {
  const email = 'vraie.personne@exemple.fr';
  const { idToken, fid } = await payerAvecLAdresseDe(email);
  await api('update', { idToken, password: 'mot-de-passe-de-paul' });
  const entre = await api('signInWithPassword', { email, password: 'mot-de-passe-de-paul' });
  assert.deepStrictEqual(await prouver(entre.idToken), { ok: false });
  assert.deepStrictEqual(await prouver(entre.idToken, { code: 'n-importe-quoi' }), { ok: false });
  // Le lien d'une autre boîte, à lui, ne vaut rien pour celle-ci.
  await s.appeler('lienConnexion', { email: 'paul@exemple.fr', retour: 'https://app.mapapote.fr/?lien=1' });
  assert.ok(codeRecu('paul@exemple.fr'));
  assert.deepStrictEqual(await prouver(entre.idToken, { code: codeRecu('paul@exemple.fr') }), { ok: false });
  assert.deepStrictEqual(await marques(email), { billet: true, billetFid: fid, ...((await marques(email)).stk ? { stk: (await marques(email)).stk } : {}) });
});

test('le compte Google d\'un autre, relié au compte, ne prouve pas la boîte ; celui de la même adresse, oui', async () => {
  const email = 'vraie.google@exemple.fr';
  const { idToken } = await payerAvecLAdresseDe(email);
  await api('signInWithIdp', { idToken, ...google('g-paul', 'paul@exemple.fr') });
  const entre = await api('signInWithIdp', google('g-paul', 'paul@exemple.fr'));
  assert.strictEqual((await admin.auth().verifyIdToken(entre.idToken)).email, email, 'il est bien sur le compte de l\'autre');
  assert.deepStrictEqual(await prouver(entre.idToken), { ok: false });
  assert.strictEqual((await marques(email)).billet, true);

  const autre = 'nadia.google@exemple.fr';
  await payerAvecLAdresseDe(autre);
  const vraie = await api('signInWithIdp', google('g-nadia', autre));
  assert.ok((await prouver(vraie.idToken)).jeton);
  assert.ok(!(await marques(autre)).billet);
  assert.deepStrictEqual((await admin.auth().getUserByEmail(autre)).providerData.map((p) => p.providerId).filter((p) => p !== 'password'), ['google.com'], 'son compte Google reste');
});

for (const maniere of ['lien', 'bouton de l\'e-mail de commande', 'code']) {
  test(`la vraie personne prouve sa boîte (${maniere}) : l'autre ne rentre plus, ni par mot de passe ni par Google`, async () => {
    const email = 'arrive.apres@exemple.fr';
    const { idToken } = await payerAvecLAdresseDe(email);
    await api('update', { idToken, password: 'mot-de-passe-de-paul' });
    await api('signInWithIdp', { idToken: (await api('signInWithPassword', { email, password: 'mot-de-passe-de-paul' })).idToken, ...google('g-paul', 'paul@exemple.fr') });

    let jeton;
    if (maniere === 'code') {
      await s.appeler('lienConnexion', { email, retour: 'https://app.mapapote.fr/?lien=1', code: true });
      const lu = s.boite.filter((m) => m.a === email).pop();
      const code = /\b(\d{3})[\s\u00a0\u202f]?(\d{3})\b/.exec(`${lu.sujet} ${lu.texte}`).slice(1).join('');
      jeton = (await s.appeler('connexionParCode', { email, code })).jeton;
    } else {
      if (maniere === 'lien') {
        s.boite.length = 0;
        await s.appeler('lienConnexion', { email, retour: 'https://app.mapapote.fr/?lien=1' });
      }
      const code = codeRecu(email);
      assert.ok(code, 'e-mail avec un lien de connexion');
      const entree = await api('signInWithEmailLink', { email, oobCode: code });
      jeton = (await prouver(entree.idToken, { code })).jeton;
      assert.deepStrictEqual(await prouver(entree.idToken, { code }).catch(() => ({ ok: false })), { ok: false }, 'une seule fois');
    }
    assert.ok(jeton, 'connexion neuve');
    assert.ok(!(await marques(email)).billet);
    await assert.rejects(api('signInWithPassword', { email, password: 'mot-de-passe-de-paul' }), /INVALID|PASSWORD/);
    const paul = await api('signInWithIdp', google('g-paul', 'paul@exemple.fr'));
    assert.notStrictEqual(paul.localId, (await admin.auth().getUserByEmail(email)).uid, 'son compte Google n\'ouvre plus ce compte');
  });
}
