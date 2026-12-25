// Textes longs (Tanguy, 17/11 : un nom de commune long était coupé net dans Météo) : nom de la tablette, prénoms et
// e-mails des proches, réseaux Wi-Fi, communes. Partout dans l'app famille, un texte passe à la ligne ; jamais coupé
// net, jamais hors de l'écran (« … » seulement en dernier recours, le nom entier lisible ailleurs). Aussi en taille
// iPhone SE sous WebKit (CI).

const test = require('node:test');
const assert = require('node:assert');
const banc = require('../banc');
const g = require('../gestes');

const { s } = banc;

banc.brancher();

const NOM_TABLETTE = 'Grand-mère Marie-Thérèse de Montmorency'; // 39 caractères
const PRENOM_LONG = 'Jean-Baptiste-Emmanuel-Alexandre-Louis'; // 38
const EMAIL_LONG = 'jean-baptiste.emmanuel.alexandre@exemple-de-domaine-tres-long.fr';
const SSID_LONG = 'Livebox-Maison-GrandMere-5G-ABCD'; // 32, le plus long d'un Wi-Fi
const COMMUNE_LONGUE = 'Saint-Remy-en-Bouzemont-Saint-Genest-et-Isson';

/** Ce qui déborde à l'écran : texte coupé net (overflow caché sans « … »), ou hors de l'écran. */
async function debordements(t, ou) {
  const res = await t.page.evaluate(() => {
    const W = document.documentElement.clientWidth;
    const out = [];
    if (document.documentElement.scrollWidth > W + 1) out.push(`page plus large que l'écran (${document.documentElement.scrollWidth} > ${W})`);
    const nom = (el) => `${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : ''}${typeof el.className === 'string' && el.className.trim() ? `.${el.className.trim().split(/\s+/).join('.')}` : ''}`;
    const defile = (el) => {
      for (let p = el.parentElement; p; p = p.parentElement) {
        if (/(auto|scroll)/.test(getComputedStyle(p).overflowX) && p.scrollWidth > p.clientWidth + 1) return true;
      }
      return false;
    };
    for (const el of document.querySelectorAll('body *')) {
      if (el.closest('[hidden], .sr-only, svg, option, select')) continue;
      const texte = [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join('').trim();
      if (!texte) continue;
      const cs = getComputedStyle(el);
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height || cs.visibility === 'hidden' || Number(cs.opacity) === 0) continue;
      if (defile(el)) continue;
      const extrait = texte.slice(0, 50);
      if (r.right > W + 1 || r.left < -1) out.push(`hors de l'écran : ${nom(el)} « ${extrait} » (${Math.round(r.left)} à ${Math.round(r.right)} sur ${W})`);
      if (el.scrollWidth > el.clientWidth + 1 && /(hidden|clip)/.test(cs.overflowX) && cs.textOverflow !== 'ellipsis') {
        out.push(`coupé net : ${nom(el)} « ${extrait} »`);
      }
    }
    return out;
  });
  assert.deepStrictEqual(res, [], `${ou} (${t.largeur} × ${t.hauteur})`);
}

