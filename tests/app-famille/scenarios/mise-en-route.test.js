// Première mise en route par une famille (audit du 12/11/2026, décisions de Tanguy du 12/11), dans la vraie appli.
// Rapport : /mnt/project-files/audit/mise-en-route-12-11/rapport.md (M1 = A40, M2 = A29, M4 = A43, M5, M8).
// A40 (entrée par le numéro de commande) est retiré depuis A53 (Tanguy 16/11) : il ne fait plus entrer.

const test = require('node:test');
const assert = require('node:assert');
const banc = require('../banc');
const g = require('../gestes');

banc.brancher();

const { s, acteurs } = banc;

// M5. Un proche qui vit à l'étranger, ou sans portable, laisse le numéro vide (Tanguy, 17/12 : plus de case) ; un
// numéro étranger tapé est refusé avec « laissez vide ». « Continuer » demande « Continuer sans numéro ? ».
test('M5 : proche à l\'étranger : numéro laissé vide, « Continuer sans numéro ? » le laisse entrer', async () => {
  const lea = await banc.telephone('Léa');
  await g.seConnecter(lea, 'lea@exemple.be');
  await g.attendreVue(lea, 'view-moi');
  assert.strictEqual(await lea.page.locator('#moi-sans-tel').count(), 0, 'plus de case');
  await lea.page.fill('#moi-prenom', 'Léa');
  await lea.page.fill('#moi-tel', '+32470123456');
  await lea.page.click('#form-moi .genre-btn[data-genre="femme"]');
  await lea.page.setInputFiles('#moi-in', await g.photo({ largeur: 800, hauteur: 800, texte: 'Léa' }));
  await lea.page.locator('#moi-photo').waitFor({ state: 'visible' });
  await lea.page.selectOption('#moi-jour', '12');
  await lea.page.selectOption('#moi-mois', '5');
  await lea.page.selectOption('#moi-annee', '1995');
  await lea.page.click('#form-moi button[type=submit]');
  await lea.page.locator('#moi-error').waitFor({ state: 'visible' });
  assert.match(await lea.page.locator('#moi-error').innerText(), /Seuls les portables français sont acceptés\. Sinon, laissez vide\./);
  assert.strictEqual(await g.vue(lea), 'view-moi');
  await lea.page.fill('#moi-tel', '');
  await lea.page.click('#form-moi button[type=submit]');
  assert.match(await g.texteFenetre(lea), /Continuer sans numéro \?/);
  assert.doesNotMatch(await g.texteFenetre(lea), /photo/);
  // « Ajouter » : la fenêtre se ferme, on reste sur « Vos informations ».
  await g.repondre(lea, 'Ajouter');
  assert.strictEqual(await g.vue(lea), 'view-moi');
  await lea.page.click('#form-moi button[type=submit]');
  await g.repondre(lea, 'Continuer');
  await lea.page.waitForFunction(() => document.querySelector('#view-moi').hidden, null, { timeout: 15_000 });
  assert.strictEqual(await lea.page.evaluate(() => localStorage.getItem('papote.telephone')), 'aucun');
  // Rouverte plus tard : « Vos informations » n'est pas redemandé.
  await lea.page.reload();
  await lea.page.waitForFunction(() => document.querySelector('#loading').hidden, null, { timeout: 20_000 });
  assert.notStrictEqual(await g.vue(lea), 'view-moi');
});

// M5 (suite). Photo et numéro facultatifs : « Continuer » n'a plus l'air grisé pour eux, une seule fenêtre dit les deux.
test('M5 : sans photo ni numéro, une seule fenêtre « Continuer sans numéro ni photo ? »', async () => {
  const paul = await banc.telephone('Paul');
  await g.seConnecter(paul, 'paul@exemple.fr');
  await g.attendreVue(paul, 'view-moi');
  await paul.page.fill('#moi-prenom', 'Paul');
  await paul.page.click('#form-moi .genre-btn[data-genre="homme"]');
  const grise = () => paul.page.locator('#form-moi button[type=submit]').evaluate((b) => b.classList.contains('incomplet'));
  assert.ok(await grise(), 'anniversaire manquant');
  await paul.page.selectOption('#moi-jour', '3');
  await paul.page.selectOption('#moi-mois', '2');
  await paul.page.selectOption('#moi-annee', '1980');
  assert.ok(!(await grise()), 'photo et numéro facultatifs');
  await paul.page.click('#form-moi button[type=submit]');
  const texte = await g.texteFenetre(paul);
  assert.match(texte, /Continuer sans numéro ni photo \?/);
  assert.match(texte, /Votre proche ne pourra ni vous appeler ni vous reconnaître sur sa tablette\./);
  assert.match(texte, /Vous pourrez les ajouter plus tard dans Réglages\./);
  await g.repondre(paul, 'Continuer');
  await paul.page.waitForFunction(() => document.querySelector('#view-moi').hidden, null, { timeout: 15_000 });
  assert.strictEqual(await paul.page.evaluate(() => localStorage.getItem('papote.visage')), 'aucune');
});

