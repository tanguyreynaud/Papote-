const test = require('node:test');
const assert = require('node:assert');
const { TEXTE_ESSAI, voixEssai, texteAnniversaire, texteBonjour, sansEmojis, nomVoix, cheminFichier, texteDe, texteAnnonce, motParDefaut, MOTS, VOIX, MAX } = require('./voix');

test('voix selon le genre du proche : Orus pour un homme, Kore sinon', () => {
  assert.strictEqual(nomVoix('homme'), VOIX.homme);
  assert.strictEqual(nomVoix('femme'), VOIX.femme);
  assert.strictEqual(nomVoix(''), VOIX.femme);
  assert.strictEqual(nomVoix(undefined), VOIX.femme);
});

test('un même texte avec la même voix retombe sur le même fichier (payé une fois)', () => {
  const a = cheminFichier('f1', VOIX.femme, 'Gros bisous');
  assert.strictEqual(a, cheminFichier('f1', VOIX.femme, 'Gros bisous'));
  assert.notStrictEqual(a, cheminFichier('f1', VOIX.homme, 'Gros bisous'));
  assert.notStrictEqual(a, cheminFichier('f1', VOIX.femme, 'Gros bisous !'));
  assert.match(a, /^families\/f1\/voix\/[0-9a-f]{40}\.mp3$/);
});

test('texte lu : nettoyé, vide si absent, coupé à la longueur maximale', () => {
  assert.strictEqual(texteDe({ text: '  Coucou  ' }, 'text'), 'Coucou');
  assert.strictEqual(texteDe({}, 'text'), '');
  assert.strictEqual(texteDe({ text: 42 }, 'text'), '');
  assert.strictEqual(texteDe({ title: 'x'.repeat(500) }, 'title').length, MAX);
});

test('annonce « Prénom vous écrit : » : même texte pour tous les messages d’un proche (un seul fichier)', () => {
  assert.strictEqual(texteAnnonce('Julie'), 'Julie vous écrit :');
  assert.strictEqual(texteAnnonce('  Julie '), 'Julie vous écrit :');
  assert.strictEqual(texteAnnonce(''), '');
  assert.strictEqual(texteAnnonce(undefined), '');
  assert.strictEqual(cheminFichier('f1', VOIX.femme, texteAnnonce('Julie')), cheminFichier('f1', VOIX.femme, texteAnnonce('Julie')));
});

test('annonce de prénom : dossier commun, le même fichier pour deux familles', () => {
  const a = cheminFichier(null, VOIX.femme, texteAnnonce('Julie'));
  assert.ok(a.startsWith('voix-annonces/'));
  assert.ok(!a.includes('families/'));
  assert.notStrictEqual(a, cheminFichier(null, VOIX.homme, texteAnnonce('Julie')));
});

test('photo sans légende : même petit mot que la tablette (motParDefaut de tablette.js)', () => {
  // Valeurs calculées avec la fonction de android/app/src/main/assets/tablette.js (2.99.63).
  assert.strictEqual(motParDefaut('a8Kq3xZp0LmN2vB7cD1e'), 'Plein de bisous !');
  assert.strictEqual(motParDefaut('Zz9yX8wV7uT6sR5qP4oN'), 'Gros bisous !');
  assert.strictEqual(motParDefaut('0000000000000000000a'), 'Bonne journée !');
  assert.strictEqual(MOTS.length, 7);
  assert.ok(cheminFichier(null, VOIX.homme, MOTS[4]).startsWith('voix-annonces/'));
});

test('la voix ne lit pas les emojis, le reste du texte est gardé', () => {
  assert.strictEqual(sansEmojis('Bisous ❤️ à demain 👋'), 'Bisous à demain');
  assert.strictEqual(sansEmojis('Bravo 🎉🎉 !'), 'Bravo !');
  assert.strictEqual(sansEmojis('La famille 👨‍👩‍👧 et 👍🏽 ok'), 'La famille et ok');
  assert.strictEqual(sansEmojis('🇫🇷 Allez'), 'Allez');
  assert.strictEqual(sansEmojis('Été, 15 €, « œuf » #2 1️⃣'), 'Été, 15 €, « œuf » #2 1');
  assert.strictEqual(texteDe({ text: '❤️😘' }, 'text'), '');
  assert.strictEqual(texteDe({ text: 'Coucou 😘' }, 'text'), 'Coucou');
  assert.strictEqual(texteDe({ text: '𝒜'.repeat(300) }, 'text'), '𝒜'.repeat(MAX));
});

test('« Bonjour » de la tablette : exactement la phrase de bienvenue.js (sinon la tablette garde la voix d\'Android)', () => {
  assert.strictEqual(texteBonjour('Emma'), 'Bonjour Emma. Votre famille vous souhaite la bienvenue.');
  assert.strictEqual(texteBonjour('  Emma '), 'Bonjour Emma. Votre famille vous souhaite la bienvenue.');
  assert.strictEqual(texteBonjour('Votre proche'), 'Bienvenue sur Papote. Votre famille vous souhaite la bienvenue.');
  assert.strictEqual(texteBonjour(''), 'Bienvenue sur Papote. Votre famille vous souhaite la bienvenue.');
  assert.strictEqual(texteBonjour(undefined), 'Bienvenue sur Papote. Votre famille vous souhaite la bienvenue.');
});

test('essai du son (« Écouter ») : exactement la phrase d\'EssaiSon.java, créée une seule fois par famille', async () => {
  assert.strictEqual(TEXTE_ESSAI, "Bonjour, vous m'entendez bien ?");
  // Déjà sur la famille : ni synthèse ni écriture (un ref qui casserait à la moindre écriture).
  const ref = { update: () => { throw new Error('écriture inattendue'); } };
  assert.strictEqual(await voixEssai(ref, { voixEssai: { url: 'https://x/essai.mp3', texte: TEXTE_ESSAI } }), 'déjà fait');
});

test('carte d\'anniversaire : exactement la phrase de tablette.js (« de Léo », « d\'Anne »)', () => {
  assert.strictEqual(texteAnniversaire('Léo'), "Aujourd'hui, c'est l'anniversaire de Léo !");
  assert.strictEqual(texteAnniversaire(' Anne '), "Aujourd'hui, c'est l'anniversaire d'Anne !");
  assert.strictEqual(texteAnniversaire('Hugo'), "Aujourd'hui, c'est l'anniversaire d'Hugo !");
  assert.strictEqual(texteAnniversaire(''), '');
});
