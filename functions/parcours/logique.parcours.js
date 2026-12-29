// Logique des parcours (Tanguy, 2026-10-27) : remise en main propre, impayé et suspension prévenus, pas de
// deuxième abonnement, reprise d'un abonnement résilié sans mise en service, payeur responsable, colis revenu,
// SOS qui n'atteint aucun téléphone, pause hospitalisation sans alerte.

const test = require('node:test');
const assert = require('node:assert');
const s = require('./simulation');
const a = require('./acteurs');
const { brancher, mailsA, commande } = require('./commun');
const regles = require('../abonnement');

brancher();

const famille = (fid) => s.lire(`families/${fid}`);
const alertes = () => s.notifications.filter((n) => n.type === 'alerte');

// Commande payée par `acheteur`, tablette envoyée puis installée par `proche` : { id, fid, t }.
async function familleAbonnee(acheteur, proche = acheteur) {
  const t = await a.tablettePreparee();
  const { abonnement: id } = await a.commanderEtPayer({ email: acheteur.email });
  await a.preparerEtEnvoyer(id, t);
  s.avancer(2);
  await a.afficherCode(t);
  const fid = await a.installer(proche, t);
  assert.strictEqual((await famille(fid)).abonnement.statut, 'actif');
  return { id, fid, t };
}

// Premier mois écoulé : l'abonnement est « active » chez Stripe, un mois prélevé.
async function premierMoisPasse(id) {
  s.avancer(31);
  s.stripe.finirEssai(id);
  await s.calme();
}

test('remise en main propre : envoyée et reçue le jour même, e-mail « chez vous », 30 jours pour changer d\'avis', async () => {
  const paul = await s.compte('Paul', 'paul@exemple.fr');
  const t = await a.tablettePreparee();
  const { abonnement: id } = await a.commanderEtPayer({ email: paul.email });
  await s.appeler('gestionStock', { action: 'modifier', id: t.fiche, champs: { commande: id } }, a.TANGUY);
  await a.simSurTablette(t);
  s.boite.length = 0;
  s.avancer(10);
  const r = await s.appeler('tabletteEnvoyee', { commande: id, mainPropre: true }, a.TANGUY);
  assert.strictEqual(r.lien, null, 'pas de lien de suivi');
  await s.appeler('gestionStock', { action: 'modifier', id: t.fiche, champs: { etat: 'envoyee', commande: id } }, a.TANGUY);
  await s.calme();
  const c = await commande(id);
  assert.strictEqual(c.expedition, 'envoyee');
  assert.strictEqual(c.remise, 'main-propre');
  assert.strictEqual(c.suivi, undefined);
  assert.strictEqual(c.preparation.recuPar, 'remise en main propre');
  assert.deepStrictEqual(mailsA(paul.email), ['Votre tablette Papote est chez vous']);
  // Reçue aujourd'hui : 30 jours pour changer d'avis à partir de maintenant, puis premier prélèvement.
  const abo = s.stripe.etat.abonnements.get(id);
  const attendu = (Date.now() + 30 * s.JOUR) / 1000;
  assert.ok(Math.abs(abo.trial_end - attendu) < 3600, `premier prélèvement à J+30 (${abo.trial_end} ≠ ${attendu})`);
  assert.ok(regles.retractationPossible(c, Date.now() + 29 * s.JOUR));
  assert.ok(!regles.retractationPossible(c, Date.now() + 31 * s.JOUR));
  await assert.rejects(s.appeler('tabletteEnvoyee', { commande: id, mainPropre: true }, a.TANGUY), /déjà envoyée/);
  assert.strictEqual(mailsA(paul.email).length, 1, 'un seul e-mail');
});

