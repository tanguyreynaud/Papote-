const test = require('node:test');
const assert = require('node:assert');
const {
  creer, resumeParc, resumeEtat, nettoyerQuestion, filtrerLiens, LIENS_FIXES, QUOTA_JOUR, MESSAGE_QUOTA, MESSAGE_PANNE, GUIDE,
} = require('./ia-admin')._test;

const MAINTENANT = Date.UTC(2026, 9, 26, 9, 30);
const ADMIN = { auth: { uid: 'u-admin', token: { admin: true } } };

// Fausse base : quelques documents (avec des données personnelles qui ne doivent jamais partir), select et
// fieldMask respectés comme Firestore, et chaque écriture notée.
function fausseBase(docs = {}) {
  const ecrits = [];
  const lire = (chemin) => docs[chemin];
  const champ = (d, p) => p.split('.').reduce((o, k) => (o == null ? undefined : o[k]), d);
  const garder = (d, champs) => {
    if (!d || !champs) return d;
    const r = {};
    for (const p of champs) {
      const v = champ(d, p);
      if (v === undefined) continue;
      const ks = p.split('.');
      let o = r;
      ks.slice(0, -1).forEach((k) => { o = o[k] = o[k] || {}; });
      o[ks[ks.length - 1]] = v;
    }
    return r;
  };
  const instantane = (chemin, d) => ({ id: chemin.split('/').pop(), exists: d !== undefined, get: (p) => champ(d, p), data: () => d });
  const ref = (chemin) => ({ chemin, get: async () => instantane(chemin, lire(chemin)) });
  const requete = (nom, filtre = () => true, champs = null) => ({
    where: (k, op, v) => requete(nom, (d) => filtre(d) && ({
      in: () => v.includes(champ(d, k)),
      '>': () => (champ(d, k) instanceof Date ? champ(d, k) : new Date(champ(d, k))) > v,
      '!=': () => champ(d, k) !== v,
    }[op] || (() => champ(d, k) === v))(), champs),
    orderBy: () => requete(nom, filtre, champs),
    limit: () => requete(nom, filtre, champs),
    select: (...c) => requete(nom, filtre, c),
    get: async () => ({
      docs: Object.entries(docs).filter(([c, d]) => c.startsWith(`${nom}/`) && c.split('/').length === 2 && filtre(d))
        .map(([c, d]) => instantane(c, garder(d, champs))),
    }),
  });
  return {
    ecrits,
    doc: ref,
    collection: (nom) => requete(nom),
    getAll: async (...args) => {
      const options = args.length && !args[args.length - 1].chemin ? args.pop() : {};
      return args.map((r) => instantane(r.chemin, garder(lire(r.chemin), options.fieldMask)));
    },
    runTransaction: async (fn) => fn({
      get: async (r) => instantane(r.chemin, lire(r.chemin)),
      set: (r, d) => { ecrits.push(r.chemin); docs[r.chemin] = { ...(docs[r.chemin] || {}), ...d }; },
    }),
  };
}

// Parc réaliste, avec les données personnelles qu'on trouve vraiment sur ces fiches.
function parc() {
  return {
    'stock/T-001': { ref: 'T-001', etat: 'chez-client', fid: 'f-jeanne', tabletUid: 'tab-jeanne', simId: 'S1', commande: 'CMD-GH78', sim: '07 45 12 34 56', numero: 'BV60P-0001' },
    'stock/T-002': { ref: 'T-002', etat: 'en-stock' },
    'families/f-jeanne': { name: 'Mamie Jeanne', abonnement: { statut: 'actif', stripeCustomerId: 'cus_secret' }, adresse: '4 rue de la Gare, Lyon' },
    'families/f-jeanne/members/tab-jeanne': {
      role: 'tablette', email: 'tablette@exemple.fr', lastOnline: MAINTENANT - 15 * 60000, battery: { level: 82, charging: true },
      sim: { iccid: '8933150000000001', operateur: 'Sosh', dataMoisMo: 214, dataCycleMo: 150 }, photoURL: 'https://exemple.invalid/photo.jpg',
    },
    'sims/S1': { statut: 'active', go: 1, jourRenouvellement: 13, numero: '07 45 12 34 56', iccid: '8933150000000001', cb: 'Visa …4242' },
    'commandes/CMD-GH78': { nom: 'Julie Martin', email: 'julie@exemple.fr', telephone: '06 12 34 56 78', livraison: { adresse: '4 rue de la Gare' }, pause: { jusqua: MAINTENANT + 10 * 864e5 } },
  };
}

