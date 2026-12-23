// « J'ai reçu un colis » (Papote Admin, 23/12) : numéros donnés à la réception, gardés à l'installation.
const test = require('node:test');
const assert = require('node:assert');
const s = require('./simulation');
const { brancher } = require('./commun');

brancher();
const TANGUY = { uid: 'tanguy-admin', email: 'tanguy@mapapote.fr', prenom: 'Tanguy', admin: true };
const colis = (d) => s.appeler('gestionParcours', { type: 'colis', ...d }, TANGUY);
const stock = async () => (await s.db.collection('stock').get()).docs;

test('Colis : deux commandes dans un carton, rejeu sans doublon, jamais sans commande', async () => {
  await assert.rejects(s.appeler('gestionParcours', { type: 'colis', ids: ['x'] }, null), /administrateur/);
  const achat = { action: 'ajouter', prixAchat: 12000, modele: 'Blackview Tab 60 Pro', fournisseur: 'Cdiscount', aRecevoir: true };
  await s.appeler('gestionStock', { ...achat, quantite: 1, numeroFacture: 'A1' }, TANGUY);
  await s.appeler('gestionStock', { ...achat, quantite: 2, numeroFacture: 'B2' }, TANGUY);
  const ids = (await stock()).map((x) => x.id);
  const r = await colis({ ids });
  assert.deepStrictEqual(r.boites.map((b) => b.ref), ['T-001', 'T-002', 'T-003']);
  for (const x of await stock()) {
    assert.strictEqual(x.get('etat'), 'en-stock');
    assert.strictEqual(x.get('historique').length, 2);
  }
  // Réponse perdue, on retouche le bouton : mêmes numéros.
  assert.deepStrictEqual((await colis({ ids })).boites, r.boites);

  await assert.rejects(colis({ ids: [] }), /tablettes par colis/);
  // Tout ou rien : une fiche disparue, aucun numéro consommé.
  const seule = await s.db.collection('stock').add({ etat: 'commandee', ref: null, commande: null });
  await assert.rejects(colis({ ids: [seule.id, 'disparue'] }), /plus dans le stock/);
  assert.strictEqual((await seule.get()).get('etat'), 'commandee');
  await seule.update({ commande: 'CMD-1' });
  await assert.rejects(colis({ ids: [seule.id] }), /plus à recevoir/);
  assert.strictEqual((await s.lire('gestion/compteurs')).tablettes, 3);
});

test('Colis : câbles et cartes SIM « commandés » avec la facture, en stock seulement à la réception', async () => {
  const accessoire = async (nom) => (await s.db.collection('accessoires').where('nom', '==', nom).get()).docs[0];
  const avant = await s.appeler('gestionAccessoire', { action: 'ajouter', champs: { nom: 'Câble USB-C', quantite: 2 } }, TANGUY);
  const facture = (numero, quantite) => s.appeler('gestionDepense', { action: 'ajouter', memeSiDoublon: true, date: Date.now(), categorie: 'materiel', fournisseur: 'Amazon', numero,
    libelle: 'Câbles', montant: 1990, materiel: { accessoires: [{ nom: 'Câble USB-C', quantite, prixUnitaire: 199 }], cartesSim: numero === 'M1' ? { quantite: 2, operateur: 'Sosh', iccids: [], numeros: [] } : null } }, TANGUY);
  const f = await facture('M1', 10);
  let cable = await accessoire('Câble USB-C');
  assert.strictEqual(cable.id, avant.id);
  assert.strictEqual(cable.get('quantite'), 2, 'pas encore en stock');
  assert.deepStrictEqual(cable.get('attendus').map((a) => [a.quantite, a.depense]), [[10, f.id]]);
  const cartes = async () => (await s.db.collection('sims').where('depense', '==', f.id).get()).docs;
  assert.deepStrictEqual((await cartes()).map((x) => x.get('statut')), ['commandee', 'commandee']);

  // Six câbles et une carte dans le premier carton ; le même envoi rejoué ne compte pas deux fois.
  const [une, deux] = (await cartes()).map((x) => x.id);
  const attendu = cable.get('attendus')[0].cle;
  const premier = { sims: [une], accessoires: [{ id: cable.id, cle: attendu, quantite: 6 }], cle: 'colis-mixte-1' };
  assert.deepStrictEqual((await colis(premier)).boites, []);
  await colis(premier);
  cable = await accessoire('Câble USB-C');
  assert.deepStrictEqual([cable.get('quantite'), cable.get('attendus')[0].quantite], [8, 4]);
  assert.strictEqual((await s.lire(`sims/${une}`)).statut, 'stock');
  assert.strictEqual((await s.lire(`sims/${deux}`)).statut, 'commandee');
  await colis({ sims: [deux], accessoires: [{ id: cable.id, cle: attendu, quantite: 4 }], cle: 'colis-mixte-2' });
  cable = await accessoire('Câble USB-C');
  assert.deepStrictEqual([cable.get('quantite'), cable.get('attendus')], [12, []]);
  await assert.rejects(colis({ accessoires: [{ id: cable.id, cle: attendu, quantite: 4 }], cle: 'colis-mixte-3' }), /déjà reçu/);

  // Commande annulée : plus attendue, le stock ne bouge pas.
  await facture('M2', 5);
  cable = await accessoire('Câble USB-C');
  await s.appeler('gestionAccessoire', { action: 'oublier', id: cable.id, cle: cable.get('attendus')[0].cle }, TANGUY);
  cable = await accessoire('Câble USB-C');
  assert.deepStrictEqual([cable.get('quantite'), cable.get('attendus')], [12, []]);
});

