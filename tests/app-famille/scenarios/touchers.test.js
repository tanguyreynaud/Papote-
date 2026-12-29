// Audit des touchers (Tanguy, 17/11 : « on a l'impression de pouvoir cliquer mais ça ne fait rien ») : tout ce qui a
// l'air de se toucher dans l'app famille réagit tout de suite (une page, une fenêtre, un mot en bas, un état qui
// change). Ici, ce que l'audit a trouvé sans effet, puis la liste de ce qui a été vérifié, page par page.

const test = require('node:test');
const assert = require('node:assert');
const banc = require('../banc');
const g = require('../gestes');

const { s } = banc;

banc.brancher();

/** Touche l'élément et renvoie ce qui a bougé à l'écran dans les 0,7 s (changements de la page, choix de fichier). */
async function effet(t, selecteur) {
  await t.page.evaluate(() => {
    window.__effets = 0;
    window.__sonde?.disconnect();
    window.__sonde = new MutationObserver((ms) => { window.__effets += ms.length; });
    window.__sonde.observe(document.body, { subtree: true, childList: true, attributes: true, characterData: true });
  });
  let fichier = false;
  const choix = (fc) => { fichier = true; fc.setFiles([]).catch(() => {}); };
  t.page.on('filechooser', choix);
  await t.page.locator(selecteur).filter({ visible: true }).first().click();
  await t.page.waitForTimeout(700);
  t.page.off('filechooser', choix);
  const n = await t.page.evaluate(() => { window.__sonde.disconnect(); return window.__effets; });
  return { n, fichier };
}

async function famille() {
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  const tab = (await g.liste(`families/${fid}/members`)).find((m) => m.role === 'tablette');
  await s.db.doc(`families/${fid}/members/${tab.id}`).update({ lastOnline: s.Timestamp.now(), wifi: { ssid: 'Livebox-Emma' } });
  const paul = await banc.telephone('Paul');
  await g.rejoindre(julie, fid, paul, { email: 'paul@exemple.fr', prenom: 'Paul' });
  await paul.context.close();
  return { julie, fid };
}