function fauxClient(reponse = { content: [{ type: 'text', text: '1. Ouvrez la tablette. [Ouvrir](#tablette/T-001)' }] }) {
  const appels = [];
  return {
    appels,
    client: () => ({ messages: { create: async (corps) => { appels.push(corps); if (reponse instanceof Error) throw reponse; return reponse; } } }),
  };
}

test('refuse sans connexion', async () => {
  const f = fauxClient();
  const base = fausseBase(parc());
  const iaAdmin = creer({ db: () => base, client: f.client, maintenant: () => MAINTENANT });
  await assert.rejects(iaAdmin({ data: { question: 'Tablette perdue ?' } }), (e) => e.code === 'unauthenticated');
  assert.strictEqual(f.appels.length, 0);
  assert.deepStrictEqual(base.ecrits, []);
});

test('refuse un compte sans badge admin, même avec admin: "true"', async () => {
  const f = fauxClient();
  const base = fausseBase(parc());
  const iaAdmin = creer({ db: () => base, client: f.client, maintenant: () => MAINTENANT });
  for (const token of [{}, { admin: 'true' }, { admin: 1 }]) {
    await assert.rejects(iaAdmin({ auth: { uid: 'u-x', token }, data: { question: 'Tablette perdue ?' } }), (e) => e.code === 'permission-denied');
  }
  assert.strictEqual(f.appels.length, 0);
  assert.deepStrictEqual(base.ecrits, []);
});

test('répond avec le guide et l’état du parc, et n’écrit que le compteur du jour', async () => {
  const f = fauxClient();
  const base = fausseBase(parc());
  const iaAdmin = creer({ db: () => base, client: f.client, maintenant: () => MAINTENANT });
  const r = await iaAdmin({ ...ADMIN, data: { question: 'La tablette de Mamie Jeanne ne répond plus' } });
  assert.deepStrictEqual(r, { ok: true, reponse: '1. Ouvrez la tablette. [Ouvrir](#tablette/T-001)' });
  assert.deepStrictEqual(base.ecrits, ['iaAdminQuota/2026-10-26']);
  const corps = f.appels[0];
  assert.strictEqual(corps.model, 'claude-sonnet-5-5');
  assert.ok(corps.max_tokens <= 1000);
  // Le guide est fixe et mis en cache ; l'état du parc vient après.
  assert.strictEqual(corps.system[1].text, GUIDE);
  assert.deepStrictEqual(corps.system[1].cache_control, { type: 'ephemeral' });
  const etat = corps.system[2].text;
  for (const vu of ['T-001', 'Mamie Jeanne', 'abonnement actif', 'il y a 15 min', 'batterie 82 %', 'data utilisée 150 Mo sur 1000 Mo depuis le dernier renouvellement', 'prochain renouvellement automatique du forfait le 13 novembre', 'pause hospitalisation', '#sim/S1', '#commande/CMD-GH78']) {
    assert.ok(etat.includes(vu), `l'état du parc devrait dire « ${vu} »`);
  }
  // Le stock aussi est dans l'état (« combien de tablettes en stock ? »), après celles chez les clients.
  assert.ok(etat.indexOf('Tablette T-002') > etat.indexOf('Tablette T-001'));
  for (const section of ['## En bref', '## Tablettes', '## Commandes en cours', '## Cartes SIM']) assert.ok(etat.includes(section), section);
});

test('aucune donnée personnelle dans ce qui part chez Anthropic', async () => {
  const f = fauxClient();
  const base = fausseBase(parc());
  const iaAdmin = creer({ db: () => base, client: f.client, maintenant: () => MAINTENANT });
  await iaAdmin({ ...ADMIN, data: { question: 'Appeler julie@exemple.fr au 06 12 34 56 78 ou +33 6 12 34 56 78 ?' } });
  const envoye = JSON.stringify(f.appels[0]);
  for (const prive of ['julie@exemple.fr', 'Julie Martin', '06 12 34 56 78', '+33 6 12 34 56 78', '07 45 12 34 56', 'rue de la Gare', 'tablette@exemple.fr',
    '8933150000000001', 'Visa', 'cus_secret', 'photo.jpg', 'BV60P-0001', 'Lycamobile']) {
    assert.ok(!envoye.includes(prive), `« ${prive} » ne doit pas partir chez Anthropic`);
  }
  assert.ok(envoye.includes('[e-mail masqué]') && envoye.includes('[numéro masqué]'));
});

