// Page de l'App Store (outils/ios/magasin.js) : faux Apple, rien ne part.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { lireFiche, remplir } = require('../outils/ios/magasin');
const { APPLI } = require('../outils/ios/apple');

/** Un faux App Store Connect qui note ce qu'on lui demande. */
function fauxApple({ etat = 'PREPARE_FOR_SUBMISSION', image = 'COMPLETE' } = {}) {
  const demandes = [];
  let n = 0;
  const posees = [{ id: 'vieille', attributes: {} }];
  const api = async (methode, chemin, data, included) => {
    demandes.push({ methode, chemin: chemin.split('?')[0], data, included });
    if (methode === 'POST' && chemin === '/appScreenshots') {
      const id = `i${++n}`;
      posees.push({ id, attributes: { assetDeliveryState: { state: image, errors: [{ description: 'mauvaise taille' }] } } });
      const moitie = Math.floor(data.attributes.fileSize / 2);
      return { id, attributes: { uploadOperations: [[0, moitie], [moitie, data.attributes.fileSize - moitie]].map(([offset, length]) => ({ url: `https://envoi/${id}`, method: 'PUT', offset, length, requestHeaders: [{ name: 'Content-Type', value: 'image/jpeg' }] })) } };
    }
    if (methode === 'PATCH' && chemin.startsWith('/ageRatingDeclarations/')) return { id: 'g1', attributes: { ...data.attributes, kidsAgeBand: null } };
    if (methode === 'POST' && chemin === '/appAssetLibraryImages') return { id: `g${++n}`, attributes: { uploadOperations: [{ url: 'https://envoi/grande', method: 'PUT', offset: 0, length: data.attributes.fileSize, requestHeaders: [] }] } };
    if (methode === 'POST') return { id: 'ensemble', attributes: {} };
    if (methode === 'DELETE') { posees.splice(posees.findIndex((p) => chemin.endsWith(p.id)), 1); return undefined; }
    if (methode !== 'GET') return undefined;
    if (chemin.startsWith('/apps?')) return [{ id: 'a0', attributes: { bundleId: `${APPLI}.autre` } }, { id: 'a1', attributes: { bundleId: APPLI } }];
    if (chemin.includes('/appStoreVersions?')) return [{ id: 'v1', attributes: { appVersionState: etat } }];
    if (chemin.includes('/appInfos?')) return [{ id: 'n1', attributes: { state: etat } }];
    if (chemin.endsWith('/ageRatingDeclaration')) return { id: 'g1', attributes: {} };
    if (chemin.endsWith('/appPriceSchedule')) return { id: 'a1' };
    if (chemin.includes('/manualPrices?')) return [];
    if (chemin.includes('/appPricePoints?')) return [{ id: 'payant', attributes: { customerPrice: '0.99' } }, { id: 'gratuit', attributes: { customerPrice: '0.0' } }];
    if (chemin.startsWith('/appAssetLibraryRefData')) {
      return [{ attributes: {
        features: [{ placementPolicies: ['PRODUCT_PAGE_HEADER_ASSET', 'APP_STORE_SEARCH_RESULTS_ASSET'].map((placementType) => ({ placementType, groupLimits: [{ groupIds: ['TELEPHONE', 'MAC'], maxCount: 1 }] })) }],
        placementProfileGroups: [{ placementProfileGroupId: 'TELEPHONE', platform: 'ANY' }, { placementProfileGroupId: 'MAC', platform: 'MAC_APP_STORE' }],
      } }];
    }
    if (chemin.endsWith('/assetLibrary')) return { id: 'b1' };
    if (chemin.includes('/placements?')) return [{ id: 'p0', attributes: { placementType: 'PRODUCT_PAGE_HEADER_ASSET' } }, { id: 'p1', attributes: { placementType: 'APP_SCREENSHOT' } }];
    if (chemin.includes('/images?')) return [];
    if (chemin.startsWith('/appAssetLibraryImages/')) return { id: 'g', attributes: { state: 'PREPARE_FOR_SUBMISSION' } };
    if (/Localizations\?/.test(chemin)) return [{ id: 'en', attributes: { locale: 'en-US' } }, { id: 'fr', attributes: { locale: 'fr-FR' } }];
    if (chemin.includes('/appScreenshotSets?')) return [];
    if (chemin.includes('/appScreenshots?')) return [...posees];
    throw new Error(`Pas prévu : ${chemin}`);
  };
  return { api, demandes };
}

