// Cas limites du parcours client : colis non retiré, abonnement pris depuis l'appli, paiements SEPA,
// annulations, résiliation et tablette non rendue, installation reprise ou annulée, stock épuisé…

const test = require('node:test');
const assert = require('node:assert');
const s = require('./simulation');
const a = require('./acteurs');
const { brancher, mailsA, commande } = require('./commun');

brancher();

// Famille déjà installée avec une tablette du stock : renvoie { fid, tablette }.
async function familleInstallee(proche, { tablette } = {}) {
  const t = tablette || await a.tablettePreparee();
  await a.afficherCode(t);
  const fid = await a.installer(proche, t);
  return { fid, tablette: t };
}

test('colis non retiré : rappels à J+5 et J+12, alerte à J+20, annulation refusée après le délai', async () => {
  const paul = await s.compte('Paul', 'paul@exemple.fr');
  const t = await a.tablettePreparee();
  const { abonnement: id } = await a.commanderEtPayer({ email: paul.email });
  await a.preparerEtEnvoyer(id, t);
  s.boite.length = 0;

  s.avancer(5.1);
  await s.tache('rappelsJumelage');
  let c = await commande(id);
  assert.strictEqual(c.rappels, 1);
  assert.strictEqual(mailsA(paul.email).length, 1, 'premier rappel');
  s.avancer(7);
  await s.tache('rappelsJumelage');
  assert.strictEqual((await commande(id)).rappels, 2);
  await s.tache('rappelsJumelage');
  assert.strictEqual(mailsA(paul.email).length, 2, 'pas de rappel en double le même jour');
  s.avancer(8);
  await s.tache('rappelsJumelage');
  c = await commande(id);
  assert.strictEqual(c.alerteJumelage, true, 'Tanguy est prévenu dans l\'admin');
  assert.strictEqual(mailsA(paul.email).length, 2, 'pas de 3e rappel');

  // Délai pour changer d'avis : 30 jours après la réception estimée (envoi + 3 jours), soit J+33.
  assert.ok(require('../abonnement').retractationPossible(c, Date.now()), 'encore possible à J+20');
  s.avancer(14);
  assert.ok(!require('../abonnement').retractationPossible(await commande(id), Date.now()), 'plus possible à J+34');
});

test('abonnement pris depuis l\'appli avec la tablette déjà installée : rien à envoyer, premier prélèvement à 30 jours', async () => {
  const julie = await s.compte('Julie', 'julie@exemple.fr');
  const { fid, tablette } = await familleInstallee(julie);
  let fam = await s.lire(`families/${fid}`);
  assert.strictEqual(fam.abonnement.statut, 'installation', 'tablette hors commande : 48 h pour la relier, abonnement à prendre');
  let fiche = await s.lire(`stock/${tablette.fiche}`);
  assert.strictEqual(fiche.alerteJumelage, null, 'rien à cocher dans l\'admin : la tablette est dans sa famille, pas à vendre');
  assert.strictEqual(fiche.fid, fid);

  const { url } = await s.appeler('creerPaiement', { fid, formule: 'wifi', tablette: 'incluse' }, julie);
  const session = url.split('/').pop();
  const params = s.stripe.etat.sessions.get(session).params;
  // Période d'essai jusqu'au premier prélèvement (30 jours), sans prorata « none » que Stripe refuse avec les 60 €.
  assert.ok(Math.abs(params.subscription_data.trial_end * 1000 - (Date.now() + 30 * s.JOUR)) < 3600e3, 'page de paiement : essai jusqu\'au premier prélèvement');
  assert.strictEqual(params.subscription_data.proration_behavior, undefined, 'pas de prorata « none » avec un prix unique');
  assert.ok(Math.abs(Number(params.subscription_data.metadata.premier) * 1000 - (Date.now() + 30 * s.JOUR)) < 3600e3, 'date voulue : 30 jours');
  assert.match(params.custom_text.submit.message, /dans 30 jours/);
  assert.strictEqual(params.subscription_data.metadata.dejaInstallee, '1');
  assert.strictEqual(params.shipping_address_collection, undefined, 'pas d\'adresse de livraison demandée');
  assert.strictEqual((await s.db.collection('reservations').get()).docs.filter((d) => d.get('bloque') !== false).length, 0, 'aucune tablette mise de côté');

  const { abonnement: id } = s.stripe.payerSession(session, { email: julie.email, nom: 'Julie Martin' });
  await s.calme();
  const c = await commande(id);
  assert.strictEqual(c.expedition, 'envoyee', 'rien à préparer');
  assert.strictEqual(c.fid, fid);
  assert.strictEqual(c.preparation.recuPar, 'déjà installée');
  fam = await s.lire(`families/${fid}`);
  assert.strictEqual(fam.abonnement.statut, 'actif');
  fiche = await s.lire(`stock/${tablette.fiche}`);
  assert.strictEqual(fiche.commande, id, 'la tablette installée prend la commande');
  assert.strictEqual(fiche.etat, 'chez-client');
  assert.strictEqual(fiche.alerteJumelage, null, 'plus d\'alerte « jumelée sans commande » dans l\'admin');
  const abo = s.stripe.etat.abonnements.get(id);
  assert.ok(Math.abs(require('../abonnement').premierPrelevementDe(abo, Date.now()) - (Date.now() + 30 * s.JOUR)) < 3600e3, 'premier prélèvement 30 jours plus tard, posé au paiement');
  assert.ok(Math.abs(fam.abonnement.essaiJusqua.toMillis() - (Date.now() + 30 * s.JOUR)) < 3600e3, 'l\'appli montre la date du premier prélèvement');
  assert.ok(mailsA(julie.email).some((m) => /abonnement/i.test(m)), 'confirmation');
  const stock = await s.requete('stockDisponible');
  assert.strictEqual(stock.json.precommande, true, 'la tablette installée ne compte plus dans le stock');
  // Gardé 60 s par le cache du site (/api/stock), pour que l'accueil affiche tout de suite le bon bouton (12/11).
  assert.strictEqual(stock.entetes['cache-control'], 'public, max-age=60, s-maxage=60');
});