test('résumé du parc : même lu sans select, ne recopie que les champs permis', () => {
  const { texte } = resumeParc({
    stock: [{ id: 'T-001', ref: 'T-001', etat: 'chez-client', fid: 'f', tabletUid: 't', simId: 'S1', sim: '07 45 12 34 56', telephone: '06 11 22 33 44' }],
    familles: new Map([['f', { nom: 'Papi [Henri](https://pirate.example)', statut: 'impaye', graceJusqua: MAINTENANT + 3 * 864e5, email: 'x@y.fr' }]]),
    membres: new Map([['t', { lastOnline: null, email: 'x@y.fr' }]]),
    sims: new Map([['S1', { statut: 'suspendue', numero: '07 45 12 34 56' }]]),
  }, MAINTENANT);
  assert.ok(!texte.includes('07 45') && !texte.includes('06 11') && !texte.includes('x@y.fr'));
  assert.ok(!texte.includes('](https://pirate'), 'un nom de famille ne fabrique pas de lien');
  assert.ok(texte.includes('paiement en retard') && texte.includes('mise en pause prévue dans 3 j') && texte.includes('jamais vu') && texte.includes('suspendue'));
});

test('quota du jour atteint : message calme, pas d’appel à Anthropic', async () => {
  const f = fauxClient();
  const docs = parc();
  docs['iaAdminQuota/2026-10-26'] = { n: QUOTA_JOUR };
  const base = fausseBase(docs);
  const iaAdmin = creer({ db: () => base, client: f.client, maintenant: () => MAINTENANT });
  const r = await iaAdmin({ ...ADMIN, data: { question: 'Paiement refusé ?' } });
  assert.deepStrictEqual(r, { ok: false, raison: 'quota', reponse: MESSAGE_QUOTA });
  assert.strictEqual(f.appels.length, 0);
  assert.deepStrictEqual(base.ecrits, []);
});

test('la 40e question passe, la 41e non', async () => {
  const f = fauxClient();
  const docs = parc();
  docs['iaAdminQuota/2026-10-26'] = { n: QUOTA_JOUR - 1 };
  const base = fausseBase(docs);
  const iaAdmin = creer({ db: () => base, client: f.client, maintenant: () => MAINTENANT });
  assert.strictEqual((await iaAdmin({ ...ADMIN, data: { question: 'Paiement refusé ?' } })).ok, true);
  assert.strictEqual((await iaAdmin({ ...ADMIN, data: { question: 'Paiement refusé ?' } })).raison, 'quota');
  assert.strictEqual(f.appels.length, 1);
});

test('compteur illisible : question refusée plutôt qu’illimitée', async () => {
  const f = fauxClient();
  const base = { ...fausseBase(parc()), runTransaction: async () => { throw new Error('contention'); } };
  const iaAdmin = creer({ db: () => base, client: f.client, maintenant: () => MAINTENANT });
  assert.strictEqual((await iaAdmin({ ...ADMIN, data: { question: 'Paiement refusé ?' } })).raison, 'quota');
  assert.strictEqual(f.appels.length, 0);
});

test('Anthropic en panne ou qui refuse : message calme qui renvoie au guide', async () => {
  for (const reponse of [new Error('529 overloaded'), { stop_reason: 'refusal', content: [] }, { content: [{ type: 'thinking', thinking: '' }] }]) {
    const f = fauxClient(reponse);
    const iaAdmin = creer({ db: () => fausseBase(parc()), client: f.client, maintenant: () => MAINTENANT });
    const r = await iaAdmin({ ...ADMIN, data: { question: 'Panne Firebase ?' } });
    assert.strictEqual(r.ok, false);
    assert.ok(/6 cas du guide/.test(r.reponse), r.reponse);
  }
  const f = fauxClient(new Error('x'));
  const r = await creer({ db: () => fausseBase(parc()), client: f.client, maintenant: () => MAINTENANT })({ ...ADMIN, data: { question: 'Panne ?' } });
  assert.deepStrictEqual(r, { ok: false, raison: 'indisponible', reponse: MESSAGE_PANNE });
});

