// La première vraie commande de bout en bout, rejouée telle que Tanguy l'a vécue le 05/12/2026 : T-003 remise à zéro
// et allumée chez lui (son code affiché), carte SIM Sosh notée avec son seul numéro, commande sur le site payée par
// carte, « Préparer l'envoi » dans l'admin, puis la tablette doit entrer tout de suite dans la famille et celui qui a
// payé y être invité. Joué avec les vraies fonctions (simulation.js).
//
// Chaque accroc du 05/12 a son contrôle, marqué [accroc n] ; ce scénario échoue tant qu'il n'est pas corrigé :
//   1  paiement refusé par Stripe (prorata « none » avec un prix unique)  faux-stripe.js refuse comme Stripe
//   2  « 36 jours gratuits » affiché sur la page de paiement              essai de la page : 30 jours au plus
//   3  ICCID exigé, introuvable sur une carte sans support                test de la carte avec le seul numéro
//   5  répondeur Orange pas coupé (##002# refusé)                         PAS ENCORE couvert : attend le correctif choisi
//   6  tablette reliée seulement au renouvellement de son code (15 min)   reliée dès « Remis en main propre »
//   7  e-mails de jumelageAutomatique jamais partis (secret non déclaré)  simulation.js : secret non déclaré = erreur
// 4 (numéros des étapes de « Préparer l'envoi ») et 8 (alignements) sont dans l'admin (dlattc) : pas couverts ici.
// Le vrai Stripe (page de paiement ouverte dans un navigateur) : vrai-stripe.reel.js.

const test = require('node:test');
const assert = require('node:assert');
const s = require('./simulation');
const a = require('./acteurs');
const { brancher, mailsA, commande } = require('./commun');

brancher();

// Carte SIM Sosh de T-003 : pas de support, donc pas d'ICCID lisible à la main. Seule la tablette le lit.
const NUMERO_SOSH = '06 08 99 16 12';
const ICCID_LU_PAR_LA_TABLETTE = '8933010012345678901';

// Tanguy note la carte dans l'admin avec son seul numéro (Stock, Cartes SIM).
async function carteSansIccid() {
  const { id } = await s.appeler('gestionSim', { action: 'ajouter', champs: {
    statut: 'stock', operateur: 'Sosh', periode: 'mois', numero: NUMERO_SOSH, prix: 1099,
    horsForfaitBloque: true, blocages: { surtaxes: true, smsPlus: true, internetPlus: true, etranger: true },
  } }, a.TANGUY);
  return id;
}

// Chaque accroc encore là est noté, puis contourné comme Tanguy l'a fait le 05/12, pour aller jusqu'au bout et voir
// TOUS les accrocs restants d'un seul passage. Le scénario échoue à la fin avec la liste.
const accrocs = [];
const constater = (ok, message) => { if (!ok) accrocs.push(message); return ok; };

const etatSim = (t) => s.appeler('gestionStock', { action: 'simEtat', stock: t.fiche }, a.TANGUY);

test.beforeEach(() => { accrocs.length = 0; });