test('Touchers sans effet trouvés par l\'audit : membres, « Non lu », photos de profil, agenda, notifications, réglages', async () => {
  const { julie, fid } = await famille();
  const p = julie.page;

  // Réglages > La famille > Membres : chaque ligne répond.
  await g.ouvrirFamille(julie);
  await p.locator('#members li', { hasText: 'Paul' }).locator('.member-email').click();
  assert.match(await g.texteFenetre(julie), /Paul/);
  await p.click('.dialog-back:not(.closing) .dialog-croix'); // petits menus : une croix, plus de ligne « Annuler » (23/11)
  await p.locator('.dialog-back').first().waitFor({ state: 'detached' }).catch(() => {});
  // La photo de Mamie, ronde et vide : « Choisir une photo ».
  await g.panneau(julie, 'tablette');
  // La photo de Mamie touchée ouvre « Modifier » ; ouverte, le menu photo (appareil photo, galerie : Tanguy, 23/11),
  // et « Galerie » ouvre le choix d'une photo.
  await p.click('#tface-empty');
  await p.locator('#form-family-name').waitFor();
  await p.click('#tface-empty');
  assert.match(await g.texteFenetre(julie), /Appareil photo[\s\S]*Galerie/);
  assert.doesNotMatch(await g.texteFenetre(julie), /Retirer/, 'rien à retirer sans photo');
  await p.waitForTimeout(600);
  const choisi = p.waitForEvent('filechooser');
  await g.repondre(julie, 'Galerie');
  await (await choisi).setFiles([]).catch(() => {});
  await p.click('#family-name-card .setting-cancel');
  // Le titre et la valeur d'un réglage : comme « Modifier ».
  await p.click('#sleep-value');
  await p.locator('#form-sleep').waitFor();
  await p.click('#sleep-card .setting-cancel');
  await p.click('#family-name-card h2');
  await p.locator('#form-family-name').waitFor();
  await p.click('#family-name-card .setting-cancel');
  await p.click('#wifi-current');
  await p.locator('#sheet-wifi').waitFor();
  await p.click('#wifi-close');
  await p.locator('#sheet-wifi').waitFor({ state: 'hidden' });
  // Sa propre ligne (son badge « Responsable ») : où changer ses informations.
  await g.panneau(julie, 'famille');
  await p.locator('#members li', { hasText: 'Julie' }).locator('.badge', { hasText: 'Responsable' }).click();
  await g.toast(julie, 'C\'est vous. Votre prénom, votre photo, votre numéro et « Quitter cette famille » sont dans « Mon profil ».');
  await g.retourAccueil(julie); // Réglages : plus de flèche, la barre du bas (23/11)
  await g.attendreVue(julie, 'view-home');
  await g.ouvrirProfil(julie);
  await g.attendreVue(julie, 'view-profile');
  // Ma photo touchée s'ouvre en grand, « Fermer » la referme (Tanguy, 14/12) ; sans photo, le rond vide ouvre « Modifier ».
  if (await p.locator('#face-img').isVisible()) {
    await p.click('#face-img');
    await p.locator('#viewer').waitFor();
    await p.click('#viewer-close');
    await p.locator('#viewer').waitFor({ state: 'hidden' });
    assert.ok(await p.locator('#form-my-name').isHidden(), 'la carte reste fermée');
    await p.click('#my-name-card .setting-modify');
  } else await p.click('#face-empty');
  await p.locator('#form-my-name').waitFor();
  // Ouverte, la fenêtre photo (Tanguy, 23/11) : Appareil photo et Galerie, une croix pour fermer.
  await p.click('#face-changer');
  assert.match(await g.texteFenetre(julie), /Appareil photo[\s\S]*Galerie/);
  await p.waitForTimeout(600);
  await p.click('.dialog-back:not(.closing) .dialog-croix'); // la croix ferme la fenêtre (Tanguy, 23/11)
  await p.locator('.dialog-back').first().waitFor({ state: 'detached' });
  await p.click('#my-name-card .setting-cancel');

  // Photos : « Envoyé, pas vu » dit que Mamie ne l'a pas encore vue.
  await g.retourAccueil(julie);
  await g.ouvrirTuile(julie, 'photos');
  assert.equal((await p.locator('#photos .read-badge.unread').first().textContent()).trim(), 'Envoyé, pas vu');
  await p.locator('#photos .read-badge').first().click();
  await g.toast(julie, 'Mamie Emma ne l\'a pas encore vue.');
  await g.retourAccueil(julie); // Photos : la barre du bas, plus de flèche (cohérence, 23/11)

  // Réglages dans la barre du bas (Tanguy, 20/11) ; double appui, une seule page : « retour » ramène à l'accueil.
  await p.locator('#nav-reglages').dblclick();
  await g.attendreVue(julie, 'view-settings');
  await p.goBack();
  await g.attendreVue(julie, 'view-home');

  // Agenda : la ligne d'un anniversaire ouvre sa modification ; double appui : une seule fenêtre, et le retour la ferme.
  await g.ouvrirTuile(julie, 'anniversaires');
  await g.doubleAppui(julie, '#birthdays li.reminder .reminder-title');
  await p.locator('#sheet-reminder').waitFor();
  await p.waitForTimeout(700);
  assert.ok(await p.locator('#sheet-reminder').isVisible(), 'le 2e toucher ne referme pas la fenêtre');
  assert.strictEqual(await p.locator('#reminder-title').innerText(), 'Modifier l\'anniversaire');
  await p.goBack();
  await p.locator('#sheet-reminder').waitFor({ state: 'hidden' });
  await g.attendreVue(julie, 'view-agenda');
  await p.click('#view-agenda .back');
  await g.attendreVue(julie, 'view-home');

  // Notifications : chacune ouvre ce dont elle parle, et le retour y ramène.
  await p.click('#btn-bell');
  await g.attendreVue(julie, 'view-notifs');
  // Un proche arrivé : « La famille » (avant : Réglages sur « La tablette »), et sa ligne s'éclaire (Tanguy, 16/12).
  // … avec sa photo à la place de l'icône (Tanguy, 16/12).
  const membres = await g.liste(`families/${fid}/members`);
  const uPaul = membres.find((m) => m.name === 'Paul').id;
  const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
  await s.db.doc(`families/${fid}/members/${uPaul}`).update({ face: PNG });
  await p.locator('#notifs li', { hasText: 'Paul a rejoint la famille' }).locator('.notif-icon.avec-visage img.notif-visage').waitFor({ timeout: 4000 });
  await p.locator('#notifs li', { hasText: 'Paul a rejoint la famille' }).click();
  await g.attendreVue(julie, 'view-settings');
  await p.locator('[data-reglages-panneau="famille"]:not([hidden]) #members li.eclaire-notif', { hasText: 'Paul' }).waitFor({ timeout: 4000 });
  await p.goBack();
  await g.attendreVue(julie, 'view-notifs');
  // Une photo de Paul (ses propres envois ne sont plus dans la cloche de Julie, 16/12) : le fil des photos, et CETTE
  // photo s'éclaire.
  await s.db.collection(`families/${fid}/posts`).add({
    type: 'photo', authorUid: uPaul, authorName: 'Paul', image: PNG, seenAt: null, hearts: 0, createdAt: s.FieldValue.serverTimestamp(),
  });
  const ligne = p.locator('#notifs li', { hasText: 'Paul a envoyé une photo' }).first();
  const pid = await ligne.getAttribute('data-post');
  assert.ok(pid, 'la ligne connaît sa photo');
  await ligne.click();
  await g.attendreVue(julie, 'view-photos');
  await p.locator(`#photos li.eclaire-notif[data-post="${pid}"]`).waitFor({ timeout: 4000 });
  // Pas de « flash » à la fin de l'éclat (Tanguy, 17/12) : la photo reste visible du début à la fin, et un peu après.
  const opacites = await p.evaluate(async (id) => {
    const li = document.querySelector(`#photos li[data-post="${id}"]`);
    const vues = [];
    for (let t = 0; t < 3600; t += 40) { vues.push(Number(getComputedStyle(li).opacity)); await new Promise((r) => setTimeout(r, 40)); }
    return vues;
  }, pid);
  const apres = opacites.slice(10); // après la fin de son arrivée en fondu (0,3 s)
  assert.ok(Math.min(...apres) > 0.99, `la photo ne doit jamais disparaître (opacité la plus basse : ${Math.min(...apres)})`);

  // Pas seulement la première fois (Tanguy, 26/12) : retour, puis une autre notification de photo. La liste de la visite
  // d'avant est encore là, puis redessinée : l'éclat doit continuer sur la nouvelle ligne, deux allumages en entier.
  const autres = [];
  for (let i = 0; i < 2; i++) {
    const { id } = await s.db.collection(`families/${fid}/posts`).add({
      type: 'photo', authorUid: uPaul, authorName: 'Paul', image: PNG, seenAt: null, hearts: 0, createdAt: s.FieldValue.serverTimestamp(),
    });
    autres.push(id);
    await p.locator(`#photos li[data-post="${id}"]`).waitFor({ timeout: 8000 });
  }
  // Temps passé allumé (et bien à l'écran), relevé toutes les 40 ms.
  const mesurerEclat = (id) => p.evaluate(async (pid2) => {
    let allume = 0;
    let avant = performance.now();
    for (const fin = avant + 5000; avant < fin;) {
      await new Promise((r) => setTimeout(r, 40));
      const la = performance.now();
      const li = document.querySelector(`#photos li.eclaire-notif[data-post="${pid2}"]`);
      const r = li?.getBoundingClientRect();
      if (r && r.height && r.bottom > 0 && r.top < innerHeight) allume += la - avant;
      avant = la;
    }
    return Math.round(allume);
  }, id);
  for (const id of autres) {
    await p.goBack();
    await g.attendreVue(julie, 'view-notifs');
    await p.locator(`#notifs li[data-post="${id}"]`).click();
    const ms = await mesurerEclat(id);
    assert.ok(ms > 1100, `notification suivante : la photo s'éclaire en entier (${ms} ms allumée)`);
  }
  // Notification du téléphone, l'appli restée ouverte sur Photos (avant : rien ne se passait), puis après un retour.
  const duTelephone = (id) => p.evaluate(([f, i]) => navigator.serviceWorker.dispatchEvent(new MessageEvent('message', {
    data: { type: 'appel-ouvert', url: `${location.origin}/?famille=${f}&voir=photos&post=${i}` },
  })), [fid, id]);
  await duTelephone(autres[0]);
  let ms = await mesurerEclat(autres[0]);
  assert.ok(ms > 1100, `notification du téléphone, Photos déjà ouverte (${ms} ms allumée)`);
  await p.goBack();
  await g.attendreVue(julie, 'view-home');
  await duTelephone(autres[1]);
  ms = await mesurerEclat(autres[1]);
  assert.ok(ms > 1100, `notification du téléphone, après un retour (${ms} ms allumée)`);
  // Un envoi en préparation n'est jamais refermé par une notification.
  await p.evaluate(() => navigator.serviceWorker.dispatchEvent(new MessageEvent('message', {
    data: { type: 'appel-ouvert', url: `${location.origin}/?envoyer=photo` },
  })));
  await p.locator('#sheet-post').waitFor();
  await duTelephone(autres[0]);
  await p.waitForTimeout(800);
  assert.ok(await p.locator('#sheet-post').isVisible(), 'la feuille d\'envoi reste ouverte');
});

