// Tâches planifiées regroupées (taches.js) : chaque tâche tourne exactement quand elle tournait avec sa propre
// fonction planifiée, une tâche en erreur n'arrête pas les autres, alertesTablettes n'a pas changé.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { logger } = require('firebase-functions/v2');
const taches = require('./taches');
const { aLancer, heureParis } = taches._test;

// Les anciennes « schedule » de chaque fonction (avant le regroupement), toutes en Europe/Paris.
const ANCIEN = {
  relancesPaniers: 'every 60 minutes',
  prevenirListeAttente: 'every 60 minutes',
  finDeGrace: 'every 1 hours',
  suivreChezPapote: 'every 60 minutes', // nouvelle (23/12) : tablettes chez Papote
  gestionCourrier: 'every 60 minutes',
  gestionAutomatique: 'every day 04:00',
  restitutions: 'every day 09:00',
  rappelsJumelage: 'every day 10:00',
  alerteMatin: require('./alertes').HORAIRE_PAS_VUE,
  alerteNonVus: 'every 60 minutes', // nouvelle (21/11) : 3 envois de suite pas vus
  alerteForfait: 'every 60 minutes', // nouvelle (5/11) : forfait SIM à 80 et 95 %
  courrielsAReessayer: 'every 60 minutes', // nouvelle (12/11) : e-mail important non parti, un seul nouvel essai
  relancesSepa: 'every day 11:00', // nouvelle (10/11) : « passer au prélèvement »
  gestionCopieVentes: 'every day 06:00', // nouvelle (10/11) : copie des PDF des factures de vente
  alerteSauvegarde: 'every day 09:00', // nouvelle (12/11) : sauvegarde du dimanche de plus de 8 jours
  vusDuMatin: 'every day 08:00', // nouvelle (19/12) : « Mamie a vu vos photos » vus la nuit
  anniversaires: 'every day 09:00', // nouvelle (16/12) : « C'est l'anniversaire de … aujourd'hui »
  bilanSurveillance: 'every 60 minutes', // nouvelle (04/12) : ce qui casse, un e-mail à Papote par nouveauté
  // « Une photo pour Mamie ? » (20/11) : chaque famille à son heure, tirée parmi 17-19 h en semaine, 10-12 h le week-end (14/12).
  relancesPhotos: 'semaine 17,18,19:00, week-end 10,11,12:00',
  gestionRecap: 'every monday 08:00',
  purgeMensuelle: '1 of month 04:00',
  gestionCloture: '0 5 1 * *',
};

// Date et heure à Paris d'un instant, lues sans passer par taches.js.
function paris(ms) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
    weekday: 'long', hourCycle: 'h23',
  }).formatToParts(new Date(ms)).map((x) => [x.type, x.value]));
  return { jour: Number(p.day), heure: Number(p.hour), minute: Number(p.minute), semaine: p.weekday.toLowerCase() };
}

// L'ancienne règle : la tâche tournait-elle à cet instant (heure pile) ?
function tournaitAvant(schedule, ms) {
  const p = paris(ms);
  let m;
  if (/^every (60 minutes|1 hours)$/.test(schedule)) return p.minute === 0;
  if ((m = /^semaine ([\d,]+):00, week-end ([\d,]+):00$/.exec(schedule))) {
    return p.minute === 0 && (['saturday', 'sunday'].includes(p.semaine) ? m[2] : m[1]).split(',').map(Number).includes(p.heure);
  }
  if ((m = /^every day (\d\d):(\d\d)$/.exec(schedule))) return p.heure === +m[1] && p.minute === +m[2];
  if ((m = /^every (\w+day) (\d\d):(\d\d)$/.exec(schedule))) return p.semaine === m[1] && p.heure === +m[2] && p.minute === +m[3];
  if ((m = /^1 of month (\d\d):(\d\d)$/.exec(schedule))) return p.jour === 1 && p.heure === +m[1] && p.minute === +m[2];
  if ((m = /^(\d+) (\d+) 1 \* \*$/.exec(schedule))) return p.jour === 1 && p.heure === +m[2] && p.minute === +m[1];
  throw new Error(`schedule inconnue : ${schedule}`);
}
const avant = (ms) => Object.keys(ANCIEN).filter((nom) => tournaitAvant(ANCIEN[nom], ms)).sort();
const maintenant = (ms) => aLancer(ms).sort();

