// Balayage des retours (Tanguy, 27/11 : « t'as corrigé tous les boutons retour ? ») : chaque bouton qui ouvre une page
// ou une feuille, touché une fois puis deux fois de suite (double toucher), puis UN retour : on doit revenir d'où
// l'on vient. Avant, un double toucher empilait la page deux fois et le premier retour ne changeait rien.
const test = require('node:test');
const assert = require('node:assert');
const banc = require('../banc');
const g = require('../gestes');
banc.brancher();
const etat = (t) => t.page.evaluate(() => {
  const vues = [...document.querySelectorAll('section[id^=view-]')].filter((s) => !s.hidden).map((s) => s.id);
  const feuilles = ['viewer', 'sheet-post', 'sheet-reminder', 'sheet-wifi'].filter((i) => !document.getElementById(i).hidden);
  return vues.concat(feuilles).join('+') + ' n' + (history.state?.niveau || 0);
});
const ORIGINES = {
  home: async (t) => {},
  settings: async (t) => { await t.page.click('#nav-reglages'); await g.attendreVue(t, 'view-settings'); },
  famille: async (t) => { await t.page.click('#nav-reglages'); await g.attendreVue(t, 'view-settings'); await t.page.click('#view-settings [data-reglages-choix="famille"]'); },
  profile: async (t) => { await g.ouvrirProfil(t); },
  photos: async (t) => { await t.page.click('#tile-photo'); await g.attendreVue(t, 'view-photos'); },
  videos: async (t) => { await t.page.click('.tile.t-video'); await g.attendreVue(t, 'view-videos'); },
  agenda: async (t) => { await t.page.click('.tile.t-agenda'); await g.attendreVue(t, 'view-agenda'); },
  anniversaires: async (t) => { await g.ouvrirTuile(t, 'anniversaires'); },
  messages: async (t) => { await t.page.click('.tile.t-message'); await g.attendreVue(t, 'view-messages'); },
  support: async (t) => { await g.ouvrirProfil(t); await t.page.click('#view-profile .aide-pastille'); await g.attendreVue(t, 'view-support'); },
};
const CAS = [
  ['home', '#tile-photo'], ['home', '.tile.t-video'], ['home', '.tile.t-message'], ['home', '.tile.t-agenda'], ['home', '#tile-invite'],
  ['home', '#btn-invite'], ['home', '#btn-bell'], ['home', '.nav-item[data-page="photos"]'], ['home', '#nav-reglages'],
  ['settings', '#view-settings .aide-pastille'], ['settings', '#view-settings [data-reglages-choix="profil"]'], ['settings', '.nav-item[data-page="photos"]'],
  ['famille', '#btn-invite-famille'],
  ['profile', '#view-profile .aide-pastille'], ['profile', '#btn-abo-page'], ['profile', '#view-profile [data-reglages-choix="tablette"]'],
  ['photos', '#view-photos [data-add="photo"]'], ['videos', '#view-videos [data-add="video"]'], ['agenda', '#add-reminder'], ['anniversaires', '#add-birthday'], ['agenda', '#agenda-onglets [data-onglet="anniversaires"]'],
  // L'Aide dans la barre du bas (Tanguy, 07/12) : un onglet comme Photos et Réglages.
  ['home', '#nav-aide'], ['settings', '#nav-aide'], ['photos', '#nav-aide'],

];
test('Retour, balayage : chaque page ou feuille ouverte (même en double toucher) se quitte en un seul retour', async () => {
  const ecarts = [];
  const julie = await banc.telephone('Julie');
  await g.familleInstallee(julie, { email: 'julie.balayage@exemple.fr', prenom: 'Julie', numeroTablette: false }); // tuile Photos : SIM sans numéro noté (23/12)
  await julie.page.evaluate(() => { window.papoteChat = { ouvrir() {} }; });
  const maison = async () => { for (let i = 0; i < 6 && !(await etat(julie)).startsWith('view-home n0'); i++) { await julie.page.goBack(); await julie.page.waitForTimeout(500); } };
  for (const fois of [1, 2]) for (const [origine, sel] of CAS) {
    try {
      await maison();
      const e0 = await etat(julie);
      assert.ok(e0.startsWith('view-home n0'), `retour à l'accueil avant ${sel} : ${e0}`);
      await ORIGINES[origine](julie); await julie.page.waitForTimeout(400);
      const avant = await etat(julie);
      const vu = await julie.page.evaluate(([s, n]) => { const el = document.querySelector(s); if (!el || el.hidden || !el.getClientRects().length) return false; for (let i = 0; i < n; i++) el.click(); return true; }, [sel, fois]);
      if (!vu) { ecarts.push(`${origine} ${sel} : bouton introuvable`); continue; }
      await julie.page.waitForTimeout(900);
      const ouvert = await etat(julie);
      await julie.page.goBack(); await julie.page.waitForTimeout(900);
      const apres = await etat(julie);
      // Un onglet (Réglages, Photos, Profil, Rappels / Anniversaires) remplace l'onglet d'avant : retour = accueil. Sauf les trois choix de
      // Réglages (La tablette, La famille, Mon profil) : retour = le choix d'avant (16/12), donc apres === avant.
      const ok = apres === avant || (apres === e0 && /view-(settings|photos|profile|support|agenda) n1/.test(ouvert) && /n1$/.test(avant));
      if (!ok) ecarts.push(`x${fois} ${origine} ${sel} : ${avant} -> ${ouvert} -> ${apres}`);
    } catch (e) { ecarts.push(`x${fois} ${origine} ${sel} : ${e.message.split('\n')[0]}`); }
  }
  assert.deepStrictEqual(ecarts, []);
});

