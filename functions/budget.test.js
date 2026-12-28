// Coupe-circuit des dépenses Google (budget.js) : le plafond qui suit les familles, les quatre marches, le mode
// économie, « Relancer », « J'ai vu », la coupure totale seulement sans réponse en 24 h, et la ligne de l'admin.
// Sans émulateur : fausse fiche interne/budget. La vraie transaction est essayée dans parcours/coupe-circuit.parcours.js.
const test = require('node:test');
const assert = require('node:assert');
const budget = require('./budget');
const { traiterAvis, decider, seuils, plafondPour, marcheAtteinte, ligneEtat, actionAdmin, droitDeCouper } = budget;

const H = 3600e3;
const T0 = Date.parse('2026-11-10T09:00:00Z'); // 10 h à Paris

// Fusion comme Firestore set(..., { merge: true }) : les objets sont fusionnés, null remplace.
function fusion(a, b) {
  const r = { ...(a || {}) };
  for (const [k, v] of Object.entries(b)) {
    r[k] = v && typeof v === 'object' && !Array.isArray(v) && r[k] && typeof r[k] === 'object' ? fusion(r[k], v) : v;
  }
  return r;
}

// Fausse fiche interne/budget et faux services ; mailEnPanne / coupureEnPanne : nombre d'essais qui échouent.
function banc({ mailEnPanne = 0, coupureEnPanne = 0, familles = 12, mode } = {}) {
  const b = { etat: null, mails: [], coupures: 0, ordre: [], mailEnPanne, coupureEnPanne, familles, t: T0, comptages: 0 };
  const fiche = {
    get: async () => ({ data: () => (b.etat ? structuredClone(b.etat) : undefined) }),
    set: async (v, o) => { b.etat = o && o.merge ? fusion(b.etat, v) : structuredClone(v); },
  };
  const transaction = (f) => f({
    get: async () => ({ data: () => (b.etat ? structuredClone(b.etat) : undefined) }),
    set: (_, v, o) => { b.etat = o && o.merge ? fusion(b.etat, v) : structuredClone(v); },
  });
  const outils = {
    fiche,
    transaction,
    envoyer: async (contenu) => {
      if (b.mailEnPanne > 0) { b.mailEnPanne -= 1; throw new Error('Brevo refuse'); }
      b.mails.push(contenu.subject);
      b.ordre.push('mail');
    },
    couper: async () => {
      if (b.coupureEnPanne > 0) { b.coupureEnPanne -= 1; throw new Error('Cloud Billing 403'); }
      b.coupures += 1;
      b.ordre.push('coupure');
    },
    compter: async () => { b.comptages += 1; if (b.familles instanceof Error) throw b.familles; return b.familles; },
    journal: { warn() {}, error() {} },
    maintenant: () => b.t,
    mode,
  };
  b.avis = (cout, mois = '2026-11') => traiterAvis({ costAmount: cout, costIntervalStart: `${mois}-01T00:00:00Z`, currencyCode: 'EUR' }, outils);
  b.plusTard = (heures) => { b.t += heures * H; };
  b.admin = (action) => actionAdmin(action, { fiche, transaction, maintenant: b.t });
  return b;
}

// ---------- Le plafond suit les familles ----------

test('plafond : 150 € au minimum, puis 1 € par famille qui paie', () => {
  assert.strictEqual(plafondPour(0), 150);
  assert.strictEqual(plafondPour(null), 150);
  assert.strictEqual(plafondPour(150), 150);
  assert.strictEqual(plafondPour(151), 151);
  assert.strictEqual(plafondPour(1000), 1000);
});

test('marches : 20 %, deux tiers, plafond, double ; à 150 € ce sont les 30 et 100 € d\'avant', () => {
  assert.deepStrictEqual(seuils(150), { alerte: 30, avertissement: 100, economie: 150, urgence: 300 });
  assert.deepStrictEqual(seuils(1000), { alerte: 200, avertissement: 666.67, economie: 1000, urgence: 2000 });
  const s = seuils(150);
  assert.strictEqual(marcheAtteinte(12.4, s), null);
  assert.strictEqual(marcheAtteinte(30, s), 'alerte');
  assert.strictEqual(marcheAtteinte(99.99, s), 'alerte');
  assert.strictEqual(marcheAtteinte(100, s), 'avertissement');
  assert.strictEqual(marcheAtteinte(151, s), 'economie');
  assert.strictEqual(marcheAtteinte(300, s), 'urgence');
});

