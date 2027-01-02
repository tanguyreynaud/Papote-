// Rien de brusque dans l'admin (relecture du 03/12) : taper dans une recherche qui filtre en direct ne fait jamais
// clignoter le tableau (son opacité ne passe jamais sous 0,4), alors qu'un filtre touché le fait bien arriver en
// fondu doux. Mesure image par image sur la vraie page admin (web/ de la branche, copié à côté de l'outil en CI).
// Lancer : node --test admin-saisie.test.js   (WEB_REF=<branche> pour prendre web/ d'une branche en local)
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const path = require('path');
const { chromium } = require('playwright');
const { servir, extraire, RACINE } = require('./commun');
const admin = require('./admin');

let browser, srv;
test.before(async () => {
  browser = await chromium.launch();
  srv = await servir(process.env.WEB_REF ? extraire(process.env.WEB_REF, 'web').dir : path.join(RACINE, 'web'));
});
test.after(async () => { srv.close(); await browser.close(); });

async function ouvrir() {
  const scene = admin.SCENES.find((s) => s.titre === 'Clients : liste');
  const r = await admin.ouvrir(browser, srv.url, scene, admin.TAILLES.pc);
  await r.page.emulateMedia({ reducedMotion: 'no-preference' });
  await r.page.waitForTimeout(800);
  // Plus basse opacité du tableau visible, et nombre d'animations vues dessus, depuis la remise à zéro.
  await r.page.evaluate(() => {
    const w = window;
    w.__mesure = { min: 1, animes: 0 };
    const tb = () => [...document.querySelectorAll('table')].find((t) => t.offsetParent)?.tBodies[0];
    const tour = () => {
      const t = tb();
      if (t) {
        w.__mesure.min = Math.min(w.__mesure.min, +getComputedStyle(t).opacity);
        if (t.getAnimations().some((a) => a.playState === 'running')) w.__mesure.animes++;
      }
      requestAnimationFrame(tour);
    };
    requestAnimationFrame(tour);
  });
  return r;
}
const lignes = (page) => page.evaluate(() => [...document.querySelectorAll('table')].find((t) => t.offsetParent)?.tBodies[0].rows.length);

test('taper « martin » lettre par lettre dans la recherche des clients : le tableau filtre sans clignoter', async () => {
  const { ctx, page } = await ouvrir();
  try {
    const avant = await lignes(page);
    await page.click('#cherche-clients');
    await page.evaluate(() => { window.__mesure = { min: 1, animes: 0 }; });
    for (const c of 'martin') { await page.keyboard.type(c); await page.waitForTimeout(450); }
    const apres = await lignes(page);
    const m = await page.evaluate(() => window.__mesure);
    assert.ok(apres < avant, `la recherche doit filtrer (${avant} → ${apres} lignes)`);
    assert.ok(m.min >= 0.39, `le tableau est retombé à une opacité de ${m.min.toFixed(2)} pendant la saisie`);
  } finally { await ctx.close(); }
});

test('toucher un filtre (« Abonnés ») : le tableau arrive en fondu doux, sans repartir du vide', async () => {
  const { ctx, page } = await ouvrir();
  try {
    await page.evaluate(() => { window.__mesure = { min: 1, animes: 0 }; });
    await page.locator('button', { hasText: /^Abonnés/ }).first().click();
    await page.waitForTimeout(600);
    const m = await page.evaluate(() => window.__mesure);
    assert.ok(m.animes > 0, 'aucun fondu vu sur le tableau après le filtre');
    assert.ok(m.min >= 0.39, `le tableau est retombé à une opacité de ${m.min.toFixed(2)}`);
  } finally { await ctx.close(); }
});