// M8. La tablette appelle par sa carte SIM : son numéro s'affiche sur le téléphone du proche. Une carte sur l'accueil
// propose de l'enregistrer ; « C'est déjà fait » la ferme sur ce téléphone, un nouveau numéro la fait revenir.
test('M8 : « Enregistrez le numéro de Mamie Emma » sur l\'accueil dès que la tablette a son numéro', async () => {
  const julie = await banc.telephone('Julie');
  // Carte SIM sans numéro noté : sinon il arrive avec la tablette (23/12).
  const { fid, tab } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie', numeroTablette: false });
  assert.ok(await julie.page.locator('#contact-encart').isHidden(), 'pas de numéro : pas de carte');
  await s.db.doc(`families/${fid}/members/${tab.tabletUid}`).update({ telephone: '06 98 76 54 32' });
  await julie.page.locator('#contact-encart').waitFor({ state: 'visible' });
  // Carte compacte (23/12) : le numéro et les deux boutons sont dans la petite fenêtre qu'ouvre la carte.
  assert.match(await julie.page.locator('#contact-encart').innerText(), /Enregistrez son numéro/);
  const fenetre = await g.ouvrirCarte(julie, '#contact-encart');
  assert.strictEqual((await fenetre.locator('.dialog-title').innerText()).replace(/\u00a0/g, ' '), 'Mamie Emma vous appelle du 06 98 76 54 32');
  // V13 (testeur, 17/11) : le numéro n'est jamais coupé en fin de ligne, même sur un petit écran.
  const taille = julie.page.viewportSize();
  for (const largeur of [320, 360, 390]) {
    await julie.page.setViewportSize({ width: largeur, height: taille.height });
    const coupe = await fenetre.locator('.dialog-title').evaluate((h) => {
      const r = document.createRange();
      const t = h.firstChild;
      const i = t.textContent.indexOf('06');
      r.setStart(t, i);
      r.setEnd(t, t.textContent.length);
      return new Set([...r.getClientRects()].map((x) => Math.round(x.top))).size;
    });
    assert.strictEqual(coupe, 1, `numéro sur une seule ligne à ${largeur} px`);
  }
  await julie.page.setViewportSize(taille);
  // « Enregistrer » : la fiche contact part tout de suite, la fenêtre se ferme ensuite.
  const telechargement = julie.page.waitForEvent('download');
  await fenetre.locator('button', { hasText: 'Enregistrer' }).click();
  assert.ok(await julie.page.locator(g.boutonFenetre('Un instant…')).isVisible(), 'réaction visible tout de suite');
  const fichier = await telechargement;
  if (banc.WEBKIT) {
    // iPhone : la fiche s'ouvre directement (Safari affiche la fiche Apple), sans nom de fichier ; le WebKit de
    // Playwright, qui ne sait pas l'afficher, la reçoit en téléchargement sans nom. On vérifie donc son contenu.
    const contenu = require('node:fs').readFileSync(await fichier.path(), 'utf8');
    assert.match(contenu, /^BEGIN:VCARD/);
    assert.match(contenu, /FN:Mamie Emma \(Papote\)/);
    assert.match(contenu, /TEL;TYPE=CELL:\+33698765432/);
  } else {
    assert.match(fichier.suggestedFilename(), /Mamie Emma\.vcf/);
  }
  if (banc.WEBKIT) {
    // iPhone : la fiche Apple s'ouvre, la fenêtre de Papote se referme seule, rien à fermer.
    await julie.page.locator('.dialog-back').first().waitFor({ state: 'detached' });
  } else {
    // Android (Tanguy, 05/12) : le navigateur montre déjà sa fenêtre de téléchargement ; Papote n'en ouvre pas une
    // 2e. Une ligne sur la carte dit quoi toucher ensuite (notification ou appli Fichiers, puis Contacts).
    const suite = julie.page.locator('#contact-suite');
    await suite.waitFor({ state: 'visible' });
    await julie.page.waitForTimeout(1500);
    assert.strictEqual(await julie.page.locator('.dialog-back .dialog').count(), 0, 'aucune fenêtre Papote en plus du téléchargement');
    const txt = (await suite.innerText()).replace(/\s+/g, ' ');
    assert.match(txt, /^Ensuite, ouvrez vos notifications/);
    assert.match(txt, /touchez «\s?Mamie Emma\.vcf\s?», puis Contacts/);
    assert.match(txt, /appli «\s?Fichiers\s?»/);
    assert.ok(await julie.page.locator('#contact-encart').isVisible(), 'la carte reste, le temps de lire la ligne');
    // Retour dans Papote après Contacts : la carte s'en va.
    await julie.page.waitForTimeout(2000);
    await julie.page.evaluate(() => {
      for (const etat of ['hidden', 'visible']) {
        Object.defineProperty(document, 'visibilityState', { value: etat, configurable: true });
        document.dispatchEvent(new Event('visibilitychange'));
      }
    });
  }
  await julie.page.locator('#contact-encart').waitFor({ state: 'hidden' });
  await julie.page.reload();
  await g.attendreVue(julie, 'view-home', 30_000);
  await julie.page.waitForTimeout(1500);
  assert.ok(await julie.page.locator('#contact-encart').isHidden(), 'fermée une fois pour toutes sur ce téléphone');
  // Nouvelle carte SIM, nouveau numéro : la carte revient ; « C'est déjà fait » la ferme.
  await s.db.doc(`families/${fid}/members/${tab.tabletUid}`).update({ telephone: '07 11 22 33 44' });
  await julie.page.locator('#contact-encart').waitFor({ state: 'visible' });
  await g.ouvrirCarte(julie, '#contact-encart');
  await g.repondre(julie, 'C\'est déjà fait');
  await g.toast(julie, 'C\'est noté.');
  assert.ok(await julie.page.locator('#contact-encart').isHidden());
});

