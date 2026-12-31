// Forfaits SIM : forfait mensuel (Sosh, le cas normal depuis le 08/12) qui repart tout seul le même jour, et ancien
// pass prépayé (Lyca, 30 jours) : recharge notée depuis l'admin, rappel avant la fin, facture reçue rangée sur sa ligne.

const test = require('node:test');
const assert = require('node:assert');
const s = require('./simulation');
const a = require('./acteurs');
const { brancher } = require('./commun');
const { regles: g } = require('../gestion');
const { mailsA } = require('./commun');

brancher();

const TANGUY = { uid: 'tanguy-admin', email: 'tanguy@mapapote.fr', prenom: 'Tanguy', admin: true };

test('« J\'ai rechargé » : dépense reliée à la carte, fin du forfait 30 jours plus tard, rappel 3 jours avant', async () => {
  const { id } = await s.appeler('gestionSim', { action: 'ajouter', champs: {
    statut: 'active', operateur: 'Lyca', periode: 'jours', numero: '07 51 23 45 67', prix: 499, prochaineRecharge: Date.now() + 2 * s.JOUR,
  } }, TANGUY);
  const alertes = async () => g.alertesSim(await s.lire(`sims/${id}`), Date.now());
  assert.deepStrictEqual(await alertes(), ['à recharger dans 2 j']);

  const avant = Date.now();
  const r = await s.appeler('gestionSim', { action: 'recharger', id }, TANGUY);
  const depense = await s.lire(`depenses/${r.depense}`);
  assert.strictEqual(depense.sim, id);
  assert.strictEqual(depense.categorie, 'sim');
  assert.strictEqual(depense.montant, 499);
  assert.strictEqual(depense.libelle, 'Recharge du forfait Lyca 07 51 23 45 67');
  const ligne = await s.lire(`sims/${id}`);
  assert.ok(ligne.prochaineRecharge >= avant + 30 * s.JOUR && ligne.prochaineRecharge <= Date.now() + 30 * s.JOUR);
  assert.deepStrictEqual(await alertes(), [], 'plus de rappel après la recharge');
  const donnees = await s.appeler('gestionDonnees', {}, TANGUY);
  assert.strictEqual(donnees.depenses.find((d) => d.id === r.depense).sim, id, 'la page voit la recharge sur la carte');

  s.avancer(27.5);
  assert.deepStrictEqual(await alertes(), ['à recharger dans 3 j']);
  s.avancer(4);
  assert.deepStrictEqual(await alertes(), ['forfait fini : à recharger']);
});

test('facture de forfait reliée à la main depuis sa page : la fin du forfait suit', async () => {
  const { id } = await s.appeler('gestionSim', { action: 'ajouter', champs: { statut: 'active', operateur: 'Lyca', periode: 'jours', prix: 499 } }, TANGUY);
  const { id: dep } = await s.appeler('gestionDepense', {
    action: 'ajouter', categorie: 'sim', libelle: 'Lyca Pass', montant: 499, date: Date.now() - 5 * s.JOUR,
  }, TANGUY);
  await s.appeler('gestionDepense', { action: 'modifier', id: dep, champs: { sim: id } }, TANGUY);
  const ligne = await s.lire(`sims/${id}`);
  assert.ok(Math.abs(ligne.prochaineRecharge - (Date.now() + 25 * s.JOUR)) < 60000);
  await assert.rejects(s.appeler('gestionDepense', { action: 'modifier', id: dep, champs: { sim: 'inconnue' } }, TANGUY), /introuvable/);
});

