// Choses à faire de l'accueil (Tanguy, 13/11, puis 03/12) : une seule carte à l'écran, on glisse du doigt vers la suivante,
// des points disent combien il y en a ; la plus importante d'abord, toutes de la même couleur ; quand la première est faite (ou repoussée par « Plus tard »),
// la suivante prend sa place. Ordre (Tanguy, 23/12) : « Installer Papote », les demandes pour rejoindre la famille, le
// numéro à confirmer par SMS, le numéro de la tablette, la mise en pause d'Android, la photo de profil, le prélèvement
// (responsables). Plus de carte pour les notifications (23/12, « ça pollue ») : elles se règlent dans Réglages.
// Cartes compactes (23/12) : « À faire » et leur nombre dans une pastille rouge DANS la carte ; les cartes à deux
// boutons (numéro de la tablette, prélèvement) ouvrent une petite fenêtre au toucher. À chaque fois : une seule carte
// visible à tout moment (relevé à chaque image), les points, le double appui qui ne fait qu'une chose. Chaque carte garde
// sa taille : les tuiles ne bougent jamais pendant un toucher ni dans l'instant qui suit (700 ms), puis glissent en
// douceur (au plus PAS_MAX px par image).

const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');
const banc = require('../banc');
const g = require('../gestes');

const { s } = banc;

banc.brancher();

const BADGES = ['carte-encart', 'tel-encart', 'contact-encart', 'pause-nudge', 'face-nudge', 'sepa-encart'];
const JETON = 'cJetonBadges:APA91b' + 'B'.repeat(140);
const JOUR = 24 * 3600 * 1000;
// Glissement de 250 ms : jusqu'à ~200 px de différence entre deux cartes, soit ~15 px par image en moyenne (60 images/s),
// davantage au milieu (ease-in-out) ; au-delà de 40 px d'une image à l'autre, c'est un saut.
const PAS_MAX = 40;
const ATTENTE_MIN_MS = 600; // la place ne bouge pas avant (700 ms après le doigt levé, moins la marge du relevé)
const capture = (t, nom) => t.page.screenshot({ path: path.join(__dirname, '..', 'captures', 'badges', `${nom}.png`) });

// Relevé à chaque image : le plus grand nombre de cartes visibles en même temps, et le mouvement des tuiles (plus grand
// pas d'une image à l'autre, nombre d'images où elles bougent, plus grand écart à leur place du début, et premier
// instant où elles s'en sont écartées d'un demi-pixel). Le départ se lit à l'écart, pas au pas d'une image à l'autre :
// un glissement court (deux cartes de tailles proches, selon les polices de la machine) avance de moins d'un
// demi-pixel par image, et ne « partait » jamais pour le relevé alors que les tuiles avaient bougé.
async function surveiller(t) {
  await t.page.evaluate((ids) => {
    window.__releve = {
      max: 0, tMin: Infinity, tMax: -Infinity, images: 0, pasMax: 0, vitesseMax: 0, dtMax: 0, tPrec: null, mvtDebut: null, mvtFin: null, imagesMvt: 0, premier: null, debut: performance.now(), y: null, y0: null, ecart: 0,
    };
    if (window.__surveille) return;
    window.__surveille = true;
    const vu = (e) => !!e && e.checkVisibility({ visibilityProperty: true, checkVisibilityCSS: true });
    (function image() {
      const r = window.__releve;
      if (!document.getElementById('view-home').hidden) {
        r.images++;
        const maint = performance.now();
        const dt = r.tPrec === null ? 0 : maint - r.tPrec;
        r.dtMax = Math.max(r.dtMax, dt);
        r.max = Math.max(r.max, ids.filter((id) => vu(document.getElementById(id))).length);
        const y = document.querySelector('.tiles').getBoundingClientRect().top + window.scrollY;
        if (r.y0 === null) r.y0 = y;
        r.ecart = Math.max(r.ecart, Math.abs(y - r.y0));
        if (r.premier === null && r.ecart >= 0.5) r.premier = performance.now() - r.debut;
        if (r.y !== null && Math.abs(y - r.y) >= 0.5) {
          r.pasMax = Math.max(r.pasMax, Math.abs(y - r.y));
          // Le même pas ramené à une image de 1/60 s : la vitesse du glissement, quel que soit le rythme des images.
          r.vitesseMax = Math.max(r.vitesseMax, (Math.abs(y - r.y) * (1000 / 60)) / Math.max(dt, 1000 / 60));
          r.imagesMvt++;
          if (r.mvtDebut === null) r.mvtDebut = r.tPrec;
          r.mvtFin = maint;
        }
        r.tPrec = maint;
        r.y = y;
        r.tMin = Math.min(r.tMin, y);
        r.tMax = Math.max(r.tMax, y);
      }
      requestAnimationFrame(image);
    })();
  }, BADGES);
}
/** Les tuiles n'ont bougé qu'après l'attente, et en glissant (pas de saut). */
// Sous WebKit (Playwright, sans écran), une image peut tarder (jusqu'à 230 ms entre deux, vu en CI) pendant que la carte
// suivante se met en place : le glissement y est jugé à sa vitesse (pas ramené à 1/60 s) et à sa durée (au moins
// 150 ms des 250 ms), au lieu du pas et du nombre d'images. Un saut sans glissement échoue toujours.
function glissement(r, nom) {
  assert.ok(r.images > 5, 'relevé actif');
  const detail = `${nom} ; ${r.imagesMvt} images en mouvement, ${r.images} images, ${Math.round(r.dtMax)} ms au plus entre deux`;
  const pas = banc.WEBKIT ? r.vitesseMax : r.pasMax;
  assert.ok(pas <= PAS_MAX, `tuiles : saut de ${pas.toFixed(1)} px en une image (${detail})`);
  const course = r.tMax - r.tMin;
  if (r.ecart >= 0.5) {
    assert.ok(r.premier >= ATTENTE_MIN_MS, `tuiles parties ${Math.round(r.premier)} ms après le geste, avant le doigt levé (${nom})`);
    if (course > PAS_MAX && !banc.WEBKIT) assert.ok(r.imagesMvt >= 3, `glissement en ${r.imagesMvt} images (${nom})`);
    if (course > PAS_MAX && banc.WEBKIT) assert.ok(r.mvtFin - r.mvtDebut >= 150, `glissement en ${Math.round(r.mvtFin - r.mvtDebut)} ms (${detail})`);
  }
}
const releve = (t) => t.page.evaluate(() => window.__releve);

