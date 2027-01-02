// Retour, connexion, déconnexion, « Supprimer mon compte » : rien ne recharge l'appli, tout enchaîne seul et vite
// (essai réel de Tanguy sur Chrome Android, 09/12, lot t). Chaque essai MESURE : le temps, l'écran de chargement
// (« loading », celui de « On y est presque… ») qui ne doit pas reparaître, et la page qui ne doit pas être rechargée.
//  - Retour de « Rejoindre une famille » relançait tout le démarrage de l'appli puis renvoyait à l'accueil ;
//  - la déconnexion attendait le retrait des sonneries (3 s) puis l'effacement de la copie locale de la base ;
//  - le bouton de l'e-mail ouvre Papote dans un nouvel onglet : l'onglet de départ restait sur « Regardez vos e-mails » ;
//  - « Supprimer mon compte » avait l'air normal, puis l'appli repassait par son chargement avant de dire non.

const test = require('node:test');
const assert = require('node:assert');
const banc = require('../banc');
const g = require('../gestes');

banc.brancher();

/** Témoin posé dans la page : chaque apparition de l'écran de chargement, et le nombre de pages chargées. */
async function temoin(t) {
  let pages = 0;
  t.page.on('domcontentloaded', () => { pages++; }); // une vraie page chargée (pas un simple changement d'adresse)
  const poser = () => t.page.evaluate(() => {
    window.__chargements = [];
    const el = document.getElementById('loading');
    new MutationObserver(() => { if (!el.hidden) window.__chargements.push(Math.round(performance.now())); })
      .observe(el, { attributes: true, attributeFilter: ['hidden'] });
  });
  await poser();
  return {
    pages: () => pages,
    chargements: () => t.page.evaluate(() => window.__chargements.length),
    poser,
  };
}
const defilement = (t) => t.page.evaluate(() => Math.round(window.scrollY));

async function julieChezElle(email) {
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email, prenom: 'Julie' });
  return { julie, fid };
}

test('Retour de « Rejoindre une famille » : l\'écran d\'avant, à la même place, sans chargement ni rechargement', async () => {
  const { julie } = await julieChezElle('julie.retour@exemple.fr');
  const vu = await temoin(julie);
  const pages = vu.pages();

  // Depuis Mon profil, tout en bas.
  await g.ouvrirProfil(julie);
  await julie.page.locator('#view-profile [data-action="other-family"]').scrollIntoViewIfNeeded();
  const place = await defilement(julie);
  assert.ok(place > 0, 'la page est descendue');
  for (const retour of ['bouton', 'telephone']) {
    await julie.page.click('#view-profile [data-action="other-family"]');
    await g.attendreVue(julie, 'view-join');
    assert.ok(await julie.page.locator('#btn-join-back').isVisible(), 'Retour est là');
    const t0 = Date.now();
    if (retour === 'bouton') await julie.page.click('#btn-join-back');
    else await julie.page.goBack(); // le Retour du téléphone
    await g.attendreVue(julie, 'view-profile', 2000);
    const duree = Date.now() - t0;
    assert.ok(duree < 700, `Retour (${retour}) en ${duree} ms`);
    await julie.page.waitForTimeout(600); // un chargement en retard se verrait ici
    assert.strictEqual(await g.vue(julie), 'view-profile', `toujours sur Mon profil (${retour})`);
    assert.ok(Math.abs(await defilement(julie) - place) <= 2, `à la même place (${retour}) : ${await defilement(julie)} au lieu de ${place}`);
    assert.ok(await julie.page.locator('#nav').isVisible(), 'la barre du bas est revenue');
  }
  // Retour du téléphone ensuite : Réglages (Mon profil y a été ouvert par son choix, 16/12), puis l'accueil
  // (l'historique n'a pas grossi).
  await julie.page.goBack();
  await g.attendreVue(julie, 'view-settings', 2000);
  await julie.page.goBack();
  await g.attendreVue(julie, 'view-home', 2000);

  // Le code d'une famille tapé puis Retour : pareil, et le code n'est pas reproposé.
  await g.ouvrirProfil(julie);
  await julie.page.click('#view-profile [data-action="other-family"]');
  await g.attendreVue(julie, 'view-join');
  await julie.page.fill('#join-code', 'ABCD');
  await julie.page.click('#btn-join-back');
  await g.attendreVue(julie, 'view-profile', 2000);

  assert.strictEqual(await vu.chargements(), 0, 'l\'écran de chargement n\'est jamais revenu');
  assert.strictEqual(vu.pages(), pages, 'la page n\'a pas été rechargée');
});

