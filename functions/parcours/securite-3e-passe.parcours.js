// Passe sécurité du 01/01 : une personne retirée de l'admin garde son badge une heure. Elle ne lit ni ne change plus rien,
// dans les fonctions communes avec l'appli des proches et les tâches automatiques comprises.

const test = require('node:test');
const assert = require('node:assert');
const s = require('./simulation');
const a = require('./acteurs');
const { brancher, commande } = require('./commun');

brancher();

const REFUS = /ne comprend pas/;
const appel = (nom, data, auth) => s.enFonction(nom, () => s.fonctions[nom].run({ data, auth, rawRequest: { headers: {} } }));

test('personne retirée de l\'admin : son ancien badge ne lit plus les factures, les commandes ni les cartes SIM, et ne coupe plus les tâches', async () => {
  const { abonnement } = await a.commanderEtPayer({ email: 'rose@exemple.fr', nom: 'Rose Cliente' });
  const { fid } = await commande(abonnement);
  const lea = await s.compte('Lea', 'lea.admin@exemple.fr');
  const auth = { uid: lea.uid, token: { email: lea.email, email_verified: true, admin: true, espaces: ['exploitation', 'stock', 'compta'], responsable: true } };
  await s.appeler('adminPersonnes', { action: 'ajouter', prenom: 'Léa', email: lea.email, responsable: true }, a.TANGUY);
  assert.ok(Array.isArray((await appel('facturesFamille', { fid }, auth)).factures), 'en poste : ça marche');
  await appel('gestionTache', { action: 'couper', id: 'photos' }, auth);
  await appel('gestionTache', { action: 'rallumer', id: 'photos' }, auth);
  await s.appeler('adminPersonnes', { action: 'retirer', email: lea.email }, a.TANGUY);
  const echappes = [];
  for (const [nom, data] of [
    ['gestionTache', { action: 'couper', id: 'photos' }],
    ['facturesFamille', { fid }],
    ['finDeContrat', { fid }],
    ['renvoyerTablette', { fid }],
    ['resilierAbonnement', { fid }],
    ['gestionCommande', { commande: abonnement }],
    ['gestionCommande', { commande: abonnement, action: 'lister' }],
    ['gestionSim', { action: 'simEtat' }],
    ['gestionParcours', { type: 'envoi', commande: abonnement }],
    ['tabletteEnvoyee', { action: 'reveil', commande: abonnement }],
    ['reserverTablette', { code: 'ABCDEFGH', prenom: 'Léa' }],
  ]) {
    const r = await appel(nom, data, auth).then(() => 'passé', (e) => (REFUS.test(e.message) ? 'refusé' : e.message));
    if (r !== 'refusé') echappes.push(`${nom} ${data.action || ''} : ${r}`);
  }
  assert.deepStrictEqual(echappes, []);
  assert.ok((await s.appeler('facturesFamille', { fid }, a.TANGUY)).factures, 'le propriétaire, sans fiche, passe toujours');
});