/** Les cartes visibles, dans l'ordre. */
const visibles = (t) => t.page.evaluate((ids) => ids.filter((id) => document.getElementById(id)
  .checkVisibility({ visibilityProperty: true, checkVisibilityCSS: true })), BADGES);

/** Attend que cette carte soit la première de la liste, avec ce nombre de cartes (« 1 / 3 » : 3 cartes côte à côte ;
 *  null : elle seule). Depuis le 03/12 les cartes dues sont toutes posées, dans une liste qui défile à l'horizontale. */
async function seule(t, id, compte) {
  const nombre = compte ? Number(compte.split('/')[1]) : 1;
  await t.page.locator(`#${id}`).waitFor({ state: 'visible' });
  // Les cartes dues arrivent à leur rythme (famille, membres, abonnement) : la liste se règle en quelques instants.
  const fin = Date.now() + 10_000;
  let vues = await visibles(t);
  while ((vues.length !== nombre || vues[0] !== id) && Date.now() < fin) {
    await t.page.waitForTimeout(100);
    vues = await visibles(t);
  }
  // Dans un navigateur (appli pas installée), « Installer Papote » est une carte de plus, la première (Tanguy, 04/12) :
  // elle compte dans les points ; `id` est alors la première des choses à faire, juste après elle.
  const installer = await t.page.locator('#btn-install').isVisible() ? 1 : 0;
  const total = nombre + installer;
  assert.strictEqual(vues[0], id, `${id} est la première carte (${vues.join(', ')})`);
  assert.strictEqual(vues.length, nombre, `${nombre} carte(s) dans la liste (${vues.join(', ')})`);
  // La première carte est calée à gauche, entière à l'écran.
  const forme = await t.page.evaluate((premiere) => {
    const liste = document.getElementById('badges');
    const cartes = [...liste.querySelectorAll('[data-badge]')].filter((e) => !e.hidden).map((e) => e.getBoundingClientRect());
    const fonds = [...liste.querySelectorAll('[data-badge]')].filter((e) => !e.hidden).map((e) => getComputedStyle(e).backgroundColor);
    return { gauche: cartes[0].left, droite: cartes[0].right, suivante: cartes[1] ? cartes[1].left : null, hauteurs: cartes.map((c) => Math.round(c.height)), fonds, largeur: innerWidth, defile: document.getElementById('badges-liste').scrollLeft, points: ((p) => ({ vus: !p.hidden, nombre: p.children.length, ici: [...p.children].findIndex((e) => e.classList.contains('ici')) }))(document.getElementById('badges-points')), page: document.documentElement.scrollWidth, premiere };
  }, id);
  assert.ok(forme.gauche >= 0 && forme.droite <= forme.largeur, `première carte entière à l'écran (${JSON.stringify(forme)})`);
  assert.strictEqual(forme.defile, 0, 'liste calée sur la première carte');
  assert.ok(forme.page <= forme.largeur, 'la page ne déborde pas sur le côté');
  // Une seule carte à l'écran : la suivante est entièrement hors de l'écran, et il y a un point par carte, le premier allumé.
  if (total > 1) assert.ok(forme.suivante >= forme.largeur, `la carte suivante est hors de l'écran (${JSON.stringify(forme)})`);
  assert.deepStrictEqual(forme.points, total > 1 ? { vus: true, nombre: total, ici: 0 } : { vus: false, nombre: forme.points.nombre, ici: forme.points.ici }, 'points sous la carte');
  assert.strictEqual(new Set(forme.hauteurs).size, 1, `cartes de la même hauteur (${forme.hauteurs})`);
  assert.strictEqual(new Set(forme.fonds).size, 1, `cartes de la même couleur (${forme.fonds})`);
  // « À faire » et le nombre de cartes (« Installer Papote » comprise) dans la pastille rouge, dans la carte (23/12).
  const titre = await t.page.evaluate((id) => {
    const carte = document.getElementById(id);
    const p = carte.querySelector('.af-titre');
    const n = p.querySelector('.badges-nombre');
    const r = p.getBoundingClientRect();
    const c = carte.getBoundingClientRect();
    return { vu: p.checkVisibility(), texte: p.innerText.replace(/\s+/g, ' ').trim(), fond: getComputedStyle(n).backgroundColor, dedans: r.top >= c.top && r.bottom <= c.bottom, hauteur: Math.round(c.height) };
  }, id);
  assert.ok(titre.vu, '« À faire » sur la carte');
  assert.strictEqual(titre.texte, `À faire ${total}`);
  assert.strictEqual(titre.fond, 'rgb(220, 38, 38)', 'pastille rouge');
  assert.ok(titre.dedans, `« À faire » dans la carte (${JSON.stringify(titre)})`);
  // Compacte : une ligne sous « À faire », moitié moins haute que les cartes d'avant (≈ 190 px).
  assert.ok(titre.hauteur <= 120, `carte compacte (${titre.hauteur} px)`);
  // La carte à faire passe avant « Envoyer une photo » (Tanguy 17/11) : au-dessus, jamais en dessous. Jugé une fois
  // la place de la carte ouverte (pendant qu'elle s'ouvre, la carte peut déborder sur la photo).
  await t.page.waitForFunction(() => !document.getElementById('badges').classList.contains('figee'), null, { timeout: 5_000 }).catch(() => {});
  await t.page.waitForTimeout(400);
  const [carte, photo] = await Promise.all([`#${id}`, '#photo-nudge'].map((s) => t.page.locator(s).boundingBox()));
  assert.ok(carte.y + carte.height <= photo.y + 1, `${id} au-dessus de « Envoyer une photo » (${carte.y}+${carte.height} / ${photo.y})`);
}

