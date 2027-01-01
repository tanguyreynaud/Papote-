// Ce que Papote voit et compte (31/12) : chaque chiffre des livres, du récap et de l'admin comparé à ce que Stripe et la
// base disent. Paiement repris par la banque, matériel non rendu facturé puis remboursé, facture arrivée après la clôture.

const test = require('node:test');
const assert = require('node:assert');
const s = require('./simulation');
const a = require('./acteurs');
const { brancher, commande } = require('./commun');
const { abonnee, finir } = require('./impaye-commun');

brancher();

// Clé de test : les livres et le récap disent 0 € (gestion.js, argentReel). Ici on vérifie les sommes d'une vraie vente.
const cleSimulation = process.env.STRIPE_SECRET;
test.beforeEach(() => { process.env.STRIPE_SECRET = 'sk_live_simulation'; });
test.after(() => { process.env.STRIPE_SECRET = cleSimulation; });

const PAPOTE = 'contact@mapapote.fr';
const encaisse = () => [...s.stripe.etat.paiements.values()].filter((p) => p.status === 'succeeded');
const somme = (l) => l.reduce((t, x) => t + x, 0);
const cle = (ms = Date.now()) => new Date(ms).toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' }).slice(0, 7);
const auMoisSuivant = () => { const c = cle(); while (cle() === c) s.avancer(1); };
const livre = async (type, c) => s.contenus.get(`gestion/archives/${c}/${type}-${c}.csv`).toString('utf8');

// Les livres et le récap ne comptent l'argent qu'avec la vraie clé Stripe (en mode test : 0 €, taches-31-12.parcours.js).
const enVrai = async (tache) => {
  const c = process.env.STRIPE_SECRET;
  process.env.STRIPE_SECRET = 'sk_live_simulation';
  try { await s.tache(tache); } finally { process.env.STRIPE_SECRET = c; }
};

test('paiement repris par la banque : ôté des encaissements (admin, livre des recettes, récap) ; litige gagné, il revient', async () => {
  await abonnee('Simone');
  const pi = encaisse().at(-1);
  const total = somme(encaisse().map((p) => p.amount));
  const litige = s.stripe.contester(pi.id);
  await s.calme();
  const lire = async () => {
    const r = await s.appeler('gestionStripe', { debut: Date.now() - 200 * s.JOUR, fin: Date.now() + s.JOUR }, a.TANGUY);
    const l = r.mouvements.filter((m) => ['abonnement', 'tablette-non-rendue', 'remboursement', 'litige'].includes(m.nature));
    return somme(l.map((m) => m.montant));
  };
  assert.strictEqual(await lire(), total - pi.amount, 'admin');
  s.boite.length = 0;
  await enVrai('gestionRecap');
  await s.calme();
  const recap = s.boite.find((m) => m.a === PAPOTE);
  assert.match(recap.texte, new RegExp(`${(pi.amount / 100).toFixed(2).replace('.', ',')}\\s€ remboursés`), recap.texte.slice(0, 600));
  s.stripe.clore(litige, 'won');
  await s.calme();
  assert.strictEqual(await lire(), total, 'gagné : l\'argent est revenu');
  s.stripe.etat.litiges[0].status = 'lost';
  const c = cle();
  const duMois = somme(encaisse().filter((p) => cle(p.created * 1000) === c).map((p) => p.amount));
  auMoisSuivant();
  await enVrai('gestionCloture');
  await s.calme();
  assert.strictEqual((await s.lire('gestion/archives')).mois[c].recettes.total, duMois - pi.amount, 'livre des recettes');
  assert.match(await livre('livre-des-recettes', c), /Contestation bancaire/);
});

