// Colis parti, tablette pas encore entrée dans la famille (audit de l'admin du 11/11/2026, section 1, décision de
// Tanguy du 12/11). Depuis la « famille préparée », la commande a sa famille dès le paiement : « tablette installée »
// se lit avec tabletteDansLaFamille (famille-preparee.js), jamais avec « la commande a une famille ».
// Ce que l'admin lit (gestionDonnees), ce que la nuit corrige (stock) et le récap du lundi.

const test = require('node:test');
const assert = require('node:assert');
const s = require('./simulation');
const a = require('./acteurs');
const { brancher, commande } = require('./commun');

brancher();

const ligne = async (id) => (await s.appeler('gestionDonnees', {}, a.TANGUY)).commandes.find((c) => c.id === id);
const recap = async () => {
  s.boite.length = 0;
  await s.tache('gestionRecap');
  const m = s.boite.find((x) => x.a === 'contact@mapapote.fr');
  assert.ok(m, 'récap envoyé');
  return m.texte;
};

test('colis déposé : la tablette reste « envoyée » la nuit, le récap dit « pas jumelée » après 20 jours, puis elle entre', async () => {
  const paul = await s.compte('Paul', 'paul@exemple.fr');
  const t = await a.tablettePreparee();
  const { abonnement: id } = await a.commanderEtPayer({ email: paul.email });
  await a.preparerEtEnvoyer(id, t);
  const c = await commande(id);
  assert.ok(c.fid && c.famillePreparee && !c.tabletteRelieeLe, 'famille préparée, tablette pas entrée');

  // L'admin reçoit de quoi appliquer la même règle que le serveur.
  const l = await ligne(id);
  assert.strictEqual(l.famillePreparee, true);
  assert.strictEqual(l.tabletteRelieeLe, null);

  // La nuit ne la croit pas « chez le client » parce que la commande a une famille.
  await s.tache('gestionAutomatique');
  assert.strictEqual((await s.lire(`stock/${t.fiche}`)).etat, 'envoyee');

  s.avancer(21);
  assert.match(await recap(), /1 tablette reçue mais pas jumelée après 20 jours/);

  // Mamie allume la tablette : elle entre seule dans sa famille.
  await a.afficherCode(t);
  await a.entrerDansLaFamille(t);
  assert.ok((await ligne(id)).tabletteRelieeLe, 'date d\'entrée transmise à l\'admin');
  await s.tache('gestionAutomatique');
  assert.strictEqual((await s.lire(`stock/${t.fiche}`)).etat, 'chez-client');
  assert.doesNotMatch(await recap(), /pas jumelée/);
});