/** Après un geste qui fait partir une carte : aucune carte, puis la suivante une fois le doigt levé, les tuiles qui glissent. */
async function remplacee(t, id, compte, nom) {
  await seule(t, id, compte);
  await t.page.waitForTimeout(400); // fin du glissement
  const r = await releve(t);
  glissement(r, nom);
}

async function famillePayee(t) {
  const r = await g.familleInstallee(t, { email: 'julie@exemple.fr', prenom: 'Julie' });
  const abo = s.stripe.etat.abonnements.get(r.tab.commande);
  s.stripe.etat.clients.get(abo.customer).moyen = { id: 'pm_carte_test', type: 'card', card: { last4: '4242' } };
  s.avancer(31);
  s.stripe.finirEssai(r.tab.commande);
  await s.calme();
  // Premier prélèvement il y a 15 jours, à l'heure du téléphone : l'encart du prélèvement est dû.
  const maintenant = await t.page.evaluate(() => Date.now());
  await s.db.doc(`families/${r.fid}`).update({ 'paiement.premierLe': s.Timestamp.fromMillis(maintenant - 15 * JOUR) });
  const uid = (await g.liste(`families/${r.fid}/members`)).find((m) => m.email === 'julie@exemple.fr').id;
  return { ...r, uid };
}

// Photo retirée de la fiche, page ouverte (à l'ouverture suivante, la photo de l'inscription gardée par ce téléphone
// y revient d'elle-même : la carte « Ajoutez votre photo » ne se voit que tant que l'app reste ouverte, ou chez un
// proche inscrit avant la photo obligatoire).
const sansPhoto = (fid, uid) => s.db.doc(`families/${fid}/members/${uid}`).update({ face: null });
const avecNumero = (fid, tab) => s.db.doc(`families/${fid}/members/${tab.tabletUid}`).update({ telephone: '06 98 76 54 32' });

/** Les liens intent:// (réglages de l'app Android) demandés par la page. */
function liensAndroid(t) {
  const liste = [];
  t.page.on('request', (r) => { if (r.url().startsWith('intent://')) liste.push(r.url()); });
  return liste;
}