test('tablette de test jumelée sans commande (famille test de Tanguy) : jamais à vendre, rien à cocher', async () => {
  const tanguy = await s.compte('Tanguy', 'tanguy.test@exemple.fr');
  const t = await a.tablettePreparee();
  assert.strictEqual((await s.requete('stockDisponible')).json.disponible, true, 'une tablette préparée au stock : à vendre');
  const { fid } = await familleInstallee(tanguy, { tablette: t });
  const fiche = await s.lire(`stock/${t.fiche}`);
  assert.strictEqual(fiche.fid, fid, 'la fiche garde sa famille');
  assert.strictEqual(fiche.commande, null);
  assert.strictEqual(fiche.etat, 'preparee', 'son état ne change pas : rien à faire');
  assert.strictEqual(fiche.alerteJumelage, null, 'pas d\'alerte « jumelée sans commande » à cocher');
  const stock = await s.requete('stockDisponible');
  assert.strictEqual(stock.json.disponible, false, 'seule tablette du stock, mais dans une famille : le site ne la vend pas');

  // Une commande d'un client ne peut pas la prendre, même à la main dans l'admin.
  const { abonnement: id } = await a.commanderEtPayer({ email: 'paul@exemple.fr' });
  await assert.rejects(s.appeler('gestionStock', { action: 'modifier', id: t.fiche, champs: { commande: id } }, a.TANGUY),
    /dans une famille : pas à vendre/);
  assert.strictEqual((await s.lire(`stock/${t.fiche}`)).commande, null);
});

test('31e proche : le compteur lu par les règles suit les arrivées (les demandes en attente ne comptent pas)', async () => {
  const julie = await s.compte('Julie', 'julie@exemple.fr');
  const { fid } = await familleInstallee(julie);
  assert.strictEqual((await s.lire(`families/${fid}`)).nbProches, 1);
  for (let i = 2; i <= 30; i++) {
    await a.rejoindre({ uid: `proche-${i}`, prenom: `Proche ${i}`, email: `proche${i}@exemple.fr` }, fid);
  }
  await a.rejoindre({ uid: 'proche-attente', prenom: 'En attente', email: 'attente@exemple.fr' }, fid, { attente: true });
  await s.calme();
  assert.strictEqual((await s.lire(`families/${fid}`)).nbProches, 30, '30 proches : la règle refuse le suivant');
  await s.db.doc(`families/${fid}/members/proche-30`).delete();
  await s.calme();
  assert.strictEqual((await s.lire(`families/${fid}`)).nbProches, 29, 'une place se libère au départ d\'un proche');
});

test('prélèvement SEPA refusé par la banque : commande annulée, abonnement arrêté, tablette de nouveau libre', async () => {
  const paul = await s.compte('Paul', 'paul@exemple.fr');
  await a.tablettePreparee();
  const { session, abonnement: id } = await a.commanderEtPayer({ email: paul.email, sepaEnAttente: true });
  assert.strictEqual((await commande(id)).expedition, 'paiement-en-attente');
  assert.deepStrictEqual(mailsA(paul.email), ['Votre commande Papote est bien reçue'], 'reçue, pas de confirmation avant la banque');
  assert.strictEqual((await s.requete('stockDisponible')).json.precommande, true, 'la tablette lui est gardée');

  s.stripe.banqueRefuse(session);
  await s.calme();
  const c = await commande(id);
  assert.strictEqual(c.expedition, 'annulee');
  assert.strictEqual(c.annulation, 'sepa-refuse');
  assert.strictEqual(s.stripe.etat.abonnements.get(id).status, 'canceled');
  assert.strictEqual(c.dernierMois, undefined);
  assert.deepStrictEqual(mailsA(paul.email), ['Votre commande Papote est bien reçue', 'Votre paiement Papote n\'a pas abouti'], 'client prévenu');
  assert.strictEqual((await s.requete('stockDisponible')).json.precommande, false, 'tablette rendue au stock');
});

