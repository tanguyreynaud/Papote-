// Page d'accueil (Tanguy, 17/11 : « les boutons Commander et Être prévenu doivent apparaître en même temps que le
// reste ») : la fonction accueil écrit l'état du stock dans la page, gardée 10 minutes (Tanguy, 20/11).

const test = require('node:test');
const assert = require('node:assert');
const s = require('./simulation');
const a = require('./acteurs');
const { brancher, mailsA } = require('./commun');

brancher();

test('accueil : plus de tablette → la page arrive déjà en « complet » ; une tablette au stock → « ok »', async () => {
  const vide = await s.requete('accueil');
  assert.strictEqual(vide.statut, 200);
  assert.match(vide.texte, /<html lang="fr" data-stock="complet">/);
  assert.strictEqual(vide.entetes['cache-control'], 'public, max-age=600, s-maxage=600', 'gardée 10 minutes');
  await a.tablettePreparee();
  const plein = await s.requete('accueil');
  assert.match(plein.texte, /<html lang="fr" data-stock="ok">/);
  assert.strictEqual((await s.requete('stockDisponible')).json.disponible, true, 'la page et /api/stock disent la même chose');
});

test('tablette ajoutée au stock : pas vendue par le site tant qu\'elle n\'est pas mise en vente (Tanguy, 25/11)', async () => {
  await s.appeler('gestionStock', { action: 'ajouter', quantite: 1, prixAchat: 12000, modele: 'Blackview Tab 60 Pro', fournisseur: 'Cdiscount' }, a.TANGUY);
  const fiche = (await s.db.collection('stock').where('enVente', '==', false).get()).docs[0];
  assert.ok(fiche, 'la fiche naît « pas en vente »');
  assert.strictEqual((await s.requete('stockDisponible')).json.disponible, false, 'le site ne la compte pas');
  const modifier = (champs) => s.appeler('gestionStock', { action: 'modifier', id: fiche.id, champs }, a.TANGUY);
  await modifier({ enVente: true });
  assert.strictEqual((await s.lire(`stock/${fiche.id}`)).historique.at(-1).motif, 'mise en vente');
  assert.strictEqual((await s.requete('stockDisponible')).json.disponible, true, 'mise en vente : le site la vend');
  await modifier({ enVente: false });
  assert.strictEqual((await s.requete('stockDisponible')).json.disponible, false, 'retirée de la vente');
  await modifier({ etat: 'a-reparer' });
  await assert.rejects(modifier({ enVente: true }), /en stock ou préparée/);
});

// Bascule Stripe en clé réelle (document du 07/12) : tant que COMMANDES_OUVERTES n'est pas à « oui », personne ne paie,
// et le site le dit calmement (« Les commandes ouvrent très bientôt », Être prévenu) au lieu de laisser remplir une
// commande refusée puis de renvoyer à l'accueil sans un mot.
test('clé Stripe réelle, commandes pas encore ouvertes : « bientôt » partout, aucun paiement possible', async () => {
  await a.tablettePreparee();
  const avant = process.env.STRIPE_SECRET;
  process.env.STRIPE_SECRET = 'CLE_LIVE_FACTICE';
  process.env.COMMANDES_OUVERTES = 'non';
  try {
    const page = await s.requete('accueil');
    assert.match(page.texte, /<html lang="fr" data-stock="bientot">/);
    assert.deepStrictEqual((await s.requete('stockDisponible')).json, { disponible: false, ouvert: false, precommande: false, attenteLongue: false });
    const r = await s.requete('commander', { query: { formule: 'sim', tablette: 'incluse', ...a.RELAIS, email: 'presse@exemple.fr' } });
    assert.strictEqual(r.statut, 303);
    assert.strictEqual(r.redirection, 'https://mapapote.fr/?bientot=1#prevenir');
    // Même notre code d'essai n'ouvre rien avec la clé réelle.
    assert.strictEqual((await s.requete('stockDisponible', { query: { essai: 'code-des-essais' } })).json.ouvert, false);
    assert.strictEqual((await s.requete('commander', { query: { essai: 'code-des-essais', ...a.RELAIS, email: 'presse@exemple.fr' } })).redirection, 'https://mapapote.fr/?bientot=1#prevenir');
    assert.strictEqual(s.stripe.etat.sessions.size, 0, 'aucune page de paiement');
    assert.strictEqual((await s.db.collection('reservations').get()).size, 0, 'aucune tablette mise de côté');
    const paul = await s.compte('Paul', 'paul@exemple.fr');
    // L'appli refuse aussi, avant même de regarder la famille.
    await assert.rejects(s.appeler('creerPaiement', { fid: 'famille-de-paul' }, paul), /ouvrent très bientôt/);
  } finally {
    process.env.STRIPE_SECRET = avant;
    process.env.COMMANDES_OUVERTES = 'oui';
  }
  assert.strictEqual((await s.requete('stockDisponible')).json.ouvert, true);
});

