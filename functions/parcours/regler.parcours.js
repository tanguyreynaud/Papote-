// « Régler » (regler.js) : la carte une seule fois, puis toutes les factures.

const test = require('node:test');
const assert = require('node:assert');
const s = require('./simulation');
const a = require('./acteurs');
const { brancher, commande } = require('./commun');
const { abo, encaisse, sujets, deuxFois, abonnee, arreteePourImpaye, ouvertes, finir, abonnement, CONTINUE } = require('./impaye-commun');
const { euros } = require('../mail');

brancher();

const lienRegler = (m) => { const l = /https:\/\/mapapote\.fr\/regler\?c=(\w+)&j=([0-9a-f]{32})/.exec(m.texte); return { c: l[1], j: l[2] }; };
const derniereSession = () => [...s.stripe.etat.sessions.values()].at(-1);

test('« Régler » dans l\'e-mail : une carte refusée, puis une bonne ; les deux mois sont réglés en une fois', async () => {
  const f = await arreteePourImpaye('Rose');
  const du = ouvertes(f.id).reduce((t, x) => t + x.amount_due, 0);
  assert.strictEqual(ouvertes(f.id).length, 2);
  const arret = s.boite.find((m) => m.a === f.qui.email && /^Papote s'arrête le /.test(m.sujet));
  const l = lienRegler(arret);
  assert.match(arret.texte, new RegExp(`Régler ${euros(du)} : https`));
  assert.strictEqual((await s.requete('regler', { query: { c: l.c, j: '0'.repeat(32) } })).statut, 404);
  assert.strictEqual((await s.requete('regler', { query: { c: l.c } })).statut, 404);

  s.boite.length = 0;
  let r = await s.requete('regler', { query: l });
  assert.strictEqual(r.statut, 303);
  let page = derniereSession();
  assert.strictEqual(r.redirection, page.url);
  assert.deepStrictEqual(page.params.payment_method_types, ['card']);
  assert.ok(page.params.custom_text.submit.message.startsWith(`${(du / 100).toFixed(2).replace('.', ',')} € en retard seront prélevés`));
  s.stripe.mettreSaCarte(page.id, { numero: '0341' });
  await s.calme();
  assert.deepStrictEqual(sujets(f.qui.email), ['Votre paiement Papote n\'est pas passé']);
  assert.strictEqual(ouvertes(f.id).length, 2, 'rien payé, un seul essai');
  assert.ok(abo(f.id).cancel_at);
  assert.deepStrictEqual(lienRegler(s.boite.at(-1)), l, 'le même lien');

  s.boite.length = 0;
  r = await s.requete('regler', { query: l });
  page = derniereSession();
  const avant = encaisse().reduce((t, x) => t + x, 0);
  s.stripe.mettreSaCarte(page.id);
  await s.calme();
  assert.strictEqual(encaisse().reduce((t, x) => t + x, 0) - avant, du, 'toute la somme, une seule fois');
  assert.strictEqual(ouvertes(f.id).length, 0);
  assert.strictEqual((await abonnement(f.fid)).statut, 'actif');
  assert.ok(!abo(f.id).cancel_at);
  assert.deepStrictEqual(sujets(f.qui.email), [CONTINUE]);
  r = await s.requete('regler', { query: l });
  assert.strictEqual(r.statut, 200);
  assert.match(r.texte, /Tout est réglé/);
});

test('« Régler » dans l\'appli : la somme due est dite au responsable, au payeur seul la page de paiement', async () => {
  const f = await abonnee('Lise');
  assert.strictEqual((await s.appeler('finDeContrat', { fid: f.fid }, f.qui)).retard, null);
  assert.strictEqual((await s.appeler('payerRetard', { fid: f.fid }, f.qui)).url, null, 'rien à régler');
  s.avancer(30);
  s.stripe.banqueRefusePrelevement(f.id);
  await s.calme();
  const { retard } = await s.appeler('finDeContrat', { fid: f.fid }, f.qui);
  assert.strictEqual(retard.montant, 2990);
  assert.ok(Math.abs(retard.depuis - Date.now()) < 86400e3);
  const autre = await s.compte('Marc', 'marc.seule@exemple.fr');
  await assert.rejects(s.appeler('payerRetard', { fid: f.fid }, autre));
  const { url } = await s.appeler('payerRetard', { fid: f.fid }, f.qui);
  const page = derniereSession();
  assert.strictEqual(url, page.url);
  s.stripe.mettreSaCarte(page.id);
  await s.calme();
  assert.strictEqual((await abonnement(f.fid)).statut, 'actif');
  assert.strictEqual((await s.appeler('finDeContrat', { fid: f.fid }, f.qui)).retard, null);
});

test('« Régler » après l\'arrêt : le mois dû est réglé, l\'abonnement ne repart pas', async () => {
  const f = await arreteePourImpaye('Omar');
  const l = lienRegler(s.boite.find((m) => m.a === f.qui.email && /^Papote s'arrête le /.test(m.sujet)));
  await finir(f.id);
  await s.requete('regler', { query: l });
  const page = derniereSession();
  assert.doesNotMatch(page.params.custom_text.submit.message, /prochains mois/);
  s.stripe.mettreSaCarte(page.id);
  await s.calme();
  assert.strictEqual(ouvertes(f.id).length, 0);
  assert.strictEqual((await abonnement(f.fid)).statut, 'resilie');
  await deuxFois('restitutions');
  assert.strictEqual((await commande(f.id)).dette.statut, 'reglee');
});

test('prélèvement SEPA déjà parti chez la banque : jamais demandé une seconde fois', async () => {
  const f = await abonnee('Nora');
  s.avancer(30);
  s.stripe.banqueRefusePrelevement(f.id);
  await s.calme();
  const l = lienRegler(s.boite.find((m) => m.a === f.qui.email && /n'a pas abouti/.test(m.sujet)));
  const [facture] = [...s.stripe.etat.factures.values()].filter((x) => x.subscription === f.id && x.status === 'open');
  s.stripe.etat.paiements.set('pi_enroute', { id: 'pi_enroute', object: 'payment_intent', status: 'processing', customer: facture.customer, amount: 2990 });
  facture.payment_intent = 'pi_enroute';
  assert.deepStrictEqual((await s.appeler('finDeContrat', { fid: f.fid }, f.qui)).retard, { montant: 0, enRoute: true });
  assert.deepStrictEqual(await s.appeler('payerRetard', { fid: f.fid }, f.qui), { url: null, enRoute: true });
  const r = await s.requete('regler', { query: l });
  assert.strictEqual(r.statut, 200);
  assert.match(r.texte, /C'est en cours/);
  // Une page ouverte avant : la carte est gardée, mais la facture n'est pas payée deux fois, et aucun e-mail de refus.
  const avant = encaisse().length;
  const fait = await require('../regler').payer({ stripe: s.stripe.api, id: f.id, pm: 'pm_x', session: { id: 'cs_x', metadata: { factures: facture.id } }, logger: console });
  assert.deepStrictEqual(fait, { paye: 0, reste: 0, refuse: false });
  assert.strictEqual(encaisse().length, avant);
});

test('« Payer à la place » pendant un retard : la page dit la somme, le nouveau payeur la règle, Papote repart', async () => {
  const f = await arreteePourImpaye('Theo');
  const autre = await s.compte('Zoe', 'zoe.seule@exemple.fr');
  await a.rejoindre(autre, f.fid);
  await s.db.doc(`families/${f.fid}`).update({ admins: [autre.uid] });
  const du = ouvertes(f.id).reduce((t, x) => t + x.amount_due, 0);
  await s.appeler('payerALaPlace', { fid: f.fid }, autre);
  const page = derniereSession();
  assert.match(page.params.custom_text.submit.message, new RegExp(`^${(du / 100).toFixed(2).replace('.', ',')} € en retard seront prélevés`));
  const avant = encaisse().reduce((t, x) => t + x, 0);
  s.stripe.mettreSaCarte(page.id, { nom: 'Zoé Martin' });
  await s.calme();
  assert.strictEqual(encaisse().reduce((t, x) => t + x, 0) - avant, du);
  assert.strictEqual((await abonnement(f.fid)).statut, 'actif');
  assert.ok(!abo(f.id).cancel_at);
  assert.ok(!sujets(autre.email).includes('Votre paiement Papote n\'est pas passé'));
});

test('payeur changé dans l\'admin : le lien « Régler » de ses e-mails est neuf, le précédent ne sert plus', async () => {
  const f = await arreteePourImpaye('Ines');
  const l = lienRegler(s.boite.find((m) => m.a === f.qui.email && /^Papote s'arrête le /.test(m.sujet)));
  assert.strictEqual((await s.requete('regler', { query: l })).statut, 303);
  const autre = await s.compte('Paul', 'paul.regler@exemple.fr');
  await a.rejoindre(autre, f.fid);
  await s.appeler('gestionChangerPayeur', { fid: f.fid, uid: autre.uid }, a.TANGUY);
  const r = await s.requete('regler', { query: l });
  assert.strictEqual(r.statut, 404);
  assert.match(r.texte, /Ce lien ne marche pas/);
  // Le nouveau payeur reçoit un lien à lui, qui reste le même ensuite.
  const { lienPour } = require('../regler');
  const ref = s.db.doc(`commandes/${f.id}`);
  const neuf = lienRegler({ texte: await lienPour(ref) });
  assert.notStrictEqual(neuf.j, l.j);
  assert.strictEqual((await s.requete('regler', { query: neuf })).statut, 303);
  // Son nom corrigé, même adresse : le lien déjà reçu marche encore.
  await s.appeler('gestionChangerPayeur', { fid: f.fid, uid: autre.uid, nom: 'Paul Martin' }, a.TANGUY);
  assert.strictEqual((await s.requete('regler', { query: neuf })).statut, 303);
});

test('un autre mois devient dû pendant que la page est ouverte : seule la somme annoncée est prise, un e-mail dit le reste', async () => {
  const f = await abonnee('Iris');
  s.avancer(30);
  s.stripe.banqueRefusePrelevement(f.id);
  await s.calme();
  await s.appeler('payerRetard', { fid: f.fid }, f.qui);
  const page = derniereSession();
  assert.match(page.params.custom_text.submit.message, /^29,90 € en retard/);
  s.stripe.banqueRefusePrelevement(f.id);
  await s.calme();
  s.boite.length = 0;
  const avant = encaisse().reduce((t, x) => t + x, 0);
  s.stripe.mettreSaCarte(page.id);
  await s.calme();
  assert.strictEqual(encaisse().reduce((t, x) => t + x, 0) - avant, 2990);
  assert.strictEqual(ouvertes(f.id).length, 1);
  assert.deepStrictEqual(sujets(f.qui.email), ['Il reste 29,90 € à régler pour Papote']);
  assert.match(s.boite.at(-1).texte, /Merci, 29,90 € sont réglés/);
});

test('arrêt demandé par le client : la page ne parle pas de prochains mois', async () => {
  const f = await arreteePourImpaye('Lola');
  await s.appeler('resilierAbonnement', { fid: f.fid }, f.qui);
  await s.calme();
  await s.appeler('payerRetard', { fid: f.fid }, f.qui);
  assert.doesNotMatch(derniereSession().params.custom_text.submit.message, /prochains mois/);
});

// Vu chez Stripe (29/12) : un compte récent envoie ses factures sans `subscription`, l'abonnement est sous `parent`.
test('facture du mois reçue au nouveau format de Stripe : les jours de pause sont retirés quand même', async () => {
  const f = await arreteePourImpaye('Elsa');
  const facture = ouvertes(f.id).at(-1);
  const brouillon = s.stripe.etat.factures.get(facture.id);
  brouillon.status = 'draft';
  const avant = brouillon.amount_due;
  // Comme si Papote ne l'avait pas encore vue : un mois plein, en brouillon.
  brouillon.lines.data = brouillon.lines.data.filter((l) => !/^Jours de pause/.test(l.description || ''));
  brouillon.amount_due = 2990;
  brouillon.total = 2990;
  const { subscription, ...reste } = brouillon;
  s.stripe.etat.evenements.push({ id: 'evt_nouveau_format', type: 'invoice.created', data: { object: { ...reste, parent: { subscription_details: { subscription } } } } });
  await s.calme();
  assert.strictEqual(s.stripe.etat.factures.get(facture.id).amount_due, avant);
});