test('App Android : numéro → pause → photo → prélèvement, une carte à la fois ; notifications bloquées : pas de carte, le réglage dans Réglages', async () => {
  const julie = await banc.telephone('Julie');
  const { fid, tab, uid } = await famillePayee(julie);
  await avecNumero(fid, tab);
  const intents = liensAndroid(julie);
  await g.ouvrirParApp(julie, `?natif=${JETON}&notifs=0&pause=1`);
  await g.attendreVue(julie, 'view-home', 30_000);
  await surveiller(julie);

  // 1. Notifications d'Android coupées : plus de carte (Tanguy, 23/12). « Enregistrez le numéro de Mamie » d'abord.
  await seule(julie, 'contact-encart', '1 / 3');
  assert.strictEqual(await julie.page.locator('#notifs-nudge, #push-nudge').count(), 0, 'aucune carte des notifications');
  await capture(julie, '1-numero');
  // On glisse vers la carte suivante : la liste s'arrête sur elle, entière à l'écran, et le 2e point s'allume.
  await julie.page.evaluate(() => { const l = document.getElementById('badges-liste'); l.scrollTo({ left: l.clientWidth - 20 }); });
  await julie.page.waitForFunction(() => [...document.getElementById('badges-points').children].findIndex((e) => e.classList.contains('ici')) === 1);
  await julie.page.waitForTimeout(400);
  const deuxieme = await julie.page.evaluate((ids) => {
    const vues = ids.map((id) => document.getElementById(id)).filter((e) => !e.hidden);
    const r = vues[1].getBoundingClientRect();
    return { id: vues[1].id, gauche: Math.round(r.left), droite: Math.round(r.right), largeur: innerWidth, premiere: Math.round(vues[0].getBoundingClientRect().right) };
  }, BADGES);
  assert.strictEqual(deuxieme.id, 'pause-nudge');
  assert.ok(deuxieme.gauche >= 0 && deuxieme.droite <= deuxieme.largeur && deuxieme.premiere <= 0, `2e carte seule à l'écran (${JSON.stringify(deuxieme)})`);
  await capture(julie, '1b-suivante');
  await julie.page.evaluate(() => document.getElementById('badges-liste').scrollTo({ left: 0 }));
  await julie.page.waitForFunction(() => document.getElementById('badges-liste').scrollLeft === 0);
  await julie.page.waitForTimeout(700); // au-delà de la pause qui suit un geste

  // Réglages > Ce téléphone : la ligne des notifications ouvre leur réglage d'Android, une seule fois au double appui.
  await g.ouvrirProfil(julie);
  await julie.page.locator('#phone-push-text').evaluate((el) => el.scrollIntoView({ block: 'center' }));
  assert.match(await julie.page.locator('#phone-push-text').innerText(), /Touchez ici pour les autoriser/);
  await g.doubleAppui(julie, '#phone-push-text');
  await julie.page.waitForTimeout(500);
  assert.strictEqual(intents.filter((u) => u.startsWith('intent://notifications')).length, 1, 'un seul réglage ouvert');
  await g.retourAccueil(julie);

  // 2. « C'est déjà fait » en double appui : la carte part, le 2e appui ne touche pas la carte suivante.
  await seule(julie, 'contact-encart', '1 / 3');
  await g.ouvrirCarte(julie, '#contact-encart');
  await surveiller(julie);
  await g.doubleAppui(julie, g.boutonFenetre('C\'est déjà fait'));
  await g.toast(julie, 'C\'est noté.');
  await remplacee(julie, 'pause-nudge', '1 / 2', 'numéro → pause');
  assert.strictEqual(intents.filter((u) => u.startsWith('intent://sans-pause')).length, 0, 'le 2e appui n\'a pas touché la pause');

  // 3. « Ne manquer aucun appel de Mamie » (Android peut mettre Papote en pause) : double appui, un seul réglage, la carte part tout de suite.
  // La photo de Julie retirée de sa fiche : « Ajoutez votre photo » prend son rang, derrière.
  await sansPhoto(fid, uid);
  await seule(julie, 'pause-nudge', '1 / 3');
  await surveiller(julie);
  await g.doubleAppui(julie, '#pause-nudge');
  assert.deepStrictEqual(await visibles(julie), [], 'partie tout de suite, la suivante attend le doigt levé');
  await remplacee(julie, 'face-nudge', '1 / 2', 'pause → photo');
  assert.strictEqual(intents.filter((u) => u.startsWith('intent://sans-pause')).length, 1, 'un seul réglage ouvert');
  assert.strictEqual(await g.vue(julie), 'view-home', 'le 2e appui n\'a pas ouvert la photo de profil');

  // 4. « Ajoutez votre photo » (29/12) : double appui, sa fenêtre s'ouvre, rien d'autre. « Plus tard » la laisse due ;
  // « Choisir ma photo » ouvre le Profil et sa fenêtre « Photo et prénom », avec Appareil photo et Galerie.
  let fichiers = 0;
  julie.page.on('filechooser', () => { fichiers++; });
  await g.doubleAppui(julie, '#face-nudge');
  await julie.page.waitForTimeout(500);
  assert.strictEqual(await g.vue(julie), 'view-home', 'le 2e appui n\'a rien choisi dans la fenêtre');
  assert.strictEqual(await g.fenetresOuvertes(julie), 1);
  assert.match(await g.texteFenetre(julie), /Ajoutez votre photo[\s\S]*vous reconnaîtra tout de suite/);
  await g.repondre(julie, 'Plus tard');
  await seule(julie, 'face-nudge', '1 / 2');
  await g.ouvrirCarte(julie, '#face-nudge');
  await g.repondre(julie, 'Choisir ma photo');
  await g.attendreVue(julie, 'view-profile');
  await julie.page.locator('[data-reglage="my-name-card"] #face-galerie').waitFor({ state: 'visible' });
  await julie.page.waitForTimeout(500);
  assert.strictEqual(fichiers, 0, 'aucun choix de fichier sans le demander');
  assert.strictEqual(await g.fenetresOuvertes(julie), 1, 'une seule fenêtre');
  await julie.page.setInputFiles('#in-face-gallery', await g.photo({ texte: 'Julie' }));
  await julie.page.locator('#face-img').waitFor({ state: 'visible' });
  // Écrite au toucher de « Enregistrer » (Tanguy, 14/12).
  await julie.page.click('[data-reglage="my-name-card"] button[type=submit]');
  await g.toast(julie, 'Photo enregistrée');
  await g.retourAccueil(julie);

  // 5. Le prélèvement, seul, sans points ; « Plus tard » en double appui : plus rien, un seul effet.
  await seule(julie, 'sepa-encart', null);
  await g.ouvrirCarte(julie, '#sepa-encart');
  await surveiller(julie);
  await g.doubleAppui(julie, g.boutonFenetre('Plus tard'));
  await g.toast(julie, 'reproposerons');
  await julie.page.waitForTimeout(1500);
  assert.deepStrictEqual(await visibles(julie), []);
  assert.strictEqual(g.nbAppels('passerAuSepa'), 0, 'le 2e appui n\'a pas touché « Passer au prélèvement »');
  // Plus rien de dû : la place se referme en glissant, rien ne reste réservé, « À faire » part avec.
  await julie.page.waitForFunction(() => document.getElementById('badges').offsetHeight === 0);
  assert.strictEqual(await julie.page.locator('#badges-liste .af-titre').filter({ visible: true }).count(), 0, 'plus de « À faire »');
  const fin = await releve(julie);
  assert.strictEqual(fin.max, 1);
  glissement(fin, 'prélèvement → rien');
  // 47 px depuis le 25/12 (53 avant) : l'espace sous la carte est passé de 16 à 12 px.
  assert.ok(fin.tMax - fin.tMin > 40, 'les tuiles sont remontées');
  await capture(julie, '6-plus-rien');
});

