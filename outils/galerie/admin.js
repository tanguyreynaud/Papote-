// Écrans de l'admin (web/admin.html) sur un ordinateur et un téléphone. Firebase est remplacé par faux-firebase.js
// (connecté en admin) et les fonctions de gestion (gestionDonnees, gestionStripe, gestionClients…) par de fausses
// réponses écrites ici : de fausses commandes, tablettes, cartes SIM et dépenses. Rien ne part sur internet.
'use strict';

const { famillePleine, membre, poserDonnees, SDK, ilYa, FID } = require('./famille');
const clavier = require('./clavier');
const { miseEnPage } = require('./commun');

const TAILLES = {
  pc: { nom: 'ordinateur', width: 1280, height: 800, mobile: false },
  tel: { nom: 'telephone', width: 390, height: 844, mobile: true },
  // Petit téléphone (360 px) : chaque écran y est vérifié (mise en page), sans capture (Tanguy, 3/11).
  etroit: { nom: 'petit telephone', width: 360, height: 780, mobile: true, verifier: true },
};
const MAINTENANT = new Date('2026-10-26T10:30:00+01:00').getTime();
const J = 864e5;
const il = (jours) => MAINTENANT - jours * J; // il y a n jours (négatif : dans n jours)
const ADMIN = { uid: 'u-admin', email: 'tanguy@mapapote.fr', displayName: 'Tanguy Reynaud', claims: { admin: true } };

const RELAIS = { transporteur: 'mondial-relay', nom: 'Tabac de la Gare', id: '012345', adresse: '4 rue de la Gare', cp: '69003', ville: 'Lyon', pays: 'FR' };
const cmd = (id, o) => ({
  id, code: o.code || id.replace('CMD-', 'PAPO-'), nom: o.nom, email: o.email, telephone: o.telephone || '06 12 34 56 78', formule: o.formule || 'sim',
  tablette: 'pretee', livraison: { ...RELAIS, destinataire: o.nom }, expedition: o.expedition || 'a-preparer', suivi: o.suivi || null,
  envoyeeLe: o.envoyeeLe || null, creeLe: o.creeLe, fid: o.fid || null, famille: o.famille || null, abonnement: o.abonnement || null,
  resiliationLe: null, restitution: null, remboursement: null, retractation: null, dernierMois: null, contestations: null, pause: null,
  alerteDoublon: null, titulaire: o.nom, etiquettes: null, preparation: null, stripeCustomerId: 'cus_faux', offerte: false, remise: null,
  annulation: null, reprise: false, famillePreparee: false, tabletteRelieeLe: null, ...o.extra,
});

// Toutes les situations à la fois : chaque ligne « À faire » et chaque état de commande, de tablette et de carte SIM.
// Crédits payés d'avance (functions/credits.js, les vrais calculs) : bas ou non.
const CREDITS = {
  'ovh-sms': (bas) => require('../../functions/credits').etatSms({ solde: bas ? 38 : 92, luLe: MAINTENANT, jours: { '2026-10-20': 6, '2026-10-24': 4 } }, MAINTENANT),
  anthropic: (bas) => require('../../functions/credits').etatClaude({ note: bas ? 4.6 : 42.5, noteLe: MAINTENANT - 864e5, totalAuNote: 0, finLe: MAINTENANT + 200 * 864e5 }, { total: 0, jours: { '2026-10-20': 6e5 } }, MAINTENANT),
};
function gestionDonnees(o = {}) {
  const commandes = [
    // Carte SIM à mettre, choisie à la commande (29/12) : Bouygues.
    cmd('CMD-AB12', { nom: 'Claire Dupont', email: 'claire@exemple.fr', creeLe: il(1), extra: {
      proche: { adresse: 'Le Village 07160 Jaunac', lat: 44.93, lon: 4.39, couverture4g: 'BC',
        reseaux: { bouygues: 'BC', free: 'BC' }, sim: { reseau: 'bouygues', carte: 'Bouygues' } } } }),
    cmd('CMD-CD34', { nom: 'Marc Petit', email: 'marc@exemple.fr', creeLe: il(0.1), extra: { alerteDoublon: { mauvaisPayeur: false, raisons: ['même adresse'], commandes: [{ id: 'CMD-RB10', code: 'PAPO-RB10', nom: 'Chantal Blanc' }] } } }),
    cmd('CMD-SE01', { nom: 'Hélène Roux', email: 'helene@exemple.fr', expedition: 'paiement-en-attente', creeLe: il(12), extra: {
      proche: { adresse: 'Brousse', lat: 45.7578, lon: 4.832, couverture4g: 'commune:96' } } }),
    // Famille préparée (05/11) : la commande a sa famille dès le paiement ; la tablette n'y entre qu'à tabletteRelieeLe.
    // Colis partis, tablettes pas encore entrées : « En route » (audit de l'admin du 11/11, point 1).
    cmd('CMD-EF56', { nom: 'Sophie Bernard', email: 'sophie@exemple.fr', expedition: 'envoyee', envoyeeLe: il(3), suivi: '12345678', creeLe: il(5),
      fid: 'f-suzanne', famille: 'Mamie Suzanne', abonnement: 'actif', extra: { famillePreparee: true, tabletteRelieeLe: null } }),
    cmd('CMD-RT22', { nom: 'Paul Garnier', email: 'paul@exemple.fr', expedition: 'envoyee', envoyeeLe: il(24), suivi: '87654321', creeLe: il(26),
      fid: 'f-louis', famille: 'Papi Louis', abonnement: 'actif', extra: { famillePreparee: true, tabletteRelieeLe: null } }),
    // Colis jamais retiré, revenu chez Papote d'après Sendcloud : « Colis revenu (jamais retiré) » dans le ⋮.
    cmd('CMD-RX31', { nom: 'Gérard Lemoine', email: 'gerard@exemple.fr', expedition: 'envoyee', envoyeeLe: il(16), suivi: '55554444', creeLe: il(18),
      fid: 'f-marcelle', famille: 'Mamie Marcelle', abonnement: 'actif',
      extra: { famillePreparee: true, tabletteRelieeLe: null, etiquettes: { aller: { suivi: '55554444', colis: 1, retourExpediteur: true } } } }),
    cmd('CMD-GH78', { nom: 'Julie Martin', email: 'julie@exemple.fr', expedition: 'envoyee', envoyeeLe: il(28), creeLe: il(30), fid: FID, famille: 'Mamie Jeanne', abonnement: 'actif',
      extra: { famillePreparee: true, tabletteRelieeLe: il(26) } }),
    cmd('CMD-IM90', { nom: 'Nicolas Faure', email: 'nicolas@exemple.fr', expedition: 'envoyee', envoyeeLe: il(40), creeLe: il(42), fid: 'f-henri', famille: 'Papi Henri', abonnement: 'impaye',
      extra: { famillePreparee: true, tabletteRelieeLe: il(38) } }),
    cmd('CMD-RS45', { nom: 'Isabelle Morel', email: 'isabelle@exemple.fr', expedition: 'envoyee', envoyeeLe: il(70), creeLe: il(72), fid: 'f-odette', famille: 'Mamie Odette', abonnement: 'resilie',
      extra: { restitution: { statut: 'attendue', avant: il(-9) } } }),
    cmd('CMD-OF01', { nom: 'Tanguy Reynaud', email: 'tanguy@exemple.fr', formule: 'wifi', expedition: 'envoyee', envoyeeLe: il(20), creeLe: il(21), fid: 'f-mamies', famille: 'Mamie Lucette', abonnement: 'offert', extra: { offerte: true } }),
    cmd('CMD-AN77', { nom: 'Bruno Lefèvre', email: 'bruno@exemple.fr', expedition: 'annulee', creeLe: il(15), extra: { annulation: { le: il(14), par: 'client' }, remboursement: { statut: 'fait', montant: 6000, le: il(14) } } }),
    cmd('CMD-RB10', { nom: 'Chantal Blanc', email: 'chantal@exemple.fr', expedition: 'envoyee', envoyeeLe: il(35), creeLe: il(37), fid: 'f-rose', famille: 'Mamie Rose', abonnement: 'resilie',
      extra: { restitution: { statut: 'rendue' }, remboursement: { statut: 'echec', montant: 6000, le: il(2) } } }),
  ];
  const stock = [
    { id: 'T-001', ref: 'T-001', numero: 'BV60P-0001', modele: 'Blackview Tab 60 Pro', etat: 'chez-client', commande: 'CMD-GH78', fid: FID, sim: '07 45 12 34 56', simId: 'S1', batterie: { niveau: 82, le: il(0.01) }, tabletUid: 'tab-jeanne',
      gardeFous: [
        { le: il(0.2), genre: 'page', texte: 'la page ne répond plus depuis 3 min, rechargée (1/3)' },
        { le: il(1.5), genre: 'ecran', texte: 'écran bloqué 3 min (diaporama), retour à l’accueil' },
        { le: il(4), genre: 'ecran', texte: 'écran bloqué 3 min (rappel), retour à l’accueil' },
        { le: il(6), genre: 'appli', texte: 'page morte, Papote relancée' },
      ], prixAchat: 12999, acheteeLe: il(40), depense: 'D-A1', creeLe: il(40) },
    { id: 'T-002', ref: 'T-002', numero: 'BV60P-0002', modele: 'Blackview Tab 60 Pro', etat: 'en-stock', prixAchat: 12999, acheteeLe: il(40), depense: 'D-A1', creeLe: il(40) },
    { id: 'T-003', ref: 'T-003', numero: 'Tab60P15EEA026347', modele: 'Blackview Tab 60 Pro', etat: 'preparee', commande: 'CMD-AB12', prixAchat: 12999, acheteeLe: il(6), depense: 'D-A2', creeLe: il(6) },
    { id: 'T-004', ref: 'T-004', numero: 'BV60P-0004', modele: 'Blackview Tab 60 Pro', etat: 'envoyee', commande: 'CMD-EF56', sim: '07 45 98 76 54', simId: 'S2', prixAchat: 12999, acheteeLe: il(6), depense: 'D-A2', creeLe: il(6) },
    { id: 'T-005', ref: 'T-005', numero: 'BV60P-0005', modele: 'Blackview Tab 60 Pro', etat: 'envoyee', commande: 'CMD-RT22', sim: '06 98 76 54 32', simId: 'S3', prixAchat: 12999, acheteeLe: il(30), depense: 'D-A0', creeLe: il(30) },
    { id: 'T-006', ref: 'T-006', numero: 'BV60P-0006', modele: 'Blackview Tab 60 Pro', etat: 'chez-client', commande: 'CMD-IM90', fid: 'f-henri', tabletUid: 't-henri', sim: '07 51 23 45 67', simId: 'S4', batterie: { niveau: 15, le: il(0.2) }, prixAchat: 12999, acheteeLe: il(45), depense: 'D-A0', creeLe: il(45) },
    { id: 'T-007', ref: 'T-007', numero: 'BV60P-0007', modele: 'Blackview Tab 60 Pro', etat: 'chez-client', commande: 'CMD-RS45', fid: 'f-odette', sim: '07 51 00 11 22', simId: 'S5', prixAchat: 12999, acheteeLe: il(80), depense: 'D-A0', creeLe: il(80) },
    { id: 'T-008', ref: 'T-008', numero: 'BV60P-0008', modele: 'Blackview Tab 60 Pro', etat: 'revenue', prixAchat: 12999, acheteeLe: il(80), depense: 'D-A0', creeLe: il(80), batterie: { niveau: 64, le: il(2) } },
    { id: 'T-009', ref: 'T-009', numero: 'BV60P-0009', modele: 'Blackview Tab 60 Pro', etat: 'revenue', usure: 'batterie usée (62 % de sa capacité)', prixAchat: 12999, acheteeLe: il(200), depense: 'D-A0', creeLe: il(200) },
    { id: 'T-010', ref: 'T-010', numero: '', modele: 'Blackview Tab 60 Pro', etat: 'en-stock', enVente: false, creeLe: il(9) },
    { id: 'T-011', ref: 'T-011', numero: 'BV60P-0011', modele: 'Blackview Tab 60 Pro', etat: 'a-reparer', notes: 'Écran fissuré au retour', prixAchat: 12999, acheteeLe: il(90), depense: 'D-A0', creeLe: il(90) },
    { id: 'T-012', ref: 'T-012', numero: 'BV60P-0012', modele: 'Blackview Tab 60 Pro', etat: 'chez-client', commande: 'CMD-OF01', fid: 'f-mamies', prixAchat: 12999, acheteeLe: il(25), depense: 'D-A0', creeLe: il(25) },
    // Installées par QR (functions/installation-qr.js) : hors critères avec une SIM à code PIN, et une tablette d'essai.
    { id: 'T-013', ref: 'T-013', numero: 'TAB10X0042', serieAndroid: 'TAB10X0042', modele: 'Tab 10 X', android: '11', iccid: '89331500000000000013', etat: 'preparee', simPin: true,
      horsCriteres: { detail: ['écran 8.0"', 'Android 11', 'carte SIM avec code PIN'], le: il(0.1) }, installation: { par: 'qr', le: il(0.1), criteres: [] },
      notes: 'Créée à l’installation par QR : aucun achat en stock à rattacher (ajoutez la facture).', creeLe: il(0.1) },
    { id: 'E-001', numero: 'R9TT0001', serieAndroid: 'R9TT0001', modele: 'Blackview Tab 60 Pro', android: '14', etat: 'en-stock', essai: true,
      horsCriteres: null, installation: { par: 'qr', le: il(1), criteres: [] }, notes: 'Tablette d’essai installée par QR : jamais pour un client.', creeLe: il(1) },
  ];
  const sims = [
    // S1 : la carte de Mamie comme notée avant le 08/12 (Sosh 1 Go mensuel, mais fiche « En jours (pass) », sans Go ni
    // jour, une facture rangée le 24/10) : la page la montre en forfait mensuel qui repart le 13 (jour d'activation).
    { id: 'S1', operateur: 'Sosh', numero: '07 45 12 34 56', iccid: '8933150000000001', statut: 'active', prix: 299, periode: 'jours', dureeForfait: 30, renouvellementAuto: true, finForfait: 'bloque', activation: il(13), derniereRecharge: il(2), tablette: 'T-001', depense: 'D-S1', horsForfaitBloque: true, horsForfaitBloqueLe: il(24), horsForfaitBloquePar: 'tanguy@exemple.fr' },
    { id: 'S2', operateur: 'Lyca', numero: '07 45 98 76 54', iccid: '8933150000000002', statut: 'active', prix: 499, go: 1, periode: 'jours', dureeForfait: 30, activation: il(28), prochaineRecharge: il(-2), tablette: 'T-004', depense: 'D-S2', horsForfaitBloque: true, horsForfaitBloqueLe: il(24), horsForfaitBloquePar: 'tanguy@exemple.fr' },
    { id: 'S3', operateur: 'NRJ Mobile', numero: '06 98 76 54 32', iccid: '8933010000000003', statut: 'active', prix: 299, prixApres: 799, finPromo: il(-12), go: 2, renouvellementAuto: true, activation: il(30), tablette: 'T-005' },
    // horsForfaitBloque : case « Hors-forfait bloqué chez l'opérateur » (19/11), cochée sur S1, S2 et S9 seulement,
    // pour voir les deux états de la fiche.
    // finForfait 'bloque' : internet coupé au bout du forfait (Sosh 1 Go bloqué, 5/11) ; absent = débit réduit.
    { id: 'S9', operateur: 'Sosh', numero: '06 31 41 59 26', iccid: '8933010000000009', statut: 'active', prix: 599, go: 1, renouvellementAuto: true, periode: 'mois', client: 'tanguy@exemple.fr', finForfait: 'bloque', activation: il(40), prochaineRecharge: il(-12), horsForfaitBloque: true, horsForfaitBloqueLe: il(24), horsForfaitBloquePar: 'tanguy@exemple.fr' },
    { id: 'S4', operateur: 'Lyca', numero: '07 51 23 45 67', iccid: '8933150000000004', statut: 'active', prix: 499, go: 1, periode: 'jours', dureeForfait: 30, activation: il(33), prochaineRecharge: il(1), tablette: 'T-006', depense: 'D-S4', cb: 'Visa …4242', cbExp: '2026-11' },
    { id: 'S5', operateur: 'Lyca', numero: '07 51 00 11 22', iccid: '8933150000000005', statut: 'suspendue', prix: 499, go: 1, tablette: 'T-007', depense: 'D-S4' },
    { id: 'S6', operateur: 'Cdiscount Mobile', iccid: '8933010000000006', statut: 'stock', prix: 199, go: 1, activerAvant: il(-20) },
    { id: 'S7', operateur: 'Lyca', numero: '07 00 00 00 07', iccid: '8933150000000007', statut: 'resiliee', prix: 499, go: 1, depense: 'D-S1' },
    { id: 'S8', operateur: 'Lyca', numero: '07 12 12 12 12', iccid: '8933150000000008', statut: 'active', prix: 499, go: 1, activation: il(3), prochaineRecharge: il(-27) },
  ];
  const depenses = [
    { id: 'D-A0', date: il(80), categorie: 'tablettes', fournisseur: 'Cdiscount', libelle: '8 Blackview Tab 60 Pro', montant: 103992, quantite: 8, pieces: [{ nom: 'facture.pdf', chemin: 'x', type: 'application/pdf', le: il(80) }] },
    { id: 'D-A1', date: il(40), categorie: 'tablettes', fournisseur: 'Cdiscount', libelle: '2 Blackview Tab 60 Pro', montant: 25998, quantite: 2, pieces: [] },
    { id: 'D-A2', date: il(9), categorie: 'tablettes', fournisseur: 'Cdiscount', libelle: '2 Blackview Tab 60 Pro', montant: 25998, quantite: 2, numero: 'CD-778899', confirmation: true, pieces: [] },
    { id: 'D-S1', date: il(2), categorie: 'sim', fournisseur: 'Sosh', libelle: 'Facture du forfait Sosh 07 45 12 34 56', montant: 299, sim: 'S1', pieces: [] },
    { id: 'D-S2', date: il(28), categorie: 'sim', fournisseur: 'Lyca', libelle: 'Recharge du forfait Lyca 07 45 98 76 54', montant: 499, sim: 'S2', pieces: [] },
    { id: 'D-S4', date: il(3), categorie: 'sim', fournisseur: 'Lyca', libelle: 'Recharge du forfait Lyca 07 51 23 45 67', montant: 499, sim: 'S4', pieces: [] },
    { id: 'D-E1', date: il(10), categorie: 'envoi', fournisseur: 'Sendcloud', libelle: 'Étiquettes Mondial Relay', montant: 1490, pieces: [] },
    { id: 'D-L1', date: il(16), categorie: 'logiciel', fournisseur: 'OVH', libelle: 'Nom de domaine mapapote.fr', montant: 1199, recurrence: 'annuel', pieces: [] },
    // Achat Sosh lu par e-mail (8/11) : un justificatif pris pour la facture, puis une facture d'un autre montant.
    { id: 'D-S5', date: il(3), categorie: 'sim', fournisseur: 'Sosh', libelle: 'Activation d\'une carte SIM Sosh (forfait 1 Go à 2,99 €/mois)', montant: 1000, numero: 'X041532676',
      source: 'e-mail de "votre boutique SOSH" <boutique@sosh.fr>', materiel: ['1 carte SIM en stock'],
      pieces: [{ nom: 'confirmation-commande.txt', chemin: 'z1', type: 'text/plain', le: il(3) }, { nom: 'Justificatif d\'achat.pdf', chemin: 'z2', type: 'application/pdf', le: il(1) }] },
    { id: 'D-S6', date: il(1), categorie: 'sim', fournisseur: 'Sosh', libelle: 'Activation d\'une carte SIM Sosh (forfait 1 Go à 2,99 €/mois)', montant: 1299, tva: 217, numero: 'FA-2026-11', aVerifier: true,
      source: 'e-mail de "Sosh" <facture@sosh.fr>', remarque: 'Montant de la facture (12,99 €) différent de la commande (10,00 €) : vérifiez qu\'il s\'agit bien du même achat.',
      pieces: [{ nom: 'confirmation-commande.txt', chemin: 'z3', type: 'text/plain', le: il(5) }, { nom: 'Facture.pdf', chemin: 'z4', type: 'application/pdf', le: il(1) }] },
    { id: 'D-M1', date: il(1), categorie: 'accessoires', fournisseur: 'Amazon', libelle: 'Supports de tablette', montant: 3596, aVerifier: true, pieces: [{ nom: 'facture-amazon.pdf', chemin: 'y', type: 'application/pdf', le: il(1) }] },
    // Dépenses « chaque mois » (21/12) : modèle + copies du mois ajoutées par le serveur (depuis), facture attendue.
    { id: 'D-R1', date: il(48), categorie: 'logiciel', fournisseur: 'Postmark', libelle: 'Envoi des e-mails', montant: 1390, numero: 'INV-20481', recurrence: 'mensuelle', jourRecurrence: 8, pieces: [{ nom: 'postmark-septembre.pdf', chemin: 'r1', type: 'application/pdf', le: il(48) }] },
    { id: 'D-R1b', date: il(18), categorie: 'logiciel', fournisseur: 'Postmark', libelle: 'Envoi des e-mails', montant: 1390, depuis: 'D-R1', confirmation: true, creePar: 'automatique', pieces: [] },
    { id: 'D-R2', date: il(53), categorie: 'logiciel', fournisseur: 'Google', libelle: 'Hébergement Firebase', montant: 820, recurrence: 'mensuelle', jourRecurrence: 3, pieces: [{ nom: 'firebase-sept.pdf', chemin: 'r2', type: 'application/pdf', le: il(53) }] },
    { id: 'D-R2b', date: il(23), categorie: 'logiciel', fournisseur: 'Google', libelle: 'Hébergement Firebase', montant: 1050, depuis: 'D-R2', creePar: 'automatique', pieces: [{ nom: 'firebase-oct.pdf', chemin: 'r3', type: 'application/pdf', le: il(21) }] },
    { id: 'D-R3', date: il(24), categorie: 'logiciel', fournisseur: 'Anthropic', libelle: 'Abonnement Claude', montant: 10800, recurrence: 'mensuelle', jourRecurrence: 2, pieces: [{ nom: 'claude-oct.pdf', chemin: 'r4', type: 'application/pdf', le: il(24) }] },
  ];
  const familles = [
    { id: FID, nom: 'Mamie Jeanne', statut: 'actif', formule: 'sim', majLe: il(5) },
    { id: 'f-henri', nom: 'Papi Henri', statut: 'impaye', formule: 'sim', graceJusqua: il(-6), majLe: il(2) },
    { id: 'f-paulette', nom: 'Mamie Paulette', statut: 'suspendu', formule: 'sim', suspenduLe: il(34), majLe: il(34) },
    { id: 'f-odette', nom: 'Mamie Odette', statut: 'resilie', formule: 'sim', majLe: il(10) },
    { id: 'f-mamies', nom: 'Mamie Lucette', statut: 'offert', formule: 'wifi', majLe: il(20) },
    { id: 'f-rose', nom: 'Mamie Rose', statut: 'resilie', formule: 'sim', majLe: il(30) },
    // Familles préparées payées, tablette pas encore entrée : pas comptées dans les abonnés de l'accueil.
    { id: 'f-suzanne', nom: 'Mamie Suzanne', statut: 'actif', formule: 'sim', majLe: il(5) },
    { id: 'f-louis', nom: 'Papi Louis', statut: 'actif', formule: 'sim', majLe: il(26) },
    { id: 'f-marcelle', nom: 'Mamie Marcelle', statut: 'actif', formule: 'sim', majLe: il(18) },
  ];
  const alertes = [
    { id: 'al1', genre: 'debranchee', le: il(0.05), fid: FID, famille: 'Mamie Jeanne', telephones: 3, fiche: 'T-001' },
    { id: 'al2', genre: 'neRepondPlus', le: il(0.4), fid: 'f-henri', famille: 'Papi Henri', telephones: 2, fiche: 'T-006' },
    { id: 'al3', genre: 'pasVue', le: il(2), fid: FID, famille: 'Mamie Jeanne', telephones: 3, fiche: 'T-001' },
    { id: 'al4', genre: 'sos', le: il(4), fid: 'f-henri', famille: 'Papi Henri', telephones: 2, fiche: 'T-006' },
    { id: 'al5', genre: 'forfait', le: il(6), fid: 'f-henri', famille: 'Papi Henri', telephones: 2, fiche: 'T-006' },
  ];
  for (const t of stock) if (['envoyee', 'chez-client', 'en-retour'].includes(t.etat)) t.articlesPartis = ['X1', 'X6', 'X2', 'X3', ...(['T-001', 'T-004'].includes(t.id) ? ['X7'] : [])].map((id) => ({ id, n: 1 }));
  const d = {
    aVendre: 2, commandes, stock, depenses, familles, sims, alertes,
    accessoires: [
      { id: 'X1', nom: 'Chargeur', quantite: 6, lien: 'https://www.exemple.fr/chargeur-usb-c', parEnvoi: 'tous', retour: true, depenses: ['D-M1'], mouvements: [{ le: il(9), n: 10, motif: 'Colis reçu' }, { le: il(4), n: -1, motif: 'Envoi', commande: 'CMD-EF56' }, { le: il(2), n: -1, motif: 'Casse', note: 'Prise abîmée' }], jetes: 1 },
      { id: 'X2', nom: 'Support de tablette', quantite: 4, parEnvoi: 'tous', retour: true, mouvements: [{ le: il(3), n: -2, motif: 'Casse', note: 'Pied cassé' }], jetes: 2, depenses: [] },
      { id: 'X6', nom: 'Câble USB-C', quantite: 9, parEnvoi: 'tous', retour: true, depenses: [] },
      { id: 'X7', nom: 'Verre trempé', quantite: 3, parEnvoi: 'option', depenses: [] },
      { id: 'X3', nom: 'Feuillet « Bienvenue »', quantite: 40, parEnvoi: 'tous', prixAchat: 60, gratuit: true, depenses: [] },
      { id: 'X4', nom: 'Carton blanc 313 × 217', quantite: 18, seuil: 20, lien: 'https://www.exemple.fr/carton-blanc', parEnvoi: 'tous', depenses: [] },
      { id: 'X5', nom: 'Pochette à bulles', quantite: 60, lien: 'https://www.exemple.fr/pochette-bulles', parEnvoi: 'tous', depenses: [] },
    ],
    etats: { commandee: 'Commandée, pas encore reçue', 'en-stock': 'En stock', preparee: 'Préparée', envoyee: 'Envoyée', 'chez-client': 'Chez le client', 'en-retour': 'En retour', revenue: 'Revenue, à vérifier', 'a-reparer': 'À réparer', perdue: 'Perdue', 'hors-service': 'Hors service' },
    categories: { tablettes: 'Achat de tablettes', sim: 'Cartes SIM et forfaits', accessoires: 'Accessoires', envoi: 'Envois et retours', logiciel: 'Logiciels et services', autre: 'Autre' },
    statutsSim: { commandee: 'Commandée', stock: 'En stock, pas activée', active: 'Active', suspendue: 'Suspendue', resiliee: 'Résiliée' },
    envoisAccessoire: { '': 'Jamais', tous: 'Obligatoire', option: 'En option', sim: 'Obligatoire avec une carte SIM', wifi: 'Obligatoire sans carte SIM' },
    // Page « Services » (functions/services.js) : la liste de départ, le domaine à renouveler dans 12 jours.
    services: require('../../functions/services').fusionner([
      { id: 'ovh-domaine', echeance: il(-12) },
      { id: 'postmark', echeance: il(-20) },
      { id: 'canva', nom: 'Logiciel de dessin', fournisseur: 'Canva', prix: '12 € par mois', echeance: il(-80), auto: true, paiement: 'mois', creeLe: il(3) },
    ]).map((x) => (CREDITS[x.id] ? { ...x, credit: CREDITS[x.id](false) } : x)),
    paiementsService: require('../../functions/services').PAIEMENTS,
    genresAlerte: { debranchee: 'Tablette débranchée', neRepondPlus: 'Tablette qui ne répond plus', pasVue: 'Photo pas vue depuis 48 h', sos: 'SOS famille', forfait: 'Forfait internet presque épuisé' },
    alertesJours: 90,
    genresGardeFou: { ecran: 'écran bloqué', page: 'page rechargée', appli: 'appli relancée', redemarrage: 'tablette redémarrée', autre: 'autre' },
    reglages: { seuilTva: 3750000, seuilTvaMajore: 4125000, debutActivite: 0, tauxIs: 15, forfaitSim: 499, vieTablette: 24, poidsColis: 1500, miseEnService: 6000, fraisEnvoi: 799, fraisRetour: 800, seuilTablettes: 2, seuilSim: 2, lienTablette: 'https://www.exemple.fr/tablette-4g', lienSim: '', masquees: [], expediteur: { nom: 'Papote', adresse: '1 rue de la Paix', cp: '69001', ville: 'Lyon', telephone: '06 00 00 00 00', email: 'contact@mapapote.fr' } },
    taches: tachesAuto(),
    automatique: { le: il(0.2), factures: ['PAP-0004'], avoirs: [], depenses: 1, stock: ['T-001 chez le client'], etiquettes: [], livres: ['Sophie Bernard'],
      erreurs: ['Relance du colis CMD-RT22 : Sendcloud n’a pas répondu'] },
    courrier: { le: il(0.1), boite: 'factures@mapapote.fr', recus: 5, pourFactures: 2, rangees: ['Lyca, recharge 4,99 €'], ignorees: ['Publicité Cdiscount'], erreurs: [], precedent: null },
    archives: { mois: { '2026-10': { recettes: { total: 17500 }, achats: { total: 4200 }, le: il(9), controle: ['Facture PAP-0007 : pas de copie du PDF chez Papote', 'Numérotation : PAP-0007 manque (aucune copie gardée)'], fichiers: [{ nom: 'livre-des-recettes-2026-10.csv', chemin: 'c' }, { nom: 'registre-des-achats-2026-10.csv', chemin: 'd' }] }, '2026-09': { recettes: { total: 8500 }, achats: { total: 129980 }, le: il(25), controle: [], fichiers: [{ nom: 'livre-des-recettes-2026-09.csv', chemin: 'a' }, { nom: 'registre-des-achats-2026-09.csv', chemin: 'b' }] } } },
  };
  // Dépense de chaque service, reliée comme par le vrai serveur (functions/services.js, relier) ; heure de la galerie.
  const relies = require('../../functions/services').relier(d.services.map((s) => ({ creeLe: il(60), ...s })), d.depenses, MAINTENANT);
  d.services = relies.services;
  for (const x of d.depenses) x.serviceLie = relies.liens.get(x.id) || null;
  // Réglages > Automatique (taches-admin.js, 29/12) : les tâches et leur dernier résultat, comme interrupteurs.pourAdmin.
  d.taches = d.taches || {
    taches: [
      ['courrier', 'Ranger les factures reçues', true, true], ['depenses', 'Ajouter les dépenses du mois', true, true],
      ['factures', 'Faire les factures et avoirs', true, true], ['materiel', 'Prélever le matériel pas rendu', true, false],
      ['impayes', 'Arrêter les impayés', true, false], ['livres', 'Envoyer les comptes du mois', true, true],
      ['attestations', 'Envoyer les attestations fiscales', true, false], ['recap', 'Envoyer mon récap du lundi', false, true],
      ['photos', 'Demander une photo pour Mamie', false, false], ['anniversaires', 'Annoncer les anniversaires', false, false],
      ['paniers', 'Relancer les commandes pas finies', false, false], ['forfait', 'Prévenir si internet s\'épuise', false, false],
    ].map(([id, nom, argent, lancer], i) => ({ id, nom, argent, lancer, coupee: id === 'paniers' ? { le: il(-3), par: 'Tanguy' } : null,
      resultat: i % 3 === 2 ? null : { le: il(-1), dernier: { n: i + 1, le: il(-1) } } })),
    securite: [
      { id: 'tablettes', nom: 'Alerter si la tablette s\'éteint', le: il(0) - 6e5, ok: true },
      { id: 'colis', nom: 'Suivre les colis', le: il(-1), ok: true, lancer: true },
      { id: 'sauvegarde', nom: 'Vérifier la sauvegarde', le: il(-1), ok: true },
    ],
  };
  if (o.vide) {
    for (const k of ['commandes', 'stock', 'depenses', 'familles', 'sims', 'alertes', 'accessoires']) d[k] = [];
    d.automatique = null; d.aVendre = 0;
  }
  return d;
}