test('App Store : la page est remplie en brouillon, sans jamais demander l\'examen', async () => {
  const { api, demandes } = fauxApple();
  const recu = {};
  const envoyer = async (url, o) => { recu[url] = (recu[url] || 0) + o.body.length; return { ok: true }; };
  const fiche = lireFiche();
  assert.strictEqual(await remplir(api, fiche, { envoyer, source: 'aucune' }), fiche.images.length);
  assert.deepStrictEqual(Object.values(recu), fiche.images.map((i) => i.contenu.length), 'chaque image part en entier');
  assert.ok(demandes.some((d) => d.methode === 'DELETE' && d.chemin === '/appScreenshots/vieille'));
  assert.strictEqual(demandes.find((d) => d.chemin === '/appStoreVersions/v1').data.attributes.releaseType, 'MANUAL');
  const prix = demandes.find((d) => d.chemin === '/appPriceSchedules');
  assert.strictEqual(prix.included[0].relationships.appPricePoint.data.id, 'gratuit');
  assert.strictEqual(demandes.find((d) => d.chemin === '/ageRatingDeclarations/g1').data.attributes.messagingAndChat, true);
  assert.ok(!demandes.some((d) => /submission|release|phased/i.test(d.chemin)));
  const ordre = demandes.find((d) => d.chemin.endsWith('/relationships/appScreenshots'));
  assert.deepStrictEqual(ordre.data.map((x) => x.id), fiche.images.map((_, i) => `i${i + 1}`));
});

test('App Store : page déjà à l\'examen ou publiée, rien n\'est touché', async () => {
  const { api, demandes } = fauxApple({ etat: 'READY_FOR_DISTRIBUTION' });
  await assert.rejects(remplir(api, lireFiche()), /Rien n'a été changé/);
  assert.ok(demandes.every((d) => d.methode === 'GET'));
});

test('App Store : une image refusée par Apple est dite', async () => {
  const { api } = fauxApple({ image: 'FAILED' });
  await assert.rejects(remplir(api, lireFiche(), { envoyer: async () => ({ ok: true }) }), /mauvaise taille/);
});

test('App Store : une image à la mauvaise taille arrête tout avant de toucher à la page', async () => {
  const { api, demandes } = fauxApple();
  const fiche = lireFiche();
  const contenu = Buffer.from(fiche.images[2].contenu);
  contenu.writeUInt16BE(1920, contenu.indexOf(Buffer.from([0xff, 0xc0])) + 5);
  fiche.images[2] = { ...fiche.images[2], contenu };
  await assert.rejects(remplir(api, fiche, { source: 'aucune' }), /1320x1920 au lieu de 1320x2868/);
  assert.strictEqual(demandes.length, 0);
});

test('App Store : les grandes images vont chacune à leur place, sur iPhone seulement', async () => {
  const source = fs.mkdtempSync(path.join(os.tmpdir(), 'grandes-'));
  fs.mkdirSync(path.join(source, 'grandes'));
  for (const n of ['en-tete.png', 'recherche.png']) fs.writeFileSync(path.join(source, 'grandes', n), n);
  const { api, demandes } = fauxApple();
  await remplir(api, lireFiche(), { envoyer: async () => ({ ok: true }), source });
  const poses = demandes.filter((d) => d.methode === 'POST' && d.chemin === '/appAssetLibraryPlacements').map((d) => d.data.attributes);
  assert.deepStrictEqual(poses, [
    { placementType: 'PRODUCT_PAGE_HEADER_ASSET', placementGroup: 'TELEPHONE' },
    { placementType: 'APP_STORE_SEARCH_RESULTS_ASSET', placementGroup: 'TELEPHONE' },
  ]);
  assert.deepStrictEqual(demandes.filter((d) => d.methode === 'DELETE' && /Placements/.test(d.chemin)).map((d) => d.chemin), ['/appAssetLibraryPlacements/p0']);
});
