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
  await g.moiPage(lea, 'prenom');
  await lea.page.fill('#moi-prenom', 'Léa');
  await g.moiSuite(lea);
  await g.moiPage(lea, 'photo');
  await lea.page.setInputFiles('#in-moi-gallery', await g.photo({ largeur: 800, hauteur: 800, texte: 'Léa' }));
  await lea.page.locator('#moi-photo').waitFor({ state: 'visible' });
  await g.moiSuite(lea);
  await g.moiPage(lea, 'tel');
  await lea.page.fill('#moi-tel', '+32470123456');
  await lea.page.click('#form-moi button[type=submit]');
  await lea.page.locator('#moi-error').waitFor({ state: 'visible' });
  assert.match(await lea.page.locator('#moi-error').innerText(), /Il faut un 06 ou 07 français/);
  assert.strictEqual(await g.vue(lea), 'view-moi');
  await lea.page.click('#moi-sans'); // « Je n'en ai pas »
  assert.match(await g.texteFenetre(lea), /Continuer sans numéro \?/);
  assert.doesNotMatch(await g.texteFenetre(lea), /photo/);
  // « Ajouter » : la fenêtre se ferme, on reste sur « Vos informations ».
  await g.repondre(lea, 'Ajouter');
  assert.strictEqual(await g.vue(lea), 'view-moi');
  await lea.page.click('#moi-sans');
  await g.repondre(lea, 'Continuer');
  await g.moiPage(lea, 'anniv');
  await g.choisirAnniv(lea, '12', '5', '1995');
  await g.moiSuite(lea);
  await lea.page.waitForFunction(() => document.querySelector('#view-moi').hidden, null, { timeout: 15_000 });
  assert.strictEqual(await lea.page.evaluate(() => localStorage.getItem('papote.telephone')), 'aucun');
  // Rouverte plus tard : « Vos informations » n'est pas redemandé.
  await lea.page.reload();
  await lea.page.waitForFunction(() => document.querySelector('#loading').hidden, null, { timeout: 20_000 });
  assert.notStrictEqual(await g.vue(lea), 'view-moi');
});

