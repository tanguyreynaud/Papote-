// Remarques et idées des familles (Tanguy, 15-16/12) : carte du chat d'aide (motif « remarque » de declaration.js),
// bouton proposé par l'assistant (support.js) et e-mail « un mois après » (avis-un-mois.js).
const test = require('node:test');
const assert = require('node:assert');
const { _test: d, lignesAFaire } = require('./declaration');
const { _test: sup } = require('./support');
const mail = require('./mail');
const avis = require('./avis-un-mois');

const CLE = 'abcdef1234567890';

test('remarque : un seul champ, obligatoire, origine connue sinon « chat »', () => {
  assert.deepStrictEqual(d.lireDemande({ motif: 'remarque', cle: CLE, message: '  ' }), { erreur: 'Écrivez quelques mots avant d’envoyer.' });
  const r = d.lireDemande({ motif: 'remarque', cle: CLE, message: 'Ce serait bien de pouvoir répondre', origine: 'un-mois' });
  assert.strictEqual(r.message, 'Ce serait bien de pouvoir répondre');
  assert.strictEqual(r.origine, 'un-mois');
  assert.strictEqual(d.lireDemande({ motif: 'remarque', cle: CLE, message: 'x', origine: 'pirate' }).origine, 'chat');
  // Les autres motifs ne changent pas.
  assert.strictEqual(d.lireDemande({ motif: 'chargeur', cle: CLE, message: 'perdu' }).origine, undefined);
});

test('remarque : e-mail à l\'équipe avec le texte en premier, « Répondre » vers la personne', () => {
  const m = d.mailEquipe({ motif: 'remarque', message: 'Le son est trop faible', origine: 'assistant', conversation: [], fid: 'f1', famille: 'Mamie Jeanne',
    auteur: { nom: 'Julie Martin', prenom: 'Julie', email: 'julie@exemple.fr', role: 'responsable' }, tablette: null }, Date.now());
  assert.match(m.subject, /^Remarque de Julie · Mamie Jeanne/);
  assert.match(m.html, /Le son est trop faible/);
  assert.match(m.html, /proposée par l/);
  assert.strictEqual(m.replyTo, 'julie@exemple.fr');
});

test('remarque : ligne « À faire » qui commence par « Remarque », texte coupé', () => {
  const [l] = lignesAFaire([{ motif: 'remarque', statut: 'nouvelle', message: 'a'.repeat(100), auteur: { prenom: 'Julie' }, famille: 'Mamie' }]);
  assert.match(l, /^Remarque à lire, de Julie \(famille Mamie\) : « a{70}… »$/);
  assert.deepStrictEqual(lignesAFaire([{ motif: 'remarque', statut: 'traitee', message: 'x' }]), []);
});

test('assistant : [ALLER:remarque] seulement dans l\'appli, consigne seulement dans l\'appli', () => {
  const appli = sup.lireReponse('Bonne idée ! Voulez-vous l\'envoyer à l\'équipe ?\n[ALLER:remarque]', 'appli', true, '', null);
  assert.deepStrictEqual(appli.actions, ['remarque']);
  assert.ok(!appli.contact);
  assert.doesNotMatch(appli.reponse, /ALLER/);
  const site = sup.lireReponse('Bonne idée !\n[ALLER:remarque]', 'site', false, '', null);
  assert.ok(!site.actions);
  assert.match(sup.consigneActions('appli'), /\[ALLER:remarque\]/);
  assert.doesNotMatch(sup.consigneActions('site'), /remarque/);
});

test('e-mail un mois après : bouton « Donner mon avis » vers l\'appli, réponse possible', () => {
  const m = mail.avisUnMois({ prenom: 'Julie', famille: 'Mamie Jeanne' });
  assert.match(m.subject, /un mois après/);
  assert.match(m.html, /Donner mon avis/);
  assert.match(m.html, /https:\/\/app\.mapapote\.fr\/\?avis=1/);
  assert.match(m.text, /Cela fait un mois que Mamie Jeanne a sa tablette/);
  assert.match(m.text, /répondez simplement à cet e-mail/);
  assert.match(mail.avisUnMois({ prenom: 'Julie' }).text, /Cela fait un mois que votre proche/);
});

const JOUR = 86400e3;
const NOW = Date.parse('2026-12-16T09:00:00Z');
const fam = (jours, extra = {}) => ({ name: 'Mamie', installation: { etape: 'fini', fin: NOW - jours * JOUR }, abonnement: { statut: 'actif' }, ...extra });

test('e-mail un mois après : de 30 à 45 jours, abonnement actif, pas en pause ni en fin', () => {
  assert.strictEqual(avis.due(fam(29), NOW), false);
  assert.strictEqual(avis.due(fam(30), NOW), true);
  assert.strictEqual(avis.due(fam(45), NOW), true);
  assert.strictEqual(avis.due(fam(46), NOW), false);
  assert.strictEqual(avis.due(fam(31), NOW, true), false);
  assert.strictEqual(avis.due(fam(31, { abonnement: { statut: 'suspendu' } }), NOW), false);
  assert.strictEqual(avis.due(fam(31, { fin: { etat: 'panne' } }), NOW), false);
  assert.strictEqual(avis.due(fam(31, { fin: { etat: 'hospitalisation', jusqua: NOW + JOUR } }), NOW), false);
  assert.strictEqual(avis.due(fam(31, { fin: { etat: 'hospitalisation', jusqua: NOW - JOUR } }), NOW), true, 'hospitalisation finie : l\'e-mail part');
  assert.strictEqual(avis.due({ installation: { etape: 'tablette', fin: NOW - 31 * JOUR } }, NOW), false);
});

test('e-mail un mois après : une seule fois par famille, aux responsables', async () => {
  const crees = new Set();
  const db = {
    collection: () => ({ where: () => ({ get: async () => ({ docs: [
      { id: 'f1', data: () => fam(31) }, { id: 'f2', data: () => fam(10) }, { id: 'f3', data: () => fam(31) },
    ] }) }) }),
    doc: (chemin) => ({ create: async () => { if (crees.has(chemin)) { const e = new Error('already exists'); e.code = 6; throw e; } crees.add(chemin); } }),
  };
  const ecrits = [];
  const ecrire = async (_db, fid, uids, contenu) => { ecrits.push({ fid, uids, m: contenu({ get: () => 'Julie' }) }); return uids.length; };
  const responsables = async (_db, fid) => (fid === 'f3' ? [] : ['u1']);
  const options = { db, maintenant: NOW, ecrire, responsables, enPause: async () => new Set() };
  assert.strictEqual(await avis.avisUnMois(options), 1);
  assert.deepStrictEqual(ecrits.map((e) => e.fid), ['f1']);
  assert.match(ecrits[0].m.text, /Bonjour Julie/);
  // Le lendemain : déjà envoyé, rien ne repart.
  assert.strictEqual(await avis.avisUnMois({ ...options, maintenant: NOW + JOUR }), 0);
});
