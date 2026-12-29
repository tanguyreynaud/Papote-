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

test('Chargeur et câble de la boîte : en stock avec chaque tablette, une seule fois ; perdus, remplacés, colis perdu comptés', async () => {
  const a = require('./acteurs');
  const lire = (id) => s.lire(`accessoires/${id}`);
  const n = async (id) => { const x = await lire(id); return x ? [x.quantite, x.jetes || 0] : [0, 0]; };
  const avant = { chargeur: await n('chargeur'), cable: await n('cable') };
  const boites = [];
  for (let i = 0; i < 2; i++) boites.push((await s.db.collection('stock').add({ etat: 'commandee', modele: 'Tab', creeLe: new Date() })).id);
  await colis({ ids: boites, boites: { chargeur: 2, cable: 1 } });
  await colis({ ids: boites, boites: { chargeur: 2, cable: 1 } }); // renvoyé après une coupure
  assert.deepStrictEqual([await n('chargeur'), await n('cable')], [[avant.chargeur[0] + 2, 0], [avant.cable[0] + 1, 0]]);
  const fiche = await lire('chargeur');
  assert.deepStrictEqual([fiche.nom, fiche.parEnvoi, fiche.retour, fiche.gratuit], ['Chargeur', 'tous', true, true]);

  const t = await a.tablettePreparee();
  const feuillet = (await s.appeler('gestionAccessoire', { action: 'ajouter', champs: { nom: 'Feuillet', quantite: 5, parEnvoi: 'option' } }, TANGUY)).id;
  await s.db.doc('commandes/CMD-LIEU').set({ nom: 'Julie', formule: 'wifi', expedition: 'a-preparer' });
  await s.db.doc(`stock/${t.fiche}`).update({ commande: 'CMD-LIEU', etat: 'preparee' });
  const modifier = (champs) => s.appeler('gestionStock', { action: 'modifier', id: t.fiche, champs }, TANGUY);
  const partis = async () => Object.fromEntries((await s.lire(`stock/${t.fiche}`)).articlesPartis.map((x) => [x.id, x.n]));
  // En option : ne part pas tout seul.
  await modifier({ etat: 'envoyee', commande: 'CMD-LIEU' });
  assert.strictEqual((await partis())[feuillet], undefined);
  assert.strictEqual((await partis()).chargeur, 1);
  const depart = await n('chargeur');
  // Chargeur cassé chez le client : un autre part, l'ancien est jeté, le client en a toujours un.
  await s.appeler('gestionStock', { action: 'remplacer', commande: 'CMD-LIEU', element: 'accessoire', nouveau: 'chargeur' }, TANGUY);
  assert.deepStrictEqual([await n('chargeur'), (await partis()).chargeur], [[depart[0] - 1, depart[1] + 1], 1]);
  // Feuillet qu'il n'avait pas : il suit la tablette, rien de jeté.
  await s.appeler('gestionStock', { action: 'remplacer', commande: 'CMD-LIEU', element: 'accessoire', nouveau: feuillet }, TANGUY);
  assert.deepStrictEqual([(await partis())[feuillet], await n(feuillet)], [1, [4, 0]]);
  // Retour : le chargeur revient, pas le câble ; le feuillet n'est pas réutilisable, donc pas compté perdu.
  const cable = await n('cable');
  await modifier({ etat: 'revenue', articlesRevenus: { chargeur: 1 } });
  assert.deepStrictEqual([await n('chargeur'), await n('cable'), await n(feuillet)], [[depart[0], depart[1] + 1], [cable[0], cable[1] + 1], [4, 0]]);
  assert.deepStrictEqual(await partis(), {});
  assert.strictEqual((await lire('cable')).mouvements.at(-1).perdus, 1);
});