test('prélèvement SEPA accepté quelques jours après : la commande passe « à préparer » et la confirmation part', async () => {
  const paul = await s.compte('Paul', 'paul@exemple.fr');
  await a.tablettePreparee();
  const { session, abonnement: id } = await a.commanderEtPayer({ email: paul.email, sepaEnAttente: true });
  s.avancer(3);
  s.stripe.banqueAccepte(session);
  await s.calme();
  const c = await commande(id);
  assert.strictEqual(c.expedition, 'a-preparer');
  assert.ok(c.mailConfirmation);
  assert.deepStrictEqual(mailsA(paul.email), ['Votre commande Papote est bien reçue', 'Merci pour votre commande Papote']);
  assert.strictEqual(mailsA('contact@mapapote.fr').length, 1, 'une seule alerte « nouvelle commande »');
});

test('page de paiement abandonnée : la tablette mise de côté est libérée', async () => {
  await a.tablettePreparee();
  const session = await a.commanderSurLeSite({ email: 'hesite@exemple.fr' });
  assert.strictEqual((await s.requete('stockDisponible')).json.precommande, true, 'tablette gardée pendant le paiement');
  s.stripe.expirerSession(session);
  await s.calme();
  assert.strictEqual((await s.db.collection('reservations').get()).size, 0);
  assert.strictEqual((await s.requete('stockDisponible')).json.precommande, false);
});

test('stock épuisé : au lancement, on ne vend que le stock réel (« Être prévenu » sur le site)', async () => {
  assert.deepStrictEqual((await s.requete('stockDisponible')).json, { disponible: false, ouvert: true, precommande: true, attenteLongue: false });
  // Clé Stripe de test (simulation) : une commande d'essai passe quand même, sans rien mettre de côté.
  const session = await a.commanderSurLeSite({ email: 'a@exemple.fr' });
  assert.strictEqual(s.stripe.etat.sessions.get(session).params.subscription_data.metadata.reservation, undefined);
  assert.strictEqual((await s.db.collection('reservations').get()).size, 0);
  s.stripe.expirerSession(session);
  await s.calme();
  // Une tablette arrive : le site revend.
  await a.tablettePreparee();
  assert.deepStrictEqual((await s.requete('stockDisponible')).json, { disponible: true, ouvert: true, precommande: false, attenteLongue: false });
  const vendue = await a.commanderSurLeSite({ email: 'b@exemple.fr' });
  assert.strictEqual(s.stripe.etat.sessions.get(vendue).params.subscription_data.metadata.delai, 'stock');
  assert.strictEqual((await s.requete('stockDisponible')).json.disponible, false, 'la seule tablette est mise de côté pendant le paiement');
});

test('webhook Stripe avec une fausse signature : refusé', async () => {
  const r = await s.requete('stripeWebhook', {
    corps: { type: 'checkout.session.completed', data: { object: { subscription: 'sub_pirate' } } },
    entetes: { 'stripe-signature': 'pirate' },
  });
  assert.strictEqual(r.statut, 400);
  assert.strictEqual((await s.db.collection('commandes').get()).size, 0);
});

test('Tanguy annule une commande pas encore partie : 60 € remboursés, la tablette choisie revient au stock', async () => {
  const paul = await s.compte('Paul', 'paul@exemple.fr');
  const t = await a.tablettePreparee();
  const { abonnement: id } = await a.commanderEtPayer({ email: paul.email });
  await s.appeler('gestionStock', { action: 'modifier', id: t.fiche, champs: { commande: id } }, a.TANGUY);
  const r = await s.appeler('gestionAnnulerCommande', { commande: id }, a.TANGUY);
  assert.strictEqual(r.rembourse, 6000);
  await s.calme();
  assert.strictEqual(s.stripe.rembourse(id), 6000);
  assert.strictEqual((await commande(id)).expedition, 'annulee');
  assert.strictEqual((await s.lire(`stock/${t.fiche}`)).commande, null);
  assert.strictEqual((await s.requete('stockDisponible')).json.precommande, false);
  // Rejoué (double clic) : refusé, rien de remboursé deux fois.
  await assert.rejects(s.appeler('gestionAnnulerCommande', { commande: id }, a.TANGUY), /déjà annulée/);
  assert.strictEqual(s.stripe.rembourse(id), 6000);
});