test('Navigateur : notifications pas encore demandées, pas de carte ni d\'essai tout seul ; numéro → prélèvement ; double appui = un seul effet', async () => {
  const julie = await banc.telephone('Julie');
  // Navigateur où les notifications sont possibles mais pas encore demandées (le banc les coupe d'habitude).
  await julie.context.route('https://www.gstatic.com/firebasejs/12.19.0/firebase-messaging.js', (route) => route.fulfill({
    status: 200,
    headers: { 'content-type': 'text/javascript; charset=utf-8', 'access-control-allow-origin': '*' },
    body: `export async function isSupported() { return true; }
      export function getMessaging() { return {}; }
      export async function getToken() { return 'jeton-web-badges-${'w'.repeat(40)}'; }`,
  }));
  await julie.context.addInitScript(() => {
    window.__demandes = 0;
    class Notif {
      static get permission() { return localStorage.getItem('test.permission') || 'default'; }
      static async requestPermission() {
        window.__demandes++;
        await new Promise((ok) => setTimeout(ok, 300)); // la question du téléphone
        localStorage.setItem('test.permission', 'granted');
        return 'granted';
      }
    }
    window.Notification = Notif;
  });
  const { fid, tab } = await famillePayee(julie);
  await avecNumero(fid, tab);
  await julie.page.reload();
  await g.attendreVue(julie, 'view-home', 30_000);
  await surveiller(julie);

  // Notifications jamais demandées : rien sur l'accueil à leur sujet (Tanguy, 23/12), aucune question posée.
  await seule(julie, 'contact-encart', '1 / 2');
  await capture(julie, '2-navigateur');
  await julie.page.waitForTimeout(1500);
  assert.strictEqual(await julie.page.evaluate(() => window.__demandes), 0, 'aucune demande sans toucher');
  assert.strictEqual(g.nbAppels('essaiSonnerie'), 0, 'aucun essai de sonnerie envoyé tout seul');

  // « Enregistrer le numéro » en double appui : une seule fiche contact.
  let fiches = 0;
  julie.page.on('download', () => { fiches++; });
  await g.ouvrirCarte(julie, '#contact-encart');
  await surveiller(julie);
  await g.doubleAppui(julie, g.boutonFenetre('Enregistrer'));
  assert.ok(await julie.page.locator(g.boutonFenetre('Un instant…')).isVisible(), 'réaction visible tout de suite');
  if (!banc.WEBKIT) {
    // Android : pas de fenêtre en plus du téléchargement, la fenêtre se referme et la marche à suivre est sur la
    // carte (05/12) ; la carte reste le temps de la lire, « C'est déjà fait » la range.
    await julie.page.locator('#contact-suite').waitFor({ state: 'visible' });
    await julie.page.locator('.dialog-back').first().waitFor({ state: 'detached' });
    await julie.page.waitForTimeout(1600);
    await g.ouvrirCarte(julie, '#contact-encart');
    await surveiller(julie);
    await g.repondre(julie, 'C\'est déjà fait');
  }
  await remplacee(julie, 'sepa-encart', null, 'numéro → prélèvement');
  assert.strictEqual(fiches, 1, 'une seule fiche contact');

  // Réglages > Ce téléphone : la ligne des notifications pose la question (une seule fois au double appui).
  await g.ouvrirProfil(julie);
  await julie.page.locator('#phone-push-text').evaluate((el) => el.scrollIntoView({ block: 'center' }));
  await g.doubleAppui(julie, '#phone-push-text');
  await g.toast(julie, 'Notifications activées');
  assert.strictEqual(await julie.page.evaluate(() => window.__demandes), 1, 'une seule demande');
  await g.retourAccueil(julie);
  await seule(julie, 'sepa-encart', null);

  // « Passer au prélèvement » en double appui : une seule page Stripe.
  await g.ouvrirCarte(julie, '#sepa-encart');
  const [requete] = await Promise.all([
    julie.page.waitForRequest((r) => r.url().startsWith('https://checkout.stripe.test/')),
    g.doubleAppui(julie, g.boutonFenetre('Passer au prélèvement')),
  ]);
  assert.ok(requete);
  assert.strictEqual(g.nbAppels('passerAuSepa'), 1);
});