test('garde-fou du forfait : la famille de la tablette reçoit le forfait de sa carte, et sa nouvelle date à chaque recharge', async () => {
  const proche = await s.compte('Paul', 'paul@exemple.fr');
  const t = await a.tablettePreparee();
  await a.afficherCode(t);
  const fid = await a.installer(proche, t);
  assert.strictEqual((await s.lire(`stock/${t.fiche}`)).fid, fid, 'tablette reliée à sa famille');
  const { id } = await s.appeler('gestionSim', { action: 'ajouter', champs: {
    statut: 'active', operateur: 'Lyca', periode: 'jours', numero: '07 51 23 45 67', prix: 499, go: 1, activation: Date.now(), tablette: t.fiche,
  } }, TANGUY);
  // Le jour de l'activation (29 à 31 : jourReel en plus, gestion.js forfaitFamille) : sans ça, l'essai cassait du 29 au 31.
  const jourDuMois = Number(new Date(Date.now()).toLocaleDateString('en-CA', { timeZone: 'Europe/Paris' }).slice(8));
  const jour = Math.min(jourDuMois, 28);
  assert.deepStrictEqual((await s.lire(`families/${fid}`)).forfaitSim, { mo: 1000, jour, ...(jourDuMois > 28 ? { jourReel: jourDuMois } : {}), finForfait: 'reduit' });
  await s.appeler('gestionSim', { action: 'recharger', id }, TANGUY);
  const aujourdhui = new Date(Date.now()).toLocaleDateString('en-CA', { timeZone: 'Europe/Paris' });
  assert.deepStrictEqual((await s.lire(`families/${fid}`)).forfaitSim, { mo: 1000, debut: aujourdhui, finForfait: 'reduit' });
  await s.appeler('gestionSim', { action: 'modifier', id, champs: { go: 2 } }, TANGUY);
  assert.deepStrictEqual((await s.lire(`families/${fid}`)).forfaitSim, { mo: 2000, debut: aujourdhui, finForfait: 'reduit' });
  // « À la fin du forfait : internet coupé » choisi dans l'admin : recopié sur la famille.
  await s.appeler('gestionSim', { action: 'modifier', id, champs: { finForfait: 'bloque' } }, TANGUY);
  assert.deepStrictEqual((await s.lire(`families/${fid}`)).forfaitSim, { mo: 2000, debut: aujourdhui, finForfait: 'bloque' });
  // Le numéro de la carte rejoint la fiche de la tablette dans la famille (tuile « Appeler » de l'app).
  const tablette = () => s.lire(`families/${fid}/members/${t.tabletUid}`);
  assert.strictEqual((await tablette()).telephone, '07 51 23 45 67');
  await s.appeler('gestionSim', { action: 'modifier', id, champs: { numero: '07 00 00 00 01' } }, TANGUY);
  assert.strictEqual((await tablette()).telephone, '07 00 00 00 01');
  // Tablette reliée avant que le numéro soit recopié (ou fiche effacée) : la tâche du matin (alerteMatin) le retrouve.
  await s.db.doc(`families/${fid}/members/${t.tabletUid}`).update({ telephone: s.FieldValue.delete() });
  assert.strictEqual((await tablette()).telephone, undefined);
  await s.tache('alerteMatin');
  assert.strictEqual((await tablette()).telephone, '07 00 00 00 01');
  // Carte retirée : plus de numéro (null : inutile de chercher encore).
  await s.appeler('gestionSim', { action: 'modifier', id, champs: { tablette: null } }, TANGUY);
  assert.strictEqual((await tablette()).telephone, null);
  // … et la famille ne garde pas le forfait de l'ancienne carte (inconnu = 1 Go, 23/12).
  assert.strictEqual((await s.lire(`families/${fid}`)).forfaitSim, undefined);
});

test('forfait lu pour chaque carte : 5 Go client, puis carte de 1 Go, puis carte sans taille notée (23/12)', async (t2) => {
  const proche = await s.compte('Paul', 'paul@exemple.fr');
  const t = await a.tablettePreparee();
  await a.afficherCode(t);
  const fid = await a.installer(proche, t);
  const forfait = async () => (await s.lire(`families/${fid}`)).forfaitSim;
  const carte = async (champs) => (await s.appeler('gestionSim', { action: 'ajouter', champs: { statut: 'active', jourRenouvellement: 12, tablette: t.fiche, ...champs } }, TANGUY)).id;
  const cinq = await carte({ operateur: 'Bouygues', numero: '07 00 00 00 05', go: 5 });
  // Vraie famille en 5 Go : les images d'aujourd'hui, tant que l'essai n'est pas concluant (Tanguy, 31/12).
  assert.deepStrictEqual(await forfait(), { mo: 5000, jour: 12, finForfait: 'reduit' });
  // Famille d'essai : « Nette » des grands forfaits posée d'office (24/12), et la tâche du matin n'y touche plus.
  const { FAMILLES_ESSAI } = require('../forfait-sim');
  FAMILLES_ESSAI.push(fid);
  t2.after(() => FAMILLES_ESSAI.splice(FAMILLES_ESSAI.indexOf(fid), 1));
  await s.tache('alerteMatin');
  const cinqGo = { mo: 5000, jour: 12, finForfait: 'reduit', belles: true, visio: { reception: 500, envoi: 200 } };
  assert.deepStrictEqual(await forfait(), cinqGo);
  await s.tache('alerteMatin');
  assert.deepStrictEqual(await forfait(), cinqGo);
  // Choix de la famille (« Économe ») : gardé d'une carte à l'autre, avec l'image qui va avec la taille de la carte.
  const visio = { reception: 275, envoi: 120 };
  await s.db.doc(`families/${fid}`).update({ 'forfaitSim.visio': { reception: 400, envoi: 160 } });
  await s.appeler('gestionSim', { action: 'modifier', id: cinq, champs: { tablette: null } }, TANGUY);
  assert.deepStrictEqual(await forfait(), { visio });
  const un = await carte({ operateur: 'Sosh', numero: '07 00 00 00 01', go: 1 });
  assert.deepStrictEqual(await forfait(), { mo: 1000, jour: 12, finForfait: 'reduit', visio });
  await s.appeler('gestionSim', { action: 'modifier', id: un, champs: { tablette: null } }, TANGUY);
  await carte({ operateur: 'Bouygues', numero: '07 00 00 00 09' });
  assert.strictEqual((await forfait()).mo, 1000, 'taille pas notée : 1 Go');
  assert.deepStrictEqual((await forfait()).visio, visio);
});