// Tanguy, 26/12 : « Mamie Emma en premier avec son numéro » dans « La famille », pour le reprendre après « C'est déjà
// fait » (nouveau téléphone, contact effacé). Rien sans numéro, ni une fois l'abonnement arrêté.
test('La famille : Mamie Emma en premier, son numéro à ajouter aux contacts à tout moment', async () => {
  const julie = await banc.telephone('Julie');
  const { fid, tab } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie', numeroTablette: false });
  const p = julie.page;
  const fiche = s.db.doc(`families/${fid}/members/${tab.tabletUid}`);
  const ligne = p.locator('#numero-mamie');
  // Sans numéro : le bouton du chat ouvre quand même « La famille », sans ligne vide.
  assert.strictEqual(await p.evaluate(() => window.papoteAller('numero')), true);
  await p.locator('#members li.member-row').first().waitFor();
  assert.strictEqual(await ligne.count(), 0, 'pas de numéro : pas de ligne');
  await fiche.update({ telephone: '06 98 76 54 32' });
  await ligne.waitFor();
  await p.evaluate(() => window.papoteAller('accueil-inconnu')); // nom inconnu : rien ne bouge
  // « C'est déjà fait » sur l'accueil : la carte s'en va, la ligne reste.
  await p.evaluate(() => history.back());
  await g.attendreVue(julie, 'view-home');
  await g.ouvrirCarte(julie, '#contact-encart');
  await g.repondre(julie, 'C\'est déjà fait');
  await p.locator('#contact-encart').waitFor({ state: 'hidden' });
  await p.waitForFunction(() => window.papoteAller('numero') === true);
  await ligne.waitFor();
  assert.strictEqual(await p.evaluate(() => document.querySelector('#members').firstElementChild.id), 'numero-mamie', 'avant tous les proches');
  assert.match((await ligne.innerText()).replace(/\u00a0/g, ' '), /Mamie Emma\s+06 98 76 54 32\s+Ajouter/);
  // Petits écrans : le numéro d'un seul tenant, rien ne dépasse, bouton assez grand pour le doigt.
  const taille = p.viewportSize();
  for (const largeur of [320, 360, 390]) {
    await p.setViewportSize({ width: largeur, height: taille.height });
    const m = await ligne.evaluate((li) => {
      const r = document.createRange();
      r.selectNodeContents(li.querySelector('.numero-mamie-tel'));
      const b = li.querySelector('button').getBoundingClientRect();
      const n = r.getBoundingClientRect();
      return { ecart: b.left - n.right, lignes: new Set([...r.getClientRects()].map((x) => Math.round(x.top))).size, droite: b.right, fin: li.getBoundingClientRect().right, haut: b.height, page: document.documentElement.scrollWidth };
    });
    assert.strictEqual(m.lignes, 1, `numéro sur une ligne à ${largeur} px`);
    assert.ok(m.ecart >= 4, `le numéro ne touche pas le bouton à ${largeur} px (${m.ecart})`);
    assert.ok(m.droite <= m.fin + 1 && m.page <= largeur, `rien ne dépasse à ${largeur} px`);
    assert.ok(m.haut >= 44, 'bouton touchable');
  }
  await p.setViewportSize(taille);
  const telechargement = p.waitForEvent('download');
  await ligne.locator('button').click();
  const fichier = await telechargement;
  assert.match(require('node:fs').readFileSync(await fichier.path(), 'utf8'), /FN:Mamie Emma \(Papote\)[\s\S]*TEL;TYPE=CELL:\+33698765432/);
  if (!banc.WEBKIT) {
    const suite = ligne.locator('.contact-suite');
    await suite.waitFor({ state: 'visible' });
    assert.match((await suite.innerText()).replace(/\s+/g, ' '), /^Ensuite, ouvrez vos notifications.*puis Contacts/);
    // Un proche change sa fiche pendant ce temps : la liste est redessinée, la marche à suivre reste.
    await fiche.update({ battery: { level: 55, charging: true } });
    await p.waitForTimeout(1000);
    assert.ok(await suite.isVisible(), 'la marche à suivre reste');
  }
  await ligne.locator('button', { hasText: 'Ajouter' }).waitFor(); // « … » passé : on peut recommencer
  // Nouvelle carte SIM : le nouveau numéro, tout de suite.
  await fiche.update({ telephone: '07 11 22 33 44' });
  await p.waitForFunction(() => document.querySelector('.numero-mamie-tel').textContent.replace(/\u00a0/g, ' ') === '07 11 22 33 44');
  assert.ok(await ligne.locator('.contact-suite').isHidden(), 'l\'ancienne marche à suivre s\'en va');
  await s.db.doc(`families/${fid}`).update({ 'abonnement.statut': 'resilie' });
  await ligne.waitFor({ state: 'detached' });
});