// Tanguy, 27/11 : une liste de réglage (la durée d'affichage, retirée le 14/12 ; ici « Tablette pas utilisée ») ouvrait la liste standard du téléphone (hors style Papote), et sur le
// guide du premier lancement l'icône était décalée à gauche et « C'est parti » seul à droite.
test('Style Papote : aucune liste standard du téléphone visible ; une liste Papote change bien le réglage', async () => {
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email: 'julie.listes@exemple.fr', prenom: 'Julie' });
  await julie.page.click('#nav-reglages');
  await g.attendreVue(julie, 'view-settings');
  await julie.page.click('#alerte-pas-vue-card .setting-modify');
  // Tous les <select> de la page sont habillés : invisibles, avec un bouton Papote juste après.
  const nus = await julie.page.evaluate(() => [...document.querySelectorAll('select')]
    .filter((s) => !s.classList.contains('liste-native') || !s.nextElementSibling?.classList.contains('liste-papote') || getComputedStyle(s).opacity !== '0')
    .map((s) => s.id || s.name));
  assert.deepStrictEqual(nus, []);
  // Le bouton montre la valeur, la liste s'ouvre juste sous lui (pas de fenêtre), et le choix s'enregistre comme avant.
  const bouton = julie.page.locator('[data-reglage="alerte-pas-vue-card"] .liste-papote');
  assert.strictEqual((await bouton.innerText()).trim(), '5 jours'); // 5 jours par défaut (Tanguy, 21/11)
  await bouton.click();
  const menu = julie.page.locator('.liste-papote-menu');
  await menu.waitFor();
  assert.strictEqual(await julie.page.locator('.dialog-back:not(.closing)').count(), 1, 'aucune autre fenêtre que le réglage');
  assert.deepStrictEqual(await menu.locator('.liste-papote-choix').allInnerTexts(), ['1 jour', '2 jours', '3 jours', '4 jours', '5 jours']);
  assert.strictEqual((await menu.locator('[aria-selected="true"]').innerText()).trim(), '5 jours');
  const place = await julie.page.evaluate(() => {
    const b = document.querySelector('[data-reglage="alerte-pas-vue-card"] .liste-papote').getBoundingClientRect();
    const m = document.querySelector('.liste-papote-menu').getBoundingClientRect();
    return { dessous: Math.round(m.top - b.bottom), gauche: Math.round(m.left - b.left), large: Math.round(m.width - b.width), bas: Math.round(window.innerHeight - m.bottom) };
  });
  assert.ok(place.dessous >= 0 && place.dessous <= 8 && place.gauche === 0 && place.large === 0 && place.bas >= 0, `liste collée sous son champ, dans l'écran : ${JSON.stringify(place)}`);
  await menu.getByRole('option', { name: '2 jours' }).click();
  await menu.waitFor({ state: 'detached' });
  assert.strictEqual((await bouton.innerText()).trim(), '2 jours');
  await julie.page.click('[data-reglage="alerte-pas-vue-card"] button[type=submit]');
  await g.attendreBase(async () => (await g.lire(`families/${fid}`)).alertePasVueJours === 2, 'alerte après 2 jours enregistrée');
  // Toucher à côté referme sans rien changer ; toucher le bouton une 2e fois aussi.
  await julie.page.click('#alerte-pas-vue-card .setting-modify');
  await bouton.click();
  await menu.waitFor();
  await julie.page.locator('.dialog-reglage .dialog-title').click();
  await menu.waitFor({ state: 'detached' });
  await bouton.click();
  await menu.waitFor();
  await bouton.click();
  await menu.waitFor({ state: 'detached' });
  assert.strictEqual((await bouton.innerText()).trim(), '2 jours');
});
