// De la commande à la première connexion de celui qui a payé (Tanguy, 09/12) : connecté tout seul depuis la page
// « Merci », bouton des e-mails qui connecte directement, et lui seul devient responsable tout seul.
// Lancer : « npm run parcours » dans functions/.

const test = require('node:test');
const assert = require('node:assert');
const admin = require('firebase-admin');
const s = require('./simulation');
const a = require('./acteurs');

const { brancher, commande } = require('./commun');

brancher();

const billetDe = (lien) => new URL(lien).searchParams.get('billet');

test('page « Merci » : celui qui vient de payer, inconnu de Papote, est connecté par son billet, une seule fois', async () => {
  const email = 'nouvelle.cliente@exemple.fr';
  const { session, abonnement } = await a.commanderEtPayer({ email, nom: 'Nadia Neuve' });
  const c = await commande(abonnement);
  assert.ok(c.famillePreparee && c.fid, 'famille préparée au paiement');
  const merci = await s.requete('codeCommande', { query: { session } });
  const billet = billetDe(merci.json.famille);
  assert.match(billet, /^[a-f0-9]{32}\.[A-Za-z0-9_-]{40,50}$/);
  assert.strictEqual(new URL(merci.json.famille).searchParams.get('email'), email, 'adresse déjà remplie si le billet ne sert pas');
  // Page rechargée : un nouveau billet, l'ancien ne vaut plus rien.
  const billet2 = billetDe((await s.requete('codeCommande', { query: { session } })).json.famille);
  assert.notStrictEqual(billet2, billet);
  assert.deepStrictEqual(await s.appeler('connexionParBillet', { billet }), { ok: false }, 'billet remplacé');
  assert.deepStrictEqual(await s.appeler('connexionParBillet', { billet: `${billet2.split('.')[0]}.${'A'.repeat(43)}` }), { ok: false }, 'faux billet');
  await assert.rejects(admin.auth().getUserByEmail(email), /no user record/i, 'aucun compte créé par un billet refusé');

  const r = await s.appeler('connexionParBillet', { billet: billet2 });
  assert.ok(r.jeton, 'connexion donnée');
  const compte = await admin.auth().getUserByEmail(email);
  assert.strictEqual(compte.emailVerified, true);
  assert.deepStrictEqual(compte.customClaims, { billet: true, billetFid: c.fid }, 'marque « billet » : la boîte e-mail n\'est pas encore prouvée');
  assert.ok((await commande(abonnement)).billetServiLe, 'noté sur la commande');
  assert.deepStrictEqual(await s.appeler('connexionParBillet', { billet: billet2 }), { ok: false }, 'une seule fois');
  assert.strictEqual(billetDe((await s.requete('codeCommande', { query: { session } })).json.famille), null, 'plus de billet ensuite');

  // Elle entre dans sa famille par son invitation et en devient responsable.
  const nadia = { uid: compte.uid, email, prenom: 'Nadia' };
  await a.entrerParInvitation(nadia, c.fid);
  assert.strictEqual((await s.lire(`families/${c.fid}`)).createdBy, compte.uid);

  // Passe sécurité 10/12 : tant que la boîte n'est pas prouvée, pas de commande rattachée « par mon adresse » (une
  // autre commande en attente à cette adresse n'est peut-être pas la sienne) ; le numéro de commande marche.
  await assert.rejects(s.appeler('rattacherCommande', { fid: c.fid }, { ...nadia, billet: true }), /numéro de la commande/);

  // Plus tard, elle touche le bouton d'un e-mail (preuve de la boîte) : la marque tombe, connexion neuve.
  // Le téléphone Android enregistré sous l'ancienne connexion part avec elle (il recevrait une connexion à chaque appel).
  const push = s.db.doc(`families/${c.fid}/members/${compte.uid}/private/push`);
  await push.set({ tokens: ['navigateur'], natifs: ['android'] });
  const natif = (token) => s.fonctions.jetonAppelNatif.run({ auth: { uid: compte.uid, token }, data: {} });
  const ancien = { email, email_verified: true, auth_time: Math.floor(Date.now() / 1000), firebase: { sign_in_provider: 'custom' } };
  assert.deepStrictEqual(await natif({ ...ancien, billet: true }), { connexion: null }, 'boîte pas encore prouvée');
  const f = require('../connexion').creerBoiteProuvee({ db: s.db, auth: admin.auth(), logger: console });
  const jeton = (par, code) => ({ data: code ? { code } : {}, auth: { uid: compte.uid, token: { email, email_verified: true, billet: true, firebase: { sign_in_provider: par } } } });
  assert.deepStrictEqual(await f(jeton('custom')), { ok: false }, 'la connexion par billet ne prouve rien');
  assert.deepStrictEqual(await f(jeton('password')), { ok: false }, 'un mot de passe non plus (boite-prouvee.parcours.js)');
  await s.appeler('lienConnexion', { email, retour: 'https://app.mapapote.fr/?lien=1' });
  const code = /oobCode=([\w-]+)/.exec(s.boite.filter((m) => m.a === email).pop().texte)[1];
  assert.ok((await f(jeton('password', code))).jeton);
  const apres = await admin.auth().getUserByEmail(email);
  assert.ok(!apres.customClaims || !apres.customClaims.billet, 'marque retirée');
  assert.ok(apres.tokensValidAfterTime, 'connexions d\'avant fermées');
  assert.deepStrictEqual((await push.get()).data(), { tokens: ['navigateur'] });
  assert.ok((await s.lire(`limites/fermeture-${compte.uid}`)).le);
  assert.deepStrictEqual(await natif({ ...ancien, auth_time: ancien.auth_time - 60 }), { connexion: null }, 'connexion d\'avant');
  assert.ok((await natif({ ...ancien, auth_time: ancien.auth_time + 60 })).connexion, 'connexion neuve');
});