test('client qui recommande et annule depuis l\'appli avant l\'envoi : remboursé tout de suite, tablette rendue au stock', async () => {
  const paul = await s.compte('Paul', 'paul@exemple.fr');
  // Ancienne famille de Paul, abonnement terminé.
  const fam = s.db.collection('families').doc();
  await fam.set({ name: 'Papy Jean', code: 'ABCD2345', createdBy: paul.uid, abonnement: { statut: 'resilie' } });
  await fam.collection('members').doc(paul.uid).set({ uid: paul.uid, name: 'Paul', role: 'famille', email: paul.email, status: 'active' });
  await s.calme();
  const t = await a.tablettePreparee();
  const { abonnement: id } = await a.commanderEtPayer({ email: paul.email });
  // A14-1 : plus jamais reliée à l'ancienne famille par l'e-mail ; une famille neuve est préparée.
  const fid = (await commande(id)).fid;
  assert.ok(fid && fid !== fam.id, 'nouvelle famille préparée, pas l\'ancienne');
  assert.strictEqual((await s.lire(`families/${fam.id}`)).abonnement.statut, 'resilie', 'l\'ancienne famille ne change pas');
  assert.strictEqual((await s.lire(`families/${fid}`)).abonnement.statut, 'actif');
  await a.entrerParInvitation(paul, fid);
  await s.appeler('gestionStock', { action: 'modifier', id: t.fiche, champs: { commande: id } }, a.TANGUY);

  const r = await s.appeler('retracter', { fid }, paul);
  assert.deepStrictEqual(r, { ok: true, remboursement: 'fait', montant: 6000 });
  await s.calme();
  assert.strictEqual(s.stripe.rembourse(id), 6000);
  const c = await commande(id);
  assert.strictEqual(c.expedition, 'annulee');
  assert.strictEqual(c.restitution, undefined, 'rien à rendre');
  assert.ok(mailsA('contact@mapapote.fr').some((m) => /annul/i.test(m)), 'Tanguy prévenu : ne pas envoyer');
  assert.strictEqual((await s.lire(`stock/${t.fiche}`)).commande, null, 'la tablette choisie revient au stock');
  assert.strictEqual((await s.requete('stockDisponible')).json.precommande, false);
});

test('client qui recommande pour une autre grand-mère : la commande suit la nouvelle tablette, l\'ancienne famille reste résiliée', async () => {
  const paul = await s.compte('Paul', 'paul@exemple.fr');
  const t1 = await a.tablettePreparee();
  const { abonnement: id1 } = await a.commanderEtPayer({ email: paul.email });
  await a.preparerEtEnvoyer(id1, t1);
  s.avancer(2);
  await a.afficherCode(t1);
  const f1 = await a.installer(paul, t1, { nom: 'Mamie Emma' });
  s.avancer(31);
  s.stripe.finirEssai(id1);
  await s.calme();
  const { le } = await s.appeler('resilierAbonnement', { fid: f1 }, paul);
  await s.calme();
  s.avancer((le - Date.now()) / s.JOUR + 0.1);
  s.stripe.arreterALaDate(id1);
  await s.calme();
  await s.appeler('tabletteRendue', { commande: id1, manquants: [] }, a.TANGUY);
  await s.calme();
  assert.strictEqual((await s.lire(`families/${f1}`)).abonnement.statut, 'resilie');

  // Deux mois plus tard, même e-mail, une tablette pour Mamie Rose.
  s.avancer(60);
  const t2 = await a.tablettePreparee();
  const { abonnement: id2 } = await a.commanderEtPayer({ email: paul.email });
  // Famille préparée dès la commande : la nouvelle commande a sa propre famille, jamais l'ancienne (A14-1).
  const preparee = (await commande(id2)).fid;
  assert.ok(preparee && preparee !== f1, 'nouvelle famille préparée, pas l\'ancienne');
  await a.preparerEtEnvoyer(id2, t2);
  s.avancer(2);
  await a.afficherCode(t2);
  const f2 = await a.installer(paul, t2, { nom: 'Mamie Rose' });
  await s.calme();
  assert.strictEqual((await commande(id2)).fid, f2, 'la commande suit sa tablette');
  assert.strictEqual((await s.lire(`families/${f2}`)).abonnement.statut, 'actif');
  assert.strictEqual((await s.lire(`families/${f2}`)).abonnement.stripeSubscriptionId, id2);
  const ancienne = (await s.lire(`families/${f1}`)).abonnement;
  assert.strictEqual(ancienne.statut, 'resilie', 'l\'ancienne famille redevient résiliée');
  assert.strictEqual(ancienne.stripeSubscriptionId, id1);
  assert.strictEqual((await s.lire(`stock/${t2.fiche}`)).alerteJumelage, null, 'pas d\'alerte pour Tanguy');
  assert.strictEqual(s.stripe.etat.abonnements.get(id2).metadata.fid, f2);
  s.avancer(2.1);
  await s.tache('finDeGrace');
  await s.calme();
  assert.strictEqual((await s.lire(`families/${f2}`)).abonnement.statut, 'actif', 'pas de pause 48 h plus tard');
});