test('état du parc illisible : répond quand même avec le guide', async () => {
  const f = fauxClient();
  const base = { ...fausseBase(parc()), collection: () => { throw new Error('base indisponible'); } };
  const r = await creer({ db: () => base, client: f.client, maintenant: () => MAINTENANT })({ ...ADMIN, data: { question: 'Tablette cassée ?' } });
  assert.strictEqual(r.ok, true);
  assert.ok(f.appels[0].system[2].text.includes('illisible'));
  // La fiche n'a pas été lue : son lien n'est plus permis.
  assert.strictEqual(r.reponse, '1. Ouvrez la tablette. Ouvrir');
});

test('question vide ou trop longue', async () => {
  const f = fauxClient();
  const iaAdmin = creer({ db: () => fausseBase(parc()), client: f.client, maintenant: () => MAINTENANT });
  await assert.rejects(iaAdmin({ ...ADMIN, data: { question: '  ' } }), (e) => e.code === 'invalid-argument');
  await assert.rejects(iaAdmin({ ...ADMIN, data: {} }), (e) => e.code === 'invalid-argument');
  await iaAdmin({ ...ADMIN, data: { question: 'x'.repeat(5000) } });
  assert.strictEqual(f.appels[0].messages[0].content.length, 500);
});

test('liens : seuls les écrans de l’admin permis restent cliquables', () => {
  const permis = [...LIENS_FIXES, '#tablette/T-001'];
  const brut = [
    '1. Ouvrez la **tablette** : [Ouvrir la tablette](#tablette/T-001).',
    '2. Une autre : [T-999](#tablette/T-999) ou [Réglages](#outils/maintenance).',
    '3. Voir [Stripe](https://dashboard.stripe.com) et pas [ce site](https://pirate.example/x) ni [js](javascript:alert(1)).',
    '4. Ou bien https://pirate.example/y et www.pirate.example.',
  ].join('\n');
  assert.strictEqual(filtrerLiens(brut, permis), [
    '1. Ouvrez la tablette : [Ouvrir la tablette](#tablette/T-001).',
    '2. Une autre : T-999 ou Réglages.',
    '3. Voir [Stripe](https://dashboard.stripe.com) et pas ce site ni js.',
    '4. Ou bien et.',
  ].join('\n'));
});

test('la réponse renvoyée garde les liens permis et retire les autres', async () => {
  const f = fauxClient({ content: [{ type: 'text', text: '1. [Carte SIM](#sim/S1) puis [Ailleurs](#sim/S9).' }] });
  const r = await creer({ db: () => fausseBase(parc()), client: f.client, maintenant: () => MAINTENANT })({ ...ADMIN, data: { question: 'SIM sans données ?' } });
  assert.strictEqual(r.reponse, '1. [Carte SIM](#sim/S1) puis Ailleurs.');
});

test('question : e-mails et numéros masqués, le reste gardé', () => {
  assert.strictEqual(nettoyerQuestion(' La tablette T-006\nne répond plus depuis 2 h '), 'La tablette T-006 ne répond plus depuis 2 h');
  assert.strictEqual(nettoyerQuestion('Rappeler a.b@c.fr au 0612345678'), 'Rappeler [e-mail masqué] au [numéro masqué]');
  assert.strictEqual(nettoyerQuestion('Le 03/11/2026, forfait de 1000 Mo'), 'Le 03/11/2026, forfait de 1000 Mo');
  assert.strictEqual(nettoyerQuestion(42), '');
});

test('le guide du serveur a les 6 cas et les liens de la page #aide', () => {
  for (const cas of ['Tablette perdue ou volée', 'Paiement refusé', "Mamie à l'hôpital", 'Panne Firebase', 'Carte SIM sans données', 'Tablette cassée']) {
    assert.ok(GUIDE.includes(`## ${cas}`), `cas manquant : ${cas}`);
  }
  const liens = [...GUIDE.matchAll(/\]\(([^)]+)\)/g)].map((m) => m[1]);
  assert.ok(liens.length >= 18);
  for (const l of liens) assert.ok(LIENS_FIXES.includes(l), `lien du guide hors de la liste permise : ${l}`);
});