// Alerte de fin de forfait (forfait-alerte.js, Tanguy 5/11) : Papote à 80 et 95 %, la famille à 95 % avec un message
// selon ce que fait l'opérateur au bout, une seule fois par forfait ; forfait « internet coupé » épuisé puis
// tablette muette : « sans doute coupée par le forfait », jamais une panique « ne répond plus ».
async function familleSurSim(finForfait) {
  // 14 h à Paris (l'e-mail à la famille part en journée seulement).
  const heure = Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Paris', hour: '2-digit', hourCycle: 'h23' }).format(new Date(Date.now())));
  s.avancer(((14 - heure + 24) % 24) / 24);
  const paul = await s.compte('Paul', 'paul@exemple.fr');
  const t = await a.tablettePreparee();
  await a.afficherCode(t);
  const fid = await a.installer(paul, t, { nom: 'Mamie' });
  // Famille abonnée (sans commande reliée, l'installation la laisse « en attente » : pas d'alerte).
  await s.db.doc(`families/${fid}`).update({ 'abonnement.statut': 'actif' });
  const { id } = await s.appeler('gestionSim', { action: 'ajouter', champs: {
    statut: 'active', operateur: finForfait === 'bloque' ? 'Sosh' : 'Lyca', periode: 'jours', numero: '07 51 23 45 67', go: 1, activation: Date.now(), tablette: t.fiche, finForfait,
  } }, TANGUY);
  const forfait = (await s.lire(`families/${fid}`)).forfaitSim;
  assert.strictEqual(forfait.finForfait, finForfait);
  // Ce que la tablette envoie déjà (Sync.java : sim.dataCycleMo, plafondMo, niveau, cycleDebut) : rien de nouveau.
  const cycleDebut = new Date(Date.now()).toLocaleDateString('en-CA', { timeZone: 'Europe/Paris' });
  const fiche = s.db.doc(`families/${fid}/members/${t.tabletUid}`);
  const conso = (mo) => fiche.update({
    lastOnline: s.Timestamp.now(),
    sim: { operateur: 'Sosh', dataMoisMo: mo, dataCycleMo: mo, plafondMo: 1000, niveau: mo >= 950 ? 3 : mo >= 880 ? 2 : mo >= 700 ? 1 : 0, cycleDebut, vuLe: s.Timestamp.now() },
  });
  const fin = new Date(`${cycleDebut}T12:00:00Z`);
  fin.setUTCMonth(fin.getUTCMonth() + 1);
  // « 1er janvier », comme l'e-mail (forfait-alerte.js, jourTexte) : sans ça, l'essai cassait chaque 1er du mois.
  const date = fin.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', timeZone: 'Europe/Paris' }).replace(/(^| )1 /, '$11er ');
  // E-mails et notifications de l'installation : hors sujet ici.
  await s.calme();
  s.boite.length = 0;
  s.notifications.length = 0;
  return { paul, fid, t, conso, fiche, date, sim: id };
}

const ADMIN = 'contact@mapapote.fr';