test('matériel non rendu prélevé et facturé : la clôture ne dit pas « aucun paiement trouvé », le livre porte le numéro ; rendu ensuite, un avoir, une seule fois', async () => {
  const f = await abonnee('Ginette');
  await s.appeler('resilierAbonnement', { fid: f.fid }, f.qui);
  await finir(f.id);
  await s.tache('restitutions');
  await s.calme();
  s.avancer(32);
  await s.tache('restitutions');
  await s.calme();
  const { restitution } = await commande(f.id);
  assert.strictEqual(restitution.statut, 'facturee');
  // Le vrai Stripe n'attache aucune facture à un prélèvement direct (le faux lui en invente une).
  const direct = s.stripe.etat.paiements.get(restitution.paiement);
  s.stripe.etat.factures.delete(direct.invoice);
  direct.invoice = null; direct.latest_charge.invoice = null;
  await s.tache('gestionAutomatique');
  await s.tache('gestionCopieVentes');
  await s.calme();
  const facture = [...s.stripe.etat.factures.values()].find((x) => x.paid_out_of_band);
  assert.ok(facture && facture.number, 'facture du matériel');
  const c = cle();
  auMoisSuivant();
  await enVrai('gestionCloture');
  await s.calme();
  const fiche = (await s.lire('gestion/archives')).mois[c];
  assert.deepStrictEqual(fiche.controle, []);
  assert.match(await livre('livre-des-recettes', c), new RegExp(`;${facture.number};[^\\n]*Matériel`));

  await s.appeler('tabletteRendue', { commande: f.id, manquants: [] }, a.TANGUY);
  await s.calme();
  for (let i = 0; i < 2; i += 1) { await s.tache('gestionAutomatique'); await s.calme(); }
  const auto = await s.lire('gestion/automatique');
  assert.deepStrictEqual(auto.erreurs, []);
  const avoirs = s.stripe.etat.avoirs.filter((x) => x.invoice === facture.id);
  assert.deepStrictEqual(avoirs.map((x) => x.amount), [facture.amount_due]);
});

test('facture d\'un mois déjà clôturé, arrivée après : le registre des achats du mois et de l\'année sont refaits à la clôture suivante', async () => {
  const depense = (libelle, montant, date) => s.db.collection('depenses').add({ libelle, montant, date: new Date(date), categorie: 'autre', creeLe: new Date() });
  // Clôture de décembre (et de l'année) le 1er janvier.
  while (cle().slice(5) !== '12') s.avancer(5);
  const c = cle(); const an = c.slice(0, 4);
  await depense('Comptable', 1500, Date.now());
  const le = Date.now();
  auMoisSuivant();
  await s.tache('gestionCloture');
  await s.calme();
  assert.strictEqual((await s.lire('gestion/archives')).annees[an].achats.total, 1500);
  s.avancer(3);
  await depense('Hébergement de décembre', 4200, le);
  auMoisSuivant();
  await s.tache('gestionCloture');
  await s.calme();
  const archives = await s.lire('gestion/archives');
  assert.strictEqual(archives.mois[c].achats.total, 5700, 'mois');
  assert.strictEqual(archives.annees[an].achats.total, 5700, 'année');
  assert.match(await livre('registre-des-achats', an), /Hébergement de décembre/);
  // Rien de nouveau : pas refait une troisième fois.
  s.boite.length = 0;
  auMoisSuivant();
  await s.tache('gestionCloture');
  await s.calme();
  assert.doesNotMatch(s.boite.find((m) => m.a === PAPOTE).texte, /[Dd]écembre/);
});

test('mois refait, facture payée trois semaines après la fin du mois : pas de fausse alerte « aucun paiement trouvé »', async () => {
  const f = await abonnee('Lucette');
  s.avancer(30);
  while (Number(new Date(Date.now()).toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' }).slice(8)) < 20) s.avancer(1);
  s.stripe.banqueRefusePrelevement(f.id);
  await s.calme();
  const c = cle(); const le = Date.now();
  auMoisSuivant();
  await s.tache('gestionCloture');
  await s.calme();
  s.avancer(20);
  s.stripe.banqueAccepteEnRetard(f.id);
  await s.calme();
  await s.db.collection('depenses').add({ libelle: 'Colis', montant: 900, date: new Date(le), categorie: 'autre', creeLe: new Date() });
  auMoisSuivant();
  await s.tache('gestionCloture');
  await s.calme();
  const fiche = (await s.lire('gestion/archives')).mois[c];
  assert.strictEqual(fiche.achats.total, 900, 'mois refait');
  assert.deepStrictEqual(fiche.controle, []);
});