test('Textes longs : nom de la tablette, prénoms, e-mails, Wi-Fi, communes passent à la ligne, jamais coupés ni hors de l\'écran', async () => {
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  const paul = await banc.telephone('Paul');
  await g.rejoindre(julie, fid, paul, { email: EMAIL_LONG, prenom: PRENOM_LONG });
  await paul.context.close();
  // Une demande pour rejoindre (e-mail long) et une invitation en attente (e-mail long).
  const lea = await banc.telephone('Léa');
  const { code } = await g.lire(`families/${fid}`);
  await g.inscrire(lea, `lea.${EMAIL_LONG}`, 'Marie-Léa-Clémentine-Joséphine', { suite: `?code=${code}` });
  await g.attendreVue(lea, 'view-join');
  await lea.page.click('#form-join button[type=submit]');
  await g.attendreVue(lea, 'view-pending');
  await lea.context.close();
  const tab = (await g.liste(`families/${fid}/members`)).find((m) => m.role === 'tablette');
  await s.db.doc(`families/${fid}/members/${tab.id}`).update({ lastOnline: s.Timestamp.now(), wifi: { ssid: SSID_LONG } });

  // Le nom de la tablette, changé dans Réglages : partout dans l'app.
  await g.ouvrirTuile(julie, 'settings');
  await julie.page.click('#family-name-card .setting-modify');
  await julie.page.fill('#family-name', NOM_TABLETTE);
  await julie.page.click('#family-name-card .setting-edit button[type=submit]');
  await g.toast(julie, 'Nom enregistré');
  await debordements(julie, 'Réglages, La tablette');
  await g.panneau(julie, 'famille');
  await julie.page.locator('#members li', { hasText: PRENOM_LONG }).waitFor();
  await debordements(julie, 'Réglages, La famille');
  await g.panneau(julie, 'tablette');

  // Météo : le nom entier, à la ligne, dans la liste comme une fois choisi.
  await julie.page.click('#meteo-card .setting-modify');
  await julie.page.fill('#meteo-ville', '69650');
  const choix = julie.page.locator('#meteo-villes .ville-choix', { hasText: 'Saint-Germain-au-Mont-d\'Or' });
  await choix.waitFor();
  await debordements(julie, 'Météo, deux communes');
  await julie.page.click('#meteo-card .setting-edit button[type=submit]');
  await julie.page.locator('#meteo-error', { hasText: 'Touchez la ville dans la liste.' }).waitFor();
  await julie.page.fill('#meteo-ville', '51290');
  const longue = julie.page.locator('#meteo-villes .ville-choix', { hasText: COMMUNE_LONGUE });
  await longue.waitFor();
  assert.strictEqual(await longue.locator('span').innerText(), '51290 · Marne');
  const lignes = await longue.locator('strong').evaluate((e) => Math.round(e.getBoundingClientRect().height / parseFloat(getComputedStyle(e).lineHeight || 20)));
  await debordements(julie, 'Météo, liste, commune longue');
  await longue.click();
  await debordements(julie, 'Météo, commune longue');
  await julie.page.click('#meteo-card .setting-edit button[type=submit]');
  await g.toast(julie, 'Ville envoyée à la tablette');
  assert.strictEqual((await g.lire(`families/${fid}`)).meteoVille.nom, COMMUNE_LONGUE);
  await julie.page.locator('#meteo-current', { hasText: COMMUNE_LONGUE }).waitFor();
  assert.strictEqual(await julie.page.locator('#meteo-current').innerText(), COMMUNE_LONGUE, `nom entier (${lignes} ligne(s) dans la liste)`);
  await debordements(julie, 'Météo enregistrée');

  // Wi-Fi : le réseau au nom long, entier.
  await julie.page.locator('#wifi-current', { hasText: SSID_LONG }).waitFor();
  await julie.page.click('#wifi-modify');
  const scan = await g.attendreBase(async () => (await g.liste(`families/${fid}/commands`)).find((c) => c.type === 'wifiScan'), 'recherche des réseaux');
  await s.db.doc(`families/${fid}/commands/${scan.id}`).update({
    state: 'done', doneAt: s.Timestamp.now(),
    reseaux: [{ ssid: SSID_LONG, security: 'wpa2', signal: 4 }, { ssid: 'FreeWifi_secure-Bbox-AB12CD34EF', security: 'open', signal: 2 }],
  });
  await julie.page.locator('#wifi-list .wifi-name', { hasText: SSID_LONG }).waitFor();
  await julie.page.locator('#wifi-list .wifi-choice').first().click();
  await julie.page.locator('#wifi-list .wifi-info').waitFor();
  await julie.page.waitForTimeout(400);
  await debordements(julie, 'Wi-Fi');
  await julie.page.click('#wifi-close');
  await julie.page.locator('#sheet-wifi').waitFor({ state: 'hidden' });

  // Accueil (demande pour rejoindre, titre), Inviter (invitation en attente), Profil.
  await g.retourAccueil(julie); // Réglages : plus de flèche, la barre du bas (23/11)
  await g.attendreVue(julie, 'view-home');
  await julie.page.locator('#badges-liste', { hasText: 'Marie-Léa-Clémentine-Joséphine' }).waitFor();
  await julie.page.locator('#family-title, #family-switch').filter({ visible: true, hasText: NOM_TABLETTE }).first().waitFor();
  await debordements(julie, 'Accueil');
  await julie.page.click('#tile-invite');
  await g.attendreVue(julie, 'view-invite');
  await julie.page.fill('#invite-email', `invitee.${EMAIL_LONG}`);
  await julie.page.click('#form-invite button[type=submit]');
  await g.repondre(julie, 'Inviter', { fait: 'Invitation envoyée' }); // « Inviter cette personne ? »
  await julie.page.locator('#invitations-sent li', { hasText: 'invitee.' }).waitFor();
  await debordements(julie, 'Inviter');
  await julie.page.click('#view-invite .back');
  await g.attendreVue(julie, 'view-home');
  for (const page of ['photos', 'messages', 'agenda']) {
    await g.ouvrirTuile(julie, page);
    await debordements(julie, page);
    // Photos s'ouvre comme depuis la barre du bas, sans flèche (23/11).
    if (page === 'photos') await g.retourAccueil(julie); else await julie.page.click(`#view-${page} .back`);
    await g.attendreVue(julie, 'view-home');
  }
  await g.ouvrirProfil(julie);
  await g.attendreVue(julie, 'view-profile');
  await debordements(julie, 'Profil');
});

