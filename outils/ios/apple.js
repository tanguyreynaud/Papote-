// Signature de l'appli iPhone par l'API d'App Store Connect, pour le workflow « Envoi iPhone » (aucun Mac chez Papote).
//
//   node outils/ios/apple.js fiche <dossier>      crée l'identifiant fr.mapapote.famille s'il manque, puis vérifie que la
//                                                 fiche de l'appli existe (Apple ne la laisse créer qu'à la main)
//   node outils/ios/apple.js preparer <dossier>   identifiant fr.mapapote.famille et ses options, certificat d'un jour,
//                                                 profil : écrit signature.p12, papote.mobileprovision, infos.json
//   node outils/ios/apple.js nettoyer <dossier>   retire de chez Apple ce certificat et ce profil
//
// Le dossier contient déjà cle.p8 et compte.json ({ keyId, issuerId }), tirés du secret APPLE_ENVOI (préparé sur le PC
// par outils/ios/preparer-cle-github.ps1). Un certificat neuf à chaque envoi, retiré ensuite : rien de plus à garder ni
// à perdre, et une appli déjà chez Apple n'en dépend plus (Apple la signe de nouveau).
// Rien de secret n'est affiché : le journal d'un dépôt public est lisible par tous.
'use strict';

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const APPLI = 'fr.mapapote.famille';
const OPTIONS = ['PUSH_NOTIFICATIONS', 'ASSOCIATED_DOMAINS', 'USERNOTIFICATIONS_TIMESENSITIVE'];
const API = 'https://api.appstoreconnect.apple.com/v1';

/** Jeton d'accès signé avec la clé (10 minutes ; Apple en accepte 20). */
function jeton({ cle, keyId, issuerId, maintenant = Date.now() }) {
  const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const s = Math.floor(maintenant / 1000);
  const corps = `${b64({ alg: 'ES256', kid: keyId, typ: 'JWT' })}.${b64({ iss: issuerId, iat: s, exp: s + 600, aud: 'appstoreconnect-v1' })}`;
  const signe = crypto.sign('sha256', Buffer.from(corps), { key: cle, dsaEncoding: 'ieee-p1363' });
  return `${corps}.${signe.toString('base64url')}`;
}

/** Appels à l'API. Une erreur dit ce qu'Apple répond, jamais la clé ni le jeton. */
function client({ cle, keyId, issuerId, base = API }) {
  return async (methode, chemin, data) => {
    const r = await fetch(`${base}${chemin}`, {
      method: methode,
      headers: { Authorization: `Bearer ${jeton({ cle, keyId, issuerId })}`, 'Content-Type': 'application/json' },
      ...(data ? { body: JSON.stringify({ data }) } : {}),
      signal: AbortSignal.timeout(60_000),
    });
    const texte = await r.text();
    const lu = texte ? JSON.parse(texte) : {};
    if (!r.ok) {
      const e = new Error(`Apple, ${methode} ${chemin.split('?')[0]} : ${r.status} ${(lu.errors || []).map((x) => x.detail || x.title).join(' / ')}`);
      e.statut = r.status;
      throw e;
    }
    return lu.data;
  };
}

/** L'identifiant de l'appli, créé la première fois, avec les options qu'elle utilise (ios/project.yml). */
async function identifiant(api) {
  const trouves = await api('GET', `/bundleIds?filter[identifier]=${APPLI}&limit=50`);
  // Le filtre d'Apple rend aussi ceux qui commencent pareil.
  let b = trouves.find((x) => x.attributes.identifier === APPLI);
  if (!b) {
    b = await api('POST', '/bundleIds', { type: 'bundleIds', attributes: { identifier: APPLI, name: 'Papote', platform: 'IOS' } });
  }
  const la = new Set((await api('GET', `/bundleIds/${b.id}/bundleIdCapabilities`)).map((x) => x.attributes.capabilityType));
  for (const capabilityType of OPTIONS.filter((o) => !la.has(o))) {
    await api('POST', '/bundleIdCapabilities', {
      type: 'bundleIdCapabilities', attributes: { capabilityType }, relationships: { bundleId: { data: { type: 'bundleIds', id: b.id } } },
    });
  }
  return { id: b.id, equipe: b.attributes.seedId };
}

/** Sans fiche dans App Store Connect, Apple refuse l'envoi : le savoir avant de compiler. */
async function fiche(api) {
  await identifiant(api);
  const la = await api('GET', `/apps?filter[bundleId]=${APPLI}&limit=50`);
  if (!la.some((a) => a.attributes.bundleId === APPLI)) {
    throw new Error(`L'identifiant ${APPLI} est prêt chez Apple. Reste à créer la fiche de l'appli (appstoreconnect.apple.com > Apps > +), puis relancer.`);
  }
}

