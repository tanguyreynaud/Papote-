// Ce que font les personnes et les appareils du parcours client, joué contre la simulation :
// Tanguy dans l'admin, le client sur le site vitrine, la tablette, les proches dans l'appli famille.
// Chaque geste reprend les appels et écritures du vrai code (web/js/admin.js, famille.js, la tablette).

const s = require('./simulation');
const { createHash, randomBytes } = require('node:crypto');

const RELAIS = {
  relais: 'FR-012345', rnom: 'Tabac de la Place', radr: '1 place de la Mairie', rcp: '07310',
  rville: 'SAINT MARTIN DE VALAMAS', rpays: 'FR', rdest: 'Paul Martin',
  // Adresse du proche, couverture 4G vérifiée par commander (très bonne ici, carte ARCEP 2026_T2).
  padr: '2 place de l\'Église 07310 Saint-Martin-de-Valamas', plat: '44.9369', plon: '4.3683',
};

// ---------- Tanguy : stock et admin ----------

const TANGUY = { uid: 'tanguy-admin', email: 'tanguy@mapapote.fr', prenom: 'Tanguy', admin: true };
let numero = 0;

// Tablette installée par installer-tablette.ps1 : fiche « Préparée » avec son n° T-…, n° de série Android,
// et clé App Check reliée au compte de la tablette (cle-tablette.js puis jetonAppCheck).
async function tablettePreparee() {
  numero += 1;
  const serie = `SERIE${String(numero).padStart(4, '0')}${randomBytes(2).toString('hex')}`;
  const t = {
    serie,
    tabletUid: `tablette-${serie}`,
    callsUid: `appels-${serie}`,
    ref: `T-${String(numero).padStart(3, '0')}`,
  };
  const fiche = await s.db.collection('stock').add({
    ref: t.ref, serieAndroid: serie, numero: serie, modele: 'Blackview Tab 60 Pro', etat: 'preparee', commande: null,
    prixAchat: 12000, acheteeLe: s.Timestamp.now(), preparee: Date.now(), fournisseur: 'Cdiscount',
    historique: [{ le: Date.now(), etat: 'preparee', par: 'installation' }], creeLe: s.FieldValue.serverTimestamp(),
  });
  t.fiche = fiche.id;
  const cle = randomBytes(32).toString('base64url');
  await s.db.doc(`clesTablettes/${createHash('sha256').update(cle).digest('hex')}`).set({
    serie, tabletUid: t.tabletUid, creeLe: s.FieldValue.serverTimestamp(),
  });
  return t;
}

// Carte SIM Lyca reliée à la tablette dans Stock, Cartes SIM : obligatoire avant le premier envoi (offre tout compris).
// Puis « Installer la carte SIM » réussi (testee: false pour s'en passer) : le résultat que le déclencheur
// simInstallation recopie sur la fiche (le vrai aller-retour avec la tablette : sim-installation.parcours.js).
async function simSurTablette(tablette, { testee = true } = {}) {
  numero += 1;
  const iccid = `893320${String(numero).padStart(4, '0')}${randomBytes(4).readUInt32BE(0).toString().padStart(10, '0').slice(0, 9)}`;
  const { id } = await s.appeler('gestionSim', { action: 'ajouter', champs: {
    statut: 'active', operateur: 'Lyca', periode: 'jours', numero: `07 45 ${String(numero).padStart(2, '0')} 77 17`, prix: 499, tablette: tablette.fiche,
    iccid, horsForfaitBloque: true, blocages: { surtaxes: true, smsPlus: true, internetPlus: true, etranger: true },
  } }, TANGUY);
  if (testee) await simTestee(tablette, iccid);
  return id;
}

// Carte de la tablette testée avec succès (stock/{id}.simTest, comme le recopie simInstallation).
async function simTestee(tablette, iccid) {
  await s.db.doc(`stock/${tablette.fiche}`).update({ simTest: {
    id: `essai-${randomBytes(4).toString('hex')}`, le: Date.now(), etat: 'ok', iccid, mcc: '208', mnc: '20', operateur: 'Lyca',
    inscrite: true, itinerance: false, donnees: { ok: true, ms: 180 }, simAttendue: iccid, ok: true, copieLe: Date.now(),
  } });
}

