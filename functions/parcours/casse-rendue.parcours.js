// Matériel rendu cassé à la fin de l'abonnement (casse.js ; Tanguy 17/12, conditions de vente article 9) :
//   - « Facturer la casse » seulement sur un retour enregistré, avec un cas des CGV et une photo ; jamais pour un élément
//     noté manquant, jamais pour une commande offerte ;
//   - l'e-mail part AVANT tout prélèvement (photos jointes, date, lien « Je ne suis pas d'accord ») ; e-mail non parti =
//     rien n'est annoncé ;
//   - rien n'est prélevé avant 14 jours, ni après une contestation (lien ou notée par l'admin) ;
//   - un seul prélèvement même si la tâche repasse ; carte refusée = « échec », Tanguy prévenu ; « Annuler » et
//     « Rembourser » préviennent le client.

const test = require('node:test');
const assert = require('node:assert');
const s = require('./simulation');
const a = require('./acteurs');
const { brancher, commande } = require('./commun');

brancher();

const famille = (fid) => s.lire(`families/${fid}`);
const mailsA = (email) => s.boite.filter((m) => m.a === email);
const casses = () => [...s.stripe.etat.paiements.values()].filter((p) => p.metadata && p.metadata.casse);
const PHOTO = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(400, 7)]).toString('base64');

async function finDeContratRendue(paul, manquants = [], { carteExpiree = false } = {}) {
  const t = await a.tablettePreparee();
  const { abonnement: id } = await a.commanderEtPayer({ email: paul.email });
  await a.preparerEtEnvoyer(id, t);
  s.avancer(2);
  await a.afficherCode(t);
  const fid = await a.installer(paul, t);
  assert.strictEqual((await famille(fid)).abonnement.statut, 'actif');
  s.avancer(31);
  s.stripe.finirEssai(id);
  await s.calme();
  const { le } = await s.appeler('resilierAbonnement', { fid }, paul);
  await s.calme();
  s.avancer((le - Date.now()) / s.JOUR + 0.1);
  s.stripe.arreterALaDate(id);
  await s.calme();
  if (carteExpiree) s.stripe.carteExpiree(id);
  await s.appeler('tabletteRendue', { commande: id, manquants }, a.TANGUY);
  await s.calme();
  return { id, fid, t };
}

// Le jeton du lien n'existe que dans l'e-mail (la base n'en garde que l'empreinte).
const jetonDuMail = (email) => {
  const liens = mailsA(email).map((x) => /\/casse\?c=[^\s&]+&j=([0-9a-f]{32})/.exec(x.texte || '')).filter(Boolean);
  return liens.at(-1)[1];
};

const annoncer = (id, extra = {}) => s.appeler('gestionCasse', { action: 'annoncer', commande: id, cas: ['ecran'], photos: [PHOTO], ...extra }, a.TANGUY);

