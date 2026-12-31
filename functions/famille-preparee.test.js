// Famille préparée dès la commande (famille-preparee.js) : règles pures.
const test = require('node:test');
const assert = require('node:assert');
const { regles, brancher } = require('./famille-preparee');
const { prepareePour, decisionJumelage } = regles;
const statuts = require('./statuts');
const mail = require('./mail');

test('une commande du site reçoit sa famille au paiement, pas un abonnement pris dans l\'appli ni une reprise', () => {
  assert.strictEqual(prepareePour({ email: 'a@b.fr', fid: null }, {}), true);
  assert.strictEqual(prepareePour({ fid: 'F1' }, {}), false, 'déjà reliée : jamais une deuxième famille');
  assert.strictEqual(prepareePour({ fid: null }, { fid: 'F1' }), false, 'abonnement pris depuis l\'appli : famille connue');
  assert.strictEqual(prepareePour({ fid: null }, { dejaInstallee: '1' }), false);
  assert.strictEqual(prepareePour({ fid: null }, { reprise: '1' }), false);
  assert.strictEqual(prepareePour({ fid: null, offerte: true }, {}), false);
  assert.strictEqual(prepareePour({ fid: null, expedition: 'annulee' }, {}), false);
  assert.strictEqual(prepareePour(null, {}), false);
});

test('la tablette entre seule dans la famille de sa commande, seulement une fois le colis parti', () => {
  const fiche = { etat: 'envoyee', commande: 'sub_1', ref: 'T-003' };
  const commande = { fid: 'F1', expedition: 'envoyee' };
  const famille = { installation: { preparee: true } };
  assert.deepStrictEqual(decisionJumelage({ fiche, commande, famille }), { etat: 'jumeler', fid: 'F1' });
  assert.strictEqual(decisionJumelage({ fiche: null, commande, famille }).etat, 'inconnue', 'n° de série non prouvé : rien');
  assert.strictEqual(decisionJumelage({ fiche: { ...fiche, etat: 'perdue' }, commande, famille }).etat, 'bloquee', 'colis perdu : tablette refusée');
  assert.strictEqual(decisionJumelage({ fiche: { ...fiche, etat: 'hors-service' }, commande, famille }).etat, 'bloquee');
  assert.strictEqual(decisionJumelage({ fiche: { ...fiche, commande: null }, commande: null, famille }).etat, 'sans-commande');
  assert.strictEqual(decisionJumelage({ fiche, commande: { ...commande, fid: null }, famille: null }).etat, 'sans-famille');
  assert.strictEqual(decisionJumelage({ fiche, commande, famille: { installation: { etape: 'fini' } } }).etat, 'pas-preparee',
    'ancienne commande : le QR code comme avant');
  assert.strictEqual(decisionJumelage({ fiche, commande: { ...commande, restitution: { statut: 'attendue' } }, famille }).etat, 'retour-demande',
    'annulée pendant que le colis roule : elle n\'entre pas (Tanguy, 10/12)');
  assert.strictEqual(decisionJumelage({ fiche, commande: { ...commande, restitution: { statut: 'attendue' }, tabletteRelieeLe: 1 }, famille }).etat, 'jumeler',
    'déjà entrée (code suivant) : rien ne change');
  assert.strictEqual(decisionJumelage({ fiche, commande: { ...commande, expedition: 'a-preparer' }, famille }).etat, 'pas-envoyee',
    'allumée chez Tanguy pendant la préparation : pas encore dans la famille');
  assert.strictEqual(decisionJumelage({ fiche: { ...fiche, fid: 'F2' }, commande, famille }).etat, 'autre-famille');
  assert.strictEqual(decisionJumelage({ fiche: { ...fiche, fid: 'F1', etat: 'chez-client' }, commande, famille }).etat, 'jumeler',
    'tablette remise à zéro chez la famille : elle y revient seule');
});

