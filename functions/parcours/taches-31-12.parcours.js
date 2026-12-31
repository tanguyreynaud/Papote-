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

const enVrai = async (faire) => {
  const cle = process.env.STRIPE_SECRET;
  process.env.STRIPE_SECRET = 'sk_live_simulation';
  try { return await faire(); } finally { process.env.STRIPE_SECRET = cle; }
};

test('livres du mois : 0 € en mode test, même avec un abonnement d\'essai en cours ; les dépenses restent ; comptés avec la vraie clé', async () => {
  await paye('paul@exemple.fr');
  const { cle, jours } = moisDe(Date.now());
  await s.db.collection('depenses').add({ date: s.Timestamp.fromMillis(Date.now()), montant: 1234, libelle: 'Achat', categorie: 'logiciels', fournisseur: 'Vendeur' });
  s.avancer(jours);
  const cloturer = async () => {
    await s.appeler('gestionCloturer', { mois: cle }, a.TANGUY);
    await s.calme();
    const m = s.boite.filter((x) => x.a === 'contact@mapapote.fr' && /ivres/.test(x.sujet)).pop();
    return { texte: m.texte, fiche: (await s.lire('gestion/archives')).mois[cle] };
  };
  const essai = await cloturer();
  assert.match(essai.texte, /Recettes : 0 ligne, 0,00/);
  assert.match(essai.texte, /mode test/i);
  assert.match(essai.texte, /Achats : 1 ligne, 12,34/);
  assert.deepStrictEqual(essai.fiche.controle, [], 'pas de fausse alerte sur les factures d\'essai');
  const vrai = await enVrai(cloturer);
  assert.match(vrai.texte, /Recettes : 1 ligne, 29,90/);
  assert.doesNotMatch(vrai.texte, /mode test/i);
});

test('récap du lundi : 0 € en mode test, compté avec la vraie clé', async () => {
  await paye('rose@exemple.fr');
  const recap = async () => {
    s.boite.length = 0;
    await s.tache('gestionRecap');
    await s.calme();
    return s.boite.find((m) => m.a === 'contact@mapapote.fr').texte;
  };
  assert.doesNotMatch(await recap(), /29,90/);
  assert.match(await enVrai(recap), /29,90 € encaissés/);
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

test('attestations coupées dans l\'admin : la copie des factures passe quand même, sans erreur', async () => {
  await require('../interrupteurs').couper(s.db, 'attestations', 'Tanguy');
  await s.tache('gestionCopieVentes');
});