// La tablette exécute l'ordre de son code (écran Bienvenue) et écrit son résultat (pairings/{code}.simTest).
async function repondreOrdreSim(t, resultat = {}, { code = t.code, id = null } = {}) {
  const p = await s.lire(`pairings/${code}`);
  if (!p || !p.ordre) throw new Error(`Pas d'ordre sur le code ${code}`);
  await s.db.doc(`pairings/${code}`).update({ simTest: {
    // Heure du serveur, prise sur l'horloge de la simulation (avancer() ne touche pas aux serverTimestamp de l'émulateur).
    id: id || p.ordre.id, le: s.Timestamp.fromMillis(Date.now()), iccid: p.ordre.simAttendue, mcc: '208', mnc: '01', operateur: 'Orange',
    etat: 'ok', inscrite: true, itinerance: false, donnees: { ok: true, ms: 210 },
    // Ordre avec numéro d'essai : la tablette envoie le SMS et passe l'appel (Tanguy, 17/11).
    ...(p.ordre.appel ? { sms: { ok: true, code: -1, ms: 1800 }, appel: { ok: true, secondes: p.ordre.appel.secondes } } : {}),
    ...resultat,
  } });
  await s.calme();
  return p.ordre;
}

// « Préparer l'envoi » dans l'admin (web/js/admin.js, etapesEnvoi), étape par étape, puis « Colis déposé ».
async function preparerEtEnvoyer(commande, tablette, suivi = '12345678') {
  await s.appeler('gestionStock', { action: 'modifier', id: tablette.fiche, champs: { commande } }, TANGUY);
  if (!(await s.lire(`stock/${tablette.fiche}`)).simId) await simSurTablette(tablette);
  const faits = {};
  for (const cle of ['tablette', 'carton', 'enceinte-choix', 'fermer', 'feutre', 'etiquette']) {
    faits[cle] = Date.now();
    await s.appeler('gestionParcours', {
      type: 'envoi', commande, preparation: { etape: Object.keys(faits).length, faits, tablette: tablette.fiche, enceinte: 'non', suivi },
    }, TANGUY);
  }
  // Numéro T-… lu sur la tablette mise dans le carton (A14-4).
  await s.appeler('tabletteEnvoyee', { commande, suivi, tablette: tablette.ref }, TANGUY);
  await s.appeler('gestionStock', { action: 'modifier', id: tablette.fiche, champs: { etat: 'envoyee', commande } }, TANGUY);
  await s.calme();
}

// ---------- Le client sur le site vitrine ----------

// commande.html → « Payer » : la fonction commander ouvre la page Stripe. Renvoie l'id de la session.
// proche : le nom donné à « Comment l'appelez-vous ? » sur le site (09/12), ou { padr, plat, plon } pour une autre adresse
// du proche que celle de RELAIS (couverture 4G, 09/12) ; sans lui, comme une commande d'avant.
async function commanderSurLeSite({ formule = 'sim', email, accord = true, essai = true, proche = null } = {}) {
  const champsProche = typeof proche === 'string' ? { pnom: proche } : (proche || {});
  const r = await s.requete('commander', {
    query: { formule, tablette: 'incluse', ...RELAIS, ...champsProche, ...(email ? { email } : {}), ...(accord ? { accord: '1' } : {}), ...(essai ? { essai: '' } : {}) },
  });
  if (r.statut !== 303 || !/checkout\.stripe\.test\/cs_/.test(r.redirection || '')) {
    throw new Error(`commander n'a pas ouvert le paiement : ${r.statut} ${r.redirection || r.texte}`);
  }
  return r.redirection.split('/').pop();
}

// Commande + paiement : renvoie { session, abonnement } (abonnement = id de la commande).
async function commanderEtPayer({ email, nom = 'Paul Martin', formule = 'sim', sepaEnAttente = false, carte = false, coupon = null, proche = null, controle = null } = {}) {
  const session = await commanderSurLeSite({ formule, email, proche });
  const { abonnement } = s.stripe.payerSession(session, { email, nom, sepaEnAttente, carte, coupon, controle });
  await s.calme();
  return { session, abonnement };
}

// Commande payée avant la famille préparée (avant le 05/11/2026, il en reste en ligne) : pas de famille,
// la tablette s'installe avec le QR code. Remet une commande neuve dans cet état-là.
async function commandeDAvant(id) {
  const c = await s.lire(`commandes/${id}`);
  if (c.fid) {
    const fam = await s.lire(`families/${c.fid}`);
    // Pas de recursiveDelete : son limiteur de débit n'aime pas l'horloge simulée qui recule entre deux scénarios.
    for (const d of (await s.db.collection(`families/${c.fid}/invitations`).get()).docs) await d.ref.delete();
    await s.db.doc(`families/${c.fid}`).delete();
    if (fam && fam.code) await s.db.doc(`invites/${fam.code}`).delete();
  }
  await s.db.doc(`commandes/${id}`).update({ fid: null, famillePreparee: s.FieldValue.delete() });
  const abo = s.stripe.etat.abonnements.get(id);
  if (abo && abo.metadata) delete abo.metadata.fid;
  await s.calme();
}