// 23/12 (Tanguy) : « Facture Sosh » touchée dans « À faire » ouvrait encore l'achat Cdiscount, laissé avec une ligne en
// cours de modification. Une ligne ouverte ne garde la page que sur la même fiche ; une autre adresse redessine tout.
test('ligne ouverte sur un achat, puis une autre dépense : la page montre la nouvelle, sans la ligne ouverte', async () => {
  const scene = admin.SCENES.find((s) => s.titre === 'Une dépense (achat de tablettes, facture attendue)');
  const { ctx, page } = await admin.ouvrir(browser, srv.url, scene, admin.TAILLES.pc);
  try {
    const titreAvant = await page.locator('#dd-corps h2').first().textContent();
    // Fiche en gros (29/12) : « Modifier » ouvre une seule fenêtre avec ce qui se modifie encore.
    const feuille = page.locator('dialog.feuille-saisie[open]');
    await page.locator('#dd-corps [data-modifier-depense]').click();
    await feuille.waitFor();
    await page.evaluate(() => { location.hash = '#depense/D-M1'; });
    await page.waitForTimeout(500);
    const titreApres = await page.locator('#dd-corps h2').first().textContent();
    assert.notStrictEqual(titreApres, titreAvant, `la page est restée sur « ${titreAvant} »`);
    assert.strictEqual(await feuille.count(), 0, 'la fenêtre de l\'autre achat est restée ouverte');
    // Sur la même fiche, la fenêtre ouverte n'est pas fermée par un nouveau dessin.
    await page.locator('#dd-corps [data-modifier-depense]').click();
    await feuille.waitFor();
    await page.evaluate(() => window.dispatchEvent(new HashChangeEvent('hashchange')));
    await page.waitForTimeout(300);
    assert.strictEqual(await feuille.count(), 1, 'la fenêtre a été refermée sans qu\'on le demande');
  } finally { await ctx.close(); }
});

// 23/12 (Tanguy) : une facture à télécharger peut attendre, « Urgent » reste aux familles et aux tablettes.
test('« À faire » : facture à télécharger et tablette reçue sans facture rangées hors de « Urgent »', async () => {
  const scene = admin.SCENES.find((s) => s.titre === 'Accueil : à faire, chiffres du mois, alertes');
  const { ctx, page } = await admin.ouvrir(browser, srv.url, scene, admin.TAILLES.pc);
  try {
    await page.locator('#filtres-taches button', { hasText: 'Tout' }).click();
    await page.locator('#a-faire .voir-plus button').click().catch(() => null);
    const lignes = await page.evaluate(() => [...document.querySelectorAll('#a-faire .ligne-tache')].map((l) => ({ urgent: l.querySelector('a').classList.contains('urgent'), texte: l.textContent })));
    const factures = lignes.filter((l) => /à télécharger|sans facture/.test(l.texte));
    assert.ok(factures.length >= 2, 'la scène doit montrer une facture à télécharger et une tablette sans facture');
    for (const l of factures) assert.ok(!l.urgent, `rangée en urgent : ${l.texte.slice(0, 60)}`);
  } finally { await ctx.close(); }
});