// V9 (testeur, 17/11) : « Installer l'app » flottait sur les tuiles, et le message du bas (« Photo envoyée ») se
// posait dessus. Depuis le 03/12 (Tanguy : la mettre en avant), c'est un encart en haut de l'accueil, au-dessus de
// « Envoyer une photo », de la largeur des tuiles : une ligne de la page, jamais posée sur autre chose. Vérifié à
// chaque pas du défilement, debout et couché, du plus petit iPhone (320 × 568) au grand Android (412 × 915), zoom
// de la page à 130 % (écran plus étroit en px CSS) et grands caractères à 130 % (Réglages d'Android), avec et sans
// carte en haut de l'accueil, le message du bas affiché ; aussi sous WebKit (CI, iPhone 15 et SE).
const TAILLES_V9 = [[390, 844], [375, 667], [320, 568], [412, 915], [844, 390], [667, 375]];

/** Ce que cache ou ce qui cache « Installer l'app », à chaque pas du défilement de l'accueil. */
async function installerCache(t) {
  return t.page.evaluate(async () => {
    const out = new Set();
    const bouton = document.getElementById('btn-install');
    // Le message du bas, à sa place habituelle.
    const toast = document.createElement('p');
    toast.className = 'toast';
    toast.textContent = 'Photo envoyée';
    document.body.append(toast);
    const nom = (el) => el.id || (typeof el.className === 'string' ? el.className : el.tagName);
    const CONTENU = '.tile, .card, .badges-liste > *, #tablette-en-route';
    const max = document.documentElement.scrollHeight - innerHeight;
    const pas = [];
    for (let y = 0; y < max; y += 40) pas.push(y);
    pas.push(max);
    for (const y of pas) {
      window.scrollTo(0, y);
      await new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok)));
      const b = bouton.getBoundingClientRect();
      const ici = `défilé de ${Math.round(scrollY)} px`;
      if (getComputedStyle(bouton).position !== 'static') out.add(`bouton ${getComputedStyle(bouton).position}`);
      // Une ligne de la page, pas une pastille posée : la largeur des tuiles.
      const tuiles = document.querySelector('#view-home .tiles').getBoundingClientRect();
      if (Math.abs(b.left - tuiles.left) > 1 || Math.abs(b.right - tuiles.right) > 1) out.add(`bouton pas de la largeur des tuiles (${Math.round(b.left)}-${Math.round(b.right)} / ${Math.round(tuiles.left)}-${Math.round(tuiles.right)})`);
      // Aucune tuile ni carte ne partage sa place.
      for (const el of document.querySelectorAll(`#view-home :is(${CONTENU})`)) {
        if (el.closest('[hidden]') || el.contains(bouton)) continue;
        const r = el.getBoundingClientRect();
        if (r.width && r.height && r.left < b.right - 1 && r.right > b.left + 1 && r.top < b.bottom - 1 && r.bottom > b.top + 1) out.add(`${nom(el)} sous le bouton (${ici})`);
      }
      // Ce qui est dessiné à sa place : le bouton n'est jamais au-dessus d'une tuile ou d'une carte.
      for (let i = 1; i < 6; i += 1) {
        for (let j = 1; j < 4; j += 1) {
          const x = b.left + (b.width * i) / 6;
          const yy = b.top + (b.height * j) / 4;
          if (yy < 0 || yy >= innerHeight) continue;
          const pile = document.elementsFromPoint(x, yy);
          const dessous = pile.slice(1).find((e) => !e.closest('#btn-install') && e.closest(CONTENU));
          if (pile[0]?.closest('#btn-install') && dessous) out.add(`bouton sur ${nom(dessous.closest(CONTENU))} (${ici})`);
        }
      }
    }
    // En haut de l'accueil : avant « Envoyer une photo », et ses mots en entier (jamais coupés ni hors de l'encart).
    window.scrollTo(0, 0);
    const b = bouton.getBoundingClientRect();
    const photo = document.getElementById('photo-nudge').getBoundingClientRect();
    if (b.bottom > photo.top) out.add(`encart pas au-dessus de « Envoyer une photo » (${Math.round(b.bottom)} / ${Math.round(photo.top)})`);
    for (const el of bouton.querySelectorAll('strong, .small')) {
      const r = el.getBoundingClientRect();
      if (el.scrollWidth > el.clientWidth + 1 || r.left < b.left || r.right > b.right + 1 || r.top < b.top || r.bottom > b.bottom + 1) out.add(`« ${el.textContent} » coupé ou hors de l'encart`);
    }
    toast.remove();
    window.scrollTo(0, 0);
    return [...out];
  });
}