test('Verre trempé : reste collé sur sa tablette au retour, et ne sort pas une 2e fois avec elle (29/12)', async () => {
  const a = require('./acteurs');
  const verre = (await s.appeler('gestionAccessoire', { action: 'ajouter', champs: { nom: 'Verre trempé', quantite: 3, parEnvoi: 'tous', colle: true, retour: true } }, TANGUY)).id;
  assert.deepStrictEqual([(await s.lire(`accessoires/${verre}`)).colle, (await s.lire(`accessoires/${verre}`)).retour], [true, false]);
  const n = async () => (await s.lire(`accessoires/${verre}`)).quantite;
  const t = await a.tablettePreparee();
  const modifier = (champs) => s.appeler('gestionStock', { action: 'modifier', id: t.fiche, champs }, TANGUY);
  const fiche = () => s.lire(`stock/${t.fiche}`);
  const partir = async (code) => {
    await s.db.doc(`commandes/${code}`).set({ nom: 'Julie', formule: 'wifi', expedition: 'a-preparer' });
    await s.db.doc(`stock/${t.fiche}`).update({ commande: code, etat: 'preparee' });
    await modifier({ etat: 'envoyee', commande: code });
  };
  await partir('CMD-VERRE1');
  assert.strictEqual(await n(), 2);
  await modifier({ etat: 'revenue' });
  assert.deepStrictEqual([await n(), (await fiche()).poses], [2, { [verre]: { nom: 'Verre trempé', n: 1 } }]);
  await partir('CMD-VERRE2');
  assert.strictEqual(await n(), 2, 'déjà collé : rien ne sort du stock');
  assert.deepStrictEqual([(await fiche()).articlesPartis.find((x) => x.id === verre).n, (await fiche()).poses], [1, undefined]);
  // Abîmé : un neuf est choisi, il sort du stock.
  await modifier({ etat: 'revenue' });
  await s.db.doc('commandes/CMD-VERRE3').set({ nom: 'Julie', formule: 'wifi', expedition: 'a-preparer' });
  await s.db.doc(`stock/${t.fiche}`).update({ commande: 'CMD-VERRE3', etat: 'preparee' });
  await modifier({ etat: 'envoyee', commande: 'CMD-VERRE3', articles: { [verre]: 1 } });
  assert.deepStrictEqual([await n(), (await fiche()).articlesPartis], [1, [{ id: verre, nom: 'Verre trempé', n: 1 }]]);
  // En panne : son verre reste collé dessus, la remplaçante part avec le sien.
  const f = await fiche();
  const neuve = (await s.db.collection('stock').add({ ref: 'T-778', etat: 'preparee', simId: f.simId || null, simTest: f.simTest || null })).id;
  await s.appeler('gestionStock', { action: 'remplacer', commande: 'CMD-VERRE3', element: 'tablette', raison: 'panne' }, TANGUY);
  await s.appeler('gestionStock', { action: 'remplacer', commande: 'CMD-VERRE3', element: 'tablette', raison: 'panne', ancienneRecue: true, nouveau: neuve, articles: { [verre]: 1 } }, TANGUY);
  assert.deepStrictEqual([await n(), (await s.lire(`stock/${neuve}`)).articlesPartis.find((x) => x.id === verre).n, (await fiche()).poses], [0, 1, { [verre]: { nom: 'Verre trempé', n: 1 } }]);
  await s.db.doc(`accessoires/${verre}`).delete();
});

test('Articles d\'avant le 29/12 remis à la pièce une seule fois ; matériel de bureau jamais dans un colis', async () => {
  const { rangerArticles } = require('../gestion');
  const piles = s.db.doc('accessoires/XXL3es1naKm8fTMT3HfR');
  const cable = s.db.doc('accessoires/pdz0s6gPoBeKPPYCw0nG');
  await s.db.doc('gestion/articlesRanges').delete();
  await piles.set({ nom: 'Piles Duracell LR03 AAA x12', quantite: 1, prixAchat: 993, parEnvoi: '' });
  await cable.set({ nom: 'Déjà renommé', quantite: 5, prixAchat: 127, parEnvoi: '' });
  await rangerArticles();
  await rangerArticles();
  assert.deepStrictEqual([(await piles.get()).get('nom'), (await piles.get()).get('quantite'), (await piles.get()).get('prixAchat'), (await piles.get()).get('rayon')], ['Pile AAA', 12, 83, 'bureau']);
  assert.strictEqual((await cable.get()).get('nom'), 'Déjà renommé');
  const souris = (await s.appeler('gestionAccessoire', { action: 'ajouter', champs: { nom: 'Souris', quantite: 1, parEnvoi: 'tous', rayon: 'bureau' } }, TANGUY)).id;
  assert.strictEqual((await s.lire(`accessoires/${souris}`)).parEnvoi, '');
  for (const id of [piles.id, cable.id, souris]) await s.db.doc(`accessoires/${id}`).delete();
});