test('prélèvement refusé : responsables prévenus, pause 7 jours plus tard, pas de 2e abonnement, tout revient au règlement', async () => {
  const paul = await s.compte('Paul', 'paul@exemple.fr');
  const julie = await s.compte('Julie', 'julie@exemple.fr');
  const { id, fid } = await familleAbonnee(paul, julie);
  await premierMoisPasse(id);
  s.boite.length = 0;
  s.notifications.length = 0;

  s.avancer(30);
  s.stripe.banqueRefusePrelevement(id);
  await s.calme();
  let fam = await famille(fid);
  assert.strictEqual(fam.abonnement.statut, 'impaye');
  assert.strictEqual(alertes().length, 1, 'une notification « paiement échoué »');
  const [avis] = alertes();
  assert.match(avis.titre, /paiement de Papote n'a pas abouti/);
  assert.deepStrictEqual(avis.uids, [julie.uid], 'aux responsables de la famille');
  assert.strictEqual(avis.fid, fid, 'l\'appli ouvre la bonne famille');
  assert.deepStrictEqual(mailsA(paul.email), ['Le paiement de Papote n\'a pas abouti'], 'e-mail à l\'adresse de la commande');
  // A4 (12/11) : le bouton ouvre la page Abonnement de l'appli, là où se trouve « Régler le paiement ».
  assert.match(s.boite.find((m) => m.a === paul.email).texte, /Régler le paiement : https:\/\/app\.mapapote\.fr\/\?abonnement=1/);

  s.avancer(8);
  await s.tache('finDeGrace');
  await s.calme();
  fam = await famille(fid);
  assert.strictEqual(fam.abonnement.statut, 'suspendu');
  assert.ok(fam.abonnement.suspenduLe, 'date de suspension (À faire : « suspendue depuis N jours »)');
  assert.strictEqual(alertes().length, 2, 'notification « Papote est en pause »');
  assert.match(alertes()[1].titre, /en pause/);
  assert.deepStrictEqual(mailsA(paul.email), ['Le paiement de Papote n\'a pas abouti', 'Papote est en pause']);
  await s.tache('finDeGrace');
  await s.calme();
  assert.strictEqual(alertes().length, 2, 'pas prévenu deux fois');

  // Plus de deuxième abonnement (60 € de plus, dette oubliée) : le retard se règle dans le portail Stripe.
  await assert.rejects(s.appeler('creerPaiement', { fid, formule: 'wifi', tablette: 'incluse' }, julie), /Réglez d'abord le paiement/);
  assert.strictEqual(s.stripe.etat.abonnements.size, 1);

  s.stripe.banqueAccepteEnRetard(id);
  await s.calme();
  fam = await famille(fid);
  assert.strictEqual(fam.abonnement.statut, 'actif', 'réglé : tout revient');
  assert.strictEqual(alertes().length, 2, 'rien de plus à dire');
});

test('suspendue depuis 30 jours : Tanguy arrête l\'abonnement, pas de dernier mois en plus de la dette, retour de la tablette demandé', async () => {
  const paul = await s.compte('Paul', 'paul@exemple.fr');
  const { id, fid } = await familleAbonnee(paul);
  await premierMoisPasse(id);
  s.avancer(30);
  s.stripe.banqueRefusePrelevement(id);
  await s.calme();
  s.avancer(8);
  await s.tache('finDeGrace');
  await s.calme();
  s.avancer(31);
  assert.ok(regles.suspendueDepuisTrop((await famille(fid)).abonnement, Date.now()), 'ligne À faire : demander le retour');
  s.boite.length = 0;

  const { le } = await s.appeler('resilierAbonnement', { fid }, a.TANGUY);
  await s.calme();
  s.avancer((le - Date.now()) / s.JOUR + 0.1);
  s.stripe.arreterALaDate(id);
  await s.calme();
  const c = await commande(id);
  assert.strictEqual((await famille(fid)).abonnement.statut, 'resilie');
  assert.strictEqual(c.dernierMois.statut, 'aucun', 'pas de dernier mois prélevé');
  assert.strictEqual(c.dernierMois.facture, undefined);
  assert.strictEqual(c.restitution.statut, 'attendue');
  assert.ok(mailsA(paul.email).some((m) => /rendre la tablette/i.test(m)), 'e-mail de retour');
});

test('deux commandes pour la même famille : « Arrêter » et « Reprendre » dans l\'admin visent la commande choisie, pas celle de la famille', async () => {
  const paul = await s.compte('Paul', 'paul@exemple.fr');
  const { id, fid } = await familleAbonnee(paul);
  await premierMoisPasse(id);
  // Deuxième commande payée par Paul, reliée à la même famille (Tanguy, 30/10 : 8X9K-EB7T et EJ4N-DVBA).
  const { abonnement: id2 } = await a.commanderEtPayer({ email: paul.email });
  await a.commandeDAvant(id2);
  await s.db.doc(`commandes/${id2}`).update({ fid });
  // Tablette partie : avant, « Arrêter » est refusé (il faut annuler la commande).
  await a.preparerEtEnvoyer(id2, await a.tablettePreparee());
  const ligne = async (x) => (await s.appeler('gestionDonnees', {}, a.TANGUY)).commandes.find((c) => c.id === x);

  // Seul Tanguy choisit une commande précise, et seulement une commande de cette famille.
  await assert.rejects(s.appeler('resilierAbonnement', { fid, commande: id2 }, paul), /Réservé à Papote/);
  const autre = await familleAbonnee(await s.compte('Léa', 'lea@exemple.fr'));
  await assert.rejects(s.appeler('resilierAbonnement', { fid, commande: autre.id, par: 'papote' }, a.TANGUY), /pas reliée à cette famille/);

  const { le } = await s.appeler('resilierAbonnement', { fid, commande: id2, par: 'papote' }, a.TANGUY);
  await s.calme();
  assert.strictEqual(s.stripe.etat.abonnements.get(id2).cancel_at, Math.ceil(le / 1000), 'la 2e commande s\'arrête');
  assert.strictEqual(s.stripe.etat.abonnements.get(id).cancel_at, null, 'celle de la famille continue');
  const fam = await famille(fid);
  assert.strictEqual(fam.abonnement.stripeSubscriptionId, id);
  assert.strictEqual(fam.abonnement.statut, 'actif');
  assert.strictEqual(fam.abonnement.resiliationLe, null);
  assert.ok((await ligne(id2)).resiliationLe, 'admin : arrêt prévu sur la 2e commande');
  assert.strictEqual((await ligne(id)).resiliationLe, null, 'admin : rien sur la commande de la famille');

  await s.appeler('annulerResiliation', { fid, commande: id2 }, a.TANGUY);
  await s.calme();
  assert.strictEqual(s.stripe.etat.abonnements.get(id2).cancel_at, null, 'reprise de la 2e commande');
  assert.strictEqual((await ligne(id2)).resiliationLe, null);

  // Sans commande précise : toujours l'abonnement de la famille (appli du client).
  await s.appeler('resilierAbonnement', { fid }, paul);
  await s.calme();
  assert.ok(s.stripe.etat.abonnements.get(id).cancel_at);
  assert.strictEqual(s.stripe.etat.abonnements.get(id2).cancel_at, null);
  assert.ok((await ligne(id)).resiliationLe);
});

test('résiliation : la tablette peut être renvoyée tout de suite ; sans adresse, l\'appli la demande et le QR code se crée', async () => {
  await s.db.doc('gestion/reglages').set({ expediteur: { nom: 'Papote', adresse: '1 rue de test', cp: '07000', ville: 'Privas' } }, { merge: true });
  const paul = await s.compte('Paul', 'paul@exemple.fr');
  const { id, fid } = await familleAbonnee(paul);
  await premierMoisPasse(id);
  s.boite.length = 0;
  const { le } = await s.appeler('resilierAbonnement', { fid }, paul);
  await s.calme();
  const mailArret = s.boite.find((m) => m.a === paul.email && /résiliation/i.test(m.sujet));
  assert.ok(mailArret && /Je renvoie la tablette/.test(mailArret.texte), 'e-mail : renvoyer dès maintenant');
  assert.doesNotMatch(mailArret.texte, /attendre ce jour/);
  assert.strictEqual((await s.appeler('finDeContrat', { fid }, paul)).retourAnticipe, true);

  // Commande sans adresse (Tanguy, 30/10 : tablette jumelée sans livraison) : l'appli demande l'adresse (Tanguy, 31/10 :
  // Mondial Relay toujours possible), rien n'est bloqué ni payé chez Sendcloud avant.
  await s.db.doc(`commandes/${id}`).update({ livraison: null });
  assert.strictEqual((await s.appeler('finDeContrat', { fid }, paul)).adresse, false, 'l\'appli sait qu\'il faut l\'adresse');
  await assert.rejects(s.appeler('renvoyerTablette', { fid }, paul), (e) => /Indiquez votre adresse/.test(e.message) && e.details && e.details.adresse === true);
  await assert.rejects(s.appeler('renvoyerTablette', { fid, adresse: { rue: '3 place Bellecour', cp: '6900', ville: 'Lyon' } }, paul), /5 chiffres/);
  await assert.rejects(s.appeler('renvoyerTablette', { fid, adresse: { rue: '', cp: '69002', ville: 'Lyon' } }, paul), /numéro et la rue/);
  let c = await commande(id);
  assert.strictEqual(c.restitution.statut, 'attendue');
  assert.strictEqual(c.restitution.anticipe, true);
  assert.strictEqual(c.restitution.qrDemandeLe, undefined, 'pas bloqué deux minutes');
  assert.strictEqual(s.sendcloud.colis.size, 0, 'aucune étiquette payée sans adresse');

  const qr = await s.appeler('renvoyerTablette', { fid, adresse: { rue: ' 3  place Bellecour ', cp: '69002', ville: 'Lyon' } }, paul);
  assert.ok(qr.qr && qr.etiquette, 'QR code créé avec l\'adresse donnée');
  const colis = [...s.sendcloud.colis.values()][0];
  assert.strictEqual(colis.de.address_line_1, '3 place Bellecour');
  assert.strictEqual(colis.de.postal_code, '69002');
  c = await commande(id);
  assert.deepStrictEqual(c.retourAdresse, { rue: '3 place Bellecour', cp: '69002', ville: 'Lyon' });
  assert.ok(Math.abs(c.restitution.avant.toMillis() - regles.limiteRestitution(le)) < 60e3, 'même date limite qu\'à l\'arrêt');
});

test('abonnement résilié, tablette encore là : reprise sans les 60 €, retour attendu annulé, tablette rattachée', async () => {
  const paul = await s.compte('Paul', 'paul@exemple.fr');
  const julie = await s.compte('Julie', 'julie@exemple.fr');
  const { id, fid, t } = await familleAbonnee(paul, julie);
  await premierMoisPasse(id);
  const { le } = await s.appeler('resilierAbonnement', { fid }, julie);
  await s.calme();
  s.avancer((le - Date.now()) / s.JOUR + 0.1);
  s.stripe.arreterALaDate(id);
  await s.calme();
  assert.strictEqual((await famille(fid)).abonnement.statut, 'resilie');
  assert.strictEqual((await commande(id)).restitution.statut, 'attendue');

  const { url } = await s.appeler('creerPaiement', { fid, formule: 'wifi', tablette: 'incluse' }, julie);
  const session = url.split('/').pop();
  const params = s.stripe.etat.sessions.get(session).params;
  assert.strictEqual(params.line_items.length, 1, 'l\'abonnement seul, pas de mise en service');
  assert.strictEqual(params.metadata.reprise, '1');
  assert.ok(Math.abs(Number(params.subscription_data.metadata.premier) * 1000 - (Date.now() + 30 * s.JOUR)) < 3600e3, 'premier prélèvement à 30 jours');
  assert.match(params.custom_text.submit.message, /^Rien à régler aujourd'hui/);
  const { abonnement: id2 } = s.stripe.payerSession(session, { email: paul.email });
  await s.calme();
  assert.notStrictEqual(id2, id);

  const fam = await famille(fid);
  assert.strictEqual(fam.abonnement.statut, 'actif');
  assert.strictEqual(fam.abonnement.stripeSubscriptionId, id2);
  const ancienne = await commande(id);
  assert.strictEqual(ancienne.restitution.statut, 'annulee', 'plus rien à rendre');
  assert.strictEqual(ancienne.restitution.motif, 'reprise');
  assert.strictEqual(ancienne.restitution.reprisePar, id2);
  const nouvelle = await commande(id2);
  assert.strictEqual(nouvelle.reprise, true);
  assert.strictEqual(nouvelle.fid, fid);
  assert.strictEqual(nouvelle.restitution, undefined);
  const fiche = await s.lire(`stock/${t.fiche}`);
  assert.strictEqual(fiche.commande, id2, 'la tablette suit la nouvelle commande');
  assert.strictEqual(fiche.fid, fid);
  assert.ok(!regles.retractationPossible(nouvelle, Date.now()), 'rien à annuler : pas de mise en service payée');

  // 30 jours plus tard : la tâche des restitutions ne prélève pas les 150 € de l'ancienne commande.
  s.avancer(31);
  await s.tache('restitutions');
  const apres = (await commande(id)).restitution;
  assert.strictEqual(apres.statut, 'annulee');
  assert.strictEqual(apres.paiement, undefined, 'aucun prélèvement de matériel');
});

test('celui qui a payé rejoint la famille installée par un autre : responsable aussi, le propriétaire ne change pas', async () => {
  const paul = await s.compte('Paul', 'paul@exemple.fr');
  const julie = await s.compte('Julie', 'julie@exemple.fr');
  const { fid } = await familleAbonnee(paul, julie);
  let fam = await famille(fid);
  assert.strictEqual(fam.createdBy, julie.uid);
  assert.ok(!(fam.admins || []).includes(paul.uid), 'Paul n\'est pas encore dans la famille');
  await a.rejoindre(paul, fid);
  await s.calme();
  fam = await famille(fid);
  assert.ok(fam.admins.includes(paul.uid), 'Paul, qui paie, est responsable');
  assert.strictEqual(fam.createdBy, julie.uid, 'Julie, qui a installé, reste propriétaire');
  // Plus de notification « X a rejoint la famille » (Tanguy, 10/12) : l'arrivée reste dans la cloche de l'appli.
  assert.ok(!s.notifications.some((n) => n.fid === fid && /a rejoint/.test(n.titre || '')), 'pas de notification « a rejoint »');
});

test('l\'acheteur installe lui-même une tablette pas reconnue : sa commande est reliée par son e-mail, sans code', async () => {
  const paul = await s.compte('Paul', 'paul@exemple.fr');
  const { abonnement: id } = await a.commanderEtPayer({ email: paul.email });
  await a.commandeDAvant(id); // commande d'avant la famille préparée
  const t = { serie: 'INCONNUE2', tabletUid: 'tablette-inconnue2', callsUid: 'appels-inconnue2' };
  await a.afficherCode(t);
  s.boite.length = 0;
  const fid = await a.installer(paul, t);
  const fam = await famille(fid);
  assert.strictEqual(fam.abonnement.statut, 'actif');
  assert.strictEqual((await commande(id)).fid, fid);
  assert.deepStrictEqual(mailsA('contact@mapapote.fr'), [], 'rien à faire pour Tanguy');
});

// Secours « tablette pas reconnue scannée par celui qui a payé » retiré le 12/11 (A29) : voir mise-en-route.parcours.js (L2).

test('famille préparée nommée pendant que la tablette entre : sa fiche prend quand même le nom de la famille', async () => {
  const paul = await s.compte('Paul', 'paul@exemple.fr');
  const t = await a.tablettePreparee();
  const { abonnement: id } = await a.commanderEtPayer({ email: paul.email });
  const { fid } = await commande(id);
  await a.entrerParInvitation(paul, fid);
  await a.preparerEtEnvoyer(id, t);
  // La tablette affiche son code avant le nom : jumelage confirmé sans nom (« Tablette »)…
  await a.afficherCode(t);
  assert.strictEqual((await s.lire(`pairings/${t.code}`)).familyName, '');
  // … Paul donne le nom, puis seulement la tablette écrit sa fiche (elle relit toutes les 4 s).
  await s.appeler('nommerFamillePreparee', { fid, nom: 'Mamie Emma' }, paul);
  await a.entrerDansLaFamille(t);
  for (const uid of [t.tabletUid, t.callsUid]) {
    assert.strictEqual((await s.lire(`families/${fid}/members/${uid}`)).name, 'Mamie Emma', 'pas « Tablette »');
  }
  // Nommée avant l'arrivée : la tablette prend le nom par le jumelage.
  const julie = await s.compte('Julie', 'julie@exemple.fr');
  const t2 = await a.tablettePreparee();
  const { abonnement: id2 } = await a.commanderEtPayer({ email: julie.email });
  const fid2 = (await commande(id2)).fid;
  await a.entrerParInvitation(julie, fid2);
  await s.appeler('nommerFamillePreparee', { fid: fid2, nom: 'Papi Jo' }, julie);
  await a.preparerEtEnvoyer(id2, t2);
  await a.afficherCode(t2);
  assert.strictEqual((await s.lire(`pairings/${t2.code}`)).familyName, 'Papi Jo');
  await a.entrerDansLaFamille(t2);
  assert.strictEqual((await s.lire(`families/${fid2}/members/${t2.tabletUid}`)).name, 'Papi Jo');
});

test('famille préparée : tablette perdue en route refusée, la tablette de remplacement entre seule dans la même famille', async () => {
  const paul = await s.compte('Paul', 'paul@exemple.fr');
  const t1 = await a.tablettePreparee();
  const { abonnement: id } = await a.commanderEtPayer({ email: paul.email });
  const { fid } = await commande(id);
  await a.preparerEtEnvoyer(id, t1);
  // Colis perdu : Tanguy note la tablette « Perdue » et relie une autre tablette à la même commande.
  await s.appeler('gestionStock', { action: 'modifier', id: t1.fiche, champs: { etat: 'perdue' } }, a.TANGUY);
  const t2 = await a.tablettePreparee();
  // Pas de départ sans carte SIM avec numéro (Tanguy, 8/11) : refusé, puis accepté une fois la carte reliée.
  await assert.rejects(s.appeler('gestionStock', { action: 'modifier', id: t2.fiche, champs: { commande: id, etat: 'envoyee' } }, a.TANGUY),
    /Reliez d'abord une carte SIM/);
  await a.simSurTablette(t2);
  await s.appeler('gestionStock', { action: 'modifier', id: t2.fiche, champs: { commande: id, etat: 'envoyee' } }, a.TANGUY);
  await s.calme();
  // La tablette perdue, allumée par quelqu'un d'autre : aucune famille.
  await a.afficherCode(t1);
  assert.strictEqual((await s.lire(`pairings/${t1.code}`)).status, 'waiting', 'tablette perdue : pas de famille');
  assert.ok(!(await s.lire(`pairings/${t1.code}`)).fid);
  await a.afficherCode(t2);
  const p = await s.lire(`pairings/${t2.code}`);
  assert.strictEqual(p.status, 'confirmed');
  assert.strictEqual(p.fid, fid, 'la remplaçante entre dans la famille de la commande');
  await a.entrerDansLaFamille(t2);
  assert.strictEqual((await s.lire(`stock/${t2.fiche}`)).fid, fid);
});

test('deux commandes en attente au même e-mail : rien n\'est relié tout seul, Tanguy est prévenu', async () => {
  const paul = await s.compte('Paul', 'paul@exemple.fr');
  await a.commanderEtPayer({ email: paul.email });
  await a.commanderEtPayer({ email: paul.email });
  const t = { serie: 'INCONNUE3', tabletUid: 'tablette-inconnue3', callsUid: 'appels-inconnue3' };
  await a.afficherCode(t);
  s.boite.length = 0;
  const fid = await a.installer(paul, t);
  const fam = await famille(fid);
  assert.strictEqual(fam.abonnement.statut, 'installation', 'rien de bloqué pendant 48 h');
  assert.ok(fam.abonnement.toleranceJusqua);
  assert.ok(mailsA('contact@mapapote.fr').some((m) => /sans commande reliée/.test(m)));
});

test('colis jamais retiré : Tanguy prévenu par e-mail à J+20, « Colis revenu » annule, rembourse et rend la tablette au stock', async () => {
  const paul = await s.compte('Paul', 'paul@exemple.fr');
  const t = await a.tablettePreparee();
  const { abonnement: id } = await a.commanderEtPayer({ email: paul.email });
  await a.preparerEtEnvoyer(id, t);
  s.boite.length = 0;
  s.avancer(20.1);
  await s.tache('rappelsJumelage');
  assert.ok(mailsA('contact@mapapote.fr').some((m) => /pas installée 20 jours/.test(m)), 'e-mail à Tanguy');
  await s.tache('rappelsJumelage');
  assert.strictEqual(mailsA('contact@mapapote.fr').length, 1, 'une seule fois');

  await assert.rejects(s.appeler('gestionAnnulerCommande', { commande: id }, a.TANGUY), /déjà partie/);
  const r = await s.appeler('gestionAnnulerCommande', { commande: id, colisRevenu: true }, a.TANGUY);
  assert.strictEqual(r.rembourse, 6000);
  await s.calme();
  assert.strictEqual(s.stripe.rembourse(id), 6000);
  const c = await commande(id);
  assert.strictEqual(c.expedition, 'annulee');
  assert.strictEqual(c.annulation, 'colis-revenu');
  const fiche = await s.lire(`stock/${t.fiche}`);
  assert.strictEqual(fiche.etat, 'revenue', 'à vérifier avant de repartir');
  assert.strictEqual(fiche.commande, null);
  assert.ok(mailsA(paul.email).includes('Votre colis Papote nous est revenu'), 'le client est prévenu (son propre e-mail, A4)');
});

test('appel ou SOS qui n\'atteint aucun téléphone : tous les proches prévenus par e-mail', async () => {
  const julie = await s.compte('Julie', 'julie@exemple.fr');
  const paul = await s.compte('Paul', 'paul@exemple.fr');
  const t = await a.tablettePreparee();
  await a.afficherCode(t);
  const fid = await a.installer(julie, t);
  await s.appeler('gestionFamilleOfferte', { fid, offerte: true }, a.TANGUY);
  await a.rejoindre(paul, fid);
  await s.calme();
  s.reglages.telephones = false;
  s.boite.length = 0;

  const cid = await a.appelerDepuisLaTablette(t, { sos: 1 });
  await s.calme();
  assert.deepStrictEqual(mailsA(julie.email), ['SOS de Mamie Emma : l\'appli n\'a fait sonner aucun téléphone']);
  assert.deepStrictEqual(mailsA(paul.email), ['SOS de Mamie Emma : l\'appli n\'a fait sonner aucun téléphone']);
  await s.db.doc(`families/${fid}/calls/${cid}`).update({ state: 'missed' });
  await s.calme();
  const cid2 = await a.appelerDepuisLaTablette(t, { sos: 2 });
  await s.calme();
  assert.strictEqual(mailsA(paul.email).length, 1, 'pas de 2e e-mail au 2e essai, qui suit de près');
  await s.db.doc(`families/${fid}/calls/${cid2}`).update({ state: 'missed' });
  await s.calme();
  assert.strictEqual(mailsA(paul.email).length, 2, 'l\'alerte SOS sans réponse part aussi par e-mail');

  s.boite.length = 0;
  await a.appelerDepuisLaTablette(t, { vers: julie });
  await s.calme();
  assert.deepStrictEqual(mailsA(julie.email), ['Mamie Emma a appelé, l\'appli n\'a fait sonner aucun téléphone']);
  assert.deepStrictEqual(mailsA(paul.email), [], 'appel à Julie seulement');
  // Mamie réessaie tout de suite (Tanguy, 14/12) : pas un 2e e-mail identique ; Paul, appelé pour la 1re fois, l'a.
  await a.appelerDepuisLaTablette(t, { vers: julie });
  await s.calme();
  assert.strictEqual(mailsA(julie.email).length, 1, 'un seul e-mail par proche toutes les 12 h pour un appel ordinaire');
  await a.appelerDepuisLaTablette(t, { vers: paul });
  await s.calme();
  assert.deepStrictEqual(mailsA(paul.email), ['Mamie Emma a appelé, l\'appli n\'a fait sonner aucun téléphone']);
});

test('prélèvement refusé le soir ou la nuit : l\'e-mail part, la notification attend 8 h, et ne part pas si c\'est réglé entre-temps', async () => {
  const paul = await s.compte('Paul', 'paul@exemple.fr');
  const julie = await s.compte('Julie', 'julie@exemple.fr');
  const { id, fid } = await familleAbonnee(paul, julie);
  await premierMoisPasse(id);
  s.boite.length = 0;
  s.notifications.length = 0;
  s.avancer(30);
  require('../heures')._forcer(false);
  s.stripe.banqueRefusePrelevement(id);
  await s.calme();
  assert.strictEqual((await famille(fid)).abonnement.statut, 'impaye');
  assert.strictEqual(alertes().length, 0, 'la nuit : aucun téléphone ne sonne');
  assert.deepStrictEqual(mailsA(paul.email), ['Le paiement de Papote n\'a pas abouti'], 'l\'e-mail part tout de suite');
  await s.tache('finDeGrace');
  assert.strictEqual(alertes().length, 0, 'toujours la nuit : rien');
  require('../heures')._forcer(true);
  await s.tache('finDeGrace');
  assert.strictEqual(alertes().length, 1, '8 h : la notification part');
  assert.match(alertes()[0].titre, /paiement de Papote n'a pas abouti/);
  await s.tache('finDeGrace');
  assert.strictEqual(alertes().length, 1, 'une seule fois');

  // Retenu la nuit puis réglé avant le matin : rien ne part.
  await s.db.doc(`avisAuMatin/${fid}`).set({ avis: 'impaye', commandeId: id, graceJusqua: null });
  await s.db.doc(`families/${fid}`).update({ 'abonnement.statut': 'actif' });
  await s.tache('finDeGrace');
  assert.strictEqual(alertes().length, 1, 'réglé entre-temps : pas de notification');
  assert.strictEqual((await s.db.doc(`avisAuMatin/${fid}`).get()).exists, false);
});

test('pause hospitalisation : aucune alerte de tablette pendant la pause', async () => {
  const paul = await s.compte('Paul', 'paul@exemple.fr');
  const { id, fid, t } = await familleAbonnee(paul);
  await premierMoisPasse(id);
  const tablette = s.db.doc(`families/${fid}/members/${t.tabletUid}`);
  await tablette.update({ lastOnline: new Date(Date.now() - 3 * 3600e3) });
  s.notifications.length = 0;
  await s.tache('alertesTablettes');
  assert.strictEqual(alertes().length, 1, 'tablette muette depuis 3 h : alerte');
  assert.match(alertes()[0].titre, /ne répond plus/);

  // La tablette revient, puis Mamie est hospitalisée : Tanguy met la commande en pause, la tablette reste éteinte.
  await tablette.update({ lastOnline: new Date(Date.now()) });
  await s.tache('alertesTablettes');
  await s.appeler('pauseHospitalisation', { commande: id, jusqua: Date.now() + 10 * s.JOUR }, a.TANGUY);
  await tablette.update({ lastOnline: new Date(Date.now() - 3 * 3600e3) });
  s.notifications.length = 0;
  await s.tache('alertesTablettes');
  assert.strictEqual(alertes().length, 0, 'en pause : rien');

  s.avancer(11);
  await s.tache('alertesTablettes');
  assert.strictEqual(alertes().length, 1, 'pause finie : les alertes reprennent');
  const { alertes: journal } = await s.appeler('gestionDonnees', {}, a.TANGUY);
  assert.deepStrictEqual(journal.map((x) => x.genre), ['silence', 'silence'], 'deux alertes comptées pour l\'admin, aucune pendant la pause');
});

test('« N téléphones reçoivent les appels » : le serveur note sur chaque proche s\'il a un jeton', async () => {
  const julie = await s.compte('Julie', 'julie@exemple.fr');
  const t = await a.tablettePreparee();
  await a.afficherCode(t);
  const fid = await a.installer(julie, t);
  const membre = s.db.doc(`families/${fid}/members/${julie.uid}`);
  assert.strictEqual((await membre.get()).get('recoitAppels'), undefined);
  const jetons = membre.collection('private').doc('push');
  await jetons.set({ tokens: ['jeton-navigateur'] });
  await s.calme();
  assert.strictEqual((await membre.get()).get('recoitAppels'), true);
  await jetons.set({ tokens: [], natifs: [] });
  await s.calme();
  assert.strictEqual((await membre.get()).get('recoitAppels'), false, 'plus de jeton : plus de téléphone');
  await jetons.set({ natifs: ['jeton-android'] });
  await s.calme();
  assert.strictEqual((await membre.get()).get('recoitAppels'), true);
});

test('pas vue depuis 5 jours (sans réglage, 21/11) : une alerte aux responsables, pas de rappel tant qu\'elle n\'est pas revue', async () => {
  const paul = await s.compte('Paul', 'paul@exemple.fr');
  const julie = await s.compte('Julie', 'julie@exemple.fr');
  const marc = await s.compte('Marc', 'marc@exemple.fr');
  const { fid, t } = await familleAbonnee(paul, julie);
  await a.rejoindre(marc, fid);
  await s.calme();
  const tablette = s.db.doc(`families/${fid}/members/${t.tabletUid}`);
  const H = 3600e3;
  const enLigne = () => tablette.update({ lastOnline: new Date(Date.now()) });

  await tablette.update({ lastSeen: new Date(Date.now() - 30 * H) });
  await enLigne();
  s.notifications.length = 0;
  await s.tache('alerteMatin');
  assert.strictEqual(alertes().length, 0, 'vue hier : rien');

  s.avancer(1);
  await enLigne();
  await s.tache('alerteMatin');
  assert.strictEqual(alertes().length, 0, 'plus de 48 h : plus d\'alerte (2 jours avant le 21/11)');
  s.avancer(3);
  await enLigne();
  await s.tache('alerteMatin');
  assert.strictEqual(alertes().length, 1, 'plus de 5 jours : alerte');
  assert.match(alertes()[0].titre, /Pas de nouvelles de .* depuis 5 jours/, 'sans réglage : 5 jours');
  assert.deepStrictEqual(alertes()[0].uids, [julie.uid], 'aux responsables seulement, pas à Marc');
  s.avancer(1);
  await enLigne();
  await s.tache('alerteMatin');
  assert.strictEqual(alertes().length, 1, 'le lendemain : pas de rappel, même épisode');

  // Revue, puis de nouveau absente six jours : nouvel épisode.
  await tablette.update({ lastActive: new Date(Date.now()) });
  await s.tache('alerteMatin');
  assert.strictEqual(alertes().length, 1);
  s.avancer(6);
  await enLigne();
  await s.tache('alerteMatin');
  assert.strictEqual(alertes().length, 2, 'nouvel épisode : nouvelle alerte');

  // Tablette hors ligne : « ne répond plus » s'en charge, pas d'alerte « pas vue » en plus.
  await tablette.update({ lastActive: new Date(Date.now()) });
  s.avancer(6);
  await s.tache('alerteMatin');
  assert.strictEqual(alertes().length, 2, 'hors ligne : rien');
});

test('délai « pas vue » réglé par la famille (1 à 5 jours) : 1 jour prévient dès le lendemain, 4 jours attend', async () => {
  const paul = await s.compte('Paul', 'paul@exemple.fr');
  const { fid, t } = await familleAbonnee(paul);
  const famille = s.db.doc(`families/${fid}`);
  const tablette = s.db.doc(`families/${fid}/members/${t.tabletUid}`);
  const H = 3600e3;
  await famille.update({ alertePasVueJours: 1 });
  await tablette.update({ lastSeen: new Date(Date.now() - 30 * H), lastOnline: new Date(Date.now()) });
  s.notifications.length = 0;
  await s.tache('alerteMatin');
  assert.strictEqual(alertes().length, 1, '1 jour : 30 h sans la voir suffit');
  assert.match(alertes()[0].titre, /Pas de nouvelles de .* depuis 1 jour$/);
  assert.match(alertes()[0].texte, /plus de 24 heures/);

  // Nouvel épisode avec 4 jours : 3 jours sans la voir, rien ; le lendemain, l'alerte dit 4 jours.
  await famille.update({ alertePasVueJours: 4 });
  await tablette.update({ lastActive: new Date(Date.now()) });
  s.avancer(3);
  await tablette.update({ lastOnline: new Date(Date.now()) });
  await s.tache('alerteMatin');
  assert.strictEqual(alertes().length, 1, '4 jours : pas encore après 3 jours');
  s.avancer(1.1);
  await tablette.update({ lastOnline: new Date(Date.now()) });
  await s.tache('alerteMatin');
  assert.strictEqual(alertes().length, 2);
  assert.match(alertes()[1].titre, /Pas de nouvelles de .* depuis 4 jours$/);
});

test('tâches regroupées (tachesHoraires) : l\'alerte « pas vue » part à 10 h (Paris), pas à 3 h, sans erreur des autres tâches', async () => {
  const paul = await s.compte('Paul', 'paul@exemple.fr');
  const { fid, t } = await familleAbonnee(paul);
  const tablette = s.db.doc(`families/${fid}/members/${t.tabletUid}`);
  // Installée depuis plus de 5 jours (le compte d'appels de la tablette n'a que son arrivée comme signe de vie).
  s.avancer(4);
  await tablette.update({ lastSeen: new Date(Date.now() - 144 * 3600e3), lastActive: new Date(Date.now() - 144 * 3600e3), lastOnline: new Date(Date.now()) });
  s.notifications.length = 0;
  // Mercredi 4 novembre 2026 à 3 h (Paris) : les tâches horaires seulement.
  const nuit = await s.fonctions.tachesHoraires.run({ scheduleTime: '2026-11-04T02:00:00.000Z' });
  // alerteNonVus (21/11) est lancée chaque heure mais ne fait rien hors de 9 h-20 h ; bilanSurveillance (04/12) aussi chaque heure.
  assert.deepStrictEqual(nuit, { relancesPaniers: 'ok', prevenirListeAttente: 'ok', finDeGrace: 'ok', gestionCourrier: 'ok', alerteForfait: 'ok', alerteNonVus: 'ok', bilanSurveillance: 'ok', courrielsAReessayer: 'ok', suivreChezPapote: 'ok' });
  await s.calme();
  assert.strictEqual(alertes().length, 0, '3 h : pas d\'alerte « pas vue »');
  // Le même jour à 10 h : en plus, rappels de jumelage et alerte du matin.
  const matin = await s.fonctions.tachesHoraires.run({ scheduleTime: '2026-11-04T09:00:00.000Z' });
  assert.deepStrictEqual(matin, { relancesPaniers: 'ok', prevenirListeAttente: 'ok', finDeGrace: 'ok', gestionCourrier: 'ok', alerteForfait: 'ok', alerteNonVus: 'ok', bilanSurveillance: 'ok', rappelsJumelage: 'ok', alerteMatin: 'ok', courrielsAReessayer: 'ok', suivreChezPapote: 'ok' });
  await s.calme();
  assert.strictEqual(alertes().length, 1, '10 h : alerte « pas vue »');
});

test('« n\'a pas vu vos 3 derniers envois » (21/11) : 3 envois de suite sans « vu », une alerte aux responsables, rien la nuit, un signe de vie remet à zéro', async () => {
  const paul = await s.compte('Paul', 'paul@exemple.fr');
  const julie = await s.compte('Julie', 'julie@exemple.fr');
  const { fid, t } = await familleAbonnee(paul, julie);
  const { heureTabletteEnMillis } = require('../alertes');
  const tablette = s.db.doc(`families/${fid}/members/${t.tabletUid}`);
  // Heure de Paris, n jours après demain.
  const demain = Date.now() + s.JOUR;
  const heure = (n, hhmm) => heureTabletteEnMillis(`${new Date(demain + n * s.JOUR).toLocaleDateString('en-CA', { timeZone: 'Europe/Paris' })} ${hhmm}`);
  const allerA = (n, hhmm) => s.avancer((heure(n, hhmm) - Date.now()) / s.JOUR);
  const envoi = (quand) => s.db.collection(`families/${fid}/posts`).add({
    type: 'message', text: 'Coucou', authorUid: julie.uid, authorName: 'Julie',
    createdAt: s.Timestamp.fromMillis(quand), seenAt: null, hearts: 0,
  });
  const enLigne = () => tablette.update({ lastOnline: new Date(Date.now()) });
  allerA(0, '08:00');
  await tablette.update({ lastSeen: new Date(Date.now()), lastActive: new Date(Date.now() - 3600e3) });
  await envoi(heure(0, '10:00'));
  await envoi(heure(0, '12:00'));
  allerA(0, '22:00');
  await envoi(heure(0, '23:30')); // pendant la veille : ne compte pas
  await enLigne();
  await s.calme();
  s.notifications.length = 0;
  await s.tache('alerteNonVus');
  assert.strictEqual(alertes().length, 0, '22 h : jamais d\'alerte la nuit');
  allerA(1, '15:30');
  await enLigne();
  await s.tache('alerteNonVus');
  assert.strictEqual(alertes().length, 0, '2 envois de jour seulement : rien');
  await envoi(heure(1, '15:00'));
  await s.calme();
  await s.tache('alerteNonVus');
  assert.strictEqual(alertes().length, 1, '3 envois de suite pas vus : alerte');
  assert.match(alertes()[0].titre, /n'a pas vu vos 3 derniers envois$/);
  assert.deepStrictEqual(alertes()[0].uids, [julie.uid], 'aux responsables seulement');
  assert.strictEqual((await famille(fid)).alerteNonVus.nombre, 3);
  await s.tache('alerteNonVus');
  assert.strictEqual(alertes().length, 1, 'même épisode : pas de rappel');
  // Elle touche la tablette, puis 2 nouveaux envois pas vus : remis à zéro, rien.
  await tablette.update({ lastActive: new Date(Date.now()) });
  await envoi(Date.now() + 60e3);
  allerA(1, '18:00');
  await envoi(Date.now() - 30 * 60e3);
  await enLigne();
  await s.calme();
  await s.tache('alerteNonVus');
  assert.strictEqual(alertes().length, 1, 'signe de vie : il en faut 3 nouveaux');
  const { alertes: journal } = await s.appeler('gestionDonnees', {}, a.TANGUY);
  assert.ok(journal.some((x) => x.genre === 'non-vus'), 'comptée pour l\'admin');
});

test('tablette remise en main propre : la famille n\'a que Mondial Relay (adresse demandée) ; la main propre se note dans l\'admin', async () => {
  await s.db.doc('gestion/reglages').set({ expediteur: { nom: 'Papote', adresse: '1 rue de test', cp: '07000', ville: 'Privas' } }, { merge: true });
  const paul = await s.compte('Paul', 'paul@exemple.fr');
  const { id, fid } = await familleAbonnee(paul);
  await premierMoisPasse(id);
  // Remise en main propre (comme EJ4N : pas d'adresse de livraison).
  await s.db.doc(`commandes/${id}`).update({ remise: 'main-propre', livraison: null });
  s.boite.length = 0;
  await assert.rejects(s.appeler('gestionCommande', { commande: id, action: 'retourEnMain', main: true }, a.TANGUY), /Aucune tablette attendue/);
  await s.appeler('resilierAbonnement', { fid }, paul);
  await s.calme();
  // Jamais de main propre proposée à la famille (Tanguy, 31/10) : ni dans l'e-mail, ni dans l'appli.
  const arret = s.boite.find((m) => m.a === paul.email && /résiliation/i.test(m.sujet));
  assert.match(arret.texte, /Je renvoie la tablette/);
  assert.doesNotMatch(arret.texte, /main propre/i);
  const fin = await s.appeler('finDeContrat', { fid }, paul);
  assert.strictEqual(fin.adresse, false);
  assert.strictEqual(fin.mainPropre, undefined);
  // Sans adresse : l'appli la demande, puis le QR code Mondial Relay se crée (le retour commence).
  await assert.rejects(s.appeler('renvoyerTablette', { fid }, paul), /Indiquez votre adresse/);
  const qr = await s.appeler('renvoyerTablette', { fid, adresse: { rue: '8 rue des Lilas', cp: '07000', ville: 'Privas' } }, paul);
  assert.ok(qr.qr, 'QR code Mondial Relay');
  // Tanguy préfère passer la chercher : il le note dans l'admin. Seul l'admin peut le faire.
  let c = await commande(id);
  assert.ok(c.restitution && c.restitution.statut === 'attendue');
  await assert.rejects(s.appeler('gestionCommande', { commande: id, action: 'retourEnMain', main: true }, paul), /administrateur/);
  assert.deepStrictEqual(await s.appeler('gestionCommande', { commande: id, action: 'retourEnMain', main: true }, a.TANGUY), { ok: true, main: true });
  c = await commande(id);
  assert.ok(c.restitution.mainPropreLe, 'retour en main propre noté');
  assert.ok(!s.boite.some((m) => m.a === paul.email && /main propre/i.test(m.texte)), 'la famille ne reçoit rien à ce sujet');
  const ligne = (await s.appeler('gestionDonnees', {}, a.TANGUY)).commandes.find((x) => x.id === id);
  assert.ok(ligne.restitution.mainPropreLe, 'visible dans l\'admin');
  // Retour à Mondial Relay, puis Tanguy la récupère : « Matériel reçu » clôt comme pour un colis.
  await s.appeler('gestionCommande', { commande: id, action: 'retourEnMain', main: false }, a.TANGUY);
  assert.strictEqual((await commande(id)).restitution.mainPropreLe, undefined);
  await s.appeler('tabletteRendue', { commande: id }, a.TANGUY);
  await s.calme();
  assert.strictEqual((await commande(id)).restitution.statut, 'rendue');
});

// Passe du 02/12 (3e tour) : retirées une à une, ces deux conditions de l'alerte du matin laissaient tout vert.
test('alerte « pas vue » : rien pendant une pause hospitalisation, rien quand Papote est en pause (abonnement suspendu)', async () => {
  const paul = await s.compte('Paul', 'paul@exemple.fr');
  const { id, fid, t } = await familleAbonnee(paul);
  await premierMoisPasse(id);
  const tablette = s.db.doc(`families/${fid}/members/${t.tabletUid}`);
  const pasVueDepuis6Jours = async () => {
    await tablette.update({ lastActive: new Date(Date.now()), lastSeen: new Date(Date.now()) });
    s.avancer(6);
    await tablette.update({ lastOnline: new Date(Date.now()) });
  };
  s.notifications.length = 0;

  // Témoin : 6 jours sans la voir, la tablette répond : l'alerte part.
  await pasVueDepuis6Jours();
  await s.tache('alerteMatin');
  assert.strictEqual(alertes().length, 1);
  assert.match(alertes()[0].titre, /Pas de nouvelles de .* depuis 5 jours$/);

  // Abonnement suspendu (impayé après le délai) : la tablette est en pause, la famille le sait déjà.
  await pasVueDepuis6Jours();
  await s.db.doc(`families/${fid}`).update({ 'abonnement.statut': 'suspendu' });
  await s.tache('alerteMatin');
  assert.strictEqual(alertes().length, 1, 'suspendu : pas d\'alerte');
  await s.db.doc(`families/${fid}`).update({ 'abonnement.statut': 'actif' });
  await s.tache('alerteMatin');
  assert.strictEqual(alertes().length, 2, 'redevenu actif : l\'alerte part');

  // Mamie est hospitalisée : pause de 10 jours, la tablette reste allumée à la maison.
  await tablette.update({ lastActive: new Date(Date.now()), lastSeen: new Date(Date.now()) });
  await s.appeler('pauseHospitalisation', { commande: id, jusqua: Date.now() + 10 * s.JOUR }, a.TANGUY);
  s.avancer(6);
  await tablette.update({ lastOnline: new Date(Date.now()) });
  await s.tache('alerteMatin');
  assert.strictEqual(alertes().length, 2, 'pendant la pause : pas d\'alerte');
});

// Passe du 02/12 (3e tour) : « rien la nuit » n'était vérifié qu'avec 2 envois (rien n'était dû de toute façon).
test('« envois pas vus » alors que l\'alerte est due : rien à 22 h, rien si l\'abonnement est suspendu, rien pendant une pause hospitalisation', async () => {
  const paul = await s.compte('Paul', 'paul@exemple.fr');
  const { id, fid, t } = await familleAbonnee(paul);
  await premierMoisPasse(id);
  const { heureTabletteEnMillis } = require('../alertes');
  const tablette = s.db.doc(`families/${fid}/members/${t.tabletUid}`);
  const demain = Date.now() + s.JOUR;
  const heure = (n, hhmm) => heureTabletteEnMillis(`${new Date(demain + n * s.JOUR).toLocaleDateString('en-CA', { timeZone: 'Europe/Paris' })} ${hhmm}`);
  const allerA = (n, hhmm) => s.avancer((heure(n, hhmm) - Date.now()) / s.JOUR);
  const envoi = (quand) => s.db.collection(`families/${fid}/posts`).add({
    type: 'message', text: 'Coucou', authorUid: paul.uid, authorName: 'Paul',
    createdAt: s.Timestamp.fromMillis(quand), seenAt: null, hearts: 0,
  });
  const tour = async () => {
    await tablette.update({ lastOnline: new Date(Date.now()) });
    await s.calme();
    await s.tache('alerteNonVus');
  };
  allerA(0, '08:00');
  await tablette.update({ lastSeen: new Date(Date.now()), lastActive: new Date(Date.now()) });
  await envoi(heure(0, '10:00'));
  await envoi(heure(0, '12:00'));
  await envoi(heure(1, '10:00'));
  s.notifications.length = 0;

  allerA(1, '22:00');
  await tour();
  assert.strictEqual(alertes().length, 0, '22 h : 3 envois pas vus sur 2 jours, mais jamais d\'alerte le soir');

  allerA(2, '09:30');
  await s.db.doc(`families/${fid}`).update({ 'abonnement.statut': 'suspendu' });
  await tour();
  assert.strictEqual(alertes().length, 0, 'abonnement suspendu : pas d\'alerte');
  await s.db.doc(`families/${fid}`).update({ 'abonnement.statut': 'actif' });

  await s.appeler('pauseHospitalisation', { commande: id, jusqua: Date.now() + 10 * s.JOUR }, a.TANGUY);
  await tour();
  assert.strictEqual(alertes().length, 0, 'pause hospitalisation : pas d\'alerte');

  // Témoin : la pause retirée, la même situation alerte bien.
  await s.db.doc(`commandes/${id}`).update({ pause: s.FieldValue.delete() });
  await tour();
  assert.strictEqual(alertes().length, 1);
  assert.match(alertes()[0].titre, /n'a pas vu vos 3 derniers envois$/);
});
