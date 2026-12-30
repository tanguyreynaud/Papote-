// La vie d'un client du début à la fin (30/12), avec la carte SIM et sur la box : les croisements entre étapes que chaque
// parcours joué seul ne montrait pas (résilier pendant un retard, rendre la tablette en pause, décès avec une dette…).

const test = require('node:test');
const assert = require('node:assert');
const s = require('./simulation');
const a = require('./acteurs');
const { brancher, commande } = require('./commun');

brancher();

const PRIX = { sim: ['29,90 €', 2990, 200], wifi: ['19,90 €', 1990, 160] };
const famille = (fid) => s.lire(`families/${fid}`);
const statut = async (v) => (await famille(v.fid)).abonnement.statut;
const abo = (v) => s.stripe.etat.abonnements.get(v.id);
const factures = (v, etat) => [...s.stripe.etat.factures.values()].filter((f) => f.customer === abo(v).customer && f.status === etat);
const mails = (email) => s.boite.filter((m) => m.a === email).map((m) => `${m.sujet}\n${m.texte}`);
const PAPOTE = 'contact@mapapote.fr';

// Commande, envoi, installation, premier mois payé.
async function abonne(client, formule = 'sim', { premier = true } = {}) {
  const t = await a.tablettePreparee();
  const { abonnement: id } = await a.commanderEtPayer({ email: client.email, formule });
  if (formule === 'wifi') {
    // Pas de carte SIM : les gestes de preparerEtEnvoyer, sans elle.
    await s.appeler('gestionStock', { action: 'modifier', id: t.fiche, champs: { commande: id } }, a.TANGUY);
    const faits = {};
    for (const cle of ['tablette', 'carton', 'enceinte-choix', 'fermer', 'feutre', 'etiquette']) faits[cle] = Date.now();
    await s.appeler('gestionParcours', { type: 'envoi', commande: id, preparation: { etape: 6, faits, tablette: t.fiche, enceinte: 'non', suivi: '12345678' } }, a.TANGUY);
    await s.appeler('tabletteEnvoyee', { commande: id, suivi: '12345678', tablette: t.ref }, a.TANGUY);
    await s.appeler('gestionStock', { action: 'modifier', id: t.fiche, champs: { etat: 'envoyee', commande: id } }, a.TANGUY);
    await s.calme();
  } else await a.preparerEtEnvoyer(id, t);
  s.avancer(2);
  await a.afficherCode(t);
  const fid = await a.installer(client, t);
  if (premier) {
    s.avancer(31);
    s.stripe.finirEssai(id);
    await s.calme();
  }
  return { id, fid, t };
}
async function jours(n, pas = 1) {
  for (let i = 0; i < n; i += pas) {
    s.avancer(pas);
    await s.tache('finDeGrace');
    await s.tache('restitutions');
    await s.calme();
  }
}
async function refus(v) {
  s.avancer(30);
  s.stripe.banqueRefusePrelevement(v.id);
  s.stripe.carteExpiree(v.id);
  await s.calme();
}
async function enPause(v) {
  await refus(v);
  await jours(8, 4);
  assert.strictEqual(await statut(v), 'suspendu');
}
async function finir(v) {
  s.avancer(Math.max(0, Math.ceil((abo(v).cancel_at * 1000 - Date.now()) / s.JOUR)));
  s.stripe.arreterALaDate(v.id);
  await s.calme();
}