test('casse : e-mail avec photo d\'abord, rien avant 14 jours, puis un seul prélèvement de 130 €', async () => {
  const paul = await s.compte('Paul', 'paul@exemple.fr');
  const { id } = await finDeContratRendue(paul);

  // Sans photo ni cas : refusé, rien n'est envoyé.
  s.boite.length = 0;
  await assert.rejects(annoncer(id, { photos: [] }), /au moins une photo/);
  await assert.rejects(annoncer(id, { cas: [] }), /Cochez ce qui est cassé/);
  assert.strictEqual(mailsA(paul.email).length, 0);

  const r = await annoncer(id, { cas: ['ecran', 'coque'] });
  assert.strictEqual(r.montant, 13000, 'deux cas sur la tablette : 130 € une fois');
  const mails = mailsA(paul.email);
  assert.strictEqual(mails.length, 1);
  assert.match(mails[0].sujet, /tablette Papote nous est revenue abîmée/);
  const jeton = jetonDuMail(paul.email);
  assert.match(mails[0].texte, /130 € seront prélevés le/);
  assert.match(mails[0].texte, /écran fissuré/i);
  assert.match(mails[0].texte, /https:\/\/mapapote\.fr\/casse\?c=/);
  assert.deepStrictEqual(mails[0].pieces, ['photo-1.jpg']);
  const c = (await commande(id)).casse;
  assert.strictEqual(c.statut, 'annoncee');
  assert.strictEqual(c.photos.length, 1);
  assert.ok(s.fichiersGardes.some((f) => f.startsWith(`gestion/casses/${id}/`)));

  // Double « Facturer la casse » : refusé.
  await assert.rejects(annoncer(id), /déjà en cours/);
  assert.strictEqual(mailsA(paul.email).length, 1);

  // 13 jours : rien.
  s.avancer(13);
  await s.tache('restitutions');
  await s.calme();
  assert.strictEqual(casses().length, 0);

  // 14 jours passés : prélevé une fois, même si la tâche repasse.
  s.avancer(1.1);
  s.boite.length = 0;
  await s.tache('restitutions');
  await s.calme();
  await s.tache('restitutions');
  await s.calme();
  assert.strictEqual(casses().length, 1);
  assert.strictEqual(casses()[0].amount, 13000);
  assert.match(casses()[0].description, /non rendu/, 'facturé chaque nuit comme le matériel non rendu');
  assert.strictEqual((await commande(id)).casse.statut, 'prelevee');
  assert.strictEqual(mailsA(paul.email).filter((m) => /prélèvement de 130 €/.test(m.sujet)).length, 1);

  // Le client conteste après coup : Tanguy rembourse, le client est prévenu.
  const p = await s.requete('contesterCasse', { corps: { c: id, j: jeton, message: 'Elle était déjà comme ça' } });
  assert.strictEqual(p.statut, 200);
  assert.strictEqual(p.json.statut, 'prelevee');
  assert.deepStrictEqual((await s.appeler('gestionDonnees', {}, a.TANGUY)).casseAFaire.map((l) => l.commande), [id]);
  await s.appeler('gestionCasse', { action: 'rembourser', commande: id }, a.TANGUY);
  assert.strictEqual((await commande(id)).casse.statut, 'remboursee');
  assert.ok(mailsA(paul.email).some((m) => /130 € vous sont remboursés/.test(m.sujet)));
  await s.calme();
});

test('casse contestée par le lien : jamais prélevée toute seule ; « Annuler » prévient le client', async () => {
  const paul = await s.compte('Paul', 'paul@exemple.fr');
  const { id } = await finDeContratRendue(paul);
  await annoncer(id, { cas: ['chargeur', 'cable'] });
  assert.strictEqual((await commande(id)).casse.montant, 1000);
  const jeton = jetonDuMail(paul.email);

  // Ouvrir le lien (antivirus) ne conteste pas : il mène à la page.
  const g = await s.requete('contesterCasse', { query: { c: id, j: jeton } });
  assert.strictEqual(g.statut, 303);
  assert.match(g.redirection, /casse\.html\?c=/);
  assert.strictEqual((await commande(id)).casse.statut, 'annoncee');
  // Mauvais jeton : refusé.
  assert.strictEqual((await s.requete('contesterCasse', { corps: { c: id, j: 'a'.repeat(32) } })).statut, 404);

  s.boite.length = 0;
  const p = await s.requete('contesterCasse', { corps: { c: id, j: jeton, message: 'Le câble marchait' } });
  assert.strictEqual(p.json.statut, 'contestee');
  assert.ok(s.boite.some((m) => m.a === 'contact@mapapote.fr' && /Casse contestée/.test(m.sujet)), 'Tanguy prévenu');
  // Deux fois : une seule alerte.
  await s.requete('contesterCasse', { corps: { c: id, j: jeton } });
  assert.strictEqual(s.boite.filter((m) => /Casse contestée/.test(m.sujet)).length, 1);

  s.avancer(20);
  await s.tache('restitutions');
  await s.calme();
  assert.strictEqual(casses().length, 0, 'contestée : rien de prélevé');

  s.boite.length = 0;
  await s.appeler('gestionCasse', { action: 'annuler', commande: id }, a.TANGUY);
  assert.strictEqual((await commande(id)).casse.statut, 'annulee');
  assert.ok(mailsA(paul.email).some((m) => /Rien ne sera prélevé/.test(m.sujet)));
  await s.calme();
});

test('casse contestée par e-mail puis « Prélever quand même » ; carte refusée = échec et Tanguy prévenu', async () => {
  const paul = await s.compte('Paul', 'paul@exemple.fr');
  const { id } = await finDeContratRendue(paul);
  await annoncer(id);
  // Avant les 14 jours, « Prélever » n'est pas permis.
  await assert.rejects(s.appeler('gestionCasse', { action: 'prelever', commande: id }, a.TANGUY), /Pas avant le/);
  await s.appeler('gestionCasse', { action: 'contestee', commande: id, message: 'Réponse par e-mail' }, a.TANGUY);
  assert.strictEqual((await commande(id)).casse.statut, 'contestee');

  // Contestée : toujours pas avant la date promise dans l'e-mail.
  await assert.rejects(s.appeler('gestionCasse', { action: 'prelever', commande: id }, a.TANGUY), /Pas avant le/);
  s.avancer(14.1);
  s.stripe.carteExpiree(id);
  s.boite.length = 0;
  await assert.rejects(s.appeler('gestionCasse', { action: 'prelever', commande: id }, a.TANGUY), /non autorisé par la banque/);
  assert.strictEqual((await commande(id)).casse.statut, 'echec');
  assert.ok(s.boite.some((m) => m.a === 'contact@mapapote.fr' && /Casse non prélevée/.test(m.sujet)));
  assert.strictEqual(casses().length, 0);
  await s.calme();
});