test('Audit : chaque élément qui a l\'air de se toucher réagit, page par page', async () => {
  const { julie } = await famille();
  const p = julie.page;
  const verifier = async (selecteurs) => {
    for (const sel of selecteurs) {
      const r = await effet(julie, sel);
      assert.ok(r.n > 0 || r.fichier, `${sel} : aucun effet visible`);
      // Revenir à la page de départ : fenêtre, feuille ou page ouverte.
      // Un petit menu se ferme par sa croix (23/11), une question par son dernier bouton.
      if (await p.locator('.dialog-back:not(.closing) .dialog-croix').count()) await p.locator('.dialog-back:not(.closing) .dialog-croix').click();
      else if (await p.locator('.dialog-back:not(.closing)').count()) await p.locator('.dialog-back:not(.closing) .dialog .dialog-buttons button').last().click();
      await p.waitForTimeout(200);
    }
  };
  // Accueil.
  await verifier(['#tablet-chip']);
  // Réglages : les réglages de la tablette (titre, valeur, Modifier), la ligne d'un membre, « Vérifier la tablette ».
  await g.ouvrirTuile(julie, 'settings');
  for (const carte of ['family-name-card', 'meteo-card', 'sos-ordre-card', 'alerte-pas-vue-card', 'volume-card', 'sleep-card']) {
    for (const cible of carte === 'family-name-card' ? ['h2', '.setting-modify'] : ['h2', '.setting-value', '.setting-modify']) {
      await verifier([`#${carte} ${cible}`]);
      await p.click(`#${carte} .setting-cancel`);
    }
  }
  await p.click('#family-name-card .setting-modify');
  await verifier(['#tface-changer']);
  await p.click('#family-name-card .setting-cancel');
  await verifier(['#remote-card summary', '#remote-card [data-cmd="status"]']);
  // La tablette du banc ne répond pas : au bout de 15 s, « La tablette ne répond pas » s'ouvre. On l'attend et on la
  // ferme ici, sinon elle arrive au milieu de la suite (selon le temps des fenêtres de Volumes, 14/12).
  assert.match(await g.texteFenetre(julie), /La tablette ne répond pas/);
  await g.repondre(julie, 'OK');
  await g.panneau(julie, 'famille');
  await verifier(['#members li:has-text("Paul") .member-name']);
  await g.panneau(julie, 'tablette');
  // Volumes : chaque « Sur la tablette » (sonnerie, vidéos et messages, appels) demande d'abord, puis suit la
  // tablette dans la même fenêtre (29/12) ; plus de récapitulatif.
  await p.click('#volume-card .setting-modify');
  await verifier(['#volume-card .volume-essai[data-essai="voix"]']); // la question, refermée par sa croix : rien ne part
  for (const [quoi, oui] of [['voix', 'Faire parler'], ['appel', 'Faire parler'], ['sonnerie', 'Faire sonner']]) {
    await p.click(`#volume-card .volume-essai[data-essai="${quoi}"]`);
    await p.waitForTimeout(600);
    await p.locator('.dialog-camera button', { hasText: oui }).click();
    await p.locator('.dialog-camera .dialog-title', { hasText: 'On attend la tablette…' }).waitFor();
    await p.waitForTimeout(600);
    await g.repondre(julie, 'Annuler');
  }
  await p.click('#volume-card .setting-cancel');
  // Profil.
  await g.retourAccueil(julie); // Réglages : plus de flèche, la barre du bas (23/11)
  await g.attendreVue(julie, 'view-home');
  await g.ouvrirProfil(julie);
  await g.attendreVue(julie, 'view-profile');
  for (const carte of ['my-name-card', 'my-genre-card']) {
    for (const cible of carte === 'my-name-card' ? ['h2', '.setting-modify'] : ['h2', '.setting-value']) {
      await verifier([`#${carte} ${cible}`]);
      await p.click(`#${carte} .setting-cancel`);
    }
  }
  await verifier(['#apparence-card summary', '#view-profile [data-theme-choice]:not(.active)']);
  await p.click('#my-name-card .setting-modify');
  await verifier(['#face-changer']);
});

