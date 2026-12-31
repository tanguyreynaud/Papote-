// Lance tous les parcours (parcours/*.parcours.js) en plusieurs groupes en parallèle, chacun avec ses propres émulateurs :
// les parcours passent l'essentiel de leur temps à attendre que le serveur simulé soit au calme, pas à calculer.
// D'un bloc, ils prenaient 40 min en CI (31/12) et faisaient à eux seuls la durée d'une publication du serveur.
//
//   npm run parcours                                  tous les fichiers, en 4 groupes (2 sur une petite machine)
//   npm run parcours -- argent retour                 seulement ces fichiers (début du nom)
//   PARCOURS_GROUPES=1 npm run parcours               d'un bloc, comme avant
//   node parcours/lancer.js --liste                   la répartition, sans rien lancer
//
// Rien n'est retiré : la liste vient du dossier, chaque fichier est dans exactement un groupe, et le compte rendu de
// chaque fichier est exigé à la fin (un groupe coupé ou un fichier oublié rend la commande rouge).

const { spawn, spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const ICI = __dirname;
const SUFFIXE = '.parcours.js';

// Durées mesurées en CI (secondes, 31/12), seulement pour équilibrer les groupes ; un fichier absent d'ici compte 20 s.
const DUREES = {
  'sauvegarde': 252, 'taches-seules': 222, 'temps': 106, 'cout': 101, 'argent-a5-a9': 92, 'logique': 88, 'regler': 85,
  'retour': 83, 'sos-reseau': 68, 'sim-hors-service': 57, 'argent-24-12': 56, 'cas-limites': 56, 'limites': 54,
  'panne-prorata': 50, 'retours-remplacements': 50, 'resiliation': 47, 'chat-compte': 43, 'depart': 42,
  'hospitalisation-premier-mois': 42, 'securite': 41, 'argent': 39, 'passer-offerte': 36, 'surveillance': 35,
  'mise-en-route': 30, 'audit-argent': 29, 'roles': 29, 'casse-impaye': 28, 'relecture-annuler': 28, 'croises': 25,
  'premiere-semaine': 24, 'sepa': 24, 'suppression-compte': 24, 'carte-payeur': 23, 'm0-alertes': 23,
  'retours-arriere': 22, 'menage': 21, 'casse-rendue': 20, 'colis-en-route': 19, 'combinaisons': 17,
  'declaration': 16, 'fausses-commandes': 16, 'coupe-circuit': 14, 'lancement': 14, 'securite-lot-v': 14,
  'sim-installation': 14, 'forfaits-sim': 11, 'sos-urgence': 11, 'ancien-responsable': 10, 'courriels-rejetes': 10,
  'mauvais-jours': 10, 'jeton-unique': 9, 'parcours-client': 9, 'connexion-payeur': 7, 'liste-attente': 6,
  'reclamation': 6, 'code-remplacement': 5, 'desinscription': 5, 'installation-qr': 5, 'recevoir-colis': 5,
  'charge': 1,
};

function fichiers(filtres = []) {
  const tous = fs.readdirSync(ICI).filter((f) => f.endsWith(SUFFIXE)).sort();
  if (!filtres.length) return tous;
  for (const x of filtres) if (!tous.some((f) => f.startsWith(x))) throw new Error(`Aucun parcours ne commence par « ${x} ».`);
  return tous.filter((f) => filtres.some((x) => f.startsWith(x)));
}

/** Les plus longs d'abord, chacun dans le groupe le moins chargé. */
function repartir(liste, nombre) {
  const groupes = Array.from({ length: Math.max(1, Math.min(nombre, liste.length)) }, () => ({ duree: 0, fichiers: [] }));
  const duree = (f) => DUREES[f.slice(0, -SUFFIXE.length)] ?? 20;
  for (const f of [...liste].sort((a, b) => duree(b) - duree(a) || a.localeCompare(b))) {
    const g = groupes.reduce((a, b) => (b.duree < a.duree ? b : a));
    g.duree += duree(f);
    g.fichiers.push(f);
  }
  return groupes;
}

/** Les réglages des émulateurs du groupe n : ceux de firebase.json, avec des ports à lui. */
function reglages(n, dossier) {
  const r = JSON.parse(fs.readFileSync(path.join(ICI, 'firebase.json'), 'utf8'));
  const e = r.emulators;
  const plus = 10 * n; // ports à la suite, sans jamais croiser ceux d'un autre émulateur (8 groupes au plus)
  e.firestore = { ...e.firestore, port: e.firestore.port + plus, websocketPort: 9150 + plus };
  e.auth = { ...e.auth, port: e.auth.port + plus };
  e.hub = { port: 4400 + plus };
  e.logging = { port: 4500 + plus };
  const f = path.join(dossier, 'firebase.json');
  fs.writeFileSync(f, JSON.stringify(r, null, 2));
  return f;
}

function lancerGroupe(g, n, racine) {
  const dossier = path.join(racine, `groupe-${n + 1}`);
  // Un TMPDIR par groupe : les émulateurs y rangent leurs fichiers de travail, l'arrêt de l'un gênait les autres (24/12).
  const tmp = path.join(dossier, 'tmp');
  fs.mkdirSync(tmp, { recursive: true });
  const rapport = path.join(dossier, 'rapport.txt');
  const essais = ['node --test --test-concurrency=1 --test-timeout=300000',
    '--test-reporter=spec --test-reporter-destination=stdout',
    `--test-reporter="${path.join(ICI, 'rapport-fichiers.js')}" --test-reporter-destination="${rapport}"`,
    ...g.fichiers.map((f) => `"${path.join(ICI, f)}"`)].join(' ');
  const commande = `npx --yes firebase-tools@14 emulators:exec --only firestore,auth --project demo-papote --config "${reglages(n, dossier)}" ${JSON.stringify(essais)}`;
  const debut = Date.now();
  return new Promise((fini) => {
    const p = spawn(commande, { cwd: path.join(ICI, '..'), shell: true, env: { ...process.env, TMPDIR: tmp, TMP: tmp, TEMP: tmp }, stdio: ['ignore', 'pipe', 'pipe'] });
    const sortie = [];
    p.stdout.on('data', (d) => sortie.push(d));
    p.stderr.on('data', (d) => sortie.push(d));
    const signe = setInterval(() => console.log(`… groupe ${n + 1} : ${Math.round((Date.now() - debut) / 60000)} min`), 120_000);
    const clore = (code, erreur) => {
      clearInterval(signe);
      const vus = fs.existsSync(rapport) ? fs.readFileSync(rapport, 'utf8').split('\n').filter(Boolean).map((l) => path.basename(l)) : [];
      const absents = g.fichiers.filter((f) => !vus.includes(f));
      const ok = code === 0 && !absents.length;
      const min = ((Date.now() - debut) / 60000).toFixed(1);
      console.log(`\n======== Groupe ${n + 1} (${g.fichiers.length} fichiers, ${min} min) : ${ok ? 'vert' : 'ROUGE'} ========\n${Buffer.concat(sortie)}`);
      if (erreur) console.log(`::error::Groupe ${n + 1} : ${erreur.message}`);
      if (absents.length) console.log(`::error::Groupe ${n + 1} : parcours sans compte rendu : ${absents.join(', ')}`);
      fini({ n: n + 1, ok, min });
    };
    p.on('error', (e) => clore(1, e));
    p.on('close', (code) => clore(code));
  });
}

/** Outils et émulateur téléchargés une seule fois, avant les groupes : lancés ensemble sur une machine neuve, ils
 * téléchargeaient tous le même fichier et lisaient celui d'un autre encore incomplet (groupes 1 et 4 rouges, 31/12). */
function preparer() {
  const r = spawnSync('npx --yes firebase-tools@14 setup:emulators:firestore', { cwd: path.join(ICI, '..'), shell: true, encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`Émulateur Firestore non préparé :\n${r.stdout}${r.stderr}`);
}

async function principal() {
  const args = process.argv.slice(2);
  const liste = fichiers(args.filter((a) => !a.startsWith('--')));
  const nombre = Number(process.env.PARCOURS_GROUPES) || (os.availableParallelism() >= 4 ? 4 : 2);
  const groupes = repartir(liste, nombre);
  console.log(`${liste.length} parcours en ${groupes.length} groupe(s) :`);
  groupes.forEach((g, i) => console.log(`  ${i + 1} (~${Math.round(g.duree / 60)} min) : ${g.fichiers.map((f) => f.slice(0, -SUFFIXE.length)).join(' ')}`));
  if (args.includes('--liste')) return;
  preparer();
  const racine = fs.mkdtempSync(path.join(os.tmpdir(), 'papote-parcours-'));
  const bilans = await Promise.all(groupes.map((g, i) => lancerGroupe(g, i, racine)));
  fs.rmSync(racine, { recursive: true, force: true });
  console.log(`\n${bilans.map((b) => `Groupe ${b.n} : ${b.ok ? 'vert' : 'ROUGE'} (${b.min} min)`).join('\n')}`);
  if (bilans.some((b) => !b.ok)) process.exitCode = 1;
}

if (require.main === module) principal().catch((e) => { console.error(e.message); process.exitCode = 1; });
module.exports = { fichiers, repartir, DUREES };
