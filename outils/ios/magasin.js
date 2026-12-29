// Page de l'appli dans l'App Store, remplie en BROUILLON depuis ios/magasin/ (textes et images validés par Tanguy, 28/12).
//
//   node outils/ios/magasin.js <dossier>     dossier : cle.p8 et compte.json, écrits par « apple.js cles »
//
// N'envoie jamais rien à l'examen d'Apple et ne publie rien : ces deux gestes restent à Tanguy, sur appstoreconnect.apple.com.
// S'arrête si la version n'est plus un brouillon. Peut être relancé : les images d'avant sont remplacées.
'use strict';

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { client, APPLI } = require('./apple');

const SOURCE = path.join(__dirname, '..', '..', 'ios', 'magasin');
const BROUILLON = ['PREPARE_FOR_SUBMISSION', 'DEVELOPER_REJECTED', 'REJECTED', 'METADATA_REJECTED'];
// iPhone 6,9 pouces (1320 x 2868) : Apple réduit lui-même pour les autres.
const ECRAN = 'APP_IPHONE_67';
const LIMITES = { sousTitre: 30, motsCles: 100, promotion: 170, description: 4000 };

function lireFiche(source = SOURCE) {
  const f = JSON.parse(fs.readFileSync(path.join(source, 'fiche.json'), 'utf8'));
  f.description = f.description.join('\n');
  for (const [champ, max] of Object.entries(LIMITES)) {
    if ([...f[champ]].length > max) throw new Error(`fiche.json : « ${champ} » dépasse ${max} caractères.`);
  }
  const images = fs.readdirSync(path.join(source, 'images')).filter((n) => /\.(jpg|png)$/.test(n)).sort()
    .map((nom) => ({ nom, contenu: fs.readFileSync(path.join(source, 'images', nom)) }));
  if (!images.length || images.length > 10) throw new Error('Il faut de 1 à 10 images.');
  return { ...f, images };
}

const brouillon = (liste) => liste.find((x) => BROUILLON.includes(x.attributes.appVersionState || x.attributes.appStoreState || x.attributes.state));
const enFrancais = (liste) => liste.find((x) => /^fr/.test(x.attributes.locale));

async function poserImage(api, ensemble, { nom, contenu }, envoyer) {
  const image = await api('POST', '/appScreenshots', {
    type: 'appScreenshots', attributes: { fileName: nom, fileSize: contenu.length },
    relationships: { appScreenshotSet: { data: { type: 'appScreenshotSets', id: ensemble } } },
  });
  for (const o of image.attributes.uploadOperations) {
    const r = await envoyer(o.url, {
      method: o.method, headers: Object.fromEntries(o.requestHeaders.map((h) => [h.name, h.value])),
      body: contenu.subarray(o.offset, o.offset + o.length), signal: AbortSignal.timeout(120_000),
    });
    if (!r.ok) throw new Error(`Image ${nom} : envoi refusé (${r.status}).`);
  }
  await api('PATCH', `/appScreenshots/${image.id}`, {
    type: 'appScreenshots', id: image.id, attributes: { uploaded: true, sourceFileChecksum: crypto.createHash('md5').update(contenu).digest('hex') },
  });
  return image.id;
}

/** Apple relit chaque image après l'envoi : une mauvaise taille n'est dite qu'à ce moment-là. */
async function verifierImages(api, ensemble, { essais = 20, pause = 6000 } = {}) {
  for (let i = 0; i < essais; i++) {
    const etats = (await api('GET', `/appScreenshotSets/${ensemble}/appScreenshots?limit=50`)).map((x) => x.attributes.assetDeliveryState || {});
    const ratee = etats.find((e) => e.state === 'FAILED');
    if (ratee) throw new Error(`Image refusée par Apple : ${(ratee.errors || []).map((e) => e.description || e.code).join(' / ')}`);
    if (etats.every((e) => e.state === 'COMPLETE')) return etats.length;
    await new Promise((r) => setTimeout(r, pause));
  }
  throw new Error('Images envoyées, mais Apple ne les a pas encore toutes validées.');
}

/** Classification par âge, droits sur le contenu et prix : les réponses de fiche.json. Rend ce qu'Apple a gardé. */
async function completer(api, fiche, appli, infos) {
  const age = await api('GET', `/appInfos/${infos.id}/ageRatingDeclaration`);
  const lus = (await api('PATCH', `/ageRatingDeclarations/${age.id}`, { type: 'ageRatingDeclarations', id: age.id, attributes: fiche.age })) || {};
  await api('PATCH', `/apps/${appli.id}`, { type: 'apps', id: appli.id, attributes: { contentRightsDeclaration: fiche.contenuTiers ? 'USES_THIRD_PARTY_CONTENT' : 'DOES_NOT_USE_THIRD_PARTY_CONTENT' } });
  let prix = await api('GET', `/apps/${appli.id}/appPriceSchedule`).catch((e) => { if (e.statut === 404) return null; throw e; });
  const manuels = prix ? await api('GET', `/appPriceSchedules/${prix.id}/manualPrices?limit=50`).catch((e) => { if (e.statut === 404) return []; throw e; }) : [];
  if (!manuels.length) {
    const gratuit = (await api('GET', `/apps/${appli.id}/appPricePoints?filter[territory]=FRA&limit=200`)).find((x) => Number(x.attributes.customerPrice) === 0);
    if (!gratuit) throw new Error('Prix gratuit introuvable chez Apple.');
    prix = await api('POST', '/appPriceSchedules', {
      type: 'appPriceSchedules', relationships: {
        app: { data: { type: 'apps', id: appli.id } }, baseTerritory: { data: { type: 'territories', id: 'FRA' } },
        manualPrices: { data: [{ type: 'appPrices', id: '${gratuit}' }] },
      },
    }, [{ type: 'appPrices', id: '${gratuit}', attributes: { startDate: null, endDate: null }, relationships: { appPricePoint: { data: { type: 'appPricePoints', id: gratuit.id } } } }]);
  }
  // Une question ajoutée par Apple depuis : la dire, plutôt que de laisser un vide.
  const vides = Object.entries(lus.attributes || {}).filter(([c, v]) => v === null && !(c in fiche.age) && !/override|kidsAgeBand|grac|Url/i.test(c)).map(([c]) => c);
  return { vides };
}