test('requête : réglage de réflexion accepté par Claude Sonnet 5.5 (« disabled » y est refusé avec une erreur 400)', () => {
  const corps = require('./ia-admin')._test.requete('Combien de tablettes en stock ?', { texte: '', liens: [] }, Date.now());
  assert.deepStrictEqual(corps.thinking, { type: 'between_tools' });
  assert.ok(['low', 'medium', 'high'].includes(corps.output_config.effort));
});

// Un vrai matin d'admin : une tablette muette, un colis en route, une commande à préparer, une carte SIM qui se
// renouvelle bientôt, une alerte envoyée hier, et des données personnelles partout.
function matin() {
  const H = 3600e3;
  return {
    ...parc(),
    'stock/T-006': { ref: 'T-006', etat: 'chez-client', fid: 'f-henri', tabletUid: 'tab-henri', simId: 'S4', commande: 'CMD-IM90', numero: 'BV60P-0006' },
    'families/f-henri': { name: 'Papi Henri', abonnement: { statut: 'actif' } },
    'families/f-henri/members/tab-henri': { lastOnline: MAINTENANT - 5 * H, battery: { level: 15, charging: false }, sim: { dataCycleMo: 870 } },
    'sims/S4': { statut: 'active', go: 1, operateur: 'Sosh', numero: '07 51 23 45 67', periode: 'mois', jourRenouvellement: 28, renouvellementAuto: true },
    'sims/S6': { statut: 'stock', operateur: 'Sosh', iccid: '8933010000000006', activerAvant: MAINTENANT + 20 * 864e5 },
    'commandes/CMD-IM90': { code: 'PAPO-IM90', nom: 'Nicolas Faure', email: 'nicolas@exemple.fr', fid: 'f-henri', expedition: 'envoyee', envoyeeLe: MAINTENANT - 40 * 864e5, tabletteRelieeLe: MAINTENANT - 38 * 864e5, famillePreparee: true },
    'commandes/CMD-EF56': { code: 'PAPO-EF56', nom: 'Sophie Bernard', email: 'sophie@exemple.fr', telephone: '06 98 76 54 32', fid: 'f-suzanne', famillePreparee: true,
      expedition: 'envoyee', envoyeeLe: MAINTENANT - 3 * 864e5, suivi: '12345678', livraison: { adresse: '12 rue des Lilas', ville: 'Privas', cp: '07000' },
      etiquettes: { aller: { colis: 1, etape: 'Colis disponible au point relais' } }, creeLe: MAINTENANT - 5 * 864e5 },
    'families/f-suzanne': { name: 'Mamie Suzanne', abonnement: { statut: 'actif' } },
    'stock/T-004': { ref: 'T-004', etat: 'envoyee', commande: 'CMD-EF56', fid: 'f-suzanne' },
    'commandes/CMD-AB12': { code: 'PAPO-AB12', nom: 'Claire Dupont', email: 'claire@exemple.fr', expedition: 'a-preparer', creeLe: MAINTENANT - 864e5, livraison: { ville: 'Aubenas' } },
    'alertes/a1': { genre: 'silence', le: new Date(MAINTENANT - 20 * H), fid: 'f-henri', tablette: 'tab-henri', telephones: 2 },
    'alertes/vieille': { genre: 'sos', le: new Date(MAINTENANT - 30 * 864e5), fid: 'f-henri' },
  };
}