test('Rien de dû : aucune carte ; une plus importante qui arrive sous le doigt attend qu\'il soit levé', async () => {
  const julie = await banc.telephone('Julie');
  const { fid, tab } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie', numeroTablette: false }); // SIM sans numéro noté (23/12)
  const uid = (await g.liste(`families/${fid}/members`)).find((m) => m.email === 'julie@exemple.fr').id;
  await julie.page.reload();
  await g.attendreVue(julie, 'view-home', 30_000);
  await julie.page.waitForTimeout(1500);
  assert.deepStrictEqual(await visibles(julie), [], 'photo, pas de numéro, pas de prélèvement à proposer : rien');
  // Rien à faire, dans un navigateur : « Installer Papote » seule, sans points.
  assert.deepStrictEqual(await julie.page.evaluate(() => [...document.querySelectorAll('#badges-liste > [data-badge]')].filter((e) => !e.hidden).map((e) => e.id)), ['btn-install'], '« Installer Papote » seule');
  assert.strictEqual(await julie.page.locator('#badges-points').isVisible(), false, 'une seule carte : pas de points');

  // La photo retirée : « Ajoutez votre photo », seule, sans compteur.
  await sansPhoto(fid, uid);
  await seule(julie, 'face-nudge', null);
  await julie.page.waitForTimeout(400); // la place a fini de s'ouvrir

  // Le doigt posé sur la carte, la tablette reçoit son numéro (plus important) : rien ne change sous le doigt.
  await surveiller(julie);
  const { x, y } = await g.centre(julie, '#face-nudge');
  const doigt = await g.doigt(julie);
  await doigt.poser(x, y);
  await avecNumero(fid, tab);
  await julie.page.waitForTimeout(1500);
  assert.deepStrictEqual(await visibles(julie), ['face-nudge'], 'toujours la même carte sous le doigt');
  const pendant = await releve(julie);
  assert.ok(pendant.images > 5 && pendant.tMax - pendant.tMin < 0.5, `tuiles immobiles sous le doigt : ${pendant.tMin} → ${pendant.tMax}`);
  await surveiller(julie);
  // Le doigt glisse et se lève sans toucher (pas de clic) : le numéro prend la place, les tuiles glissent ensuite.
  await doigt.annuler();
  await remplacee(julie, 'contact-encart', '1 / 2', 'photo → numéro (plus important)');
  assert.strictEqual(await g.vue(julie), 'view-home');
});

test('Proche qui n\'est pas responsable : jamais le prélèvement ; la responsable l\'a après le numéro', async () => {
  const julie = await banc.telephone('Julie');
  const { fid, tab } = await famillePayee(julie);
  const paul = await banc.telephone('Paul');
  await g.rejoindre(julie, fid, paul, { email: 'paul@exemple.fr', prenom: 'Paul' });
  await avecNumero(fid, tab);
  for (const t of [julie, paul]) {
    await t.page.reload();
    await g.attendreVue(t, 'view-home', 30_000);
  }
  await seule(julie, 'contact-encart', '1 / 2');
  await seule(paul, 'contact-encart', null);
  await g.ouvrirCarte(paul, '#contact-encart');
  await g.doubleAppui(paul, g.boutonFenetre('C\'est déjà fait'));
  await g.toast(paul, 'C\'est noté.');
  await paul.page.waitForTimeout(1500);
  assert.deepStrictEqual(await visibles(paul), [], 'pas de prélèvement pour Paul');
  await g.ouvrirCarte(julie, '#contact-encart');
  await g.doubleAppui(julie, g.boutonFenetre('C\'est déjà fait'));
  await seule(julie, 'sepa-encart', null);
});