// Deux commandes Cdiscount attendues (5 boîtes) et une Amazon ; recu : les cinq boîtes numérotées, une abîmée.
// probleme : une boîte Cdiscount signalée pas arrivée.
function installationsEnCours() {
  const d = colisDuJour();
  d.fonctions.gestionDonnees.installations = [
    { serie: 'TAB600123451', modele: 'Blackview Tab 60 Pro', etat: 'en-cours', etape: 3, essai: false, raisons: [], pc: 'PC de Julie', qui: 'Julie', debutLe: il(0), vuLe: il(0) },
    { serie: 'BV60P-0019', modele: 'Blackview Tab 60 Pro', etat: 'arretee', etape: 4, essai: false, raisons: ['La fenêtre a été fermée.'], pc: 'PC de Julie', qui: 'Julie', debutLe: il(0), vuLe: il(0) },
  ];
  return d;
}
function colisDuJour(recu = false, probleme = false) {
  const d = gestionDonnees({});
  const boite = (i, depense, fournisseur, le) => ({ id: `N-${i}`, numero: null, modele: 'Blackview Tab 60 Pro', fournisseur, etat: 'commandee', commande: null, prixAchat: 12999, acheteeLe: il(le), depense, creeLe: il(le), enVente: false });
  const neuves = [boite(13, 'D-C1', 'Cdiscount', 8), boite(14, 'D-C1', 'Cdiscount', 8), boite(15, 'D-C1', 'Cdiscount', 8), boite(16, 'D-C1', 'Cdiscount', 8), boite(17, 'D-C2', 'Cdiscount', 7), boite(18, 'D-C3', 'Amazon', 5)];
  // Dans le même colis Amazon : dix câbles ; une carte SIM Sosh à part.
  if (!recu) {
    d.accessoires[0].attendus = [{ cle: 'A-1', depense: 'D-C3', quantite: 10, le: il(5) }];
    d.sims.push({ id: 'SIM-C', statut: 'commandee', operateur: 'Sosh', iccid: null, numero: null, depense: 'D-C4', creeLe: il(3) });
  }
  if (recu) for (const [i, t] of neuves.slice(0, 5).entries()) Object.assign(t, { ref: `T-0${20 + i}`, etat: i === 3 ? 'a-reparer' : 'en-stock', recueLe: il(0) });
  d.stock.push(...neuves, { ...boite(19, 'D-A2', 'Cdiscount', 6), id: 'T-019', ref: 'T-019', numero: 'BV60P-0019', serieAndroid: 'BV60P-0019', etat: 'preparee', preparee: il(1) });
  const achat = (id, numero, fournisseur, le, n) => ({ id, numero, fournisseur, categorie: 'tablettes', libelle: `${n} tablettes`, montant: 12999 * n, date: il(le) });
  d.depenses.push(achat('D-C1', '4471', 'Cdiscount', 8, 4), achat('D-C2', '4472', 'Cdiscount', 7, 1), achat('D-C3', '902-118', 'Amazon', 5, 1), { ...achat('D-C4', 'X0415', 'Sosh', 3, 1), categorie: 'sim', libelle: 'Carte SIM' });
  if (probleme) d.depenses.find((x) => x.id === 'D-C1').problemes = [{ cle: 'pb-1', le: il(1), produits: [{ probleme: 'manquant', genre: 'tablette', id: null, nom: 'Tab 60 Pro', n: 1 }, { probleme: 'abime', genre: 'tablette', id: null, nom: 'Tab 60 Pro', n: 1 }] }];
  return donnees({ donnees: d });
}

