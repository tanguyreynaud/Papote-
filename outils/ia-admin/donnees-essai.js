// Fausse base réaliste pour essayer l'assistant de l'admin (functions/ia-admin.js) : un vrai matin d'admin, avec
// tous les cas que Tanguy demande au téléphone. Les dates sont relatives à « maintenant ». Les données personnelles
// (e-mails, téléphones, adresses, noms complets, n° de série) sont là exprès : elles ne doivent jamais partir chez
// Anthropic (essai-emulateur.js le vérifie).
'use strict';

function donnees(maintenant) {
  const H = 3600e3;
  const J = 864e5;
  const d = (ms) => new Date(ms);
  const docs = {};
  const famille = (fid, nom, statut, extra = {}) => { docs[`families/${fid}`] = { name: nom, abonnement: { statut, stripeCustomerId: `cus_${fid}`, ...extra } }; };
  famille('f-jeanne', 'Mamie Jeanne', 'actif');
  famille('f-henri', 'Papi Henri', 'actif');
  famille('f-odette', 'Mamie Odette', 'resilie', { resiliationLe: d(maintenant - 12 * J) });
  famille('f-lucette', 'Mamie Lucette', 'offert');
  famille('f-suzanne', 'Mamie Suzanne', 'actif');
  famille('f-louis', 'Papi Louis', 'actif');
  famille('f-marcel', 'Papi Marcel', 'impaye', { graceJusqua: d(maintenant + 4 * J) });

  const tab = (id, o) => { docs[`stock/${id}`] = { ref: id, modele: 'Blackview Tab 60 Pro', numero: `BV60P-${id.slice(2)}9`, creeLe: d(maintenant - 60 * J), prixAchat: 16800, acheteeLe: d(maintenant - 60 * J), depense: 'D-A1', ...o }; };
  tab('T-001', { etat: 'chez-client', fid: 'f-jeanne', tabletUid: 'tab-jeanne', simId: 'S1', sim: '07 45 12 34 56', commande: 'CMD-GH78' });
  tab('T-002', { etat: 'en-stock' });
  tab('T-003', { etat: 'en-stock' });
  tab('T-004', { etat: 'envoyee', fid: 'f-suzanne', commande: 'CMD-EF56', simId: 'S2', sim: '07 45 98 76 54' });
  tab('T-005', { etat: 'envoyee', fid: 'f-louis', commande: 'CMD-RT22', simId: 'S3', sim: '06 98 76 54 32' });
  tab('T-006', { etat: 'chez-client', fid: 'f-henri', tabletUid: 'tab-henri', simId: 'S4', sim: '07 51 23 45 67', commande: 'CMD-IM90' });
  tab('T-007', { etat: 'chez-client', fid: 'f-odette', tabletUid: 'tab-odette', simId: 'S5', sim: '07 51 00 11 22', commande: 'CMD-RS45' });
  tab('T-008', { etat: 'chez-client', fid: 'f-lucette', tabletUid: 'tab-lucette', commande: 'CMD-OF01' });
  tab('T-009', { etat: 'chez-client', fid: 'f-marcel', tabletUid: 'tab-marcel', simId: 'S7', sim: '07 66 55 44 33', commande: 'CMD-MA11' });
  tab('T-010', { etat: 'a-reparer', notes: 'Écran fissuré au retour' });
  tab('T-011', { etat: 'revenue', batterie: { niveau: 64, le: d(maintenant - 2 * J) } });

  const membre = (fid, uid, o) => { docs[`families/${fid}/members/${uid}`] = { role: 'tablette', email: `${uid}@tablettes.mapapote.fr`, photoURL: 'https://exemple.invalid/p.jpg', ...o }; };
  membre('f-jeanne', 'tab-jeanne', { lastOnline: d(maintenant - 4 * 60e3), battery: { level: 78, charging: true }, sim: { dataCycleMo: 312, dataMoisMo: 340 } });
  membre('f-henri', 'tab-henri', { lastOnline: d(maintenant - 5 * H), battery: { level: 9, charging: false }, sim: { dataCycleMo: 870 } });
  membre('f-odette', 'tab-odette', { lastOnline: d(maintenant - 26 * H), battery: { level: 51, charging: false } });
  membre('f-lucette', 'tab-lucette', { lastOnline: d(maintenant - 12 * 60e3), battery: { level: 100, charging: true } });
  membre('f-marcel', 'tab-marcel', { lastOnline: d(maintenant - 30 * 60e3), battery: { level: 66, charging: true }, sim: { dataCycleMo: 120 } });
  // Proches, avec leurs vraies données : jamais lus par l'assistant.
  docs['families/f-jeanne/members/u-julie'] = { role: 'responsable', name: 'Julie Martin', telephone: '06 12 34 56 78', email: 'julie@exemple.fr' };

  const jour = (ms) => Number(new Date(ms).toLocaleDateString('fr-FR', { day: 'numeric', timeZone: 'Europe/Paris' }));
  const sim = (id, o) => { docs[`sims/${id}`] = { operateur: 'Sosh', prix: 299, go: 1, periode: 'mois', renouvellementAuto: true, finForfait: 'bloque', iccid: `89331500000000${id.slice(1).padStart(4, '0')}`, ...o }; };
  sim('S1', { statut: 'active', numero: '07 45 12 34 56', activation: d(maintenant - 26 * J), jourRenouvellement: jour(maintenant + 4 * J), tablette: 'T-001' });
  sim('S2', { statut: 'active', numero: '07 45 98 76 54', activation: d(maintenant - 6 * J), jourRenouvellement: jour(maintenant - 6 * J), tablette: 'T-004' });
  sim('S3', { statut: 'active', numero: '06 98 76 54 32', operateur: 'Bouygues', prix: 499, go: 5, activation: d(maintenant - 24 * J), jourRenouvellement: jour(maintenant + 6 * J), tablette: 'T-005' });
  sim('S4', { statut: 'active', numero: '07 51 23 45 67', activation: d(maintenant - 40 * J), jourRenouvellement: jour(maintenant + 15 * J), tablette: 'T-006', cb: 'Visa …4242', cbExp: new Date(maintenant + 40 * J).toISOString().slice(0, 7) });
  sim('S5', { statut: 'suspendue', numero: '07 51 00 11 22', tablette: 'T-007' });
  sim('S6', { statut: 'stock', activerAvant: d(maintenant + 20 * J) });
  sim('S7', { statut: 'active', numero: '07 66 55 44 33', activation: d(maintenant - 50 * J), jourRenouvellement: jour(maintenant + 10 * J), tablette: 'T-009' });
  sim('S8', { statut: 'resiliee', numero: '07 00 00 00 07', operateur: 'Lyca' });

  const cmd = (id, o) => { docs[`commandes/${id}`] = { code: id.replace('CMD-', 'PAPO-'), formule: 'sim', tablette: 'pretee', email: `${o.nom.split(' ')[0].toLowerCase()}@exemple.fr`, telephone: '06 11 22 33 44',
    livraison: { transporteur: 'mondial-relay', nom: 'Tabac de la Gare', adresse: '4 rue de la Gare', cp: '07200', ville: 'Aubenas', destinataire: o.nom }, stripeCustomerId: 'cus_x', ...o }; };
  cmd('CMD-GH78', { nom: 'Julie Martin', fid: 'f-jeanne', expedition: 'envoyee', envoyeeLe: d(maintenant - 28 * J), creeLe: d(maintenant - 30 * J), famillePreparee: true, tabletteRelieeLe: d(maintenant - 26 * J), suivi: '11112222' });
  cmd('CMD-IM90', { nom: 'Nicolas Faure', fid: 'f-henri', expedition: 'envoyee', envoyeeLe: d(maintenant - 40 * J), creeLe: d(maintenant - 42 * J), famillePreparee: true, tabletteRelieeLe: d(maintenant - 38 * J), pause: { jusqua: d(maintenant + 9 * J) } });
  cmd('CMD-EF56', { nom: 'Sophie Bernard', fid: 'f-suzanne', expedition: 'envoyee', envoyeeLe: d(maintenant - 3 * J), creeLe: d(maintenant - 5 * J), famillePreparee: true, suivi: '12345678',
    livraison: { nom: 'Presse du Centre', adresse: '12 rue des Lilas', cp: '07000', ville: 'Privas' }, etiquettes: { aller: { colis: 1, suivi: '12345678', etape: 'Colis disponible au point relais' } } });
  cmd('CMD-RT22', { nom: 'Paul Garnier', fid: 'f-louis', expedition: 'envoyee', envoyeeLe: d(maintenant - 24 * J), creeLe: d(maintenant - 26 * J), famillePreparee: true, suivi: '87654321',
    livraison: { ville: 'Largentière' }, etiquettes: { aller: { colis: 2, suivi: '87654321', etape: 'Colis livré au destinataire' } } });
  cmd('CMD-RS45', { nom: 'Isabelle Morel', fid: 'f-odette', expedition: 'envoyee', envoyeeLe: d(maintenant - 70 * J), creeLe: d(maintenant - 72 * J), famillePreparee: true, tabletteRelieeLe: d(maintenant - 68 * J),
    restitution: { statut: 'attendue', avant: d(maintenant + 9 * J) } });
  cmd('CMD-OF01', { nom: 'Tanguy Reynaud', fid: 'f-lucette', formule: 'wifi', offerte: true, expedition: 'envoyee', envoyeeLe: d(maintenant - 20 * J), creeLe: d(maintenant - 21 * J) });
  cmd('CMD-MA11', { nom: 'Bernard Rival', fid: 'f-marcel', expedition: 'envoyee', envoyeeLe: d(maintenant - 33 * J), creeLe: d(maintenant - 35 * J), famillePreparee: true, tabletteRelieeLe: d(maintenant - 31 * J) });
  cmd('CMD-AB12', { nom: 'Claire Dupont', expedition: 'a-preparer', creeLe: d(maintenant - 20 * H), livraison: { adresse: '3 place du Marché', ville: 'Joyeuse', cp: '07260' },
    proche: { adresse: 'Le Village 07160 Jaunac', couverture4g: 'TBC' }, couvertureAVerifier: { raisons: ['petite-commune'] } });
  cmd('CMD-AN77', { nom: 'Bruno Lefèvre', expedition: 'annulee', creeLe: d(maintenant - 15 * J), annulation: { le: d(maintenant - 14 * J), par: 'client' }, remboursement: { statut: 'fait', montant: 6000 } });

  const alerte = (id, genre, heures, fid, tablette, telephones) => { docs[`alertes/${id}`] = { genre, le: d(maintenant - heures * H), fid, tablette, telephones }; };
  alerte('a1', 'silence', 3, 'f-henri', 'tab-henri', 2);
  alerte('a2', 'debranchee', 30, 'f-jeanne', 'tab-jeanne', 3);
  alerte('a3', 'impaye', 50, 'f-marcel', null, 1);
  alerte('a4', 'sos', 24 * 20, 'f-jeanne', 'tab-jeanne', 3); // trop vieille : pas citée

  docs['depenses/D-A1'] = { date: d(maintenant - 60 * J), categorie: 'tablettes', fournisseur: 'Cdiscount', libelle: '11 Blackview Tab 60 Pro', montant: 184800, pieces: [{ nom: 'facture.pdf' }] };
  docs['depenses/D-M1'] = { date: d(maintenant - 5 * J), categorie: 'accessoires', fournisseur: 'Amazon', libelle: 'Support métal pivotant', montant: 1000, pieces: [] };
  docs['declarations/x1'] = { statut: 'nouvelle', motif: 'ecran', auteur: { prenom: 'Julie' }, famille: 'Mamie Jeanne' };
  // Carte SIM de Papi Marcel sans réseau depuis 3 h (sim-hors-service.js).
  docs['interne/simHorsService'] = { pannes: { 'tab-marcel': { depuis: d(maintenant - 3 * H), ref: 'T-009', nom: 'Papi Marcel', operateur: 'Sosh', motif: 'hors-service' } } };
  return docs;
}

module.exports = { donnees };