// Réglages > Ce téléphone (Tanguy 17/11 : « Notifications » et « Ne manquer aucun appel » semblaient cliquables mais ne faisaient
// rien une fois allumés) : chaque toucher a un effet visible, double appui compris.
test('Réglages > Ce téléphone : chaque toucher sur Notifications et « Ne manquer aucun appel » a un effet visible', async () => {
  const julie = await banc.telephone('Julie');
  const { fid, tab } = await famillePayee(julie);
  await avecNumero(fid, tab);

  // Navigateur sans notifications possibles (le banc les coupe) : l'interrupteur grisé dit pourquoi au toucher.
  await julie.page.reload();
  await g.attendreVue(julie, 'view-home', 30_000);
  await g.ouvrirProfil(julie); // « Ce téléphone » est dans Réglages, « Mon profil » (20/11)
  // (au doigt sur le texte de la ligne : Playwright refuse de cliquer une ligne dont l'interrupteur est grisé)
  // « Besoin d'aide ? » et « La tablette / Mon profil » en haut de Réglages (20/11) : sur un iPhone SE, la ligne est
  // sous le bas de l'écran ; on la fait venir comme le ferait le doigt, avant de la toucher à ses coordonnées.
  await julie.page.locator('#phone-push-text').evaluate((el) => el.scrollIntoView({ block: 'center' })); // au milieu : jamais sous la barre du bas
  const ligne = await julie.page.locator('#phone-push-text').boundingBox();
  await julie.page.touchscreen.tap(ligne.x + 20, ligne.y + ligne.height / 2);
  // Notifications non autorisées (le banc les refuse) : le toucher ouvre la marche à suivre de ce navigateur
  // (Fable, 03/12 : avant, un simple toast « dans les réglages du téléphone »).
  // Safari sur iPhone, hors de l'appli installée : pas de notifications possibles, la ligne le dit au toucher (toast).
  const texte = await julie.page.locator('#phone-push-text').innerText();
  if (/^Non autorisées/.test(texte)) {
    const etapes = await g.texteFenetre(julie);
    assert.match(etapes, /Activez les\s+notifications/);
    assert.match(etapes, /Fermez Papote, puis rouvrez-la/);
    assert.doesNotMatch(etapes, /refus/i);
    await g.repondre(julie, 'Compris');
  } else {
    assert.ok(banc.WEBKIT, `Chromium : notifications non autorisées attendues (texte : ${texte})`);
    await g.toast(julie, texte);
  }
  assert.strictEqual(await julie.page.locator('#phone-pause').isVisible(), false, 'pas d\'arrière-plan hors de l\'app Android');

  // App Android, notifications permises et pas de pause : les deux allumés ; les toucher le dit, sans rien éteindre.
  const intents = liensAndroid(julie);
  await g.ouvrirParApp(julie, `?natif=${JETON}&pause=0`);
  await g.attendreVue(julie, 'view-home', 30_000);
  await g.ouvrirProfil(julie);
  await julie.page.locator('#phone-pause').waitFor({ state: 'visible' });
  assert.strictEqual(await julie.page.locator('#phone-push').isChecked(), true);
  assert.strictEqual(await julie.page.locator('#phone-pause-toggle').isChecked(), true);
  await g.doubleAppui(julie, '#phone-push');
  await g.toast(julie, 'Pour couper les notifications');
  assert.strictEqual(await julie.page.locator('#phone-push').isChecked(), true, 'toujours allumé');
  await julie.page.waitForTimeout(2800); // le toast précédent s'en va
  await g.doubleAppui(julie, '#phone-pause-toggle');
  await g.toast(julie, 'votre téléphone sonne à chaque appel');
  assert.strictEqual(await julie.page.locator('#phone-pause-toggle').isChecked(), true, 'toujours allumé');
  assert.strictEqual(intents.length, 0, 'aucun réglage d\'Android ouvert');

  // Android peut encore la mettre en pause : le toucher ouvre son réglage, une seule fois au double appui.
  await g.ouvrirParApp(julie, `?natif=${JETON}&pause=1`);
  await g.attendreVue(julie, 'view-home', 30_000);
  await g.ouvrirProfil(julie);
  await julie.page.locator('#phone-pause').waitFor({ state: 'visible' });
  assert.strictEqual(await julie.page.locator('#phone-pause-toggle').isChecked(), false);
  await g.doubleAppui(julie, '#phone-pause-toggle');
  await julie.page.waitForTimeout(800);
  assert.strictEqual(intents.filter((u) => u.startsWith('intent://sans-pause?depuis=reglages')).length, 1, 'un seul réglage ouvert');
});