// 24/12 (Tanguy) : chaque service payant a sa dépense, et rien dans « À faire » avant 7 jours.
test('services : dépense reliée par le vendeur, une seule ligne « À faire », rien pour ce qui a moins de 7 jours', async () => {
  const scene = admin.SCENES.find((s) => s.titre === 'Accueil : à faire, chiffres du mois, alertes');
  const { relier } = require('../../functions/services');
  const maintenant = new Date('2026-10-26T10:30:00+01:00').getTime();
  const base = scene.donnees();
  const g = base.fonctions.gestionDonnees;
  const preparer = (jours) => {
    const creeLe = maintenant - jours * 864e5;
    const r = relier(g.services.map((x) => ({ ...x, creeLe })), g.depenses, maintenant);
    return { ...base, fonctions: { ...base.fonctions, gestionDonnees: { ...g, services: r.services,
      sims: g.sims.map((x) => ({ ...x, depense: null, creeLe })), accessoires: g.accessoires.map((x) => ({ ...x, depenses: [], quantite: 3, creeLe })) } } };
  };
  for (const [jours, attendues] of [[5, 0], [9, 1]]) {
    const { ctx, page } = await admin.ouvrir(browser, srv.url, { ...scene, donnees: () => preparer(jours) }, admin.TAILLES.pc);
    try {
      await page.locator('#filtres-taches button', { hasText: 'Tout' }).click();
      await page.locator('#a-faire .voir-plus button').click().catch(() => null);
      const textes = await page.evaluate(() => [...document.querySelectorAll('#a-faire .ligne-tache')].map((l) => l.textContent));
      for (const re of [/services? payants? sans dépense/, /SIM sans achat lié/, /accessoires? sans achat lié/]) {
        assert.strictEqual(textes.filter((t) => re.test(t)).length, attendues, `${re} après ${jours} jours`);
      }
      // Tous les articles de la scène sont en stock sans achat : tous à signaler, sauf le gratuit.
      if (attendues) {
        const gratuits = g.accessoires.filter((x) => x.gratuit).length;
        assert.strictEqual(gratuits, 1, 'la scène doit avoir un accessoire gratuit');
        // Une ligne par rayon depuis le 01/01 : accessoires, emballages, articles de bureau.
        const lignes = textes.filter((t) => /(accessoires?|emballages?|de bureau) sans achat lié/.test(t));
        const total = lignes.reduce((n, t) => n + Number(/^\D*(\d+)/.exec(t)[1]), 0);
        assert.strictEqual(total, g.accessoires.length - gratuits, `l'accessoire gratuit n'est pas signalé : ${lignes.join(' ; ')}`);
      }
      if (!attendues) continue;
      await page.evaluate(() => { location.hash = '#service/postmark'; });
      await page.locator('#ds-depenses a').first().waitFor();
      assert.strictEqual(await page.locator('#ds-depenses a').count(), g.depenses.filter((d) => d.fournisseur === 'Postmark').length);
    } finally { await ctx.close(); }
  }
});