test('V9 : « Installer l\'app » ne cache jamais rien, et le message du bas ne se pose pas dessus', async () => {
  const julie = await banc.telephone('Julie');
  await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  await julie.page.locator('#btn-install').waitFor({ state: 'visible' });
  const echecs = [];
  for (const cartes of [false, true]) {
    // Les cartes du haut de l'accueil (« Ajoutez votre photo », tablette en route) entourent l'encart.
    await julie.page.evaluate((oui) => {
      for (const id of ['face-nudge', 'tablette-en-route']) document.getElementById(id).hidden = !oui;
    }, cartes);
    for (const reglage of ['normal', 'zoom 130 %', 'caractères 130 %']) {
      await julie.page.evaluate((grand) => {
        for (const el of document.querySelectorAll('body *')) el.style.fontSize = '';
        if (!grand) return;
        const tailles = [...document.querySelectorAll('body *')].map((el) => [el, parseFloat(getComputedStyle(el).fontSize)]);
        for (const [el, px] of tailles) el.style.fontSize = `${px * 1.3}px`;
      }, reglage === 'caractères 130 %');
      for (const [l, h] of TAILLES_V9) {
        const z = reglage === 'zoom 130 %' ? 1.3 : 1;
        await julie.page.setViewportSize({ width: Math.round(l / z), height: Math.round(h / z) });
        await julie.page.waitForTimeout(100);
        const res = await installerCache(julie);
        if (res.length) echecs.push(`${l} × ${h}, ${reglage}, ${cartes ? 'avec' : 'sans'} cartes en haut : ${res.join(' ; ')}`);
      }
    }
  }
  assert.deepStrictEqual(echecs, []);
});