// V14 (testeur, 17/11) : « Tout télécharger » sur une page Photos vide ne servait à rien. Caché tant qu'il n'y a
// aucune photo, il revient avec la première.
test('V14 : « Tout télécharger » caché sur la page Photos vide, de retour avec la première photo', async () => {
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  const photos = (await s.db.collection(`families/${fid}/posts`).where('type', '==', 'photo').get()).docs;
  assert.ok(photos.length, 'la photo de l\'installation');
  await Promise.all(photos.map((d) => d.ref.delete()));
  await g.ouvrirTuile(julie, 'photos');
  await julie.page.locator('#photos-empty').waitFor({ state: 'visible' });
  assert.strictEqual(await julie.page.locator('#btn-photos-zip').isVisible(), false, 'rien à télécharger');
  await photos[0].ref.set(photos[0].data());
  await julie.page.locator('#btn-photos-zip').waitFor({ state: 'visible' });
  assert.strictEqual(await julie.page.locator('#photos-empty').isVisible(), false);
});

// Tanguy, 04/12 : « ils doivent toujours avoir un effet », échec compris. Une action de bouton qui échoue sans avoir
// prévu son propre message retirait la roue et ne disait rien (retour.js). Maintenant : un mot simple, et l'erreur
// part dans la boîte noire. Une action qui a déjà ouvert sa fenêtre n'en reçoit pas une deuxième.
test('Une action de bouton qui échoue sans message prévu : un mot simple à l\'écran, l\'erreur notée ; rien en double si elle a sa fenêtre', async () => {
  const julie = await banc.telephone('Julie');
  await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  const p = julie.page;
  banc.prevoirIncidents(/bouton essai-echec/);
  await p.evaluate(() => {
    const b = document.createElement('button');
    b.id = 'essai-echec';
    b.textContent = 'Essai';
    b.style.cssText = 'position:fixed;left:10px;top:10px;z-index:30;min-width:80px;min-height:44px';
    b.addEventListener('click', async () => { await new Promise((r) => { setTimeout(r, 300); }); const e = new Error('panne inattendue'); e.code = 'unavailable'; throw e; });
    document.body.append(b);
  });
  await p.click('#essai-echec');
  assert.match(await g.texteFenetre(julie), /L'action n'a pas pu se faire\. Vérifiez la connexion, puis réessayez\./);
  assert.doesNotMatch(await g.texteFenetre(julie), /panne|unavailable|erreur/i, 'aucun détail technique');
  assert.ok((await p.evaluate(() => window.__papoteErreurs)).some((t) => /bouton essai-echec : unavailable panne inattendue/.test(t)), 'erreur notée dans la boîte noire');
  await g.repondre(julie, 'OK');
  // Fermé par la personne (annulation) : rien n'est dit.
  await p.evaluate(() => {
    const b = document.getElementById('essai-echec');
    const c = b.cloneNode(true);
    c.id = 'essai-annule';
    c.addEventListener('click', async () => { const e = new Error('fermé'); e.name = 'AbortError'; throw e; });
    b.replaceWith(c);
  });
  await p.click('#essai-annule');
  await p.waitForTimeout(600);
  assert.strictEqual(await p.locator('.dialog-back:not(.closing)').count(), 0);
  banc.tolerer(julie, /Action échouée essai-echec|panne inattendue/);
});