// 24/12 (Tanguy) : plusieurs factures glissées d'un coup, depuis n'importe quelle page de l'admin.
test('factures glissées : la page Dépenses s\'ouvre, chacune est envoyée à son tour, la commande choisie est rangée', async () => {
  const scene = admin.SCENES.find((s) => s.titre === 'Dépenses : factures glissées, où chacune est rangée');
  const { ctx, page } = await admin.ouvrir(browser, srv.url, { ...scene, page: '#stock', faire: undefined }, admin.TAILLES.pc);
  try {
    const scenePret = admin.SCENES.find((s) => s.titre === 'Dépenses : factures glissées, un commentaire avant de ranger');
    await scenePret.faire(page);
    assert.strictEqual(await page.evaluate(() => window.__appels.filter((a) => a.nom === 'gestionLireFacture').length), 0, 'rien ne part avant « Ranger »');
    for (let i = 0; i < 2; i++) await page.locator('.df-ligne button', { hasText: 'Retirer' }).first().click();
    assert.strictEqual(await page.locator('.df-ligne input').inputValue(), 'Colle pour les supports, payée avec ma carte perso');
    await page.locator('.df-ligne input').press('Enter');
    await page.waitForFunction(() => window.__appels.some((a) => a.nom === 'gestionLireFacture'), null, { timeout: 5000 });
    assert.strictEqual(await page.evaluate(() => window.__appels.find((a) => a.nom === 'gestionLireFacture').data.commentaire), 'Colle pour les supports, payée avec ma carte perso');
    await page.waitForSelector('.df-ligne .badge.ko', { timeout: 5000 }); // réponse vide de la scène : pas rangée
    await page.locator('.df-ligne button', { hasText: 'Retirer' }).click();
    await page.evaluate(() => { window.__appels.length = 0; });
    await scene.faire(page);
    assert.match(await page.evaluate(() => location.hash), /^#compta\/depenses/);
    const appels = () => page.evaluate(() => window.__appels.filter((a) => a.nom === 'gestionLireFacture').map((a) => a.data));
    const lus = await appels();
    assert.strictEqual(lus.length, 5, 'les cinq fichiers sont envoyés, pas seulement le premier');
    assert.ok(lus.every((d) => d.ranger === true && d.contenu && d.type));
    // La commande déjà servie par une autre facture de la liste n'est plus proposée.
    const choix = page.locator('.df-ligne', { hasText: 'facture-sans-numero.pdf' }).locator('.df-choix button');
    assert.deepStrictEqual((await choix.allTextContents()).map((t) => t.split(' · ')[0]), ['N° CD-778901', 'N° CD-778902', 'Aucune de celles-ci']);
    await choix.nth(1).click();
    await page.waitForFunction(() => window.__appels.filter((a) => a.nom === 'gestionLireFacture').length === 6, null, { timeout: 5000 });
    assert.strictEqual((await appels())[5].depense, 'D-S8');
    // Pas une facture : la fiche s'ouvre avec le fichier déjà joint.
    await page.locator('.df-ligne', { hasText: 'photo.jpg' }).getByText('Remplir à la main').click();
    await page.waitForFunction(() => document.querySelector('#f-depense').piece.files.length === 1 && location.hash === '#nouveau/depense', null, { timeout: 5000 });
  } finally { await ctx.close(); }
});

// 24/12 (Tanguy) : le cadre des factures n'est « pas toujours affiché du tout ».
test('cadre des factures : caché, ouvert par « + Ajouter » > « Des factures », refermé par la croix ou en changeant de page', async () => {
  const scene = admin.SCENES.find((s) => s.titre === 'Dépenses : « + Ajouter » > « Des factures »');
  const { ctx, page } = await admin.ouvrir(browser, srv.url, { ...scene, faire: undefined }, admin.TAILLES.pc);
  const cadre = page.locator('#depot-factures');
  try {
    assert.ok(!await cadre.isVisible(), 'caché à l\'arrivée');
    await scene.faire(page);
    await page.locator('#df-fermer').click();
    assert.ok(!await cadre.isVisible(), 'refermé par la croix');
    await scene.faire(page);
    await page.evaluate(() => { location.hash = '#stock'; });
    await page.waitForFunction(() => document.querySelector('#depot-factures').hidden, null, { timeout: 5000 });
    // Une facture pas encore rangée n'est pas perdue en changeant de page.
    await admin.SCENES.find((s) => s.titre === 'Dépenses : factures glissées, un commentaire avant de ranger').faire(page);
    await page.evaluate(() => { location.hash = '#stock'; });
    await page.waitForTimeout(300);
    assert.strictEqual(await page.locator('.df-ligne').count(), 3);
    await page.evaluate(() => { location.hash = '#compta/depenses'; });
    for (let i = 0; i < 3; i++) await page.locator('.df-ligne button', { hasText: 'Retirer' }).first().click();
    assert.ok(!await cadre.isVisible(), 'dernière facture retirée : refermé');
  } finally { await ctx.close(); }
});

// 24/12 (Tanguy) : « plus rien ne disparaît en silence ».
test('document reçu à trier : « Pas pour Papote » s\'annule, « Ranger quand même » sépare les factures du PDF', async () => {
  const scene = admin.SCENES.find((s) => s.titre === 'Accueil : à faire, documents reçus à trier');
  const { ctx, page } = await admin.ouvrir(browser, srv.url, { ...scene, donnees: () => {
    const d = scene.donnees();
    return { ...d, fonctions: { ...d.fonctions, gestionLireFacture: { etat: 'plusieurs', parties: [{ debut: 1, fin: 2 }, { debut: 3, fin: 3 }] } } };
  } }, admin.TAILLES.pc);
  const appels = () => page.evaluate(() => window.__appels.filter((a) => a.nom === 'gestionLireFacture').map((a) => a.data));
  try {
    const lignes = page.locator('.ligne-tache.a-trier');
    assert.strictEqual(await lignes.count(), 2);
    await lignes.first().getByText('Pas pour Papote').click();
    await page.waitForFunction(() => document.querySelectorAll('.ligne-tache.a-trier').length === 1, null, { timeout: 5000 });
    await page.getByRole('button', { name: 'Annuler', exact: true }).click();
    await page.waitForFunction(() => document.querySelectorAll('.ligne-tache.a-trier').length === 2, null, { timeout: 5000 });
    assert.deepStrictEqual((await appels()).map((d) => d.action), ['ecarter', 'remettre']);
    // Le serveur annonce deux factures, puis chacune est demandée avec ses pages.
    await page.evaluate(() => { window.__appels.length = 0; });
    await lignes.first().getByText('Ranger quand même').click();
    await page.waitForFunction(() => window.__appels.filter((a) => a.nom === 'gestionLireFacture').length >= 2, null, { timeout: 5000 });
    assert.match(await page.evaluate(() => location.hash), /^#compta\/depenses/);
    const [tout, une] = await appels();
    assert.ok(tout.trier && !tout.pages && !tout.contenu);
    assert.deepStrictEqual([une.trier, une.pages], [tout.trier, [1, 2]]);
  } finally { await ctx.close(); }
});

test('facture en dollars : le montant en euros est demandé, puis envoyé avec le document', async () => {
  const scene = admin.SCENES.find((s) => s.titre === 'Dépenses : facture en dollars, montant en euros à écrire');
  const { ctx, page } = await admin.ouvrir(browser, srv.url, { ...scene, donnees: () => {
    const d = scene.donnees();
    return { ...d, fonctions: { ...d.fonctions, gestionLireFacture: { etat: 'ajoutee', id: 'DEP-1', fournisseur: 'Anthropic', montant: 1047 } } };
  } }, admin.TAILLES.pc);
  const appels = () => page.evaluate(() => window.__appels.filter((a) => a.nom === 'gestionLireFacture').map((a) => a.data));
  try {
    const ligne = page.locator('.df-ligne');
    assert.match(await ligne.innerText(), /Anthropic · 12,00 USD\. Quel montant a été débité en euros/);
    await page.fill('.df-montant', 'dix');
    await ligne.getByRole('button', { name: 'Ranger', exact: true }).click();
    assert.deepStrictEqual(await appels(), []);
    await page.fill('.df-montant', '10,47 €');
    await page.press('.df-montant', 'Enter');
    await ligne.getByText('Nouvelle dépense ajoutée').waitFor({ timeout: 5000 });
    const [a] = await appels();
    assert.deepStrictEqual([a.trier, a.montant], ['c'.repeat(32), 1047]);
  } finally { await ctx.close(); }
});

test('une seule facture glissée sur « Ajouter une dépense » ouvert : elle remplit la fiche, la page ne change pas', async () => {
  const scene = admin.SCENES.find((s) => s.titre === 'Dépenses : factures glissées, lecture en cours');
  const { ctx, page } = await admin.ouvrir(browser, srv.url, { ...scene, page: '#nouveau/depense', faire: undefined }, admin.TAILLES.pc);
  try {
    await page.evaluate(() => {
      const dt = new DataTransfer();
      dt.items.add(new File(['%PDF-1.4'], 'facture-lente.pdf', { type: 'application/pdf' }));
      document.body.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt }));
    });
    await page.waitForFunction(() => window.__appels.some((a) => a.nom === 'gestionLireFacture'), null, { timeout: 5000 });
    const [d] = await page.evaluate(() => window.__appels.filter((a) => a.nom === 'gestionLireFacture').map((a) => a.data));
    assert.strictEqual(d.ranger, undefined);
    assert.strictEqual(await page.evaluate(() => location.hash), '#nouveau/depense');
  } finally { await ctx.close(); }
});