test('le planning couvre exactement les 11 anciennes tâches, l\'alerte de forfait, les e-mails SEPA, la copie des factures, le nouvel essai des e-mails et l\'alerte de sauvegarde', () => {
  assert.deepStrictEqual(Object.keys(taches.PLANNING).sort(), Object.keys(ANCIEN).sort());
});

test('chaque heure pile de 2026 et 2027 (changements d\'heure compris) : les mêmes tâches qu\'avant', () => {
  const debut = Date.parse('2025-12-31T23:00:00Z');
  const fin = Date.parse('2028-01-01T00:00:00Z');
  const compte = {};
  for (let t = debut; t < fin; t += 3600e3) {
    assert.deepStrictEqual(maintenant(t), avant(t), new Date(t).toISOString());
    for (const nom of aLancer(t)) compte[nom] = (compte[nom] || 0) + 1;
  }
  // Deux ans : 730 jours, 104 lundis (2026 : 52, 2027 : 52), 24 premiers du mois.
  for (const nom of ['gestionAutomatique', 'restitutions', 'rappelsJumelage', 'alerteMatin', 'relancesSepa', 'gestionCopieVentes', 'alerteSauvegarde']) assert.strictEqual(compte[nom], 730, nom);
  for (const nom of ['gestionRecap']) assert.strictEqual(compte[nom], 104, nom);
  for (const nom of ['purgeMensuelle', 'gestionCloture']) assert.strictEqual(compte[nom], 24, nom);
});

test('« Une photo pour Mamie ? » : 17, 18 et 19 h du lundi au vendredi, 10, 11 h et midi le week-end (chaque famille à une seule de ces heures)', () => {
  const a = (iso) => aLancer(Date.parse(iso)).includes('relancesPhotos');
  assert.ok(a('2026-12-11T16:00:00Z'), 'vendredi 17 h');
  assert.ok(a('2026-12-11T17:00:00Z'), 'vendredi 18 h');
  assert.ok(a('2026-12-11T18:00:00Z'), 'vendredi 19 h');
  assert.ok(!a('2026-12-11T19:00:00Z'), 'vendredi 20 h');
  assert.ok(!a('2026-12-11T10:00:00Z'), 'vendredi 11 h');
  assert.ok(a('2026-12-12T09:00:00Z'), 'samedi 10 h');
  assert.ok(a('2026-12-12T11:00:00Z'), 'samedi midi');
  assert.ok(!a('2026-12-12T17:00:00Z'), 'samedi 18 h');
  assert.ok(a('2026-12-13T10:00:00Z'), 'dimanche 11 h');
  assert.ok(a('2026-12-14T17:00:00Z'), 'lundi 18 h');
  assert.ok(a('2026-07-04T09:00:00Z'), 'samedi 11 h, heure d\'été');
  let n = 0;
  for (let t = Date.parse('2026-12-07T00:00:00Z'); t < Date.parse('2026-12-14T00:00:00Z'); t += 3600e3) if (aLancer(t).includes('relancesPhotos')) n += 1;
  assert.strictEqual(n, 21);
});

