// La société qui vend et édite Papote (Papote Famille, SAS) est la même partout : mentions légales, politique de
// confidentialité, CGV, e-mails formels (mail.js). Plus aucune trace de l'ancienne entreprise individuelle.
// Le numéro SIREN n'existe qu'au Kbis : d'ici là, un blanc « [SIREN à compléter] » ; le DERNIER test reste rouge tant
// qu'il en traîne un, pour que le site ne soit jamais publié avec. Le remplir : node outils/siren/remplir-siren.js <SIREN>.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const racine = path.join(__dirname, '..');
const FICHIERS = ['vitrine/mentions.html', 'vitrine/confidentialite.html', 'vitrine/cgv.html', 'functions/mail.js'];
const lire = (f) => fs.readFileSync(path.join(racine, f), 'utf8').replace(/&nbsp;| | /g, ' ');

test('identité légale : Papote Famille, SAS au capital de 1 000 €, 111 avenue Thiers, partout', () => {
  for (const f of FICHIERS) {
    const t = lire(f);
    assert.match(t, /Papote Famille/, `${f} : « Papote Famille » manque`);
    assert.match(t, /1 000 €/, `${f} : le capital (1 000 €) manque`);
    assert.match(t, /111 avenue Thiers, 69006 Lyon/, `${f} : l'adresse du siège manque`);
    assert.match(t, /RCS (de )?Lyon|registre du commerce et des sociétés de Lyon/, `${f} : l'immatriculation au RCS de Lyon manque`);
  }
});

test("plus aucune trace de l'ancienne entreprise individuelle", () => {
  for (const f of [...FICHIERS, 'functions/support-connaissances.md', 'vitrine/accueil.html']) {
    const t = lire(f);
    assert.doesNotMatch(t, /entrepreneur individuel|882 ?988 ?942|nom commercial de Tanguy Reynaud/, f);
  }
});

test('SIREN rempli (Kbis reçu) : sinon, ne pas publier le site', () => {
  const restes = FICHIERS.filter((f) => lire(f).includes('[SIREN à compléter]'));
  assert.deepStrictEqual(restes, [], 'Blanc « [SIREN à compléter] » encore présent. Le jour du Kbis : node outils/siren/remplir-siren.js <SIREN>');
});

// Médiateur de la consommation (adhésion CM2C du 21/12/2026, valable jusqu'au 21/12/2029) : obligatoire sur le site,
// dans les CGV et « par tout autre moyen approprié » (art. L616-1 du Code de la consommation) : lien « Médiation » du pied de
// page ; la commande renvoie aux CGV, acceptées sur la page de paiement.
test('médiateur de la consommation : CM2C indiqué partout, plus de « en cours de désignation »', () => {
  for (const f of ['vitrine/cgv.html', 'vitrine/mentions.html']) {
    const t = lire(f);
    assert.match(t, /CM2C/, `${f} : CM2C manque`);
    assert.match(t, /49 rue de Ponthieu, 75008 Paris/, `${f} : l'adresse de CM2C manque`);
    assert.match(t, /cm2c\.net\/declarer-un-litige\.php/, `${f} : le lien de déclaration du litige manque`);
  }
  assert.match(lire('vitrine/accueil.html'), /href="mentions\.html#mediation"/, 'accueil.html : le lien « Médiation » du pied de page manque');
  assert.match(lire('vitrine/cgv.html'), /id="mediation"/, 'cgv.html : l\'ancre #mediation manque');
  for (const f of ['vitrine/cgv.html', 'vitrine/mentions.html', 'functions/support-connaissances.md']) {
    assert.doesNotMatch(lire(f), /en cours de désignation/, f);
  }
});

// Hébergeur (25/12/2026) : pour un client en France, le contrat Firebase (Hosting compris) et les factures sont au nom de
// Google Cloud France, pas de Google LLC (cloud.google.com/terms/google-entity). Nom, adresse et téléphone obligatoires (LCEN).
test('hébergeur des mentions légales : Google Cloud France, avec adresse et téléphone', () => {
  const t = lire('vitrine/mentions.html');
  assert.match(t, /Google Cloud France SARL, 8 rue de Londres, 75009 Paris/);
  assert.match(t, /hébergés par[^<]*téléphone 01 42 68 53 00/);
  assert.doesNotMatch(t, /Google LLC/);
});