// Site public avant l'ouverture des ventes (Tanguy, 28/12) : en clé de test, un visiteur ne peut plus passer de fausse
// commande ; nos essais, eux, passent avec un code connu de Papote seul (30/12 ; avant, « ?essai=1 », que tout le monde pouvait écrire).
test('clé Stripe de test, commandes fermées : le visiteur voit « bientôt », même avec « ?essai=1 » ; notre code commande encore', async () => {
  await a.tablettePreparee();
  process.env.COMMANDES_OUVERTES = 'non';
  try {
    assert.match((await s.requete('accueil')).texte, /data-stock="bientot"/);
    assert.strictEqual((await s.requete('stockDisponible')).json.ouvert, false);
    const query = { formule: 'sim', tablette: 'incluse', ...a.RELAIS, email: 'visiteur@exemple.fr' };
    const avant = s.stripe.etat.sessions.size;
    assert.strictEqual((await s.requete('commander', { query })).redirection, 'https://mapapote.fr/?bientot=1#prevenir');
    assert.strictEqual(s.stripe.etat.sessions.size, avant, 'aucune page de paiement');
    for (const essai of ['1', 'oui', '', ['code-des-essais', '1']]) {
      assert.strictEqual((await s.requete('stockDisponible', { query: { essai } })).json.ouvert, false, `essai=${essai}`);
      assert.strictEqual((await s.requete('commander', { query: { ...query, essai } })).redirection, 'https://mapapote.fr/?bientot=1#prevenir');
    }
    assert.strictEqual(s.stripe.etat.sessions.size, avant, 'toujours aucune page de paiement');
    assert.strictEqual((await s.requete('stockDisponible', { query: { essai: 'code-des-essais' } })).json.ouvert, true);
    const r = await s.requete('commander', { query: { ...query, essai: 'code-des-essais' } });
    assert.strictEqual(r.statut, 303);
    assert.strictEqual(s.stripe.etat.sessions.size, avant + 1, `page de paiement d'essai (${r.redirection})`);
  } finally {
    process.env.COMMANDES_OUVERTES = 'oui';
  }
});

// Le bouton « Prévenir la liste d'attente » ne regardait que le stock (29/12) : avec une tablette en vente mais des commandes
// fermées, chacun aurait reçu « Vous pouvez commander dès maintenant » sans pouvoir le faire, et plus rien à l'ouverture.
test('commandes fermées : la liste d\'attente n\'est pas prévenue, même avec une tablette en vente', async () => {
  await a.tablettePreparee();
  await s.requete('listeAttente', { corps: { email: 'tot@exemple.fr', accord: false } });
  await s.calme();
  const prevenus = () => mailsA('tot@exemple.fr').filter((m) => /est disponible/.test(m)).length;
  process.env.COMMANDES_OUVERTES = 'non';
  try {
    await assert.rejects(s.appeler('lancementListeAttente', {}, a.TANGUY), /pas encore ouvertes/);
    assert.strictEqual(prevenus(), 0);
  } finally {
    process.env.COMMANDES_OUVERTES = 'oui';
  }
  await s.appeler('lancementListeAttente', {}, a.TANGUY);
  assert.strictEqual(prevenus(), 1);
});