test('table de dates à Paris, dont les changements d\'heure', () => {
  const H = ['relancesPaniers', 'prevenirListeAttente', 'finDeGrace', 'gestionCourrier', 'alerteForfait', 'alerteNonVus', 'courrielsAReessayer', 'bilanSurveillance', 'suivreChezPapote'];
  const cas = [
    // [instant UTC, heure de Paris, tâches en plus des horaires]
    ['2026-03-29T00:00:00Z', 'dim. 29/03 1 h (avant le passage à l\'heure d\'été)', []],
    ['2026-03-29T01:00:00Z', 'dim. 29/03 3 h (2 h n\'existe pas)', []],
    ['2026-03-29T02:00:00Z', 'dim. 29/03 4 h (heure d\'été)', ['gestionAutomatique']],
    ['2026-03-29T08:00:00Z', 'dim. 29/03 10 h (heure d\'été)', ['rappelsJumelage', 'alerteMatin', 'relancesPhotos']],
    ['2026-03-30T06:00:00Z', 'lun. 30/03 8 h', ['vusDuMatin', 'gestionRecap']],
    ['2026-03-30T07:00:00Z', 'lun. 30/03 9 h', ['restitutions', 'alerteSauvegarde', 'anniversaires']],
    ['2026-10-25T00:00:00Z', 'dim. 25/10 2 h (heure d\'été)', []],
    ['2026-10-25T01:00:00Z', 'dim. 25/10 2 h (heure d\'hiver, deuxième fois)', []],
    ['2026-10-25T03:00:00Z', 'dim. 25/10 4 h (heure d\'hiver)', ['gestionAutomatique']],
    ['2026-10-25T09:00:00Z', 'dim. 25/10 10 h (heure d\'hiver)', ['rappelsJumelage', 'alerteMatin', 'relancesPhotos']],
    ['2026-11-01T03:00:00Z', 'dim. 1/11 4 h', ['gestionAutomatique', 'purgeMensuelle']],
    ['2026-11-01T04:00:00Z', 'dim. 1/11 5 h', ['gestionCloture']],
    ['2026-11-02T07:00:00Z', 'lun. 2/11 8 h', ['vusDuMatin', 'gestionRecap']],
    ['2026-11-02T08:00:00Z', 'lun. 2/11 9 h', ['restitutions', 'alerteSauvegarde', 'anniversaires']],
    ['2026-11-02T09:00:00Z', 'lun. 2/11 10 h', ['rappelsJumelage', 'alerteMatin']],
    ['2026-11-04T08:00:00Z', 'mer. 4/11 9 h', ['restitutions', 'alerteSauvegarde', 'anniversaires']],
    ['2026-11-04T22:00:00Z', 'mer. 4/11 23 h', []],
    ['2027-02-01T03:00:00Z', 'lun. 1/02 4 h', ['gestionAutomatique', 'purgeMensuelle']],
    ['2027-02-01T04:00:00Z', 'lun. 1/02 5 h', ['gestionCloture']],
    ['2027-02-01T07:00:00Z', 'lun. 1/02 8 h', ['vusDuMatin', 'gestionRecap']],
    ['2027-03-01T03:00:00Z', 'lun. 1/03 4 h', ['gestionAutomatique', 'purgeMensuelle']],
    ['2027-03-28T02:00:00Z', 'dim. 28/03 4 h (heure d\'été)', ['gestionAutomatique']],
    ['2027-03-29T06:00:00Z', 'lun. 29/03 8 h (heure d\'été)', ['vusDuMatin', 'gestionRecap']],
  ];
  for (const [iso, libelle, plus] of cas) {
    const t = Date.parse(iso);
    assert.deepStrictEqual(maintenant(t), [...H, ...plus].sort(), libelle);
    assert.deepStrictEqual(maintenant(t), avant(t), `${libelle} : comme avant`);
  }
});

test('un départ quelques secondes en retard (ou en avance) compte pour l\'heure pile', () => {
  const quatreHeures = Date.parse('2026-11-01T03:00:00Z');
  assert.deepStrictEqual(heureParis(quatreHeures + 45e3), { heure: 4, lundi: false, weekend: true, jour: 1, mois: '2026-11', date: '2026-11-01' });
  assert.deepStrictEqual(heureParis(quatreHeures - 10e3), { heure: 4, lundi: false, weekend: true, jour: 1, mois: '2026-11', date: '2026-11-01' });
  assert.ok(aLancer(quatreHeures + 5 * 60e3).includes('purgeMensuelle'));
});

function stubs(erreurs = {}) {
  const lancees = [];
  const t = {};
  for (const nom of Object.keys(taches.PLANNING)) {
    t[nom] = async () => {
      lancees.push(nom);
      await new Promise((r) => setImmediate(r));
      if (erreurs[nom]) throw new Error(erreurs[nom]);
      return nom;
    };
  }
  return { t, lancees };
}

test('tachesHoraires : toutes les heures pile à Paris, lance les tâches dues', async () => {
  const { t, lancees } = stubs();
  const f = taches.planifier(t);
  assert.strictEqual(f.__endpoint.scheduleTrigger.schedule, '0 * * * *');
  assert.strictEqual(f.__endpoint.scheduleTrigger.timeZone, 'Europe/Paris');
  assert.strictEqual(f.__endpoint.timeoutSeconds, 1800);
  // Lundi 1er février 2027, 4 h à Paris.
  const bilan = await f.run({ scheduleTime: '2027-02-01T03:00:00.000Z' });
  assert.deepStrictEqual(lancees.sort(), ['alerteForfait', 'alerteNonVus', 'bilanSurveillance', 'courrielsAReessayer', 'finDeGrace', 'gestionAutomatique', 'gestionCourrier', 'prevenirListeAttente', 'purgeMensuelle', 'relancesPaniers', 'suivreChezPapote']);
  assert.deepStrictEqual(Object.values(bilan), ['ok', 'ok', 'ok', 'ok', 'ok', 'ok', 'ok', 'ok', 'ok', 'ok', 'ok']);
});

