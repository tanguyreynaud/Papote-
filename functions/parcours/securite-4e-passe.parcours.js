// 4e passe de sécurité (01/01) : les façons d'entrer d'un compte à l'adresse pas encore vérifiée, quand sa vraie personne
// arrive. Vrais jetons de l'émulateur, comme un téléphone.

const test = require('node:test');
const assert = require('node:assert');
const admin = require('firebase-admin');
const s = require('./simulation');
const { brancher } = require('./commun');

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

for (const maniere of ['code', 'lien']) {
  test(`adresse prouvée (${maniere}) : seule la vraie personne entre ensuite dans ce compte`, async () => {
    const email = `julie.${maniere}@exemple.fr`;
    const avant = await api('signUp', { email, password: 'mot-de-passe-de-paul' });
    await api('signInWithIdp', { idToken: avant.idToken, ...google('g-paul', 'paul@exemple.fr') });
    assert.strictEqual((await api('signInWithIdp', google('g-paul', 'paul@exemple.fr'))).localId, avant.localId, 'départ : relié');

    await s.appeler('lienConnexion', { email, retour: 'https://app.mapapote.fr/?lien=1', ...(maniere === 'code' ? { code: true } : {}) });
    const lu = s.boite.filter((m) => m.a === email).pop();
    let uid;
    if (maniere === 'code') {
      const code = /\b(\d{3})[\s\u00a0\u202f]?(\d{3})\b/.exec(`${lu.sujet} ${lu.texte}`).slice(1).join('');
      uid = (await api('signInWithCustomToken', { token: (await s.appeler('connexionParCode', { email, code })).jeton }));
    } else {
      uid = await api('signInWithEmailLink', { email, oobCode: /oobCode=([\w-]+)/.exec(`${lu.texte} ${lu.html || ''}`)[1] });
    }
    assert.ok(uid.idToken, 'Julie entre');
    const compte = await admin.auth().getUserByEmail(email);
    assert.strictEqual(compte.emailVerified, true);
    await assert.rejects(api('signInWithPassword', { email, password: 'mot-de-passe-de-paul' }), /INVALID|PASSWORD/);
    const paul = await api('signInWithIdp', google('g-paul', 'paul@exemple.fr'));
    assert.notStrictEqual(paul.localId, compte.uid, 'Paul n\'entre plus dans ce compte');
  });
}