// Amazon promis il y a 4 jours, Cdiscount acheté il y a 12 jours sans date annoncée : deux lignes « toujours pas reçue ».
// Article acheté mais laissé hors des colis (verre trempé avant son réglage).
// Un chargeur après trois ans : 1 500 entrées et sorties (Tanguy, 29/12).
function tresRempli() {
  const clients = ['CMD-EF56', ...gestionDonnees().commandes.map((c) => c.id)];
  const lignes = Array.from({ length: 1500 }, (_, i) => ({ le: il(i * 0.73 + 0.2), n: -1, motif: 'Envoi', commande: clients[i % clients.length],
    ...(i % 60 === 5 ? { n: 50, motif: 'Colis reçu', commande: null } : i % 11 === 3 ? { n: 1, motif: 'Retour' } : i % 47 === 9 ? { motif: 'Casse', commande: null, note: 'Prise abîmée' } : {}) }));
  const g = gestionDonnees();
  g.accessoires[0].mouvements = lignes.slice(0, 100).reverse();
  return donnees({ donnees: g, fonctions: { gestionAccessoire: { ok: true, lignes } } });
}
function articleJamais() {
  const g = gestionDonnees({});
  Object.assign(g.accessoires.find((x) => x.id === 'X7'), { quantite: 2, prixAchat: 425, parEnvoi: '' });
  for (const t of g.stock) if (t.articlesPartis) t.articlesPartis = t.articlesPartis.filter((x) => x.id !== 'X7');
  return donnees({ donnees: g });
}
function bureau() {
  const g = gestionDonnees({});
  const achat = g.depenses.find((x) => x.categorie === 'materiel') || g.depenses[0];
  g.accessoires.push(...[['B1', 'Souris', 1, 4494], ['B2', 'Pile AAA', 12, 83], ['B3', 'Multiprise', 1, 795], ['B4', 'Écran 27 pouces', 1, 15900]]
    .map(([id, nom, quantite, prixAchat]) => ({ id, nom, quantite, prixAchat, rayon: 'bureau', parEnvoi: '', depenses: [achat.id] })));
  return donnees({ donnees: g });
}
function colisEnRetard() {
  const d = colisDuJour();
  // Le reste est rangé : ces lignes se voient sans dérouler « À faire ».
  const x = d.fonctions.gestionDonnees;
  Object.assign(x, { reglages: { ...x.reglages, seuilTablettes: null, seuilSim: null }, commandes: [], familles: [], services: [], stock: x.stock.filter((t) => t.etat === 'commandee' && /^D-C/.test(t.depense || '')), sims: x.sims.filter((l) => l.id === 'SIM-C'),
    accessoires: x.accessoires.slice(0, 1).map((a) => ({ ...a, quantite: 20, seuil: null })), depenses: x.depenses.filter((e) => /^D-C/.test(e.id)) });
  const { depenses, stock } = x;
  const dater = (id, champs, le) => {
    Object.assign(depenses.find((x) => x.id === id), { date: il(le), ...champs });
    for (const t of stock) if (t.depense === id) t.acheteeLe = il(le);
  };
  dater('D-C3', { livraisonPrevue: il(4) }, 9);
  dater('D-C1', {}, 12);
  d.fonctions.gestionParcours = { ok: true, attendreJusqua: il(-7) };
  return d;
}

const STRIPE = {
  factures: [
    { id: 'in_1', numero: 'PAP-0004', le: il(3), client: 'Julie Martin', email: 'julie@exemple.fr', abonnement: 'sub_1', statut: 'paid', total: 2500, ht: 2500, tva: 0, paye: 2500, du: 0, lignes: 'Papote tout compris', lienPdf: 'https://exemple.invalid/f.pdf' },
    { id: 'in_2', numero: 'PAP-0003', le: il(5), client: 'Nicolas Faure', email: 'nicolas@exemple.fr', abonnement: 'sub_2', statut: 'open', total: 2500, ht: 2500, tva: 0, paye: 0, du: 2500, lignes: 'Papote tout compris' },
    { id: 'in_3', numero: 'PAP-0002', le: il(1), client: 'Claire Dupont', email: 'claire@exemple.fr', abonnement: 'sub_3', statut: 'paid', total: 6000, ht: 6000, tva: 0, paye: 6000, du: 0, lignes: 'Mise en service' },
  ],
  mouvements: [
    { id: 'tx1', le: il(1), type: 'charge', nature: 'abonnement', montant: 6000, frais: 115, net: 5885, client: 'Claire Dupont', description: 'Mise en service' },
    { id: 'tx2', le: il(3), type: 'charge', nature: 'abonnement', montant: 2500, frais: 63, net: 2437, client: 'Julie Martin' },
    { id: 'tx3', le: il(14), type: 'refund', nature: 'remboursement', montant: -6000, frais: 0, net: -6000, client: 'Bruno Lefèvre' },
    { id: 'tx4', le: il(8), type: 'payout', nature: 'virement', montant: -8000, frais: 0, net: -8000 },
  ],
  abonnements: [
    { id: 'sub_1', statut: 'active', debut: il(28), finEssai: il(-2), formule: 'sim', tablette: 'pretee', mensuel: 2500 },
    { id: 'sub_2', statut: 'past_due', debut: il(40), formule: 'sim', tablette: 'pretee', mensuel: 2500 },
    { id: 'sub_3', statut: 'trialing', debut: il(1), finEssai: il(-35), formule: 'sim', tablette: 'pretee', mensuel: 2500 },
  ],
};

const CLIENTS = {
  contacts: [
    { email: 'julie@exemple.fr', nom: 'Julie Martin', telephone: '06 12 34 56 78', type: 'client', statut: 'actif', formule: 'sim', depuis: il(30), consentement: true, desinscrit: false },
    { email: 'nicolas@exemple.fr', nom: 'Nicolas Faure', telephone: '06 22 33 44 55', type: 'client', statut: 'impaye', formule: 'sim', depuis: il(42), consentement: false, desinscrit: false },
    { email: 'claire@exemple.fr', nom: 'Claire Dupont', telephone: '06 12 34 56 78', type: 'client', statut: null, formule: 'sim', depuis: il(1), consentement: true, desinscrit: false },
    { email: 'tanguy@exemple.fr', nom: 'Tanguy Reynaud', type: 'client', statut: 'offert', formule: 'wifi', depuis: il(21), consentement: false, desinscrit: false },
    { email: 'bruno@exemple.fr', nom: 'Bruno Lefèvre', type: 'ancien', statut: 'annulee', formule: 'sim', depuis: il(15), consentement: false, desinscrit: true },
    { email: 'isabelle@exemple.fr', nom: 'Isabelle Morel', type: 'ancien', statut: 'resilie', formule: 'sim', depuis: il(72), consentement: true, desinscrit: false },
    { email: 'gerard@exemple.fr', nom: 'Gérard Simon', telephone: '06 55 44 33 22', type: 'panier', statut: 'panier', formule: 'sim', depuis: il(4), consentement: false, desinscrit: false },
    { email: 'marie@exemple.fr', nom: 'Marie Dupont', telephone: '06 12 34 56 78', type: 'chat', depuis: il(2), consentement: true, desinscrit: false },
    // « Être prévenu » du site quand le stock est vide : à rappeler à la main.
    { email: 'odile@exemple.fr', nom: 'Odile Faure', telephone: '07 81 22 45 90', type: 'attente', depuis: il(1), consentement: false, desinscrit: false },
  ],
  campagnes: [{ id: 'c1', le: il(7), objet: 'Papote arrive bientôt', envoyes: 12 }],
  envoisMax: 300,
};

// Prévenir toutes les familles (gestionAnnonce, functions/annonces.js) : rien en ce moment, puis une panne annoncée.
const ANNONCES = { enCours: null, familles: 12, personnes: 17, secours: require('../../functions/annonces-secours').SECOURS, messages: [
  { id: 'a3', titre: 'Papote remarche', texte: 'La panne est réparée.', le: il(9), jusqua: il(6), par: 'x', courriel: true, prevus: 16, envoyes: 16, echecs: 0, etat: 'fini' },
  { id: 'a2', titre: 'Appels vidéo en panne', texte: 'Nous la réparons.', le: il(9.1), jusqua: il(6), par: 'x', courriel: true, prevus: 16, envoyes: 14, echecs: 2, etat: 'fini' },
  { id: 'a1', titre: 'Bonne année', texte: 'Bonne année à tous.', le: il(20), jusqua: il(17), par: 'x', courriel: false, prevus: 0, envoyes: 0, echecs: 0, etat: 'fini' }] };
const PANNE = { id: 'a4', sorte: 'video', pour: 'tous', panne: true, titre: 'Appels vidéo en panne', texte: 'Les appels vidéo ne marchent pas en ce moment. Nous les réparons.\n\nLes photos et les messages arrivent normalement.', le: il(0.02), jusqua: il(-2.98) };
const ANNONCE_PANNE = { ...ANNONCES, enCours: PANNE, messages: [{ ...PANNE, par: 'x', courriel: true, prevus: 17, envoyes: 17, echecs: 0, etat: 'fini' }, ...ANNONCES.messages] };
// Liste d'attente du site (gestionListeAttente, functions/liste-attente.js) : 1 tablette encore en vente, les 4 premiers
// prévenus hier, l'un d'eux a commandé.
const attend = (email, jours, o = {}) => ({ email, prenom: '', telephone: '', inscritLe: il(jours), prevenuLe: null, etat: 'attend', ...o });
const LISTE_ATTENTE = {
  ouvert: true, arrete: false, libres: 1, prochainLe: il(-1),
  personnes: [
    attend('odile.faure@exemple.fr', 14, { etat: 'commande', prevenuLe: il(1) }), attend('jean.morin@exemple.fr', 12, { etat: 'prevenu', prevenuLe: il(1), telephone: '0612345678' }),
    attend('sylvie.colin@exemple.fr', 11, { etat: 'prevenu', prevenuLe: il(1) }), attend('marc.vidal@exemple.fr', 9, { etat: 'prevenu', prevenuLe: il(1) }),
    attend('helene.brun@exemple.fr', 7, { telephone: '0781224590' }), attend('paul.giraud@exemple.fr', 4), attend('anne.roche@exemple.fr', 3, { telephone: '0698765432' }),
    attend('famille.perrin@exemple.fr', 2), attend('luc.masson@exemple.fr', 1),
  ],
};
const avantOuverture = (l) => ({ ...l, ouvert: false, prochainLe: null, personnes: l.personnes.map((p) => ({ ...p, etat: 'attend', prevenuLe: null })) });

// Commande ouverte : factures et paiements Stripe (gestionCommande).
const COMMANDE = {
  factures: [STRIPE.factures[2]],
  // facture : comme le vrai serveur (functions/gestion.js), le paiement d'une facture porte son identifiant ; sans lui, la
  // commande l'affichait une 2e fois sous la facture et les tests IA du 30/11 y ont vu deux prélèvements.
  paiements: [{ id: 'ch_1', le: il(1), montant: 6000, rembourse: 0, statut: 'succeeded', description: 'Mise en service', recu: 'https://exemple.invalid/r', facture: 'in_galerie' }],
};

// Commande de Claire avec cette carte SIM à mettre (null : aucun réseau au point donné, « réseau à vérifier »).
function donneesSim(sim) {
  const g = gestionDonnees({});
  return donnees({ donnees: { ...g, commandes: g.commandes.map((c) => (c.id === 'CMD-AB12'
    ? { ...c, proche: { ...c.proche, reseaux: { bouygues: 'CL', free: sim ? 'BC' : null }, sim } } : c)) } });
}

// Commande à envoyer dont la préparation est déjà entamée (étape où reprendre, étapes faites).
// etape : rang parmi les étapes affichées (« Relier à la famille » sautée ici, pas de famille préparée) ;
// « Éteindre la tablette » (10/12) avant « La tablette dans le carton ».
function avecPreparation(etape, faites) {
  const g = gestionDonnees({});
  const preparation = { etape, mode: 'colis', tablette: 'T-003', tabletteLue: 'T-003', suivi: '12345678', faits: Object.fromEntries(faites.map((k) => [k, Date.now()])) };
  return donnees({ donnees: { ...g, commandes: g.commandes.map((c) => (c.id === 'CMD-AB12' ? { ...c, preparation } : c)) } });
}

// Abonnement de la commande en service arrêté depuis l'admin, fin dans 27 jours.
function arretPrevu() {
  const g = gestionDonnees({});
  return { ...g, commandes: g.commandes.map((c) => (c.id === 'CMD-GH78' ? { ...c, resiliationLe: il(-27) } : c)) };
}

// Argent (31/12) : paiement repris par la banque, et paiement à vérifier avant l'envoi.
function argentAFaire() {
  const g = gestionDonnees({});
  return { ...g, commandes: g.commandes.map((c) => (c.id === 'CMD-GH78'
    ? { ...c, contestations: [{ id: 'dp_1', montant: 2990, motif: 'fraudulent', le: il(-40), issue: 'perdue' }], contestationAFaire: `Paiement repris par la banque : ${c.nom} doit encore 29,90 €, l'appeler` }
    : c.id === 'CMD-AB12' ? { ...c, alerteFraude: { raisons: ['Stripe juge ce paiement risqué', 'adresse de livraison loin de la carte'], le: il(-1) } } : c)) };
}

// Tablette à récupérer : Papote a noté qu'il la récupère en main propre (admin seulement, 31/10).
function retourEnMain() {
  const g = gestionDonnees({});
  return { ...g, commandes: g.commandes.map((c) => (c.id === 'CMD-RS45'
    ? { ...c, remise: 'main-propre', suivi: null, restitution: { ...c.restitution, mainPropreLe: il(1) } } : c)) };
}

// Retour demandé par le client AVANT la date d'arrêt (« Je renvoie la tablette », anticipé) : Papote peut encore
// reprendre l'abonnement (Tanguy, 02/11) ; le menu ⋮ propose « Reprendre l'abonnement ».
function retourAnticipe() {
  const g = gestionDonnees({});
  return { ...g, commandes: g.commandes.map((c) => (c.id === 'CMD-RS45'
    ? { ...c, abonnement: 'actif', resiliationLe: il(-20), restitution: { statut: 'attendue', avant: il(-50), mainPropreLe: null, anticipe: true } } : c)) };
}

// Client disparu (functions/reclamation.js, 30/12) : la commande CMD-RB10 à réclamer, à chaque moment.
function avecReclamation(o = {}) {
  const g = gestionDonnees({});
  const d = {
    visible: true, nom: 'Chantal Blanc', telephone: '06 12 34 56 78', total: 23690, totalMois: 3690, materiel: 20000, siRendu: 3690, gardee: true, tablette: 'T-005',
    adresse: { prenom: 'Chantal', nom: 'Blanc', ligne1: '12 rue des Lilas', ligne2: '', cp: '07000', ville: 'Privas' }, adresseComplete: true, villeTribunal: null, limiteLe: il(-650),
    responsables: [{ id: 'u-paul', nom: 'Paul', telephone: '06 98 76 54 32' }], appels: [], lettre: null, plainte: null, tribunal: null, ferme: null, suitesLe: null,
    avis: { oui: true, lignes: [{ quoi: 'Adresse', signe: 'bon', texte: 'Bonne, lettre signée' }, { quoi: 'Paiement', signe: 'bon', texte: 'Carte expirée' }, { quoi: 'Avant ça', signe: 'bon', texte: '3 mois payés' }] }, ...o,
  };
  return donnees({
    donnees: { ...g, commandes: g.commandes.map((c) => (c.id === 'CMD-RB10' ? { ...c, telephone: '06 12 34 56 78', remboursement: null, restitution: { statut: 'echec', avant: il(5), manquants: [] }, reclamation: { prochaine: 'appeler', ferme: false } } : c)) },
    fonctions: { gestionReclamation: d, gestionClients: { ...CLIENTS, contacts: [...CLIENTS.contacts.filter((c) => c.email !== 'chantal@exemple.fr'), { email: 'chantal@exemple.fr', nom: 'Chantal Blanc', telephone: '06 12 34 56 78', type: 'client', statut: 'resilie', formule: 'sim', depuis: il(180), consentement: false, desinscrit: false }] } },
  });
}

// Matériel rendu cassé (functions/casse.js, 21/12) : la commande CMD-RB10 (retour enregistré) dans chaque état de sa casse.
const PHOTO_CASSE = require('fs').readFileSync(require('path').join(__dirname, 'photos', 'tablette-fissuree.jpg'));
const CHEMIN_CASSE = 'gestion/casses/CMD-RB10/photo-1-1766300000000.jpg';
// avis : commande annulée dans les 30 jours, 60 € encore à rendre (31/12).
function avecCasse(casse, avis = false) {
  const g = gestionDonnees({});
  const base = { statut: 'annoncee', cas: ['ecran'], elements: ['tablette'], montant: 13000, photos: [CHEMIN_CASSE], annonceeLe: il(3), prelevementLe: il(-11),
    contesteeLe: null, contestation: null, contesteePar: null, preleveeLe: null, annuleeLe: null, rembourseeLe: null, erreur: null, enAttenteBanque: false, note: null };
  const k = casse ? { ...base, ...casse } : null;
  return {
    ...g,
    commandes: g.commandes.map((c) => (c.id === 'CMD-RB10' ? { ...c, remboursement: avis ? { statut: k ? 'fait' : 'au-retour', montant: k ? 0 : 6000 } : null, restitution: { statut: 'rendue', manquants: [], attendCasse: avis && !k }, casse: k } : c)),
    casseAFaire: k && k.statut === 'contestee' ? [{ texte: 'Casse contestée par Chantal Blanc : l\'appeler, puis « Prélever quand même » ou « Annuler » sur sa commande (rien n\'est prélevé d\'ici là)', commande: 'CMD-RB10' }] : [],
  };
}
const fonctionsCasse = { gestionCasse: { contenu: PHOTO_CASSE.toString('base64'), type: 'image/jpeg' } };

