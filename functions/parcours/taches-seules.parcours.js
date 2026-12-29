// Les tâches qui tournent toutes seules (relecture du 25/12) : retard réglé après l'arrêt automatique pour impayé, et
// tâches lancées deux fois au même instant.

const test = require('node:test');
const assert = require('node:assert');
const s = require('./simulation');
const a = require('./acteurs');
const { brancher, commande } = require('./commun');

brancher();

const famille = (fid) => s.lire(`families/${fid}`);
const abo = (id) => s.stripe.etat.abonnements.get(id);
const encaisse = () => [...s.stripe.etat.paiements.values()].filter((p) => p.status === 'succeeded').map((p) => p.amount);
const sujets = (email) => s.boite.filter((m) => m.a === email).map((m) => m.sujet);
const deuxFois = async (t) => { await Promise.all([s.tache(t), s.tache(t)]); await s.calme(); };

async function abonnee(prenom) {
  const qui = await s.compte(prenom, `${prenom.toLowerCase()}.seule@exemple.fr`);
  const t = await a.tablettePreparee();
  const { abonnement: id } = await a.commanderEtPayer({ email: qui.email, nom: `${prenom} Test` });
  await a.preparerEtEnvoyer(id, t);
  s.avancer(2);
  await a.afficherCode(t);
  const fid = await a.installer(qui, t);
  s.avancer(31);
  s.stripe.finirEssai(id);
  await s.calme();
  return { qui, id, fid };
}
// Refus de la banque, pause à 7 jours, arrêt automatique 30 jours après.
async function arreteePourImpaye(prenom) {
  const f = await abonnee(prenom);
  s.avancer(30);
  s.stripe.banqueRefusePrelevement(f.id);
  await s.calme();
  s.boite.length = 0;
  for (let j = 0; j < 38; j += 1) {
    s.avancer(1);
    // Un mois plus tard, Stripe présente aussi le mois suivant : deux mois dus, le second sans les jours de pause.
    if (j === 30) { s.stripe.moisEnBrouillon(f.id, 'past_due'); await s.calme(); }
    for (const t of ['finDeGrace', 'restitutions']) await deuxFois(t);
  }
  assert.ok(abo(f.id).cancel_at, 'arrêt automatique demandé');
  return f;
}
const ouvertes = (id) => [...s.stripe.etat.factures.values()].filter((f) => f.subscription === id && f.status === 'open');
function toutRegler(id) {
  for (const f of ouvertes(id).slice(1)) s.stripe.payerFacture(f.id);
  s.stripe.banqueAccepteEnRetard(id);
}
const finir = async (id) => {
  s.avancer((abo(id).cancel_at * 1000 - Date.now()) / s.JOUR + 0.1);
  s.stripe.arreterALaDate(id);
  await s.calme();
};

const abonnement = async (fid) => (await famille(fid)).abonnement;
const { euros } = require('../mail');
const CONTINUE = 'Merci, votre retard est réglé : Papote continue';