test('fin de forfait « débit réduit » : aucun e-mail à Papote (08/12), la famille une fois à 95 % (appels plus lents jusqu\'au …)', async () => {
  const { paul, conso, fiche, date } = await familleSurSim('reduit');
  await conso(500);
  await s.tache('alerteForfait');
  assert.deepStrictEqual(s.boite, [], 'rien sous 80 %');
  await conso(812);
  await s.tache('alerteForfait');
  assert.deepStrictEqual(mailsA(ADMIN), [], 'plus d\'e-mail à Papote pour le forfait d\'une famille (Tanguy, 08/12)');
  assert.deepStrictEqual(mailsA(paul.email), [], 'la famille n\'est pas dérangée à 80 %');
  await s.tache('alerteForfait');
  assert.strictEqual(s.boite.length, 0, 'toujours rien à 80 %');
  s.notifications.length = 0;
  await conso(962);
  await s.tache('alerteForfait');
  assert.deepStrictEqual(mailsA(ADMIN), []);
  // La notification d'abord (09/12) : elle arrive sur le téléphone de Paul, donc pas d'e-mail en plus.
  const notifs = () => s.notifications.filter((x) => x.groupe === 'alerte-forfait');
  assert.strictEqual(notifs().length, 1);
  assert.strictEqual(notifs()[0].titre, 'Tablette de Mamie : forfait internet presque épuisé');
  assert.ok(notifs()[0].uids.includes(paul.uid));
  assert.ok(notifs()[0].texte.startsWith(`Jusqu'au ${date}, appels sans image et vidéos en attente du Wi-Fi.`), notifs()[0].texte);
  assert.deepStrictEqual(mailsA(paul.email), [], 'notification reçue : pas d\'e-mail');
  await conso(990);
  await s.tache('alerteForfait');
  assert.strictEqual(notifs().length, 1, 'rien de plus pendant ce forfait');
  assert.strictEqual(s.boite.length, 0, 'et toujours aucun e-mail');
  assert.deepStrictEqual((await s.lire(fiche.path)).alerteForfait.admin, [80, 95]);
  const journal = await s.db.collection('alertes').where('genre', '==', 'forfait').get();
  assert.strictEqual(journal.size, 1, 'alerte à la famille comptée pour l\'admin');
});

test('fin de forfait « internet coupé » : la famille sait que c\'est coupé jusqu\'au …, puis la tablette muette n\'est pas une panne', async () => {
  const { paul, conso, fiche, date } = await familleSurSim('bloque');
  await conso(970);
  // Aucun téléphone ne reçoit la notification : c'est l'e-mail qui part (09/12 : seulement dans ce cas).
  s.reglages.telephones = false;
  try { await s.tache('alerteForfait'); } finally { s.reglages.telephones = true; }
  s.notifications.length = 0;
  assert.deepStrictEqual(mailsA(ADMIN), [], 'aucun e-mail à Papote');
  assert.deepStrictEqual(mailsA(paul.email), ['Tablette de Mamie : forfait internet presque épuisé']);
  const texte = s.boite.find((m) => m.a === paul.email).texte;
  assert.ok(texte.includes(`Jusqu'au ${date}, internet sera coupé sur la tablette`) && texte.includes('branchez la tablette au Wi-Fi'), texte);

  // Le forfait s'épuise, l'opérateur coupe : plus de nouvelles de la tablette.
  await fiche.update({ lastOnline: s.Timestamp.fromMillis(Date.now() - 3 * 3600_000) });
  await s.tache('alerteForfait');
  assert.deepStrictEqual(mailsA(ADMIN), [], 'internet coupé par le forfait : pas une panne, pas d\'e-mail à Papote');
  // Les téléphones de la famille : pas « ne répond plus », mais la raison et le geste utile.
  await s.tache('alertesTablettes');
  const n = s.notifications.filter((x) => x.type === 'alerte');
  assert.strictEqual(n.length, 1);
  assert.strictEqual(n[0].titre, 'La tablette de Mamie n\'a sans doute plus internet');
  assert.strictEqual(n[0].texte, `Son forfait du mois est épuisé, internet revient le ${date}. Elle reviendra toute seule ce jour-là.`);
});