// M5 (suite). Une question par page (Tanguy, 29/12) : « Continuer » gris tant que la page n'est pas remplie, l'appui dit ce qui manque.
test('M5 : sans photo ni numéro : « Plus tard », puis « Je n\'en ai pas » ; « Continuer » grisé tant que la page n\'est pas remplie', async () => {
  const paul = await banc.telephone('Paul');
  await g.seConnecter(paul, 'paul@exemple.fr');
  await g.attendreVue(paul, 'view-moi');
  await paul.page.fill('#moi-prenom', 'Paul');
  await paul.page.click('#form-moi .genre-btn[data-genre="homme"]');
  const grise = () => paul.page.locator('#form-moi button[type=submit]').evaluate((b) => b.classList.contains('incomplet'));
  assert.ok(!(await grise()), 'prénom donné');
  await g.moiSuite(paul);
  await g.moiPage(paul, 'photo');
  await paul.page.click('#moi-sans');
  await g.moiPage(paul, 'tel');
  assert.ok(await grise(), 'numéro manquant');
  await paul.page.fill('#moi-tel', '06 11 22 33');
  await g.moiSuite(paul);
  await paul.page.locator('#moi-error', { hasText: 'Il manque 2 chiffres' }).waitFor();
  await paul.page.click('#moi-sans');
  const texte = await g.texteFenetre(paul);
  assert.match(texte, /Continuer sans numéro \?/);
  assert.match(texte, /Votre proche ne pourra pas vous appeler\./);
  assert.match(texte, /Vous pourrez l'ajouter plus tard dans Réglages\./);
  await g.repondre(paul, 'Continuer');
  await g.moiPage(paul, 'anniv');
  assert.ok(await grise(), 'anniversaire manquant');
  await paul.page.selectOption('#moi-jour', '3');
  await g.moiSuite(paul);
  await paul.page.locator('#moi-error', { hasText: 'Il manque le mois et l\'année' }).waitFor();
  await g.choisirAnniv(paul, '3', '2', '1980');
  assert.ok(!(await grise()), 'tout est donné');
  await g.moiSuite(paul);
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
  // Fenêtre illustrée (29/12) : le numéro est dans la phrase, en gras.
  assert.strictEqual((await fenetre.locator('.dialog-title').innerText()).replace(/\s+/g, ' '), 'Reconnaissez ses appels');
  assert.match((await fenetre.locator(':scope > p').first().innerText()).replace(/\s+/g, ' '), /^Mamie Emma vous appelle du 06 98 76 54 32\. Enregistrez-le dans vos contacts\.$/);
  // V13 (testeur, 17/11) : le numéro n'est jamais coupé en fin de ligne, même sur un petit écran.
  const taille = julie.page.viewportSize();
  for (const largeur of [320, 360, 390]) {
    await julie.page.setViewportSize({ width: largeur, height: taille.height });
    const coupe = await fenetre.locator('.phrase-numero').evaluate((h) => {
      const r = document.createRange();
      r.selectNodeContents(h);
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
  assert.strictEqual(await paul.page.locator('#join-title').textContent(), 'Rejoindre une famille', 'pas « Vous êtes invité » : personne ne l\'a invité (V7)');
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
    'Ce n’est pas le bon code. Vérifiez-le, ou demandez à la personne de vous inviter.');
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
  await julie.page.locator('#invited-rejoindre').click();
  await g.attendreVue(julie, 'view-home', 30_000);
  // 1. Le nom, seul à l'écran.
  await julie.page.locator('#nom-prepare').waitFor({ state: 'visible' });
  await julie.page.waitForTimeout(1500);
  assert.strictEqual(await julie.page.locator('.guide-back, .premier').count(), 0, 'ni réglages ni guide avant le nom');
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
  // 2. Tablette pas encore reçue : ni petit guide (Tanguy, 30/12 : l'accueil propose déjà d'envoyer des photos), ni
  // « Réglons la tablette ».
  await julie.page.locator('.attente-tablette:not([hidden])').waitFor({ timeout: 15_000 });
  await julie.page.waitForTimeout(1500);
  assert.strictEqual(await julie.page.locator('.guide-back, .premier').count(), 0, 'rien par-dessus l\'accueil');
  // Rouverte avant l'arrivée : toujours rien.
  await julie.page.reload();
  await g.attendreVue(julie, 'view-home', 30_000);
  await julie.page.waitForTimeout(2000);
  assert.strictEqual(await julie.page.locator('.guide-back, .premier').count(), 0, 'rien tant que la tablette n\'est pas là');
  // 3. La tablette est allumée chez Mamie : elle entre dans la famille. Appli ouverte : rien ne surgit.
  await acteurs.entrerDansLaFamille(tab);
  await julie.page.locator('#attente-tablette').waitFor({ state: 'hidden' });
  await julie.page.waitForTimeout(1500);
  assert.strictEqual(await julie.page.locator('.guide-back, .premier').count(), 0, 'pas en plein milieu de ce qu\'elle fait');
  // Julie revient sur l'appli : « Réglons la tablette ».
  await julie.page.reload();
  await g.attendreVue(julie, 'view-home', 30_000);
  const intro = julie.page.locator('.intro-back');
  await intro.waitFor({ timeout: 15_000 });
  assert.strictEqual(await julie.page.locator('.guide-back:not(.intro-back)').count(), 0, 'une seule fenêtre');
  const page = (cle) => julie.page.waitForFunction((c) => document.querySelector('.intro-back')?.dataset.page === c, cle);
  const reponse = (cle, r) => intro.locator(`[data-page="${cle}"] [data-reponse="${r}"]`);
  const cochee = async (cle, r) => assert.strictEqual(await reponse(cle, r).getAttribute('aria-checked'), 'true', `${cle} : ${r}`);
  assert.match(await intro.innerText(), /La tablette est arrivée[\s\S]*Quelques questions sur Mamie Emma\. Tout reste réglable plus tard, dans Réglages\./);
  // Double appui sur « Commencer » : une seule page tournée.
  await intro.locator('.intro-next').evaluate((b) => { b.click(); b.click(); });
  // Une question sur Mamie par page (Tanguy, 30/12). À l'aise : les jeux.
  await page('aise');
  assert.match(await intro.innerText(), /Mamie\s*Emma\s*est\s*à\s*l'aise\s*\?/);
  await cochee('aise', 'non');
  // Tablette d'avant les Loisirs (ou version pas encore connue) : seulement les jeux, dans le texte et le dessin.
  assert.match(await intro.innerText(), /des jeux s'ajoutent/);
  assert.strictEqual(await intro.locator('.pas-scene img[src*="tab-loisirs"]').count(), 0);
  // Continuer tient à l'écran sans défiler, la page n'est jamais plus large que le téléphone.
  const tient = async () => assert.ok(await julie.page.evaluate(() => document.querySelector('.intro-next').getBoundingClientRect().bottom <= innerHeight
    && document.documentElement.scrollWidth <= innerWidth), '« Continuer » visible');
  await tient();
  await reponse('aise', 'oui').click();
  await cochee('aise', 'oui');
  // Le son : une réponse pour les trois volumes, essayée sur la tablette (Tanguy, 29/12).
  await g.introSuivant(julie);
  await page('son');
  await tient();
  await cochee('son', 'moyen');
  const essais = async () => (await g.liste(`families/${fid}/commands`)).filter((c) => c.type === 'son');
  // Tablette hors ligne : c'est dit, rien ne part, « Continuer » reste possible.
  const tabs = (await g.liste(`families/${fid}/members`)).filter((m) => m.role === 'tablette');
  const vueLe = async (ms) => { for (const m of tabs) await s.db.doc(`families/${fid}/members/${m.id}`).update({ lastOnline: s.Timestamp.fromMillis(ms) }); };
  await vueLe(Date.now() - 24 * 3600_000);
  await julie.page.waitForTimeout(1000);
  await intro.locator('.volume-essai').click();
  // L'essai se passe sur la ligne, sans fenêtre par-dessus le guide (essai-son.test.js).
  await intro.locator('.volume-aide', { hasText: 'La tablette est hors ligne.' }).waitFor();
  assert.strictEqual((await essais()).length, 0, 'hors ligne : rien n\'est envoyé');
  assert.ok(await intro.locator('.intro-next').isEnabled(), '« Continuer » pas bloqué');
  // En ligne : l'essai au volume de la réponse choisie, « Arrêter » à la même place.
  await vueLe(Date.now());
  await julie.page.waitForTimeout(1000);
  await reponse('son', 'bien').click();
  await intro.locator('.volume-essai').click();
  await g.attendreBase(async () => (await essais()).length > 0, 'essai envoyé à la tablette');
  const demandes = await essais();
  assert.deepStrictEqual([demandes[0].quoi, demandes[0].volume], ['sonnerie', 75]);
  await s.db.doc(`families/${fid}/commands/${demandes[0].id}`).update({ state: 'running' });
  await intro.locator('.volume-aide', { hasText: 'La tablette sonne à 75 %.' }).waitFor();
  await tient();
  if (process.env.CAPTURES) await julie.page.screenshot({ path: `${process.env.CAPTURES}/guide-son-essai.png` });
  await julie.page.waitForTimeout(700);
  await intro.locator('.volume-essai').click();
  await intro.locator('.volume-aide', { hasText: 'Arrêté.' }).waitFor();
  assert.strictEqual(await julie.page.locator('.dialog-back:not(.closing)').count(), 0, 'pas de fenêtre par-dessus le guide');
  assert.ok(await intro.isVisible(), 'le guide est toujours là après l\'essai');
  await reponse('son', 'mal').click();
  await g.introSuivant(julie);
  await page('voix');
  await cochee('voix', 'oui');
  await reponse('voix', 'non').click();
  await g.introSuivant(julie);
  // La nuit : toujours active (Tanguy, 15/12), 22 h – 7 h proposé (29/12), bornes comme dans Réglages.
  await page('nuit');
  assert.strictEqual(await intro.locator('#intro-de').inputValue(), '22:0');
  assert.strictEqual(await intro.locator('#intro-a').inputValue(), '7:0');
  const bornes = (sel) => intro.locator(`${sel} option`).evaluateAll((os) => [os[0].textContent, os[os.length - 1].textContent, os.length]);
  assert.deepStrictEqual(await bornes('#intro-de'), ['19 h', 'minuit', 11]);
  assert.deepStrictEqual(await bornes('#intro-a'), ['5 h', '10 h', 11]);
  // La flèche retour garde les réponses, sur les cinq questions.
  await intro.locator('.pas-retour').click();
  await page('voix');
  await cochee('voix', 'non');
  await g.introSuivant(julie, 2);
  await page('sos');
  await tient();
  assert.match(await intro.innerText(), /Ce n'est pas un service d'urgence : 15 ou 112/);
  await cochee('sos', 'oui'); // allumé, comme la famille préparée
  assert.strictEqual((await g.lire(`families/${fid}`)).reglee, undefined, 'rien d\'enregistré avant la fin');
  await g.introSuivant(julie); // enregistre
  await page('pret');
  const reglee = await g.lire(`families/${fid}`);
  assert.deepStrictEqual(reglee.veille, { active: true, de: 22, a: 7 });
  assert.deepStrictEqual(reglee.options.jeux, { paires: true, mots: true }, 'jeux allumés dans le guide');
  assert.deepStrictEqual(['volumeSonnerie', 'volume', 'volumeAppel'].map((v) => reglee[v] ?? 100), [100, 100, 100], 'entend mal : tout au plus fort');
  assert.strictEqual(reglee.options.lecture, false);
  assert.strictEqual(reglee.options.sos, true);
  assert.strictEqual(reglee.options.meteo, true, 'les autres options de départ sont gardées');
  // La tablette est là : « C'est prêt ».
  const fin = await intro.innerText();
  assert.match(fin, /C'est prêt/);
  assert.doesNotMatch(fin, /dès son arrivée/);
  await intro.locator('.intro-prev').click(); // Terminer
  // 4. Pas de deuxième fenêtre : l'accueil, tout simplement.
  await intro.waitFor({ state: 'detached' });
  await julie.page.waitForTimeout(1000);
  assert.strictEqual(await julie.page.locator('.guide-back, .premier').count(), 0, 'pas de petit guide après les réglages');
  await julie.page.locator('#photo-nudge').waitFor({ state: 'visible' });
  // Rouverte : ni réglages ni guide une deuxième fois.
  await julie.page.reload();
  await g.attendreVue(julie, 'view-home', 30_000);
  await julie.page.waitForTimeout(1500);
  assert.strictEqual(await julie.page.locator('.guide-back, .premier').count(), 0);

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
  await g.fermerAccueil(julie); // arrivée du jour : le petit guide est normal
  // Famille d'avant ce champ. Tablette arrivée aujourd'hui : le guide est encore proposé (l'essai garde ses dents)…
  await s.db.doc(`families/${fid}`).update({ reglee: s.FieldValue.delete() });
  await nouvelAppareil();
  await julie.page.locator('.intro-back').waitFor({ state: 'visible' });
  // … tablette et proche là depuis deux jours : plus rien, ni réglages ni petit guide (règle du 02/12, perdue depuis).
  const avantHier = s.Timestamp.fromMillis(Date.now() - 2 * 24 * 3600_000);
  for (const m of await g.liste(`families/${fid}/members`)) await s.db.doc(`families/${fid}/members/${m.id}`).update({ joinedAt: avantHier });
  await s.db.doc(`families/${fid}`).update({ reglee: s.FieldValue.delete() });
  await nouvelAppareil();
  assert.strictEqual(await julie.page.locator('.guide-back, .premier').count(), 0, 'ni « Réglons la tablette » ni petit guide après un jour');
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
// proche qui entre ensuite voit le petit guide : une seule page, qui mène à l'envoi d'une première photo.
test('V7, V8 : « C\'est prêt » seulement quand la tablette est là ; le petit guide d\'un proche mène à sa première photo', async () => {
  const julie = await banc.telephone('Julie');
  await g.inscrire(julie, 'julie@exemple.fr', 'Julie');
  const tab = await g.tabletteAllumee({ commande: { email: 'julie@exemple.fr' } });
  const fid = await g.entrerFamillePreparee(julie, tab, { accueil: false });
  // Tablette pas reçue : rien par-dessus l'accueil, puis la tablette entre dans la famille.
  assert.strictEqual(await julie.page.locator('.intro-back').count(), 0);
  await acteurs.entrerDansLaFamille(tab);
  await julie.page.locator('#attente-tablette').waitFor({ state: 'hidden' });
  // Julie revient sur l'appli (passée derrière puis revenue) : « Réglons la tablette ».
  await g.revenirSurAppli(julie);
  const intro = julie.page.locator('.intro-back');
  await intro.waitFor({ timeout: 10_000 });
  // Tablette qui a la page « Loisirs » : c'est elle qu'on montre (Tanguy, 30/12).
  await s.db.doc(`families/${fid}/members/${tab.tabletUid}`).update({ appVersion: '2.99.153' });
  await julie.page.waitForTimeout(500);
  await g.introSuivant(julie);
  assert.match(await intro.innerText(), /des loisirs s'ajoutent sur sa tablette : jeux, quiz, journal\./);
  assert.strictEqual(await intro.locator('.pas-scene img[src*="tab-loisirs"]').count(), 1);
  await g.introSuivant(julie, 5);
  assert.match(await intro.innerText(), /C'est prêt[\s\S]*Invitez la famille pour que Mamie Emma reçoive des photos de tout le monde\./);
  // Aucune réponse touchée : « Moyen » était coché, la tablette prend bien ces volumes-là.
  const sons = await g.lire(`families/${fid}`);
  assert.deepStrictEqual([sons.volumeSonnerie, sons.volume, sons.volumeAppel], [85, 85, 85]);
  // Le « + » du dessin fait comme « Inviter la famille » ; celui de la page mène au champ de l'e-mail (Tanguy, 30/12).
  await intro.locator('.pp-plus').click();
  await intro.waitFor({ state: 'detached' });
  await g.attendreVue(julie, 'view-invite');
  await julie.page.locator('#invite-place').click();
  assert.strictEqual(await julie.page.evaluate(() => document.activeElement.id), 'invite-email');
  await julie.page.locator('#view-invite .back').click();
  await g.attendreVue(julie, 'view-home');
  await julie.page.waitForTimeout(800);
  assert.strictEqual(await julie.page.locator('.guide-back, .premier').count(), 0, 'une seule fenêtre au démarrage');

  const { code } = await g.lire(`families/${fid}`);
  const paul = await banc.telephone('Paul');
  await g.inscrire(paul, 'paul@exemple.fr', 'Paul', { genre: 'homme', suite: `?code=${code}` });
  await g.attendreVue(paul, 'view-join');
  await paul.page.click('#form-join button[type=submit]');
  await g.attendreVue(paul, 'view-pending');
  await g.ouvrirCarte(julie, '#badges-liste > .join-card:has-text("Paul")');
  await g.repondre(julie, 'Accepter', { fait: 'a rejoint la famille' }); // la question « Accepter … dans la famille ? » (23/11)
  await g.attendreVue(paul, 'view-home');
  // Une seule page (Tanguy, 30/12) : elle mène droit à l'envoi d'une première photo, sans quitter ce style.
  const p = paul.page;
  const premier = p.locator('#sheet-post.premier');
  await premier.waitFor();
  assert.strictEqual(await p.locator('.guide-back').count(), 0, 'une seule fenêtre');
  assert.match((await premier.innerText()).replace(/\s+/g, ' '), /Envoyez\s*votre\s*première\s*photo Mamie Emma la voit tout de suite sur sa tablette\. Envoyer une photo Plus tard/);
  // « Envoyer une photo », puis « Appareil photo » ou « Galerie » (Tanguy, 30/12) ; le retour du téléphone ne ferme que ce choix.
  const menu = p.locator('.dialog-photo');
  await p.click('#premier-envoyer');
  await menu.waitFor();
  await p.goBack();
  await menu.waitFor({ state: 'detached' });
  assert.ok(await premier.isVisible(), 'la page reste là');
  // Une photo choisie : en grand, un petit mot facultatif, aucune question sur le diaporama.
  const choisir = async () => { await p.setInputFiles('#in-photo-gallery', await g.photo({ texte: 'Première' })); await p.locator('#btn-send:not([disabled])', { hasText: 'Envoyer à Mamie Emma' }).waitFor(); };
  await choisir();
  assert.strictEqual(await p.locator('#garder-choix').isVisible(), false);
  assert.strictEqual(await p.locator('#premier-titre').textContent(), 'Ajoutez un petit mot');
  // La flèche, puis le retour du téléphone : la première page, sans la photo ; rien n'est quitté.
  await p.click('#premier-retour');
  await p.locator('#premier-tard').waitFor({ state: 'visible' });
  await choisir();
  await p.goBack();
  await p.locator('#premier-tard').waitFor({ state: 'visible' });
  assert.strictEqual(await p.locator('.preview').count(), 0);
  // Papote rouverte à ce moment-là : la même page revient (rien n'a encore été envoyé).
  await p.reload();
  await g.attendreVue(paul, 'view-home', 30_000);
  await premier.waitFor();
  await p.click('#premier-envoyer');
  await Promise.all([p.waitForEvent('filechooser'), menu.getByRole('button', { name: 'Galerie' }).click()]);
  await menu.waitFor({ state: 'detached' });
  // Réseau coupé : la photo est gardée, l'accueil revient, et elle part toute seule.
  await choisir();
  await p.fill('#post-text', 'Coucou Mamie');
  await g.reseau(paul, true);
  await p.click('#btn-send');
  await premier.waitFor({ state: 'hidden' });
  await g.reseau(paul, false);
  await g.attendreBase(async () => (await g.liste(`families/${fid}/posts`)).some((x) => x.text === 'Coucou Mamie'), 'première photo partie au retour du réseau');
  const envoi = (await g.liste(`families/${fid}/posts`)).find((x) => x.text === 'Coucou Mamie');
  assert.strictEqual(envoi.garder, undefined, 'dans le diaporama, comme d\'habitude');
  // Une seule fois ; et la fenêtre d'envoi ordinaire ensuite.
  await p.reload();
  await g.attendreVue(paul, 'view-home', 30_000);
  await p.waitForTimeout(1500);
  assert.strictEqual(await p.locator('#sheet-post').isVisible(), false, 'une seule fois');
  await p.click('#photo-nudge');
  await p.locator('#sheet-post').waitFor({ state: 'visible' });
  assert.strictEqual(await premier.count(), 0);
  assert.strictEqual(await p.locator('#btn-send').textContent(), 'Envoyer');
  await p.click('#post-close');
  await p.locator('#sheet-post').waitFor({ state: 'hidden' });
});