test('1 000 familles : 160 € de facture normale ne déclenche rien (avant : tout coupé à 150 €)', async () => {
  const b = banc({ familles: 1000 });
  await b.avis(160);
  assert.deepStrictEqual(b.mails, []);
  assert.strictEqual(b.etat.plafond, 1000);
  assert.strictEqual(b.etat.economie, null);
  assert.strictEqual(b.coupures, 0);
});

test('les familles sont recomptées une fois par jour, pas à chaque relevé ; comptage en panne : plafond d\'avant gardé', async () => {
  const b = banc({ familles: 400 });
  await b.avis(10);
  await b.avis(11);
  b.plusTard(2);
  await b.avis(12);
  assert.strictEqual(b.comptages, 1);
  b.plusTard(23);
  b.familles = new Error('index');
  await b.avis(13);
  assert.strictEqual(b.comptages, 2);
  assert.strictEqual(b.etat.plafond, 400, 'plafond d\'avant gardé');
  b.plusTard(1);
  b.familles = 500;
  await b.avis(14);
  assert.strictEqual(b.etat.plafond, 500, 'recompté au relevé suivant');
});

// ---------- Les deux premières marches : e-mails seulement ----------

test('30 € : un seul e-mail, même si Google renvoie le relevé dix fois ; rien n\'est coupé', async () => {
  const b = banc();
  for (let i = 0; i < 10; i++) await b.avis(31 + i * 0.1);
  assert.strictEqual(b.mails.length, 1);
  assert.match(b.mails[0], /atteint 31,00 €/);
  assert.strictEqual(b.coupures, 0);
  assert.strictEqual(b.etat.economie, null);
});

test('e-mail des 30 € refusé : la marche est rendue, le relevé suivant le renvoie', async () => {
  const b = banc({ mailEnPanne: 2 });
  await assert.rejects(b.avis(31), /Brevo refuse/);
  assert.strictEqual(b.etat.palier, null, 'marche rendue');
  await assert.rejects(b.avis(33), /Brevo refuse/);
  await b.avis(35);
  assert.strictEqual(b.mails.length, 1, 'l\'alerte part dès que l\'e-mail remarche');
  assert.strictEqual(b.etat.palier, 'alerte');
  await b.avis(36);
  assert.strictEqual(b.mails.length, 1, 'puis une seule fois');
});

test('e-mail des 100 € refusé : la marche des 30 € déjà dite est gardée, les 100 € repartent', async () => {
  const b = banc();
  await b.avis(40);
  b.mailEnPanne = 1;
  await assert.rejects(b.avis(101));
  assert.strictEqual(b.etat.palier, 'alerte');
  await b.avis(102);
  assert.strictEqual(b.mails.length, 2);
  assert.match(b.mails[1], /mode économie à 150 €/);
});

