// Une journée de Tanguy dans l'admin (web/admin.html), par les vrais clics, avec les vraies fonctions serveur :
// le matin une commande à envoyer (« À faire », « Préparer l'envoi » étape par étape, colis déposé), l'après-midi
// une tablette qui revient (« Matériel reçu », remise en stock), et l'envoi refait sur un téléphone.
// Audit du 11/11/2026 : l'admin n'avait aucun test de bout en bout (seulement la galerie, sur un faux serveur).

const test = require('node:test');
const assert = require('node:assert');
const banc = require('../banc');
const g = require('../gestes');

const { s, acteurs: a } = banc;
const GSTATIC = 'https://www.gstatic.com/firebasejs/12.19.0/';

banc.brancher();
test.after(() => g.fermerTablettes());

// ---------- Faux Sendcloud : l'étiquette d'ENVOI (la simulation de functions/parcours ne connaît que les retours) ----------

const envois = []; // colis d'envoi payés chez Sendcloud pendant le scénario
const fetchSimulation = global.fetch;
global.fetch = async (url, options = {}) => {
  const u = String(url);
  if (u.startsWith('https://panel.sendcloud.sc/') && !s.sendcloud.panne) {
    const chemin = new URL(u).pathname.replace(/^\/api\/v[23]/, '');
    const corps = options.body ? JSON.parse(options.body) : null;
    const json = (c) => new Response(JSON.stringify(c), { status: 200, headers: { 'content-type': 'application/json' } });
    if (chemin === '/shipping-options' && !(corps.functionalities && corps.functionalities.returns)) {
      return json({ data: [{
        code: 'mondial_relay:point-relais', carrier: { code: 'mondial_relay' },
        functionalities: { last_mile: corps.to_service_point ? 'service_point' : 'home_delivery' },
        weight: { min: { value: '0', unit: 'kg' }, max: { value: '30', unit: 'kg' } },
      }] });
    }
    if (chemin === '/shipments/announce') {
      const id = s.sendcloud.prochain++;
      s.sendcloud.colis.set(id, { id, aller: true, statut: 1000, annule: false });
      envois.push({ id, corps });
      return json({ data: { parcels: [{ id, tracking_number: `MR00000${id}`, tracking_url: `https://suivi/MR00000${id}`, label_file: Buffer.from('%PDF faux').toString('base64') }] } });
    }
  }
  return fetchSimulation(url, options);
};
test.beforeEach(() => { envois.length = 0; });

// ---------- Gestes ----------