test('une tâche en erreur n\'arrête pas les autres et reste visible (logger.error)', async (ctx) => {
  const journal = [];
  ctx.mock.method(logger, 'error', (...args) => journal.push(args));
  const { t, lancees } = stubs({ restitutions: 'Stripe indisponible', relancesPaniers: 'SMTP refusé' });
  delete t.alerteSauvegarde; // tâche absente : erreur, les autres tournent quand même
  const f = taches.planifier(t);
  // Lundi 2 novembre 2026, 9 h à Paris.
  const bilan = await f.run({ scheduleTime: '2026-11-02T08:00:00.000Z' });
  assert.deepStrictEqual(lancees.sort(), ['alerteForfait', 'alerteNonVus', 'anniversaires', 'bilanSurveillance', 'courrielsAReessayer', 'finDeGrace', 'gestionCourrier', 'prevenirListeAttente', 'relancesPaniers', 'restitutions', 'suivreChezPapote']);
  assert.deepStrictEqual(bilan, {
    suivreChezPapote: 'ok', prevenirListeAttente: 'ok', relancesPaniers: 'erreur', finDeGrace: 'ok', gestionCourrier: 'ok', alerteForfait: 'ok', alerteNonVus: 'ok', courrielsAReessayer: 'ok', bilanSurveillance: 'ok', restitutions: 'erreur', alerteSauvegarde: 'erreur', anniversaires: 'ok',
  });
  assert.deepStrictEqual(journal.map((j) => j[0]).sort(), [
    'Tâche planifiée alerteSauvegarde en erreur', 'Tâche planifiée relancesPaniers en erreur', 'Tâche planifiée restitutions en erreur',
  ]);
  assert.strictEqual(journal.find((j) => j[0].includes('restitutions'))[1].message, 'Stripe indisponible');
});

test('une tâche lente ne retarde pas le départ des autres', async () => {
  const parties = [];
  let liberer;
  const t = {
    relancesPaniers: async () => { parties.push('relancesPaniers'); await new Promise((r) => { liberer = r; }); },
    prevenirListeAttente: async () => { parties.push('prevenirListeAttente'); },
    finDeGrace: async () => { parties.push('finDeGrace'); },
    suivreChezPapote: async () => { parties.push('suivreChezPapote'); },
    gestionCourrier: async () => { parties.push('gestionCourrier'); },
    alerteForfait: async () => { parties.push('alerteForfait'); },
    alerteNonVus: async () => { parties.push('alerteNonVus'); },
    courrielsAReessayer: async () => { parties.push('courrielsAReessayer'); },
    bilanSurveillance: async () => { parties.push('bilanSurveillance'); },
  };
  const course = taches._test.lancer(t, Date.parse('2026-11-04T22:00:00Z'), null);
  await new Promise((r) => setImmediate(r));
  assert.deepStrictEqual(parties.sort(), ['alerteForfait', 'alerteNonVus', 'bilanSurveillance', 'courrielsAReessayer', 'finDeGrace', 'gestionCourrier', 'prevenirListeAttente', 'relancesPaniers', 'suivreChezPapote']);
  liberer();
  assert.deepStrictEqual(await course, { suivreChezPapote: 'ok', prevenirListeAttente: 'ok', relancesPaniers: 'ok', finDeGrace: 'ok', gestionCourrier: 'ok', alerteForfait: 'ok', alerteNonVus: 'ok', courrielsAReessayer: 'ok', bilanSurveillance: 'ok' });
});