test('page « Merci » : pas de billet plus d\'une heure après le paiement, ni pour une commande annulée', async () => {
  const email = 'tardif@exemple.fr';
  const { session, abonnement } = await a.commanderEtPayer({ email });
  await s.db.doc(`commandes/${abonnement}`).update({ expedition: 'annulee' });
  assert.strictEqual((await s.requete('codeCommande', { query: { session } })).json.famille, null, 'commande annulée : ni billet ni lien');
  await s.db.doc(`commandes/${abonnement}`).update({ expedition: 'a-preparer' });
  assert.ok(billetDe((await s.requete('codeCommande', { query: { session } })).json.famille));
  s.stripe.etat.sessions.get(session).created = Math.floor(Date.now() / 1000) - 3700;
  assert.strictEqual(billetDe((await s.requete('codeCommande', { query: { session } })).json.famille), null, 'plus d\'une heure après');
});

test('le premier venu par le QR de la tablette attend celui qui a payé : il ne devient plus responsable tout seul', async () => {
  const paul = await s.compte('Paul', 'paul.paie@exemple.fr');
  const aide = await s.compte('Chantal', 'aide.domicile@exemple.fr');
  const { abonnement } = await a.commanderEtPayer({ email: paul.email });
  const fid = (await commande(abonnement)).fid;
  s.boite.length = 0;

  // Chantal scanne le QR code affiché par la tablette : en attente, pas responsable.
  await a.rejoindre(aide, fid, { attente: true });
  await s.calme();
  let fam = await s.lire(`families/${fid}`);
  assert.strictEqual(fam.createdBy, null, 'toujours pas de responsable');
  assert.strictEqual((await s.lire(`families/${fid}/members/${aide.uid}`)).status, 'pending');
  await assert.rejects(s.appeler('nommerFamillePreparee', { fid, nom: 'Mamie' }, aide), /membres|responsables/);
  // Celui qui a payé est prévenu à l'adresse de sa commande, par un bouton qui le connecte directement.
  const demande = s.boite.filter((m) => m.a === paul.email && /veut rejoindre/.test(m.sujet));
  assert.strictEqual(demande.length, 1);
  assert.match(demande[0].sujet, /Chantal/);
  assert.match(demande[0].texte, /mode=signIn/);

  // Paul arrive ensuite : responsable, et c'est lui qui accepte.
  await a.entrerParInvitation(paul, fid);
  fam = await s.lire(`families/${fid}`);
  assert.strictEqual(fam.createdBy, paul.uid);
  assert.strictEqual((await s.lire(`families/${fid}/members/${aide.uid}`)).status, 'pending', 'Chantal attend toujours son accord');
});

test('nom du proche donné à la commande : la famille le porte dès le paiement, jamais « Votre proche » dans ce que lit la famille', async () => {
  const email = 'claire@exemple.fr';
  const { abonnement } = await a.commanderEtPayer({ email, nom: 'Claire Petit', proche: '  Mamie   Emma ' });
  const c = await commande(abonnement);
  const fam = await s.lire(`families/${c.fid}`);
  assert.strictEqual(fam.name, 'Mamie Emma');
  assert.strictEqual(fam.nomAChoisir, undefined, 'plus de nom à donner dans l\'appli');
  const inv = await s.lire(`families/${c.fid}/invitations/${email}`);
  assert.strictEqual(inv.familyName, 'Mamie Emma');
  assert.strictEqual(inv.prenom, 'Claire');
  // Commande sans nom (lien d'avant) : nom d'attente, et les phrases disent « votre proche » en minuscules.
  const { abonnement: sans } = await a.commanderEtPayer({ email: 'sans.nom@exemple.fr' });
  const fam2 = await s.lire(`families/${(await commande(sans)).fid}`);
  assert.strictEqual(fam2.nomAChoisir, true);
  const { nomOuProche, nomDonne, enTete, nomALaCommande } = require('../nom-famille');
  assert.strictEqual(nomOuProche(fam2), 'votre proche');
  assert.strictEqual(nomDonne(fam2), null);
  assert.strictEqual(nomOuProche(fam), 'Mamie Emma');
  assert.strictEqual(enTete(nomOuProche(fam2)), 'Votre proche');
  assert.strictEqual(nomALaCommande('<b>123</b>'), '');
  assert.strictEqual(nomALaCommande('x'.repeat(41)), '');
});