function donnees(o = {}) {
  const docs = famillePleine({ sim: true });
  docs['families/f-henri'] = { name: 'Papi Henri', createdBy: 'u-nicolas', abonnement: { statut: 'impaye', formule: 'sim', graceJusqua: { __ms: il(-6) } } };
  docs['families/f-henri/members/u-nicolas'] = membre('u-nicolas', 'Nicolas');
  // Antennes entendues (tablette 2.99.105+) : chez Jeanne tout va bien ; chez Henri la carte (Lyca, réseau Bouygues) n'a
  // aucune antenne, seulement Orange (cas réel de Poissy, 01/11) : alerte à l'accueil et sur la page de la tablette.
  const antenne = (reseau, type, bande, dbm, utilisee = false) => ({ reseau, nom: '', type, bande, dbm, utilisee });
  docs[`families/${FID}/members/tab-jeanne`] = membre('tab-jeanne', 'Tablette', { role: 'tablette', email: '', lastOnline: { __ms: il(0.01) }, lastActive: { __ms: il(0.05) }, appVersion: '2.99.106',
    battery: { level: 82, charging: true }, sim: { operateur: 'Lycamobile', reseau: 'Bouygues Telecom', signal: 3, dataMoisMo: 117, dataCycleMo: 95, plafondMo: 1000, niveau: 0, cycleDebut: '2026-10-13', service: 'ok', simReseau: '20825',
      antennes: [antenne('20801', '4G', 3, -88), antenne('20820', '4G', 20, -95, true), antenne('20810', '4G', 28, -101)] } });
  docs['families/f-henri/members/t-henri'] = membre('t-henri', 'Tablette', { role: 'tablette', email: '', lastOnline: { __ms: il(0.3) }, lastActive: { __ms: il(0.9) }, appVersion: '2.99.88',
    sim: { operateur: 'Lycamobile', reseau: '', signal: 0, dataMoisMo: 3, service: 'urgences', simReseau: '20825', antennes: [antenne('20801', '4G', 28, -106)] } });
  docs['families/f-paulette'] = { name: 'Mamie Paulette', code: 'PAUL2345', createdBy: 'u-luc', createdAt: { __ms: il(60) }, abonnement: { statut: 'suspendu', formule: 'sim' } };
  docs['families/f-paulette/members/u-luc'] = membre('u-luc', 'Luc');
  docs['families/f-paulette/members/t-paulette'] = membre('t-paulette', 'Tablette', { role: 'tablette', email: '', lastOnline: { __ms: il(3) }, lastActive: { __ms: il(3) }, appVersion: '2.99.80' });
  docs['families/f-odette'] = { name: 'Mamie Odette', code: 'ODET2345', createdBy: 'u-isa', createdAt: { __ms: il(70) }, abonnement: { statut: 'resilie', formule: 'sim' } };
  docs['families/f-odette/members/u-isa'] = membre('u-isa', 'Isabelle');
  docs['families/f-mamies'] = { name: 'Mamie Lucette', createdBy: 'u-tanguy', abonnement: { statut: 'offert' } };
  docs['validation/etat'] = VALIDATION_ETAT;
  // Captures publiées (publier-validation.mjs) : la liste et le jeton secret de chaque image, lus par l'admin seul.
  docs['validation/captures'] = { le: VALIDATION_INDEX.le, bucket: 'papote-famille.firebasestorage.app',
    parties: VALIDATION_INDEX.parties.map((p) => ({ ...p, ecrans: p.ecrans.map((e) => ({ ...e, captures: e.captures.map((c) => ({ ...c, t: `jeton-${c.f.slice(2, -4)}` })) })) })) };
  // Les commandes sont aussi dans la base : les listes « à envoyer », « en route » et « à récupérer » la lisent directement.
  for (const c of (o.donnees || gestionDonnees(o)).commandes) {
    const { id, famille, abonnement, ...reste } = c;
    docs[`commandes/${id}`] = { ...reste, creeLe: { __ms: c.creeLe }, envoyeeLe: c.envoyeeLe ? { __ms: c.envoyeeLe } : null,
      ...(c.restitution && c.restitution.avant ? { restitution: { ...c.restitution, avant: { __ms: c.restitution.avant } } } : {}) };
  }
  return {
    user: o.user === null ? null : ADMIN,
    docs,
    fonctions: {
      gestionDonnees: o.donnees || gestionDonnees(o),
      gestionStripe: o.vide ? { factures: [], mouvements: [], abonnements: [] } : STRIPE,
      gestionClients: o.vide ? { contacts: [], campagnes: [], envoisMax: 300 } : CLIENTS,
      gestionAnnonce: o.vide ? { enCours: null, familles: 0, personnes: 0, messages: [] } : ANNONCES,
      gestionListeAttente: o.vide ? { ouvert: true, arrete: false, libres: 0, prochainLe: null, personnes: [] } : LISTE_ATTENTE,
      gestionCommande: COMMANDE,
      gestionReglages: { ok: true, masquees: [] },
      stockDisponible: { disponible: 2 },
      gestionStatistiques: o.vide ? STATISTIQUES_VIDES : STATISTIQUES,
      adminPersonnes: { personnes: PERSONNES_ADMIN },
      ...(o.fonctions || {}),
    },
  };
}

// Personnes de l'admin (Réglages > Personnes, 21/12) : une personne connectée au stock, une pas encore connectée à la compta.
const PERSONNES_ADMIN = [
  { id: 'lea@exemple.fr', prenom: 'Léa', email: 'lea@exemple.fr', espaces: ['stock'], responsable: false, uid: 'u-lea' },
  { id: 'marc@exemple.fr', prenom: 'Marc', email: 'marc@exemple.fr', espaces: ['compta'], responsable: false },
];
const LEA = { uid: 'u-lea', email: 'lea@exemple.fr', displayName: 'Léa Martin', claims: { admin: true, espaces: ['stock'], responsable: false } };
const MARC = { uid: 'u-marc', email: 'marc@exemple.fr', displayName: 'Marc Petit', claims: { admin: true, espaces: ['compta'], responsable: false } };
const pause = (p, ms = 700) => p.waitForTimeout(ms);
// Statistiques du site (gestionStatistiques, functions/statistiques.js) : 30 jours réalistes, un tunnel qui perd
// surtout au point relais, et la provenance.
const STATISTIQUES = (() => {
  const jours = [];
  const champs = ['visite', 'accueil', 'commande', 'adresse', 'couverture-ok', 'couverture-non', 'relais', 'coordonnees', 'paiement', 'complet', 'paye', 'prevenir'];
  const total = Object.fromEntries(champs.map((c) => [c, 0]));
  for (let i = 29; i >= 0; i--) {
    const v = 18 + ((i * 7) % 23);
    const l = { jour: new Date(Date.UTC(2026, 10, 17) - i * 86400000).toISOString().slice(0, 10), visite: v, accueil: v - 3,
      commande: Math.round(v * 0.42), adresse: Math.round(v * 0.33), 'couverture-ok': Math.round(v * 0.29), 'couverture-non': i % 4 ? 0 : 1,
      relais: Math.round(v * 0.14), coordonnees: Math.round(v * 0.12), paiement: Math.round(v * 0.08), complet: 0, paye: i % 3 ? 0 : 1, prevenir: i % 9 ? 0 : 1 };
    for (const c of champs) total[c] += l[c];
    jours.push(l);
  }
  return { periode: 30, debut: jours[0].jour, jours, total, sources: { google: 311, direct: 142, facebook: 88, email: 41, qwant: 12, autre: 9 } };
})();
const STATISTIQUES_VIDES = { periode: 30, debut: '2026-10-19', jours: [], total: Object.fromEntries(Object.keys(STATISTIQUES.total).map((c) => [c, 0])), sources: {} };
// Réponse de jetonInstallation (functions/installation-qr.js) : le contenu du QR sans le wifi.
const QR_INSTALLATION = {
  jeton: 'GaLeRiEjEtOnFaCtIcE0123456789ab', expire: il(-1), versionName: '2.99.120',
  provisionnement: {
    'android.app.extra.PROVISIONING_DEVICE_ADMIN_COMPONENT_NAME': 'com.papote.tablette/.AdminReceiver',
    'android.app.extra.PROVISIONING_DEVICE_ADMIN_PACKAGE_DOWNLOAD_LOCATION': `https://raw.githubusercontent.com/tanguyreynaud/Papote-/${'c'.repeat(40)}/installation/Papote.apk`,
    'android.app.extra.PROVISIONING_DEVICE_ADMIN_SIGNATURE_CHECKSUM': '_yWAPegUjhtPlkspLstFmFlfmTSzn5Ywzxk_lFzSBZk',
    'android.app.extra.PROVISIONING_LOCALE': 'fr_FR',
    'android.app.extra.PROVISIONING_TIME_ZONE': 'Europe/Paris',
    'android.app.extra.PROVISIONING_LEAVE_ALL_SYSTEM_APPS_ENABLED': false,
    'android.app.extra.PROVISIONING_ADMIN_EXTRAS_BUNDLE': { papote_jeton: 'GaLeRiEjEtOnFaCtIcE0123456789ab', papote_canal: 'stable' },
  },
};
// Au téléphone, l'accueil n'a que ses tuiles : la liste « À faire » y est dans chaque espace (23/12).
const surOrdinateur = (faire) => async (p) => { if (p.viewportSize().width > 860) await faire(p); };
const toucher = (...sels) => async (p) => {
  for (const sel of sels) {
    const b = p.locator(sel).first();
    // Bouton rangé dans un menu « ⋯ » ou « Actions » (admin du 20/11) : ouvrir le menu d'abord.
    await b.waitFor({ state: 'attached', timeout: 8000 }).catch(() => null);
    if (await b.count() && !await b.isVisible().catch(() => true)) {
      const menu = b.locator('xpath=ancestor::*[contains(concat(" ",normalize-space(@class)," ")," menu-points ")][1]').locator('.menu-points-bouton').first();
      if (await menu.count()) { await menu.click(); await pause(p); }
    }
    await b.click();
    await pause(p);
  }
};
// Pastilles au-dessus de la liste des clients (admin du 20/11) ; avant : des chiffres-onglets.
const PASTILLES = { 'en route': 'En route', 'à récupérer': 'À récupérer', 'commandes au total': 'Tous' };
const onglet = (t) => async (p) => {
  const neuf = p.locator('#kpi-commandes button').filter({ hasText: PASTILLES[t] || t });
  await (await neuf.count() ? neuf : p.locator('#kpi-commandes .onglet').filter({ hasText: t })).first().click();
  await pause(p);
};

// Aide du guide « Que faire si… » (#aide) : la question tapée puis « Demander ». bloque : le serveur ne répond pas.
// Écran sans la question à l'aide (admin d'avant) : rien à toucher, la scène montre le guide seul.
const demanderAide = ({ bloque = false, question = 'La tablette de Papi Henri ne répond plus' } = {}) => async (p) => {
  if (!await p.locator('#aide-ia-question').count()) return;
  if (bloque) await p.evaluate(() => { window.__fonctionsBloquees = true; });
  await p.fill('#aide-ia-question', question);
  await p.click('#aide-ia-demander');
  await pause(p, 900);
};
// Réponses types de iaAdmin (functions/ia-admin.js). REPONSE_AIDE : un « que faire », en étapes courtes avec des liens
// vers l'admin ; le dernier lien, hors de la liste permise, doit rester du texte (la page revérifie après le serveur).
// REPONSE_ETAT et REPONSE_SUITE : des questions d'état, réponse directe en une ou deux phrases (09/12).
const REPONSE_AIDE = { ok: true, reponse: [
  '1. La tablette T-006 de Papi Henri n’a pas donné signe de vie depuis 5 h, avec 9 % de batterie : elle est sans doute éteinte. Ouvrez sa fiche : [Ouvrir la tablette](#tablette/T-006)',
  '2. Sur sa page, touchez « État complet maintenant », puis « Redémarrer » si elle reste muette.',
  '3. Toujours rien : appelez la famille pour qu’elle la rebranche (voir [ce site](https://exemple.invalid/piege)). [Ouvrir les clients](#clients/liste)',
].join('\n') };
const REPONSE_ETAT = { ok: true, reponse: 'Deux tablettes ne répondent plus : T-006 de Papi Henri (dernier signe de vie il y a 5 h, batterie 9 %) et T-007 de Mamie Odette (il y a 26 h, abonnement résilié). [Ouvrir T-006](#tablette/T-006)' };
const REPONSE_SUITE = { ok: true, reponse: 'Le colis de Sophie B. (famille Mamie Suzanne) est parti dimanche 6 décembre et attend au point relais de Privas depuis hier (suivi 12345678). La tablette n’est pas encore entrée dans la famille.\n[Ouvrir la commande](#commande/CMD-EF56)' };
// Deux questions de suite dans la même conversation, la 2e avec sa propre réponse.
const conversationAide = () => async (p) => {
  if (!await p.locator('#aide-ia-idees').count()) return;
  await p.click('#aide-ia-idees button >> nth=0');
  await pause(p, 700);
  await p.evaluate((r) => { const D = window.__donnees; D.fonctions = { ...(D.fonctions || {}), iaAdmin: r }; }, REPONSE_SUITE);
  await p.fill('#aide-ia-question', 'Et le colis de Sophie ?');
  await p.click('#aide-ia-demander');
  await pause(p, 900);
};

// Espace Validation : faux site papote-validation (index.json + captures) et quelques choix déjà faits.
const VALIDATION_INDEX = {
  le: MAINTENANT - 3600_000,
  parties: [
    { partie: 'tablette', source: 'origin/claude/project-thread-cmnwxy @ 9229c7d', le: MAINTENANT - 3600_000, ecrans: [
      { id: 'xt1', num: 'T1', groupe: 'Démarrage', titre: 'Bienvenue', note: '', erreurs: [], captures: [{ f: 'i/t1.jpg', taille: 'paysage' }], h: 'h1' },
      { id: 'xt2', num: 'T2', groupe: 'Démarrage', titre: 'QR code d\'installation', note: '', erreurs: [], captures: [{ f: 'i/t2.jpg', taille: 'paysage' }], h: 'h2' },
      { id: 'xt3', num: 'T3', groupe: 'Accueil', titre: 'Accueil avec météo', note: 'Nouveau : la météo en haut.', erreurs: [], captures: [{ f: 'i/t3.jpg', taille: 'paysage' }], h: 'h3-neuf' },
      { id: 'xt4', num: 'T4', groupe: 'Accueil', titre: 'Accueil la nuit', note: '', erreurs: ['Largeur : page trop large (1290 px pour 1280 px)'], captures: [{ f: 'i/t4.jpg', taille: 'paysage' }], h: 'h4' },
    ] },
    { partie: 'famille', source: 'origin/claude/project-thread-dlattc @ 6759276', le: MAINTENANT - 3600_000, ecrans: [
      { id: 'xf1', num: 'F1', groupe: 'Installation', titre: 'Scanner la tablette', note: '', erreurs: [], captures: [{ f: 'i/f1.jpg', taille: 'telephone' }, { f: 'i/f1c.jpg', taille: 'clavier ouvert' }], h: 'h5' },
      { id: 'xf2', num: 'F2', groupe: 'Envois', titre: 'Envoyer une photo', note: '', erreurs: [], captures: [{ f: 'i/f2.jpg', taille: 'telephone' }], h: 'h6' },
    ] },
    { partie: 'emails', source: 'origin/main @ 24fd3ae', le: MAINTENANT - 3600_000, ecrans: [
      { id: 'xe1', num: 'E1', groupe: 'Commande', titre: 'Commande confirmée (point relais)', fonction: 'commandeConfirmee', note: '', erreurs: [], captures: [{ f: 'i/e1.jpg', taille: 'telephone' }, { f: 'i/e1o.jpg', taille: 'ordinateur' }], h: 'h7' },
      { id: 'xe2', num: 'E2', groupe: 'Commande', titre: 'Nouvelle commande (tablette en stock)', fonction: 'nouvelleCommande', note: '', erreurs: [], captures: [{ f: 'i/e2.jpg', taille: 'telephone' }], h: 'h8' },
    ] },
  ],
};
const VALIDATION_ETAT = {
  e: { xt1: { s: 'ok', c: '', h: 'h1', t: MAINTENANT - 86400_000 }, xt3: { s: 'ok', c: '', h: 'h3-ancien', t: MAINTENANT - 2 * 86400_000 },
    xt4: { s: 'revoir', c: 'Le texte de la nuit est trop clair.', h: 'h4', t: MAINTENANT - 7200_000 } },
  f: { commande: { s: 'revoir', c: 'Je veux voir le prix de l\'étiquette.', t: MAINTENANT - 7200_000 } },
  d: {}, g: { double: { s: 'ok', c: '', t: MAINTENANT - 7200_000 } },
};
// Fausse capture : un écran crème avec son nom (paysage, téléphone ou ordinateur selon le nom du fichier).
function fausseCapture(nom) {
  const [w, hauteur] = /f1|f2|e1\.|e2/.test(nom) ? [390, 780] : /e1o/.test(nom) ? [1000, 640] : [1280, 800];
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${hauteur}" viewBox="0 0 ${w} ${hauteur}"><rect width="100%" height="100%" fill="#fdfaf5"/>`
    + `<rect x="24" y="24" width="${w - 48}" height="72" rx="16" fill="#4f46e5"/><text x="50%" y="55%" font-family="sans-serif" font-size="40" fill="#4f46e5" text-anchor="middle">${nom}</text></svg>`;
}
// Images du stockage Firebase (adresse avec jeton) ; l'ancien site papote-validation reste servi pour l'admin d'avant.
const validation = (p, en = true) => Promise.all([p.route('https://firebasestorage.googleapis.com/**', (r) => {
  const u = new URL(r.request().url());
  if (!en || !u.searchParams.get('token')) return r.fulfill({ status: 403, body: '' });
  return r.fulfill({ contentType: 'image/svg+xml', body: fausseCapture(decodeURIComponent(u.pathname.split('/o/')[1] || '').split('/').pop().replace('.jpg', '')) });
}), en
  ? p.route('https://papote-validation.web.app/**', (r) => {
    const u = new URL(r.request().url());
    if (u.pathname === '/index.json') return r.fulfill({ contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify(VALIDATION_INDEX) });
    return r.fulfill({ contentType: 'image/svg+xml', body: fausseCapture(u.pathname.split('/').pop().replace('.jpg', '')) });
  })
  : p.route('https://papote-validation.web.app/**', (r) => r.fulfill({ status: 404, body: '' }))]);