test('casse refusée : élément manquant, commande offerte, e-mail non parti', async () => {
  const paul = await s.compte('Paul', 'paul@exemple.fr');
  const { id } = await finDeContratRendue(paul, ['cable']);
  await assert.rejects(annoncer(id, { cas: ['chargeur', 'cable'] }), /Le câble est noté manquant/);

  // E-mail en panne : rien n'est annoncé, on peut recommencer.
  s.reglages.mailsEnPanne = 1;
  await assert.rejects(annoncer(id), /e-mail au client n'est pas parti/);
  assert.strictEqual((await commande(id)).casse, undefined);
  await annoncer(id);
  assert.strictEqual((await commande(id)).casse.statut, 'annoncee');

  // L'e-mail est accepté puis rejeté par la boîte du client : rien n'est prélevé tout seul, ligne « À faire ».
  await s.db.doc(`commandes/${id}`).update({ mailErreur: 'Adresse inconnue', mailErreurLe: s.Timestamp.fromMillis(Date.now()) });
  s.avancer(15);
  await s.tache('restitutions');
  await s.calme();
  assert.strictEqual(casses().length, 0, 'e-mail non remis : rien de prélevé');
  assert.match((await s.appeler('gestionDonnees', {}, a.TANGUY)).casseAFaire.map((l) => l.texte).join(' '), /pas arrivé/);

  await s.db.doc(`commandes/${id}`).update({ offerte: true, casse: s.FieldValue.delete() });
  await assert.rejects(annoncer(id), /offerte/);
  await s.calme();
});

test('colis reçu cassé et sans chargeur, 5 € refusés par la carte : la casse se facture quand même, jamais deux fois le même élément', async () => {
  const paul = await s.compte('Paul', 'paul@exemple.fr');
  const { id } = await finDeContratRendue(paul, ['chargeur'], { carteExpiree: true });
  const r = (await commande(id)).restitution;
  assert.deepStrictEqual([r.statut, Boolean(r.recueLe)], ['echec', true]);
  await assert.rejects(annoncer(id, { cas: ['chargeur'] }), /Le chargeur est noté manquant/);
  assert.strictEqual((await annoncer(id)).montant, 13000);
  await s.calme();

  // « Matériel reçu » retouché en cochant aussi la tablette : refusé, elle est déjà facturée cassée.
  s.stripe.carteChangee(id);
  await assert.rejects(s.appeler('tabletteRendue', { commande: id, manquants: ['chargeur', 'tablette'] }, a.TANGUY), /déjà facturée pour cet élément \(tablette\)/);
  assert.strictEqual((await s.appeler('tabletteRendue', { commande: id, manquants: ['chargeur'] }, a.TANGUY)).ok, true);
  await s.calme();
  assert.strictEqual((await commande(id)).casse.statut, 'annoncee', 'la casse annoncée suit son cours');
  s.avancer(15);
  await s.tache('restitutions');
  await s.calme();
  assert.deepStrictEqual(casses().map((p) => p.amount), [13000]);
  const materiel = [...s.stripe.etat.paiements.values()].filter((p) => /non rendu/.test(p.description || '')).map((p) => p.amount);
  assert.deepStrictEqual(materiel, [500, 13000]);
});

test('code promo à 100 % pour toujours : l\'admin sait que la casse ne se facture pas', async () => {
  const paul = await s.compte('Paul', 'paul@exemple.fr');
  const { id } = await finDeContratRendue(paul);
  const ligne = async () => (await s.appeler('gestionDonnees', {}, a.TANGUY)).commandes.find((c) => c.id === id);
  assert.strictEqual((await ligne()).materielOffert, false);
  await s.db.doc(`commandes/${id}`).update({ codePromo: { code: 'MAMIE2', pourcent: 100, duree: 'forever' } });
  assert.strictEqual((await ligne()).materielOffert, true);
});