test('retard réglé avant la date d\'arrêt : l\'arrêt est annulé, un seul e-mail, les mois suivants sont prélevés', async () => {
  const { qui, id, fid } = await arreteePourImpaye('Paul');
  assert.deepStrictEqual(sujets(qui.email).filter((x) => /en pause/.test(x)), ['Papote est en pause'], 'un seul e-mail, tâche lancée deux fois');
  const arret = s.boite.find((m) => m.a === qui.email && /^Papote s'arrête le /.test(m.sujet));
  assert.match(arret.texte, /à régler avant le [\s\S]*Tout revient dès que c'est réglé, et l'abonnement Papote.* continue/);
  assert.strictEqual((await abonnement(fid)).arretImpaye, true, 'l\'appli peut le dire');
  toutRegler(id);
  await s.calme();
  const f = await abonnement(fid);
  assert.deepStrictEqual([f.statut, f.resiliationLe, f.arretPar, f.arretImpaye], ['actif', null, null, null]);
  assert.ok(!abo(id).cancel_at);
  assert.strictEqual(sujets(qui.email).filter((x) => x === CONTINUE).length, 1);
  assert.match(s.boite.find((m) => m.sujet === CONTINUE).texte, /abonnement=arreter/);
  await deuxFois('restitutions');
  assert.strictEqual((await commande(id)).dette.statut, 'reglee');
  assert.ok(!abo(id).cancel_at, 'pas arrêtée de nouveau');
  s.avancer(25);
  const avant = encaisse().length;
  s.stripe.prelevementMensuel(id);
  await s.calme();
  assert.strictEqual(encaisse().length, avant + 1);
  // Bien plus tard, un arrêt ordinaire : le dernier mois est dû, comme pour tout le monde.
  assert.strictEqual((await abonnement(fid)).regleAvant, null);
  await s.appeler('resilierAbonnement', { fid }, qui);
  assert.match(s.boite.at(-1).texte, /ce dernier mois est prélevé/);
  await finir(id);
  assert.strictEqual((await commande(id)).dernierMois.statut, 'fait');
});

test('retard réglé, le client arrête quand même avant la date annoncée : aucun mois de plus, et l\'arrêt ne s\'annule pas tout seul', async () => {
  const { qui, id, fid } = await arreteePourImpaye('Anne');
  toutRegler(id);
  await s.calme();
  assert.ok((await abonnement(fid)).regleAvant);
  const avant = encaisse();
  await s.appeler('resilierAbonnement', { fid }, qui);
  await s.calme();
  assert.match(s.boite.filter((m) => m.a === qui.email).at(-1).texte, /plus rien ne sera prélevé/);
  await deuxFois('restitutions');
  assert.ok(abo(id).cancel_at, 'son choix tient');
  await finir(id);
  assert.deepStrictEqual(encaisse(), avant, '« plus rien ne sera prélevé »');
  assert.strictEqual((await commande(id)).dernierMois.statut, 'aucun');
  assert.strictEqual((await commande(id)).restitution.statut, 'attendue');
});

test('deux mois dus : l\'abonnement continue seulement quand les deux sont réglés', async () => {
  const f = await arreteePourImpaye('Deux');
  const [premier] = ouvertes(f.id);
  s.stripe.payerFacture(premier.id);
  await s.calme();
  assert.ok(abo(f.id).cancel_at, 'il reste un mois à payer');
  assert.ok(!sujets(f.qui.email).includes(CONTINUE));
  s.stripe.banqueAccepteEnRetard(f.id);
  await s.calme();
  assert.ok(!abo(f.id).cancel_at);
  assert.strictEqual(sujets(f.qui.email).filter((x) => x === CONTINUE).length, 1);
  // Dans l'autre ordre : l'abonnement redevient « active » avec un mois encore dû, puis ce mois est payé.
  const g = await arreteePourImpaye('Ordre');
  s.stripe.banqueAccepteEnRetard(g.id);
  await s.calme();
  assert.ok(abo(g.id).cancel_at);
  s.stripe.payerFacture(ouvertes(g.id)[0].id);
  await s.calme();
  assert.ok(!abo(g.id).cancel_at);
  assert.strictEqual((await abonnement(g.fid)).resiliationLe, null);
});

test('arrêt décidé par Tanguy, ou décès déclaré : régler ne relance rien', async () => {
  const x = await arreteePourImpaye('Marc');
  await s.appeler('resilierAbonnement', { fid: x.fid, motif: 'deces' }, x.qui);
  const deuil = s.boite.filter((m) => m.a === x.qui.email).at(-1);
  assert.strictEqual(deuil.sujet, 'Nous pensons bien à vous');
  assert.match(deuil.texte, /Aucun nouveau mois ne sera prélevé/);
  toutRegler(x.id);
  await s.calme();
  assert.ok(abo(x.id).cancel_at);
  const y = await abonnee('Zoe');
  await s.appeler('resilierAbonnement', { fid: y.fid, par: 'papote' }, a.TANGUY);
  s.stripe.banqueRefusePrelevement(y.id);
  await s.calme();
  s.stripe.banqueAccepteEnRetard(y.id);
  await s.calme();
  assert.ok(abo(y.id).cancel_at);
  assert.ok(![...sujets(x.qui.email), ...sujets(y.qui.email)].includes(CONTINUE));
});

test('jamais réglé : arrêté à la date, aucun nouveau mois, un seul rappel de retour ; réglé après, il ne repart pas', async () => {
  const { qui, id, fid } = await arreteePourImpaye('Rose');
  const avant = encaisse();
  await finir(id);
  assert.deepStrictEqual(encaisse(), avant);
  assert.strictEqual((await commande(id)).dernierMois.statut, 'aucun');
  assert.strictEqual((await commande(id)).restitution.statut, 'attendue');
  // Rappel de retour, 7 jours avant la date limite : un seul, même si la tâche tourne deux fois au même instant.
  s.boite.length = 0;
  for (let j = 0; j < 26; j += 1) { s.avancer(1); await deuxFois('restitutions'); }
  assert.deepStrictEqual(sujets(qui.email).filter((x) => /Pensez à nous rendre/.test(x)).length, 1);
  for (const f of ouvertes(id)) s.stripe.payerFacture(f.id);
  await s.calme();
  assert.strictEqual((await abonnement(fid)).statut, 'resilie');
  assert.ok(!sujets(qui.email).includes(CONTINUE));
});


test('Tanguy arrête : juste après un retard réglé, ou par-dessus l\'arrêt automatique, son arrêt tient', async () => {
  const x = await arreteePourImpaye('Luc');
  toutRegler(x.id);
  await s.calme();
  s.avancer(2);
  const avant = encaisse();
  await s.appeler('resilierAbonnement', { fid: x.fid, par: 'papote' }, a.TANGUY);
  await s.calme();
  await deuxFois('restitutions');
  assert.ok(abo(x.id).cancel_at);
  assert.strictEqual((await abonnement(x.fid)).arretImpaye, null);
  assert.match(s.boite.filter((m) => m.a === x.qui.email).at(-1).texte, /plus rien ne sera prélevé/);
  await finir(x.id);
  assert.deepStrictEqual(encaisse(), avant);

  const y = await arreteePourImpaye('Lea');
  s.boite.length = 0;
  await s.appeler('resilierAbonnement', { fid: y.fid, par: 'papote' }, a.TANGUY);
  await s.calme();
  assert.match(s.boite.find((m) => m.a === y.qui.email).texte, /ne le fait plus continuer/);
  assert.strictEqual((await abonnement(y.fid)).arretImpaye, null, 'l\'appli ne promet plus rien');
  s.boite.length = 0;
  for (let j = 0; j < 8; j += 1) { s.avancer(1); await deuxFois('restitutions'); }
  assert.ok(!s.boite.some((m) => /l'abonnement continue/.test(m.texte)), 'le rappel ne promet plus rien');
  toutRegler(y.id);
  await s.calme();
  assert.ok(abo(y.id).cancel_at, 'régler ne relance rien');
  assert.ok(!sujets(y.qui.email).includes(CONTINUE));
});

test('arrêt automatique annoncé, le client demande lui-même l\'arrêt puis règle : sa demande tient', async () => {
  const f = await arreteePourImpaye('Cleo');
  s.boite.length = 0;
  await s.appeler('resilierAbonnement', { fid: f.fid }, f.qui);
  await s.appeler('resilierAbonnement', { fid: f.fid }, f.qui);
  await s.calme();
  const recus = s.boite.filter((m) => m.a === f.qui.email);
  assert.deepStrictEqual(recus.map((m) => m.sujet), ['Votre résiliation Papote est enregistrée']);
  assert.match(recus[0].texte, /ne le fait plus continuer/);
  assert.doesNotMatch(recus[0].texte, /Garder mon abonnement/);
  toutRegler(f.id);
  await s.calme();
  assert.ok(abo(f.id).cancel_at);
  assert.ok(!sujets(f.qui.email).includes(CONTINUE));
});

test('relances de Stripe finies (« unpaid ») : le mois resté en brouillon se paie aussi, puis l\'abonnement continue', async () => {
  const f = await abonnee('Nina');
  s.avancer(30);
  s.stripe.banqueRefusePrelevement(f.id);
  await s.calme();
  for (let j = 0; j < 38; j += 1) {
    s.avancer(1);
    if (j === 30) { s.stripe.moisEnBrouillon(f.id); await s.calme(); }
    for (const t of ['finDeGrace', 'restitutions']) await deuxFois(t);
  }
  const arret = s.boite.find((m) => m.a === f.qui.email && /^Papote s'arrête le /.test(m.sujet));
  // Le mois refusé en entier, et le suivant sans ses jours de pause (Tanguy, 29/12 : « il faut qu'il paie au prorata »).
  const [plein, partiel] = ouvertes(f.id);
  assert.strictEqual(plein.amount_due, 2990);
  const [, jours, sur] = partiel.lines.data[1].description.match(/^Jours de pause non comptés : (\d+) sur (\d+)$/).map(Number);
  assert.strictEqual(sur - jours, 7, 'les 7 jours avant la pause sont dus');
  assert.strictEqual(partiel.amount_due, Math.round((2990 * 7) / sur));
  const du = euros(plein.amount_due + partiel.amount_due);
  assert.ok(arret.texte.includes(`${du} à régler avant le`), `${du} dans l'e-mail`);
  assert.strictEqual((await commande(f.id)).dette.montant, plein.amount_due + partiel.amount_due);
  assert.strictEqual(ouvertes(f.id).length, 2);
  for (const x of ouvertes(f.id)) s.stripe.payerFacture(x.id);
  await s.calme();
  assert.ok(!abo(f.id).cancel_at);
  assert.strictEqual((await abonnement(f.fid)).statut, 'actif');
  assert.strictEqual(sujets(f.qui.email).filter((x) => x === CONTINUE).length, 1);
});

test('mois dû annulé pour une hospitalisation : l\'abonnement continue, sans remercier d\'un paiement', async () => {
  const f = await abonnee('Hugo');
  s.avancer(30);
  s.stripe.banqueRefusePrelevement(f.id);
  await s.calme();
  for (let j = 0; j < 38; j += 1) { s.avancer(1); for (const t of ['finDeGrace', 'restitutions']) await deuxFois(t); }
  assert.ok(abo(f.id).cancel_at);
  await s.appeler('pauseHospitalisation', { commande: f.id, depuis: Date.now() - 65 * 86400e3, jusqua: Date.now() - 40 * 86400e3 }, a.TANGUY);
  await s.calme();
  assert.ok(!abo(f.id).cancel_at);
  assert.ok(!sujets(f.qui.email).includes(CONTINUE));
  assert.ok(sujets(f.qui.email).includes('Plus rien à régler : Papote continue'));
});

test('second impayé après une reprise : pause, nouvel arrêt annoncé, réglé de nouveau, l\'abonnement continue', async () => {
  const { qui, id, fid } = await arreteePourImpaye('Yann');
  toutRegler(id);
  await s.calme();
  await deuxFois('restitutions');
  s.avancer(25);
  s.stripe.prelevementMensuel(id);
  await s.calme();
  s.avancer(30);
  s.stripe.banqueRefusePrelevement(id);
  await s.calme();
  s.boite.length = 0;
  for (let j = 0; j < 38; j += 1) { s.avancer(1); for (const t of ['finDeGrace', 'restitutions']) await deuxFois(t); }
  assert.ok(abo(id).cancel_at);
  assert.strictEqual(sujets(qui.email).filter((x) => /^Papote s'arrête le /.test(x)).length, 1);
  toutRegler(id);
  await s.calme();
  assert.strictEqual((await abonnement(fid)).resiliationLe, null);
  assert.strictEqual(sujets(qui.email).filter((x) => x === CONTINUE).length, 1);
});

test('réglé en cours de mois : les jours de pause sont retirés du prélèvement suivant, et du dernier mois à l\'arrêt', async () => {
  for (const arrete of [false, true]) {
    const f = await abonnee(arrete ? 'Iris' : 'Jade');
    s.avancer(30);
    s.stripe.banqueRefusePrelevement(f.id);
    await s.calme();
    // En pause au bout de 7 jours, réglé 11 jours après.
    for (let j = 0; j < 8; j += 1) { s.avancer(1); await deuxFois('finDeGrace'); }
    assert.strictEqual((await abonnement(f.fid)).statut, 'suspendu');
    s.avancer(10);
    s.stripe.banqueAccepteEnRetard(f.id);
    await s.calme();
    assert.strictEqual((await abonnement(f.fid)).statut, 'actif');
    assert.strictEqual((await commande(f.id)).pausesImpaye.length, 1);
    const jours = 11;
    if (arrete) {
      await s.appeler('resilierAbonnement', { fid: f.fid }, f.qui);
      await finir(f.id);
      const m = (await commande(f.id)).dernierMois;
      assert.strictEqual(m.statut, 'fait');
      assert.ok([28, 29, 30, 31].some((n) => Math.round(2990 * (n - jours) / n) === m.montant), `${m.montant}`);
      assert.strictEqual(encaisse().at(-1), m.montant);
    } else {
      s.avancer(12);
      const facture = s.stripe.moisEnBrouillon(f.id, 'active');
      await s.calme();
      const x = s.stripe.etat.factures.get(facture);
      assert.strictEqual(x.status, 'draft', 'Stripe la prélève lui-même ensuite');
      assert.ok([28, 29, 30, 31].some((n) => Math.round(2990 * (n - jours) / n) === x.amount_due), `${x.amount_due}`);
      s.stripe.payerFacture(facture);
      await s.calme();
      assert.ok(!s.boite.some((m) => /Jours de pause prélevés en trop/.test(m.sujet)));
      // Le mois d'après, sans pause : plein tarif.
      s.avancer(30);
      const suivante = s.stripe.moisEnBrouillon(f.id, 'active');
      await s.calme();
      assert.strictEqual(s.stripe.etat.factures.get(suivante).amount_due, 2990);
    }
  }
});

test('jours de pause pas retirés (message de Stripe manqué) : Papote est prévenu, avec la somme à rendre', async () => {
  const f = await abonnee('Zack');
  s.avancer(30);
  s.stripe.banqueRefusePrelevement(f.id);
  await s.calme();
  for (let j = 0; j < 8; j += 1) { s.avancer(1); await deuxFois('finDeGrace'); }
  s.avancer(10);
  s.stripe.banqueAccepteEnRetard(f.id);
  await s.calme();
  s.avancer(12);
  s.stripe.prelevementMensuel(f.id); // sans « invoice.created »
  await s.calme();
  const alertes = s.boite.filter((m) => /Jours de pause prélevés en trop/.test(m.sujet));
  assert.strictEqual(alertes.length, 1);
  assert.match(alertes[0].texte, /11 jours sur (28|30|31)/);
});

// « Régler » (regler.js) : la carte une seule fois, puis toutes les factures.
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
  assert.ok(page.params.custom_text.submit.message.startsWith(`${(du / 100).toFixed(2).replace('.', ',')} € seront prélevés`));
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