// page : adresse dans l'admin (#…) ; tailles : pc et/ou tel ; plein : toute la page.
// Réponses du serveur à chaque facture déposée (gestionLireFacture, ranger : true).
const FACTURES_DEPOSEES = { __parNom: {
  'facture-cdiscount-1.pdf': { etat: 'rattachee', id: 'D-A2', fournisseur: 'Cdiscount', libelle: '2 Blackview Tab 60 Pro', montant: 25998, numero: 'CD-778899', aVerifier: false, materiel: [] },
  'facture-amazon.pdf': { etat: 'ajoutee', id: 'D-M1', fournisseur: 'Amazon', libelle: 'Supports de tablette', montant: 3596, numero: 'FR-5521', aVerifier: true, materiel: ['2 × Support de tablette'] },
  'facture-ovh.pdf': { etat: 'deja', id: 'D-L1', jointe: true, fournisseur: 'OVH', libelle: 'Nom de domaine', montant: 1199, numero: null, aVerifier: false, materiel: [] },
  'facture-sans-numero.pdf': { etat: 'choisir', fournisseur: 'Cdiscount', montant: 759, choix: [
    { id: 'D-A2', numero: 'CD-778899', libelle: '2 Blackview Tab 60 Pro', montant: 25998, date: il(6) },
    { id: 'D-S7', numero: 'CD-778901', libelle: '1 Blackview Tab 60 Pro', montant: 11759, date: il(5) },
    { id: 'D-S8', numero: 'CD-778902', libelle: '1 Blackview Tab 60 Pro', montant: 11759, date: il(5) }] },
  'photo.jpg': { etat: 'pasFacture' },
  'fenetres.pdf': { etat: 'douteux', raison: 'ne semble pas être pour Papote', fournisseur: 'Menuiserie Dupont', montant: 320000 },
  'facture-lente.pdf': 'attend',
} };
// Documents reçus à factures@ et pas rangés (functions/factures-a-trier.js).
const A_TRIER = [
  { id: 'a'.repeat(32), nom: 'Facture-fenetres.pdf', type: 'application/pdf', chemin: 'gestion/a-trier/x/Facture-fenetres.pdf', raison: 'ne semble pas être pour Papote', fournisseur: 'Menuiserie Dupont', montant: 320000, le: il(0.2), reste: null },
  { id: 'b'.repeat(32), nom: 'dossier-complet.pdf', type: 'application/pdf', chemin: 'gestion/a-trier/y/dossier-complet.pdf', raison: '35 pages, trop long pour être lu en entier', fournisseur: 'Orange', montant: null, le: il(1), reste: null },
];
const EN_DOLLARS = [
  { id: 'c'.repeat(32), nom: 'Invoice-Anthropic.pdf', type: 'application/pdf', chemin: 'gestion/a-trier/z/Invoice-Anthropic.pdf', raison: 'est en 12,00 USD : écrivez le montant débité en euros', fournisseur: 'Anthropic', montant: null, devise: 'USD', montantDevise: 1200, le: il(0.1), reste: null },
];
// Vrai dépôt de fichiers sur la page, comme une souris qui les lâche.
const deposerFactures = (p, noms) => p.evaluate((liste) => {
  const dt = new DataTransfer();
  for (const n of liste) dt.items.add(new File(['%PDF-1.4'], n, { type: n.endsWith('.jpg') ? 'image/jpeg' : 'application/pdf' }));
  document.body.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt }));
}, noms);
const rangerDeposees = async (p) => { await p.waitForSelector('#df-ranger', { state: 'visible', timeout: 5000 }); await p.click('#df-ranger'); };

// Réglages > Automatique : même forme que functions/interrupteurs.js (pourAdmin).
function tachesAuto({ coupees = ['factures'], erreur = null, alarme = false } = {}) {
  const { TACHES } = require('../../functions/interrupteurs');
  const faits = { courrier: [1, 0.8], depenses: [1, 0.2], impayes: [1, 1], livres: [1, 25], recap: [1, 0.3], photos: [2, 1], demarrage: [1, 0.05] };
  const maintenant = il(0);
  return {
    taches: Object.entries(TACHES).map(([id, t]) => ({ id, nom: t.nom, argent: !!t.argent, lancer: !!t.lancer,
      coupee: coupees.includes(id) ? { le: il(1), par: 'tanguy@mapapote.fr' } : null,
      resultat: { le: il(0.1), erreur: id === erreur ? 'mot de passe refusé' : null, ...(faits[id] ? { dernier: { le: il(faits[id][1]), n: faits[id][0] } } : {}) } })),
    securite: [
      { id: 'tablettes', nom: 'Alerter si la tablette s\'éteint', le: maintenant - 3 * 60e3, ok: true },
      { id: 'nouvelles', nom: 'Alerter si Mamie ne répond plus', jour: new Date(maintenant).toISOString().slice(0, 10), ok: true },
      { id: 'colis', nom: 'Suivre les colis', le: il(0.2), ok: !alarme, lancer: true },
      { id: 'paiements', nom: 'Vérifier les paiements', le: il(0.2), ok: true },
      { id: 'pannes', nom: 'Surveiller les pannes', le: maintenant - 12 * 60e3, ok: true },
      { id: 'sauvegarde', nom: 'Vérifier la sauvegarde', le: il(2), ok: true },
    ],
  };
}

