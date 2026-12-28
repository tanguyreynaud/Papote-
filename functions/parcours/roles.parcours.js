// Rôles qui changent dans une famille (passe du 09/12) : celui qui paie change, un proche refusé redemande, une
// famille offerte devient payante, le seul membre supprime son compte. Sur une vraie base, avec le faux Stripe.

const test = require('node:test');
const assert = require('node:assert');
const s = require('./simulation');
const a = require('./acteurs');
const { brancher, commande } = require('./commun');

brancher();

const famille = (fid) => s.lire(`families/${fid}`);
const demandes = (uid) => s.notifications.filter((n) => n.type === 'demande' && /veut rejoindre/.test(n.titre) && n.uids.includes(uid));

// Commande payée par `acheteur`, tablette envoyée puis installée par lui, premier mois prélevé : { id, fid, t }.
async function familleAbonnee(acheteur) {
  const t = await a.tablettePreparee();
  const { abonnement: id } = await a.commanderEtPayer({ email: acheteur.email });
  await a.preparerEtEnvoyer(id, t);
  s.avancer(2);
  await a.afficherCode(t);
  const fid = await a.installer(acheteur, t);
  s.avancer(31);
  s.stripe.finirEssai(id);
  await s.calme();
  return { id, fid, t };
}

test('un autre responsable reprend l\'abonnement après l\'arrêt : la commande, le client Stripe et les e-mails sont à son nom, pas à celui de l\'ancien payeur', async () => {
  const paul = await s.compte('Paul', 'paul@exemple.fr');
  const lea = await s.compte('Lea', 'lea@exemple.fr');
  const { id, fid } = await familleAbonnee(paul);
  await a.rejoindre(lea, fid);
  await s.db.doc(`families/${fid}`).update({ admins: [lea.uid] });
  // Paul arrête ; l'abonnement se termine, la tablette est encore chez le proche.
  const { le } = await s.appeler('resilierAbonnement', { fid }, paul);
  s.avancer((le - Date.now()) / s.JOUR + 0.1);
  s.stripe.arreterALaDate(id);
  await s.calme();
  assert.strictEqual((await famille(fid)).abonnement.statut, 'resilie');
  const clientDePaul = (await famille(fid)).abonnement.stripeCustomerId;

  // Léa reprend à son nom.
  const { url } = await s.appeler('creerPaiement', { fid, formule: 'sim', tablette: 'incluse' }, lea);
  const session = s.stripe.etat.sessions.get(url.split('/').pop());
  assert.strictEqual(session.params.customer, undefined, 'pas le client Stripe de Paul');
  assert.strictEqual(session.params.customer_email, lea.email);
  assert.strictEqual(session.params.metadata.reprise, '1', 'tablette gardée : reprise sans mise en service');
  const { abonnement: id2 } = s.stripe.payerSession(session.id, { email: lea.email, nom: 'Léa Durand' });
  await s.calme();
  const fam = await famille(fid);
  assert.strictEqual(fam.abonnement.statut, 'actif');
  assert.notStrictEqual(fam.abonnement.stripeCustomerId, clientDePaul, 'la famille suit le client de Léa');
  assert.strictEqual((await commande(id2)).email, lea.email, 'la commande est à l\'adresse de Léa');
  // Celle qui paie devient la responsable principale ; Paul reste simple responsable (Tanguy, 09/12).
  assert.strictEqual(fam.createdBy, lea.uid);
  assert.deepStrictEqual(fam.admins, [paul.uid]);
  assert.strictEqual(fam.proprietaireEmail, lea.email);

  // Paul, lui, reprend son propre abonnement : il garde son client Stripe (mêmes factures, même historique).
  const { le: le2 } = await s.appeler('resilierAbonnement', { fid }, lea);
  s.avancer((le2 - Date.now()) / s.JOUR + 0.1);
  s.stripe.arreterALaDate(id2);
  await s.calme();
  await s.db.doc(`families/${fid}`).update({ 'abonnement.stripeCustomerId': clientDePaul });
  const { url: url3 } = await s.appeler('creerPaiement', { fid, formule: 'sim', tablette: 'incluse' }, paul);
  const session3 = s.stripe.etat.sessions.get(url3.split('/').pop());
  assert.strictEqual(session3.params.customer, clientDePaul);
  s.stripe.payerSession(session3.id, { email: paul.email });
  await s.calme();
  const apres = await famille(fid);
  assert.strictEqual(apres.createdBy, paul.uid, 'Paul paie de nouveau : il redevient le principal');
  assert.deepStrictEqual(apres.admins, [lea.uid]);
});

