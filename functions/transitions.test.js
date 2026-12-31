// Passe « états de transition » (09/12) : ce qui ne doit plus partir quand la famille est en train de partir.
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const alertes = require('./alertes');
const regles = require('./abonnement');
const fiche = require('./fiche-chat');

test('deuil ou tablette renvoyée avant la date d’arrêt : plus d’alerte de tablette ni de relance', () => {
  assert.strictEqual(alertes.finEnCours({ fid: 'f', motif: 'deces' }), true);
  assert.strictEqual(alertes.finEnCours({ fid: 'f', restitution: { statut: 'attendue', anticipe: true } }), true);
  assert.strictEqual(alertes.finEnCours({ fid: 'f' }), false);
  assert.strictEqual(alertes.finEnCours({ fid: 'f', motif: 'deces', reprise: true }), false, 'abonnement repris');
  assert.strictEqual(alertes.finEnCours({ fid: 'f', motif: 'deces', restitution: { statut: 'annulee' } }), false);
  assert.strictEqual(alertes.finEnCours({ motif: 'deces' }), false, 'sans famille');
});

test('famillesEnPause : hospitalisation, deuil, retour demandé', async () => {
  const jeux = {
    'pause.jusqua': [{ fid: 'f-hopital' }],
    motif: [{ fid: 'f-deuil', motif: 'deces' }, { fid: 'f-repris', motif: 'deces', reprise: true }],
    'restitution.statut': [{ fid: 'f-retour', restitution: { statut: 'attendue' } }],
  };
  const db = { collection: () => ({ where: (champ) => ({ get: async () => ({ docs: jeux[champ].map((c) => ({ data: () => c, get: (k) => c[k] })) }) }) }) };
  assert.deepStrictEqual([...(await alertes.famillesEnPause(db, Date.now()))].sort(), ['demo-magasins', 'f-deuil', 'f-hopital', 'f-retour'], 'la démonstration des magasins n\'alerte jamais personne');
});

test('arrêt demandé : plus de rappel d’installation ni de « première photo »', () => {
  assert.strictEqual(regles.finDemandee({ expedition: 'envoyee' }), false);
  assert.strictEqual(regles.finDemandee({ resiliationLe: null }), false);
  assert.strictEqual(regles.finDemandee({ resiliationLe: { toMillis: () => 1 } }), true);
  assert.strictEqual(regles.finDemandee({ motif: 'deces' }), true);
  assert.strictEqual(regles.finDemandee({ retractation: { le: 1 } }), true);
  assert.strictEqual(regles.finDemandee({ restitution: { statut: 'attendue' } }), true);
  assert.strictEqual(regles.finDemandee({ restitution: { statut: 'annulee' } }), false, 'abonnement repris');
});

test('chat : le retour de la tablette avec les vrais états', () => {
  const { lignesCommande } = fiche._test;
  const ligne = (restitution) => lignesCommande({ expedition: 'envoyee', recuLe: 1e12, restitution }, 2e12).find((l) => l.startsWith('Retour')) || null;
  assert.match(ligne({ statut: 'rendue' }), /bien reçue par Papote\.$/);
  assert.match(ligne({ statut: 'a-recuperer' }), /à rendre à Papote/);
  assert.match(ligne({ statut: 'attendue', qr: true }), /QR code de retour déjà créé.*Je renvoie la tablette/);
  assert.strictEqual(ligne({ statut: 'annulee' }), null);
});

test('« ne répond plus » : pas de Wi-Fi dans le texte pour une tablette sur carte SIM', () => {
  assert.match(alertes.message('silence', 'Mamie Emma', null, true).texte, /chargeur/);
  assert.match(alertes.message('silence', 'Mamie Emma', null, false).texte, /Wi-Fi/);
});

// ---------- 2e passe (09/12) ----------