const SCENES = [
  { groupe: 'Connexion', titre: 'Se connecter', page: '#accueil', tailles: ['pc', 'tel'], donnees: () => donnees({ user: null }) },
  { groupe: 'Connexion', titre: 'Compte sans droit d’admin', page: '#accueil', tailles: ['pc'], donnees: () => ({ ...donnees({ fonctions: Object.fromEntries(['gestionDonnees', 'gestionStripe', 'gestionClients'].map((f) => [f, { erreur: 'Réservé à l’administrateur.', code: 'functions/permission-denied' }])) }), user: { ...ADMIN, claims: {} } }) },

  { groupe: 'Accueil', titre: 'Accueil : à faire, chiffres du mois, alertes', page: '#accueil', tailles: ['pc', 'tel'], plein: true, donnees: () => donnees() },
  { groupe: 'Accueil', titre: 'Accueil : rien à faire', page: '#accueil', tailles: ['pc'], plein: true, donnees: () => donnees({ vide: true }) },
  { groupe: 'Accueil', titre: 'Accueil : menu d’une ligne (masquer 7 jours)', page: '#accueil', tailles: ['pc'], donnees: () => donnees(), faire: surOrdinateur(toucher('#a-faire .menu-points button, #a-faire [aria-label="Actions pour cette ligne"]')) },
  { groupe: 'Accueil', titre: 'Téléphone : menu ☰ ouvert', page: '#accueil', tailles: ['tel'], donnees: () => donnees(), faire: toucher('#nav-menu') },
  { groupe: 'Accueil', titre: 'Données illisibles (erreur du serveur)', page: '#accueil', tailles: ['pc'], donnees: () => donnees({ fonctions: { gestionDonnees: { erreur: 'Le serveur ne répond pas' } } }) },

  { groupe: 'Commandes', titre: 'Commandes : à envoyer', page: '#envois', tailles: ['pc', 'tel'], plein: true, donnees: () => donnees() },
  { groupe: 'Commandes', titre: 'Préparer l’envoi : 1 sur 5, la tablette', page: '#envois', tailles: ['pc', 'tel'], plein: true, donnees: () => donnees(), faire: toucher('text=Préparer l\'envoi') },
  { groupe: 'Commandes', titre: 'Préparer l’envoi : 2 sur 5, la carte SIM', page: '#envois', tailles: ['pc', 'tel'], plein: true, donnees: () => avecPreparation(1, ['mode', 'tablette']), faire: toucher('text=Reprendre la préparation') },
  { groupe: 'Commandes', titre: 'Préparer l’envoi : 3 sur 5, relier et éteindre', page: '#envois', tailles: ['pc', 'tel'], plein: true, donnees: () => avecPreparation(2, ['mode', 'tablette', 'sim', 'sim-installer', 'operateur']), faire: toucher('text=Reprendre la préparation') },
  { groupe: 'Commandes', titre: 'Préparer l’envoi : 4 sur 5, le colis', page: '#envois', tailles: ['pc', 'tel'], plein: true, donnees: () => avecPreparation(3, ['mode', 'tablette', 'sim', 'sim-installer', 'operateur', 'famille', 'eteindre']), faire: toucher('text=Reprendre la préparation') },
  { groupe: 'Commandes', titre: 'Préparer l’envoi : 5 sur 5, étiquette et dépôt', page: '#envois', tailles: ['pc', 'tel'], plein: true, donnees: () => avecPreparation(4, ['mode', 'tablette', 'sim', 'sim-installer', 'operateur', 'famille', 'eteindre', 'colis']), faire: toucher('text=Reprendre la préparation') },
  { groupe: 'Commandes', titre: 'Préparer l’envoi : commencée avant les 5 étapes, reprise au colis', page: '#envois', tailles: ['pc'], plein: true, donnees: () => avecPreparation(8, ['mode', 'tablette', 'sim', 'sim-installer', 'hors-forfait', 'blocages', 'eteindre', 'articles']), faire: toucher('text=Reprendre la préparation') },
  { groupe: 'Clients', titre: 'Un client avec beaucoup de paiements', page: '#client/claire%40exemple.fr', tailles: ['pc', 'tel'], plein: true, donnees: () => donnees({ fonctions: { gestionCommande: { ...COMMANDE, paiements: Array.from({ length: 9 }, (_, n) => ({ id: `ch_${n}`, le: il(1 + 30 * n), montant: n === 8 ? 6000 : 1490, rembourse: 0, statut: 'succeeded', description: n === 8 ? 'Mise en service' : 'Abonnement', recu: 'https://exemple.invalid/r' })) } } }) },
  { groupe: 'Commandes', titre: 'Commandes : en route', page: '#envois', tailles: ['pc'], plein: true, donnees: () => donnees(), faire: onglet('en route') },
  { groupe: 'Commandes', titre: 'Commandes : à récupérer', page: '#envois', tailles: ['pc'], plein: true, donnees: () => donnees(), faire: onglet('à récupérer') },
  { groupe: 'Commandes', titre: 'Commandes : toutes', page: '#commandes', tailles: ['pc'], plein: true, donnees: () => donnees() },
  { groupe: 'Commandes', titre: 'Commande à envoyer (2e commande du même client)', page: '#commande/CMD-CD34', tailles: ['pc', 'tel'], plein: true, donnees: () => donnees() },
  { groupe: 'Commandes', titre: 'Commande à envoyer, tablette préparée, carte SIM Bouygues', page: '#commande/CMD-AB12', tailles: ['pc', 'tel'], plein: true, donnees: () => donnees() },
  { groupe: 'Commandes', titre: 'Commande à envoyer : carte SIM Free', page: '#commande/CMD-AB12', tailles: ['tel'], plein: true, donnees: () => donneesSim({ reseau: 'free', carte: 'Free' }) },
  { groupe: 'Commandes', titre: 'Commande à envoyer : réseau à vérifier', page: '#commande/CMD-AB12', tailles: ['tel'], plein: true, donnees: () => donneesSim(null) },
  { groupe: 'Commandes', titre: 'Commande : paiement SEPA en attente, ville seule', page: '#commande/CMD-SE01', tailles: ['pc'], plein: true, donnees: () => donnees() },
  { groupe: 'Commandes', titre: 'Commande en route', page: '#commande/CMD-EF56', tailles: ['pc'], plein: true, donnees: () => donnees() },
  // Tanguy, 09/12 : bandeau « e-mail pas arrivé » ancien (message technique du 08/12) ; texte simple, bon conseil, « Réglé ».
  { groupe: 'Commandes', titre: 'Commande : e-mail pas arrivé (panne du service d\'envoi), « Réglé »', page: '#commande/CMD-EF56', tailles: ['pc'], donnees: () => {
    const d = donnees();
    Object.assign(d.fonctions.gestionDonnees.commandes.find((x) => x.id === 'CMD-EF56'), { mailErreurLe: il(1),
      mailErreur: 'E-mail « La tablette de Mamie Emma ne répond plus » non parti, même au second essai (Invalid login: 535 5.7.8 Error: authentication failed: )' });
    d.fonctions.gestionMailErreurRegle = { ok: true };
    return d;
  } },
  { groupe: 'Commandes', titre: 'Commande en route depuis 24 jours, pas jumelée', page: '#commande/CMD-RT22', tailles: ['pc'], plein: true, donnees: () => donnees() },
  { groupe: 'Commandes', titre: 'Commande en route, colis revenu jamais retiré : « Colis revenu (jamais retiré) »', page: '#commande/CMD-RX31', tailles: ['pc'], donnees: () => donnees(), faire: toucher('[aria-label^="Actions pour la commande"]') },
  { groupe: 'Commandes', titre: 'Commande en service', page: '#commande/CMD-GH78', tailles: ['pc', 'tel'], plein: true, donnees: () => donnees() },
  { groupe: 'Commandes', titre: 'Commande en service, paiement en retard', page: '#commande/CMD-IM90', tailles: ['pc'], plein: true, donnees: () => donnees() },
  { groupe: 'Accueil', titre: 'Accueil : l’argent en premier (paiement contesté, paiement à vérifier)', page: '#accueil', tailles: ['pc'], plein: true, donnees: () => donnees({ donnees: argentAFaire() }) },
  { groupe: 'Commandes', titre: 'Commande : paiement contesté à la banque', page: '#commande/CMD-GH78', tailles: ['pc', 'tel'], plein: true, donnees: () => donnees({ donnees: argentAFaire() }) },
  { groupe: 'Commandes', titre: 'Commande : paiement à vérifier avant l’envoi', page: '#commande/CMD-AB12', tailles: ['pc', 'tel'], plein: true, donnees: () => donnees({ donnees: argentAFaire() }) },
  { groupe: 'Commandes', titre: 'Commande résiliée, tablette à récupérer', page: '#commande/CMD-RS45', tailles: ['pc'], plein: true, donnees: () => donnees() },
  { groupe: 'Commandes', titre: 'Commande offerte', page: '#commande/CMD-OF01', tailles: ['pc'], plein: true, donnees: () => donnees() },
  { groupe: 'Commandes', titre: 'Commande annulée et remboursée', page: '#commande/CMD-AN77', tailles: ['pc'], plein: true, donnees: () => donnees() },
  { groupe: 'Commandes', titre: 'Commande terminée, remboursement échoué', page: '#commande/CMD-RB10', tailles: ['pc'], plein: true, donnees: () => donnees() },
  { groupe: 'Commandes', titre: 'Commande : menu ⋮ des actions', page: '#commande/CMD-GH78', tailles: ['pc'], donnees: () => donnees(), faire: toucher('#dc-corps .menu-points > button, #dc-corps [aria-haspopup]') },
  { groupe: 'Commandes', titre: 'Commande : arrêt prévu, « Reprendre l’abonnement »', page: '#commande/CMD-GH78', tailles: ['pc'], donnees: () => donnees({ donnees: arretPrevu() }), faire: toucher('#dc-corps .menu-points > button, #dc-corps [aria-haspopup]') },
  { groupe: 'Commandes', titre: 'Commande : retour en main propre noté par Papote', page: '#commande/CMD-RS45', tailles: ['pc', 'tel'], plein: true, donnees: () => donnees({ donnees: retourEnMain() }) },
  { groupe: 'Commandes', titre: 'Commande : tablette à récupérer, menu ⋮ (Retour en main propre)', page: '#commande/CMD-RS45', tailles: ['pc'], donnees: () => donnees(), faire: toucher('#dc-corps .menu-points > button, #dc-corps [aria-haspopup]') },
  { groupe: 'Commandes', titre: 'Commande : retour en main propre, menu ⋮ (Retour par Mondial Relay)', page: '#commande/CMD-RS45', tailles: ['pc'], donnees: () => donnees({ donnees: retourEnMain() }), faire: toucher('#dc-corps .menu-points > button, #dc-corps [aria-haspopup]') },
  { groupe: 'Commandes', titre: 'Commande : retour demandé avant l’arrêt, menu ⋮ (Reprendre l’abonnement)', page: '#commande/CMD-RS45', tailles: ['pc'], donnees: () => donnees({ donnees: retourAnticipe() }), faire: toucher('#dc-corps .menu-points > button, #dc-corps [aria-haspopup]') },
  { groupe: 'Accueil', titre: 'Accueil : à faire, documents reçus à trier', page: '#accueil', tailles: ['pc'], plein: true, donnees: () => donnees({ donnees: { ...gestionDonnees({}), documentsATrier: A_TRIER } }), faire: surOrdinateur(toucher('#filtres-taches button:has-text("Comptabilité")')) },
  { groupe: 'Comptabilité', titre: 'Téléphone : à faire dans Comptabilité, documents reçus à trier', page: '#compta/depenses', tailles: ['tel'], plein: true, donnees: () => donnees({ donnees: { ...gestionDonnees({}), documentsATrier: A_TRIER } }), faire: async (p) => { const suite = p.locator('[data-taches]:visible .voir-plus button').first(); if (await suite.count()) { await suite.click(); await p.mouse.move(0, 0); await pause(p); } } },
  { groupe: 'Comptabilité', titre: 'Dépenses : facture glissée qui ne semble pas être pour Papote', page: '#compta/depenses', tailles: ['pc', 'tel'], donnees: () => donnees({ fonctions: { gestionLireFacture: FACTURES_DEPOSEES } }), faire: async (p) => {
    await deposerFactures(p, ['fenetres.pdf']);
    await rangerDeposees(p);
    await p.getByText('Pas pour Papote').waitFor({ timeout: 5000 });
    await p.waitForTimeout(500);
  } },
  { groupe: 'Comptabilité', titre: 'Dépenses : facture en dollars, montant en euros à écrire', page: '#accueil', tailles: ['pc', 'tel'], donnees: () => donnees({ donnees: { ...gestionDonnees({}), documentsATrier: EN_DOLLARS } }), faire: async (p) => {
    if (p.viewportSize().width > 860) await p.click('#filtres-taches button:has-text("Comptabilité")');
    else {
      // Au téléphone, cette ligne est dans le « À faire » de Comptabilité (23/12), onglet Bilan.
      // « À faire » de Comptabilité : sur l'onglet Bilan seulement (25/12).
      await p.evaluate(() => { location.hash = '#compta'; });
      await p.locator('[data-taches="Comptabilité"]').waitFor({ timeout: 5000 });
      const suite = p.locator('[data-taches="Comptabilité"] .voir-plus button');
      if (await suite.count()) await suite.click();
    }
    await p.locator('button:has-text("Écrire le montant"):visible').first().click({ timeout: 8000 });
    await p.locator('.df-montant').waitFor({ timeout: 5000 });
    await p.waitForTimeout(500);
  } },
  { groupe: 'Commandes', titre: 'Accueil : à faire, tablette à récupérer en main propre', page: '#accueil', tailles: ['pc'], plein: true, donnees: () => donnees({ donnees: retourEnMain() }) },
  // Client disparu (functions/reclamation.js, 30/12) : la fiche du client, puis la fenêtre de la lettre.
  { groupe: 'Clients', titre: 'Réclamer l’argent : appeler', page: '#client/chantal%40exemple.fr', tailles: ['pc', 'tel'], plein: true, donnees: () => avecReclamation() },
  { groupe: 'Clients', titre: 'Réclamer l’argent : pas de réponse, autre responsable', page: '#client/chantal%40exemple.fr', tailles: ['pc', 'tel'], plein: true, donnees: () => avecReclamation({ appels: [{ le: il(1), qui: 'payeur', resultat: 'sans-reponse' }] }) },
  { groupe: 'Clients', titre: 'Réclamer l’argent : la lettre recommandée', page: '#client/chantal%40exemple.fr', tailles: ['pc', 'tel'], donnees: () => avecReclamation({ appels: [{ le: il(1), qui: 'payeur', resultat: 'sans-reponse' }] }), faire: toucher('.rec-etape:has-text("Lettre recommandée") button') },
  { groupe: 'Clients', titre: 'Réclamer l’argent : plainte et tribunal', page: '#client/chantal%40exemple.fr', tailles: ['pc', 'tel'], plein: true, donnees: () => avecReclamation({ appels: [{ le: il(30), qui: 'payeur', resultat: 'sans-reponse' }], lettre: { le: il(25), numero: '1A 234', resultat: 'signee', resultatLe: il(20) }, suitesLe: il(5) }) },
  { groupe: 'Clients', titre: 'Réclamer l’argent : demande au tribunal', page: '#client/chantal%40exemple.fr', tailles: ['pc', 'tel'], donnees: () => avecReclamation({ lettre: { le: il(25), numero: '1A 234', resultat: 'signee', resultatLe: il(20) }, suitesLe: il(5) }), faire: toucher('.rec-etape:has-text("Demande au tribunal") button') },
  { groupe: 'Commandes', titre: 'Commande : tablette pas rendue, « Réclamer l’argent »', page: '#commande/CMD-RB10', tailles: ['pc', 'tel'], donnees: () => avecReclamation() },
  // Casse au retour (functions/casse.js, 21/12) : la case de « Matériel reçu », « Facturer la casse », puis chaque état.
  { groupe: 'Casse au retour', titre: 'Matériel reçu : case « Revenu abîmé »', page: '#commande/CMD-RS45', tailles: ['pc', 'tel'], plein: true, donnees: () => donnees(), faire: toucher('#dc-corps button:has-text("Matériel reçu"):visible') },
  { groupe: 'Casse au retour', titre: 'Commande rendue : « Facturer la casse »', page: '#commande/CMD-RB10', tailles: ['pc', 'tel'], plein: true, donnees: () => donnees({ donnees: avecCasse(null), fonctions: fonctionsCasse }) },
  { groupe: 'Casse au retour', titre: 'Facturer la casse : cas et photo', page: '#commande/CMD-RB10', tailles: ['pc', 'tel'], plein: true, donnees: () => donnees({ donnees: avecCasse(null), fonctions: fonctionsCasse }),
    faire: async (p) => {
      await toucher('.bloc-casse .casse-tete button')(p);
      await p.locator('.bloc-casse input[value="ecran"]').check();
      await p.locator('#casse-precision').fill('Fissure de 5 cm en bas à droite de l\'écran');
      await p.locator('.bloc-casse input[type="file"]').setInputFiles({ name: 'photo.jpg', mimeType: 'image/jpeg', buffer: PHOTO_CASSE });
      await pause(p, 1200);
      await p.locator('.bloc-casse').scrollIntoViewIfNeeded();
    } },
  { groupe: 'Casse au retour', titre: 'Changement d\'avis : casse retirée des 60 €, le reste prélevé', page: '#commande/CMD-RB10', tailles: ['pc', 'tel'], plein: true, donnees: () => donnees({ donnees: avecCasse(null, true), fonctions: fonctionsCasse }),
    faire: async (p) => {
      await toucher('.bloc-casse .casse-tete button')(p);
      await p.locator('.bloc-casse input[value="ecran"]').check();
      await p.locator('.bloc-casse input[type="file"]').setInputFiles({ name: 'photo.jpg', mimeType: 'image/jpeg', buffer: PHOTO_CASSE });
      await pause(p, 1200);
      await p.locator('.bloc-casse').scrollIntoViewIfNeeded();
    } },
  { groupe: 'Casse au retour', titre: 'Changement d\'avis : casse annoncée, 60 € retirés', page: '#commande/CMD-RB10', tailles: ['pc', 'tel'], plein: true, donnees: () => donnees({ donnees: avecCasse({ retenue: 6000, aPrelever: 7000, actions: ['contestee', 'annuler'] }, true), fonctions: fonctionsCasse }) },
  { groupe: 'Casse au retour', titre: 'Facturer la casse : fenêtre avant l\'e-mail', page: '#commande/CMD-RB10', tailles: ['pc'], donnees: () => donnees({ donnees: avecCasse(null), fonctions: fonctionsCasse }),
    faire: async (p) => {
      await toucher('.bloc-casse .casse-tete button')(p);
      await p.locator('.bloc-casse input[value="ecran"]').check();
      await p.locator('.bloc-casse input[type="file"]').setInputFiles({ name: 'photo.jpg', mimeType: 'image/jpeg', buffer: PHOTO_CASSE });
      await pause(p, 1200);
      await toucher('.bloc-casse .casse-form .boutons button.primary')(p);
    } },
  { groupe: 'Casse au retour', titre: 'Casse annoncée : prélèvement dans 14 jours', page: '#commande/CMD-RB10', tailles: ['pc', 'tel'], plein: true, donnees: () => donnees({ donnees: avecCasse({ actions: ['contestee', 'annuler'] }), fonctions: fonctionsCasse }) },
  { groupe: 'Casse au retour', titre: 'Casse contestée par le client', page: '#commande/CMD-RB10', tailles: ['pc', 'tel'], plein: true, donnees: () => donnees({ donnees: avecCasse({ statut: 'contestee', contesteeLe: il(1), contesteePar: 'client', contestation: 'Elle était en bon état quand nous l\'avons mise dans le carton.', actions: ['prelever', 'annuler'] }), fonctions: fonctionsCasse }) },
  { groupe: 'Casse au retour', titre: 'Casse prélevée', page: '#commande/CMD-RB10', tailles: ['pc'], plein: true, donnees: () => donnees({ donnees: avecCasse({ statut: 'prelevee', annonceeLe: il(16), prelevementLe: il(2), preleveeLe: il(2), actions: ['rembourser'] }), fonctions: fonctionsCasse }) },
  { groupe: 'Casse au retour', titre: 'Accueil : casse contestée à voir', page: '#accueil', tailles: ['pc'], donnees: () => donnees({ donnees: avecCasse({ statut: 'contestee', contesteeLe: il(1), contesteePar: 'client', actions: ['prelever', 'annuler'] }), fonctions: fonctionsCasse }) },
  { groupe: 'Commandes', titre: 'Nouvelle commande offerte', page: '#commandes', tailles: ['pc'], plein: true, donnees: () => donnees(), faire: toucher('#b-offerte') },

  { groupe: 'Clients', titre: 'Clients : les impayés, pauses comprises', page: '#commandes', tailles: ['pc', 'tel'], plein: true, donnees: () => donnees(), faire: toucher('#kpi-commandes button:has-text("Impayés")') },
  { groupe: 'Clients', titre: 'Clients : liste', page: '#clients/liste', tailles: ['pc', 'tel'], plein: true, donnees: () => donnees() },
  { groupe: 'Clients', titre: 'Clients : familles et tablettes', page: '#clients/familles', tailles: ['pc'], plein: true, donnees: () => donnees() },
  { groupe: 'Clients', titre: 'Clients : toutes les familles', page: '#clients/familles', tailles: ['pc'], plein: true, donnees: () => donnees(), faire: toucher('[data-panneau="clients"] :text("toutes les familles")') },
  { groupe: 'Clients', titre: 'Une famille', page: `#clients/familles/${FID}`, tailles: ['pc', 'tel'], plein: true, donnees: () => donnees() },
  { groupe: 'Clients', titre: 'Une famille en retard de paiement', page: '#clients/familles/f-henri', tailles: ['pc'], plein: true, donnees: () => donnees() },
  { groupe: 'Clients', titre: 'Un client', page: '#client/julie%40exemple.fr', tailles: ['pc'], plein: true, donnees: () => donnees() },
  { groupe: 'Clients', titre: 'Un panier abandonné', page: '#client/gerard%40exemple.fr', tailles: ['pc'], plein: true, donnees: () => donnees() },
  { groupe: 'Clients', titre: 'Un contact venu du chat (sans commande)', page: '#client/marie%40exemple.fr', tailles: ['pc'], plein: true, donnees: () => donnees() },
  { groupe: 'Clients', titre: 'Liste d’attente', page: '#clients/attente', tailles: ['pc', 'tel'], plein: true, donnees: () => donnees() },
  { groupe: 'Clients', titre: 'Liste d’attente, déjà prévenus', page: '#clients/attente', tailles: ['pc', 'tel'], plein: true, donnees: () => donnees(), faire: toucher('#liste-attente .at-titre') },
  { groupe: 'Clients', titre: 'Liste d’attente avant l’ouverture', page: '#clients/attente', tailles: ['pc', 'tel'], plein: true, donnees: () => donnees({ fonctions: { gestionListeAttente: avantOuverture(LISTE_ATTENTE) } }) },
  { groupe: 'Clients', titre: 'Liste d’attente, envoi arrêté', page: '#clients/attente', tailles: ['tel'], plein: true, donnees: () => donnees({ fonctions: { gestionListeAttente: { ...LISTE_ATTENTE, arrete: true } } }) },
  { groupe: 'Clients', titre: 'Prévenir les familles', page: '#clients/prevenir', tailles: ['pc', 'tel'], plein: true, donnees: () => donnees() },
  { groupe: 'Clients', titre: 'Prévenir les familles : relire et envoyer', page: '#clients/prevenir', tailles: ['pc', 'tel'], plein: true, donnees: () => donnees(), faire: toucher('#prevenir [data-modele="video"]') },
  { groupe: 'Clients', titre: 'Prévenir les familles : tout Papote en panne', page: '#clients/prevenir', tailles: ['tel'], plein: true, donnees: () => donnees(), faire: toucher('#prevenir [data-modele="tout"]') },
  { groupe: 'Clients', titre: 'Prévenir les familles : autre message', page: '#clients/prevenir', tailles: ['tel'], plein: true, donnees: () => donnees(), faire: toucher('#prevenir [data-modele="autre"]') },
  { groupe: 'Clients', titre: 'Prévenir les familles : dernière question', page: '#clients/prevenir', tailles: ['pc', 'tel'], plein: true, donnees: () => donnees(), faire: toucher('#prevenir [data-modele="video"]', '#prevenir .pv-form .primary') },
  { groupe: 'Clients', titre: 'Prévenir les familles : déjà envoyés', page: '#clients/prevenir', tailles: ['tel'], plein: true, donnees: () => donnees(), faire: toucher('#prevenir .pv-l[aria-expanded]:visible') },
  { groupe: 'Clients', titre: 'Prévenir les familles : panne annoncée', page: '#clients/prevenir', tailles: ['pc', 'tel'], plein: true, donnees: () => donnees({ fonctions: { gestionAnnonce: ANNONCE_PANNE } }) },
  { groupe: 'Clients', titre: 'Accueil : panne annoncée, c’est réparé ? (Prévenir)', page: '#accueil', tailles: ['pc', 'tel'], donnees: () => donnees({ donnees: { ...gestionDonnees({}), annonceAFaire: { titre: '« Appels vidéo en panne » : c\'est réparé ?', qui: 'Les familles', depuis: 'depuis 2 jours' } } }) },
  { groupe: 'Clients', titre: 'Prévenir les familles : corriger le message', page: '#clients/prevenir', tailles: ['tel'], plein: true, donnees: () => donnees({ fonctions: { gestionAnnonce: ANNONCE_PANNE } }), faire: toucher('#prevenir .pv-l') },
  { groupe: 'Clients', titre: 'Prévenir les familles : c’est réparé', page: '#clients/prevenir', tailles: ['tel'], plein: true, donnees: () => donnees({ fonctions: { gestionAnnonce: ANNONCE_PANNE } }), faire: toucher('#prevenir .pv-vert') },
  { groupe: 'Clients', titre: 'E-mail d’information', page: '#clients/email', tailles: ['pc'], plein: true, donnees: () => donnees() },

  { groupe: 'Stock', titre: 'Stock : tablettes', page: '#stock/tablettes', tailles: ['pc', 'tel'], plein: true, donnees: () => donnees() },
  // Liste longue (Tanguy 30/12 : « pas de voir 15 de plus, pas de tri, pas de filtre ») : 60 tablettes.
  { groupe: 'Stock', titre: 'Stock : 60 tablettes (liste longue)', page: '#stock/tablettes', tailles: ['pc', 'tel'], plein: true, donnees: () => {
    const d = gestionDonnees();
    const etats = ['en-stock', 'chez-client', 'envoyee', 'revenue', 'preparee', 'a-reparer'];
    const noms = ['Martin', 'Bernard', 'Dubois', 'Thomas', 'Robert', 'Richard', 'Petit', 'Durand', 'Leroy', 'Moreau'];
    for (let i = 14; i < 74; i++) {
      const n = String(i).padStart(3, '0');
      d.stock.push({ id: `T-${n}`, ref: `T-${n}`, numero: `BV60P-0${n}`, modele: 'Blackview Tab 60 Pro', etat: etats[(i * 7) % etats.length], prixAchat: 12999, acheteeLe: il(i * 3), depense: 'D-A0', creeLe: il(i * 3),
        ...(i % 5 === 0 ? { notes: `Rayure légère, client ${noms[i % noms.length]}` } : {}) });
    }
    return donnees({ donnees: d });
  } },
  { groupe: 'Stock', titre: 'Tablette chez le client (batterie, SIM, famille)', page: '#tablette/T-001', tailles: ['pc', 'tel'], plein: true, donnees: () => donnees() },
  { groupe: 'Stock', titre: 'Tablette chez le client, carte SIM sans réseau ici (antennes)', page: '#tablette/T-006', tailles: ['pc', 'tel'], plein: true, donnees: () => donnees() },
  { groupe: 'Stock', titre: 'Tablette chez le client : « Modifier » (carte SIM et notes seulement)', page: '#tablette/T-001', tailles: ['pc', 'tel'], note: 'Fiche en gros (Tanguy 29/12) : chez le client, seuls la carte SIM et les notes changent encore.', donnees: () => donnees(), faire: async (p) => { await toucher('[data-modifier-tablette]')(p); await p.locator('dialog[open]').last().waitFor({ timeout: 5000 }); await p.waitForTimeout(400); } },
  { groupe: 'Stock', titre: 'Tablette en stock', page: '#tablette/T-002', tailles: ['pc'], plein: true, donnees: () => donnees() },
  { groupe: 'Stock', titre: 'Tablette préparée pour une commande', page: '#tablette/T-003', tailles: ['pc'], plein: true, donnees: () => donnees() },
  { groupe: 'Stock', titre: 'Tablette revenue, à vérifier', page: '#tablette/T-008', tailles: ['pc'], plein: true, donnees: () => donnees() },
  { groupe: 'Stock', titre: 'Tablette revenue, batterie usée', page: '#tablette/T-009', tailles: ['pc'], plein: true, donnees: () => donnees() },
  { groupe: 'Stock', titre: 'Tablette reçue sans facture', page: '#tablette/T-010', tailles: ['pc'], plein: true, donnees: () => donnees() },
  { groupe: 'Stock', titre: 'Tablette à réparer', page: '#tablette/T-011', tailles: ['pc'], plein: true, donnees: () => donnees() },
  { groupe: 'Stock', titre: 'Tablette introuvable', page: '#tablette/T-999', tailles: ['pc'], donnees: () => donnees() },
  // Installer une tablette ne se fait que sur un PC Windows (Tanguy, 28/12) : « windows » ouvre l'admin comme là-bas.
  // Ici le programme du PC n'existe pas : la fenêtre du câble montre l'attente, puis l'aide de la première fois.
  { groupe: 'Stock', titre: 'Installer une tablette avec le câble : le PC n’est pas encore prêt', page: '#stock/tablettes', tailles: ['pc'], windows: true, donnees: () => donnees(),
    faire: async (p) => { await toucher('#btn-installer-pc')(p); await p.clock.runFor(13000); await p.waitForSelector('.installer-pc-aide:not([hidden])', { timeout: 5000 }); } },
  { groupe: 'Stock', titre: 'Installer une tablette par QR : le formulaire', page: '#stock/tablettes', tailles: ['pc'], windows: true, donnees: () => donnees(), faire: toucher('#btn-installer-qr') },
  { groupe: 'Stock', titre: 'Installer une tablette par QR : le QR code', page: '#stock/tablettes', tailles: ['pc'], windows: true, plein: true,
    donnees: () => donnees({ fonctions: { jetonInstallation: QR_INSTALLATION } }), faire: async (p) => {
      await toucher('#btn-installer-qr')(p);
      await p.fill('#f-installer [name="wifi"]', 'Livebox-Atelier');
      await p.fill('#f-installer [name="motDePasse"]', 'mot-de-passe-factice');
      await p.click('#f-installer button[type="submit"]');
      await p.waitForSelector('#installer-qr-image svg', { timeout: 5000 });
      await pause(p);
    } },
  { groupe: 'Stock', titre: 'Installer une tablette par QR : fonction pas encore publiée', page: '#stock/tablettes', tailles: ['pc'], windows: true,
    donnees: () => donnees({ fonctions: { jetonInstallation: { erreur: 'not-found', code: 'functions/not-found' } } }), faire: toucher('#btn-installer-qr', '#f-installer button[type="submit"]') },
  { groupe: 'Stock', titre: 'Tablette installée par QR, hors critères et SIM à code PIN', page: '#tablette/T-013', tailles: ['pc', 'tel'], plein: true, donnees: () => donnees() },
  { groupe: 'Stock', titre: 'Tablette d’essai installée par QR', page: '#tablette/E-001', tailles: ['pc'], plein: true, donnees: () => donnees() },
  { groupe: 'Stock', titre: 'Stock : cartes SIM', page: '#stock/sim', tailles: ['pc', 'tel'], plein: true, donnees: () => donnees() },
  { groupe: 'Stock', titre: 'Carte SIM de Mamie : forfait Sosh mensuel qui repart le 13 (fiche d’avant le 08/12)', page: '#sim/S1', tailles: ['pc', 'tel'], plein: true, donnees: () => donnees() },
  // Au téléphone, « La ligne » est repliée (25/12) : ouverte d'abord. Le prix se modifie dans la fenêtre « Modifier ».
  { groupe: 'Stock', titre: 'Carte SIM de Mamie : « Modifier le forfait » (forfait, prix, fin du Go)', page: '#sim/S1', tailles: ['pc', 'tel'], note: 'Ligne active (Tanguy 29/12) : numéro, opérateur et renouvellement ne se modifient plus.', donnees: () => donnees(), faire: async (p) => {
    await toucher('#dsi-corps [data-modifier-forfait]')(p);
    await p.locator('dialog[open]').last().waitFor({ timeout: 5000 });
    await p.waitForTimeout(400);
  } },
  { groupe: 'Stock', titre: 'Carte SIM Sosh : internet coupé quand le Go est épuisé', page: '#sim/S9', tailles: ['pc', 'tel'], plein: true, note: 'Forfait mensuel qui repart tout seul (08/12) ; identifiant client = adresse qui a reçu le mail.', donnees: () => donnees() },
  { groupe: 'Stock', titre: 'Ancien pass Lyca rechargé à la main : à recharger demain, carte bancaire qui expire', page: '#sim/S4', tailles: ['pc'], plein: true, donnees: () => donnees() },
  { groupe: 'Stock', titre: 'Carte SIM : promo qui finit dans 12 jours, renouvellement automatique', page: '#sim/S3', tailles: ['pc'], plein: true, donnees: () => donnees() },
  { groupe: 'Stock', titre: 'Carte SIM suspendue', page: '#sim/S5', tailles: ['pc'], plein: true, donnees: () => donnees() },
  { groupe: 'Stock', titre: 'Carte SIM en stock, à activer', page: '#sim/S6', tailles: ['pc'], plein: true, donnees: () => donnees() },
  { groupe: 'Stock', titre: 'Carte SIM active reliée à aucune tablette, sans achat', page: '#sim/S8', tailles: ['pc'], plein: true, donnees: () => donnees() },
  { groupe: 'Stock', titre: 'Nouvelle carte SIM', page: '#sim/nouvelle', tailles: ['pc'], plein: true, donnees: () => donnees() },
  { groupe: 'Stock', titre: 'Article : entrées et sorties', page: '#accessoire/X1', tailles: ['pc', 'tel'], donnees: () => donnees() },
  { groupe: 'Stock', titre: 'Inventaire : compter', page: '#inventaire/comptage', tailles: ['pc', 'tel'], donnees: () => donnees() },
  { groupe: 'Stock', titre: 'Inventaire : ceux déjà faits', page: '#inventaire', tailles: ['tel'], donnees: () => donnees({ donnees: { ...gestionDonnees({}), inventaires: [{ id: 'inv-1', le: il(20), valeur: 84320, ecarts: 2, sansPrix: 1, articles: [], tablettes: [], sims: [], clients: { nombre: 1, valeur: 9900 } }] } }) },
  { groupe: 'Stock', titre: 'Stock : emballage', page: '#stock/emballage', tailles: ['pc', 'tel'], donnees: () => donnees() },
  { groupe: 'Stock', titre: 'Stock : accessoires', page: '#stock/accessoires', tailles: ['pc'], plein: true, donnees: () => donnees() },
  { groupe: 'Stock', titre: 'Article qui ne part jamais dans un colis', page: '#accessoire/X7', tailles: ['pc', 'tel'], donnees: () => articleJamais() },
  { groupe: 'Stock', titre: 'Article : modifier', page: '#accessoire/X1', tailles: ['pc', 'tel'], donnees: () => donnees(), faire: toucher('.gf-boutons button:has-text("Modifier")') },
  { groupe: 'Stock', titre: 'Article : cassé ou perdu', page: '#accessoire/X1', tailles: ['pc', 'tel'], donnees: () => donnees(), faire: toucher('button:has-text("Cassé ou perdu")') },
  { groupe: 'Stock', titre: 'Entrées et sorties : 1 500 lignes', page: '#accessoire/X1/mouvements', tailles: ['pc', 'tel'], donnees: () => tresRempli() },
  { groupe: 'Stock', titre: 'Entrées et sorties : recherche', page: '#accessoire/X1/mouvements', tailles: ['pc', 'tel'], donnees: () => tresRempli(), faire: async (p) => { await p.fill('.mv-recherche', 'casse'); } },
  { groupe: 'Stock', titre: 'Entrées et sorties : trois lignes', page: '#accessoire/X1/mouvements', tailles: ['tel'], donnees: () => donnees() },
  { groupe: 'Stock', titre: 'Stock : bureau', page: '#stock/bureau', tailles: ['pc', 'tel'], donnees: () => bureau() },
  { groupe: 'Stock', titre: 'Bureau : modifier', page: '#accessoire/B1', tailles: ['tel'], donnees: () => bureau(), faire: toucher('.gf-boutons button:has-text("Modifier")') },
  { groupe: 'Stock', titre: 'Bureau : devient un accessoire', page: '#accessoire/B1', tailles: ['tel'], donnees: () => bureau(), faire: async (p) => { await p.click('.gf-boutons button:has-text("Modifier")'); await p.selectOption('select[aria-label="Catégorie"]', 'tablette'); await p.selectOption('select[aria-label="Dans les colis"]', 'option'); } },
  { groupe: 'Stock', titre: 'Entrées et sorties : un mois ouvert', page: '#accessoire/X1/mouvements', tailles: ['pc', 'tel'], donnees: () => tresRempli(), faire: async (p) => { await p.click('button.mv-mois >> nth=1'); } },
  { groupe: 'Stock', titre: 'Bureau : une souris', page: '#accessoire/B1', tailles: ['pc', 'tel'], donnees: () => bureau() },
  { groupe: 'Stock', titre: 'Un accessoire', page: '#accessoire/X2', tailles: ['pc'], plein: true, donnees: () => donnees() },
  // Page « Services » (Tanguy, 21/12) : prix, limite, échéance ; un service à renouveler à la main dans 12 jours.
  { groupe: 'Stock', titre: 'Services : une fiche et ses dépenses', page: '#service/postmark', tailles: ['pc', 'tel'], plein: true, donnees: () => donnees() },
  { groupe: 'Stock', titre: 'Services : une fiche sans dépense', page: '#service/anthropic', tailles: ['tel'], plein: true, donnees: () => { const g = gestionDonnees({}); g.depenses = g.depenses.filter((x) => x.serviceLie !== 'anthropic'); g.services = g.services.map((x) => (x.id === 'anthropic' ? { ...x, etatDepense: 'manque' } : x)); return donnees({ donnees: g }); } },
  { groupe: 'Stock', titre: 'Accessoire gratuit, sans facture', page: '#accessoire/X3', tailles: ['pc', 'tel'], plein: true, donnees: () => donnees() },
  { groupe: 'Stock', titre: 'Services : la liste', page: '#services', tailles: ['pc', 'tel'], plein: true, donnees: () => donnees() },
  { groupe: 'Stock', titre: 'Services : crédits presque finis', page: '#services', tailles: ['pc', 'tel'], plein: true, donnees: () => { const g = gestionDonnees({}); g.services = g.services.map((x) => (CREDITS[x.id] ? { ...x, credit: CREDITS[x.id](true) } : x)); return donnees({ donnees: g }); } },
  { groupe: 'Stock', titre: 'Services : les SMS restants', page: '#service/ovh-sms', tailles: ['pc', 'tel'], donnees: () => donnees() },
  { groupe: 'Stock', titre: 'Services : le crédit Claude', page: '#service/anthropic', tailles: ['pc', 'tel'], donnees: () => donnees() },
  { groupe: 'Stock', titre: 'Un service à renouveler dans 12 jours', page: '#service/ovh-domaine', tailles: ['pc', 'tel'], plein: true, donnees: () => donnees() },
  { groupe: 'Stock', titre: 'Nouveau service', page: '#service/nouveau', tailles: ['pc'], donnees: () => donnees() },
  { groupe: 'Stock', titre: 'Stock : achats', page: '#stock/achats', tailles: ['pc'], plein: true, donnees: () => donnees() },

  // Statistiques du site (Tanguy, 17/11) : visiteurs vs commandes, où ils s'arrêtent, d'où ils viennent.
  { groupe: 'Statistiques', titre: 'Statistiques : 30 jours, tunnel et provenance', page: '#statistiques', tailles: ['pc', 'tel'], plein: true, donnees: () => donnees() },
  { groupe: 'Statistiques', titre: 'Statistiques : choisir 7 jours', page: '#statistiques', tailles: ['tel'], donnees: () => donnees(), faire: toucher('#stats-periode [data-jours="7"]') },
  { groupe: 'Statistiques', titre: 'Statistiques : aucune visite encore', page: '#statistiques', tailles: ['pc'], donnees: () => donnees({ vide: true }) },
  { groupe: 'Statistiques', titre: 'Statistiques : le serveur ne répond pas', page: '#statistiques', tailles: ['pc'], donnees: () => donnees({ fonctions: { gestionStatistiques: { erreur: 'Le serveur ne répond pas' } } }) },
  { groupe: 'Comptabilité', titre: 'Bilan', page: '#compta/bilan', tailles: ['pc', 'tel'], plein: true, donnees: () => donnees() },
  { groupe: 'Comptabilité', titre: 'Factures', page: '#compta/factures', tailles: ['pc'], plein: true, donnees: () => donnees() },
  { groupe: 'Comptabilité', titre: 'Dépenses', page: '#compta/depenses', tailles: ['pc'], plein: true, donnees: () => donnees() },
  { groupe: 'Comptabilité', titre: 'Dépenses : « + Ajouter »', page: '#compta/depenses', tailles: ['pc', 'tel'], donnees: () => donnees(), faire: toucher('[data-onglet="depenses"] button:has-text("+ Ajouter")') },
  { groupe: 'Comptabilité', titre: 'Dépenses : « + Ajouter » > « Des factures »', page: '#compta/depenses', tailles: ['pc'], donnees: () => donnees(), faire: async (p) => {
    await p.locator('[data-onglet="depenses"] button', { hasText: '+ Ajouter' }).click();
    // Au doigt, le choix des fichiers s'ouvre tout de suite ; le cadre à glisser n'existe qu'à l'ordinateur.
    if (p.viewportSize().width <= 860) { await Promise.all([p.waitForEvent('filechooser', { timeout: 5000 }), p.locator('#btn-factures').click()]); return; }
    await p.locator('#btn-factures').click();
    await p.locator('#depot-factures').waitFor({ state: 'visible', timeout: 5000 });
    await p.waitForTimeout(500);
  } },
  // Factures glissées dans l'admin (Tanguy, 24/12) : le commentaire, la lecture en cours, puis chaque résultat.
  { groupe: 'Comptabilité', titre: 'Dépenses : factures glissées, un commentaire avant de ranger', page: '#compta/depenses', tailles: ['pc', 'tel'], donnees: () => donnees(), faire: async (p) => {
    await deposerFactures(p, ['facture-cdiscount-1.pdf', 'facture-cdiscount-2.pdf', 'facture-colle.pdf']);
    await p.locator('.df-ligne input').nth(2).fill('Colle pour les supports, payée avec ma carte perso');
    await p.waitForTimeout(500);
  } },
  { groupe: 'Comptabilité', titre: 'Dépenses : factures glissées, où chacune est rangée', page: '#compta/depenses', tailles: ['pc', 'tel'], donnees: () => donnees({ fonctions: { gestionLireFacture: FACTURES_DEPOSEES } }), faire: async (p) => {
    await deposerFactures(p, Object.keys(FACTURES_DEPOSEES.__parNom).filter((n) => !['facture-lente.pdf', 'fenetres.pdf'].includes(n)));
    await rangerDeposees(p);
    await p.waitForFunction(() => document.querySelectorAll('.df-ligne .df-etat .badge').length === 5, null, { timeout: 5000 });
    await p.waitForTimeout(500);
  } },
  { groupe: 'Comptabilité', titre: 'Dépenses : factures glissées, lecture en cours', page: '#compta/depenses', tailles: ['pc', 'tel'], donnees: () => donnees({ fonctions: { gestionLireFacture: FACTURES_DEPOSEES } }), faire: async (p) => {
    await deposerFactures(p, ['facture-cdiscount-1.pdf', 'facture-lente.pdf', 'facture-lente.pdf']);
    await rangerDeposees(p);
    await p.waitForSelector('.df-roue', { timeout: 5000 });
    await p.waitForTimeout(500);
  } },
  { groupe: 'Comptabilité', titre: 'Dépenses : ce qui revient chaque mois, facture du mois reçue ou pas', page: '#compta/depenses', tailles: ['pc', 'tel'], plein: true, donnees: () => donnees(), faire: toucher('#filtres-depenses button:has-text("Chaque mois")') },
  { groupe: 'Comptabilité', titre: 'Ajouter une dépense déjà enregistrée : « Déjà enregistrée ? »', page: '#nouveau/depense', tailles: ['pc', 'tel'], donnees: () => donnees(), faire: async (p) => {
    const f = p.locator('#f-depense');
    await f.locator('[name="fournisseur"]').fill('Postmark');
    await f.locator('[name="libelle"]').fill('Envoi des e-mails');
    await f.locator('[name="numero"]').fill('INV-20481');
    await f.locator('[name="montant"]').fill('13,90');
    await f.locator('button[type="submit"]').click();
    await p.waitForSelector('.dialog-back:not(.closing)', { timeout: 5000 });
    await pause(p, 700);
  } },
  { groupe: 'Comptabilité', titre: 'Une dépense (achat de tablettes, facture attendue)', page: '#depense/D-A2', tailles: ['pc'], plein: true, donnees: () => donnees() },
  // Vérifie aussi que le bouton ouvre bien le choix du fichier (Tanguy, 29/10 : « je ne peux pas ajouter une facture »).
  { groupe: 'Comptabilité', titre: 'Achat : « Ajouter la facture » ouvre le choix du fichier', page: '#depense/D-A2', tailles: ['pc', 'tel'], donnees: () => donnees(), faire: async (p) => {
    const [choix] = await Promise.all([p.waitForEvent('filechooser', { timeout: 4000 }), p.click('#dd-ajouter-facture')]);
    if (!choix.isMultiple()) throw new Error('le choix du fichier devrait accepter plusieurs fichiers');
  } },
  // Facture choisie : le crayon tourne et « Envoi du fichier… » s'affiche tant que le serveur n'a pas répondu (Tanguy, 30/10).
  { groupe: 'Comptabilité', titre: 'Achat : facture choisie, envoi en cours', page: '#depense/D-A2', tailles: ['pc'], donnees: () => donnees(), faire: async (p) => {
    await p.evaluate(() => { window.__fonctionsBloquees = true; });
    const [choix] = await Promise.all([p.waitForEvent('filechooser', { timeout: 4000 }), p.click('#dd-ajouter-facture')]);
    await choix.setFiles({ name: 'facture-cdiscount.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 facture') });
    await p.waitForTimeout(900);
  } },
  { groupe: 'Comptabilité', titre: 'Achat : facture ajoutée', page: '#depense/D-A2', tailles: ['pc'], donnees: () => donnees({ fonctions: { gestionPiece: { ok: true } } }), faire: async (p) => {
    const [choix] = await Promise.all([p.waitForEvent('filechooser', { timeout: 4000 }), p.click('#dd-ajouter-facture')]);
    await choix.setFiles({ name: 'facture-cdiscount.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 facture') });
    await p.waitForSelector('.bulle-annonce.visible', { timeout: 5000 });
    await p.waitForTimeout(500); // la fenêtre « Envoi… » finit de se fermer
  } },
  { groupe: 'Comptabilité', titre: 'Une dépense reçue par e-mail, à vérifier', page: '#depense/D-M1', tailles: ['pc'], plein: true, donnees: () => donnees() },
  { groupe: 'Comptabilité', titre: 'Achat lu par e-mail : « Ce n\'est pas la facture »', page: '#depense/D-S5', tailles: ['pc', 'tel'], plein: true, donnees: () => donnees() },
  { groupe: 'Comptabilité', titre: 'Achat : « Ce n\'est pas la facture » touché', page: '#depense/D-S5', tailles: ['pc'], donnees: () => donnees({ fonctions: { gestionDepense: { ok: true } } }), faire: async (p) => {
    // Fiche en gros (29/12) : « Ce n'est pas la facture » est dans les trois points de la dépense.
    await p.click('#dd-corps .menu-points-bouton');
    await p.locator('.menu-points-item', { hasText: 'Ce n\'est pas la facture' }).first().click({ timeout: 5000 });
    // Lot 7 admin (ad02) : une question avant l'action ; on répond « Ce n'est pas la facture ».
    // Fenêtre arrivée et posée (fin de son entrée) avant de répondre : sous WebKit (iPhone SE), un toucher pendant
    // l'entrée ne la fermait pas.
    const oui = p.locator('.dialog-back:not(.closing) .dialog-buttons button', { hasText: 'Ce n\'est pas la facture' }).last();
    await oui.waitFor({ state: 'visible', timeout: 5000 });
    await p.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running'), null, { timeout: 5000 }).catch(() => {});
    await oui.click({ timeout: 5000 });
    // La fenêtre s'efface avant l'annonce : plus lent sous WebKit (iPhone SE).
    await p.waitForSelector('.bulle-annonce.visible', { timeout: 10000 });
  } },
  { groupe: 'Comptabilité', titre: 'Achat : facture d\'un autre montant que la commande, à vérifier', page: '#depense/D-S6', tailles: ['pc'], plein: true, donnees: () => donnees() },
  { groupe: 'Comptabilité', titre: 'Impôts et TVA', page: '#compta/impots', tailles: ['pc'], plein: true, donnees: () => donnees() },
  { groupe: 'Comptabilité', titre: 'Rentabilité', page: '#compta/rentabilite', tailles: ['pc'], plein: true, donnees: () => donnees() },
  { groupe: 'Comptabilité', titre: 'Registres', page: '#compta/registres', tailles: ['pc'], plein: true, donnees: () => donnees() },
  { groupe: 'Comptabilité', titre: 'Ajouter une dépense', page: '#nouveau/depense', tailles: ['pc', 'tel'], plein: true, donnees: () => donnees() },
  { groupe: 'Comptabilité', titre: 'Ajouter un achat de tablettes', page: '#nouveau/achat', tailles: ['pc'], plein: true, donnees: () => donnees() },

  { groupe: 'Validation', titre: 'Écrans : où j\'en suis, partie par partie', page: '#validation/ecrans', tailles: ['pc', 'tel'], plein: true, donnees: () => donnees() },
  { groupe: 'Validation', titre: 'Écrans : les parcours de la tablette', page: '#validation/ecrans/tablette', tailles: ['pc'], plein: true, donnees: () => donnees() },
  { groupe: 'Validation', titre: 'Écrans : un parcours (validé, changé, à revoir)', page: '#validation/ecrans/tablette/1', tailles: ['pc', 'tel'], plein: true, donnees: () => donnees() },
  { groupe: 'Validation', titre: 'Écrans : « À revoir » touché, commentaire à écrire', page: '#validation/ecrans/tablette/0', tailles: ['pc'], plein: true, donnees: () => donnees(), faire: toucher('#v-xt2 .v-non') },
  { groupe: 'Validation', titre: 'Écrans : passer en revue en grand', page: '#validation/ecrans/famille/0', tailles: ['pc', 'tel'], donnees: () => donnees(), faire: toucher('text=Passer en revue en grand') },
  { groupe: 'Validation', titre: 'Écrans : tous les écrans à revoir', page: '#validation/ecrans/etat/revoir', tailles: ['pc'], plein: true, donnees: () => donnees() },
  { groupe: 'Validation', titre: 'Écrans : captures pas encore publiées', page: '#validation/ecrans', tailles: ['pc'], validation: false, donnees: () => donnees() },
  { groupe: 'Validation', titre: 'Parcours : la liste', page: '#validation/parcours', tailles: ['pc', 'tel'], plein: true, donnees: () => donnees() },
  { groupe: 'Validation', titre: 'Parcours : la commande, étape par étape', page: '#validation/parcours/commande', tailles: ['pc', 'tel'], plein: true, donnees: () => donnees() },
  { groupe: 'Validation', titre: 'Parcours : un e-mail ouvert depuis une étape', page: '#validation/parcours/commande', tailles: ['pc'], donnees: () => donnees(), faire: toucher('.v-mail') },
  { groupe: 'Validation', titre: 'Dépenses : coût par famille et pistes', page: '#validation/depenses', tailles: ['pc', 'tel'], plein: true, donnees: () => donnees() },
  { groupe: 'Validation', titre: 'Dépenses : calcul avec la TVA (au-delà du seuil)', page: '#validation/depenses', tailles: ['pc', 'tel'], donnees: () => donnees(), faire: toucher('.v-tva') },
  { groupe: 'Validation', titre: 'Gestes humains : comment chacun est vérifié', page: '#validation/gestes', tailles: ['pc'], plein: true, donnees: () => donnees() },

  // Question à l'aide du guide « Que faire si… » (#aide, fonction iaAdmin) : vide, en attente, réponse avec liens,
  // plus de questions aujourd'hui, serveur en panne. Les 6 cas du guide restent dessous dans tous les cas.
  { groupe: 'Que faire si…', titre: 'Aide : question vide', page: '#aide', tailles: ['pc', 'tel'], donnees: () => donnees() },
  { groupe: 'Que faire si…', titre: 'Aide : question posée, réponse en attente', page: '#aide', tailles: ['pc', 'tel'], donnees: () => donnees(),
    faire: demanderAide({ bloque: true }) },
  { groupe: 'Que faire si…', titre: 'Aide : réponse en étapes, avec les liens vers l’admin', page: '#aide', tailles: ['pc', 'tel'], plein: true,
    donnees: () => donnees({ fonctions: { iaAdmin: REPONSE_AIDE } }), faire: demanderAide() },
  { groupe: 'Que faire si…', titre: 'Aide : question toute prête, réponse courte sur l’état', page: '#aide', tailles: ['pc', 'tel'],
    donnees: () => donnees({ fonctions: { iaAdmin: REPONSE_ETAT } }), faire: async (p) => { if (await p.locator('#aide-ia-idees').count()) { await p.click('#aide-ia-idees button >> nth=0'); await pause(p, 900); } } },
  { groupe: 'Que faire si…', titre: 'Aide : deuxième question de la conversation', page: '#aide', tailles: ['pc', 'tel'],
    donnees: () => donnees({ fonctions: { iaAdmin: REPONSE_ETAT } }), faire: conversationAide() },
  { groupe: 'Que faire si…', titre: 'Aide : plus de questions aujourd’hui', page: '#aide', tailles: ['pc', 'tel'],
    donnees: () => donnees({ fonctions: { iaAdmin: { ok: false, raison: 'quota', reponse: 'L’aide a assez répondu pour aujourd’hui. Les 6 cas du guide, juste en dessous, donnent les étapes et les bons écrans.' } } }),
    faire: demanderAide() },
  { groupe: 'Que faire si…', titre: 'Aide : serveur en panne', page: '#aide', tailles: ['pc', 'tel'],
    donnees: () => donnees({ fonctions: { iaAdmin: { erreur: 'internal', code: 'functions/internal' } } }), faire: demanderAide() },

  { groupe: 'Outils', titre: 'Tâches automatiques : argent, une coupée', page: '#outils/automatique', tailles: ['pc', 'tel'], plein: true, donnees: () => donnees() },
  { groupe: 'Outils', titre: 'Tâches automatiques : messages', page: '#outils/automatique', tailles: ['pc', 'tel'], plein: true, donnees: () => donnees(), faire: toucher('.ta-partie:nth-child(2)') },
  { groupe: 'Outils', titre: 'Tâches automatiques : sécurité, colis en erreur', page: '#outils/automatique', tailles: ['pc', 'tel'], plein: true, donnees: () => donnees({ donnees: { ...gestionDonnees(), taches: tachesAuto({ alarme: true }) } }) },
  { groupe: 'Outils', titre: 'Tâches automatiques : en couper une', page: '#outils/automatique', tailles: ['pc', 'tel'], donnees: () => donnees(), faire: toucher('[data-tache="depenses"] .ta-inter') },
  { groupe: 'Outils', titre: 'Tâches automatiques : en rallumer une', page: '#outils/automatique', tailles: ['pc', 'tel'], donnees: () => donnees(), faire: toucher('[data-tache="factures"] .ta-inter') },
  { groupe: 'Outils', titre: 'Tâches automatiques : rallumer les prélèvements, montants montrés avant', page: '#outils/automatique', tailles: ['pc', 'tel'],
    donnees: () => donnees({ donnees: { ...gestionDonnees(), taches: tachesAuto({ coupees: ['materiel'] }) }, fonctions: { gestionTache: { ok: true, demain: true, lignes: [{ nom: 'Mme Martin', montant: 14000 }, { nom: 'M. Petit', montant: 4500 }] } } }),
    faire: toucher('[data-tache="materiel"] .ta-inter') },
  { groupe: 'Outils', titre: 'Tâches automatiques : toucher une ligne', page: '#outils/automatique', tailles: ['pc', 'tel'], donnees: () => donnees(), faire: toucher('[data-tache="depenses"] .ta-nom') },
  { groupe: 'Outils', titre: 'Outils : personnes de l\u2019admin', page: '#outils/personnes', tailles: ['pc', 'tel'], plein: true, donnees: () => donnees() },
  { groupe: 'Outils', titre: 'Outils : ajouter une personne', page: '#outils/personnes', tailles: ['pc', 'tel'], donnees: () => donnees(), faire: toucher('#btn-ajouter-personne') },
  { groupe: 'Outils', titre: 'Outils : modifier les accès d\u2019une personne', page: '#outils/personnes', tailles: ['pc'], donnees: () => donnees(), faire: async (p) => {
    await p.locator('#personnes-liste li').nth(1).locator('.menu-points-bouton').click();
    await p.locator('.menu-points-item:visible', { hasText: 'Modifier ses accès' }).first().click();
    await pause(p);
  } },
  // « Stocks et envois » de Papote Admin (23/12) : recevoir et envoyer un colis au téléphone (web/js/colis.js).
  { groupe: 'Colis', titre: 'Colis : les deux boutons', page: '#colis', tailles: ['pc', 'tel'], donnees: () => colisDuJour() },
  // Tablettes en cours d'installation (28/12) : « Reprendre » sur un PC Windows seulement.
  { groupe: 'Colis', titre: 'Installations : une en cours, une arrêtée, sur le PC', page: '#colis', tailles: ['pc'], windows: true, plein: true, donnees: () => installationsEnCours() },
  { groupe: 'Colis', titre: 'Installations : les mêmes, au téléphone', page: '#colis', tailles: ['tel'], plein: true, donnees: () => installationsEnCours() },
  { groupe: 'Colis', titre: 'Colis reçu : quelles commandes', page: '#colis/recu', tailles: ['tel'], donnees: () => colisDuJour(), async faire(p) {
    await p.locator('.colis-ligne label', { hasText: 'n° 4471' }).click();
    await p.locator('.colis-ligne label', { hasText: 'n° 4472' }).click();
    await p.locator('.colis-ligne label', { hasText: 'n° 902-118' }).click();
    await pause(p);
  } },
  { groupe: 'Colis', titre: 'Colis reçu : papier lu en photo', page: '#colis/recu', tailles: ['tel'], donnees: () => colisDuJour(), async faire(p) {
    await p.evaluate(() => { const D = window.__donnees; D.fonctions = { ...(D.fonctions || {}), gestionLireFacture: { numeros: ['4471', '4472'], expediteur: 'Cdiscount' } }; });
    await p.locator('#page-colis input[type=file]').setInputFiles({ name: 'papier.png', mimeType: 'image/png', buffer: Buffer.from('iVBORw0KGgo=', 'base64') });
    await p.locator('.colis-lecture').waitFor();
    await pause(p);
  } },
  { groupe: 'Colis', titre: 'Problème : quelle commande', page: '#colis/probleme', tailles: ['tel'], donnees: () => colisDuJour() },
  { groupe: 'Colis', titre: 'Problème : pas arrivé ou abîmé', page: '#colis/probleme/D-C3', tailles: ['tel'], donnees: () => colisDuJour(), faire: toucher('.colis-compte button >> nth=1', '.colis-compte button >> nth=7') },
  { groupe: 'Colis', titre: 'Problème : signalé, message pour le vendeur', page: '#colis/probleme/D-C1', tailles: ['tel'], donnees: () => colisDuJour(false, true) },
  { groupe: 'Colis', titre: 'Problème : rappelé à l’accueil des colis', page: '#colis', tailles: ['tel'], donnees: () => colisDuJour(false, true) },
  { groupe: 'Colis', titre: 'Commande toujours pas reçue : dans « À faire »', page: '#accueil', tailles: ['pc'], donnees: () => colisEnRetard() },
  { groupe: 'Colis', titre: 'Commande toujours pas reçue : au téléphone', page: '#colis', tailles: ['tel'], plein: true, donnees: () => colisEnRetard() },
  { groupe: 'Colis', titre: 'Commande toujours pas reçue : les trois réponses', page: '#colis', tailles: ['tel'], donnees: () => colisEnRetard(), faire: toucher('li.ligne-tache:visible a:has-text("toujours pas reçue")') },
  { groupe: 'Colis', titre: 'Commande toujours pas reçue : attendre encore', page: '#colis', tailles: ['tel'], donnees: () => colisEnRetard(), async faire(p) {
    await toucher('li.ligne-tache:visible a:has-text("toujours pas reçue")', '.dialog button:has-text("Attendre")')(p);
    await p.locator('.dialog-suivi.bien').waitFor();
  } },
  { groupe: 'Colis', titre: 'Commande toujours pas reçue : pas arrivé', page: '#colis/probleme/D-C3/pas-arrive', tailles: ['tel'], donnees: () => colisEnRetard() },
  { groupe: 'Colis', titre: 'Colis reçu : commande à joindre', page: '#colis/commande', tailles: ['tel'], donnees: () => colisDuJour() },
  { groupe: 'Colis', titre: 'Colis reçu : numéros à écrire', page: '#colis/boites/T-020,T-021,T-022,T-023,T-024', tailles: ['tel'], donnees: () => colisDuJour(true) },
  { groupe: 'Colis', titre: 'Colis envoyé : quelle famille', page: '#colis/envoi', tailles: ['tel'], donnees: () => colisDuJour() },
  { groupe: 'Colis', titre: 'Colis envoyé : quelle tablette', page: '#colis/envoi/CMD-CD34', tailles: ['tel'], donnees: () => colisDuJour() },
  { groupe: 'Connexion', titre: 'Accès « Stocks et envois » seulement', page: '#accueil', tailles: ['pc', 'tel'], donnees: () => ({ ...donnees(), user: LEA }) },
  { groupe: 'Connexion', titre: 'Accès « Comptabilité » seulement', page: '#accueil', tailles: ['pc'], donnees: () => ({ ...donnees(), user: MARC }) },
  { groupe: 'Connexion', titre: 'Accès « Comptabilité » : adresse de Réglages tapée', page: '#outils/automatique', tailles: ['pc'], donnees: () => ({ ...donnees(), user: MARC }) },
  { groupe: 'Outils', titre: 'Outils : expédition', page: '#outils/expedition', tailles: ['pc'], plein: true, donnees: () => donnees() },
  { groupe: 'Outils', titre: 'Outils : calculs', page: '#outils/calculs', tailles: ['pc'], plein: true, donnees: () => donnees() },
  { groupe: 'Outils', titre: 'Outils : maintenance', page: '#outils/maintenance', tailles: ['pc'], plein: true, donnees: () => donnees() },
  // Guide « Que faire si… » (#aide) : les 6 cas repliés, puis tous ouverts (chaque bouton y est touché).
  { groupe: 'Outils', titre: 'Que faire si… : les 6 cas', page: '#aide', tailles: ['pc', 'tel'], plein: true, donnees: () => donnees() },
  { groupe: 'Outils', titre: 'Que faire si… : un cas ouvert (tablette perdue)', page: '#aide', tailles: ['tel'], plein: true, donnees: () => donnees(), faire: toucher('.aide-cas summary') },
  { groupe: 'Outils', titre: 'Que faire si… : toutes les étapes', page: '#aide', tailles: ['pc', 'tel'], plein: true, donnees: () => donnees(),
    faire: async (p) => { await p.evaluate(() => document.querySelectorAll('.aide-cas').forEach((d) => { d.open = true; })); await pause(p, 300); } },
];