test('Colis : commande absente de la liste, son mail joint sur place, puis reçue ; joint deux fois, une seule commande', async () => {
  const g = require('../gestion').regles;
  const lu = { facture: true, confirmation: true, fournisseur: 'Temu', numero: 'PO-1', montant: 24000, tva: null, date: Date.now(), categorie: 'tablettes', libelle: 'Tablettes', ligne: null,
    tablettes: { quantite: 2, modele: 'Blackview Tab 60 Pro', prixAchat: 12000, numeros: [] }, cartesSim: null, accessoires: [] };
  const mail = { contenu: Buffer.from('%PDF-1.4').toString('base64'), type: 'application/pdf', nom: 'mail.pdf' };
  await assert.rejects(g.rangerCommande({ ...lu, facture: false }, mail), /ne ressemble pas/);
  assert.deepStrictEqual(await g.rangerCommande(lu, mail), { ok: true, fait: null });
  assert.match((await g.rangerCommande(lu, mail)).fait, /déjà enregistrée/);
  const fiches = (await stock()).filter((x) => x.get('fournisseur') === 'Temu');
  assert.strictEqual(fiches.length, 2);
  assert.ok(fiches.every((x) => !x.get('ref') && x.get('depense')));
  // Une seule boîte arrivée : l'autre reste attendue.
  await colis({ ids: [fiches[0].id] });
  assert.strictEqual((await stock()).filter((x) => x.get('fournisseur') === 'Temu' && !x.get('ref')).length, 1);
});

test('Articles : combien partent, reviennent, cassent ; chaque mouvement est noté', async () => {
  const a = require('./acteurs');
  const article = async (champs) => (await s.appeler('gestionAccessoire', { action: 'ajouter', champs }, TANGUY)).id;
  const support = await article({ nom: 'Support pliable', quantite: 10, parEnvoi: 'tous', retour: true });
  const pastille = await article({ nom: 'Pastille gel', quantite: 20, parEnvoi: 'tous', parColis: 2 });
  const lire = async (id) => { const x = await s.lire(`accessoires/${id}`); return [x.quantite, (x.mouvements || []).map((m) => [m.n, m.motif])]; };
  await s.appeler('gestionAccessoire', { action: 'mouvement', id: support, n: -1, motif: 'casse' }, TANGUY);
  await assert.rejects(s.appeler('gestionAccessoire', { action: 'mouvement', id: support, n: -50, motif: 'perte' }, TANGUY), /que 9 en stock/);
  await assert.rejects(s.appeler('gestionAccessoire', { action: 'mouvement', id: support, n: -1, motif: 'x' }, TANGUY), /raison/);
  await s.appeler('gestionAccessoire', { action: 'modifier', id: pastille, champs: { quantite: 21 } }, TANGUY);
  assert.deepStrictEqual(await lire(pastille), [21, [[1, 'Recompté']]]);

  const t = await a.tablettePreparee();
  await s.db.doc('commandes/CMD-ART').set({ nom: 'Julie', formule: 'wifi', expedition: 'a-preparer' });
  const modifier = (champs) => s.appeler('gestionStock', { action: 'modifier', id: t.fiche, champs }, TANGUY);
  await s.db.doc(`stock/${t.fiche}`).update({ commande: 'CMD-ART', etat: 'preparee' });
  // Sans choix : ce que prévoient les fiches ; ici on en choisit 1 et 3.
  await assert.rejects(modifier({ etat: 'envoyee', commande: 'CMD-ART', articles: { [support]: -1 } }), /Quantité invalide/);
  await modifier({ etat: 'envoyee', commande: 'CMD-ART', articles: { [support]: 1, [pastille]: 3 } });
  assert.deepStrictEqual((await lire(support))[0], 8);
  assert.deepStrictEqual((await lire(pastille))[0], 18);
  assert.deepStrictEqual((await s.lire(`stock/${t.fiche}`)).accessoires.sort(), ['3 × Pastille gel', 'Support pliable']);
  // Panne : la nouvelle tablette part avec 1 pastille ; ce que le client garde la suit.
  const neuve = (await s.db.collection('stock').add({ ref: 'T-777', etat: 'preparee', simId: (await s.lire(`stock/${t.fiche}`)).simId || null, simTest: (await s.lire(`stock/${t.fiche}`)).simTest || null })).id;
  await s.appeler('gestionStock', { action: 'remplacer', commande: 'CMD-ART', element: 'tablette', raison: 'panne' }, TANGUY);
  await s.appeler('gestionStock', { action: 'remplacer', commande: 'CMD-ART', element: 'tablette', raison: 'panne', ancienneRecue: true, nouveau: neuve, articles: { [pastille]: 1 } }, TANGUY);
  assert.strictEqual((await lire(pastille))[0], 17);
  assert.deepStrictEqual((await s.lire(`stock/${neuve}`)).articlesPartis.map((x) => [x.nom, x.n]).sort(), [['Pastille gel', 4], ['Support pliable', 1]]);
  assert.deepStrictEqual((await s.lire(`stock/${t.fiche}`)).articlesPartis, []);
  // Retour : le support rentre, pas les pastilles.
  await s.appeler('gestionStock', { action: 'modifier', id: neuve, champs: { etat: 'revenue', articlesRevenus: { [support]: 1, [pastille]: 0 } } }, TANGUY);
  assert.deepStrictEqual(await lire(support), [9, [[-1, 'Casse'], [-1, 'Envoi'], [1, 'Retour d\'un client']]]);
  assert.strictEqual((await lire(pastille))[0], 17);
});