test('ça monte vite : un e-mail quand la facture prend 15 € dans la journée, un seul par jour', async () => {
  const b = banc();
  await b.avis(2);
  b.plusTard(3);
  await b.avis(16);
  assert.deepStrictEqual(b.mails, [], '14 € : rien');
  await b.avis(18);
  assert.strictEqual(b.mails.length, 1);
  assert.match(b.mails[0], /a pris 16,00 € aujourd'hui/);
  await b.avis(25);
  assert.strictEqual(b.mails.length, 1, 'un seul par jour');
  b.plusTard(24);
  await b.avis(26);
  await b.avis(28);
  assert.strictEqual(b.mails.length, 1, 'le lendemain, la hausse repart du premier relevé du jour');
});

// ---------- Le plafond : mode économie, JAMAIS de coupure ----------

test('plafond atteint : mode économie et e-mail, la facturation n\'est PAS coupée', async () => {
  const b = banc();
  const r = await b.avis(151);
  assert.strictEqual(b.coupures, 0);
  assert.ok(b.etat.economie, 'mode économie posé');
  assert.match(b.mails[0], /MODE ÉCONOMIE/);
  assert.strictEqual(r.palier, 'economie');
  for (let i = 0; i < 5; i++) await b.avis(160 + i);
  assert.strictEqual(b.mails.length, 1, 'un seul e-mail');
  assert.strictEqual(b.coupures, 0);
});

test('e-mail du mode économie refusé : le mode économie reste posé, l\'e-mail repart au relevé suivant', async () => {
  const b = banc({ mailEnPanne: 1 });
  await assert.rejects(b.avis(151));
  assert.ok(b.etat.economie, 'posé même sans e-mail');
  const depuis = b.etat.economie.depuis;
  b.plusTard(1);
  await b.avis(152);
  assert.match(b.mails[0], /MODE ÉCONOMIE/);
  assert.strictEqual(b.etat.economie.depuis, depuis, 'la date de départ ne bouge pas');
});

test('« Relancer » : sort du mode économie, prochain arrêt un demi-plafond plus haut, puis de nouveau', async () => {
  const b = banc();
  await b.avis(152);
  const r = await b.admin('relancer');
  assert.deepStrictEqual(r, { fait: true, jusqua: 225 });
  assert.strictEqual(b.etat.economie, null);
  await b.avis(160);
  assert.strictEqual(b.etat.economie, null, 'sous le nouveau montant : rien');
  assert.strictEqual(b.mails.length, 1);
  await b.avis(226);
  assert.ok(b.etat.economie, 'mode économie repris à 225 €');
  assert.strictEqual(b.mails.length, 2);
  assert.deepStrictEqual(await b.admin('relancer'), { fait: true, jusqua: 300 }, 'jamais au-dessus de la dernière marche');
  assert.deepStrictEqual(await b.admin('relancer'), { fait: false }, 'déjà relancé');
});

test('nouveau mois : tout repart de zéro, le mode économie s\'arrête seul avec un e-mail', async () => {
  const b = banc();
  await b.avis(31, '2026-11');
  await b.avis(152, '2026-11');
  b.plusTard(24 * 21);
  await b.avis(0.4, '2026-12');
  assert.strictEqual(b.etat.economie, null);
  assert.match(b.mails.at(-1), /nouveau mois, le mode économie est arrêté/);
  await b.avis(31, '2026-12');
  assert.match(b.mails.at(-1), /atteint 31,00 €/);
  // Un vieux relevé de novembre arrivé en retard ne remet rien en route.
  const avant = structuredClone(b.etat);
  assert.deepStrictEqual(await b.avis(400, '2026-11'), { fait: false });
  assert.deepStrictEqual(b.etat, avant);
});

// ---------- La dernière marche : tout couper seulement sans réponse en 24 h ----------

test('double du plafond : e-mail URGENT, rien n\'est coupé avant 24 h', async () => {
  const b = banc();
  await b.avis(152);
  await b.avis(301);
  assert.match(b.mails[1], /URGENT.*double du plafond/);
  assert.strictEqual(b.coupures, 0);
  b.plusTard(23.9);
  await b.avis(330);
  assert.strictEqual(b.coupures, 0, '23 h 54 : pas encore');
  assert.strictEqual(b.mails.length, 2);
});

test('sans réponse en 24 h : e-mail AVANT la coupure, coupure, confirmation ; une seule coupure', async () => {
  const b = banc();
  await b.avis(301);
  assert.ok(b.etat.economie, 'la dernière marche pose aussi le mode économie');
  b.plusTard(24);
  b.ordre.length = 0;
  const r = await b.avis(340);
  assert.deepStrictEqual(b.ordre, ['mail', 'coupure', 'mail']);
  assert.match(b.mails[1], /COUPE-CIRCUIT en cours/);
  assert.match(b.mails[2], /facturation Google Cloud désactivée/);
  assert.deepStrictEqual(r, { fait: true, palier: 'urgence', coupee: true, prevenu: true });
  await b.avis(345);
  assert.strictEqual(b.coupures, 1);
  assert.strictEqual(b.mails.length, 3);
});

test('« J\'ai vu, ne coupe pas » : plus jamais de coupure ce mois-ci, un rappel par jour', async () => {
  const b = banc();
  await b.avis(301);
  b.plusTard(5);
  assert.deepStrictEqual(await b.admin('vu'), { fait: true });
  assert.deepStrictEqual(await b.admin('vu'), { fait: false });
  b.plusTard(20);
  await b.avis(350);
  b.plusTard(30);
  await b.avis(500);
  await b.avis(510);
  b.plusTard(24 * 5);
  await b.avis(900);
  assert.strictEqual(b.coupures, 0);
  assert.deepStrictEqual(b.mails.slice(1).map((m) => /^Rappel/.test(m)), [true, true, true], 'un rappel par jour de relevé');
});

test('e-mail URGENT refusé : le compte à rebours ne démarre pas tant que Tanguy n\'a pas été prévenu', async () => {
  const b = banc({ mailEnPanne: 1 });
  await assert.rejects(b.avis(301));
  assert.strictEqual(b.etat.urgence, null);
  assert.ok(b.etat.economie, 'mais le mode économie est posé');
  b.plusTard(30);
  await b.avis(320);
  assert.match(b.mails[0], /URGENT/);
  assert.strictEqual(b.coupures, 0, 'les 24 h partent de l\'e-mail vraiment parti');
  b.plusTard(24);
  await b.avis(330);
  assert.strictEqual(b.coupures, 1);
});

test('coupure et e-mail en panne : la facturation est coupée quand même', async () => {
  const b = banc();
  await b.avis(301);
  b.plusTard(24);
  b.mailEnPanne = 5;
  const r = await b.avis(340);
  assert.strictEqual(b.coupures, 1);
  assert.strictEqual(r.prevenu, false);
  assert.ok(b.etat.urgence.coupeeLe, 'coupée : pas de nouvel essai');
});

test('coupure refusée par Google : e-mail urgent, et chaque relevé suivant réessaie de couper', async () => {
  const b = banc({ coupureEnPanne: 1 });
  await b.avis(301);
  b.plusTard(24);
  const r = await b.avis(340);
  assert.strictEqual(r.coupee, false);
  assert.match(b.mails.at(-1), /n'a pas pu couper/);
  assert.strictEqual(b.etat.urgence.coupeeLe, null);
  await b.avis(341);
  assert.strictEqual(b.coupures, 1, 'coupée au relevé suivant');
  assert.match(b.mails.at(-1), /désactivée/);
});

test('« Relancer » après « J\'ai vu » : plus d\'arrêt automatique ce mois-ci', async () => {
  const b = banc();
  await b.avis(301);
  await b.admin('vu');
  assert.deepStrictEqual(await b.admin('relancer'), { fait: true, jusqua: null });
  b.plusTard(48);
  await b.avis(900);
  assert.strictEqual(b.etat.economie, null);
  assert.strictEqual(b.coupures, 0);
});

test('les deux autres réglages de la dernière marche : « jamais » ne coupe rien, « office » coupe tout de suite', async () => {
  const jamais = banc({ mode: 'jamais' });
  await jamais.avis(301);
  jamais.plusTard(72);
  await jamais.avis(600);
  assert.strictEqual(jamais.coupures, 0);
  assert.match(jamais.mails.at(-1), /^Rappel/);
  const office = banc({ mode: 'office' });
  await office.avis(301);
  assert.strictEqual(office.coupures, 1);
});

test('deux relevés au même montant ne changent que l\'heure du dernier relevé', async () => {
  const b = banc();
  await b.avis(50);
  const avant = structuredClone(b.etat);
  b.plusTard(1);
  await b.avis(50);
  assert.deepStrictEqual({ ...b.etat, dernierAvis: 0 }, { ...avant, dernierAvis: 0 });
  assert.strictEqual(b.etat.dernierAvis, avant.dernierAvis + H);
});

test('decider ne touche pas à l\'état reçu', () => {
  const etat = { periode: '2026-11', palier: 'alerte', cout: 40, urgence: null, jour: { date: '2026-11-10', cout: 40 } };
  const copie = structuredClone(etat);
  decider(etat, { cout: 400, periode: '2026-11' }, { maintenant: T0 });
  assert.deepStrictEqual(etat, copie);
});

// ---------- La ligne « Dépenses Google » de l'admin ----------

test('ligne de l\'admin : rouge tant que Google n\'a jamais envoyé de relevé, ou plus depuis 2 jours', () => {
  const jamais = ligneEtat(null, T0);
  assert.strictEqual(jamais.ligne.etat, 'panne');
  assert.match(jamais.ligne.texte, /aucun relevé/);
  assert.strictEqual(jamais.probleme.cle, 'depenses-jamais');
  const ok = ligneEtat({ dernierAvis: T0 - 47 * H, cout: 12, plafond: 150 }, T0);
  assert.strictEqual(ok.ligne.etat, 'ok');
  assert.match(ok.ligne.texte, /^12 € ce mois-ci sur 150 €\. Dernier relevé de Google le /);
  assert.strictEqual(ok.probleme, null);
  const muet = ligneEtat({ dernierAvis: T0 - 49 * H, cout: 12, plafond: 150 }, T0);
  assert.strictEqual(muet.ligne.etat, 'panne');
  assert.match(muet.ligne.texte, /aucun relevé depuis 2 jours/);
  assert.strictEqual(muet.probleme.cle, 'depenses-silence');
});

test('ligne de l\'admin : orange aux deux tiers, rouge avec « Relancer » en mode économie, « J\'ai vu » à la dernière marche', async () => {
  const b = banc();
  await b.avis(104);
  let l = ligneEtat(b.etat, b.t).ligne;
  assert.strictEqual(l.etat, 'attention');
  assert.match(l.texte, /À 150 €, le mode économie se met en route tout seul/);
  await b.avis(152);
  l = ligneEtat(b.etat, b.t).ligne;
  assert.strictEqual(l.etat, 'panne');
  assert.match(l.texte, /Mode économie depuis le 10 novembre à 10 h 00 \(152 € ce mois-ci sur 150 €\)/);
  assert.deepStrictEqual(l.action, { nom: 'relancer', texte: 'Relancer (prochain arrêt à 225 €)' });
  await b.avis(306);
  l = ligneEtat(b.etat, b.t).ligne;
  assert.match(l.texte, /tout sera coupé le 11 novembre à 10 h 00/);
  assert.deepStrictEqual(l.action, { nom: 'vu', texte: 'J\'ai vu, ne coupe pas' });
  await b.admin('vu');
  l = ligneEtat(b.etat, b.t).ligne;
  assert.match(l.texte, /Rien ne sera coupé tout seul ce mois-ci/);
  assert.strictEqual(l.action.nom, 'relancer');
});

test('ligne de l\'admin : rouge si le droit de couper manque ; droit inconnu : rien', () => {
  const base = { dernierAvis: T0, cout: 12, plafond: 150 };
  const sans = ligneEtat({ ...base, droit: { ok: false, le: T0 } }, T0);
  assert.strictEqual(sans.ligne.etat, 'panne');
  assert.strictEqual(sans.probleme.cle, 'depenses-droit');
  assert.strictEqual(ligneEtat({ ...base, droit: { ok: null, le: T0 } }, T0).ligne.etat, 'ok');
  assert.strictEqual(ligneEtat({ ...base, droit: { ok: true, le: T0 } }, T0).ligne.etat, 'ok');
});

test('droit de couper : demandé à Google sans rien couper', async () => {
  const appels = [];
  const aller = (reponse) => async (url, o) => { appels.push({ url, corps: JSON.parse(o.body), methode: o.method }); return reponse; };
  const oui = await droitDeCouper('papote-famille', { jeton: 'j', aller: aller({ ok: true, json: async () => ({ permissions: ['resourcemanager.projects.deleteBillingAssignment'] }) }) });
  assert.deepStrictEqual(oui, { ok: true });
  assert.match(appels[0].url, /projects\/papote-famille:testIamPermissions$/);
  assert.strictEqual(appels[0].methode, 'POST');
  assert.deepStrictEqual(await droitDeCouper('p', { jeton: 'j', aller: aller({ ok: true, json: async () => ({}) }) }), { ok: false });
  assert.strictEqual((await droitDeCouper('p', { jeton: 'j', aller: aller({ ok: false, status: 403 }) })).ok, null);
  assert.strictEqual((await droitDeCouper('p', { jeton: 'j', aller: async () => { throw new Error('réseau'); } })).ok, null);
});

// ---------- Le mode économie vu par les fonctions (economie.js) ----------

test('mode économie : lu une fois par minute et par instance ; base illisible : pas d\'économie', async () => {
  const economie = require('./economie');
  economie.oublier();
  let lectures = 0;
  let doc = { exists: true, get: () => ({ depuis: T0 }) };
  const db = { doc: () => ({ get: async () => { lectures += 1; if (doc instanceof Error) throw doc; return doc; } }) };
  assert.strictEqual(await economie.enEconomie({ db, maintenant: T0 }), true);
  doc = { exists: true, get: () => null };
  assert.strictEqual(await economie.enEconomie({ db, maintenant: T0 + 59e3 }), true, 'gardé 60 s');
  assert.strictEqual(lectures, 1);
  assert.strictEqual(await economie.enEconomie({ db, maintenant: T0 + 61e3 }), false);
  economie.oublier();
  doc = new Error('base en panne');
  assert.strictEqual(await economie.enEconomie({ db, maintenant: T0 }), false, 'on ne coupe jamais par erreur');
  economie.oublier();
});