// A29 (Tanguy 12/11) : « il ne doit y avoir aucune trace de l'ancien parcours », seul Papote relie une tablette.
// Le lien ?tablette=CODE (QR de la tablette scanné) ne fait plus rien : pas d'écran d'installation, aucun appel au
// serveur, aucune famille créée, et le code gardé par une version d'avant est oublié. Avant (M2), ce lien faisait entrer
// celui qui scannait ; un lien piégé faisait entrer un inconnu (L2).
test('A29 : ?tablette= n\'a plus aucun effet : ni écran d\'installation, ni famille créée, ni tablette reliée', async () => {
  const tab = await acteurs.tablettePreparee();
  const { abonnement: id } = await acteurs.commanderEtPayer({ email: 'paul@exemple.fr' });
  const { fid } = await g.lire(`commandes/${id}`);
  // Colis pas encore noté « déposé » : la tablette montre son QR.
  await s.appeler('gestionStock', { action: 'modifier', id: tab.fiche, champs: { commande: id } }, acteurs.TANGUY);
  await acteurs.afficherCode(tab);
  assert.strictEqual((await g.lire(`pairings/${tab.code}`)).status, 'waiting');
  const paul = await banc.telephone('Paul');
  // Code gardé sur ce téléphone par une version d'avant : oublié à l'ouverture.
  await g.ouvrir(paul);
  await paul.page.evaluate(() => localStorage.setItem('papote.codeTablette', 'ABCD2345'));
  await g.ouvrir(paul, `?tablette=${tab.code}`);
  await g.attendreVue(paul, 'view-login');
  assert.strictEqual(await paul.page.locator('#login-tablette').count(), 0, 'plus de « Tablette repérée »');
  await g.inscrire(paul, 'paul.perso@exemple.fr', 'Paul');
  await g.attendreVue(paul, 'view-join', 30_000);
  await paul.page.waitForTimeout(1500);
  assert.strictEqual(await g.vue(paul), 'view-join', 'toujours « Rejoindre une famille »');
  assert.strictEqual(await paul.page.locator('#join-title').innerText(), 'Rejoindre une famille', 'pas « Vous êtes invité » : personne ne l\'a invité (V7)');
  for (const sel of ['#view-setup', '#view-pair', '#join-pair-card', '#btn-join-pair']) {
    assert.strictEqual(await paul.page.locator(sel).count(), 0, `${sel} retiré de l'appli`);
  }
  assert.doesNotMatch(await paul.page.evaluate(() => document.body.textContent), /Installer la tablette|installez la tablette|Scannez/i);
  assert.strictEqual(await paul.page.evaluate(() => localStorage.getItem('papote.codeTablette')), null);
  assert.strictEqual(await paul.page.evaluate(() => localStorage.getItem('papote.fid')), null);
  assert.deepStrictEqual(banc.appels.filter((a) => /Tablette|Famille$|Installation/.test(a.nom)).map((a) => a.nom), []);
  await s.calme();
  assert.strictEqual((await g.lire(`pairings/${tab.code}`)).status, 'waiting', 'tablette ni réservée ni reliée');
  const familles = await s.db.collection('families').get();
  assert.deepStrictEqual(familles.docs.map((d) => d.id), [fid], 'aucune famille créée');
  assert.strictEqual((await g.liste(`families/${fid}/members`)).length, 0, 'personne n\'est entré dans la famille de la commande');
});

// A53 (Tanguy 16/11) : le numéro de commande ne fait plus entrer dans une famille (il est sur la facture et les
// e-mails, et rendait n'importe qui responsable). Tapé dans « Rejoindre une famille », un numéro de commande valide est
// refusé comme un code inconnu, sans appel au serveur ; un double appui ne fait qu'une tentative.
test('A53 : numéro de commande dans « Rejoindre une famille » : refusé, sans appel au serveur, une seule tentative', async () => {
  const { abonnement: id } = await acteurs.commanderEtPayer({ email: 'paul@travail.fr' });
  const { fid, code } = await g.lire(`commandes/${id}`);
  const paul = await banc.telephone('Paul');
  await g.inscrire(paul, 'paul.perso@exemple.fr', 'Paul');
  await g.attendreVue(paul, 'view-join', 30_000);
  assert.doesNotMatch(await paul.page.locator('#join-code-wrap').innerText(), /commande/i);
  assert.doesNotMatch(await paul.page.locator('#join-help').innerText(), /commande/i);
  await paul.page.fill('#join-code', code.toLowerCase());
  // Ce que montre le bouton dès le toucher, même si la réponse arrive très vite.
  await paul.page.evaluate(() => {
    const b = document.querySelector('#form-join button[type=submit]');
    window.__textes = [];
    new MutationObserver(() => window.__textes.push(b.textContent)).observe(b, { childList: true, characterData: true, subtree: true });
  });
  const appelsAvant = banc.appels.length;
  const refus = () => paul.console.filter((l) => /Code refusé/.test(l)).length;
  await g.doubleAppui(paul, '#form-join button[type=submit]');
  await paul.page.locator('#join-error').waitFor({ state: 'visible' });
  await paul.page.locator('#form-join button[type=submit]:not([disabled])', { hasText: 'Rejoindre' }).waitFor();
  assert.strictEqual(await paul.page.locator('#join-error').innerText(),
    'Code inconnu. Vérifiez-le, ou demandez à la personne qui vous l’a envoyé de vous inviter.');
  assert.strictEqual((await paul.page.evaluate(() => window.__textes))[0], 'Un instant…', 'réaction visible tout de suite');
  await paul.page.waitForTimeout(500);
  assert.strictEqual(refus(), 1, 'double appui : une seule tentative');
  assert.deepStrictEqual(banc.appels.slice(appelsAvant).map((a) => a.nom), [], 'aucun appel au serveur');
  assert.strictEqual(await g.vue(paul), 'view-join');
  assert.strictEqual(await paul.page.evaluate(() => localStorage.getItem('papote.fid')), null);
  await s.calme();
  assert.strictEqual((await g.liste(`families/${fid}/members`)).length, 0, 'personne n\'est entré dans la famille de la commande');
});