/** L'admin ouverte et connectée (badge administrateur), à l'heure de la simulation. */
async function ouvrirAdmin(nom, { hash = '#accueil', largeur = 1280, hauteur = 900 } = {}) {
  await banc.admin.auth().createUser({ uid: a.TANGUY.uid, email: a.TANGUY.email, emailVerified: true, displayName: 'Tanguy' }).catch(() => {});
  const jeton = await banc.admin.auth().createCustomToken(a.TANGUY.uid, { admin: true });
  const t = await banc.telephone(nom, { largeur, hauteur });
  await t.context.route('**/version.json', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{}' }));
  // Les fenêtres ouvertes par l'admin (PDF de l'étiquette) ne servent pas ici.
  t.context.on('page', (autre) => { if (autre !== t.page) autre.close().catch(() => {}); });
  await t.page.clock.install({ time: new Date(Date.now()) });
  await t.page.goto(`${banc.origine}/admin.html${hash}`);
  await t.page.evaluate(async ({ jeton: j, G }) => {
    const { getApp } = await import(`${G}firebase-app.js`);
    const { getAuth, signInWithCustomToken } = await import(`${G}firebase-auth.js`);
    await signInWithCustomToken(getAuth(getApp('admin')), j);
  }, { jeton, G: GSTATIC });
  await t.page.locator('#dashboard').waitFor({ state: 'visible' });
  await aFaire(t);
  return t;
}

/** Le texte de « À faire », une fois les données arrivées. */
async function aFaire(t) {
  await t.page.waitForFunction(() => document.querySelector('#a-faire') && !document.querySelector('#a-faire .fantome-ligne'), null, { timeout: 20_000 });
  // La liste est redessinée à chaque nouvelle donnée reçue (lignes remplacées, même texte). Un toucher qui tombe pile
  // pendant ce remplacement vise une ligne retirée et n'ouvre rien : WebKit, lots j et k (22/11), 30 s d'attente puis
  // échec. On attend donc que les lignes ne soient plus remplacées depuis 1 s avant de les lire ou de les toucher.
  await t.page.waitForFunction(() => {
    const premiere = document.querySelector('#a-faire').firstElementChild;
    const avant = window.__lignesAFaire;
    if (!avant || avant.premiere !== premiere) { window.__lignesAFaire = { premiere, depuis: performance.now() }; return false; }
    return performance.now() - avant.depuis > 1000;
  }, null, { timeout: 20_000, polling: 100 });
  return (await t.page.locator('#a-faire').innerText()).replace(/\n+/g, ' | ');
}

/** Retour à l'accueil, données relues. */
async function accueil(t) {
  await t.page.goto(`${banc.origine}/admin.html#accueil`);
  // On n'attend pas « load » : sur WebKit, une écoute Firestore encore ouverte l'a retardé au-delà de 30 s (lot h,
  // 21/11). Le tableau de bord visible, attendu juste après, dit que la page est prête.
  await t.page.reload({ waitUntil: 'domcontentloaded' });
  await t.page.locator('#dashboard').waitFor({ state: 'visible' });
  return aFaire(t);
}

const parcours = (t) => t.page.locator('dialog.parcours[open]');
const titreEtape = (t) => t.page.locator('.pc-corps h3').innerText();
const fenetre = (t) => t.page.locator('.dialog-back:not(.closing) .dialog');
const nbAppels = (nom) => banc.appels.filter((x) => x.nom === nom && !(x.data && x.data.action === 'reveil')).length;

/** Coche toutes les cases de l'étape (et chaque chose mise dans le carton). */
async function cocher(t) {
  for (const c of await t.page.locator('.pc-case input[type=checkbox], input.pc-requis').all()) if (!(await c.isChecked())) await c.click();
}

/** « C'est fait » : attend l'étape suivante, la fin du parcours ou le message d'erreur. Rend le message d'erreur. */
async function suivant(t, { double = false } = {}) {
  const avant = await t.page.locator('.pc-numero').innerText();
  const bouton = t.page.locator('.pc-suivant');
  if (double) await bouton.dblclick(); else await bouton.click();
  await t.page.waitForFunction((n) => {
    const d = document.querySelector('dialog.parcours');
    if (!d || !d.open) return true;
    if (!d.querySelector('.pc-erreur').hidden) return true;
    const e = d.querySelector('.pc-numero');
    return e && e.textContent !== n;
  }, avant, { timeout: 20_000 });
  const erreur = t.page.locator('.pc-erreur');
  return (await parcours(t).count()) && await erreur.isVisible() ? erreur.innerText() : '';
}

/**
 * Remplit l'étape affichée de « Préparer l'envoi » comme Tanguy. Depuis le 24/12, une étape réunit plusieurs parties
 * (5 étapes) : chaque partie présente à l'écran est remplie, dans l'ordre.
 */
async function remplirEtape(t, { tablette, lue = tablette.ref }) {
  const p = t.page;
  const titre = await titreEtape(t);
  const corps = p.locator('.pc-corps');
  if (await corps.locator('select[aria-label="Tablette"]').count()) {
    const choix = corps.locator('select[aria-label="Tablette"]');
    await choix.selectOption({ label: await choix.locator('option', { hasText: tablette.ref }).innerText() });
    const sim = corps.locator('select[aria-label="Carte SIM"]');
    if (await sim.isVisible()) await sim.selectOption({ index: 1 });
  }
  // La ligne notée (avant le test : « Tester la carte » l'enregistre d'abord).
  const numero = corps.locator('.pc-champ', { hasText: 'Numéro de la ligne' }).locator('input');
  if (await numero.count()) {
    await numero.fill('07 45 00 00 11');
    await corps.locator('.pc-champ', { hasText: 'Prix par mois' }).locator('input').fill('2,99');
  }
  // La carte mise dans la tablette (qui affiche son code, écran Bienvenue), testée par la tablette elle-même.
  if (await corps.getByRole('button', { name: 'Tester la carte' }).isVisible().catch(() => false)) {
    if (!tablette.code) await a.afficherCode(tablette);
    await corps.getByRole('button', { name: 'Tester la carte' }).click();
    await p.waitForFunction(() => /Ordre envoyé à T-\d+/.test(document.querySelector('.pc-sim-info')?.textContent || ''), null, { timeout: 10_000 });
    await g.repondreSim(tablette);
    await corps.locator('.pc-reliee', { hasText: 'Carte testée' }).waitFor({ timeout: 15_000 });
  }
  // « Relier à la famille » (07/12) : le serveur rejoue l'entrée dans la famille avec le code affiché.
  const relier = corps.locator('.pc-contenu').getByRole('button', { name: 'Relier à la famille' });
  if (await relier.isVisible().catch(() => false)) {
    if (!tablette.code) await a.afficherCode(tablette);
    const entree = a.entrerChezPapote(tablette);
    await relier.click();
    await entree;
    await p.locator('.pc-reliee:not([hidden])', { hasText: 'Reliée à ' }).waitFor({ timeout: 15_000 }).catch(async () => { throw new Error(`« Relier à la famille » : ${await p.locator('.pc-corps').innerText()}`); });
    if (process.env.PAPOTE_CAPTURE) await p.screenshot({ path: `${process.env.PAPOTE_CAPTURE}/relier.png` });
  }
  const carton = corps.locator('.pc-numero-carton input');
  if (await carton.count()) await carton.fill(lue);
  const creer = corps.getByRole('button', { name: 'Créer l\'étiquette' });
  if (await creer.isVisible().catch(() => false)) {
    // Double appui : une seule étiquette payée.
    await creer.dblclick();
    await p.locator('.pc-lien').waitFor({ state: 'visible' });
  }
  await cocher(t);
  return titre;
}

async function commandePrete() {
  await s.db.doc('gestion/reglages').set({ expediteur: { nom: 'Papote', adresse: '1 rue de test', cp: '07000', ville: 'Privas' } }, { merge: true });
  const tablette = await a.tablettePreparee();
  await s.appeler('gestionSim', { action: 'ajouter', champs: { statut: 'stock', operateur: 'Bouygues', iccid: '8933010000000000011' } }, a.TANGUY);
  const { abonnement: id } = await a.commanderEtPayer({ email: 'claire@exemple.fr', nom: 'Claire Dupont', carte: true });
  return { tablette, id };
}

// ====== Relecture du 24/12 : histoires au téléphone (390 × 844). Chaque essai ÉCHOUE tant que le défaut est là. ======
const TEL = { largeur: 390, hauteur: 844 };
const PREUVES = '/tmp/preuves';
const photo = (t, nom) => t.page.screenshot({ path: `${PREUVES}/${nom}.png` });
const ouvrirPreparation = async (t, id) => {
  await t.page.goto(`${banc.origine}/admin.html#commande/${id}`);
  await t.page.getByRole('button', { name: /Préparer l'envoi|Reprendre/ }).first().click();
  await parcours(t).waitFor();
};

// ---------- Le lundi chargé : semis ----------
const L = { prets: [], perdus: [], retours: [], refus: [], casse: null };
const PRENOMS = ['Alice', 'Bruno', 'Chloé', 'Denis', 'Emma', 'Fabien', 'Gaëlle', 'Hugo', 'Inès', 'Jules', 'Karine', 'Léo', 'Manon', 'Noé', 'Odile', 'Pierre', 'Quitterie', 'Rémi', 'Sophie', 'Théo', 'Ursule', 'Victor', 'Wendy', 'Xavier', 'Yanis', 'Zoé', 'Agathe', 'Basile', 'Clara'];
let np = 0;
const personne = () => { const p = PRENOMS[np++]; return { prenom: p, nom: `${p} Test${np}`, email: `client${np}@exemple.fr`, telephone: `+3361${String(1000000 + np * 37)}` }; };
const commander = async (q, extra = {}) => { const session = await a.commanderSurLeSite({ email: q.email }); const { abonnement } = s.stripe.payerSession(session, { email: q.email, nom: q.nom, telephone: q.telephone, iban: `FR76-${q.telephone.slice(-7)}`, ...extra }); await s.calme(); return { abonnement }; };
async function semer({ anciens = true } = {}) {
  np = 0; L.prets = []; L.perdus = []; L.retours = []; L.refus = []; L.casse = null;
  await s.db.doc('gestion/reglages').set({ expediteur: { nom: 'Papote', adresse: '1 rue de test', cp: '07000', ville: 'Privas' } }, { merge: true });
  const anciennes = [];
  if (anciens) {
  // Il y a deux mois : 8 familles installées (4 qui résilieront, 4 dont la banque refusera le prélèvement).
  for (let i = 0; i < 8; i++) {
    const q = personne();
    const compte = await s.compte(q.prenom, q.email);
    const t = await a.tablettePreparee();
    const { abonnement: id } = await commander(q);
    await a.preparerEtEnvoyer(id, t, `1000000${i}`);
    anciennes.push({ q, compte, t, id });
  }
  s.avancer(2);
  for (const x of anciennes) { await a.afficherCode(x.t); x.fid = await a.installer(x.compte, x.t, { nom: `Mamie de ${x.q.prenom}` }); }
  s.avancer(31);
  for (const x of anciennes) s.stripe.finirEssai(x.id);
  await s.calme();
  let fin = 0;
  for (const x of anciennes.slice(0, 4)) { const { le } = await s.appeler('resilierAbonnement', { fid: x.fid }, x.compte); fin = Math.max(fin, le); }
  await s.calme();
  const reste = (fin - Date.now()) / s.JOUR;
  s.avancer(Math.max(0, reste - 6));
  // Il y a une semaine : 2 colis partis, qui n'arriveront pas.
  for (let i = 0; i < 2; i++) {
    const q = personne();
    const t = await a.tablettePreparee();
    const { abonnement: id } = await commander(q);
    await a.preparerEtEnvoyer(id, t, `2000000${i}`);
    L.perdus.push({ q, t, id });
  }
  s.avancer((fin - Date.now()) / s.JOUR + 0.1);
  for (const x of anciennes.slice(0, 4)) s.stripe.arreterALaDate(x.id);
  await s.calme();
  for (const x of anciennes.slice(4)) s.stripe.banqueRefusePrelevement(x.id);
  await s.calme();
  s.avancer(2);
  await s.calme();
  L.retours = anciennes.slice(0, 3); L.casse = anciennes[3]; L.refus = anciennes.slice(4);
  }
  // Le week-end de la promo : 15 commandes payées, 15 tablettes préparées, 15 cartes SIM en stock.
  for (let i = 0; i < 15; i++) {
    const q = personne();
    const t = await a.tablettePreparee();
    await s.appeler('gestionSim', { action: 'ajouter', champs: { statut: 'stock', operateur: 'Sosh', iccid: `89330100000000001${String(i).padStart(2, '0')}` } }, a.TANGUY);
    const { abonnement: id } = await commander(q, { carte: true });
    L.prets.push({ q, t, id });
  }
  if (anciens) {
  // 6 mots du chat d'aide (remarques et questions des proches), arrivés pendant le week-end.
  const mots = ['La tablette ne sonne pas assez fort, peut-on monter le son ?', 'Comment ajouter mon frère dans la famille ?', 'Ma mère ne voit pas les vidéos, seulement les photos', 'Peut-on changer le jour du prélèvement ?', 'Le chargeur chauffe un peu, est-ce normal ?', 'Bravo, ma grand-mère adore, une idée : un bouton météo'];
  for (let i = 0; i < 6; i++) {
    const x = anciennes[4 + (i % 4)];
    await s.db.doc(`declarations/${require('crypto').randomBytes(12).toString('hex')}`).set({ motif: 'remarque', libelle: 'Remarque ou idée', reponses: [], message: mots[i], conversation: [], photos: [], fid: x.fid, famille: `Mamie de ${x.q.prenom}`, auteur: { uid: x.compte.uid, nom: x.q.nom, prenom: x.q.prenom, email: x.q.email, telephone: x.q.telephone, role: 'Responsable' }, tablette: null, abonnement: null, origine: 'chat', statut: 'nouvelle', creeLe: s.Timestamp.fromMillis(Date.now() - i * 3600e3) });
  }
  // 5 factures de fournisseurs arrivées par e-mail, lues, à vérifier.
  const fact = [['OVH', 'services', 1439, 'Hébergement'], ['Sosh', 'sim', 1999, 'Forfait'], ['Anthropic', 'services', 536, 'API'], ['Cdiscount', 'materiel', 23998, '2 tablettes'], ['Sendcloud', 'envois', 4520, 'Étiquettes']];
  for (const [fournisseur, categorie, montant, libelle] of fact) await s.db.collection('depenses').add({ fournisseur, categorie, montant, libelle, date: s.Timestamp.now(), aVerifier: true, source: 'mail', numero: `F-${montant}`, tva: Math.round(montant / 6), creeLe: s.FieldValue.serverTimestamp() });
  }
  // Le banc donne à tous la même adresse de facturation : l'alerte « même client » serait partout, on la retire.
  for (const d of (await s.db.collection('commandes').get()).docs) if (d.get('alerteDoublon')) await d.ref.update({ alerteDoublon: s.FieldValue.delete() });
  await s.calme();
}

// ---------- Compteur de gestes ----------
const gestes = { touchers: 0, caracteres: 0, defilement: 0 };
const journal = [];
let T = null;
async function compter(t) {
  await t.page.exposeBinding('__geste', (_, type, n) => { gestes[type] += n || 1; });
  await t.context.addInitScript(() => {
    addEventListener('click', (e) => { if (e.isTrusted) window.__geste('touchers'); }, true);
    let y = 0; addEventListener('scroll', () => { const d = Math.abs(scrollY - y); y = scrollY; if (d) window.__geste('defilement', d); }, true);
  });
}
const taper = async (champ, texte) => { await champ.fill(texte); gestes.touchers += 1; gestes.caracteres += texte.length; };
const choisir = async (liste, option) => { await liste.selectOption(option); gestes.touchers += 2; };
const tache = async (nom, f) => {
  const avant = { ...gestes }; const debut = Date.now();
  let erreur = null;
  try { await f(); } catch (e) { erreur = e; if (T) { await T.page.screenshot({ path: `${PREUVES}/ERREUR-${nom.replace(/[^a-z0-9]+/gi, '-')}.png` }).catch(() => {}); console.log('   ÉCRAN À L\'ERREUR :', (await T.page.locator('dialog[open], main').first().innerText().catch(() => '')).replace(/\n+/g, ' | ').slice(0, 900)); await T.page.reload({ waitUntil: 'domcontentloaded' }).catch(() => {}); await T.page.waitForTimeout(1500); } }
  const ligne = { nom, touchers: gestes.touchers - avant.touchers, caracteres: gestes.caracteres - avant.caracteres, ecrans: Math.round((gestes.defilement - avant.defilement) / 844 * 10) / 10, s: Math.round((Date.now() - debut) / 1000), ...(erreur ? { erreur: String(erreur.message).split('\n')[0].slice(0, 300) } : {}) };
  journal.push(ligne); console.log('   GESTES', JSON.stringify(ligne));
};
const texte = async (loc) => (await loc.innerText().catch(() => '(absent)')).replace(/\n+/g, ' | ');

const tablettes = () => new Map(L.prets.map((x) => [x.t.ref, x.t]));
const aller = async (t, h) => { await t.page.goto(`${banc.origine}/admin.html${h}`); await t.page.waitForTimeout(1200); };
const capt = (t, nom, plein = false) => t.page.screenshot({ path: `${PREUVES}/${nom}.png`, fullPage: plein });
const perdreReponse = (t, nom) => t.context.route((u) => u.pathname.endsWith(`/${nom}`), async (route) => { await route.fetch().catch(() => {}); await route.abort(); }, { times: 1 });

/** Une étape de « Préparer l'envoi », gestes comptés. */
async function etape(t, pool, etat) {
  const p = t.page; const corps = p.locator('.pc-corps'); const titre = await titreEtape(t);
  if (await corps.locator('select[aria-label="Tablette"]').count()) {
    const choix = corps.locator('select[aria-label="Tablette"]');
    const options = await choix.locator('option').allInnerTexts();
    etat.options = options.length;
    // Déjà choisie (préremplie) et libre dans le banc : on la garde, sans toucher.
    const dejaLa = await choix.evaluate((x) => (x.value ? x.options[x.selectedIndex].text : ''));
    const garde = dejaLa && [...pool.keys()].find((r) => dejaLa.includes(r));
    const libre = garde ? dejaLa : options.find((o) => [...pool.keys()].some((r) => o.includes(r)));
    etat.tablette = pool.get([...pool.keys()].find((r) => libre.includes(r)));
    pool.delete(etat.tablette.ref);
    if (!garde) await choisir(choix, { label: libre });
    const sim = corps.locator('select[aria-label="Carte SIM"]');
    if (await sim.isVisible() && !(await sim.inputValue())) await choisir(sim, { index: 1 });
  }
  const numero = corps.locator('.pc-champ', { hasText: 'Numéro de la ligne' }).locator('input');
  if (await numero.count()) {
    await taper(numero, `07 45 00 00 ${String(etat.i).padStart(2, '0')}`);
    const prix = corps.locator('.pc-champ', { hasText: 'Prix par mois' }).locator('input');
    if (!(await prix.inputValue())) await taper(prix, '2,99');
  }
  if (await corps.getByRole('button', { name: 'Tester la carte' }).isVisible().catch(() => false)) {
    if (!etat.tablette.code) await a.afficherCode(etat.tablette);
    await corps.getByRole('button', { name: 'Tester la carte' }).click();
    await p.waitForFunction(() => /Ordre envoyé à T-\d+/.test(document.querySelector('.pc-sim-info')?.textContent || ''), null, { timeout: 10_000 });
    await g.repondreSim(etat.tablette);
    await corps.locator('.pc-reliee', { hasText: 'Carte testée' }).waitFor({ timeout: 15_000 });
  }
  const relier = corps.locator('.pc-contenu').getByRole('button', { name: 'Relier à la famille' });
  if (await relier.isVisible().catch(() => false)) {
    if (!etat.tablette.code) await a.afficherCode(etat.tablette);
    const entree = a.entrerChezPapote(etat.tablette);
    await relier.click();
    await entree;
    await p.locator('.pc-reliee:not([hidden])', { hasText: 'Reliée à ' }).waitFor({ timeout: 15_000 });
  }
  const carton = corps.locator('.pc-numero-carton input');
  if (await carton.count()) await taper(carton, etat.tablette.ref);
  const creer = corps.getByRole('button', { name: 'Créer l\'étiquette' });
  if (await creer.isVisible().catch(() => false)) { await creer.click(); await p.locator('.pc-lien').waitFor({ state: 'visible' }); }
  etat.cases = (etat.cases || 0) + await p.locator('.pc-case input[type=checkbox], input.pc-requis').count();
  await cocher(t);
  if (etat.i === 1) { etat.textes = (etat.textes || []); etat.textes.push(`${titre} : ${(await corps.innerText()).length} caractères, hauteur ${await corps.evaluate((e) => e.scrollHeight)} px`); await capt(t, `L1-etape-${etat.textes.length}`, false); }
  return titre;
}



// Boîte contact@ imitée (imapflow et mailparser des fonctions, chargés à l'appel) : dossiers → e-mails déjà « lus ».
function imiterBoite(dossiers) {
  const resoudre = (m) => require.resolve(m, { paths: [process.env.PAPOTE_FONCTIONS || require('node:path').join(__dirname, '..', '.fonctions', 'functions')] });
  class FausseBoite {
    on() {}
    async connect() {}
    async list() { return [{ path: 'INBOX' }, { path: 'Envoyés', specialUse: '\\Sent' }]; }
    async getMailboxLock(d) { this.d = d; return { release() {} }; }
    async search(q) {
      const adresse = q.or[0].from;
      const de = (m) => [...m.from.value, ...((m.to && m.to.value) || [])].map((x) => x.address);
      return (dossiers[this.d] || []).map((m, i) => [m, i + 1]).filter(([m]) => de(m).includes(adresse)).map(([, i]) => i);
    }
    async download(uid) { return { content: dossiers[this.d][Number(uid) - 1] }; }
    async append(chemin, brut) {
      const tete = brut.split('\r\n\r\n')[0];
      dossiers[chemin].push({ brut, messageId: `<copie-${dossiers[chemin].length}@papote>`, date: new Date(Date.now()), subject: 'Re: Le son de la tablette',
        text: brut.split('\r\n\r\n').slice(1).join('\n'), from: { value: [{ address: 'contact@mapapote.fr' }] },
        to: { value: [{ address: /^To: (.+)$/m.exec(tete)[1] }] } });
    }
    async logout() {}
    close() {}
  }
  require.cache[resoudre('imapflow')] = { id: 'imapflow', loaded: true, exports: { ImapFlow: FausseBoite } };
  require.cache[resoudre('mailparser')] = { id: 'mailparser', loaded: true, exports: { simpleParser: async (m) => m } };
}

test('admin au téléphone (25/12) : être prévenu, une fiche par famille, compta en trois chiffres sur la période choisie', async () => {
  await semer();
  const t = await ouvrirAdmin('ideal-tel', TEL);
  const p = t.page; banc.tolerer(t, /./);
  const D = process.env.IDEAL_DIR || null;
  const capture = async (nom) => { if (D) { require('fs').mkdirSync(D, { recursive: true }); await p.screenshot({ path: `${D}/${nom}.png`, fullPage: true }); } };
  const fenetre = () => p.locator('.dialog-back:not(.closing) .dialog');

  // Accueil : l'accueil à tuiles est gardé (Tanguy, 25/12 : l'accueil « Maintenant » n'est pas retenu) ; sous les
  // tuiles, « Être prévenu sur ce téléphone ». Le navigateur de test n'a pas de service de notifications (banc.js) ;
  // on lui en prête un qui rend un jeton, puis la carte inscrit ce téléphone (adminPush/{uid}).
  await p.locator('.tuiles-espaces').waitFor();
  assert.strictEqual(await p.locator('#maintenant').count(), 0);
  // iPhone (WebKit) : Safari ne propose les notifications qu'à une appli installée sur l'écran d'accueil ; dans le
  // navigateur, la carte « Être prévenu » ne s'affiche pas (voulu, notif-admin.js : 'indispo').
  if (banc.WEBKIT) {
    await p.waitForTimeout(1500);
    assert.strictEqual(await p.locator('#notif-accueil .cm-notif').count(), 0, 'carte « Être prévenu » sur un iPhone sans notifications');
    await capture('accueil');
  } else {
    // Chromium sans écran refuse toujours les notifications : on imite la permission (accordée au premier toucher).
    await t.context.addInitScript(() => {
      let etat = 'default';
      Object.defineProperty(Notification, 'permission', { get: () => etat });
      Notification.requestPermission = async () => { etat = 'granted'; return etat; };
      // Les service workers sont coupés par le banc : une inscription prête suffit (le jeton est imité aussi).
      navigator.serviceWorker.register = async () => ({ active: {} });
    });
    await t.context.route(/firebasejs\/[\d.]+\/firebase-messaging\.js$/, (r) => r.fulfill({ contentType: 'text/javascript', headers: { 'Access-Control-Allow-Origin': '*' }, body: `
      export * from './vrai/firebase-messaging.js';
      export async function isSupported() { return true; }
      export async function getToken() { return 'jeton-essai-admin'; }` }));
    await p.reload({ waitUntil: 'domcontentloaded' });
    const notif = p.locator('#notif-accueil .cm-notif');
    await notif.waitFor();
    await p.waitForTimeout(1500);
    await capture('accueil');
    await notif.getByRole('button', { name: 'Me prévenir ici' }).click();
    await notif.waitFor({ state: 'detached' });
    await s.calme();
    const inscrits = (await s.db.collection('adminPush').get()).docs.flatMap((d) => d.get('tokens') || []);
    assert.deepStrictEqual(inscrits, ['jeton-essai-admin']);
  }

  // Une fiche par famille : la tablette, les échanges, « Joint » noté.
  const refus = L.refus[0];
  const cmd = (await s.db.collection('commandes').get()).docs.find((d) => d.get('email') === refus.q.email);
  // La boîte contact@ imitée : un e-mail de la famille, la copie de la réponse rangée dans « Envoyés ».
  const boite = { INBOX: [{ messageId: '<son@exemple.fr>', date: new Date(Date.now() - 3600e3), subject: 'Le son de la tablette',
    text: 'Bonjour,\nle son est trop faible, est-ce normal ?\n\nLe 27 févr., Papote a écrit :\n> ancien', from: { value: [{ address: refus.q.email }] } }], Envoyés: [] };
  imiterBoite(boite);
  await p.goto(`${banc.origine}/admin.html#commande/${cmd.id}`);
  await p.locator('#dashboard').waitFor({ state: 'visible' });
  await p.locator('.carte-tablette-client').waitFor();
  // L'e-mail de la famille est dans Échanges, sans la citation ; « Répondre » écrit de contact@ dans la même conversation.
  const recu = p.locator('.carte-echanges li.elle', { hasText: 'le son est trop faible' });
  await recu.waitFor();
  assert.doesNotMatch(await recu.innerText(), /ancien/);
  await recu.getByRole('button', { name: 'Répondre' }).click();
  const zoneMail = p.locator('.ecrire-mail textarea');
  await zoneMail.waitFor();
  await zoneMail.fill('Bonjour,\n\nMontez le son avec le bouton du côté.\n\nTanguy');
  const avantMails = s.boite.length;
  await p.locator('.ecrire-mail').getByRole('button', { name: 'Envoyer' }).dblclick();
  await p.locator('.carte-echanges li.moi', { hasText: 'E-mail envoyé : Re: Le son de la tablette' }).waitFor();
  await s.calme();
  const partis = s.boite.slice(avantMails).filter((m) => m.a === refus.q.email);
  assert.strictEqual(partis.length, 1, 'double appui : un seul e-mail');
  assert.strictEqual(partis[0].entetes['In-Reply-To'], '<son@exemple.fr>');
  assert.strictEqual(boite.Envoyés.length, 1, 'copie rangée dans Envoyés');
  await p.waitForTimeout(2500);
  assert.match(await p.locator('.carte-tablette-client').innerText(), /Redémarrer[\s\S]*Dépanner/);
  const echanges = p.locator('.carte-echanges');
  // Liste posée sur une fiche : 3 lignes, puis « Voir N de plus » (Tanguy 30/12).
  await echanges.getByRole('button', { name: /^Voir \d+ de plus$/ }).click();
  assert.match(await echanges.innerText(), /Tablette envoyée/);
  // Impayé : « Appeler » et « E-mail » sont dans la carte « À faire », pas répétés dans Échanges.
  assert.doesNotMatch(await echanges.innerText(), /Appeler/);
  assert.match(await echanges.innerText(), /Joint/);
  // Fiche « en gros » (29/12) : le client et son téléphone se lisent tout de suite, en lignes hautes.
  const lignesFiche = p.locator('#dc-corps .fg-lignes');
  assert.match(await lignesFiche.innerText(), /Client[\s\S]*Téléphone/);
  await capture('fiche');
  // « Pas de réponse » touché par erreur : « Annuler » dans la bulle, rien n'est écrit.
  const avant = ((await cmd.ref.get()).get('relances') || []).length;
  const plusAnciens = p.locator('.carte-echanges').getByRole('button', { name: /^Voir (les \d+|le) plus ancien/ });
  if (await plusAnciens.count()) await plusAnciens.click();
  await p.locator('.carte-echanges').getByRole('button', { name: 'Pas de réponse' }).click();
  await p.locator('.carte-echanges li', { hasText: 'Appel : pas de réponse' }).waitFor();
  await p.locator('.annuler-bulle').click();
  await p.locator('.carte-echanges li', { hasText: 'Appel : pas de réponse' }).waitFor({ state: 'detached' });
  await p.clock.runFor(10_000);
  await s.calme();
  assert.strictEqual(((await cmd.ref.get()).get('relances') || []).length, avant, 'appel annulé : aucune relance écrite');
  // « Pas de réponse » puis « Joint » aussitôt (correction) : une seule relance, « joint », écrite après le délai d'« Annuler ».
  await p.locator('.carte-echanges').getByRole('button', { name: 'Pas de réponse' }).click();
  await p.locator('.carte-echanges li', { hasText: 'Appel : pas de réponse' }).waitFor();
  await p.locator('.carte-echanges').getByRole('button', { name: 'Joint' }).click();
  await p.locator('.carte-echanges li', { hasText: 'Appel : pas de réponse' }).waitFor({ state: 'detached' });
  await p.locator('.carte-echanges li', { hasText: 'Appel : joint' }).waitFor();
  await p.clock.runFor(10_000);
  await s.calme();
  const relances = (await cmd.ref.get()).get('relances') || [];
  assert.strictEqual(relances.length, avant + 1);
  assert.strictEqual(relances[relances.length - 1].resultat, 'joint');

  // Compta : la période choisie en haut (mois, année, dates) en trois chiffres, le détail au toucher.
  await p.goto(`${banc.origine}/admin.html#compta`);
  await p.locator('#dashboard').waitFor({ state: 'visible' });
  await p.locator('#compta-mois .cm-chiffre').first().waitFor();
  assert.strictEqual(await p.locator('#compta-mois .cm-chiffre').count(), 3);
  assert.ok(await p.locator('#p-choix').isVisible(), 'le choix de la période est là au téléphone');
  // La période est sous « À faire » et sous les onglets (Tanguy 28/12), pas répétée en titre de la carte.
  const y = async (sel) => (await p.locator(sel).first().boundingBox()).y;
  assert.ok(await y('#p-choix') > await y('[data-panneau="compta"] .onglets'), 'la période est sous les onglets');
  assert.strictEqual(await p.locator('#compta-mois h2').count(), 0);
  const etat = () => p.locator('#p-etat').innerText();
  const an = await p.evaluate(() => new Date().getFullYear()); // horloge de la page
  assert.strictEqual(await etat(), `Du 01/01/${an} au 31/12/${an}`);
  const annee = await p.locator('#compta-mois .cm-chiffres').innerText();
  await p.locator('#p-choix').selectOption('mois-1');
  await p.waitForFunction((a) => !(document.querySelector('#p-etat')?.textContent || '').endsWith(`31/12/${a}`), an);
  await p.waitForFunction(() => /^Du /.test(document.querySelector('#p-etat')?.textContent || ''));
  assert.notStrictEqual(await p.locator('#compta-mois .cm-chiffres').innerText(), annee, 'les chiffres suivent la période');
  await p.locator('#p-choix').selectOption('perso');
  await p.locator('#p-du').fill('2027-01-15');
  await p.locator('#p-au').fill('2027-02-28');
  await p.locator('#p-au').dispatchEvent('change');
  await p.waitForFunction(() => document.querySelector('#p-etat')?.textContent === 'Du 15/01/2027 au 28/02/2027');
  await p.waitForTimeout(1500);
  await capture('compta-dates');
  await p.locator('#p-choix').selectOption('annee');
  await p.waitForFunction((a) => document.querySelector('#p-etat')?.textContent === `Du 01/01/${a} au 31/12/${a}`, an);
  // Les trois chiffres se suivent : reçus − dépensés = résultat, à l'euro près.
  const [recus, depenses, resultat] = (await p.locator('#compta-mois .cm-chiffre strong').allInnerTexts()).map((x) => Number(x.replace(/[^\d-−]/g, '').replace('−', '-')));
  assert.strictEqual(recus - depenses, resultat, `${recus} − ${depenses} ≠ ${resultat}`);
  // Déclarations : ses trimestres à elle, la période des chiffres se cache.
  await p.locator('[data-panneau="compta"] .onglets [data-onglet="impots"]').click();
  assert.strictEqual(await p.locator('#p-choix').isVisible(), false, 'la période est cachée sur Déclarations');
  await p.locator('[data-panneau="compta"] .onglets [data-onglet="bilan"]').click();
  await p.locator('#compta-mois .cm-chiffre').first().waitFor();
  assert.strictEqual(await p.locator('#t-bilan').isVisible(), false);
  await p.waitForTimeout(2500); // fondu de la page et bulle de l'appel noté, avant la capture
  await capture('compta');
  await p.getByRole('button', { name: 'Voir le détail' }).click();
  // Au téléphone : mois par mois en barres simples ; tableau, graphiques et « Sur la période » restent sur ordinateur.
  await p.locator('#mois-tel .mois-liste li').first().waitFor();
  assert.strictEqual(await p.locator('#t-bilan').isVisible(), false);
  assert.strictEqual(await p.locator('#g-argent').isVisible(), false);
  assert.strictEqual(await p.locator('#kpi-argent').isVisible(), false);
  assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'rien ne déborde');

  // Relevé de la banque (Shine, CSV) : un débit avec sa dépense ne dit rien, un débit sans facture va dans « À faire »,
  // « Pas une dépense » l'en retire. Le même relevé ajouté deux fois ne double rien.
  const dep = { montant: 1439, date: Date.now() - 15 * 864e5 };
  await s.db.doc('depenses/banque-essai').set({ libelle: 'Hébergement', fournisseur: 'OVH', categorie: 'logiciel', montant: dep.montant, date: s.Timestamp.fromMillis(dep.date) });
  const jj = (ms) => new Date(ms).toLocaleDateString('fr-FR', { timeZone: 'Europe/Paris' });
  const virgule = (c) => (c / 100).toFixed(2).replace('.', ',');
  const csv = `Date de l'opération;Libellé;Montant;Devise\n${jj(dep.date)};PRLV SEPA VENDEUR;-${virgule(dep.montant)};EUR\n`
    + `${jj(Date.now() - 20 * 864e5)};PRLV SEPA FREE MOBILE;-9,99;EUR\n${jj(Date.now() - 19 * 864e5)};VIR STRIPE PAYMENTS;250,00;EUR\n`;
  await p.goto(`${banc.origine}/admin.html#compta/depenses/banque`);
  await p.locator('#banque-etat').waitFor({ state: 'visible' });
  assert.match(await p.locator('#banque-etat').innerText(), /Pas encore de relevé/);
  const fichier = { name: 'releve.csv', mimeType: 'text/csv', buffer: Buffer.from(`\ufeff${csv}`) };
  await p.setInputFiles('#banque-fichier', fichier);
  await p.locator('#banque-etat', { hasText: '1 prélèvement sans facture' }).waitFor();
  await p.getByText(/^3 opérations ajoutées/).waitFor();
  // Le message est une bulle (ou une fenêtre « OK » selon la version de l'appli) : on la ferme si elle est là.
  const fermerMessage = () => p.getByRole('button', { name: 'OK' }).click({ timeout: 3000 }).catch(() => {});
  await fermerMessage();
  await p.setInputFiles('#banque-fichier', fichier);
  await p.getByText(/^Relevé déjà ajouté, rien de nouveau/).waitFor();
  await fermerMessage();
  assert.strictEqual((await s.db.collection('banque').get()).size, 3, 'le même relevé deux fois : rien en double');
  await p.goto(`${banc.origine}/admin.html#compta/bilan`);
  await p.locator('#compta-mois .cm-chiffre').first().waitFor();
  const ligneBanque = p.locator('li.ligne-tache', { hasText: 'PRLV SEPA FREE MOBILE, 9,99' }).filter({ hasText: 'Prélèvement sans facture' }).last();
  if (!(await ligneBanque.count())) await p.getByRole('button', { name: /^Voir les \d+ autres$/ }).last().click();
  await ligneBanque.waitFor();
  await capture('banque');
  await ligneBanque.getByRole('button', { name: /Actions/ }).click();
  await p.getByRole('menuitem', { name: 'Pas une dépense' }).click();
  await ligneBanque.waitFor({ state: 'detached' });
  assert.strictEqual((await s.db.collection('banque').where('ignoree', '==', true).get()).size, 1);
  // « Annuler » : le prélèvement attend de nouveau sa facture.
  await p.locator('.annuler-bulle').click();
  await s.calme();
  await p.locator('li.ligne-tache', { hasText: 'PRLV SEPA FREE MOBILE' }).first().waitFor({ timeout: 15000 }).catch(async () => {
    await p.getByRole('button', { name: /^Voir les \d+ autres$/ }).last().click();
    await p.locator('li.ligne-tache', { hasText: 'PRLV SEPA FREE MOBILE' }).first().waitFor();
  });
  assert.strictEqual((await s.db.collection('banque').where('ignoree', '==', true).get()).size, 0);

  // Nouvelle carte SIM : quatre champs, opérateur repris de la dernière carte, le reste replié.
  await p.goto(`${banc.origine}/admin.html#sim/nouvelle`);
  await p.locator('#dashboard').waitFor({ state: 'visible' });
  const fsim = p.locator('#f-sim');
  await fsim.waitFor({ state: 'visible' });
  assert.strictEqual(await fsim.locator('details.plus-sim').evaluate((d) => d.open), false);
  assert.strictEqual(await fsim.locator('input[name="operateur"]').inputValue(), 'Sosh');
  assert.strictEqual(await fsim.locator('label:visible').count(), 4);
  await p.waitForTimeout(800);
  await capture('sim-nouvelle');
  // Fiche d'une carte en service : repliée au téléphone, plus courte que l'écran et demi d'avant (1 830 px).
  const simId = (await s.db.collection('sims').where('statut', '==', 'active').limit(1).get()).docs[0]?.id;
  if (simId) {
    await p.goto(`${banc.origine}/admin.html#sim/${simId}`);
    await p.locator('#dsi-corps .repliable').first().waitFor();
    await p.waitForTimeout(800);
    await capture('sim-active');
  }
  await p.goto(`${banc.origine}/admin.html#compta/impots`);
  await p.locator('#t-recettes').waitFor({ state: 'attached' });
  assert.strictEqual(await p.locator('#t-recettes').isVisible(), false, 'livre des recettes replié au téléphone');
  await p.waitForTimeout(1500);
  await capture('declarations');
});
