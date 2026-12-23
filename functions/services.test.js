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
  assert.ok(liste.includes('Stock bas : il reste 1 carte SIM en stock, à commander'));
  // Au-dessus du seuil, ou seuil à 0 : rien.
  assert.ok(!g.aFaire({ ...base, stock, sims, reglages: { seuilTablettes: 1, seuilSim: 0 } }).some((l) => l.startsWith('Stock bas')));
  // Sans réglages (anciens appels) : rien non plus.
  assert.ok(!g.aFaire({ ...base, stock, sims }).some((l) => l.startsWith('Stock bas')));
  // Il manque déjà des tablettes : la ligne « manquante » suffit, pas de « stock bas » en plus.
  const vide = g.aFaire({ ...base, stock: [], sims, reglages });
  assert.ok(vide.includes('1 tablette manquante en stock pour les envoyer'));
  assert.ok(!vide.some((l) => l.includes('tablette libre')));
  assert.strictEqual(g.stockBasTexte('tablette', 0), 'Stock bas : plus aucune tablette libre, à commander');
});