// 24/12 : changer un nombre redessinait tout l'écran ; le bouton touché perdait la main et tout clignotait.
test('colis reçu : changer un nombre garde l\'écran en place, le bouton la main, et reçoit les bons nombres', async () => {
  const scene = admin.SCENES.find((s) => s.titre === 'Colis reçu : quelles commandes');
  const { ctx, page } = await admin.ouvrir(browser, srv.url, scene, admin.TAILLES.tel);
  try {
    const carte = page.locator('.colis-ligne', { hasText: 'n° 4471' });
    const avant = await carte.elementHandle();
    const moins = carte.locator('.colis-compte button').first();
    await moins.click();
    await moins.click();
    assert.strictEqual(await carte.locator('.colis-compte strong').innerText(), '2', 'deux touchers, deux de moins');
    assert.ok(await avant.evaluate((el) => el.isConnected), 'la ligne a été refaite');
    assert.strictEqual(await page.evaluate(() => document.activeElement.getAttribute('aria-label')), 'Dans ce carton : un de moins');
    assert.match(await page.locator('.colis-valider').innerText(), /^Recevoir 14 produits$/);
    // Décochée puis recochée : son nombre part puis revient entier.
    await carte.locator('label').click();
    assert.strictEqual(await carte.locator('.colis-compte').count(), 0);
    assert.strictEqual(await carte.locator('input').isChecked(), false);
    assert.match(await page.locator('.colis-valider').innerText(), /^Recevoir 12 produits$/);
    await carte.locator('label').click();
    assert.strictEqual(await carte.locator('.colis-compte strong').innerText(), '4');
    assert.match(await page.locator('.colis-valider').innerText(), /^Recevoir 16 produits$/);
  } finally { await ctx.close(); }
});