const openssl = (args, env) => execFileSync('openssl', args, { stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, ...env } });

async function preparer(dossier, api) {
  const f = (nom) => path.join(dossier, nom);
  const infosPath = f('infos.json');
  const infos = {};
  // Noté au fur et à mesure : « nettoyer » retire ce qui existe, même si la suite échoue.
  const noter = (plus) => { Object.assign(infos, plus); fs.writeFileSync(infosPath, JSON.stringify(infos), { mode: 0o600 }); };
  const bundle = await identifiant(api);
  noter({ equipe: bundle.equipe });

  openssl(['req', '-new', '-newkey', 'rsa:2048', '-nodes', '-keyout', f('signature.key'), '-out', f('demande.csr'), '-subj', '/CN=Papote Famille/C=FR']);
  const cert = await api('POST', '/certificates', {
    type: 'certificates', attributes: { certificateType: 'DISTRIBUTION', csrContent: fs.readFileSync(f('demande.csr'), 'utf8') },
  });
  noter({ certificat: cert.id });
  fs.writeFileSync(f('signature.cer'), Buffer.from(cert.attributes.certificateContent, 'base64'));
  openssl(['x509', '-inform', 'DER', '-in', f('signature.cer'), '-out', f('signature.pem')]);
  const motDePasse = crypto.randomBytes(24).toString('hex');
  openssl(['pkcs12', '-export', '-inkey', f('signature.key'), '-in', f('signature.pem'), '-out', f('signature.p12'), '-passout', 'env:P12',
    // Chiffrements lus par le trousseau du Mac, quel que soit l'openssl installé.
    '-keypbe', 'PBE-SHA1-3DES', '-certpbe', 'PBE-SHA1-3DES', '-macalg', 'sha1'], { P12: motDePasse });
  fs.writeFileSync(f('signature.mdp'), motDePasse, { mode: 0o600 });
  fs.rmSync(f('signature.key'));

  const profil = await api('POST', '/profiles', {
    type: 'profiles',
    attributes: { name: `Papote envoi ${new Date().toISOString().slice(0, 19)}`, profileType: 'IOS_APP_STORE' },
    relationships: {
      bundleId: { data: { type: 'bundleIds', id: bundle.id } },
      certificates: { data: [{ type: 'certificates', id: cert.id }] },
    },
  });
  noter({ profil: profil.id, profilUuid: profil.attributes.uuid, profilNom: profil.attributes.name });
  fs.writeFileSync(f('papote.mobileprovision'), Buffer.from(profil.attributes.profileContent, 'base64'));
  return infos;
}

async function nettoyer(dossier, api) {
  const infosPath = path.join(dossier, 'infos.json');
  if (!fs.existsSync(infosPath)) return [];
  const infos = JSON.parse(fs.readFileSync(infosPath, 'utf8'));
  const retires = [];
  for (const [quoi, chemin] of [['profil', 'profiles'], ['certificat', 'certificates']]) {
    if (!infos[quoi]) continue;
    try { await api('DELETE', `/${chemin}/${infos[quoi]}`); } catch (e) { if (e.statut !== 404) throw e; }
    retires.push(quoi);
  }
  return retires;
}

module.exports = { jeton, client, identifiant, fiche, preparer, nettoyer, APPLI, OPTIONS };

if (require.main === module) {
  (async () => {
    const [geste, dossier] = process.argv.slice(2);
    if (!['fiche', 'preparer', 'nettoyer'].includes(geste) || !dossier) throw new Error('Usage : node outils/ios/apple.js fiche|preparer|nettoyer <dossier>');
    const { keyId, issuerId } = JSON.parse(fs.readFileSync(path.join(dossier, 'compte.json'), 'utf8').replace(/^\uFEFF/, ''));
    const api = client({ cle: fs.readFileSync(path.join(dossier, 'cle.p8'), 'utf8'), keyId, issuerId });
    if (geste === 'fiche') { await fiche(api); console.log('Fiche de l\'appli trouvée.'); }
    else if (geste === 'preparer') { await preparer(dossier, api); console.log('Signature prête.'); }
    else console.log(`Retiré de chez Apple : ${(await nettoyer(dossier, api)).join(', ') || 'rien'}.`);
  })().catch((e) => { console.error(e.message); process.exit(1); });
}
