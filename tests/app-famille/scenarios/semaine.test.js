const test = require('node:test');
const banc = require('../banc');
const { s, acteurs: a } = banc;
const payer0 = s.stripe.payerSession.bind(s.stripe); let tel = 10;
s.stripe.payerSession = (id, o) => payer0(id, { telephone: '+336123456' + (tel++), iban: 'FR76-' + tel, ...o });
const G = 'https://www.gstatic.com/firebasejs/12.19.0/';
s.FieldValue.serverTimestamp = () => s.Timestamp.fromMillis(Date.now());
banc.brancher();
const NOMS = ['Claire Dubois', 'Hugo Bernard', 'Sophie Morel', 'Marc Lefevre', 'Nadia Roche', 'Julien Faure', 'Elise Garnier', 'Thomas Girard', 'Camille Roux', 'Laurent Blanc', 'Ines Perrin', 'Paul Chevalier', 'Anne Robin', 'Karim Benali', 'Lucie Masson', 'Denis Fabre', 'Eva Colin', 'Remi Noel', 'Sarah Picard', 'Yves Marchand'];
let t;
async function admin() {
  if (t) await t.context.close().catch(() => {});
  await banc.admin.auth().createUser({ uid: a.TANGUY.uid, email: a.TANGUY.email, emailVerified: true, displayName: 'Tanguy' }).catch(() => {});
  const jeton = await banc.admin.auth().createCustomToken(a.TANGUY.uid, { admin: true });
  t = await banc.telephone('tanguy' + Math.random(), { largeur: 1280, hauteur: 900 });
  await t.context.route('**/version.json', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{}' }));
  await t.page.clock.install({ time: new Date(Date.now()) });
  await t.page.goto(`${banc.origine}/admin.html#accueil`);
  await t.page.evaluate(async ({ j, G }) => {
    const { getApp } = await import(`${G}firebase-app.js`); const { getAuth, signInWithCustomToken } = await import(`${G}firebase-auth.js`);
    await signInWithCustomToken(getAuth(getApp('admin')), j);
  }, { j: jeton, G });
  await t.page.locator('#dashboard').waitFor({ state: 'visible' });
}
async function voir(titre, commandes = []) {
  await s.calme(); await admin();
  await t.page.waitForFunction(() => document.querySelector('#a-faire') && !document.querySelector('#a-faire .fantome-ligne'), null, { timeout: 20000 });
  await t.page.waitForTimeout(1200);
  // toutes les pastilles
  const tout = t.page.locator('button, a', { hasText: /^Voir (les|la)/ }).filter({ visible: true }).first();
  if (await tout.count()) await tout.click().catch(() => {});
  await t.page.waitForTimeout(300);
  console.log(`\n@@ ${titre}\nECRAN: ` + (await t.page.locator('#a-faire').innerText()).replace(/\n+/g, ' | '));
  s.boite.length = 0;
  await s.appeler('gestionRecapMaintenant', {}, a.TANGUY).catch((e) => console.log('recap', e.message));
  const m = s.boite.find((x) => /à faire cette semaine/.test(x.sujet));
  console.log('RECAP: ' + (m ? m.texte.split('\n').filter(Boolean).slice(0, 30).join(' | ').slice(0, 1800) : 'pas de mail'));
  for (const id of commandes) {
    await t.page.goto(`${banc.origine}/admin.html#commande/${id}`); await t.page.waitForTimeout(900);
    console.log('FICHE: ' + (await t.page.locator('#dc-corps').innerText()).replace(/\n+/g, ' | ').slice(0, 330));
  }
  await t.page.screenshot({ path: `/tmp/cap/${titre.replace(/\W+/g, '-')}.png` });
}
const essai = async (nom, f) => { try { return await f(); } catch (e) { console.log(`!! ${nom} : ${e.message}`); return null; } };
test('semaine', async () => {
  await s.db.doc('gestion/reglages').set({ expediteur: { nom: 'Papote', adresse: '1 rue de test', cp: '07000', ville: 'Privas' }, seuilTablettes: 3, seuilSim: 3 }, { merge: true });
  const T = []; for (let i = 0; i < 18; i += 1) T.push(await a.tablettePreparee());
  const C = [];
  for (let i = 0; i < 20; i += 1) {
    const p = await s.compte(NOMS[i].split(' ')[0], `c${i}@exemple.fr`);
    const { abonnement } = await a.commanderEtPayer({ email: p.email, nom: NOMS[i], proche: `Mamie ${NOMS[i].split(' ')[0]}`, carte: true });
    C.push({ p, id: abonnement, nom: NOMS[i] }); s.avancer(0.2);
  }
  await voir('1 vingt commandes en 4 jours');
  for (let i = 0; i < 12; i += 1) { await a.preparerEtEnvoyer(C[i].id, T[i], `1234567${i}`); C[i].t = T[i]; }
  s.avancer(6); await essai('retards', () => s.fonctions ? s.tache('rappels') : null);
  await voir('2 huit commandes attendent depuis 8 jours', [C[12].id]);
  for (let i = 0; i < 12; i += 1) if (i !== 8) { await essai('install ' + i, async () => { await a.afficherCode(T[i]); C[i].fid = await a.installer(C[i].p, T[i]); await a.allumer(T[i]); }); }
  for (let i = 12; i < 18; i += 1) { await a.preparerEtEnvoyer(C[i].id, T[i], `1234567${i}`); C[i].t = T[i]; }
  await voir('3 plus de tablette, deux commandes restent', [C[8].id, C[18].id]);
  // colis perdu
  await essai('perdu', () => s.appeler('gestionReprendreColis', { commande: C[8].id, perdu: true }, a.TANGUY));
  await voir('4 colis perdu note', [C[8].id]);
  // panne : remplacement
  const n = await a.tablettePreparee(); await a.simSurTablette(n);
  await essai('panne', () => s.appeler('gestionStock', { action: 'remplacer', commande: C[1].id, element: 'tablette', nouveau: n.fiche, raison: 'panne', motif: 'ecran noir' }, a.TANGUY));
  await voir('5 panne declaree, etiquette de retour pas envoyee', [C[1].id]);
  await essai('etiq', () => s.appeler('gestionEtiquette', { commande: C[1].id, sens: 'retour' }, a.TANGUY));
  s.avancer(3);
  await essai('recue', () => s.appeler('gestionStock', { action: 'remplacer', commande: C[1].id, element: 'tablette', nouveau: n.fiche, raison: 'panne', ancienneRecue: true }, a.TANGUY));
  await voir('6 panne recue, la nouvelle tablette n est pas partie', [C[1].id]);
  // casse chez le client
  const n2 = await a.tablettePreparee(); await a.simSurTablette(n2);
  await essai('casse', () => s.appeler('gestionStock', { action: 'remplacer', commande: C[2].id, element: 'tablette', nouveau: n2.fiche, raison: 'casse', motif: 'tombee' }, a.TANGUY));
  s.avancer(6);
  await voir('7 casse payante, remplacante pas partie depuis 6 jours', [C[2].id, C[1].id]);
  await essai('nuit', () => s.appeler('gestionAutomatiser', {}, a.TANGUY));
  console.log('ETATS apres nuit', n.ref, (await s.lire('stock/' + n.fiche)).etat, n2.ref, (await s.lire('stock/' + n2.fiche)).etat, JSON.stringify((await s.lire('commandes/' + C[2].id)).remplacement));
  await voir('7b apres la nuit', [C[2].id, C[1].id]);
  // retractation + retour
  await essai('retracter', () => s.appeler('retracter', { fid: C[3].fid }, C[3].p));
  await voir('8 changement d avis', [C[3].id]);
  await essai('rendue', () => s.appeler('tabletteRendue', { commande: C[3].id, manquants: ['sim', 'chargeur'] }, a.TANGUY));
  await voir('9 tablette rendue sans sim ni chargeur', [C[3].id]);
  // question
  await essai('decl', () => s.db.collection('declarations').add({ type: 'remarque', texte: 'Peut-on agrandir les photos ?', nom: 'Anne', creeLe: s.Timestamp.fromMillis(Date.now()), statut: 'nouvelle' }));
  s.avancer(20);
  await voir('10 vingt jours apres');
  await t.context.close(); t = null;
});
