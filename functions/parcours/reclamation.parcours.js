// Client disparu (Tanguy, 30/12) : tablette jamais rendue et mois impayés, matériel refusé. La fiche du client donne la somme,
// les papiers et les étapes ; rien n'est envoyé au client par ces gestes.
const test = require('node:test');
const assert = require('node:assert');
const s = require('./simulation');
const a = require('./acteurs');
const { brancher, commande } = require('./commun');

brancher();
const appel = (id, data, qui = a.TANGUY) => s.appeler('gestionReclamation', { commande: id, ...data }, qui);

async function disparu() {
  const paul = await s.compte('Paul', 'paul@exemple.fr');
  const t = await a.tablettePreparee();
  const { abonnement: id } = await a.commanderEtPayer({ email: paul.email });
  await a.preparerEtEnvoyer(id, t);
  s.avancer(2);
  await a.afficherCode(t);
  const fid = await a.installer(paul, t);
  s.avancer(31);
  s.stripe.finirEssai(id);
  await s.calme();
  s.avancer(30);
  s.stripe.banqueRefusePrelevement(id);
  await s.calme();
  s.avancer(8);
  await s.tache('finDeGrace');
  await s.calme();
  s.avancer(30.1);
  await s.tache('restitutions');
  await s.calme();
  assert.strictEqual((await appel(id, { action: 'lire' })).visible, false, 'pas encore à réclamer');
  const ab = (await s.lire(`families/${fid}`)).abonnement;
  s.avancer((ab.resiliationLe.toMillis() - Date.now()) / s.JOUR + 0.1);
  s.stripe.arreterALaDate(id);
  await s.calme();
  s.stripe.carteExpiree(id);
  s.avancer(31);
  await s.tache('restitutions');
  await s.calme();
  assert.strictEqual((await commande(id)).restitution.statut, 'echec');
  return { id, paul };
}

test('réclamation : somme juste, appel, lettre, 15 jours, plainte et tribunal ; aucun e-mail au client', async () => {
  const { id, paul } = await disparu();
  s.boite.length = 0;
  let d = await appel(id, { action: 'lire' });
  assert.deepStrictEqual([d.visible, d.total, d.materiel, d.siRendu, d.gardee], [true, 22990, 20000, 2990, true]);

  await appel(id, { action: 'noter', quoi: 'appel', qui: 'payeur', resultat: 'sans-reponse' });
  await appel(id, { action: 'noter', quoi: 'appel', qui: 'payeur', resultat: 'sans-reponse' });
  const c1 = await commande(id);
  assert.strictEqual(c1.reclamation.appels.length, 1, 'double appui : un seul appel noté');
  assert.strictEqual(c1.relances.slice(-1)[0].resultat, 'sans-reponse');

  await appel(id, { action: 'noter', quoi: 'adresse', adresse: { prenom: 'Paul', nom: 'Durand', ligne1: '12 rue des Lilas', cp: '07000', ville: 'Privas' } });
  await assert.rejects(appel(id, { action: 'noter', quoi: 'adresse', adresse: { nom: 'Durand', ligne1: 'x', cp: '7', ville: 'Privas' } }), /code postal/);
  const lettre = await appel(id, { action: 'document', quoi: 'lettre' });
  assert.match(Buffer.from(lettre.contenu, 'base64').toString('latin1'), /^%PDF/);
  await assert.rejects(appel(id, { action: 'document', quoi: 'tribunal' }), /lettre recommandée/);
  await appel(id, { action: 'noter', quoi: 'lettre', numero: '1A 234 567 8901 2' });
  await assert.rejects(appel(id, { action: 'noter', quoi: 'plainte' }), /15 jours/);

  s.avancer(4);
  await appel(id, { action: 'noter', quoi: 'resultat', resultat: 'signee' });
  s.avancer(15.1);
  await assert.rejects(appel(id, { action: 'document', quoi: 'plainte' }), /ville du tribunal/);
  await appel(id, { action: 'noter', quoi: 'tribunal-ville', ville: 'Privas' });
  for (const quoi of ['plainte', 'tribunal']) assert.match((await appel(id, { action: 'document', quoi })).nom, /Paul Durand\.pdf$/);
  await appel(id, { action: 'noter', quoi: 'plainte' });
  d = await appel(id, { action: 'noter', quoi: 'tribunal' });
  assert.ok(d.plainte && d.tribunal);
  assert.strictEqual((await commande(id)).reclamation.tribunal.montant, 22990);

  // Notée par erreur : la dernière redevient à faire. Fermée, puis reprise.
  assert.strictEqual((await appel(id, { action: 'noter', quoi: 'annuler' })).tribunal, null);
  assert.ok((await appel(id, { action: 'noter', quoi: 'fermer', motif: 'regle' })).ferme);
  assert.strictEqual((await appel(id, { action: 'noter', quoi: 'rouvrir' })).ferme, null);
  await s.calme();
  assert.strictEqual(s.boite.filter((m) => m.a === paul.email).length, 0, 'aucun e-mail au client');
});

test('réclamation : réservée à l\'admin', async () => {
  const paul = await s.compte('Paul', 'paul@exemple.fr');
  await assert.rejects(appel('sub_x', { action: 'lire' }, paul));
});