test('résiliation après le premier mois : dernier mois prélevé, rappel de retour, 200 € si la tablette ne revient pas', async () => {
  const paul = await s.compte('Paul', 'paul@exemple.fr');
  const julie = await s.compte('Julie', 'julie@exemple.fr');
  const t = await a.tablettePreparee();
  const { abonnement: id } = await a.commanderEtPayer({ email: paul.email });
  await a.preparerEtEnvoyer(id, t);
  s.avancer(2);
  const { fid } = await familleInstallee(julie, { tablette: t });
  assert.strictEqual((await s.lire(`families/${fid}`)).abonnement.statut, 'actif');

  s.avancer(31);
  s.stripe.finirEssai(id);
  await s.calme();
  await assert.rejects(s.appeler('retracter', { fid }, julie), /30 jours/);
  const { le } = await s.appeler('resilierAbonnement', { fid }, julie);
  assert.ok(le > Date.now(), 'arrêt à la fin du mois en cours');
  await s.calme();
  assert.ok((await s.lire(`families/${fid}`)).abonnement.resiliationLe, 'date d\'arrêt affichée dans l\'appli');

  s.avancer(30);
  s.stripe.arreterALaDate(id);
  await s.calme();
  assert.strictEqual((await s.lire(`families/${fid}`)).abonnement.statut, 'resilie');
  let c = await commande(id);
  assert.strictEqual(c.dernierMois.statut, 'fait', 'mois écoulé prélevé à l\'arrêt');
  assert.strictEqual(c.dernierMois.montant, 2990, 'offre unique : 29,90 €');
  assert.strictEqual(c.restitution.statut, 'attendue');
  assert.ok(mailsA(paul.email).some((m) => /rendre la tablette/i.test(m)));

  s.avancer(24);
  await s.tache('restitutions');
  c = await commande(id);
  assert.ok(c.restitution.rappelLe, 'rappel 7 jours avant');
  assert.strictEqual(c.restitution.statut, 'attendue');
  s.avancer(7);
  await s.tache('restitutions');
  c = await commande(id);
  assert.strictEqual(c.restitution.statut, 'facturee');
  const pi = s.stripe.etat.paiements.get(c.restitution.paiement);
  assert.strictEqual(pi.amount, 20000, 'tablette, chargeur, câble et carte SIM (pas d\'enceinte dans le colis)');
});

test('installation abandonnée en route : un autre proche la reprend 30 minutes après', async () => {
  const julie = await s.compte('Julie', 'julie@exemple.fr');
  const paul = await s.compte('Paul', 'paul@exemple.fr');
  const t = await a.tablettePreparee();
  await a.afficherCode(t);
  await s.appeler('reserverTablette', { code: t.code, prenom: 'Julie' }, a.commeAdmin(julie));
  const { fid } = await s.appeler('nommerFamille', { code: t.code, nom: 'Mamie Emma' }, a.commeAdmin(julie));
  await s.calme();
  await a.entrerDansLaFamille(t);
  assert.deepStrictEqual(await s.appeler('reserverTablette', { code: t.code, prenom: 'Paul' }, a.commeAdmin(paul)), { etat: 'occupe', par: 'Julie' });

  s.avancer(31 / 60 / 24);
  const r = await s.appeler('reserverTablette', { code: t.code, prenom: 'Paul' }, a.commeAdmin(paul));
  assert.deepStrictEqual(r, { etat: 'reserve', fid });
  await s.calme();
  const fam = await s.lire(`families/${fid}`);
  assert.strictEqual(fam.createdBy, paul.uid, 'Paul devient propriétaire');
  assert.ok(fam.admins.includes(julie.uid), 'Julie reste responsable');
  assert.ok(await s.lire(`families/${fid}/members/${julie.uid}`), 'Julie reste membre');
  const avis = s.notifications.find((n) => n.type === 'alerte' && /a repris/.test(n.titre));
  assert.ok(avis, 'Julie est prévenue');
  assert.deepStrictEqual(avis.uids, [julie.uid]);
  assert.strictEqual(avis.fid, fid);
  await s.appeler('finirInstallation', { fid }, paul);
  await s.calme();
  assert.strictEqual((await s.lire(`families/${fid}`)).installation.etape, 'fini');
});