test('achat Sosh par e-mail : confirmation, justificatif, puis vraie facture d\'un autre montant (8/11)', async () => {
  const piece = (filename) => ({ filename, contentType: 'application/pdf', content: Buffer.from('%PDF-1.4') });
  const lu = { facture: true, fournisseur: 'Sosh', categorie: 'sim', libelle: 'Carte SIM Sosh', tva: null, numero: null, ligne: null, accessoires: [], tablettes: null };
  const le5 = Date.UTC(2026, 10, 5, 12);
  // 1. Confirmation de commande : achat « facture pas encore reçue », SIM en stock avec son forfait.
  await g.rangerFacture({ ...lu, confirmation: true, montant: 1000, date: le5, numero: 'X041532676', destinataire: 'tanguy@exemple.fr',
    cartesSim: { quantite: 1, operateur: 'Sosh', iccids: [], numeros: [], prixCarte: 1000, forfait: 299, go: 1, renouvellementAuto: true, periode: 'mois', dureeForfait: null, finForfait: null, identifiantClient: null },
  }, piece('confirmation-commande.txt'), 'e-mail de Sosh');
  const achats = async () => (await s.db.collection('depenses').get()).docs.filter((d) => /sosh/i.test(d.get('fournisseur')));
  const [achat] = await achats();
  assert.strictEqual(achat.get('confirmation'), true);
  const sims = async () => (await s.db.collection('sims').where('depense', '==', achat.id).get()).docs.map((d) => d.data());
  const [sim] = await sims();
  assert.deepStrictEqual([sim.prix, sim.go, sim.renouvellementAuto, sim.periode, sim.dureeForfait, sim.numero], [299, 1, true, 'mois', undefined, null], 'fiche SIM préremplie');
  assert.strictEqual(sim.finForfait, undefined, 'fin de forfait pas écrite dans le mail : laissée vide');
  assert.strictEqual(sim.client, 'tanguy@exemple.fr', 'identifiant client : l\'adresse qui a reçu le mail');

  // 2. « Bienvenue chez Sosh » : « Justificatif d'achat.pdf » lu comme une facture de 10 € par l'IA, au nom de
  // « Sosh (Orange) », avec la carte SIM et son numéro (ce qui avait créé un 2e achat et une 2e carte le 7/11).
  const justificatif = g.confirmationSelonTitre({ ...lu, fournisseur: 'Sosh (Orange)', confirmation: false, montant: 1000, date: le5 + 2 * s.JOUR, numero: 'X041532676',
    cartesSim: { quantite: 1, operateur: 'Sosh', iccids: [], numeros: ['0608991612'], prixCarte: 1000, forfait: 300, go: 1, renouvellementAuto: true, dureeForfait: 30, finForfait: null },
  }, "Justificatif d'achat.pdf");
  assert.match(await g.rangerFacture(justificatif, piece("Justificatif d'achat.pdf"), 'e-mail de Sosh'), /déjà enregistrée/);
  assert.strictEqual((await s.lire(`depenses/${achat.id}`)).confirmation, true, 'toujours « facture pas encore reçue »');
  assert.strictEqual((await sims())[0].numero, '0608991612', 'le numéro de la ligne complète la carte SIM');
  assert.strictEqual((await sims())[0].client, 'tanguy@exemple.fr', 'identifiant client gardé');
  assert.strictEqual((await achats()).length, 1, 'pas de 2e achat « Sosh (Orange) »');
  assert.strictEqual((await s.db.collection('sims').where('operateur', '==', 'Sosh').get()).size, 1, 'pas de 2e carte SIM');

  // 3. 1re facture Sosh : 10 € d'activation + le forfait = 12,99 €. Rattachée à l'achat, pas de 2e dépense.
  const r = await g.rangerFacture({ ...lu, confirmation: false, montant: 1299, tva: 217, numero: 'FA-2026-11', date: le5 + 15 * s.JOUR }, piece('Facture.pdf'), 'e-mail de Sosh');
  assert.deepStrictEqual(r, { materiel: [], rattachee: true, montantDifferent: true, mensuelle: false });
  assert.strictEqual((await achats()).length, 1, 'une seule dépense Sosh');
  const apres = await s.lire(`depenses/${achat.id}`);
  assert.deepStrictEqual([apres.confirmation, apres.montant, apres.tva, apres.numero, apres.aVerifier], [false, 1299, 217, 'FA-2026-11', true]);
  assert.match(apres.remarque, /12,99 €.*10,00 €/);
  assert.strictEqual((await sims()).length, 1, 'pas de 2e carte SIM');

  // 4. « Ce n'est pas la facture » depuis l'admin : l'achat repasse en « facture pas encore reçue ».
  await s.appeler('gestionDepense', { action: 'attendreFacture', id: achat.id }, TANGUY);
  assert.strictEqual((await s.lire(`depenses/${achat.id}`)).confirmation, true);
});