test('« Colis déposé » refuse une tablette qui n\'est pas celle de la commande (A14-4)', () => {
  const reliees = [{ etat: 'preparee', ref: 'T-003' }];
  assert.strictEqual(statuts.refusAutreTablette('T-003', reliees), '');
  assert.strictEqual(statuts.refusAutreTablette('t3', reliees), '', 'saisie sans tiret ni zéros');
  assert.strictEqual(statuts.refusAutreTablette('', reliees), '', 'sans numéro saisi : rien n\'est vérifié');
  assert.match(statuts.refusAutreTablette('T-005', reliees), /T-005.*pas celle de cette commande \(T-003\)/);
  assert.match(statuts.refusAutreTablette('T-003', [{ etat: 'perdue', ref: 'T-003' }]), /pas celle/);
});

test('e-mails d\'une famille préparée : espace famille prêt, pas de code à scanner', () => {
  const lien = 'https://app.mapapote.fr/?code=ABCD-EFGH';
  const conf = mail.commandeConfirmee({ nom: 'Paul', code: 'WXYZ-2345', famille: lien });
  assert.match(conf.text, /espace famille est déjà prêt/);
  assert.match(conf.text, /Ouvrir mon espace famille : https:\/\/app\.mapapote\.fr\/\?code=ABCD-EFGH/);
  assert.doesNotMatch(conf.text, /scanner|scannerez/);
  // Plus aucun code à scanner, même sans famille préparée (Tanguy 12/11, A29).
  const ancien = mail.commandeConfirmee({ nom: 'Paul', code: 'WXYZ-2345' });
  assert.doesNotMatch(ancien.text, /scann/);
  for (const m of [
    mail.colisParti({ nom: 'Paul', suivi: '123', lien: 'https://x', code: 'WXYZ-2345', preparee: true }),
    mail.tabletteRemise({ nom: 'Paul', code: 'WXYZ-2345', preparee: true }),
    mail.rappelJumelage({ nom: 'Paul', numero: 1, code: 'WXYZ-2345', preparee: true }),
  ]) {
    assert.match(m.text, /retrouve votre famille toute seule/);
    assert.doesNotMatch(m.text, /scannez/i);
  }
  assert.doesNotMatch(mail.colisParti({ nom: 'Paul', suivi: '123', lien: 'https://x', code: 'WXYZ-2345' }).text, /scannez/i);
});