// Celui qui a payé ouvre l'appli : il entre dans sa famille préparée par son invitation (web/js/compte.js,
// acceptInvitation : fiche créée et invitation effacée d'un seul coup) et en devient responsable.
async function entrerParInvitation(proche, fid) {
  const lot = s.db.batch();
  lot.set(s.db.doc(`families/${fid}/members/${proche.uid}`), {
    name: proche.prenom, role: 'famille', code: '', joinedAt: s.FieldValue.serverTimestamp(),
    uid: proche.uid, email: proche.email, status: 'active',
  });
  lot.delete(s.db.doc(`families/${fid}/invitations/${proche.email}`));
  await lot.commit();
  await s.calme();
}

// ---------- La tablette ----------

// La tablette affiche son QR code (écran Bienvenue) : pairings/{code} « waiting ».
async function afficherCode(t) {
  const alphabet = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  const code = Array.from(randomBytes(8), (b) => alphabet[b % alphabet.length]).join('');
  await s.db.doc(`pairings/${code}`).set({
    status: 'waiting', tabletUid: t.tabletUid, callsUid: t.callsUid, name: 'Tablette', serie: t.serie, version: 255,
    expiresAt: s.Timestamp.fromMillis(Date.now() + 20 * 60 * 1000), createdAt: s.FieldValue.serverTimestamp(),
  });
  t.code = code;
  await s.calme();
  return code;
}

// Pairing « confirmed » : la tablette entre dans la famille avec ses deux comptes (Sync.java).
async function entrerDansLaFamille(t) {
  const p = await s.lire(`pairings/${t.code}`);
  if (!p || p.status !== 'confirmed' || !p.fid) throw new Error(`La tablette n'est pas confirmée (${p && p.status})`);
  t.fid = p.fid;
  for (const uid of [t.tabletUid, t.callsUid]) {
    // Sync.java (joinFamily) : le nom de la famille donné par le jumelage, sinon « Tablette ».
    await s.db.doc(`families/${p.fid}/members/${uid}`).create({
      name: p.familyName || 'Tablette', role: 'tablette', pairing: t.code, canCall: true, joinedAt: s.FieldValue.serverTimestamp(),
    });
  }
  await s.calme();
  return p.fid;
}

// « Relier à la famille » (admin, 23/12) : la tablette, allumée chez Papote, entre dès que le serveur la confirme.
async function entrerChezPapote(t) {
  for (let i = 0; i < 100; i += 1) {
    if (((await s.lire(`pairings/${t.code}`)) || {}).status === 'confirmed') return entrerDansLaFamille(t);
    await new Promise((r) => { setTimeout(r, 100); });
  }
  throw new Error('la tablette n\'a pas été confirmée');
}

// Tablette déjà dans sa famille, rallumée (chez le client, après « Éteindre pour le colis ») : Sync.java, colisValue.
async function allumer(t) {
  await s.db.doc(`families/${t.fid}/members/${t.tabletUid}`).update({
    colis: { demarreLe: s.Timestamp.fromMillis(Date.now()) }, lastOnline: s.Timestamp.fromMillis(Date.now()),
  });
  // reveil.js (reveilMembres) n'est pas joué par la simulation : la même suite que lui.
  await require('../gestion').suivreChezPapote(t.fid);
  await s.calme();
}

// La tablette appelle (bouton d'un proche, ou SOS : toute la famille). Renvoie l'id de l'appel.
async function appelerDepuisLaTablette(t, { vers = null, sos = 0 } = {}) {
  const ref = s.db.collection(`families/${t.fid}/calls`).doc();
  await ref.set({
    callerUid: t.callsUid, callerName: 'Mamie Emma', calleeUid: sos ? null : vers ? vers.uid : null,
    calleeName: sos ? (sos === 2 ? 'SOS 2' : 'SOS') : vers ? vers.prenom : null,
    state: 'ringing', offer: null, answer: null, createdAt: s.FieldValue.serverTimestamp(), endedAt: null,
  });
  await s.calme();
  return ref.id;
}

// ---------- Les proches dans l'appli famille ----------