test('Se déconnecter : la page de connexion en une seconde, même sans réseau, puis la connexion remarche sans recharger', async () => {
  const { julie } = await julieChezElle('julie.vite@exemple.fr');
  const vu = await temoin(julie);
  const pages = vu.pages();

  for (const horsLigne of [false, true]) {
    await g.ouvrirProfil(julie);
    await julie.page.click('#view-profile [data-action="logout"]');
    const oui = julie.page.locator('.dialog-back:not(.closing) .dialog button', { hasText: 'Se déconnecter' }).first();
    await oui.waitFor();
    await julie.page.waitForFunction(() => performance.now() - (window.__dernierToucher ?? -Infinity) >= 520, null, { timeout: 2000 });
    if (horsLigne) await g.reseau(julie, true);
    const t0 = Date.now();
    await oui.click();
    await g.attendreVue(julie, 'view-login', 5000);
    const duree = Date.now() - t0;
    // 0,8 s au plus pour retirer les sonneries, plus la fermeture de la fenêtre.
    assert.ok(duree < 1500, `déconnexion${horsLigne ? ' sans réseau' : ''} en ${duree} ms`);
    assert.strictEqual(await julie.page.locator('#splash-note').innerText(), '', 'jamais « On y est presque… »');
    if (horsLigne) { await g.reseau(julie, false); break; }

    // Reconnexion dans la foulée, dans la même page : le lien de l'e-mail s'ouvre dans un AUTRE onglet (comme depuis
    // Gmail), et l'onglet de départ entre tout seul dans l'appli.
    const avant = (await g.codesEmail('julie.vite@exemple.fr')).length;
    await julie.page.fill('#login-email', 'julie.vite@exemple.fr');
    await julie.page.click('#btn-email');
    await julie.page.locator('#email-sent').waitFor({ state: 'visible' });
    let codes = [];
    await g.attendreBase(async () => { codes = await g.codesEmail('julie.vite@exemple.fr'); return codes.length > avant; }, 'lien fabriqué');
    const onglet = await julie.context.newPage();
    await onglet.goto(g.adresseDuLienMail(codes[codes.length - 1]));
    await onglet.locator('#view-home:not([hidden])').waitFor({ timeout: 20_000 });
    const t1 = Date.now();
    await julie.page.bringToFront();
    await g.attendreVue(julie, 'view-home', 6000);
    const suite = Date.now() - t1;
    assert.ok(suite < 4000, `l'onglet de départ est entré seul en ${suite} ms`);
    await onglet.close();
    await g.fermerAccueil(julie).catch(() => {});
  }
  assert.strictEqual(vu.pages(), pages, 'la page n\'a jamais été rechargée');
  banc.tolerer(julie, /Could not reach Cloud Firestore/); // réseau coupé exprès pendant la 2e déconnexion
});

test('« Supprimer mon compte » d\'une responsable dont l\'abonnement court : grisé, et le toucher dit pourquoi tout de suite', async () => {
  const { julie, fid } = await julieChezElle('julie.compte@exemple.fr');
  const vu = await temoin(julie);
  const pages = vu.pages();
  await g.ouvrirProfil(julie);
  await julie.page.click('#btn-donnees'); // page « Vos données » (Tanguy, 23/12)
  const bouton = julie.page.locator('#btn-supprimer-compte');
  await bouton.scrollIntoViewIfNeeded();
  await julie.page.waitForFunction(() => document.getElementById('btn-supprimer-compte').classList.contains('grise-explique'), null, { timeout: 5000 });
  assert.strictEqual(await bouton.isEnabled(), true, 'grisé mais toujours touchable');
  const appels = banc.appels.filter((a) => a.nom === 'supprimerMonCompte').length;
  const t0 = Date.now();
  await bouton.click();
  await julie.page.locator('.dialog-back:not(.closing) .dialog').waitFor({ timeout: 1500 });
  const duree = Date.now() - t0;
  assert.ok(duree < 700, `la fenêtre s'ouvre en ${duree} ms`);
  const texte = await g.texteFenetre(julie);
  assert.match(texte, /abonnement/);
  assert.match(texte, /Résiliez-le d'abord dans « Abonnement »/);
  assert.doesNotMatch(texte, /refus/i);
  await g.repondre(julie, 'OK');
  assert.strictEqual(await g.vue(julie), 'view-donnees', 'on est resté sur « Vos données »');
  assert.strictEqual(banc.appels.filter((a) => a.nom === 'supprimerMonCompte').length, appels, 'le serveur n\'a pas été dérangé');
  assert.strictEqual(await vu.chargements(), 0, 'l\'écran de chargement n\'est jamais revenu');
  assert.strictEqual(vu.pages(), pages, 'la page n\'a pas été rechargée');
  assert.ok((await g.lire(`families/${fid}`)).name, 'la famille est toujours là');
});
