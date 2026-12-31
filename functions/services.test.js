const test = require('node:test');
const assert = require('node:assert');
const s = require('./services');
const { regles: g } = require('./gestion');

const JOUR = 864e5;
const maintenant = Date.UTC(2026, 11, 21, 12);

test('services : liste de départ, fiche modifiée, fiche retirée, fiche ajoutée', () => {
  const liste = s.fusionner([
    { id: 'ovh-domaine', echeance: maintenant + 10 * JOUR, auto: false },
    { id: 'github', retire: true },
    { id: 'abc', nom: 'Canva', prix: '12 € par mois' },
  ]);
  assert.strictEqual(liste.length, s.DEPART.length);
  assert.strictEqual(liste[0].id, 'ovh-domaine');
  assert.strictEqual(liste[0].nom, 'Nom de domaine mapapote.fr');
  assert.strictEqual(liste[0].echeance, maintenant + 10 * JOUR);
  assert.ok(!liste.some((x) => x.id === 'github'));
  assert.strictEqual(liste.at(-1).nom, 'Canva');
  assert.strictEqual(liste.at(-1).auto, false);
});

test('services : champs nettoyés (lien https seulement, échéance)', () => {
  const c = s.champsService({ nom: '  OVH  ', lien: 'javascript:alert(1)', echeance: '', auto: 'oui', inconnu: 1 });
  assert.deepStrictEqual(c, { nom: 'OVH', lien: '', echeance: null, auto: false });
  assert.strictEqual(s.champsService({ echeance: maintenant }).echeance, maintenant);
  assert.strictEqual(s.champsService({ echeance: 'demain' }).echeance, null);
});

test('services : « À faire » dans les 30 jours, sauf renouvellement automatique', () => {
  const lignes = s.lignesAFaire([
    { nom: 'Nom de domaine mapapote.fr', fournisseur: 'OVH', echeance: maintenant + 12 * JOUR, auto: false },
    { nom: 'Loin', echeance: maintenant + 40 * JOUR, auto: false },
    { nom: 'Auto', echeance: maintenant + 2 * JOUR, auto: true },
    { nom: 'Passé', echeance: maintenant - 3 * JOUR, auto: false },
    { nom: 'Sans date', echeance: null, auto: false },
  ], maintenant);
  assert.deepStrictEqual(lignes, [
    'Nom de domaine mapapote.fr (OVH) : à renouveler avant le 2 janvier (dans 12 jours)',
    'Passé : échéance passée le 18 décembre, à renouveler',
  ]);
});

test('à faire : stock bas de tablettes et de cartes SIM sous le seuil', () => {
  const base = { maintenant, depenses: [], automatique: { erreurs: [] }, commandes: [{ id: 'a', expedition: 'a-preparer' }] };
  const stock = [{ etat: 'en-stock' }, { etat: 'en-stock' }, { etat: 'en-stock' }];
  const sims = [{ statut: 'stock' }, { statut: 'stock', tablette: 'T-1' }, { statut: 'active' }];
  const reglages = { seuilTablettes: 2, seuilSim: 2 };
  const liste = g.aFaire({ ...base, stock, sims, reglages });
  assert.ok(liste.includes('Stock bas : il reste 2 tablettes libres, à commander'));
  // La carte active et libre compte : elle resservira avant d'en acheter une neuve (Tanguy, 31/12).
  assert.ok(liste.includes('Stock bas : il reste 2 cartes SIM en stock, à commander'), liste.join('\n'));
  const dort = [{ statut: 'active', numero: '0745', aSortirDe: { ref: 'T-009', le: maintenant - 31 * 86400000 } }];
  assert.ok(g.aFaire({ ...base, commandes: [], stock, sims: dort }).includes('Carte SIM payée sans servir depuis 30 jours : 0745 (à sortir de T-009), à réutiliser ou résilier'));
  // Retirée à la main d'une tablette (sans « à sortir de ») : dite aussi, mais pas avant 30 jours, et jamais deux fois.
  const seule = (jours) => g.aFaire({ ...base, commandes: [], stock, sims: [{ statut: 'active', numero: '0746', operateur: 'Bouygues', majLe: maintenant - jours * 86400000 }] }).filter((l) => /SIM/.test(l));
  assert.deepStrictEqual(seule(3), []);
  assert.deepStrictEqual(seule(31), ['Carte SIM payée sans servir depuis 30 jours : 0746 (Bouygues), à réutiliser ou résilier']);
  // Au-dessus du seuil, ou seuil à 0 : rien.
  assert.ok(!g.aFaire({ ...base, stock, sims, reglages: { seuilTablettes: 1, seuilSim: 0 } }).some((l) => l.startsWith('Stock bas')));
  // Sans réglages (anciens appels) : rien non plus.
  assert.ok(!g.aFaire({ ...base, stock, sims }).some((l) => l.startsWith('Stock bas')));
  // Il manque déjà des tablettes : la ligne « manquante » suffit, pas de « stock bas » en plus.
  const vide = g.aFaire({ ...base, stock: [], sims, reglages });
  assert.ok(vide.includes('1 tablette manquante en stock pour les envoyer'));
  assert.ok(!vide.some((l) => l.includes('tablette libre')));
  assert.strictEqual(g.stockBasTexte('tablette', 0), 'Stock bas : plus aucune tablette d\'avance (celles en stock sont déjà promises aux commandes), à commander');
});