test('« Annuler l\'installation » : famille effacée, la tablette se réinstalle et garde sa commande', async () => {
  const julie = await s.compte('Julie', 'julie@exemple.fr');
  const t = await a.tablettePreparee();
  await a.afficherCode(t);
  await s.appeler('reserverTablette', { code: t.code, prenom: 'Julie' }, a.commeAdmin(julie));
  const { fid } = await s.appeler('nommerFamille', { code: t.code, nom: 'Mamei Ema' }, a.commeAdmin(julie));
  await s.calme();
  await a.entrerDansLaFamille(t);
  await s.appeler('annulerInstallation', { fid }, julie);
  await s.calme();
  assert.strictEqual(await s.lire(`families/${fid}`), undefined);
  assert.strictEqual(await s.lire(`pairings/${t.code}`), undefined);
  assert.strictEqual((await s.lire(`stock/${t.fiche}`)).fid, null);
  assert.ok(s.fichiersEffaces.includes(`families/${fid}/`), 'photos effacées');

  await a.afficherCode(t);
  const fid2 = await a.installer(julie, t, { nom: 'Mamie Emma' });
  assert.notStrictEqual(fid2, fid);
  assert.strictEqual((await s.lire(`families/${fid2}`)).name, 'Mamie Emma');
});

test('« Annuler l\'installation » refusée quand la commande payée est déjà reliée', async () => {
  const paul = await s.compte('Paul', 'paul@exemple.fr');
  const t = await a.tablettePreparee();
  const { abonnement: id } = await a.commanderEtPayer({ email: paul.email });
  await a.commandeDAvant(id);
  await a.preparerEtEnvoyer(id, t);
  await a.afficherCode(t);
  await s.appeler('reserverTablette', { code: t.code, prenom: 'Paul' }, a.commeAdmin(paul));
  const { fid } = await s.appeler('nommerFamille', { code: t.code, nom: 'Mamie Emma' }, a.commeAdmin(paul));
  await s.calme();
  await assert.rejects(s.appeler('annulerInstallation', { fid }, paul), /commande est déjà reliée/);
  assert.ok(await s.lire(`families/${fid}`));
});

test('commande reliée à la main avec son code XXXX-XXXX (tablette pas reconnue)', async () => {
  const paul = await s.compte('Paul', 'paul@exemple.fr');
  const julie = await s.compte('Julie', 'julie@exemple.fr');
  const { abonnement: id } = await a.commanderEtPayer({ email: paul.email });
  await a.commandeDAvant(id);
  // Tablette qui n'est pas dans le stock (n° de série inconnu) : rien ne relie la commande tout seul.
  const t = { serie: 'INCONNUE', tabletUid: 'tablette-inconnue', callsUid: 'appels-inconnue' };
  await a.afficherCode(t);
  s.boite.length = 0;
  const fid = await a.installer(julie, t);
  // Pas de commande à l'e-mail de Julie : 48 h de tolérance (rien de bloqué chez Mamie), Tanguy prévenu.
  let fam = await s.lire(`families/${fid}`);
  assert.strictEqual(fam.abonnement.statut, 'installation');
  assert.ok(Math.abs(fam.abonnement.toleranceJusqua.toMillis() - (Date.now() + 2 * s.JOUR)) < 60e3);
  assert.ok(mailsA('contact@mapapote.fr').some((m) => /sans commande reliée/.test(m)));
  await s.tache('finDeGrace');
  assert.strictEqual((await s.lire(`families/${fid}`)).abonnement.statut, 'installation', 'toujours tolérée');
  s.avancer(2.1);
  await s.tache('finDeGrace');
  await s.calme();
  assert.strictEqual((await s.lire(`families/${fid}`)).abonnement.statut, 'aucun', 'après 48 h : Papote en pause');
  await a.rejoindre(paul, fid);
  await s.calme();
  await assert.rejects(s.appeler('rattacherCommande', { fid, code: 'ZZZZ-ZZZZ' }, julie), /Aucune commande/);
  const { code } = await commande(id);
  await s.appeler('rattacherCommande', { fid, code: `${code.slice(0, 4)}-${code.slice(4)}` }, julie);
  await s.calme();
  fam = await s.lire(`families/${fid}`);
  assert.strictEqual(fam.abonnement.statut, 'actif');
  assert.strictEqual((await commande(id)).fid, fid);
  assert.ok(fam.admins.includes(paul.uid), 'Paul, qui a payé, devient responsable');
  // 6e passe « états de transition » (10/12) : il est noté comme celui qui paie, pour que Julie ne puisse ni lui
  // retirer son rôle ni le retirer de la famille tant que l'abonnement court (firestore.rules).
  assert.strictEqual(fam.payeurUid, paul.uid, 'Paul noté comme celui qui paie');
});

