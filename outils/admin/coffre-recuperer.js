// Récupère une copie de secours du coffre (functions/coffre.js) et la range comme une sauvegarde du dimanche :
// restaurer.js la relit ensuite sans rien savoir du coffre. Ne fait que LIRE le coffre.
//
//   node coffre-recuperer.js --coffre <bucket>                          : liste les copies disponibles
//   node coffre-recuperer.js --coffre <bucket> --copie papote-2027-…    : récupère celle-là (« derniere » : la plus récente)
//        [--dossier recuperation] [--sans-photos]
//
// Droit nécessaire : « Lecteur des objets Storage » sur le coffre, donné par Tanguy le temps de l'opération puis retiré
// (docs/surveillance/COFFRE.md). Clé : PAPOTE_CLE_ADMIN ou %USERPROFILE%\.papote\cle-admin-firebase.json.
// Les accès des tablettes sont rechiffrés avec la phrase secrète des sauvegardes avant d'être écrits sur le disque
// (jamais en clair) ; sans phrase, ils ne sont pas écrits et c'est dit.
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const zlib = require('zlib');
const { pipeline } = require('stream/promises');
const lib = require('./sauvegarde-lib');

const NOM = /^papote-\d{4}-\d{2}-\d{2}-\d{2}-\d{2}-\d{2}$/;
const DONNEES = ['documents', 'comptes', 'fichiers'];

// Les copies complètes du coffre (avec leur entete.json), de la plus ancienne à la plus récente.
async function lister(coffre) {
  const [fichiers] = await coffre.getFiles({ prefix: 'base/', autoPaginate: true });
  return fichiers.map((f) => f.name.split('/')).filter((m) => m.length === 3 && m[2] === 'entete.json' && NOM.test(m[1])).map((m) => m[1]).sort();
}

const periodeAvant = (p) => {
  const [a, m] = p.split('-').map(Number);
  return m > 2 ? `${a}-${String(m - 2).padStart(2, '0')}` : `${a - 1}-11`;
};

async function recuperer({ coffre, copie = 'derniere', dossier, phrase = null, photos = true, progression = () => {}, parallele = 8 }) {
  const copies = await lister(coffre);
  const nom = copie === 'derniere' ? copies[copies.length - 1] : copie;
  if (!nom || !copies.includes(nom)) throw new Error(`copie ${nom || ''} introuvable ou incomplète dans le coffre`);
  const final = path.join(dossier, nom);
  if (fs.existsSync(final)) throw new Error(`${final} existe déjà`);
  const enCours = `${final}.en-cours`;
  fs.rmSync(enCours, { recursive: true, force: true });
  fs.mkdirSync(enCours, { recursive: true });
  const lire = (f) => coffre.file(`base/${nom}/${f}`);
  const entete = JSON.parse((await lire('entete.json').download())[0].toString('utf8'));
  for (const d of DONNEES) await pipeline(lire(`${d}.jsonl.gz`).createReadStream({ decompress: false }), zlib.createGunzip(), fs.createWriteStream(path.join(enCours, `${d}.jsonl`)));

  let acces = 0;
  if (entete.motsDePasse && phrase) {
    const { chiffrer2 } = require('./chiffrement');
    const clair = zlib.gunzipSync((await lire('mots-de-passe.jsonl.gz').download({ decompress: false }))[0]).toString('utf8').trimEnd();
    const paquet = chiffrer2(Buffer.from(clair), phrase);
    fs.writeFileSync(path.join(enCours, lib.MOTS_DE_PASSE), paquet);
    acces = entete.motsDePasse.comptes;
    entete.motsDePasse = { ...entete.motsDePasse, chiffres: true, octets: paquet.length };
  }
  fs.writeFileSync(path.join(enCours, 'entete.json'), JSON.stringify(entete, null, 1));
  // Mêmes contrôles qu'une sauvegarde du dimanche (nombre de lignes et empreinte de chaque fichier).
  await lib.verifierDossier(enCours);
  fs.renameSync(enCours, final);

  const manquants = [];
  let recuperes = 0;
  if (photos) {
    const racine = path.resolve(dossier, 'fichiers');
    const index = {};
    const liste = [];
    for await (const f of lib.lignes(path.join(final, 'fichiers.jsonl'))) liste.push(f);
    for (let i = 0; i < liste.length; i += parallele) {
      await Promise.all(liste.slice(i, i + parallele).map(async (f) => {
        const cible = path.resolve(racine, ...f.chemin.split('/'));
        if (!cible.startsWith(racine + path.sep)) throw new Error(`chemin refusé : ${f.chemin}`);
        // Au début d'une période de 2 mois, une photo peut n'être encore que dans la période d'avant.
        const essais = [f.coffre, f.coffre.replace(`medias/${entete.periode}/`, `medias/${periodeAvant(entete.periode)}/`)];
        let contenu = null;
        for (const e of new Set(essais)) {
          try { [contenu] = await coffre.file(e).download(); break; } catch (x) { if (x.code !== 404) throw x; }
        }
        if (!contenu || (f.md5 && crypto.createHash('md5').update(contenu).digest('base64') !== f.md5)) { manquants.push(f.chemin); return; }
        fs.mkdirSync(path.dirname(cible), { recursive: true });
        fs.writeFileSync(cible, contenu);
        index[f.chemin] = { md5: f.md5, taille: f.taille, type: f.type, ...(f.meta ? { meta: f.meta } : {}) };
        recuperes += 1;
        progression(recuperes, liste.length);
      }));
    }
    fs.mkdirSync(racine, { recursive: true });
    fs.writeFileSync(path.join(racine, 'index.json'), JSON.stringify(index));
  }
  return { nom, dossier: final, entete, acces, fichiers: recuperes, manquants };
}