// A43 (M4) : pour le premier qui entre dans une famille préparée : le nom, puis le petit guide tant que la tablette
// n'est pas chez la personne ; « Réglons la tablette » (nuit 22 h – 7 h, son, SOS) seulement quand elle est
// entrée dans la famille, à l'ouverture suivante (Tanguy, 06/12). Une seule fenêtre à chaque fois (testeur, V8 du
// 17/11), ses boutons ne bougent pas d'une étape à l'autre. Jamais « Votre proche » avec une majuscule (V7).
test('A43 : famille préparée : le nom, puis « Réglons la tablette » seulement la tablette arrivée', async () => {
  const julie = await banc.telephone('Julie');
  await g.inscrire(julie, 'julie@exemple.fr', 'Julie');
  const tab = await g.tabletteAllumee({ commande: { email: 'julie@exemple.fr' } });
  const { fid } = await g.lire(`pairings/${tab.code}`);
  const famille = await g.lire(`families/${fid}`);
  assert.ok(famille.options, 'la famille préparée naît avec ses options');
  await g.ouvrir(julie, `?code=${famille.code}`);
  await g.attendreVue(julie, 'view-invited', 30_000);
  await julie.page.locator('#invitations form', { hasText: 'Votre espace famille Papote' }).locator('button[type=submit]').click();
  await g.attendreVue(julie, 'view-home', 30_000);
  // 1. Le nom, seul à l'écran.
  await julie.page.locator('#nom-prepare').waitFor({ state: 'visible' });
  await julie.page.waitForTimeout(1500);
  assert.strictEqual(await julie.page.locator('.guide-back').count(), 0, 'ni réglages ni guide avant le nom');
  assert.doesNotMatch(await julie.page.evaluate(() => document.body.innerText), /Votre proche la voit/);
  // V7 : avant le nom, ni « Pour Votre proche » ni « la tablette de Votre proche ».
  assert.strictEqual(await julie.page.locator('#family-title').innerText(), 'Votre espace famille');
  assert.doesNotMatch(await julie.page.evaluate(() => document.body.innerText), /Votre proche/);
  // Un numéro de téléphone à la place du nom (Tanguy, 17/11) : refusé sous le champ, sans appel au serveur.
  for (const numero of ['06 12 34 56 78', '+33612345678', '0612']) {
    await julie.page.fill('#nom-prepare-input', numero);
    await julie.page.click('#nom-prepare-btn');
    await julie.page.locator('#nom-prepare-error', { hasText: 'ressemble à un numéro de téléphone' }).waitFor();
  }
  await julie.page.fill('#nom-prepare-input', 'Mamie 🙂');
  await julie.page.click('#nom-prepare-btn');
  await julie.page.locator('#nom-prepare-error', { hasText: 'émojis' }).waitFor();
  assert.strictEqual(g.nbAppels('nommerFamillePreparee'), 0, 'rien envoyé au serveur');
  const sousLeChamp = await julie.page.evaluate(() => document.getElementById('nom-prepare-error').getBoundingClientRect().top
    - document.getElementById('nom-prepare-input').getBoundingClientRect().bottom);
  assert.ok(sousLeChamp >= 0 && sousLeChamp < 40, `message juste sous le champ (${sousLeChamp} px)`);
  await julie.page.fill('#nom-prepare-input', 'Mamie Emma');
  assert.strictEqual(await julie.page.locator('#nom-prepare-error').isVisible(), false, 'le message part dès qu\'on corrige');
  await julie.page.click('#nom-prepare-btn');
  // 2. Tablette pas encore reçue : le petit guide, qui le dit ; pas « Réglons la tablette ».
  const guide = julie.page.locator('.guide-back');
  await guide.waitFor({ timeout: 15_000 });
  assert.strictEqual(await julie.page.locator('.intro-back').count(), 0, 'pas de réglages tablette pas reçue');
  assert.match(await guide.locator('p').innerText(), /dès son arrivée/);
  await guide.locator('.guide-skip').click();
  await guide.waitFor({ state: 'detached' });
  // Rouverte avant l'arrivée : toujours rien.
  await julie.page.reload();
  await g.attendreVue(julie, 'view-home', 30_000);
  await julie.page.waitForTimeout(2000);
  assert.strictEqual(await julie.page.locator('.guide-back').count(), 0, 'rien tant que la tablette n\'est pas là');
  // 3. La tablette est allumée chez Mamie : elle entre dans la famille. Appli ouverte : rien ne surgit.
  await acteurs.entrerDansLaFamille(tab);
  await julie.page.locator('#tablette-en-route').waitFor({ state: 'hidden' });
  await julie.page.waitForTimeout(1500);
  assert.strictEqual(await julie.page.locator('.guide-back').count(), 0, 'pas en plein milieu de ce qu\'elle fait');
  // Julie revient sur l'appli : « Réglons la tablette ».
  await julie.page.reload();
  await g.attendreVue(julie, 'view-home', 30_000);
  const intro = julie.page.locator('.intro-back');
  await intro.waitFor({ timeout: 15_000 });
  assert.strictEqual(await julie.page.locator('.guide-back:not(.intro-back)').count(), 0, 'une seule fenêtre');
  assert.match(await intro.locator('[data-step="0"]').innerText(), /Réglons la tablette[\s\S]*Une minute\. Tout reste modifiable dans Réglages\./);
  // Au milieu de l'écran à chaque page (Tanguy, 29/12 : « ce n'est pas centré »), deux boutons de même taille.
  const centree = async (page) => {
    await julie.page.evaluate(() => Promise.all(document.getAnimations().filter((a) => a.effect?.getTiming().iterations !== Infinity).map((a) => a.finished)).then(() => true));
    const [f, bp, bn] = await Promise.all(['form', '.intro-prev', '.intro-next'].map((sel) => intro.locator(sel).boundingBox()));
    const e = await julie.page.evaluate(() => ({ l: innerWidth, h: innerHeight }));
    assert.ok(Math.abs(f.x + f.width / 2 - e.l / 2) <= 1 && Math.abs(f.y + f.height / 2 - e.h / 2) <= 1, `${page} : au milieu de l'écran (${JSON.stringify(f)}, écran ${JSON.stringify(e)})`);
    assert.deepStrictEqual([bp.width, bp.height].map(Math.round), [bn.width, bn.height].map(Math.round), `${page} : deux boutons de même taille`);
  };
  await centree('accueil du guide');
  // Double appui sur « Commencer » : une seule page tournée (les boutons bougent d'une page à l'autre).
  await intro.locator('.intro-next').evaluate((b) => { b.click(); b.click(); });
  await intro.locator('[data-step="2"]').waitFor();
  assert.ok(await intro.locator('[data-step="2"]').isVisible(), 'une seule page tournée');
  await centree('la nuit');
  assert.match(await intro.locator('[data-step="2"]').innerText(), /La nuit/);
  assert.strictEqual(await intro.locator('#intro-veille').count(), 0, 'plus d\'interrupteur : la nuit est toujours active (Tanguy, 15/12)');
  assert.strictEqual(await intro.locator('#intro-de').inputValue(), '22:0', 'coucher proposé : 22 h (Tanguy, 29/12)');
  assert.strictEqual(await intro.locator('#intro-a').inputValue(), '7:0', 'réveil proposé : 7 h');
  // Coucher le soir (19 h à minuit), réveil le matin (5 h à 10 h), comme dans Réglages.
  const bornes = (sel) => intro.locator(`${sel} option`).evaluateAll((os) => [os[0].textContent, os[os.length - 1].textContent, os.length]);
  assert.deepStrictEqual(await bornes('#intro-de'), ['19 h', 'minuit', 11]);
  assert.deepStrictEqual(await bornes('#intro-a'), ['5 h', '10 h', 11]);
  // « Le son » : les lignes de Réglages, avec l'essai sur la tablette (Tanguy, 29/12). Un volume pas touché n'est pas réécrit.
  await s.db.doc(`families/${fid}`).update({ volumeSonnerie: 90 });
  const volumes = await g.lire(`families/${fid}`);
  await g.introSuivant(julie);
  await intro.locator('[data-step="3"]').waitFor();
  await centree('le son');
  assert.deepStrictEqual(await intro.locator('.volume-essai').allInnerTexts(), ['Sur la tablette', 'Sur la tablette', 'Sur la tablette']);
  const essais = async () => (await g.liste(`families/${fid}/commands`)).filter((c) => c.type === 'son');
  // Tablette hors ligne : c'est dit, rien ne part, « Suivant » reste possible.
  const tabs = (await g.liste(`families/${fid}/members`)).filter((m) => m.role === 'tablette');
  const vueLe = async (ms) => { for (const m of tabs) await s.db.doc(`families/${fid}/members/${m.id}`).update({ lastOnline: s.Timestamp.fromMillis(ms) }); };
  await vueLe(Date.now() - 24 * 3600_000);
  await julie.page.waitForTimeout(1000);
  await intro.locator('.volume-essai[data-essai="sonnerie"]').click();
  // L'essai a sa fenêtre à lui, par-dessus le guide, qui suit la tablette (essai-son.test.js).
  const essaiSon = julie.page.locator('.dialog-back:not(.closing) .dialog-camera');
  await julie.page.waitForTimeout(600);
  await essaiSon.locator('button', { hasText: 'Faire sonner' }).click();
  await essaiSon.locator('.dialog-title', { hasText: 'La tablette est hors ligne' }).waitFor();
  assert.strictEqual((await essais()).length, 0, 'hors ligne : rien n\'est envoyé');
  await julie.page.waitForTimeout(600);
  await essaiSon.locator('button', { hasText: 'Fermer' }).click();
  await essaiSon.waitFor({ state: 'detached' });
  assert.ok(await intro.locator('.intro-next').isEnabled(), '« Suivant » pas bloqué');
  // En ligne : la question, puis l'essai au volume de la barre.
  await vueLe(Date.now());
  await julie.page.waitForTimeout(1000);
  await intro.locator('#intro-volume').fill('60');
  await intro.locator('.volume-essai[data-essai="voix"]').click();
  await julie.page.waitForTimeout(600);
  await essaiSon.locator('button', { hasText: 'Faire parler' }).click();
  await g.attendreBase(async () => (await essais()).length > 0, 'essai envoyé à la tablette');
  const demande = (await essais())[0];
  assert.deepStrictEqual([demande.quoi, demande.volume], ['voix', 60]);
  await s.db.doc(`families/${fid}/commands/${demande.id}`).update({ state: 'running' });
  await essaiSon.locator('.dialog-title', { hasText: 'La tablette parle' }).waitFor();
  await julie.page.waitForTimeout(600);
  await essaiSon.locator('button', { hasText: 'Arrêter' }).click();
  await essaiSon.locator('.dialog-title', { hasText: 'C\'est bon, le volume ?' }).waitFor();
  await julie.page.waitForTimeout(600);
  await essaiSon.locator('button', { hasText: 'Non' }).click();
  await essaiSon.locator('input[type=range]').fill('55');
  assert.strictEqual(await intro.locator('#intro-volume').inputValue(), '55', 'la barre du guide suit');
  await julie.page.waitForTimeout(600);
  await essaiSon.locator('button', { hasText: 'Fermer' }).click();
  await essaiSon.waitFor({ state: 'detached' });
  assert.ok(await intro.isVisible(), 'le guide est toujours là après l\'essai');
  await g.introSuivant(julie);
  await intro.locator('[data-step="4"]').waitFor();
  await centree('les options');
  assert.ok(await intro.locator('#intro-sos').isChecked(), 'SOS allumé, comme la famille préparée');
  await intro.locator('#intro-jeux').check();
  await g.introSuivant(julie); // enregistre
  await intro.locator('[data-step="5"]').waitFor();
  await g.attendreBase(async () => (await g.lire(`families/${fid}`)).veille, 'nuit enregistrée');
  const reglee = await g.lire(`families/${fid}`);
  assert.deepStrictEqual(reglee.veille, { active: true, de: 22, a: 7 });
  assert.deepStrictEqual(reglee.options.jeux, { paires: true, mots: true }, 'jeux allumés dans le guide');
  assert.strictEqual(reglee.volume, 55, 'volume choisi dans le guide');
  for (const v of ['volumeSonnerie', 'volumeAppel']) assert.strictEqual(reglee[v], volumes[v], `${v} : pas touché par le guide`);
  assert.strictEqual(reglee.options.sos, true);
  assert.strictEqual(reglee.options.meteo, true, 'les autres options de départ sont gardées');
  // La tablette est là : « C'est prêt ».
  await centree('c\'est prêt');
  const fin = await intro.locator('[data-step="5"]').innerText();
  assert.match(fin, /C'est prêt/);
  assert.doesNotMatch(fin, /dès son arrivée/);
  await intro.locator('.intro-prev').click(); // Terminer
  // 4. Pas de deuxième fenêtre : l'accueil, tout simplement.
  await intro.waitFor({ state: 'detached' });
  await julie.page.waitForTimeout(1000);
  assert.strictEqual(await julie.page.locator('.guide-back').count(), 0, 'pas de petit guide après les réglages');
  await julie.page.locator('#photo-nudge').waitFor({ state: 'visible' });
  // Rouverte : ni réglages ni guide une deuxième fois.
  await julie.page.reload();
  await g.attendreVue(julie, 'view-home', 30_000);
  await julie.page.waitForTimeout(1500);
  assert.strictEqual(await julie.page.locator('.guide-back').count(), 0);

  // Vrai essai de Tanguy (10/12) : sur un nouveau PC, « Réglons la tablette » revenait pour une famille déjà réglée.
  // Le souvenir suit la famille (families/{fid}.reglee), plus seulement l'appareil.
  await g.attendreBase(async () => (await g.lire(`families/${fid}`)).reglee === true, 'guide noté sur la famille');
  const nouvelAppareil = async () => {
    await julie.page.evaluate(() => {
      for (const cle of Object.keys(localStorage)) if (cle.startsWith('papote.introTablette.') || cle === 'papote.guideVu') localStorage.removeItem(cle);
    });
    await julie.page.reload();
    await g.attendreVue(julie, 'view-home', 30_000);
    await julie.page.waitForTimeout(2500);
  };
  await nouvelAppareil();
  assert.strictEqual(await julie.page.locator('.intro-back').count(), 0, '« Réglons la tablette » ne revient pas sur un nouvel appareil');
  if (await julie.page.locator('.guide-back').count()) await julie.page.click('.guide-back .guide-skip'); // arrivée du jour : le petit guide est normal
  // Famille d'avant ce champ. Tablette arrivée aujourd'hui : le guide est encore proposé (l'essai garde ses dents)…
  await s.db.doc(`families/${fid}`).update({ reglee: s.FieldValue.delete() });
  await nouvelAppareil();
  await julie.page.locator('.intro-back').waitFor({ state: 'visible' });
  // … tablette et proche là depuis deux jours : plus rien, ni réglages ni petit guide (règle du 02/12, perdue depuis).
  const avantHier = s.Timestamp.fromMillis(Date.now() - 2 * 24 * 3600_000);
  for (const m of await g.liste(`families/${fid}/members`)) await s.db.doc(`families/${fid}/members/${m.id}`).update({ joinedAt: avantHier });
  await s.db.doc(`families/${fid}`).update({ reglee: s.FieldValue.delete() });
  await nouvelAppareil();
  assert.strictEqual(await julie.page.locator('.guide-back').count(), 0, 'ni « Réglons la tablette » ni petit guide après un jour');
});

// A43 : dans la liste des membres, les responsables voient l'adresse e-mail de chaque proche (pour retirer un doublon),
// un simple proche non.
test('A43 : les e-mails des proches visibles des responsables seulement', async () => {
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  const paul = await banc.telephone('Paul');
  await g.rejoindre(julie, fid, paul, { email: 'paul@exemple.fr', prenom: 'Paul' });
  await g.ouvrirFamille(julie);
  await julie.page.locator('#members li', { hasText: 'Paul' }).locator('.member-email', { hasText: 'paul@exemple.fr' }).waitFor();
  await julie.page.locator('#members li', { hasText: 'Julie' }).locator('.member-email', { hasText: 'julie@exemple.fr' }).waitFor();
  assert.strictEqual(await julie.page.locator('#members .member-email').count(), 2, 'la tablette n\'a pas d\'adresse');
  // « vous » et « Responsable » sur la même ligne : exactement le même badge (Tanguy, 06/12).
  const badges = await julie.page.locator('#members li', { hasText: 'Julie' }).evaluate((li) => [...li.querySelectorAll('.member-vous, .badge')].map((b) => {
    const r = b.getBoundingClientRect(); const c = getComputedStyle(b);
    return { texte: b.textContent, haut: Math.round(r.height * 10) / 10, milieu: Math.round(r.top + r.height / 2), police: c.fontSize, gras: c.fontWeight, marge: c.paddingTop };
  }));
  assert.strictEqual(badges.length, 2, `deux badges sur la ligne de Julie : ${JSON.stringify(badges)}`);
  const [vous, resp] = badges;
  assert.deepStrictEqual([vous.texte, resp.texte], ['Vous', 'Responsable'], 'les deux avec une majuscule (Tanguy, 06/12)');
  assert.deepStrictEqual([vous.haut, vous.police, vous.gras, vous.marge], [resp.haut, resp.police, resp.gras, resp.marge], `même taille : ${JSON.stringify(badges)}`);
  assert.ok(Math.abs(vous.milieu - resp.milieu) <= 1, `alignés sur la même ligne : ${JSON.stringify(badges)}`);
  await g.verifierLargeur(julie, 'liste des membres');
  await g.ouvrirFamille(paul);
  await paul.page.locator('#members li', { hasText: 'Julie' }).waitFor();
  assert.strictEqual(await paul.page.locator('#members .member-email').count(), 0, 'un simple proche ne voit pas les adresses');
  assert.doesNotMatch(await paul.page.locator('#members').innerText(), /@/);
  // Paul devient responsable : il les voit aussitôt.
  await s.db.doc(`families/${fid}`).update({ admins: [paul.uid] });
  await paul.page.locator('#members .member-email', { hasText: 'julie@exemple.fr' }).waitFor();
});

// V7 et V8 (testeur, 17/11) : la tablette est arrivée pendant les réglages : « C'est prêt », « est réglée ». Un
// proche qui entre ensuite voit le petit guide, seule fenêtre, ses deux boutons de même taille et toujours à la même
// place.
test('V7, V8 : « C\'est prêt » seulement quand la tablette est là ; le petit guide d\'un proche ne bouge pas', async () => {
  const julie = await banc.telephone('Julie');
  await g.inscrire(julie, 'julie@exemple.fr', 'Julie');
  const tab = await g.tabletteAllumee({ commande: { email: 'julie@exemple.fr' } });
  const fid = await g.entrerFamillePreparee(julie, tab, { accueil: false });
  // Tablette pas reçue : le petit guide (Tanguy, 06/12), puis la tablette entre dans la famille.
  await julie.page.locator('.guide-back').waitFor({ timeout: 10_000 });
  assert.strictEqual(await julie.page.locator('.intro-back').count(), 0);
  await g.fermerAccueil(julie);
  await acteurs.entrerDansLaFamille(tab);
  await julie.page.locator('#tablette-en-route').waitFor({ state: 'hidden' });
  // Julie revient sur l'appli (passée derrière puis revenue) : « Réglons la tablette ».
  await g.revenirSurAppli(julie);
  const intro = julie.page.locator('.intro-back');
  await intro.waitFor({ timeout: 10_000 });
  await g.introSuivant(julie, 4);
  await intro.locator('[data-step="5"]').waitFor();
  assert.match(await intro.locator('[data-step="5"]').innerText(), /C'est prêt[\s\S]*Invitez la famille pour qu'elle envoie des photos\./);
  await intro.locator('.intro-prev').click(); // Terminer
  await intro.waitFor({ state: 'detached' });
  await julie.page.waitForTimeout(800);
  assert.strictEqual(await julie.page.locator('.guide-back').count(), 0, 'une seule fenêtre au démarrage');

  const { code } = await g.lire(`families/${fid}`);
  const paul = await banc.telephone('Paul');
  await g.inscrire(paul, 'paul@exemple.fr', 'Paul', { genre: 'homme', suite: `?code=${code}` });
  await g.attendreVue(paul, 'view-join');
  await paul.page.click('#form-join button[type=submit]');
  await g.attendreVue(paul, 'view-pending');
  await g.ouvrirCarte(julie, '#badges-liste > .join-card:has-text("Paul")');
  await g.repondre(julie, 'Accepter'); // la question « Accepter … dans la famille ? » (23/11)
  await g.attendreVue(paul, 'view-home');
  const guide = paul.page.locator('.guide-back');
  await guide.waitFor();
  assert.strictEqual(await guide.count(), 1, 'une seule fenêtre');
  const place = async () => (await paul.page.evaluate(() => Promise.all(document.getAnimations().filter((a) => a.effect?.getTiming().iterations !== Infinity).map((a) => a.finished.catch(() => {}))).then(() => true))) && JSON.stringify(await Promise.all(['.guide', '.guide-skip', '.guide-next'].map(async (sel) => {
    const b = await guide.locator(sel).boundingBox();
    return b && [Math.round(b.x), Math.round(b.y), Math.round(b.width), Math.round(b.height)];
  })));
  const depart = await place();
  const [, skip, suivant] = JSON.parse(depart);
  assert.deepStrictEqual(skip.slice(2), suivant.slice(2), `deux boutons de même taille : ${depart}`);
  await guide.locator('.guide-next').click();
  assert.strictEqual(await place(), depart, 'étape 2 : rien ne bouge');
  await guide.locator('.guide-next').click();
  // Dernière étape : « Passer » s'efface.
  assert.strictEqual(await guide.locator('.guide-skip').isVisible(), false);
  const fin = JSON.parse(await place());
  // Tanguy, 27/11 : « C'est parti » restait seul à droite. Il prend toute la largeur (de la gauche de « Passer » à la
  // droite de « Suivant »), à la même hauteur ; la fenêtre ne bouge pas.
  assert.deepStrictEqual(fin[0], JSON.parse(depart)[0], 'la fenêtre ne bouge pas');
  // À 1 px près : sur un écran de 375 px les largeurs tombent sur des demi-pixels, arrondis chacun de leur côté.
  const large = [fin[2][0], fin[2][1], fin[2][0] + fin[2][2], fin[2][3]];
  const voulu = [skip[0], suivant[1], suivant[0] + suivant[2], suivant[3]];
  assert.ok(large.every((v, i) => Math.abs(v - voulu[i]) <= 1), `« C'est parti » sur toute la largeur : ${large} au lieu de ${voulu}`);
  // L'icône est au milieu de la fenêtre (elle était collée à gauche).
  const milieux = await guide.evaluate((b) => { const f = b.querySelector('.guide').getBoundingClientRect(); const i = b.querySelector('.guide-icon').getBoundingClientRect(); return [Math.round(f.left + f.width / 2), Math.round(i.left + i.width / 2)]; });
  assert.ok(Math.abs(milieux[0] - milieux[1]) <= 1, `icône au milieu : ${milieux}`);
  assert.strictEqual(await guide.locator('.guide-next').innerText(), "C'est parti");
  await guide.locator('.guide-next').click();
  await guide.waitFor({ state: 'detached' });
});