// ---------- La dépense de chaque service (Tanguy, 24/12) ----------
const dep = (fournisseur, libelle, o = {}) => ({ id: libelle, fournisseur, libelle, categorie: 'hebergement', date: Date.UTC(2026, 11, 8, 12), ...o });

test('service d\'une dépense : trouvé par le vendeur, OVH départagé par le libellé, rien dans le doute', () => {
  const liste = s.fusionner([]);
  const de = (...a) => s.serviceDe(dep(...a), liste);
  assert.strictEqual(de('Postmark', 'Abonnement mensuel, forfait Basic'), 'postmark');
  assert.strictEqual(de('Google Cloud EMEA Limited', 'Firebase'), 'google-cloud');
  assert.strictEqual(de('Anthropic, PBC', 'Crédit'), 'anthropic');
  assert.strictEqual(de('OVH SAS', 'Pack 100 SMS'), 'ovh-sms');
  assert.strictEqual(de('OVHcloud', 'Renouvellement du domaine mapapote.fr'), 'ovh-domaine');
  assert.strictEqual(de('OVH', 'Facture FR82912989'), null, 'deux services possibles : à choisir');
  assert.strictEqual(de('OVH', 'Domaine et pack SMS'), null);
  assert.strictEqual(de('Cdiscount', 'Tablette'), null);
  assert.strictEqual(de(null, 'Sans vendeur'), null);
  assert.strictEqual(de('Stripe', 'Frais'), null, 'Stripe retient ses frais : aucune dépense attendue');
  assert.strictEqual(de('Google', 'Compte Google Play', { categorie: 'stores' }), null);
});

test('service d\'une dépense : le choix à la main gagne, un service retiré ne compte plus', () => {
  const liste = s.fusionner([]);
  assert.strictEqual(s.serviceDe(dep('OVH', 'Facture', { service: 'ovh-sms' }), liste), 'ovh-sms');
  assert.strictEqual(s.serviceDe(dep('Postmark', 'x', { service: 'aucun' }), liste), null);
  assert.strictEqual(s.serviceDe(dep('Postmark', 'x', { service: 'supprime' }), liste), 'postmark');
  assert.strictEqual(s.serviceDe(dep('Postmark', 'x'), s.fusionner([{ id: 'postmark', retire: true }])), null);
});

test('dépense attendue : 7 jours de délai, puis chaque mois, chaque année, ou une seule fois', () => {
  const t = Date.UTC(2027, 0, 31, 12);
  const etat = (paiement, dates, quand, o = {}) => s.etatDepense({ paiement, creeLe: t, ...o }, dates.map((date) => ({ date })), quand);
  assert.strictEqual(etat('usage', [], t + 6 * JOUR), 'avenir');
  assert.strictEqual(etat('usage', [], t + 8 * JOUR), 'manque');
  assert.strictEqual(etat('usage', [t], t + 900 * JOUR), 'ok');
  assert.strictEqual(etat('avance', [t], t + 900 * JOUR), 'ok');
  assert.strictEqual(etat('mois', [t], Date.UTC(2027, 1, 27)), 'ok');
  assert.strictEqual(etat('mois', [t], Date.UTC(2027, 2, 5)), 'avenir', '31 janvier + 1 mois = 28 février');
  assert.strictEqual(etat('mois', [t], Date.UTC(2027, 2, 9)), 'manque');
  assert.strictEqual(etat('an', [t], Date.UTC(2028, 0, 20)), 'ok');
  assert.strictEqual(etat('an', [t], Date.UTC(2028, 1, 9)), 'manque');
  for (const p of ['gratuit', 'inclus', 'retenu']) assert.strictEqual(etat(p, [], t + 99 * JOUR), null);
  assert.strictEqual(etat('mois', [], t + 20 * JOUR, { paiementLe: t + 15 * JOUR }), 'avenir', 'devenu payant : le délai repart');
  assert.strictEqual(s.etatDepense({ paiement: 'usage' }, [], s.DEPART_LE + 3 * JOUR), 'avenir', 'liste de départ');
});

test('« À faire » : une seule ligne pour tous les services sans dépense', () => {
  const quand = s.DEPART_LE + 8 * JOUR;
  const depenses = [dep('Postmark', 'Abonnement'), dep('OVH', 'Pack SMS'), dep('OVH', 'Domaine mapapote.fr')];
  const ligne = '3 services payants sans dépense depuis plus de 7 jours : Anthropic, Google Cloud, Sendcloud. Envoyer la facture à factures@';
  assert.strictEqual(s.ligneSansDepense(s.relier(s.fusionner([]), depenses, quand).services), ligne);
  assert.strictEqual(s.ligneSansDepense(s.relier(s.fusionner([]), depenses, s.DEPART_LE + JOUR).services), null);
  const base = { commandes: [], stock: [], automatique: null, sims: [], accessoires: [], reglages: {}, services: s.fusionner([]) };
  assert.ok(g.aFaire({ ...base, depenses, maintenant: quand }).includes(ligne));
});

test('services : « Se paie » n\'accepte que les choix connus', () => {
  assert.strictEqual(s.champsService({ paiement: 'an' }).paiement, 'an');
  assert.deepStrictEqual(s.champsService({ paiement: 'toString' }), {});
});