test('index.js : trois fonctions planifiées seulement, alertesTablettes inchangée, toutes les tâches branchées', () => {
  const fonctions = require('./index');
  const planifiees = Object.keys(fonctions).filter((k) => fonctions[k] && fonctions[k].__endpoint && fonctions[k].__endpoint.scheduleTrigger);
  assert.deepStrictEqual(planifiees.sort(), ['alertesTablettes', 'copieCoffre', 'tachesHoraires']);
  const alertes = fonctions.alertesTablettes.__endpoint;
  assert.strictEqual(alertes.scheduleTrigger.schedule, 'every 5 minutes');
  assert.strictEqual(alertes.scheduleTrigger.timeZone, 'Europe/Paris');
  assert.strictEqual(fonctions.alertesTablettes, require('./alertes').alertesTablettes);
  for (const nom of Object.keys(ANCIEN)) {
    assert.strictEqual(fonctions[nom], undefined, `${nom} n'est plus une fonction déployée`);
    assert.strictEqual(typeof fonctions.tachesHoraires.taches[nom], 'function', `${nom} branchée`);
  }
  const secrets = fonctions.tachesHoraires.__endpoint.secretEnvironmentVariables.map((s) => s.key).sort();
  assert.deepStrictEqual(secrets, ['ANTHROPIC_API_KEY', 'FACTURES_MOT_DE_PASSE', 'MAIL_MOT_DE_PASSE', 'SENDCLOUD_API', 'STRIPE_SECRET']);
  // Aucun autre onSchedule dans le code (au-delà de 3, Cloud Scheduler est payant).
  const appels = fs.readdirSync(__dirname).filter((f) => f.endsWith('.js') && !f.endsWith('.test.js'))
    .flatMap((f) => (fs.readFileSync(path.join(__dirname, f), 'utf8').match(/onSchedule\(/g) || []).map(() => f));
  assert.deepStrictEqual(appels.sort(), ['alertes.js', 'coffre.js', 'taches.js']);
});

// ---------- Rattrapage (24/12) ----------
const HEURE = 3600e3;
// Fait tourner les heures pile de `de` pendant `n` heures ; panne(nom, ms) : la tâche échoue. Rend [[tâche, heure ISO]].
async function tourner({ de, n, panne = () => false, memoire = taches._test.suiviEnMemoire(), sauf = () => false }) {
  const passages = [];
  for (let i = 0; i < n; i += 1) {
    const ms = Date.parse(de) + i * HEURE;
    if (sauf(ms)) continue;
    const t = Object.fromEntries(Object.keys(taches.PLANNING).map((nom) => [nom, async () => {
      passages.push([nom, new Date(ms).toISOString().slice(0, 13)]);
      if (panne(nom, ms)) throw new Error('panne');
    }]));
    await taches._test.lancer(t, ms, memoire);
  }
  return { passages, memoire, de: (nom) => passages.filter(([p]) => p === nom).map(([, h]) => h) };
}

test('rattrapage : sans panne, chaque tâche du jour passe une seule fois, à son heure', async () => {
  const r = await tourner({ de: '2027-02-26T23:00:00Z', n: 24 * 5 });
  for (const [nom, quand] of Object.entries(taches.PLANNING)) {
    if (typeof quand === 'string' || Array.isArray(quand)) continue;
    assert.strictEqual(r.de(nom).length, quand.premier || quand.lundi ? 1 : 5, nom);
  }
  assert.deepStrictEqual((await r.memoire.lire()).rates, {});
});

test('rattrapage : la première fois (publication en plein après-midi), rien n\'est rejoué', async () => {
  const r = await tourner({ de: '2027-03-10T14:00:00Z', n: 8 });
  for (const [nom, quand] of Object.entries(taches.PLANNING)) if (quand.heure) assert.strictEqual(r.de(nom).length, 0, nom);
});

test('rattrapage : tâche ratée relancée l\'heure d\'après, puis plus rien ; heure sautée rattrapée aussi', async () => {
  const rate = await tourner({ de: '2027-03-09T23:00:00Z', n: 24, panne: (nom, ms) => nom === 'alerteMatin' && ms < Date.parse('2027-03-10T11:00:00Z') });
  assert.deepStrictEqual(rate.de('alerteMatin'), ['2027-03-10T09', '2027-03-10T10', '2027-03-10T11']);
  const saute = await tourner({ de: '2027-03-08T23:00:00Z', n: 48, sauf: (ms) => ms === Date.parse('2027-03-10T09:00:00Z') });
  assert.deepStrictEqual(saute.de('rappelsJumelage'), ['2027-03-09T09', '2027-03-10T10']);
});

test('rattrapage : la tâche du 1er est relancée les jours suivants, jamais deux fois après une réussite', async () => {
  const r = await tourner({ de: '2027-02-28T23:00:00Z', n: 24 * 40, panne: (nom, ms) => nom === 'purgeMensuelle' && ms < Date.parse('2027-03-03T12:00:00Z') });
  const jourParis = (iso) => new Date(`${iso}:00:00Z`).toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' });
  const parJour = {};
  for (const h of r.de('purgeMensuelle')) parJour[jourParis(h)] = (parJour[jourParis(h)] || 0) + 1;
  // Panne jusqu'au 3 à midi : six essais par jour au plus, réussie le 4, puis plus rien avant le 1er avril.
  assert.deepStrictEqual(parJour, { '2027-03-01': 6, '2027-03-02': 6, '2027-03-03': 6, '2027-03-04': 1, '2027-04-01': 1 });
});

test('rattrapage : rien n\'est écrit aux familles le soir, ni un « a vu vos photos » l\'après-midi', async () => {
  const toujours = await tourner({ de: '2027-03-09T23:00:00Z', n: 24, panne: (nom) => ['restitutions', 'vusDuMatin', 'relancesPhotos'].includes(nom) });
  assert.strictEqual(toujours.de('vusDuMatin').at(-1), '2027-03-10T10', '11 h à Paris');
  assert.strictEqual(toujours.de('restitutions').length, 6);
  assert.deepStrictEqual(toujours.de('relancesPhotos'), ['2027-03-10T16', '2027-03-10T17', '2027-03-10T18'], 'ses heures à elle, sans rattrapage');
  const soir = await tourner({ de: '2027-03-08T23:00:00Z', n: 48, sauf: (ms) => ms >= Date.parse('2027-03-10T05:00:00Z') && ms < Date.parse('2027-03-10T19:00:00Z') });
  for (const nom of ['restitutions', 'alerteMatin', 'rappelsJumelage', 'anniversaires']) assert.strictEqual(soir.de(nom).length, 1, nom);
});

test('rattrapage : après une longue panne, trois tâches de plus par heure au maximum', async () => {
  const memoire = taches._test.suiviEnMemoire();
  await tourner({ de: '2027-03-08T23:00:00Z', n: 24, memoire });
  const r = await tourner({ de: '2027-03-10T13:00:00Z', n: 6, memoire });
  const parHeure = {};
  for (const [nom, h] of r.passages) if (taches.PLANNING[nom].heure) parHeure[h] = (parHeure[h] || 0) + 1;
  assert.ok(Object.values(parHeure).every((n) => n <= 3), JSON.stringify(parHeure));
  for (const nom of ['restitutions', 'alerteMatin', 'rappelsJumelage', 'relancesSepa', 'gestionCopieVentes', 'gestionAutomatique', 'alerteSauvegarde']) assert.strictEqual(r.de(nom).length, 1, nom);
});

test('rattrapage : fonction coupée en plein milieu, relancée et comptée comme un échec ; pas les anniversaires, qui partiraient deux fois', async () => {
  const memoire = taches._test.suiviEnMemoire();
  await memoire.noter({ faites: { anniversaires: '2027-03-09', restitutions: '2027-03-09' },
    essais: { anniversaires: { jour: '2027-03-10', n: 1, enCours: true }, restitutions: { jour: '2027-03-10', n: 1, enCours: true } } });
  assert.deepStrictEqual(taches._test.aRattraper(await memoire.lire(), Date.parse('2027-03-10T09:00:00Z')), ['restitutions']);
  await tourner({ de: '2027-03-10T09:00:00Z', n: 1, memoire, panne: (nom) => nom === 'restitutions' });
  assert.strictEqual((await memoire.lire()).rates.restitutions.n, 2, 'coupée puis en erreur : deux de suite');
  await tourner({ de: '2027-03-10T10:00:00Z', n: 1, memoire });
  assert.strictEqual((await memoire.lire()).rates.restitutions, undefined, 'réussie : oublié');
});

test('rattrapage : suivi illisible, les tâches tournent à leur heure comme avant', async () => {
  const memoire = { lire: async () => { throw new Error('base en panne'); }, noter: async () => { throw new Error('jamais appelé'); } };
  const r = await tourner({ de: '2027-03-09T23:00:00Z', n: 24, memoire });
  assert.strictEqual(r.de('restitutions').length, 1);
});

test('rattrapage : suivi abîmé (réussites perdues, essais finis sans échec), rien n\'est relancé', async () => {
  // L'état trouvé en ligne le lundi 28/12 : le récap de 8 h réussi, sa réussite effacée par les tâches suivantes.
  const suivi = { faites: {}, essais: { gestionRecap: { jour: '2026-12-28', n: 1, enCours: false }, gestionCloture: { jour: '2026-12-01', n: 1, enCours: false } }, rates: {} };
  assert.deepStrictEqual(taches._test.aRattraper(suivi, Date.parse('2026-12-28T11:00:00Z')), []);
  suivi.rates = { gestionRecap: { n: 1, le: 0 } };
  assert.deepStrictEqual(taches._test.aRattraper(suivi, Date.parse('2026-12-28T11:00:00Z')), ['gestionRecap'], 'en erreur : relancé');
});