async function remplir(api, fiche, { envoyer = fetch, attente } = {}) {
  const appli = (await api('GET', `/apps?filter[bundleId]=${APPLI}&limit=50`)).find((a) => a.attributes.bundleId === APPLI);
  if (!appli) throw new Error('Appli introuvable chez Apple.');
  const version = brouillon(await api('GET', `/apps/${appli.id}/appStoreVersions?filter[platform]=IOS&limit=10`));
  const infos = brouillon(await api('GET', `/apps/${appli.id}/appInfos?limit=10`));
  if (!version || !infos) throw new Error('Aucun brouillon à remplir : la page est déjà à l\'examen ou publiée. Rien n\'a été changé.');
  const texteInfos = enFrancais(await api('GET', `/appInfos/${infos.id}/appInfoLocalizations?limit=50`));
  const texteVersion = enFrancais(await api('GET', `/appStoreVersions/${version.id}/appStoreVersionLocalizations?limit=50`));
  if (!texteInfos || !texteVersion) throw new Error('La page n\'est pas en français chez Apple.');

  const { vides } = await completer(api, fiche, appli, infos);
  if (vides.length) console.log(`Classification par âge, sans réponse de notre part : ${vides.join(', ')}`);
  await api('PATCH', `/appInfoLocalizations/${texteInfos.id}`, {
    type: 'appInfoLocalizations', id: texteInfos.id, attributes: { subtitle: fiche.sousTitre, privacyPolicyUrl: fiche.confidentialite },
  });
  await api('PATCH', `/appInfos/${infos.id}`, {
    type: 'appInfos', id: infos.id, relationships: { primaryCategory: { data: { type: 'appCategories', id: fiche.categorie } } },
  });
  // MANUAL : même acceptée par Apple, l'appli ne sort que sur un geste de Tanguy.
  await api('PATCH', `/appStoreVersions/${version.id}`, {
    type: 'appStoreVersions', id: version.id, attributes: { copyright: fiche.droits, releaseType: 'MANUAL' },
  });
  await api('PATCH', `/appStoreVersionLocalizations/${texteVersion.id}`, {
    type: 'appStoreVersionLocalizations', id: texteVersion.id,
    attributes: { description: fiche.description, keywords: fiche.motsCles, promotionalText: fiche.promotion, supportUrl: fiche.assistance, marketingUrl: fiche.site },
  });

  const ensembles = await api('GET', `/appStoreVersionLocalizations/${texteVersion.id}/appScreenshotSets?limit=50`);
  const ensemble = ensembles.find((e) => e.attributes.screenshotDisplayType === ECRAN) || await api('POST', '/appScreenshotSets', {
    type: 'appScreenshotSets', attributes: { screenshotDisplayType: ECRAN },
    relationships: { appStoreVersionLocalization: { data: { type: 'appStoreVersionLocalizations', id: texteVersion.id } } },
  });
  for (const vieille of await api('GET', `/appScreenshotSets/${ensemble.id}/appScreenshots?limit=50`)) await api('DELETE', `/appScreenshots/${vieille.id}`);
  const ids = [];
  for (const image of fiche.images) ids.push(await poserImage(api, ensemble.id, image, envoyer));
  await api('PATCH', `/appScreenshotSets/${ensemble.id}/relationships/appScreenshots`, ids.map((id) => ({ type: 'appScreenshots', id })));
  return verifierImages(api, ensemble.id, attente);
}

module.exports = { lireFiche, remplir };

if (require.main === module) {
  (async () => {
    const dossier = process.argv[2];
    if (!dossier) throw new Error('Usage : node outils/ios/magasin.js <dossier>');
    const { keyId, issuerId } = JSON.parse(fs.readFileSync(path.join(dossier, 'compte.json'), 'utf8'));
    const api = client({ cle: fs.readFileSync(path.join(dossier, 'cle.p8'), 'utf8'), keyId, issuerId });
    console.log(`Page remplie en brouillon, ${await remplir(api, lireFiche())} images. Rien n'est envoyé à l'examen.`);
  })().catch((e) => { console.error(e.message); process.exit(1); });
}