test('colis jamais retiré, revenu chez Tanguy : le récap le dit et « Colis revenu » annule et rembourse', async () => {
  const lea = await s.compte('Léa', 'lea@exemple.fr');
  const t = await a.tablettePreparee();
  const { abonnement: id } = await a.commanderEtPayer({ email: lea.email, nom: 'Léa Durand' });
  await a.preparerEtEnvoyer(id, t);
  // Sendcloud : « Returned to sender » (livraison.js), noté sur l'étiquette aller.
  await s.db.doc(`commandes/${id}`).update({ 'etiquettes.aller.retourExpediteur': true });
  assert.match(await recap(), /Colis de Léa Durand en retour chez vous \(jamais retiré\)/);

  const r = await s.appeler('gestionAnnulerCommande', { commande: id, colisRevenu: true }, a.TANGUY);
  assert.ok(r, 'annulation acceptée');
  await s.calme();
  assert.strictEqual((await commande(id)).expedition, 'annulee');
  // Son propre e-mail (A4, Tanguy 12/11), plus « la tablette ne partira pas ».
  const m = s.boite.filter((x) => x.a === lea.email).at(-1);
  assert.strictEqual(m.sujet, 'Votre colis Papote nous est revenu');
  assert.match(m.texte, /Votre colis n'a pas été retiré et nous est revenu\.\n\nNous vous remboursons les 60 €\.\n\nÉcrivez-nous si vous voulez un nouvel envoi\./);
  assert.doesNotMatch(m.texte, /ne partira pas/);
  assert.deepStrictEqual(m.entetes, {}, 'e-mail de service : pas de désinscription');
});

// « Reprendre le colis » (Tanguy, 09/12) : « Colis déposé » touché trop tôt, le colis est encore chez lui.
test('colis repris : la tablette rallumée chez Tanguy n\'entre pas dans la famille, puis le vrai dépôt la fait entrer', async () => {
  const zoe = await s.compte('Zoé', 'zoe@exemple.fr');
  const t = await a.tablettePreparee();
  const { abonnement: id } = await a.commanderEtPayer({ email: zoe.email, nom: 'Zoé Martin' });
  await a.preparerEtEnvoyer(id, t);
  const partis = s.boite.filter((x) => x.a === zoe.email && /suivi|parti|route/i.test(`${x.sujet} ${x.texte}`)).length;
  assert.ok(partis >= 1, 'e-mail « colis parti » reçu');
  const stockAvant = (await s.db.collection('accessoires').get()).docs.map((d) => [d.id, d.get('quantite')]);
  s.avancer(6);
  await s.tache('rappelsJumelage');
  assert.ok((await commande(id)).rappels >= 1, 'un rappel « branchez la tablette » est parti');

  const r = await s.appeler('gestionReprendreColis', { commande: id }, a.TANGUY);
  assert.strictEqual(r.mailDejaParti, true);
  await s.calme();
  let c = await commande(id);
  assert.strictEqual(c.expedition, 'a-preparer');
  assert.ok(!c.envoyeeLe && !c.rappels && !c.alerteConnexion, 'départ, rappels et alerte effacés');
  assert.strictEqual(c.suivi, '12345678', 'même colis : numéro de suivi gardé');
  const fiche = await s.lire(`stock/${t.fiche}`);
  assert.strictEqual(fiche.etat, 'preparee');
  assert.strictEqual(fiche.commande, id, 'toujours réservée à la commande');
  assert.deepStrictEqual(fiche.accessoires, []);
  for (const [aid, q] of stockAvant) {
    const maintenant = (await s.lire(`accessoires/${aid}`)).quantite;
    assert.ok(maintenant >= q, 'accessoires rentrés au stock');
  }
  // La commande revient dans « À préparer », plus dans les colis en route.
  assert.strictEqual((await ligne(id)).expedition, 'a-preparer');

  // Tanguy rallume la tablette chez lui : elle affiche son code mais n'entre pas dans la famille.
  await a.afficherCode(t);
  assert.notStrictEqual((await s.lire(`pairings/${t.code}`)).status, 'confirmed');
  assert.ok(!(await commande(id)).tabletteRelieeLe, 'pas entrée dans la famille');

  // Deux fois de suite : rien à reprendre.
  await assert.rejects(s.appeler('gestionReprendreColis', { commande: id }, a.TANGUY), /rien à reprendre/);

  // Vrai dépôt, même numéro : pas de 2e e-mail « colis parti », et la tablette entre chez le client.
  const avant = s.boite.filter((x) => x.a === zoe.email).length;
  await s.appeler('tabletteEnvoyee', { commande: id, suivi: '12345678', tablette: t.ref }, a.TANGUY);
  await s.appeler('gestionStock', { action: 'modifier', id: t.fiche, champs: { etat: 'envoyee', commande: id } }, a.TANGUY);
  await s.calme();
  assert.strictEqual(s.boite.filter((x) => x.a === zoe.email).length, avant, 'pas de 2e e-mail pour le même colis');
  c = await commande(id);
  assert.strictEqual(c.expedition, 'envoyee');
  assert.ok(c.envoyeeLe, 'nouvelle date de départ');
  await a.afficherCode(t);
  await a.entrerDansLaFamille(t);
  assert.ok((await commande(id)).tabletteRelieeLe, 'entrée dans la famille après le vrai dépôt');

  // Une fois dans la famille : plus de reprise possible.
  await assert.rejects(s.appeler('gestionReprendreColis', { commande: id }, a.TANGUY), /déjà entrée dans sa famille/);
});

test('colis repris puis redéposé avec un autre numéro : le client reçoit le nouveau lien de suivi', async () => {
  const noe = await s.compte('Noé', 'noe@exemple.fr');
  const t = await a.tablettePreparee();
  const { abonnement: id } = await a.commanderEtPayer({ email: noe.email });
  await a.preparerEtEnvoyer(id, t);
  await s.appeler('gestionReprendreColis', { commande: id }, a.TANGUY);
  await s.calme();
  const avant = s.boite.filter((x) => x.a === noe.email).length;
  await s.appeler('tabletteEnvoyee', { commande: id, suivi: '87654321', tablette: t.ref }, a.TANGUY);
  await s.calme();
  assert.strictEqual(s.boite.filter((x) => x.a === noe.email).length, avant + 1, 'nouvel e-mail avec le nouveau numéro');
});

test('colis noté arrivé par le suivi : plus de reprise', async () => {
  const ana = await s.compte('Ana', 'ana@exemple.fr');
  const t = await a.tablettePreparee();
  const { abonnement: id } = await a.commanderEtPayer({ email: ana.email });
  await a.preparerEtEnvoyer(id, t);
  await s.db.doc(`commandes/${id}`).update({ 'preparation.recuLe': Date.now(), 'preparation.recuPar': 'suivi Mondial Relay' });
  await assert.rejects(s.appeler('gestionReprendreColis', { commande: id }, a.TANGUY), /noté arrivé chez le client/);
});
