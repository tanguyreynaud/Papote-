// Relecture : « Colis déposé », « Annuler », puis « Colis déposé » de nouveau avant la fin du délai : combien d'e-mails « en route » ?
process.env.PAPOTE_DELAI_MAIL_ENVOI = '3000';
const test = require('node:test');
const assert = require('node:assert');
const s = require('./simulation');
const a = require('./acteurs');
const { brancher } = require('./commun');
brancher();
const enRoute = (email) => s.boite.filter((m) => m.a === email && /en route/i.test(m.sujet)).length;
const attendre = (ms) => new Promise((r) => { setTimeout(r, ms); });
const deposer = async (id, t) => { await s.appeler('tabletteEnvoyee', { commande: id, suivi: '12345678', tablette: t.ref }, a.TANGUY); await s.appeler('gestionStock', { action: 'modifier', id: t.fiche, champs: { etat: 'envoyee', commande: id } }, a.TANGUY); };

// La préparation faite, sans aucun dépôt (comme acteurs.preparerEtEnvoyer, avant « Colis déposé »).
const pret = async (email) => {
  const t = await a.tablettePreparee();
  const { abonnement: id } = await a.commanderEtPayer({ email });
  await s.appeler('gestionStock', { action: 'modifier', id: t.fiche, champs: { commande: id } }, a.TANGUY);
  await a.simSurTablette(t);
  const faits = {};
  for (const cle of ['tablette', 'carton', 'enceinte-choix', 'fermer', 'feutre', 'etiquette']) {
    faits[cle] = Date.now();
    await s.appeler('gestionParcours', { type: 'envoi', commande: id, preparation: { etape: Object.keys(faits).length, faits, tablette: t.fiche, enceinte: 'non', suivi: '12345678' } }, a.TANGUY);
  }
  await s.calme();
  s.boite.length = 0;
  return { t, id };
};

test('dépôt puis annulation dans le délai : aucun e-mail « en route »', async () => {
  const { t, id } = await pret('p2@exemple.fr');
  const debut = Date.now();
  await deposer(id, t);
  console.log('   dépôt rendu en', Date.now() - debut, 'ms');
  await attendre(300);
  const r = await s.appeler('gestionReprendreColis', { commande: id }, a.TANGUY);
  await attendre(6000); await s.calme();
  console.log('   annulation :', JSON.stringify(r), '| à la fin :', (await s.lire(`commandes/${id}`)).expedition, '| e-mails :', s.boite.filter((m) => m.a === 'p2@exemple.fr').map((m) => m.sujet).join(' / ') || '(aucun)');
  assert.strictEqual(enRoute('p2@exemple.fr'), 0);
});

test('dépôt, annulation, nouveau dépôt dans le délai : un seul e-mail « en route »', async () => {
  const { t, id } = await pret('p1@exemple.fr');
  await deposer(id, t);
  await attendre(300);
  await s.appeler('gestionReprendreColis', { commande: id }, a.TANGUY);
  await attendre(300);
  await deposer(id, t);
  await attendre(9000); await s.calme();
  console.log('   à la fin :', (await s.lire(`commandes/${id}`)).expedition, '| e-mails « en route » :', enRoute('p1@exemple.fr'));
  assert.strictEqual(enRoute('p1@exemple.fr'), 1);
});

test('témoin : un dépôt sans annulation envoie bien un e-mail « en route »', async () => {
  const { t, id } = await pret('p3@exemple.fr');
  await deposer(id, t);
  await attendre(6000); await s.calme();
  assert.strictEqual(enRoute('p3@exemple.fr'), 1);
});