test('Inventaire : corrige les écarts, note ce qui est introuvable, ne se fait pas deux fois', async () => {
  const id = (await s.appeler('gestionAccessoire', { action: 'ajouter', champs: { nom: 'Sachet zip', quantite: 10, prixAchat: 20 } }, TANGUY)).id;
  // Racheter en un clic (Tanguy, 28/12) : seule une adresse https est gardée ; vide = lien retiré.
  const lien = (v) => s.appeler('gestionAccessoire', { action: 'modifier', id, champs: { lien: v } }, TANGUY);
  await lien('https://exemple.fr/sachets?ref=1');
  for (const mauvais of ['javascript:alert(1)', 'http://exemple.fr', 'sachets']) await assert.rejects(lien(mauvais), /https/);
  assert.strictEqual((await s.lire(`accessoires/${id}`)).lien, 'https://exemple.fr/sachets?ref=1');
  await lien('');
  assert.strictEqual((await s.lire(`accessoires/${id}`)).lien, '');
  await s.appeler('gestionReglages', { lienTablette: 'https://exemple.fr/tablette' }, TANGUY);
  await assert.rejects(s.appeler('gestionReglages', { lienSim: 'javascript:alert(1)' }, TANGUY), /https/);
  const tous = (await s.db.collection('accessoires').get()).docs;
  const articles = Object.fromEntries(tous.map((x) => [x.id, { n: x.get('quantite') || 0, attendu: x.get('quantite') || 0 }]));
  const vue = (await s.db.collection('stock').add({ ref: 'T-801', etat: 'en-stock', prixAchat: 9000 })).id;
  const absente = (await s.db.collection('stock').add({ ref: 'T-802', etat: 'en-stock', prixAchat: 9000 })).id;
  await s.db.collection('stock').add({ etat: 'commandee', prixAchat: 9000 });
  const faire = (plus) => s.appeler('gestionAccessoire', { action: 'inventaire', cle: 'inv-1', tablettes: [vue], sims: [], articles, ...plus }, TANGUY);
  await assert.rejects(faire({ articles: {} }), /pas compté/);
  await assert.rejects(faire({ articles: { ...articles, [id]: { n: 8, attendu: 9 } } }), /a changé/);
  await faire({ articles: { ...articles, [id]: { n: 8, attendu: 10 } } });
  await faire({ articles: { ...articles, [id]: { n: 8, attendu: 10 } } });
  const fiche = await s.lire(`accessoires/${id}`);
  assert.deepStrictEqual([fiche.quantite, fiche.mouvements.map((m) => [m.n, m.motif])], [8, [[-2, 'Inventaire']]]);
  const i = (await s.appeler('gestionDonnees', {}, TANGUY)).inventaires;
  assert.strictEqual(i.length, 1);
  assert.deepStrictEqual(i[0].articles.find((a) => a.id === id), { id, nom: 'Sachet zip', attendu: 10, compte: 8, prix: 20 });
  assert.deepStrictEqual([vue, absente].map((x) => i[0].tablettes.find((t) => t.id === x).la), [true, false]);
  assert.ok(!i[0].tablettes.some((t) => t.etat.startsWith('Commandée')));
});

test('Commande pas arrivée ou abîmée : signalée, puis remboursée, plus rien n\'est attendu', async () => {
  const achat = (await s.db.collection('depenses').add({ fournisseur: 'Cdiscount', numero: 'PB-1', montant: 9000, date: new Date() })).id;
  for (let i = 0; i < 2; i++) await s.db.collection('stock').add({ etat: 'commandee', depense: achat });
  const cable = (await s.db.collection('accessoires').add({ nom: 'Câble PB', quantite: 3, attendus: [{ cle: 'x', depense: achat, quantite: 5, le: 1 }] })).id;
  const envoyer = (o) => s.appeler('gestionParcours', { type: 'probleme', depense: achat, cle: 'pb-1', ...o }, TANGUY);
  const produits = [{ probleme: 'manquant', genre: 'tablette', nom: 'Tablette', n: 1 }, { probleme: 'abime', genre: 'accessoire', id: cable, nom: 'Câble PB', n: 2 }];
  await assert.rejects(envoyer({ produits: [] }), /Quantité/);
  await assert.rejects(envoyer({ produits: [{ ...produits[0], probleme: 'x' }] }), /abîmé/);
  await envoyer({ produits });
  await envoyer({ produits });
  assert.strictEqual((await s.lire(`depenses/${achat}`)).problemes.length, 1);
  assert.strictEqual((await s.db.collection('stock').where('depense', '==', achat).get()).size, 2);
  await envoyer({ action: 'fini', fin: 'rembourse' });
  await envoyer({ action: 'fini', fin: 'rembourse' });
  assert.strictEqual((await s.db.collection('stock').where('depense', '==', achat).get()).size, 1);
  const a = await s.lire(`accessoires/${cable}`);
  assert.deepStrictEqual([a.quantite, a.attendus[0].quantite], [3, 3]);
  assert.strictEqual((await s.lire(`depenses/${achat}`)).problemes[0].fin, 'rembourse');
});