test('retour après un décès : l’étiquette et « tablette reçue » restent sobres', () => {
  const mail = require('./mail');
  const texte = (m) => `${m.subject} ${m.html}`;
  const normale = texte(mail.etiquetteRetour({ nom: 'Julie', lien: 'https://x.test/e.pdf', avant: Date.UTC(2027, 1, 1), fin: true, retractation: null, montant: 14000 }));
  const deuil = texte(mail.etiquetteRetour({ nom: 'Julie', lien: 'https://x.test/e.pdf', avant: Date.UTC(2027, 1, 1), fin: true, retractation: null, montant: 14000, deces: true }));
  assert.match(normale, /merci de votre confiance/);
  assert.doesNotMatch(deuil, /merci de votre confiance|Date limite/);
  assert.match(deuil, /Rien ne presse/);
  const qr = texte(mail.etiquetteRetour({ nom: 'Julie', lien: 'https://x.test/qr', qr: true, avant: Date.UTC(2027, 1, 1), fin: true, retractation: null, montant: 14000, deces: true }));
  assert.doesNotMatch(qr, /Date limite/);
  assert.match(qr, /Rien ne presse/);
  const recue = texte(mail.tabletteRecue({ nom: 'Julie', rembourse: 0, manquants: [], montant: 0, deces: true }));
  assert.doesNotMatch(recue, /Merci !/);
  assert.match(recue, /Nous pensons bien à vous/);
  assert.match(texte(mail.tabletteRecue({ nom: 'Julie', rembourse: 0, manquants: [], montant: 0 })), /Merci !/);
});

test('chat d’aide : deuil et remplacement en cours sont dits à l’assistant', () => {
  const { lignesCommande } = require('./fiche-chat')._test;
  const deuil = lignesCommande({ expedition: 'envoyee', recuLe: 1, deces: true, restitution: { statut: 'attendue', avant: Date.UTC(2027, 1, 1) } }, Date.UTC(2026, 11, 9)).join('\n');
  assert.match(deuil, /décès du proche/);
  assert.match(deuil, /sans jamais proposer d’envoyer des photos/);
  assert.match(lignesCommande({ expedition: 'envoyee', recuLe: 1, remplacement: 'attente-retour' }, 0).join('\n'), /déclarée en panne/);
  assert.match(lignesCommande({ expedition: 'envoyee', recuLe: 1, remplacement: 'fait', sansTablette: true }, 0).join('\n'), /remplacement en route/);
  assert.doesNotMatch(lignesCommande({ expedition: 'envoyee', recuLe: 1, remplacement: 'fait' }, 0).join('\n'), /remplacement/);
});

test('forfait presque épuisé : rien à une famille en pause, en deuil ou qui renvoie la tablette', async () => {
  const forfait = require('./forfait-alerte');
  const source = require('node:fs').readFileSync(require.resolve('./forfait-alerte'), 'utf8');
  assert.match(source, /famillesEnPause\(db, maintenant\)/);
  assert.match(source, /!estActif\(f\.abonnement\) \|\| enPause\.has\(fam\.id\)/);
  assert.strictEqual(typeof forfait.alerteForfait, 'function');
});

test('rappel « pas encore branchée » : pas de « point relais » quand le colis est déjà retiré ou remis en main propre', () => {
  const mail = require('./mail');
  assert.match(mail.rappelJumelage({ nom: 'Julie', numero: 1, code: 'ABCD-EFGH', preparee: true }).html, /arrivée au point relais/);
  assert.doesNotMatch(mail.rappelJumelage({ nom: 'Julie', numero: 1, code: 'ABCD-EFGH', preparee: true, recue: true }).html, /point relais/);
});