test('commande du 05/12 rejouée : T-003 allumée chez Tanguy, SIM sans ICCID, payée par carte, préparée, reliée tout de suite, payeur invité', async () => {
  const tanguy = await s.compte('Tanguy', 'tanguy.client@exemple.fr');

  // 1. T-003 remise à zéro, réinstallée : elle est « préparée » et affiche son code (écran « On prépare votre tablette »).
  const t = await a.tablettePreparee();
  await a.afficherCode(t);
  const codeDuMatin = t.code;
  const simId = await carteSansIccid();

  // 2. Commande sur mapapote.fr, payée par carte.
  //    [accroc 1] faux-stripe.js refuse proration_behavior « none » avec la mise en service (prix unique), comme Stripe.
  const session = await a.commanderSurLeSite({ email: tanguy.email });
  const params = s.stripe.etat.sessions.get(session).params;
  //    [accroc 2] Stripe écrit « N jours gratuits » en tête de sa page, N = la période d'essai de la page. Le 05/12 :
  //    36 (envoi estimé 7 jours + 30). Correctif de Gestion (lot l) : 30 jours au plus sur la page, la vraie date du
  //    premier prélèvement étant posée au paiement reçu puis recalée à la réception.
  const sd = params.subscription_data || {};
  const joursAffiches = sd.trial_end ? Math.round((sd.trial_end * 1000 - Date.now()) / s.JOUR) : (sd.trial_period_days || 0);
  constater(joursAffiches <= 30, `[accroc 2] la page de paiement annoncera « ${joursAffiches} jours gratuits » (30 au plus)`);
  const { abonnement: id } = s.stripe.payerSession(session, { email: tanguy.email, nom: 'Tanguy R', carte: true });
  await s.calme();
  let c = await commande(id);
  assert.strictEqual(c.expedition, 'a-preparer');
  assert.ok(c.fid && c.famillePreparee, 'famille préparée au paiement');
  const fid = c.fid;
  assert.ok(await s.lire(`families/${fid}/invitations/${tanguy.email}`), 'celui qui a payé est invité dans sa famille');

  // 3. « Préparer l'envoi » : T-003 et sa carte.
  await s.appeler('gestionStock', { action: 'modifier', id: t.fiche, champs: { commande: id } }, a.TANGUY);
  await s.appeler('gestionSim', { action: 'modifier', id: simId, champs: { tablette: t.fiche } }, a.TANGUY);
  assert.strictEqual((await s.lire(`stock/${t.fiche}`)).simId, simId, 'carte reliée à T-003');

  //    [accroc 3] « Tester la carte » avec le seul numéro : la tablette lit l'ICCID elle-même. Le 05/12, Tanguy a dû
  //    mettre un faux ICCID pour pouvoir tester, puis recopier stock/T-003.simTest.iccid à la main. Ce qui est vérifié :
  //    le test part sans ICCID. La reprise de l'ICCID lu (automatique, ou bouton de l'admin) n'est pas figée ici : si
  //    la carte n'a toujours pas d'ICCID, le geste de l'admin est rejoué avec l'ICCID que la tablette a lu.
  const ordre = () => s.appeler('gestionStock', { action: 'simOrdre', stock: t.fiche, type: 'simTest' }, a.TANGUY);
  let refus = null;
  await ordre().catch((e) => { refus = e; });
  if (!constater(!refus, `[accroc 3] « Tester la carte » refusé sans ICCID : « ${refus && refus.message} »`)) {
    await s.appeler('gestionSim', { action: 'modifier', id: simId, champs: { iccid: ICCID_LU_PAR_LA_TABLETTE } }, a.TANGUY);
    await ordre();
  }
  await a.repondreOrdreSim(t, { iccid: ICCID_LU_PAR_LA_TABLETTE, mnc: '01', operateur: 'Orange F' });
  let v = await etatSim(t);
  if (!v.ok && !(await s.lire(`sims/${simId}`)).iccid) {
    const lu = ((await s.lire(`stock/${t.fiche}`)).simTest || {}).iccid;
    assert.strictEqual(lu, ICCID_LU_PAR_LA_TABLETTE, 'l\'ICCID lu par la tablette est gardé sur sa fiche (stock.simTest.iccid)');
    await s.appeler('gestionSim', { action: 'modifier', id: simId, champs: { iccid: lu } }, a.TANGUY);
    v = await etatSim(t);
    if (!v.ok) { // le serveur veut un test fait avec la carte notée
      await ordre();
      await a.repondreOrdreSim(t, { iccid: ICCID_LU_PAR_LA_TABLETTE, mnc: '01', operateur: 'Orange F' });
      v = await etatSim(t);
    }
  }
  assert.strictEqual(v.ok, true, `carte lue par la tablette mais pas acceptée : « ${v.message} »`);

  //    Étapes de l'envoi, puis « Remis en main propre » (le 05/12, T-003 est restée chez Tanguy). Pour « Colis
  //    déposé », la tablette n'est volontairement PAS reliée au dépôt : elle le sera à son premier code chez le proche
  //    (sinon l'abonnement démarrerait avant la réception). La tablette, elle, n'a pas bougé : toujours le même code.
  const faits = {};
  for (const cle of ['mode', 'tablette', 'sim', 'sim-installer']) {
    faits[cle] = Date.now();
    await s.appeler('gestionParcours', { type: 'envoi', commande: id, preparation: { etape: Object.keys(faits).length, faits, tablette: t.fiche, mode: 'main' } }, a.TANGUY);
  }
  await s.appeler('tabletteEnvoyee', { commande: id, mainPropre: true, tablette: t.ref }, a.TANGUY);
  await s.appeler('gestionStock', { action: 'modifier', id: t.fiche, champs: { etat: 'envoyee', commande: id } }, a.TANGUY);
  await s.calme();
  c = await commande(id);
  assert.strictEqual(c.expedition, 'envoyee');
  assert.strictEqual(c.remise, 'main-propre');
  assert.strictEqual(t.code, codeDuMatin, 'aucun nouveau code : la tablette n\'a pas été touchée');

  // 4. [accroc 6] Remise en main propre : la tablette qui attend avec son code entre TOUT DE SUITE dans la famille,
  //    sans attendre le code suivant (un quart d'heure plus tard le 05/12).
  const p = await s.lire(`pairings/${codeDuMatin}`);
  if (!constater(p.status === 'confirmed' && p.fid === fid, `[accroc 6] la tablette attend son prochain code (statut ${p.status}) au lieu d'entrer tout de suite`)) {
    await a.afficherCode(t); // le code suivant, un quart d'heure plus tard le 05/12
    assert.strictEqual((await s.lire(`pairings/${t.code}`)).status, 'confirmed', 'même avec un nouveau code, la tablette n\'entre pas');
  }
  await a.entrerDansLaFamille(t);
  c = await commande(id);
  assert.ok(c.preparation.recuLe, 'tablette reliée : commande notée reçue');
  assert.strictEqual((await s.lire(`stock/${t.fiche}`)).fid, fid);

  // 5. Celui qui a payé ouvre l'appli par son invitation et devient responsable.
  await a.entrerParInvitation(tanguy, fid);
  assert.strictEqual((await s.lire(`families/${fid}`)).createdBy, tanguy.uid, 'le payeur est responsable');
  assert.ok(mailsA(tanguy.email).some((m) => /commande/i.test(m)), 'e-mail de confirmation de commande');

  // [accroc 7] Aucune fonction n'a lu un secret qu'elle ne déclare pas (vérifié à la fin par commun.js : s.erreurs).
  await s.calme();
  s.secretsLus.forEach((m) => constater(false, `[accroc 7] ${m}`));
  // Le scénario dit lui-même les secrets manquants : ils ne comptent pas une 2e fois dans les erreurs de fin.
  s.secretsLus.forEach((m) => s.erreurs.splice(s.erreurs.indexOf(m), 1));
  assert.deepStrictEqual(accrocs, [], `accrocs du 05/12 encore là :\n- ${accrocs.join('\n- ')}`);
});

// [accroc 7] Les alertes de jumelageAutomatique partent vraiment : une tablette notée partie chez un client mais
// reliée à aucune commande affiche son code. Papote doit recevoir l'e-mail (le 05/12 : jamais parti, mot de passe vide).
test('[accroc 7] alerte de jumelage : l\'e-mail à Papote part vraiment (MAIL_MOT_DE_PASSE déclaré)', async () => {
  const t = await a.tablettePreparee();
  await s.db.doc(`stock/${t.fiche}`).update({ etat: 'envoyee', commande: null });
  s.boite.length = 0;
  await a.afficherCode(t);
  assert.deepStrictEqual(s.secretsLus, [], '[accroc 7] jumelageAutomatique lit MAIL_MOT_DE_PASSE sans le déclarer');
  assert.ok(s.boite.some((m) => m.a === 'contact@mapapote.fr' && /sans famille/.test(m.sujet)), '[accroc 7] aucune alerte e-mail à Papote');
  // Le scénario a vérifié lui-même l'erreur de secret : elle ne compte pas une 2e fois à la fin (les autres, si).
  s.secretsLus.forEach((m) => s.erreurs.splice(s.erreurs.indexOf(m), 1));
});