test('commande offerte (les mamies) : tablette envoyée, installée par un proche, famille offerte, jamais en pause', async () => {
  const julie = await s.compte('Julie', 'julie@exemple.fr');
  const t = await a.tablettePreparee();
  const { id } = await s.appeler('gestionCommandeOfferte', { nom: 'Mamie B', formule: 'wifi', tablette: t.fiche }, a.TANGUY);
  assert.strictEqual((await commande(id)).expedition, 'a-preparer');
  await a.preparerEtEnvoyer(id, t);
  await a.afficherCode(t);
  const fid = await a.installer(julie, t);
  const fam = await s.lire(`families/${fid}`);
  assert.strictEqual(fam.abonnement.statut, 'offert', 'famille offerte dès l\'installation');
  assert.strictEqual((await commande(id)).fid, fid);
  assert.strictEqual(s.stripe.etat.abonnements.size, 0, 'rien chez Stripe');
});

test('SOS sans réponse au 2e essai : toute la famille est alertée', async () => {
  const julie = await s.compte('Julie', 'julie@exemple.fr');
  const paul = await s.compte('Paul', 'paul@exemple.fr');
  const { fid, tablette } = await familleInstallee(julie);
  await s.appeler('gestionFamilleOfferte', { fid, offerte: true }, a.TANGUY);
  await a.rejoindre(paul, fid);
  await s.calme();
  for (const essai of [1, 2]) {
    const cid = await a.appelerDepuisLaTablette(tablette, { sos: essai });
    const sonne = s.notifications.find((n) => n.type === 'appel' && n.cid === cid);
    assert.deepStrictEqual(sonne.uids.sort(), [julie.uid, paul.uid].sort(), 'tous les proches sonnent');
    assert.match(sonne.nom, /^SOS/);
    await s.db.doc(`families/${fid}/calls/${cid}`).update({ state: 'missed' });
    await s.calme();
  }
  const alertes = s.notifications.filter((n) => n.type === 'alerte' && /SOS/.test(n.titre));
  assert.strictEqual(alertes.length, 1, 'une seule alerte, après le 2e essai');
  // Chaque alerte est comptée pour l'admin, sur la page de la tablette (journal-alertes.js).
  const { alertes: journal } = await s.appeler('gestionDonnees', {}, a.TANGUY);
  assert.deepStrictEqual(journal.map((x) => x.genre).sort(), ['sos', 'sos-sans-reponse']);
  assert.ok(journal.every((x) => x.fid === fid && x.fiche === tablette.fiche && x.telephones === 2 && x.le), 'famille, tablette, téléphones, date');
});

test('couverture 4G vérifiée par Papote : pas de paiement là où la carte SIM capte mal, adresse du proche notée', async () => {
  await a.tablettePreparee();
  const essai = (proche) => s.requete('commander', { query: { formule: 'sim', tablette: 'incluse', ...a.RELAIS, ...proche, essai: '' } });
  // Limitée partout (Livradois), rien (Ardèche), Orange seul (Ardèche, 29/12 : ne compte plus), adresse absente : retour à la commande.
  for (const proche of [{ plat: '45.4', plon: '3.414' }, { plat: '44.85', plon: '4.224' }, { plat: '44.868', plon: '4.26' }, { padr: '', plat: '', plon: '' }]) {
    const r = await essai({ ...proche, ...(proche.padr === '' ? {} : { padr: 'Quelque part' }) });
    assert.strictEqual(r.statut, 303);
    assert.ok(/commande\.html\?refus=4g$/.test(r.redirection), `pas de paiement : ${r.redirection}`);
  }
  // Très bonne couverture : paiement, puis l'adresse et le niveau sont sur la commande et dans l'e-mail à Papote.
  const { abonnement } = await a.commanderEtPayer({ email: 'lucie@exemple.fr', nom: 'Lucie Morel' });
  const c = await commande(abonnement);
  // Avec la carte SIM à mettre (Tanguy, 29/12).
  assert.deepStrictEqual(c.proche, { adresse: '2 place de l\'Église 07310 Saint-Martin-de-Valamas', lat: 44.9369, lon: 4.3683, couverture4g: 'TBC',
    reseaux: { bouygues: 'TBC', free: 'TBC' }, sim: { reseau: 'bouygues', carte: 'Bouygues' } });
  assert.ok(s.boite.some((m) => m.a === 'contact@mapapote.fr' && /Chez le proche.*Saint-Martin-de-Valamas[\s\S]*Carte SIM à mettre : Bouygues/.test(m.texte)));
});