test('tablette pas rendue 60 jours après un décès : rien prélevé tout seul, une ligne « À faire » (Tanguy, 09/12)', () => {
  const source = require('node:fs').readFileSync(require.resolve('./index.js'), 'utf8');
  const debut = source.indexOf("if (snap.get('motif') === 'deces') {\n      if (!r.deuilAVoirLe)");
  assert.ok(debut > 0 && debut < source.indexOf("tx.update(snap.ref, { 'restitution.prelevementTenteLe'"), 'le deuil est regardé avant toute tentative de prélèvement');
  const base = { maintenant: Date.UTC(2027, 1, 1), stock: [], depenses: [], automatique: { erreurs: [] } };
  const g = require('./gestion').regles;
  const ligne = /Tablette pas rendue 60 jours après un décès : appeler Julie Martin/;
  assert.ok(g.aFaire({ ...base, commandes: [{ id: 'a', expedition: 'envoyee', nom: 'Julie Martin', restitution: { statut: 'attendue', deuilAVoirLe: 1 } }] }).some((l) => ligne.test(l)));
  assert.ok(!g.aFaire({ ...base, commandes: [{ id: 'a', expedition: 'envoyee', nom: 'Julie Martin', restitution: { statut: 'rendue', deuilAVoirLe: 1 } }] }).some((l) => ligne.test(l)), 'rendue : plus de ligne');
  // Le montant à évoquer à l'appel, carte SIM comprise (Tanguy, 09/12) ; aucun pour une commande offerte.
  const avec = (c) => g.aFaire({ ...base, commandes: [{ id: 'a', expedition: 'envoyee', nom: 'Julie Martin', restitution: { statut: 'attendue', deuilAVoirLe: 1 }, ...c }] }).find((l) => ligne.test(l));
  assert.match(avec({ formule: 'sim' }), /rien n'a été prélevé ; matériel prêté : 150 €, carte SIM comprise\)/);
  assert.match(avec({ offerte: true }), /\(rien n'a été prélevé\)$/);
});

// ---------- 5e passe (10/12) ----------

test('prélèvement refusé après un décès : e-mail sobre, jamais « la tablette se mettra en pause »', () => {
  const mail = require('./mail');
  const deuil = mail.paiementEchoue({ nom: 'Julie', famille: 'Mamie Emma', pauseLe: Date.now(), deces: true });
  assert.doesNotMatch(`${deuil.subject} ${deuil.html}`, /pause/);
  assert.match(deuil.html, /Rien ne presse/);
  assert.match(mail.paiementEchoue({ nom: 'Julie', pauseLe: Date.now() }).html, /se mettra en pause/);
});

test('chat : pause hospitalisation et tablette à renvoyer, ne pas proposer de la dépanner', () => {
  const { lignesCommande } = fiche._test;
  const l = lignesCommande({ expedition: 'envoyee', recuLe: 1e12, pauseJusqua: 3e12, restitution: { statut: 'attendue' } }, 2e12).join('\n');
  assert.match(l, /Pause hospitalisation en cours.*ne propose pas de la dépanner/);
  assert.match(l, /Retour de la tablette : tablette à renvoyer.*ne propose pas de la dépanner/);
});

test('e-mail « Gardez votre tablette » après une panne annulée', () => {
  const m = require('./mail').panneAnnulee({ nom: 'Paul' });
  assert.strictEqual(m.subject, 'Gardez votre tablette Papote');
  assert.match(m.html, /inutile de nous la renvoyer/);
});

// Nuit du 24/12 : pendant une hospitalisation, la fiche annonçait « prochain prélèvement » à une date où rien n'est pris.
test('chat : le mois offert pour hospitalisation est annoncé, puis le vrai prochain prélèvement', () => {
  const { resumeFamille } = require('./fiche-chat');
  const j = (m, d) => Date.UTC(2027, m - 1, d, 9);
  const fiche = (pause) => resumeFamille({
    nom: 'Mamie Odette', tablettes: [], proches: 2, enAttente: 0,
    abonnement: { statut: 'actif', finPeriode: j(8, 10) }, commande: { expedition: 'envoyee', recuLe: j(1, 10), pause, pauseJusqua: pause && pause.jusqua },
  }, { role: 'proprietaire' }, j(8, 1));
  assert.match(fiche({ motif: 'hospitalisation', debut: j(7, 15), jusqua: j(8, 12) }), /rien n’est prélevé le mardi 10 août \(mois avec plus de 2 semaines à l’hôpital\), prochain prélèvement le vendredi 10 septembre\./);
  assert.match(fiche({ motif: 'hospitalisation', debut: j(7, 29), jusqua: j(8, 12) }), /actif[^.]*, prochain prélèvement le mardi 10 août\./);
  assert.match(fiche(null), /, prochain prélèvement le mardi 10 août\./);
});
