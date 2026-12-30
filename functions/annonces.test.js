const test = require('node:test');
const assert = require('node:assert');
const { lireMessage, aPrevenir, TITRE_MAX, TEXTE_MAX } = require('./annonces');
const mail = require('./mail');

test('message aux familles : titre d\'une ligne, texte nettoyé, limites', () => {
  assert.deepStrictEqual(lireMessage({ titre: '  Panne\n de  Papote ', texte: ' Un.\r\n\r\n\r\n\r\nDeux. ' }), { titre: 'Panne de Papote', texte: 'Un.\n\nDeux.' });
  for (const d of [null, {}, { titre: 'a' }, { titre: ' ', texte: 'b' }, { titre: { x: 1 }, texte: 'b' }]) assert.throws(() => lireMessage(d), /Écrivez un titre/);
  assert.throws(() => lireMessage({ titre: 'a'.repeat(TITRE_MAX + 1), texte: 'b' }), /Titre trop long/);
  assert.throws(() => lireMessage({ titre: 'a', texte: 'b'.repeat(TEXTE_MAX + 1) }), /Message trop long/);
});

test('message aux familles : abonnement en cours, jamais un décès, un retour ou une hospitalisation', () => {
  const actif = { abonnement: { statut: 'actif' } };
  assert.ok(aPrevenir(actif, false, 100));
  assert.ok(aPrevenir({ abonnement: { statut: 'offert' }, fin: { etat: 'panne' } }, false, 100));
  assert.ok(aPrevenir({ ...actif, fin: { etat: 'hospitalisation', jusqua: 50 } }, false, 100));
  assert.ok(!aPrevenir(actif, true, 100));
  for (const etat of ['deces', 'retour']) assert.ok(!aPrevenir({ ...actif, fin: { etat } }, false, 100), etat);
  assert.ok(!aPrevenir({ ...actif, fin: { etat: 'hospitalisation', jusqua: 200 } }, false, 100));
  for (const statut of ['resilie', 'suspendu', 'aucun']) assert.ok(!aPrevenir({ abonnement: { statut } }, false, 100), statut);
});

test('message aux familles : texte échappé, flux d\'annonces de Postmark, pas de lien de désinscription à nous', () => {
  const m = mail.messageFamilles({ titre: 'Panne <b>', texte: 'Un & deux\nsuite\n\n<script>', prenom: 'Julie' });
  assert.strictEqual(m.subject, 'Panne <b>');
  assert.ok(m.html.includes('Un &amp; deux<br>suite') && m.html.includes('&lt;script&gt;') && !m.html.includes('<script>'));
  assert.ok(m.html.includes('Bonjour Julie,') && !/[Dd]ésinscri/.test(m.html));
  const r = mail.reglagesEnvoi('smtp.postmarkapp.com:587', 'jeton', 'contact@mapapote.fr', m);
  assert.strictEqual(r.hote, 'smtp-broadcasts.postmarkapp.com');
  assert.strictEqual(r.contenu.headers['X-PM-Message-Stream'], 'broadcast');
  assert.ok(!('aTous' in r.contenu));
});