test('installation commencée mais jamais finie : pas gratuite pour toujours, « aucun » 72 h après le début ; finie ensuite, 48 h de plus', async () => {
  const julie = await s.compte('Julie', 'julie@exemple.fr');
  // Tablette hors du stock (n° de série inconnu) : aucune commande ne se relie toute seule.
  const t = { serie: 'INCONNUE-F2', tabletUid: 'tablette-f2', callsUid: 'appels-f2' };
  await a.afficherCode(t);
  await s.appeler('reserverTablette', { code: t.code, prenom: 'Julie' }, a.commeAdmin(julie));
  const { fid } = await s.appeler('nommerFamille', { code: t.code, nom: 'Mamie Emma' }, a.commeAdmin(julie));
  await s.calme();
  await a.entrerDansLaFamille(t);
  let fam = await s.lire(`families/${fid}`);
  assert.strictEqual(fam.abonnement.statut, 'installation');
  assert.ok(Math.abs(fam.abonnement.toleranceJusqua.toMillis() - (Date.now() + 3 * s.JOUR)) < 60e3, 'tolérance de 72 h dès le début');

  // Julie ne touche jamais « C'est parfait ».
  s.avancer(2.9);
  await s.tache('finDeGrace');
  assert.strictEqual((await s.lire(`families/${fid}`)).abonnement.statut, 'installation', 'toujours tolérée avant 72 h');
  s.avancer(0.2);
  await s.tache('finDeGrace');
  await s.calme();
  fam = await s.lire(`families/${fid}`);
  assert.strictEqual(fam.abonnement.statut, 'aucun', 'après 72 h : Papote en pause');
  assert.strictEqual(fam.abonnement.pendantInstallation, true);

  // Elle finit enfin l'installation : les 48 h habituelles pour relier sa commande, une seule fois.
  s.boite.length = 0;
  await s.appeler('finirInstallation', { fid }, julie);
  await s.calme();
  fam = await s.lire(`families/${fid}`);
  assert.strictEqual(fam.abonnement.statut, 'installation');
  assert.ok(Math.abs(fam.abonnement.toleranceJusqua.toMillis() - (Date.now() + 2 * s.JOUR)) < 60e3);
  assert.ok(!fam.abonnement.pendantInstallation);
  assert.ok(mailsA('contact@mapapote.fr').some((m) => /sans commande reliée/.test(m)), 'Tanguy prévenu');
  s.avancer(2.1);
  await s.tache('finDeGrace');
  await s.calme();
  fam = await s.lire(`families/${fid}`);
  assert.strictEqual(fam.abonnement.statut, 'aucun', 'après les 48 h : en pause pour de bon');
  assert.ok(!fam.abonnement.pendantInstallation);
  await s.appeler('finirInstallation', { fid }, julie);
  assert.strictEqual((await s.lire(`families/${fid}`)).abonnement.statut, 'aucun', 'pas de 2e tolérance');
});

test('code promo à 100 % pour toujours (mamie de la famille) : tablette pas rendue, rien prélevé, Papote prévenu une fois', async () => {
  const paul = await s.compte('Paul', 'paul.promo@exemple.fr');
  const julie = await s.compte('Julie', 'julie.promo@exemple.fr');
  const t = await a.tablettePreparee();
  const { abonnement: id } = await a.commanderEtPayer({ email: paul.email });
  // Le faux Stripe ne connaît pas les codes promo : le code est posé sur la commande comme le webhook le ferait.
  await s.db.doc(`commandes/${id}`).update({ codePromo: { code: 'MAMIE2', pourcent: 100, duree: 'forever', montant: null, mois: null, remise: 6000 } });
  await a.preparerEtEnvoyer(id, t);
  s.avancer(2);
  const { fid } = await familleInstallee(julie, { tablette: t });
  s.avancer(31);
  s.stripe.finirEssai(id);
  await s.calme();
  await s.appeler('resilierAbonnement', { fid }, julie);
  await s.calme();
  s.avancer(30);
  s.stripe.arreterALaDate(id);
  await s.calme();
  let c = await commande(id);
  assert.strictEqual(c.restitution.statut, 'attendue');
  const retour = s.boite.filter((m) => m.a === paul.email && /tablette/i.test(m.sujet || ''));
  assert.ok(retour.length, 'mode d\'emploi du retour envoyé');
  assert.ok(retour.every((m) => !/seront prélevés|serait facturé/.test(m.texte || '')), 'aucun prélèvement annoncé');

  s.avancer(31);
  await s.tache('restitutions');
  await s.tache('restitutions');
  c = await commande(id);
  assert.strictEqual(c.restitution.statut, 'attendue', 'rien facturé');
  assert.ok(c.restitution.sansFraisLe, 'noté sans frais');
  assert.ok(![...s.stripe.etat.paiements.values()].some((p) => p.amount === 20000), 'pas de 200 € chez Stripe');
  assert.strictEqual(mailsA('contact@mapapote.fr').filter((m) => /rien prélevé \(code promo\)/.test(m)).length, 1, 'Papote prévenu une seule fois');
  assert.ok(!s.boite.some((m) => m.a === paul.email && /prélevés|mise en demeure/i.test(`${m.sujet} ${m.texte}`) && /150/.test(m.texte || '')), 'aucun e-mail de prélèvement au client');
});
