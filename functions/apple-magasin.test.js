// Page de l'App Store (outils/ios/magasin.js) : faux Apple, rien ne part.
const test = require('node:test');
const assert = require('node:assert');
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
  assert.strictEqual(await remplir(api, fiche, { envoyer }), fiche.images.length);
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
