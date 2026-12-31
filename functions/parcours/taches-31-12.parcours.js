// Passe du 31/12 sur ce que le serveur fait tout seul : les livres du mois et le récap du lundi ne comptent pas les
// essais effacés, une partie en erreur se voit, une relance de panier n'arrive jamais la nuit.

const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');
let boiteEnPanne = false;
require.cache[require.resolve('imapflow', { paths: [path.join(__dirname, '..')] })] = { loaded: true, exports: { ImapFlow: class {
  async connect() { if (boiteEnPanne) throw Object.assign(new Error('refusé'), { authenticationFailed: true }); }
  async list() { return []; }
  async getMailboxLock() { return { release() {} }; }
  async search() { return []; }
  async logout() {}
  on() {}
  close() {}
} } };
Object.assign(process.env, { FACTURES_IMAP: 'imap.simulation:993:factures@mapapote.fr' });
const s = require('./simulation');
const a = require('./acteurs');
const heures = require('../heures');
const { brancher } = require('./commun');

brancher();

const paye = async (email) => {
  const c = await s.compte(email.split('@')[0], email);
  const { abonnement: id } = await a.commanderEtPayer({ email });
  s.avancer(31);
  s.stripe.finirEssai(id);
  await s.calme();
  return { c, id };
};
const moisDe = (ms) => {
  const d = new Date(ms + 3600e3);
  return { cle: `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`, jours: (Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 2, 12) - ms) / s.JOUR };
};

test('livres du mois : une commande d\'essai effacée ne compte plus, une commande gardée compte', async () => {
  const { id } = await paye('paul@exemple.fr');
  const { cle, jours } = moisDe(Date.now());
  s.avancer(jours);
  const cloturer = async () => {
    await s.appeler('gestionCloturer', { mois: cle }, a.TANGUY);
    await s.calme();
    return s.boite.filter((m) => m.a === 'contact@mapapote.fr' && /ivres/.test(m.sujet)).pop();
  };
  const avant = await cloturer();
  assert.match(avant.texte, /29,90/, 'commande présente : comptée');
  assert.match(avant.texte, /mode test/i, 'Stripe en test : dit dans l\'e-mail');
  await s.db.doc(`commandes/${id}`).delete();
  const apres = await cloturer();
  assert.doesNotMatch(apres.texte, /29,90/, 'commande d\'essai effacée : plus comptée');
});

test('récap du lundi : une commande d\'essai effacée ne compte plus', async () => {
  const { id } = await paye('rose@exemple.fr');
  await s.db.doc(`commandes/${id}`).delete();
  s.boite.length = 0;
  await s.tache('gestionRecap');
  await s.calme();
  const recap = s.boite.find((m) => m.a === 'contact@mapapote.fr');
  assert.ok(recap);
  assert.doesNotMatch(recap.texte, /29,90/);
});

test('ménage en erreur : la tâche du matin est dite ratée, les rappels partent quand même', async () => {
  const menage = require('../menage');
  const vrai = menage.menageQuotidien;
  menage.menageQuotidien = async () => { throw new Error('panne d\'essai'); };
  try {
    await assert.rejects(() => s.tache('rappelsJumelage'), /panne d'essai/);
  } finally { menage.menageQuotidien = vrai; }
  await s.calme();
  assert.ok(s.erreurs.length && s.erreurs.every((e) => /panne d'essai/.test(e)));
  s.erreurs.length = 0; // la panne voulue
  await s.tache('rappelsJumelage');
});

test('relance de panier : jamais la nuit, au matin elle part', async () => {
  const email = 'nuit@exemple.fr';
  await a.tablettePreparee();
  await a.commanderSurLeSite({ email });
  s.avancer(2);
  try {
    heures._forcer(false);
    await s.tache('relancesPaniers');
    assert.strictEqual(s.boite.find((x) => x.a === email), undefined);
    heures._forcer(true);
    await s.tache('relancesPaniers');
    assert.ok(s.boite.find((x) => x.a === email));
  } finally { heures._forcer(true); }
});

test('boîte des factures illisible : la tâche est dite ratée, puis tout repart', async () => {
  boiteEnPanne = true;
  await assert.rejects(() => s.tache('gestionCourrier'), /mot de passe refusé/);
  boiteEnPanne = false;
  await s.tache('gestionCourrier');
});