test('justificatif sans titre parlant, au nom « Sosh (Orange) » : rattaché à la commande, jamais une 2e carte SIM', async () => {
  const piece = { filename: 'doc.pdf', contentType: 'application/pdf', content: Buffer.from('%PDF-1.4') };
  const base = { facture: true, categorie: 'sim', libelle: 'Carte SIM', tva: null, ligne: null, accessoires: [], tablettes: null, date: Date.UTC(2026, 10, 5, 12) };
  const carte = (numeros) => ({ quantite: 1, operateur: 'Free', iccids: ['8933150000000000017'], numeros, prixCarte: 1000, forfait: 200, go: null, renouvellementAuto: null, dureeForfait: null, finForfait: null });
  await g.rangerFacture({ ...base, fournisseur: 'Free Mobile', confirmation: true, montant: 1000, numero: 'C-77', cartesSim: carte([]) }, piece, 'e-mail');
  await g.rangerFacture({ ...base, fournisseur: 'Free', confirmation: false, montant: 1000, numero: 'C-77', cartesSim: carte(['0712345678']) }, piece, 'e-mail');
  const cartes = (await s.db.collection('sims').where('operateur', '==', 'Free').get()).docs;
  assert.strictEqual(cartes.length, 1, 'même ICCID : une seule carte');
  const achats = (await s.db.collection('depenses').where('numero', '==', 'C-77').get()).docs;
  assert.strictEqual(achats.length, 1, 'un seul achat');
});

test('forfait mensuel (Sosh) : repart tout seul le même jour, une facture ne déplace rien (Tanguy, 08/12)', async () => {
  const proche = await s.compte('Lucie', 'lucie@exemple.fr');
  const t = await a.tablettePreparee();
  await a.afficherCode(t);
  const fid = await a.installer(proche, t);
  const { id } = await s.appeler('gestionSim', { action: 'ajouter', champs: {
    statut: 'active', operateur: 'Sosh', numero: '06 08 99 16 12', prix: 299, go: 1, jourRenouvellement: 13, tablette: t.fiche,
  } }, TANGUY);
  const ligne = () => s.lire(`sims/${id}`);
  assert.deepStrictEqual([(await ligne()).periode, (await ligne()).jourRenouvellement], ['mois', 13], 'mensuel, le 13');
  assert.deepStrictEqual((await s.lire(`families/${fid}`)).forfaitSim, { mo: 1000, jour: 13, finForfait: 'reduit' });
  // Facture du mois reçue un autre jour : rangée sur la ligne, la tablette repart toujours le 13, aucun rappel.
  await s.appeler('gestionSim', { action: 'recharger', id }, TANGUY);
  assert.strictEqual((await ligne()).prochaineRecharge, undefined, 'aucune « fin du forfait » écrite');
  assert.deepStrictEqual((await s.lire(`families/${fid}`)).forfaitSim, { mo: 1000, jour: 13, finForfait: 'reduit' });
  assert.deepStrictEqual(g.alertesSim(await ligne(), Date.now()), []);

  // Fiche d'avant le 08/12 (T-003) : notée « En jours », renouvelée par l'opérateur, une facture le 06/12, activée le
  // 13/11. Rien n'est réécrit sur la carte ; la tâche du matin remet la tablette au 13 de chaque mois, et l'essai
  // de visio en cours reste.
  await s.db.doc(`sims/${id}`).update({ periode: 'jours', dureeForfait: 30, renouvellementAuto: true, jourRenouvellement: s.FieldValue.delete(),
    activation: Date.UTC(2026, 10, 13, 10), derniereRecharge: Date.UTC(2026, 11, 6, 10) });
  await s.db.doc(`families/${fid}`).update({ forfaitSim: { mo: 1000, debut: '2026-12-06', finForfait: 'reduit', visio: { reception: 400, envoi: 100 } } });
  await s.tache('alerteMatin');
  assert.deepStrictEqual((await s.lire(`families/${fid}`)).forfaitSim, { mo: 1000, jour: 13, finForfait: 'reduit', visio: { reception: 400, envoi: 100 } });
  assert.deepStrictEqual([(await ligne()).periode, (await ligne()).dureeForfait], ['jours', 30], 'la fiche elle-même n\'est pas touchée');
});