// Chrome sur un PC Windows, pour les scènes « windows ».
const WINDOWS = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36';

// Ouvre l'écran d'une scène dans un nouveau navigateur (fausses données, faux Firebase, internet coupé).
async function ouvrir(browser, base, scene, taille) {
  const ctx = await browser.newContext({
    viewport: { width: taille.width, height: taille.height }, deviceScaleFactor: taille.mobile ? 2 : 1, isMobile: taille.mobile, hasTouch: taille.mobile,
    locale: 'fr-FR', timezoneId: 'Europe/Paris', serviceWorkers: 'block',
    ...(scene.windows ? { userAgent: WINDOWS } : {}),
  });
  const page = await ctx.newPage();
  page.setDefaultTimeout(8000);
  page.setDefaultNavigationTimeout(30000); // ouverture de la page : un PC plus lent que la CI (Tanguy, 2/11)
  const erreurs = [];
  page.on('pageerror', (e) => erreurs.push(String(e.message || e)));
  if (process.env.CONSOLE) page.on('console', (m) => { if (m.type() === 'error') console.log('CONSOLE', m.text(), m.location().url, m.location().lineNumber); });
  await page.clock.install({ time: new Date(MAINTENANT) });
  const donneesScene = scene.donnees();
  if (scene.validation === false) delete donneesScene.docs['validation/captures']; // captures pas encore publiées
  await page.addInitScript(poserDonnees, donneesScene);
  await page.route('https://www.gstatic.com/firebasejs/**', (r) => r.fulfill({
    contentType: 'text/javascript', headers: { 'Access-Control-Allow-Origin': '*' },
    body: r.request().url().endsWith('/faux-sdk.js') ? SDK : "export * from 'https://www.gstatic.com/firebasejs/faux-sdk.js';",
  }));
  await page.route(/^https?:\/\/(?!127\.0\.0\.1|fonts\.googleapis\.com|fonts\.gstatic\.com|www\.gstatic\.com\/firebasejs)/, (r) => r.abort());
  await validation(page, scene.validation !== false);
  try {
    await page.goto(`${base}/admin.html${scene.page}`);
    await page.waitForTimeout(2000);
    if (scene.faire) await scene.faire(page);
  } catch (e) {
    erreurs.push('Scène : ' + e.message.split('\n')[0]);
  }
  return { ctx, page, erreurs };
}