test('Affichage agrandi : les mots de la barre du bas (« Réglages ») sur une ligne, ceux des cases de l\'accueil dans leur case, de 246 à 412 px', async () => {
  const julie = await banc.telephone('Julie');
  await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  const echecs = [];
  // 277 : 360 px à 130 % ; 246 : 320 px à 130 %.
  for (const width of [246, 277, 300, 320, 360, 412]) {
    await julie.page.setViewportSize({ width, height: 640 });
    await julie.page.waitForTimeout(400);
    if (process.env.PAPOTE_IMAGES_BARRE) await julie.page.screenshot({ path: `${process.env.PAPOTE_IMAGES_BARRE}-${width}.png` }); // images pour Tanguy
    echecs.push(...await julie.page.evaluate((l) => {
      const mots = [...document.querySelectorAll('#nav .nav-item span')].map((el) => {
        const r = document.createRange(); r.selectNodeContents(el);
        return { mot: el.textContent, lignes: new Set([...r.getClientRects()].map((c) => Math.round(c.top))).size, g: r.getBoundingClientRect().left, d: r.getBoundingClientRect().right };
      });
      const cases = [...document.querySelectorAll('#view-home .tiles .tile')].filter((c) => c.scrollHeight > c.clientHeight + 1)
        .map((c) => `${l} px : « ${c.innerText.trim()} » sort de sa case`);
      return cases.concat(mots.flatMap((m, i) => [
        m.lignes > 1 && `${l} px : « ${m.mot} » sur ${m.lignes} lignes`,
        (m.g < 0 || m.d > innerWidth) && `${l} px : « ${m.mot} » hors de l'écran`,
        i > 0 && m.g < mots[i - 1].d + 3 && `${l} px : « ${m.mot} » touche « ${mots[i - 1].mot} »`,
      ].filter(Boolean)));
    }, width));
  }
  assert.deepStrictEqual(echecs, []);
});

// 25/12 : à 290 et 300 px, le dessin des cases changeait d'avis à chaque image, sans fin (vu sur l'iPhone 15 de la CI).
test('Affichage agrandi : le dessin des cases de l\'accueil se pose et ne bouge plus, de 246 à 412 px', async () => {
  const julie = await banc.telephone('Julie');
  await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  await julie.page.evaluate(() => {
    window.__changements = 0;
    new MutationObserver((l) => { window.__changements += l.length; }).observe(document.querySelector('#view-home .tiles'), { attributes: true, attributeFilter: ['class'] });
  });
  const echecs = [];
  for (const width of [246, 260, 277, 290, 300, 320, 360, 412]) {
    for (const height of [520, 640, 760]) {
      await julie.page.setViewportSize({ width, height });
      const r = await julie.page.evaluate(async () => {
        // Posé : 300 ms sans changement, 4 s au plus (WebKit chargé finit la mise en page après coup). Une boucle ne se pose jamais.
        const debut = Date.now();
        let avant = -1;
        while (avant !== window.__changements && Date.now() - debut < 4000) {
          avant = window.__changements;
          await new Promise((ok) => setTimeout(ok, 300));
        }
        const cases = document.querySelector('#view-home .tiles');
        const sortent = window.innerWidth <= 300 ? [...cases.children].filter((c) => c.scrollHeight > c.clientHeight + 1).map((c) => c.innerText.trim()) : [];
        return { changements: window.__changements - avant, sortent };
      });
      if (r.changements || r.sortent.length) echecs.push(`${width} × ${height} : ${JSON.stringify(r)}`);
    }
  }
  assert.deepStrictEqual(echecs, []);
});
