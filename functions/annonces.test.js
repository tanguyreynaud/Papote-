const test = require('node:test');
const assert = require('node:assert');
const { aFaire, estPanne, lireMessage, ligneSecours, aPrevenir, TITRE_MAX, TEXTE_MAX } = require('./annonces');
const mail = require('./mail');

test('message aux familles : titre d\'une ligne, texte nettoyé, limites', () => {
  assert.deepStrictEqual(lireMessage({ titre: '  Panne\n de  Papote ', texte: ' Un.\r\n\r\n\r\n\r\nDeux. ' }), { titre: 'Panne de Papote', texte: 'Un.\n\nDeux.', sorte: null, pour: 'tous', panne: null });
  for (const d of [null, {}, { titre: 'a' }, { titre: ' ', texte: 'b' }, { titre: { x: 1 }, texte: 'b' }]) assert.throws(() => lireMessage(d), /Écrivez un titre/);
  assert.throws(() => lireMessage({ titre: 'a'.repeat(TITRE_MAX + 1), texte: 'b' }), /Titre trop long/);
  assert.throws(() => lireMessage({ titre: 'a', texte: 'b'.repeat(TEXTE_MAX + 1) }), /Message trop long/);
});

test('message aux familles : ce qui est en panne et qui le voit, rien d\'inventé ; le SOS selon la formule', () => {
  const lu = (d) => { const m = lireMessage({ titre: 'a', texte: 'b', ...d }); return [m.sorte, m.pour]; };
  assert.deepStrictEqual(lu({ sorte: 'video', pour: 'responsables' }), ['video', 'responsables']);
  assert.deepStrictEqual(lu({ sorte: 'constructor', pour: 'personne' }), [null, 'tous']);
  assert.match(ligneSecours('tout', false), /SOS ne sont pas touchés/);
  assert.match(ligneSecours('tout', true), /SOS ne marche pas/);
  assert.match(ligneSecours('video', true), /peut ne pas marcher/);
  assert.strictEqual(ligneSecours(null, true), '');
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

test('panne affichée : « c\'est réparé ? », en jours de Paris ; rien pour un autre message ou un message parti', () => {
  const le = Date.parse('2026-12-31T22:30:00Z'); // 23 h 30 à Paris
  const m = { titre: 'Appels vidéo en panne', sorte: 'video', pour: 'tous', le, jusqua: le + 9e9 };
  assert.deepStrictEqual(aFaire(m, le + 60e3), { titre: '« Appels vidéo en panne » : c\'est réparé ?', qui: 'Les familles', depuis: 'depuis aujourd\'hui' });
  assert.strictEqual(aFaire(m, le + 3600e3).depuis, 'depuis hier');
  assert.strictEqual(aFaire({ ...m, pour: 'responsables' }, le + 25 * 3600e3).depuis, 'depuis 2 jours');
  assert.strictEqual(aFaire(m, m.jusqua), null);
  assert.strictEqual(aFaire(null), null);
  // Le choix de l'admin passe avant les mots ; une panne corrigée garde son début.
  assert.deepStrictEqual([estPanne({ titre: 'Papote ne marche pas', panne: true }), estPanne({ ...m, panne: false })], [true, false]);
  assert.strictEqual(aFaire({ ...m, depuisLe: le - 72 * 3600e3 }, le).depuis, 'depuis 3 jours');
  assert.deepStrictEqual(['Panne de Papote', 'Panne réparée', 'Papote remarche', 'Bonne année'].map((titre) => estPanne({ titre, sorte: null })), [true, false, false, false]);
  const r = mail.rappelPanne(aFaire({ ...m, titre: 'Panne <b>' }, le + 3600e3));
  assert.ok(r.html.includes('Panne &lt;b&gt;') && r.html.includes('#clients/prevenir') && r.html.includes('depuis hier'));
});