test('« Changer le payeur » dans l\'admin : le proche choisi devient responsable principal, la commande et Stripe passent à son adresse', async () => {
  const paul = await s.compte('Paul', 'paul@exemple.fr');
  const lea = await s.compte('Lea', 'lea@exemple.fr');
  const marc = await s.compte('Marc', 'marc@exemple.fr');
  const { id, fid } = await familleAbonnee(paul);
  await a.rejoindre(lea, fid);
  await a.rejoindre(marc, fid, { attente: true });
  await s.calme();
  const client = (await famille(fid)).abonnement.stripeCustomerId;

  // Réservé à Papote ; jamais pour une demande pas encore acceptée.
  await assert.rejects(s.appeler('gestionChangerPayeur', { fid, uid: lea.uid }, paul), /administrateur/);
  await assert.rejects(s.appeler('gestionChangerPayeur', { fid, uid: marc.uid }, a.TANGUY), /Acceptez d'abord/);
  assert.strictEqual((await famille(fid)).createdBy, paul.uid, 'rien n\'a changé');

  const r = await s.appeler('gestionChangerPayeur', { fid, uid: lea.uid, nom: 'Léa Durand' }, a.TANGUY);
  assert.deepStrictEqual(r, { ok: true, email: lea.email, commande: id, stripe: 'fait', carte: true });
  const fam = await famille(fid);
  assert.strictEqual(fam.createdBy, lea.uid);
  assert.deepStrictEqual(fam.admins, [paul.uid], 'l\'ancien payeur reste simple responsable');
  assert.strictEqual(fam.proprietaireEmail, lea.email);
  const c = await commande(id);
  assert.strictEqual(c.email, lea.email);
  assert.strictEqual(c.nom, 'Léa Durand');
  assert.strictEqual(c.payeurs.length, 1, 'trace du changement');
  assert.strictEqual(c.payeurs[0].avant.email, paul.email);
  const stripe = s.stripe.etat.clients.get(client);
  assert.strictEqual(stripe.email, lea.email, 'factures et reçus à la nouvelle adresse');
  assert.strictEqual(stripe.name, 'Léa Durand');
  assert.strictEqual((await famille(fid)).abonnement.statut, 'actif', 'l\'abonnement ne bouge pas');

  // L'ancien payeur (décédé, parti) peut maintenant être retiré ; Léa, elle, gère l'abonnement.
  await s.db.doc(`families/${fid}/members/${paul.uid}`).delete();
  await s.calme();
  assert.deepStrictEqual((await famille(fid)).admins, []);
  assert.ok((await s.appeler('resilierAbonnement', { fid }, lea)).le);
  // Rejoué (double appui) : même résultat, pas de deuxième trace inutile côté famille.
  await s.appeler('gestionChangerPayeur', { fid, uid: lea.uid }, a.TANGUY);
  assert.strictEqual((await famille(fid)).createdBy, lea.uid);
});

test('changement de payeur (admin, puis « Payer à la place ») : la commande prend un nouveau numéro, écrit au nouveau payeur seulement', async () => {
  const paul = await s.compte('Paul', 'paul@exemple.fr');
  const lea = await s.compte('Lea', 'lea@exemple.fr');
  const t = await a.tablettePreparee();
  const { session, abonnement: id } = await a.commanderEtPayer({ email: paul.email });
  await a.preparerEtEnvoyer(id, t);
  await a.afficherCode(t);
  const fid = await a.installer(paul, t);
  await a.rejoindre(lea, fid);
  await s.calme();
  const affiche = (c) => `${c.slice(0, 4)}-${c.slice(4)}`;
  const surLeSite = (email, code) => s.requete('resilierSansCompte', { corps: { email, code }, depuis: '198.51.100.45' });
  const merci = () => s.requete('codeCommande', { query: { session } });
  const premier = (await commande(id)).code;
  assert.strictEqual((await merci()).json.code, affiche(premier));

  // Même payeur : rien ne change, et aucun e-mail.
  s.boite.length = 0;
  await s.appeler('gestionChangerPayeur', { fid, uid: paul.uid }, a.TANGUY);
  assert.strictEqual((await commande(id)).code, premier);
  assert.strictEqual(s.boite.length, 0);

  await s.appeler('gestionChangerPayeur', { fid, uid: lea.uid }, a.TANGUY);
  const c = await commande(id);
  assert.notStrictEqual(c.code, premier);
  assert.strictEqual(c.payeurs.at(-1).avant.code, premier, 'l\'ancien numéro reste dans l\'historique');
  assert.deepStrictEqual(s.boite.map((m) => m.a), [lea.email]);
  assert.ok(s.boite[0].texte.includes(affiche(c.code)));
  assert.strictEqual((await surLeSite(lea.email, premier)).statut, 404);
  assert.strictEqual((await surLeSite(paul.email, premier)).statut, 404);
  assert.strictEqual((await surLeSite(lea.email, affiche(c.code))).statut, 200, 'le nouveau payeur, avec son numéro');
  const client = (await s.lire(`families/${fid}`)).abonnement.stripeCustomerId;
  assert.strictEqual((await s.stripe.api.customers.retrieve(client)).invoice_settings.custom_fields[0].value, affiche(c.code), 'les prochaines factures portent le nouveau numéro');
  assert.deepStrictEqual((await s.appeler('gestionDonnees', {}, a.TANGUY)).commandes.find((x) => x.id === id).anciensCodes, [premier]);
  assert.strictEqual((await merci()).statut, 404, 'la page « Merci » du premier paiement ne donne plus rien');

  // Paul reprend le paiement depuis l'appli : encore un nouveau numéro, dans son e-mail, pas dans celui de Léa.
  s.boite.length = 0;
  const { url } = await s.appeler('payerALaPlace', { fid }, paul);
  s.stripe.mettreSaCarte(url.split('/').pop(), { nom: 'Paul Durand' });
  await s.calme();
  const apres = (await commande(id)).code;
  assert.ok(![premier, c.code].includes(apres));
  assert.ok(s.boite.find((m) => m.a === paul.email).texte.includes(affiche(apres)));
  assert.ok(!s.boite.find((m) => m.a === lea.email).texte.includes(affiche(apres)));
  assert.match(s.boite.find((m) => m.a === lea.email).texte, /plus de carte à ajouter/, 'la sienne était encore attendue');
});

test('demande refusée, puis redemandée avec le code famille : les responsables sont prévenus de nouveau', async () => {
  const julie = await s.compte('Julie', 'julie@exemple.fr');
  const marc = await s.compte('Marc', 'marc@exemple.fr');
  const t = await a.tablettePreparee();
  await a.afficherCode(t);
  const fid = await a.installer(julie, t);
  await s.appeler('gestionFamilleOfferte', { fid, offerte: true }, a.TANGUY);
  await a.rejoindre(marc, fid, { attente: true });
  await s.calme();
  assert.strictEqual(demandes(julie.uid).length, 1, 'première demande : Julie est prévenue');
  // Julie refuse (la fiche est supprimée), Marc redemande.
  await s.db.doc(`families/${fid}/members/${marc.uid}`).delete();
  await s.calme();
  await a.rejoindre(marc, fid, { attente: true });
  await s.calme();
  assert.strictEqual(demandes(julie.uid).length, 2, 'deuxième demande : Julie est prévenue de nouveau');

  // Accepté, retiré plus tard, puis il redemande : prévenue encore.
  await s.db.doc(`families/${fid}/members/${marc.uid}`).update({ status: 'active' });
  await s.calme();
  await s.db.doc(`families/${fid}/members/${marc.uid}`).delete();
  await s.calme();
  await a.rejoindre(marc, fid, { attente: true });
  await s.calme();
  assert.strictEqual(demandes(julie.uid).length, 3);
});

test('famille offerte qui devient payante en gardant sa tablette : plus rien « à récupérer », la tablette passe sur la commande payée', async () => {
  const julie = await s.compte('Julie', 'julie@exemple.fr');
  const t = await a.tablettePreparee();
  const { id: offerte } = await s.appeler('gestionCommandeOfferte', { nom: 'Mamie B', formule: 'sim', tablette: t.fiche }, a.TANGUY);
  await a.preparerEtEnvoyer(offerte, t);
  await a.afficherCode(t);
  const fid = await a.installer(julie, t);
  assert.strictEqual((await famille(fid)).abonnement.statut, 'offert');
  // Tant qu'elle est offerte, pas de paiement possible depuis l'appli.
  await assert.rejects(s.appeler('creerPaiement', { fid, formule: 'sim', tablette: 'incluse' }, julie), /déjà un abonnement/);

  // Papote arrête l'offert, la tablette reste chez la personne.
  await s.appeler('gestionFamilleOfferte', { fid, offerte: false, recupere: false }, a.TANGUY);
  assert.strictEqual((await famille(fid)).abonnement.statut, 'aucun');
  assert.strictEqual((await commande(offerte)).restitution.statut, 'a-recuperer');

  // Julie s'abonne depuis l'appli : tablette déjà là.
  const { url } = await s.appeler('creerPaiement', { fid, formule: 'sim', tablette: 'incluse' }, julie);
  const session = s.stripe.etat.sessions.get(url.split('/').pop());
  assert.strictEqual(session.params.metadata.dejaInstallee, '1');
  const { abonnement: id } = s.stripe.payerSession(session.id, { email: julie.email });
  await s.calme();
  assert.strictEqual((await famille(fid)).abonnement.statut, 'actif');
  const ancienne = await commande(offerte);
  assert.strictEqual(ancienne.restitution.statut, 'annulee', 'plus rien à récupérer : la tablette sert l\'abonnement payant');
  assert.strictEqual(ancienne.restitution.reprisePar, id);
  const fiche = await s.lire(`stock/${t.fiche}`);
  assert.strictEqual(fiche.commande, id, 'la tablette est sur la commande payée');
  assert.strictEqual(fiche.etat, 'chez-client');
});

test('seul dans sa famille, celui qui a payé supprime son compte après l\'arrêt, puis revient : la famille n\'a pas de propriétaire fantôme, il la retrouve', async () => {
  const paul = await s.compte('Paul', 'paul.retour@exemple.fr');
  const { id, fid } = await familleAbonnee(paul);
  assert.strictEqual((await famille(fid)).createdBy, paul.uid);
  const { le } = await s.appeler('resilierAbonnement', { fid }, paul);
  s.avancer((le - Date.now()) / s.JOUR + 0.1);
  s.stripe.arreterALaDate(id);
  await s.calme();

  assert.deepStrictEqual(await s.appeler('supprimerMonCompte', {}, paul), { familles: 1 });
  await s.calme();
  assert.strictEqual((await famille(fid)).createdBy, null, 'plus de propriétaire, plutôt qu\'un compte effacé');

  // Il revient avec la même adresse (nouveau compte) et le code famille : il redevient responsable, sans attendre personne.
  const paul2 = await s.compte('Paul', 'paul.retour@exemple.fr');
  await a.rejoindre(paul2, fid, { attente: true });
  await s.calme();
  assert.strictEqual((await famille(fid)).createdBy, paul2.uid);
  assert.strictEqual((await s.lire(`families/${fid}/members/${paul2.uid}`)).status, 'active');
});

test('« Payer à la place de… » dans l\'appli : rien ne change avant la carte ; ensuite Léa est responsable principale, sa carte est prélevée, les factures sont à son nom, Paul reste responsable et reçoit un e-mail', async () => {
  const paul = await s.compte('Paul', 'paul.place@exemple.fr');
  const lea = await s.compte('Lea', 'lea.place@exemple.fr');
  const zoe = await s.compte('Zoe', 'zoe.place@exemple.fr');
  const { id, fid } = await familleAbonnee(paul);
  await a.rejoindre(lea, fid);
  await a.rejoindre(zoe, fid);
  await s.db.doc(`families/${fid}`).update({ admins: [lea.uid] });
  const client = (await famille(fid)).abonnement.stripeCustomerId;
  const carteDePaul = s.stripe.etat.clients.get(client).moyen.id;

  // Ni un simple proche, ni celui qui paie déjà.
  await assert.rejects(s.appeler('payerALaPlace', { fid }, zoe));
  await assert.rejects(s.appeler('payerALaPlace', { fid }, paul), /déjà vous/);

  // Léa ouvre la page Stripe, puis la referme sans rien mettre : rien n'a changé.
  const { url } = await s.appeler('payerALaPlace', { fid }, lea);
  await s.calme();
  assert.strictEqual((await famille(fid)).createdBy, paul.uid);
  assert.strictEqual((await s.lire(`commandes/${id}`)).email, 'paul.place@exemple.fr');

  // Elle met sa carte.
  s.boite.length = 0;
  s.stripe.mettreSaCarte(url.split('/').pop(), { nom: 'Léa Durand' });
  await s.calme();
  const fam = await famille(fid);
  assert.strictEqual(fam.createdBy, lea.uid);
  assert.deepStrictEqual(fam.admins, [paul.uid]);
  assert.strictEqual(fam.proprietaireEmail, 'lea.place@exemple.fr');
  assert.strictEqual(fam.paiement.moyen, 'carte');
  const c = await s.lire(`commandes/${id}`);
  assert.strictEqual(c.email, 'lea.place@exemple.fr');
  assert.strictEqual(c.nom, 'Léa Durand');
  const fiche = s.stripe.etat.clients.get(client);
  assert.strictEqual(fiche.email, 'lea.place@exemple.fr');
  assert.strictEqual(fiche.name, 'Léa Durand');
  assert.notStrictEqual(fiche.moyen.id, carteDePaul, 'la carte prélevée est celle de Léa');
  const restants = (await s.stripe.api.paymentMethods.list({ customer: client })).data.map((m) => m.id);
  assert.deepStrictEqual(restants, [fiche.moyen.id], 'la carte de Paul a quitté la fiche');

  // Un e-mail à chacun, une seule fois.
  const pour = (adresse) => s.boite.filter((m) => m.a === adresse).map((m) => m.sujet);
  assert.deepStrictEqual(pour('paul.place@exemple.fr'), ['Vous ne payez plus l\'abonnement Papote']);
  assert.deepStrictEqual(pour('lea.place@exemple.fr'), ['Vous payez maintenant l\'abonnement Papote']);

  // Paul, redevenu simple responsable, peut reprendre le paiement de la même façon ; Léa ne peut plus (c'est elle).
  await assert.rejects(s.appeler('payerALaPlace', { fid }, lea), /déjà vous/);
  assert.ok((await s.appeler('payerALaPlace', { fid }, paul)).url);
});