async function capturer({ browser, base, dossierImages, progression }) {
  const travaux = [];
  let n = 0;
  for (const scene of SCENES.filter((s) => !process.env.SCENES || new RegExp(process.env.SCENES).test(s.titre))) {
    for (const t of scene.tailles) travaux.push({ scene, taille: TAILLES[t], n: ++n });
    if (!scene.windows) travaux.push({ scene, taille: TAILLES.etroit, n: n + 0.25 });
  }
  const n0 = travaux.length;
  const resultats = [];
  let faits = 0;
  async function ouvrier() {
    for (let job = travaux.shift(); job; job = travaux.shift()) {
      const { scene, taille, n } = job;
      const { ctx, page, erreurs } = await ouvrir(browser, base, scene, taille);
      if (taille.mobile) erreurs.push(...await miseEnPage(page));
      if (taille.verifier) {
        // Vérification seule : un résultat sans capture, affiché seulement s'il y a un souci.
        if (erreurs.length) resultats.push({ n, groupe: scene.groupe, titre: scene.titre, note: scene.note, taille: taille.nom, fichier: null, erreurs, scene: SCENES.indexOf(scene) });
        await ctx.close();
        progression(`admin ${++faits}/${n0}`);
        continue;
      }
      const fichier = `admin-${String(n).padStart(3, '0')}.jpg`;
      if (scene.plein) {
        const h = await page.evaluate(() => document.documentElement.scrollHeight).catch(() => taille.height);
        if (h > taille.height) { await page.setViewportSize({ width: taille.width, height: Math.min(h, taille.height * 4) }); await pause(page, 400); }
      }
      await page.screenshot({ path: `${dossierImages}/${fichier}`, type: 'jpeg', quality: 62 }).catch((e) => erreurs.push('Capture : ' + e.message.split('\n')[0]));
      resultats.push({ n, groupe: scene.groupe, titre: scene.titre, note: scene.note, taille: taille.nom, fichier, erreurs, scene: SCENES.indexOf(scene) });
      // Téléphone : clavier ouvert sur les champs de l'écran (clavier.js).
      if (taille.mobile) {
        await page.setViewportSize({ width: taille.width, height: taille.height });
        await page.evaluate(() => window.scrollTo(0, 0)).catch(() => {});
        const fc = `admin-${String(n).padStart(3, '0')}-clavier.jpg`;
        const { problemes, capture } = await clavier.verifier(page, taille, `${dossierImages}/${fc}`);
        if (capture) resultats.push({ n: n + 0.5, groupe: scene.groupe, titre: scene.titre, note: scene.note, taille: 'clavier ouvert', fichier: fc, erreurs: problemes, scene: SCENES.indexOf(scene) });
      }
      await ctx.close();
      progression(`admin ${++faits}/${n0}`);
    }
  }
  await Promise.all([ouvrier(), ouvrier(), ouvrier(), ouvrier()]);
  return resultats.sort((a, b) => a.n - b.n);
}

module.exports = { capturer, ouvrir, SCENES, TAILLES };