// Famille préparée dès la commande (famille-preparee.js) : la tablette y est entrée seule (pairing « confirmed »
// par le serveur). Le proche entre par son invitation (celui qui a payé) ou avec le code famille, puis donne le nom.
async function entrerDansFamillePreparee(proche, t, { nom = 'Mamie Emma' } = {}) {
  const p = await s.lire(`pairings/${t.code}`);
  const fid = await entrerDansLaFamille(t);
  const fam = await s.lire(`families/${fid}`);
  if (!(await s.lire(`families/${fid}/members/${proche.uid}`))) {
    if (await s.lire(`families/${fid}/invitations/${proche.email}`)) await entrerParInvitation(proche, fid);
    else {
      await rejoindre(proche, fid, { attente: true });
      await s.calme();
      // Depuis le 09/12, seul celui qui a payé devient responsable tout seul (famille-preparee.js, estLePayeur) : un
      // autre proche attend son accord. Raccourci des scénarios qui installent la famille avec un autre proche : comme
      // si celui qui a payé l'avait accepté puis lui avait laissé la famille. Le vrai parcours est rejoué dans
      // parcours-client (« le premier venu par le QR de la tablette attend celui qui a payé »).
      const fiche = await s.lire(`families/${fid}/members/${proche.uid}`);
      if (fiche.status === 'pending' && !(await s.lire(`families/${fid}`)).createdBy) {
        await s.db.doc(`families/${fid}/members/${proche.uid}`).update({ status: 'active' });
        await s.db.doc(`families/${fid}`).update({ createdBy: proche.uid, rev: s.FieldValue.increment(1) });
        await s.calme();
      }
    }
  }
  if ((await s.lire(`families/${fid}`)).nomAChoisir) await s.appeler('nommerFamillePreparee', { fid, nom }, proche);
  await envoyer(proche, fid, 'photo');
  await s.calme();
  if (!p.auto || !fam.installation.preparee) throw new Error('famille préparée attendue');
  return fid;
}

// Ancien parcours (scan du QR, nom, photo, son, « C'est parfait ») : retiré de l'appli des clients le 12/11 (A29),
// seul un compte administrateur peut encore réserver une tablette par son code. Gardé ici pour les scénarios des
// familles créées ainsi (tablette sans commande, commande d'avant la famille préparée).
const commeAdmin = (p) => ({ ...p, admin: true });
// Installation complète : scan, prénom, nom, photo, son, « C'est parfait ».
// Tablette entrée seule dans une famille préparée à la commande : le proche y entre et donne le nom.
async function installer(proche, t, { nom = 'Mamie Emma' } = {}) {
  const p = await s.lire(`pairings/${t.code}`);
  if (p && p.status === 'confirmed' && p.auto) return entrerDansFamillePreparee(proche, t, { nom });
  const r = await s.appeler('reserverTablette', { code: t.code, prenom: proche.prenom }, commeAdmin(proche));
  if (r.etat !== 'reserve') throw new Error(`Réservation refusée : ${JSON.stringify(r)}`);
  await s.appeler('nommerFamille', { reveil: true }, commeAdmin(proche));
  const { fid } = await s.appeler('nommerFamille', { code: t.code, nom }, commeAdmin(proche));
  await s.calme();
  await entrerDansLaFamille(t);
  await envoyer(proche, fid, 'photo');
  // Test du son : commande lue par la tablette, puis réglages enregistrés sur la famille.
  await s.db.collection(`families/${fid}/commands`).add({
    type: 'son', quoi: 'sonnerie', volume: 100, target: t.callsUid, createdBy: proche.uid,
    createdAt: s.FieldValue.serverTimestamp(), state: 'pending',
  });
  await s.db.doc(`families/${fid}`).update({ volume: 80, volumeSonnerie: 100, rev: s.FieldValue.increment(1) });
  await s.appeler('finirInstallation', { fid }, proche);
  await s.calme();
  return fid;
}

// Un envoi depuis l'appli : photo, message ou vidéo (fichier dans families/{fid}/media/).
async function envoyer(proche, fid, type, texte = null) {
  const id = s.db.collection('x').doc().id;
  const fichier = type === 'message' ? {} : { storagePath: `families/${fid}/media/${id}.${type === 'video' ? 'mp4' : 'jpg'}` };
  const ref = await s.db.collection(`families/${fid}/posts`).add({
    type, authorUid: proche.uid, authorName: proche.prenom, createdAt: s.FieldValue.serverTimestamp(),
    text: texte || (type === 'message' ? 'Bisous de Lyon !' : ''), seenAt: null, hearts: 0, ...fichier,
  });
  await s.calme();
  return ref.id;
}

// Un proche rejoint la famille avec le code famille (entrée directe, comme une invitation acceptée).
async function rejoindre(proche, fid, { attente = false } = {}) {
  const fam = await s.lire(`families/${fid}`);
  await s.db.doc(`families/${fid}/members/${proche.uid}`).set({
    name: proche.prenom, role: 'famille', code: fam.code, joinedAt: s.FieldValue.serverTimestamp(),
    uid: proche.uid, email: proche.email, status: attente ? 'pending' : 'active', canCall: true,
  });
}

module.exports = {
  RELAIS, TANGUY, commeAdmin, tablettePreparee, simSurTablette, simTestee, repondreOrdreSim, preparerEtEnvoyer, commanderSurLeSite, commanderEtPayer, commandeDAvant, entrerParInvitation,
  afficherCode, entrerDansLaFamille, entrerChezPapote, allumer, entrerDansFamillePreparee, appelerDepuisLaTablette, installer, envoyer, rejoindre,
};