for (const formule of ['sim', 'wifi']) {
  const [prix, centimes, materiel] = PRIX[formule];

  test(`${formule} : résilier pendant la pause, le mois dû reste réclamé jusqu'au bout, puis la tablette`, async () => {
    const paul = await s.compte('Paul', 'paul@exemple.fr');
    const v = await abonne(paul, formule);
    await enPause(v);
    s.boite.length = 0;
    await s.appeler('resilierAbonnement', { fid: v.fid }, paul);
    await s.calme();
    const [recu] = mails(paul.email);
    assert.match(recu, new RegExp(`${prix} à régler pour les mois passés`));
    assert.match(recu, /tout revient jusqu'au .* sans les jours de pause/);
    assert.match(recu, /mapapote\.fr\/regler/);
    assert.doesNotMatch(recu, /Tout fonctionne jusque-là|puis plus rien|Garder mon abonnement/);
    assert.strictEqual((await commande(v.id)).dette, undefined, 'pas encore de dette : l\'abonnement court');

    await finir(v);
    let c = await commande(v.id);
    assert.deepStrictEqual([c.dette.statut, c.dette.montant, c.dernierMois.statut], ['due', centimes, 'aucun']);
    s.boite.length = 0;
    await jours(36, 3);
    c = await commande(v.id);
    assert.deepStrictEqual([c.dette.statut, c.restitution.statut], ['a-voir', 'echec']);
    const recus = mails(paul.email);
    assert.strictEqual(recus.filter((m) => m.startsWith(`Il reste ${prix} à régler`)).length, 2, 'deux rappels');
    const demeure = recus.find((m) => m.startsWith('Mise en demeure'));
    assert.match(demeure, new RegExp(`${materiel} €, et les mois d'abonnement restés impayés`));
    const { total } = await s.appeler('gestionReclamation', { action: 'lire', commande: v.id }, a.TANGUY);
    assert.strictEqual(total, centimes + materiel * 100, 'la réclamation compte le mois et le matériel');
  });

  test(`${formule} : le dernier mois refusé après une résiliation est réclamé tout seul, et réglé par le lien`, async () => {
    const paul = await s.compte('Paul', 'paul@exemple.fr');
    const v = await abonne(paul, formule);
    s.avancer(3);
    await s.appeler('resilierAbonnement', { fid: v.fid }, paul);
    s.stripe.carteExpiree(v.id);
    await finir(v);
    let c = await commande(v.id);
    assert.deepStrictEqual([c.dernierMois.statut, c.dette.statut, c.dette.montant], ['echec', 'due', centimes]);
    assert.strictEqual(mails(PAPOTE).filter((m) => /Dernier mois non prélevé/.test(m) && /réclamée toute seule/.test(m)).length, 1);
    s.boite.length = 0;
    await jours(8, 8);
    assert.ok(mails(paul.email).some((m) => m.startsWith(`Il reste ${prix} à régler`)));
    c = await commande(v.id);
    const r = await s.requete('regler', { query: { c: v.id, j: c.jetonRegler } });
    assert.strictEqual(r.statut, 303);
    s.stripe.mettreSaCarte(r.redirection.split('/').pop());
    await s.calme();
    await jours(1);
    c = await commande(v.id);
    assert.deepStrictEqual([c.dernierMois.statut, c.dette.statut], ['fait', 'reglee']);
    assert.strictEqual(factures(v, 'open').length, 0);
  });
}

test('résilier avec un paiement refusé mais la tablette encore en marche : l\'e-mail dit la somme et le dernier mois', async () => {
  const paul = await s.compte('Paul', 'paul@exemple.fr');
  const v = await abonne(paul);
  await refus(v);
  s.boite.length = 0;
  await s.appeler('resilierAbonnement', { fid: v.fid }, paul);
  await s.calme();
  const [recu] = mails(paul.email);
  assert.match(recu, /29,90 € à régler pour les mois passés/);
  assert.match(recu, /Une fois réglé, tout fonctionne jusqu'au .*\. Le dernier mois est prélevé à l'arrêt\./);
  assert.match(recu, /Garder mon abonnement/);
  await finir(v);
  const c = await commande(v.id);
  assert.deepStrictEqual([c.dette.montant, c.dette.factures.length], [5980, 2], 'le mois refusé et le dernier mois');
});

test('en pause : arrêt annoncé, l\'e-mail ne promet pas un retour impossible ; résilié par le client, la tablette peut revenir', async () => {
  const paul = await s.compte('Paul', 'paul@exemple.fr');
  const v = await abonne(paul);
  await enPause(v);
  await jours(31, 3);
  const annonce = mails(paul.email).at(-1);
  assert.match(annonce, /sera à nous renvoyer, sans frais : le mode d'emploi arrivera par e-mail le/);
  assert.doesNotMatch(annonce, /Je renvoie la tablette/);
  assert.strictEqual((await s.appeler('finDeContrat', { fid: v.fid }, paul)).retourAnticipe, false, 'd\'abord régler');
  await s.appeler('resilierAbonnement', { fid: v.fid }, paul);
  await s.calme();
  assert.match(mails(paul.email).at(-1), /Dès maintenant si vous voulez.*« Je renvoie la tablette »/s);
  assert.strictEqual((await s.appeler('finDeContrat', { fid: v.fid }, paul)).retourAnticipe, true);
  // Le QR code lui-même a ses essais (etiquettes) ; ici, Papote n'a pas d'adresse d'expédition réglée.
  await assert.rejects(s.appeler('renvoyerTablette', { fid: v.fid }, paul), /QR code n'a pas pu être créé/);
  assert.match(s.erreurs.splice(0).join(), /adresse d'expédition de Papote/);
  assert.strictEqual((await commande(v.id)).restitution.statut, 'attendue');
});

test('décès après l\'annonce de l\'arrêt pour impayé : plus aucun rappel d\'argent, Papote décide', async () => {
  const paul = await s.compte('Paul', 'paul@exemple.fr');
  const v = await abonne(paul);
  await enPause(v);
  await jours(31, 3);
  assert.strictEqual((await commande(v.id)).dette.statut, 'due');
  s.boite.length = 0;
  await s.appeler('resilierAbonnement', { fid: v.fid, motif: 'deces' }, paul);
  await s.calme();
  await jours(8, 2);
  await finir(v);
  await jours(24, 4);
  assert.ok(!mails(paul.email).some((m) => /à régler/.test(m)), 'aucun rappel à la famille');
  assert.strictEqual(mails(PAPOTE).filter((m) => m.startsWith('Mois impayés après un décès')).length, 1);
  s.boite.length = 0;
  await s.appeler('tabletteRendue', { commande: v.id }, a.TANGUY);
  await s.calme();
  const [recu] = mails(paul.email);
  assert.doesNotMatch(recu, /à régler|Régler/);
});

test('un autre responsable reprend l\'abonnement en retard : la page dit la somme ET les conditions acceptées', async () => {
  const paul = await s.compte('Paul', 'paul@exemple.fr');
  const lea = await s.compte('Léa', 'lea@exemple.fr');
  const v = await abonne(paul);
  await a.rejoindre(lea, v.fid);
  await s.db.doc(`families/${v.fid}`).update({ admins: s.FieldValue.arrayUnion(lea.uid) });
  await enPause(v);
  const { url } = await s.appeler('payerALaPlace', { fid: v.fid }, lea);
  const texte = s.stripe.etat.sessions.get(url.split('/').pop()).params.custom_text.submit.message;
  assert.match(texte, /^29,90 € en retard seront prélevés dès que vous validez\. En validant, vous reprenez l'abonnement à votre nom et vous acceptez les \[conditions générales/);
});

test('mise en demeure : les mois réglés depuis l\'arrêt ne sont plus réclamés', async () => {
  const paul = await s.compte('Paul', 'paul@exemple.fr');
  const v = await abonne(paul);
  await enPause(v);
  await jours(31, 3);
  await finir(v);
  s.stripe.payerFacture(factures(v, 'open')[0].id);
  await s.calme();
  s.stripe.carteExpiree(v.id);
  s.boite.length = 0;
  await jours(32, 4);
  const demeure = mails(paul.email).find((m) => m.startsWith('Mise en demeure'));
  assert.match(demeure, /Somme due : 200 €/);
  assert.doesNotMatch(demeure, /impayés/);
});

test('annuler dans les 30 jours avec un mois refusé : tout est rendu et plus rien n\'est « à payer »', async () => {
  const paul = await s.compte('Paul', 'paul@exemple.fr');
  const v = await abonne(paul, 'sim', { premier: false });
  await s.db.doc(`commandes/${v.id}`).update({ 'preparation.recuLe': Date.now() + 10 * s.JOUR }); // retirée tard au relais
  s.avancer(31);
  s.stripe.banqueRefusePrelevement(v.id);
  await s.calme();
  assert.strictEqual((await s.appeler('resilierAbonnement', { fid: v.fid }, paul)).annulee, true);
  await s.calme();
  assert.strictEqual(factures(v, 'open').length, 0);
  await s.appeler('tabletteRendue', { commande: v.id }, a.TANGUY);
  await s.calme();
  assert.strictEqual((await commande(v.id)).remboursement.montant, 6000);
  assert.strictEqual((await commande(v.id)).dette, undefined);
});

test('box : aucun e-mail ne parle d\'une carte SIM ; Papote sait que l\'arrêt vient de l\'impayé', async () => {
  const paul = await s.compte('Paul', 'paul@exemple.fr');
  const v = await abonne(paul, 'wifi');
  const nouvelle = mails(PAPOTE).find((m) => m.startsWith('Nouvelle commande'));
  assert.match(nouvelle, /PAS de carte SIM/);
  assert.doesNotMatch(nouvelle, /Carte SIM à mettre/);
  await enPause(v);
  await jours(31, 3);
  await finir(v);
  assert.ok(mails(PAPOTE).some((m) => m.startsWith('Abonnement arrêté pour impayé : Paul Martin')));
  assert.ok(!mails(PAPOTE).some((m) => /a résilié son abonnement/.test(m)));
  await jours(26, 2);
  const siens = mails(paul.email);
  assert.ok(siens.some((m) => m.startsWith('Pensez à nous rendre')));
  assert.ok(!siens.some((m) => /carte SIM/i.test(m)), siens.find((m) => /carte SIM/i.test(m)));
});

// ---------- Aucun impayé oublié (Tanguy, 30/12) : chaque somme due est réclamée, ou montrée dans « À faire » ----------
const nuit = async () => { await s.tache('gestionAutomatique'); await s.calme(); return (await s.lire('gestion/automatique')).rapprochement.map((l) => l.texte); };
const recap = async () => { s.boite.length = 0; await s.tache('gestionRecap'); return mails(PAPOTE).join('\n'); };

test('décès avec un mois refusé : rien n\'est demandé à la famille, la somme reste dans « À faire » jusqu\'à la décision', async () => {
  const paul = await s.compte('Paul', 'paul@exemple.fr');
  const v = await abonne(paul);
  await refus(v);
  await s.appeler('resilierAbonnement', { fid: v.fid, motif: 'deces' }, paul);
  await finir(v);
  s.boite.length = 0;
  await jours(40, 4);
  const c = await commande(v.id);
  assert.deepStrictEqual([c.dette.statut, c.dette.montant], ['a-voir', 5980]);
  assert.ok(!mails(paul.email).some((m) => /59,80|29,90/.test(m)), 'rien à la famille');
  assert.strictEqual(mails(PAPOTE).filter((m) => m.startsWith('Mois impayés après un décès')).length, 1);
  assert.match(await recap(), /Mois impayés après un décès : décider pour Paul Martin \(59,80 € à régler\)/);
  // Papote annule une facture chez Stripe : la somme suit ; la dernière : la ligne part.
  const [f1, f2] = factures(v, 'open');
  await s.stripe.api.invoices.voidInvoice(f1.id);
  await jours(1);
  assert.strictEqual((await commande(v.id)).dette.montant, 2990);
  await s.stripe.api.invoices.voidInvoice(f2.id);
  await jours(1);
  assert.strictEqual((await commande(v.id)).dette.statut, 'reglee');
});

test('famille effacée 3 mois après l\'arrêt : la dette, la ligne et la réclamation restent', async () => {
  const paul = await s.compte('Paul', 'paul@exemple.fr');
  const v = await abonne(paul);
  await enPause(v);
  await jours(31, 3);
  await finir(v);
  await jours(40, 4);
  s.avancer(30);
  await s.tache('rappelsJumelage');
  s.avancer(40);
  await s.tache('purgeMensuelle');
  await s.calme();
  assert.strictEqual(await famille(v.fid), undefined, 'famille bien effacée');
  await jours(2);
  const c = await commande(v.id);
  assert.deepStrictEqual([c.dette.statut, c.restitution.statut], ['a-voir', 'echec']);
  assert.match(await recap(), /Mois impayés pas réglés : appeler Paul Martin/);
  const r = await s.appeler('gestionReclamation', { action: 'lire', commande: v.id }, a.TANGUY);
  assert.deepStrictEqual([r.visible, r.total], [true, 2990 + 20000]);
});

test('deuxième abonnement que la famille ne suit pas : son mois refusé est montré dans « À faire »', async () => {
  const { abonnement: id } = await a.commanderEtPayer({ email: 'paul@exemple.fr' });
  const t = await a.tablettePreparee();
  await a.preparerEtEnvoyer(id, t);
  s.avancer(35);
  const { fid } = await commande(id);
  await s.db.doc(`families/${fid}`).update({ 'abonnement.stripeSubscriptionId': 'sub_autre', 'abonnement.statut': 'actif' });
  const abonnement = s.stripe.etat.abonnements.get(id);
  s.stripe.etat.abonnements.set('sub_autre', { ...abonnement, id: 'sub_autre', status: 'active' });
  s.stripe.banqueRefusePrelevement(id);
  await s.calme();
  assert.strictEqual((await famille(fid)).abonnement.statut, 'actif', 'la famille suit l\'autre');
  assert.ok(!(await nuit()).some((l) => /Impayé/.test(l)), '3 jours de délai');
  s.avancer(4);
  assert.ok((await nuit()).some((l) => /^Impayé que rien ne réclame : appeler .* \(29,90 € depuis le/.test(l)), JSON.stringify(await nuit()));
  assert.match(await recap(), /Impayé que rien ne réclame/);
});

test('mois SEPA refusé après la fin, message de Stripe perdu, ancien mois oublié : retrouvés, réclamés ou montrés', async () => {
  const paul = await s.compte('Paul', 'paul@exemple.fr');
  const v = await abonne(paul);
  s.avancer(3);
  await s.appeler('resilierAbonnement', { fid: v.fid }, paul);
  await finir(v);
  assert.strictEqual((await commande(v.id)).dette, undefined, 'tout est payé');
  // Le mois d'abonnement revient impayé (la banque répond après la fin).
  const f = [...s.stripe.etat.factures.values()].find((x) => x.subscription === v.id && x.billing_reason === 'subscription_cycle');
  Object.assign(f, { status: 'open', amount_paid: 0, payment_intent: null });
  s.stripe.etat.evenements.push({ id: 'evt_banque', type: 'invoice.payment_failed', data: { object: { ...f } } });
  await s.calme();
  assert.deepStrictEqual([(await commande(v.id)).dette.statut, (await commande(v.id)).dette.montant], ['due', 2990]);
  // Le même, sans que le message arrive : la nuit suivante.
  await s.db.doc(`commandes/${v.id}`).update({ dette: s.FieldValue.delete() });
  assert.deepStrictEqual((await nuit()).filter((l) => /mpayé|facture/i.test(l)), [], 'réclamé tout seul : pas de ligne');
  assert.strictEqual((await commande(v.id)).dette.statut, 'due');
  s.boite.length = 0;
  await jours(8, 8);
  assert.ok(mails(paul.email).length || (await commande(v.id)).dette.statut === 'reglee');
});

test('un mois plus ancien resté impayé alors que la famille est active : montré dans « À faire », jamais deux fois réclamé', async () => {
  const paul = await s.compte('Paul', 'paul@exemple.fr');
  const v = await abonne(paul);
  await refus(v);
  assert.ok(!(await nuit()).some((l) => /Impayé/.test(l)));
  abo(v).status = 'active'; // Stripe : seule la plus récente facture payée suffit
  await s.db.doc(`families/${v.fid}`).update({ 'abonnement.statut': 'actif' });
  s.avancer(5);
  assert.strictEqual((await nuit()).filter((l) => /^Impayé que rien ne réclame : appeler Paul Martin/.test(l)).length, 1);
  s.stripe.payerFacture(factures(v, 'open')[0].id);
  await s.calme();
  assert.ok(!(await nuit()).some((l) => /Impayé/.test(l)), 'réglé : plus de ligne');
});