// M0 (Tanguy 12/11) : une tablette qui a internet mais ne trouve pas sa famille prévient Papote tout de suite.
test('tablette connectée sans famille : Papote prévenu sauf si elle entre, ou si elle est encore chez lui', () => {
  const { alerteSansFamille } = regles;
  const p = { serie: 'R9XN', tabletUid: 'tab1' };
  const envoyee = { nom: 'Paul Martin', expedition: 'envoyee', fid: 'F1' };
  assert.strictEqual(alerteSansFamille({ decision: { etat: 'jumeler', fid: 'F1' }, p }), null);
  assert.strictEqual(alerteSansFamille({ decision: { etat: 'pas-envoyee' }, p }), null, 'allumée pendant la préparation');
  assert.strictEqual(alerteSansFamille({ decision: { etat: 'sans-commande' }, p, fiche: { etat: 'preparee', commande: null } }), null);
  assert.strictEqual(alerteSansFamille({ decision: { etat: 'pas-preparee' }, p, fiche: { commande: 'sub_1' }, commande: { expedition: 'a-preparer' } }), null);
  const inconnue = alerteSansFamille({ decision: { etat: 'inconnue' }, p });
  assert.strictEqual(inconnue.cle, 'R9XN_inconnue');
  assert.strictEqual(inconnue.titre, 'Tablette connectée mais sans famille : n° de série R9XN');
  assert.match(inconnue.detail.join(' '), /aucune tablette du stock n'a le n° de série R9XN.*Recommencer/);
  assert.match(alerteSansFamille({ decision: { etat: 'inconnue' }, p, serieConnue: true }).detail.join(' '), /pas prouvé/);
  const sansCommande = alerteSansFamille({ decision: { etat: 'sans-commande' }, p, fiche: { ref: 'T-007', etat: 'envoyee', commande: null } });
  assert.match(sansCommande.titre, /T-007$/);
  assert.match(sansCommande.detail.join(' '), /Reliez sa fiche.*n° de série R9XN.*aucune commande/);
  const ancienne = alerteSansFamille({ decision: { etat: 'pas-preparee' }, p, fiche: { ref: 'T-008', commande: 'sub_1' }, commande: envoyee });
  assert.strictEqual(ancienne.cle, 'R9XN_sub_1');
  assert.match(ancienne.titre, /T-008 \(commande de Paul Martin\)/);
  assert.match(alerteSansFamille({ decision: { etat: 'bloquee' }, p, fiche: { ref: 'T-9', etat: 'perdue' } }).detail.join(' '), /« perdue »/);
  assert.match(alerteSansFamille({ decision: { etat: 'autre-famille' }, p, fiche: { ref: 'T-9', commande: 'sub_2' }, commande: envoyee }).detail.join(' '), /autre famille/);
  // Ni n° de série ni compte : rien pour reconnaître la tablette, pas d'alerte.
  assert.strictEqual(alerteSansFamille({ decision: { etat: 'inconnue' }, p: {} }), null);
});

// Remise en main propre (T-003, 05/12) : le code déjà affiché est confirmé tout de suite, s'il est encore frais.
test('remise en main propre : seul le dernier code, encore « waiting » et récent, est confirmé', () => {
  const { codeAuDepart, CODE_FRAIS_MS } = regles;
  const t0 = 1_800_000_000_000;
  const code = (id, status, ilYaMin) => ({ id, data: { status, createdAt: { toMillis: () => t0 - ilYaMin * 60_000 } } });
  assert.strictEqual(codeAuDepart([], t0), null);
  assert.strictEqual(codeAuDepart([code('A', 'waiting', 3), code('B', 'waiting', 10)], t0).id, 'A', 'le code affiché : le dernier écrit');
  assert.strictEqual(codeAuDepart([code('A', 'confirmed', 3), code('B', 'waiting', 10)], t0), null,
    'déjà dans sa famille : jamais un ancien code confirmé en plus');
  assert.strictEqual(codeAuDepart([code('A', 'closed', 900), code('B', 'waiting', 10)], t0).id, 'B', 'ancienne famille close : sans effet');
  assert.strictEqual(codeAuDepart([code('A', 'waiting', 50)], t0).id, 'A', 'sommeil long : un code par heure');
  assert.strictEqual(codeAuDepart([code('A', 'waiting', 70)], t0), null, 'éteinte depuis : elle entrera à son prochain code');
  assert.ok(CODE_FRAIS_MS > 60 * 60_000, 'un code par heure au plus : le code affiché est toujours assez frais');
  // Ancienne tablette sans createdAt : son échéance (15 min après l'écriture).
  assert.strictEqual(codeAuDepart([{ id: 'C', data: { status: 'waiting', expiresAt: t0 + 10 * 60_000 } }], t0).id, 'C');
  assert.strictEqual(codeAuDepart([{ id: 'D', data: { status: 'waiting' } }], t0), null);
});

// Base Firestore en mémoire, juste ce qu'utilisent jumeler et jumelerCommande.
function fausseBase(docs) {
  const base = new Map(Object.entries(docs));
  const instantane = (chemin) => {
    const d = base.get(chemin);
    return { id: chemin.split('/').pop(), ref: ref(chemin), exists: !!d, data: () => (d ? { ...d } : undefined), get: (k) => d && d[k] };
  };
  const ref = (chemin) => ({ id: chemin.split('/').pop(), path: chemin, get: async () => instantane(chemin) });
  const requete = (nom, filtres = []) => ({
    where: (champ, op, valeur) => requete(nom, [...filtres, [champ, valeur]]),
    limit: () => requete(nom, filtres),
    get: async () => {
      const docs = [...base.keys()].filter((c) => c.startsWith(`${nom}/`) && c.split('/').length === 2)
        .filter((c) => filtres.every(([champ, valeur]) => base.get(c)[champ] === valeur)).map(instantane);
      return { docs, empty: docs.length === 0 };
    },
  });
  return {
    base,
    collection: (nom) => requete(nom),
    doc: ref,
    runTransaction: async (fn) => fn({
      get: async (r) => instantane(r.path),
      update: (r, champs) => base.set(r.path, { ...base.get(r.path), ...champs }),
    }),
  };
}

test('remise en main propre : la tablette qui affiche son code entre tout de suite, une seule fois', async () => {
  const { brancher } = require('./famille-preparee');
  const maintenant = Date.now();
  const il_y_a = (min) => ({ toMillis: () => maintenant - min * 60_000 });
  const db = fausseBase({
    'stock/k1': { ref: 'T-003', etat: 'preparee', commande: 'sub_1', serieAndroid: 'R9XN', tabletUid: null },
    'commandes/sub_1': { fid: 'F1', expedition: 'envoyee', remise: 'main-propre', famillePreparee: true },
    'families/F1': { name: 'Votre proche', nomAChoisir: true, installation: { preparee: true } },
    'clesTablettes/h1': { serie: 'R9XN', tabletUid: 'tab1' },
    'pairings/VIEUX': { status: 'waiting', serie: 'R9XN', tabletUid: 'tab1', createdAt: il_y_a(20) },
    'pairings/AFFICHE': { status: 'waiting', serie: 'R9XN', tabletUid: 'tab1', createdAt: il_y_a(4) },
    'pairings/AUTRE': { status: 'waiting', serie: 'ZZZZ', tabletUid: 'tab2', createdAt: il_y_a(1) },
  });
  const journal = [];
  const logger = { info: (m) => journal.push(m), warn: (m) => journal.push(m), error: (m) => journal.push(m) };
  const fp = brancher({ db, logger, villeAvecCoordonnees: async () => null });
  const faits = await fp.jumelerCommande('sub_1', { maintenant });
  assert.deepStrictEqual(faits, [{ fiche: 'k1', code: 'AFFICHE', etat: 'jumeler' }]);
  const p = db.base.get('pairings/AFFICHE');
  assert.strictEqual(p.status, 'confirmed');
  assert.strictEqual(p.fid, 'F1');
  assert.strictEqual(p.auto, true);
  assert.strictEqual(p.familyName, '', 'nom d\'attente : la tablette garde « Tablette »');
  assert.ok(db.base.get('commandes/sub_1').tabletteRelieeLe, 'plus de rappel « votre tablette vous attend »');
  assert.strictEqual(db.base.get('pairings/VIEUX').status, 'waiting', 'un seul code confirmé');
  assert.strictEqual(db.base.get('pairings/AUTRE').status, 'waiting', 'jamais le code d\'une autre tablette');
  // Deuxième passage (déclencheur rejoué) : plus rien à confirmer.
  assert.deepStrictEqual(await fp.jumelerCommande('sub_1', { maintenant }), []);
  // Le même code repassé à jumeler (création rejouée) : déjà pris, rien d'écrit deux fois.
  assert.deepStrictEqual(await fp.jumeler(db.doc('pairings/AFFICHE'), { ...p, status: 'waiting' }), { etat: 'deja-pris' });
});

test('remise en main propre : tablette éteinte, perdue ou n° de série non prouvé, rien n\'est confirmé', async () => {
  const { brancher } = require('./famille-preparee');
  const maintenant = Date.now();
  const il_y_a = (min) => ({ toMillis: () => maintenant - min * 60_000 });
  const logger = { info() {}, warn() {}, error() {} };
  const docs = (fiche, cles = { 'clesTablettes/h1': { serie: 'R9XN', tabletUid: 'tab1' } }, ilYaMin = 3) => ({
    'stock/k1': { ref: 'T-003', etat: 'preparee', commande: 'sub_1', serieAndroid: 'R9XN', ...fiche },
    'commandes/sub_1': { fid: 'F1', expedition: 'envoyee', famillePreparee: true },
    'families/F1': { name: 'Votre proche', installation: { preparee: true } },
    ...cles,
    'pairings/CODE': { status: 'waiting', serie: 'R9XN', tabletUid: 'tab1', createdAt: il_y_a(ilYaMin) },
  });
  const essai = async (d) => {
    const db = fausseBase(d);
    await brancher({ db, logger }).jumelerCommande('sub_1', { maintenant });
    return db.base.get('pairings/CODE').status;
  };
  assert.strictEqual(await essai(docs({})), 'confirmed');
  assert.strictEqual(await essai(docs({}, undefined, 90)), 'waiting', 'code d\'il y a 1 h 30 : tablette éteinte depuis');
  assert.strictEqual(await essai(docs({ etat: 'perdue' })), 'waiting');
  assert.strictEqual(await essai(docs({}, {})), 'waiting', 'n° de série écrit par un autre compte : jamais cru');
});

// Tanguy, 29/12 (T-004) : code écrit à 14 h 05, famille créée à 14 h 07, rien avant 14 h 21.
test('reliée après avoir écrit son code : elle entre tout de suite ; endormie, elle est réveillée', async () => {
  const { brancher } = require('./famille-preparee');
  const maintenant = Date.now();
  const logger = { info() {}, warn() {}, error() {} };
  const docs = (commande = {}, ilYaMin = 2) => ({
    'stock/k4': { ref: 'T-004', etat: 'en-stock', commande: 'offerte-1', serieAndroid: 'R4' },
    'commandes/offerte-1': { fid: 'F4', expedition: 'envoyee', ...commande },
    'families/F4': { name: 'Essai', installation: { preparee: true }, chezPapote: {} },
    'clesTablettes/h4': { serie: 'R4', tabletUid: 'tab4' },
    'pairings/CODE': { status: 'waiting', serie: 'R4', tabletUid: 'tab4', push: 'jeton', createdAt: { toMillis: () => maintenant - ilYaMin * 60_000 } },
  });
  const essai = async (d, stock = 'k4') => {
    const db = fausseBase(d);
    const reveils = [];
    await brancher({ db, logger, reveiller: async (code) => { reveils.push(code); } }).tabletteARelier('offerte-1', { stock, maintenant });
    return { statut: db.base.get('pairings/CODE').status, reveils };
  };
  assert.deepStrictEqual(await essai(docs()), { statut: 'confirmed', reveils: [] });
  assert.deepStrictEqual(await essai(docs(), null), { statut: 'confirmed', reveils: [] }, 'par la commande');
  assert.deepStrictEqual(await essai(docs({}, 300)), { statut: 'waiting', reveils: ['CODE'] }, 'écran éteint depuis 5 h : réveillée, elle écrira un code neuf');
  assert.deepStrictEqual(await essai(docs({ expedition: 'a-preparer' })), { statut: 'waiting', reveils: [] }, 'colis pas encore parti : elle reste hors famille');
  assert.deepStrictEqual(await essai(docs({ fid: null })), { statut: 'waiting', reveils: [] });
  assert.deepStrictEqual(await essai(docs({ tabletteRelieeLe: 1 })), { statut: 'waiting', reveils: [] },
    'remplaçante pas encore notée sur la commande : jamais sans « chez Papote »');
});

test('fiche du stock ou commande modifiée : seulement quand le lien change', () => {
  const { ficheRelie, commandeRelie } = regles;
  assert.ok(ficheRelie({ commande: null }, { commande: 'c1' }));
  assert.ok(ficheRelie({ commande: 'c1' }, { commande: 'c1', serieAndroid: 'R4' }), 'n° de série noté après');
  assert.ok(!ficheRelie({ commande: 'c1' }, { commande: 'c1', etat: 'envoyee' }));
  assert.ok(!ficheRelie({ commande: 'c1' }, { commande: null }));
  assert.ok(!ficheRelie({}, { commande: 'c1', etat: 'perdue' }));
  const partie = { fid: 'F1', expedition: 'envoyee' };
  assert.ok(commandeRelie({ expedition: 'envoyee' }, partie));
  assert.ok(commandeRelie(partie, { ...partie, remplacement: { nouvelle: 'k2' } }));
  assert.ok(!commandeRelie({ ...partie, expedition: 'a-preparer' }, partie), 'colis déposé : la tablette voyage, elle n\'entre pas dans le carton');
  assert.ok(!commandeRelie(partie, { ...partie, note: 'x' }));
});

test('« Elle trouvera sa famille » : vérifié avant le carton, comme si le colis était parti (Tanguy 07/12)', () => {
  const { verdictAvantColis } = regles;
  const fiche = { etat: 'preparee', commande: 'sub_1', ref: 'T-004' };
  const commande = { id: 'sub_1', fid: 'F1', expedition: 'a-preparer' };
  const famille = { installation: { preparee: true } };
  const base = { code: { id: 'ABC' }, trouvee: 'S4', ficheId: 'S4', fiche, commande, famille };
  assert.deepStrictEqual(verdictAvantColis(base), { ok: true, etat: 'ok', message: null }, 'colis pas encore parti : simulé parti');
  assert.strictEqual(verdictAvantColis({ ...base, code: null }).etat, 'silence', 'éteinte : on le dit');
  assert.strictEqual(verdictAvantColis({ ...base, trouvee: null }).etat, 'pas-prouvee', 'clé non reliée : elle serait « inconnue » chez le client');
  assert.strictEqual(verdictAvantColis({ ...base, trouvee: 'S9' }).etat, 'autre-tablette', 'une autre tablette allumée devant soi');
  assert.strictEqual(verdictAvantColis({ ...base, fiche: { ...fiche, commande: 'sub_2' } }).etat, 'sans-commande');
  assert.strictEqual(verdictAvantColis({ ...base, famille: { installation: { etape: 'fini' } } }).etat, 'pas-preparee');
  assert.strictEqual(verdictAvantColis({ ...base, commande: { ...commande, fid: null }, famille: null }).etat, 'sans-famille');
  assert.strictEqual(verdictAvantColis({ ...base, fiche: { ...fiche, fid: 'F2' } }).etat, 'autre-famille');
  assert.strictEqual(verdictAvantColis({ ...base, fiche: { ...fiche, etat: 'perdue' } }).etat, 'bloquee');
  // Tablette revenue d'une autre famille, pas remise à zéro : elle n'affiche plus de code. On dit « remettez-la à zéro ».
  const pasVidee = verdictAvantColis({ ...base, code: null, trouvee: null, fiche: { ...fiche, fid: 'F2' } });
  assert.strictEqual(pasVidee.etat, 'autre-famille');
  assert.match(pasVidee.message, /remettez-la à zéro/);
  for (const v of [verdictAvantColis({ ...base, code: null }), verdictAvantColis({ ...base, trouvee: 'S9' })]) {
    assert.ok(v.message && !v.ok, 'chaque refus dit quoi faire');
  }
});

test('responsable tout seul : seulement celui qui a payé (adresse de la commande), ou le premier si la commande n\'a pas d\'adresse', () => {
  const { estLePayeur } = require('./famille-preparee').regles;
  assert.strictEqual(estLePayeur({ proprietaireEmail: 'julie@exemple.fr' }, { email: 'Julie@Exemple.fr' }), true);
  assert.strictEqual(estLePayeur({ proprietaireEmail: 'julie@exemple.fr' }, { email: 'aide@exemple.fr' }), false, 'venu par le QR de la tablette');
  assert.strictEqual(estLePayeur({ proprietaireEmail: 'julie@exemple.fr' }, {}), false);
  assert.strictEqual(estLePayeur({ proprietaireEmail: null }, { email: 'aide@exemple.fr' }), true);
  assert.strictEqual(estLePayeur({}, {}), true);
});

test('prénom proposé dans « Vos informations » : tiré du nom donné au paiement, rien si ce n\'est pas sûr', () => {
  const { prenomDuNom } = require('./famille-preparee').regles;
  assert.strictEqual(prenomDuNom('Julie Martin'), 'Julie');
  assert.strictEqual(prenomDuNom('  jean-pierre  dupont '), 'Jean-pierre');
  assert.strictEqual(prenomDuNom('MARTIN Julie'), 'Julie');
  assert.strictEqual(prenomDuNom('Mme Julie Martin'), 'Julie');
  assert.strictEqual(prenomDuNom('JULIE MARTIN'), 'Julie');
  assert.strictEqual(prenomDuNom('MARTIN'), '', 'un seul mot en capitales : sans doute le nom de famille');
  assert.strictEqual(prenomDuNom('SARL Dupont & Fils 2'), '');
  assert.strictEqual(prenomDuNom(null), '');
});

test('tablette en cours d\'installation : pas d\'e-mail « sans famille » ; inconnue, ou abandonnée depuis un jour : prévenu', async () => {
  const { enInstallation, ABANDON_MS } = require('./suivi-installation');
  const db = { doc: (c) => ({ get: async () => ({ data: () => (c === 'suiviInstallations/R9XN' ? { vuLe: 1000 } : undefined) }) }) };
  assert.strictEqual(await enInstallation(db, 'R9XN', 2000), true);
  assert.strictEqual(await enInstallation(db, 'R9XN', 1000 + ABANDON_MS), false);
  assert.strictEqual(await enInstallation(db, 'AUTRE', 2000), false);
  assert.strictEqual(await enInstallation(db, null, 2000), false);
  // L'alerte « inconnue » reçue un jour ne fait pas taire « envoyée sans commande » plus tard.
  const p = { serie: 'R9XN' };
  const { cle } = regles.alerteSansFamille({ decision: { etat: 'inconnue' }, p });
  assert.notStrictEqual(regles.alerteSansFamille({ decision: { etat: 'sans-commande' }, p, fiche: { etat: 'envoyee' } }).cle, cle);
});

test('jumeler : installation en cours, ni e-mail ni marque ; sinon un seul e-mail', async () => {
  const b = { 'suiviInstallations/R9XN': { vuLe: Date.now() } };
  const mails = [];
  const vide = { get: async () => ({ docs: [], empty: true }) };
  const requete = { where: () => requete, limit: () => requete, ...vide };
  const db = {
    doc: (c) => ({ get: async () => ({ exists: !!b[c], data: () => b[c], get: (k) => (b[c] || {})[k] }), create: async (m) => { b[c] = m; } }),
    collection: () => requete,
  };
  const { jumeler } = brancher({ db, logger: { info() {}, warn() {}, error() {} }, prevenirPapote: async (t) => { mails.push(t); } });
  const code = { status: 'waiting', serie: 'R9XN', tabletUid: 'u1' };
  await jumeler({ id: 'C1' }, code);
  assert.deepStrictEqual([mails.length, Object.keys(b).length], [0, 1]);
  b['suiviInstallations/R9XN'].vuLe = 0;
  await jumeler({ id: 'C2' }, code);
  await jumeler({ id: 'C3' }, code);
  assert.strictEqual(mails.length, 1);
});