// 29/12 (Tanguy : « est-ce que j'ai des infos sur les crédits restants SMS ou Claude ? ») : les deux soldes en grand, le solde
// Claude noté à la main, et « À faire » avec les mêmes textes que le récap du serveur.
test('services : crédits SMS et Claude en grand, solde Claude à noter, mêmes lignes « À faire » que le serveur', async () => {
  const scene = admin.SCENES.find((s) => s.titre === 'Services : crédits presque finis');
  const { ctx, page, erreurs } = await admin.ouvrir(browser, srv.url, scene, admin.TAILLES.pc);
  try {
    assert.deepStrictEqual(await page.locator('.cr-carte.rouge b').allTextContents(), ['38', '4 $']);
    await page.locator('.cr-carte', { hasText: 'Crédit Claude' }).click();
    await page.getByRole('button', { name: 'Noter le solde' }).click();
    const champ = page.getByLabel('Solde affiché par Anthropic').last();
    await champ.fill('beaucoup');
    await page.locator('.feuille-saisie button', { hasText: 'Enregistrer' }).click();
    await page.waitForTimeout(300);
    assert.strictEqual(await page.evaluate(() => window.__appels.filter((a) => a.nom === 'gestionService').length), 0, 'un texte n\'est pas un solde');
    await page.locator('dialog[open] button', { hasText: /^(OK|Fermer|Compris|D'accord)$/ }).last().click({ timeout: 1500 }).catch(() => null);
    await champ.fill('42,50');
    await page.locator('.feuille-saisie button', { hasText: 'Enregistrer' }).click();
    await page.waitForFunction(() => window.__appels.some((a) => a.nom === 'gestionService'), null, { timeout: 5000 });
    const envoi = await page.evaluate(() => window.__appels.find((a) => a.nom === 'gestionService').data);
    assert.deepStrictEqual([envoi.action, envoi.id, envoi.solde], ['noterSolde', 'anthropic', 42.5]);
    assert.ok(envoi.finLe > 0, 'la date de fin déjà notée est gardée');
    const attendues = require('../../functions/services').lignesAFaire(scene.donnees().fonctions.gestionDonnees.services.filter((x) => x.credit), 0);
    assert.strictEqual(attendues.length, 2);
    await page.evaluate(() => { location.hash = '#accueil'; });
    await page.locator('#filtres-taches button', { hasText: 'Tout' }).click();
    await page.locator('#a-faire .voir-plus button').click({ timeout: 1500 }).catch(() => null);
    const textes = await page.evaluate(() => document.querySelector('#a-faire').textContent);
    const lettres = (t) => t.toLowerCase().replace(/[\s:]/g, ''); // l'admin met le début en titre, la suite dessous
    for (const l of attendues) assert.ok(lettres(textes).includes(lettres(l)), l);
    assert.deepStrictEqual(erreurs, []);
  } finally { await ctx.close(); }
});