module.exports = { lister, recuperer };

if (require.main === module) {
  const option = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i > 0 && process.argv[i + 1] ? process.argv[i + 1] : d; };
  (async () => {
    const bucket = option('coffre', process.env.BUCKET_COFFRE);
    if (!bucket) { console.error('Usage : node coffre-recuperer.js --coffre <bucket> [--copie derniere|papote-<date>] [--dossier recuperation] [--sans-photos]'); process.exit(1); }
    const cle = process.env.PAPOTE_CLE_ADMIN || path.join(os.homedir(), '.papote', 'cle-admin-firebase.json');
    const admin = require('firebase-admin');
    const app = admin.initializeApp(fs.existsSync(cle) ? { credential: admin.credential.cert(require(cle)) } : {});
    const coffre = admin.storage(app).bucket(bucket);
    const copie = option('copie', null);
    if (!copie) {
      const copies = await lister(coffre);
      console.log(copies.length ? `${copies.length} copie(s) :\n${copies.join('\n')}` : 'Aucune copie complète dans le coffre.');
      return;
    }
    const phrase = require('./chiffrement').phraseSecrete();
    const r = await recuperer({ coffre, copie, dossier: option('dossier', 'recuperation'), phrase, photos: !process.argv.includes('--sans-photos'), progression: (n, t) => process.stdout.write(`\r${n} / ${t} fichiers`) });
    console.log(`\nRécupérée et contrôlée : ${r.dossier} (${r.entete.documents.lignes} documents, ${r.entete.comptes.lignes} comptes, ${r.fichiers} fichiers).`);
    if (r.entete.motsDePasse && !r.acces) console.log('ATTENTION : accès des tablettes NON récupérés, phrase secrète des sauvegardes introuvable.');
    if (r.manquants.length) console.log(`ATTENTION : ${r.manquants.length} fichier(s) absents du coffre ou abîmés :\n${r.manquants.slice(0, 20).join('\n')}`);
    console.log(`Suite : node restaurer.js ${r.dossier}   (montre ce qui serait fait, sans rien changer)`);
  })().catch((e) => { console.error('Récupération impossible :', e.message); process.exit(1); });
}