test('Commande pas encore arrivée : « Attendre encore 7 jours » se garde sur l\'achat, rien d\'autre ne bouge', async () => {
  const achat = (await s.db.collection('depenses').add({ fournisseur: 'Amazon', montant: 1000, date: new Date() })).id;
  const avant = await s.lire(`depenses/${achat}`);
  const r = await s.appeler('gestionParcours', { type: 'attendre', depense: achat }, TANGUY);
  const apres = await s.lire(`depenses/${achat}`);
  assert.strictEqual(apres.attendreJusqua, r.attendreJusqua);
  assert.ok(Math.abs(r.attendreJusqua - Date.now() - 7 * 864e5) < 864e5);
  delete apres.attendreJusqua;
  assert.deepStrictEqual(apres, avant);
  await assert.rejects(s.appeler('gestionParcours', { type: 'attendre', depense: 'inconnue' }, TANGUY), /introuvable/);
});

test('Catégorie : un article encore chez un client ne passe pas au bureau ; sinon il sort des colis (29/12)', async () => {
  const ref = s.db.doc('accessoires/lampe');
  await ref.set({ nom: 'Lampe', rayon: 'tablette', quantite: 3, parEnvoi: 'tous', retour: true });
  await s.db.doc('stock/chez-un-client').set({ etat: 'chez-client', articlesPartis: [{ id: 'lampe', nom: 'Lampe', n: 1 }] });
  const vers = (rayon) => s.appeler('gestionAccessoire', { action: 'modifier', id: 'lampe', champs: { rayon } }, TANGUY);
  await assert.rejects(vers('bureau'), /chez des clients/);
  await s.db.doc('stock/chez-un-client').delete();
  await vers('bureau');
  assert.deepStrictEqual([(await ref.get()).get('rayon'), (await ref.get()).get('parEnvoi')], ['bureau', '']);
  await vers('tablette');
  assert.deepStrictEqual([(await ref.get()).get('rayon'), (await ref.get()).get('parEnvoi')], ['tablette', '']);
  await ref.delete();
});

test('Entrées et sorties : 1 500 lignes, la fiche reste légère et rien ne se perd (29/12)', async () => {
  const g = require('../gestion');
  const ref = s.db.doc('accessoires/chargeur-1500');
  const ligne = (i) => ({ le: 1_700_000_000_000 + i * 60_000, n: i % 50 ? -1 : 50, motif: i % 50 ? 'Envoi' : 'Colis reçu' });
  const toutes = Array.from({ length: 1500 }, (_, i) => ligne(i));
  await ref.set({ nom: 'Chargeur', quantite: 30, mouvements: toutes.slice(0, 800) });
  await g.archiverMouvements();
  assert.strictEqual((await ref.get()).get('mouvements').length, 100);
  await ref.update({ mouvements: [...(await ref.get()).get('mouvements'), ...toutes.slice(800)] });
  await g.archiverMouvements();
  await g.archiverMouvements(); // rien de plus à ranger
  assert.strictEqual((await ref.collection('anciens').get()).size, 2);
  const lire = async () => (await s.appeler('gestionAccessoire', { action: 'mouvements', id: ref.id }, TANGUY)).lignes;
  assert.deepStrictEqual(await lire(), [...toutes].reverse());
  // Une ligne remise sur la fiche pendant l'archivage ne compte pas deux fois.
  await ref.update({ mouvements: [toutes[3], ...(await ref.get()).get('mouvements')] });
  assert.strictEqual((await lire()).length, 1500);
  await assert.rejects(s.appeler('gestionAccessoire', { action: 'mouvements', id: ref.id }, null), /administrateur/);
  await s.appeler('gestionAccessoire', { action: 'supprimer', id: ref.id }, TANGUY);
  assert.strictEqual((await ref.collection('anciens').get()).size, 0);
});