test('Ordinateur (Tanguy, 22/12) : la carte suivante vient avec la flèche, les points ou en tirant à la souris, sans ouvrir la carte ; le clic simple l\'ouvre toujours', async () => {
  const julie = await banc.telephone('Julie', { largeur: 1280, hauteur: 800, ordinateur: true });
  const { fid, tab } = await famillePayee(julie);
  await avecNumero(fid, tab);
  await g.attendreVue(julie, 'view-home', 30_000);
  const p = julie.page;
  const total = () => p.evaluate(() => document.getElementById('badges-points').children.length);
  await p.waitForFunction(() => document.getElementById('badges-points').children.length >= 2);
  await p.waitForTimeout(1500); // les cartes arrivent à leur rythme
  const n = await total();
  const ici = (i) => p.waitForFunction((k) => {
    const l = document.getElementById('badges-liste');
    return [...document.getElementById('badges-points').children].findIndex((e) => e.classList.contains('ici')) === k
      && Math.abs(l.scrollLeft - k * (l.clientWidth - 20)) < 2 && !l.classList.contains('tiree');
  }, i, { timeout: 5000 });
  const calme = async (quoi) => assert.strictEqual(await p.locator('.sheet:not([hidden]), dialog[open]').count(), 0, `${quoi} : rien ne s'ouvre`);
  await ici(0);
  await p.locator('#badges-suiv').click();
  await ici(1);
  await p.locator('#badges-prec').click();
  await ici(0);
  await p.locator('#badges-prec').click();
  await ici(n - 1); // après la première, la dernière : une flèche fait toujours quelque chose
  await p.locator('#badges-points span').nth(0).click();
  await ici(0);
  await calme('flèches et points');
  const b = await p.locator('#badges-liste').boundingBox();
  const y = b.y + 40;
  const tirer = async (de, a) => { await p.mouse.move(b.x + de, y); await p.mouse.down(); await p.mouse.move(b.x + a, y, { steps: 8 }); await p.mouse.up(); };
  await tirer(400, 200);
  await ici(1);
  await calme('carte tirée');
  await tirer(400, 380); // trop court : la carte revient à sa place
  await ici(1);
  await tirer(200, 400);
  await ici(0);
  await calme('carte tirée dans l\'autre sens');
  assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'la page ne déborde pas');
  // Un clic simple agit encore : « Enregistrez son numéro » ouvre sa petite fenêtre.
  const rang = await p.evaluate(() => [...document.querySelectorAll('#badges-liste > [data-badge]')].filter((e) => !e.hidden).findIndex((e) => e.id === 'contact-encart'));
  assert.ok(rang >= 0, 'carte « Enregistrez son numéro »');
  await p.locator('#badges-points span').nth(rang).click();
  await ici(rang);
  await p.locator('#contact-encart').click();
  await g.texteFenetre(julie);
});

test('Téléphone (Tanguy, 24/12) : les flèches passent d\'une carte à l\'autre, deux touchers rapides avancent de deux, le doigt glisse toujours et rien ne déborde à 320 px', async () => {
  const julie = await banc.telephone('Julie', { largeur: 320, hauteur: 568 });
  const { fid, tab } = await famillePayee(julie);
  await avecNumero(fid, tab);
  await g.attendreVue(julie, 'view-home', 30_000);
  const p = julie.page;
  await p.waitForFunction(() => document.getElementById('badges-points').children.length >= 2);
  await p.waitForTimeout(1500); // les cartes arrivent à leur rythme
  const n = await p.evaluate(() => document.getElementById('badges-points').children.length);
  const ici = (i) => p.waitForFunction((k) => {
    const l = document.getElementById('badges-liste');
    return [...document.getElementById('badges-points').children].findIndex((e) => e.classList.contains('ici')) === k
      && Math.abs(l.scrollLeft - k * (l.clientWidth - 20)) < 2;
  }, i, { timeout: 5000 });
  await ici(0);
  await p.locator('#badges-suiv').tap();
  await ici(1);
  await p.locator('#badges-prec').tap();
  await ici(0);
  await p.waitForTimeout(700);
  await p.evaluate(() => { const s = document.getElementById('badges-suiv'); s.click(); s.click(); });
  await ici(2 % n);
  await p.waitForTimeout(700);
  assert.strictEqual(await p.locator('.sheet:not([hidden]), dialog[open]').count(), 0, 'les flèches n\'ouvrent rien');
  const m = await p.evaluate(() => {
    const r = (id) => document.getElementById(id).getBoundingClientRect();
    const carte = [...document.querySelectorAll('#badges-liste > [data-badge]')].find((e) => !e.hidden).getBoundingClientRect();
    const s = getComputedStyle(document.getElementById('badges-suiv'), '::after');
    return { bas: carte.bottom, haut: r('badges-suiv').top, zone: parseFloat(s.width), deborde: document.documentElement.scrollWidth > innerWidth, glisse: getComputedStyle(document.getElementById('badges-liste')).scrollSnapType };
  });
  assert.ok(m.haut >= m.bas, 'les flèches sont sous la carte, jamais dessus');
  assert.ok(m.zone >= 44, `zone de toucher de 44 px (${m.zone})`);
  assert.ok(!m.deborde, 'la page ne déborde pas');
  assert.match(m.glisse, /^x/, 'la liste glisse toujours au doigt');
});