test('état complet : chiffres en bref, tablette muette, colis, SIM, alertes, À faire', async () => {
  const f = fauxClient();
  const base = fausseBase(matin());
  await creer({ db: () => base, client: f.client, maintenant: () => MAINTENANT })({ ...ADMIN, data: { question: 'Quelle tablette ne répond plus ?' } });
  const etat = f.appels[0].system[2].text;
  const bref = etat.slice(etat.indexOf('## En bref'), etat.indexOf('## ', etat.indexOf('## En bref') + 3));
  for (const vu of ['plus de 100 min sans signe de vie) : T-006 (Papi Henri)', 'en stock, pas activée : 1', 'active : 2', 'à préparer : 1', 'colis en route (tablette pas encore dans sa famille) : 1', 'S4 le', 'actif : 3']) {
    assert.ok(bref.includes(vu), `En bref devrait dire « ${vu} » :\n${bref}`);
  }
  assert.ok(/Tablette T-006[^\n]*NE RÉPOND PLUS[^\n]*batterie 15 % sur batterie/.test(etat));
  assert.ok(!/Tablette T-001[^\n]*NE RÉPOND PLUS/.test(etat), 'T-001 a répondu il y a 15 min');
  assert.ok(/Commande PAPO-EF56[^\n]*client Sophie B\.[^\n]*famille « Mamie Suzanne »[^\n]*point relais à Privas[^\n]*suivi Mondial Relay 12345678[^\n]*« Colis disponible au point relais »[^\n]*pas encore entrée dans la famille/.test(etat), etat);
  assert.ok(/Commande PAPO-AB12[^\n]*Claire D\.[^\n]*à préparer/.test(etat));
  assert.ok(/Carte SIM S6[^\n]*à activer avant le/.test(etat));
  assert.ok(/tablette qui ne répond plus · famille « Papi Henri » · tablette T-006 · 2 téléphones prévenus/.test(etat));
  assert.ok(!etat.includes('SOS ·'), 'une alerte de plus de 7 jours n’est pas citée');
  assert.ok(/## À faire[^#]*1 tablette à envoyer/.test(etat), 'la liste À faire du récap est reprise');
  const envoye = JSON.stringify(f.appels[0]);
  for (const prive of ['Sophie Bernard', 'Claire Dupont', 'Nicolas Faure', 'sophie@exemple.fr', '06 98 76 54 32', '12 rue des Lilas', '07 51 23 45 67', 'BV60P-0006', '8933010000000006']) {
    assert.ok(!envoye.includes(prive), `« ${prive} » ne doit pas partir chez Anthropic`);
  }
});

test('conversation : les 4 derniers échanges suivent la question, nettoyés', async () => {
  const f = fauxClient();
  const iaAdmin = creer({ db: () => fausseBase(parc()), client: f.client, maintenant: () => MAINTENANT });
  const historique = [
    { q: 'vieux 1', r: 'a' }, { q: 'vieux 2', r: 'b' },
    { q: 'Quelle tablette ne répond plus ?', r: 'T-006 chez Papi Henri.\n[Fiche](#tablette/T-006)' },
    { q: 'Son proche c’est jean@x.fr ?', r: 'Je ne vois pas les e-mails.' },
    { q: 'ok', r: '' }, { q: 'Merci', r: 'De rien.' }, 'n’importe quoi', { q: 42, r: {} },
  ];
  await iaAdmin({ ...ADMIN, data: { question: 'Et sa batterie ?', historique } });
  const m = f.appels[0].messages;
  // Les échanges vides ou illisibles sont ignorés, puis les 4 derniers gardés (« vieux 1 » tombe).
  assert.deepStrictEqual(m.map((x) => x.content), ['vieux 2', 'b', 'Quelle tablette ne répond plus ?', 'T-006 chez Papi Henri.\n[Fiche](#tablette/T-006)',
    'Son proche c’est [e-mail masqué] ?', 'Je ne vois pas les e-mails.', 'Merci', 'De rien.', 'Et sa batterie ?']);
  assert.deepStrictEqual(m.map((x) => x.role), ['user', 'assistant', 'user', 'assistant', 'user', 'assistant', 'user', 'assistant', 'user']);
  // Sans historique : la question seule, comme avant.
  await iaAdmin({ ...ADMIN, data: { question: 'Et sa batterie ?', historique: 'x' } });
  assert.strictEqual(f.appels[1].messages.length, 1);
});

test('nom du client : prénom et initiale seulement', () => {
  const { clientCourt } = require('./ia-admin')._test;
  assert.strictEqual(clientCourt('Julie Martin'), 'Julie M.');
  assert.strictEqual(clientCourt('  Jean-Pierre  de la Tour '), 'Jean-Pierre D.');
  assert.strictEqual(clientCourt('Cher'), 'Cher');
  assert.strictEqual(clientCourt('julie@exemple.fr'), null);
  assert.strictEqual(clientCourt(null), null);
});

test('coût mensuel des SIM : total déjà additionné, cartes actives seulement', () => {
  const { texte } = resumeEtat({
    sims: new Map([
      ['S1', { id: 'S1', statut: 'active', prix: 299 }],
      ['S3', { id: 'S3', statut: 'active', prix: 499 }],
      ['S5', { id: 'S5', statut: 'suspendue', prix: 299 }],
    ]),
  }, MAINTENANT);
  assert.ok(texte.includes('7,98 € pour 2 cartes (S1 2,99 €, S3 4,99 €)'), texte);
});
