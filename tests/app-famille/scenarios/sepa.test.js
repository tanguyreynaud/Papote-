// Encart doré « Passer au prélèvement » (Tanguy, 10/11) : responsables d'une famille qui paie par carte, 15 jours après
// le premier prélèvement mensuel. « Plus tard » (7 jours), double appui, appui long, serveur en panne ou muet, retour de
// la page Stripe, autres proches, famille déjà en SEPA ou en retard de paiement, petite hauteur et thème sombre.

const test = require('node:test');
const assert = require('node:assert');
const banc = require('../banc');
const g = require('../gestes');

const { s } = banc;

banc.brancher();

const famille = (fid) => g.lire(`families/${fid}`);
const encart = (t) => t.page.locator('#sepa-encart');
// Carte compacte (Tanguy, 23/12) : son toucher ouvre une petite fenêtre avec les deux boutons d'avant.
const ouvrir = (t) => g.ouvrirCarte(t, '#sepa-encart');
const OUI = '.dialog-back:not(.closing) .dialog button.primary'; // « Passer au prélèvement »
const TARD = '.dialog-back:not(.closing) .dialog button.link'; // « Plus tard »

// Famille installée, payée par carte (ou SEPA), premier mois prélevé : { fid, tab }.
async function famillePayee(t, { carte = true } = {}) {
  const r = await g.familleInstallee(t, { email: 'julie@exemple.fr', prenom: 'Julie' });
  const abo = s.stripe.etat.abonnements.get(r.tab.commande);
  if (carte) s.stripe.etat.clients.get(abo.customer).moyen = { id: 'pm_carte_test', type: 'card', card: { last4: '4242' } };
  s.avancer(31);
  s.stripe.finirEssai(r.tab.commande);
  await s.calme();
  assert.strictEqual((await famille(r.fid)).paiement.moyen, carte ? 'carte' : 'sepa');
  return r;
}

// Le navigateur garde l'heure vraie (l'horloge simulée n'avance que côté serveur) : le premier prélèvement est
// placé « il y a N jours » à l'heure du téléphone.
const JOUR = 24 * 3600 * 1000;
async function premierIlYa(t, fid, jours) {
  const maintenant = await t.page.evaluate(() => Date.now());
  await s.db.doc(`families/${fid}`).update({ 'paiement.premierLe': s.Timestamp.fromMillis(maintenant - jours * JOUR) });
}

async function recharger(t) {
  await t.page.reload();
  await g.attendreVue(t, 'view-home');
}

test('Payé par carte : rien avant 15 jours, puis l\'encart doré ; « Plus tard » le cache 7 jours, même après rechargement', async () => {
  const julie = await banc.telephone('Julie');
  const { fid } = await famillePayee(julie);
  await recharger(julie);
  assert.strictEqual(await encart(julie).isVisible(), false, 'pas le jour du premier prélèvement');
  await premierIlYa(julie, fid, 14);
  await recharger(julie);
  assert.strictEqual(await encart(julie).isVisible(), false, 'pas avant 15 jours');

  await premierIlYa(julie, fid, 15);
  await recharger(julie);
  await encart(julie).waitFor({ state: 'visible' });
  assert.match(await encart(julie).innerText(), /Passer au prélèvement[\s\S]*Plus jamais de souci de carte/);
  await ouvrir(julie);
  assert.match(await g.texteFenetre(julie), /Plus jamais de souci de carte[\s\S]*plus de carte à mettre à jour[\s\S]*Même montant, même date/);
  // « Plus tard » est un simple lien sous le bouton (fenêtre illustrée, 29/12), aussi large et facile à toucher. La carte a la couleur des autres choses à faire de l'accueil (Tanguy, 03/12 : toutes
  // de la même couleur ; avant, celle-ci était dorée).
  const [oui, tard] = await Promise.all([OUI, TARD].map((sel) => julie.page.locator(sel).boundingBox()));
  assert.ok(tard.height >= 44, `« Plus tard » facile à toucher : ${tard.height}`);
  assert.strictEqual(Math.round(oui.width), Math.round(tard.width), 'boutons de même largeur');
  const fonds = await julie.page.evaluate(() => ['sepa-encart', 'face-nudge'].map((id) => getComputedStyle(document.getElementById(id)).backgroundColor));
  assert.strictEqual(fonds[0], fonds[1], 'même fond que les autres cartes');

  await g.repondre(julie, 'Plus tard');
  await g.toast(julie, 'reproposerons');
  assert.strictEqual(await encart(julie).isVisible(), false);
  await recharger(julie);
  assert.strictEqual(await encart(julie).isVisible(), false, 'toujours caché après rechargement');
  // 7 jours plus tard (à l'heure du téléphone) : l'encart revient.
  await julie.page.evaluate((f) => {
    const v = JSON.parse(localStorage.getItem('papote.sepaPlusTard'));
    if (!(v[f] > Date.now() + 6.9 * 24 * 3600e3)) throw new Error(`masqué jusqu'à ${v[f]}`);
    v[f] = Date.now() - 1;
    localStorage.setItem('papote.sepaPlusTard', JSON.stringify(v));
  }, fid);
  await recharger(julie);
  await encart(julie).waitFor({ state: 'visible' });
  assert.strictEqual(g.nbAppels('passerAuSepa'), 0);
});

test('« Passer au prélèvement » : double appui et appui long, une seule page Stripe ; au retour, merci et plus d\'encart', async () => {
  const julie = await banc.telephone('Julie');
  const { fid } = await famillePayee(julie);
  await premierIlYa(julie, fid, 15);
  await recharger(julie);
  await encart(julie).waitFor({ state: 'visible' });

  // Appui long : au plus une page.
  await ouvrir(julie);
  let apresAppuiLong = 1;
  if (banc.nonCouvert('webkit', 'appui long : le WebKit de Playwright n\'a pas de vrai doigt (pas de CDP) ; le doigt simulé (pointer/touch) n\'engendre aucun clic, donc « au plus une page » est vérifié mais pas « la page s\'ouvre »')) {
    await g.appuiLong(julie, OUI);
    await julie.page.waitForTimeout(1500);
    apresAppuiLong = g.nbAppels('passerAuSepa');
    assert.ok(apresAppuiLong <= 1, 'au plus une page après un appui long');
  } else {
    const [r1] = await Promise.all([
      julie.page.waitForRequest((r) => r.url().startsWith('https://checkout.stripe.test/')),
      g.appuiLong(julie, OUI),
    ]);
    assert.ok(r1);
    assert.strictEqual(g.nbAppels('passerAuSepa'), 1);
  }
  await julie.page.goto(banc.origine);
  await g.attendreVue(julie, 'view-home');

  // Double appui : une seule page demandée, la roue tourne en attendant.
  await ouvrir(julie);
  const [requete] = await Promise.all([
    julie.page.waitForRequest((r) => r.url().startsWith('https://checkout.stripe.test/')),
    g.doubleAppui(julie, OUI),
  ]);
  assert.strictEqual(g.nbAppels('passerAuSepa'), apresAppuiLong + 1, 'un appel pour l\'appui long, un pour le double appui');
  const session = requete.url().split('/').pop();

  // Julie signe le mandat sur la page Stripe, puis revient dans l'app.
  s.stripe.signerMandatSepa(session);
  await s.calme();
  assert.strictEqual((await famille(fid)).paiement.moyen, 'sepa');
  await julie.page.goto(`${banc.origine}/?sepa=ok`);
  assert.match(await g.texteFenetre(julie), /prochains mois seront prélevés sur votre compte/);
  await g.repondre(julie, 'OK');
  await g.attendreVue(julie, 'view-home');
  assert.strictEqual(await encart(julie).isVisible(), false);
  assert.doesNotMatch(julie.page.url(), /sepa=ok/, 'rien de rejoué au rechargement');
  await recharger(julie);
  assert.strictEqual(await encart(julie).isVisible(), false);
});

test('Serveur en panne puis muet : un message clair dans l\'encart, le bouton revient, un appel par appui', async () => {
  const julie = await banc.telephone('Julie');
  const { fid } = await famillePayee(julie);
  await premierIlYa(julie, fid, 15);
  await recharger(julie);
  await encart(julie).waitFor({ state: 'visible' });

  banc.pannes.set('passerAuSepa', { status: 'UNAVAILABLE' });
  await ouvrir(julie);
  await julie.page.click(OUI);
  const erreur = julie.page.locator('.dialog-back:not(.closing) .dialog .error');
  await erreur.filter({ hasText: /Réessayez/ }).waitFor();
  assert.strictEqual(g.nbAppels('passerAuSepa'), 1);
  banc.pannes.delete('passerAuSepa');

  const muet = await g.serveurMuet(julie, 'passerAuSepa');
  await julie.page.click(OUI);
  await g.attendreRetourVisible(julie, OUI);
  assert.strictEqual(await erreur.isVisible(), false, 'l\'ancienne erreur s\'efface');
  await julie.page.click(OUI, { force: true }).catch(() => {});
  const [requete] = await Promise.all([
    julie.page.waitForRequest((r) => r.url().startsWith('https://checkout.stripe.test/')),
    muet.lacher(),
  ]);
  assert.ok(requete);
  assert.strictEqual(g.nbAppels('passerAuSepa'), 2, 'le 2e appui pendant l\'attente n\'appelle rien');
  banc.tolerer(julie, /503|Service Unavailable|UNAVAILABLE/);
});

test('Autres proches, famille en SEPA, retard de paiement : jamais d\'encart ; petite hauteur et thème sombre lisibles', async () => {
  const julie = await banc.telephone('Julie');
  const { fid } = await famillePayee(julie);
  const paul = await banc.telephone('Paul');
  await g.rejoindre(julie, fid, paul, { email: 'paul@exemple.fr', prenom: 'Paul' });
  await premierIlYa(julie, fid, 15);
  await recharger(julie);
  await recharger(paul);
  await encart(julie).waitFor({ state: 'visible' });
  assert.strictEqual(await encart(paul).isVisible(), false, 'seulement les responsables');

  // Clavier ouvert (petite hauteur) : la carte reste dans la largeur de l'écran.
  await g.clavier(julie, true);
  // Dans un navigateur, « Installer Papote » est la première carte (04/12) : on glisse jusqu'à celle du prélèvement.
  await julie.page.evaluate(() => { const l = document.getElementById('badges-liste'); l.scrollTo({ left: l.scrollWidth, behavior: 'instant' }); });
  await julie.page.waitForTimeout(300);
  const box = await julie.page.locator('#sepa-encart').boundingBox();
  assert.ok(box.x + box.width <= julie.largeur, 'pas de débordement à droite');
  await g.clavier(julie, false);

  // Thème sombre : la phrase de la carte sur son fond bleuté sombre, contraste AA (≥ 4,5).
  await julie.page.emulateMedia({ colorScheme: 'dark' });
  const contraste = await julie.page.evaluate(() => {
    const lum = (c) => {
      // « color(srgb 0.1 0.2 0.3) » (fond mêlé par color-mix) ou « rgb(25, 51, 76) ».
      const echelle = c.startsWith('color(') ? 1 : 255;
      const v = c.match(/\d*\.?\d+/g).slice(0, 3).map(Number).map((x) => { const y = x / echelle; return y <= 0.03928 ? y / 12.92 : ((y + 0.055) / 1.055) ** 2.4; });
      return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2];
    };
    const st = getComputedStyle(document.querySelector('#sepa-encart .af-texte .small'));
    const fond = getComputedStyle(document.getElementById('sepa-encart')).backgroundColor;
    const [a, b] = [lum(st.color), lum(fond)].sort((x, y) => y - x);
    return (a + 0.05) / (b + 0.05);
  });
  assert.ok(contraste >= 4.5, `contraste ${contraste}`);
  await julie.page.emulateMedia({ colorScheme: 'light' });

  // Retard de paiement : l'encart laisse la place au bandeau « Le dernier paiement a échoué ».
  await s.db.doc(`families/${fid}`).update({ 'abonnement.statut': 'impaye', 'abonnement.graceJusqua': s.Timestamp.fromMillis(Date.now() + 7 * s.JOUR) });
  await julie.page.locator('#abo-banner', { hasText: 'Le dernier paiement a échoué' }).waitFor();
  assert.strictEqual(await encart(julie).isVisible(), false);
  await s.db.doc(`families/${fid}`).update({ 'abonnement.statut': 'actif' });
  await encart(julie).waitFor({ state: 'visible' });
  // Passée au SEPA autrement (portail Stripe) : l'encart disparaît dès que le serveur le note.
  await s.db.doc(`families/${fid}`).update({ 'paiement.moyen': 'sepa' });
  await encart(julie).waitFor({ state: 'hidden' });
});

test('Payé en SEPA dès la commande : jamais d\'encart', async () => {
  const julie = await banc.telephone('Julie');
  const { fid } = await famillePayee(julie, { carte: false });
  await premierIlYa(julie, fid, 40);
  await recharger(julie);
  await julie.page.waitForTimeout(500);
  assert.strictEqual(await encart(julie).isVisible(), false);
});

test('Carte refusée puis réglée : proposé tout de suite, même après « Plus tard » ; carte qui expire : prélèvement ou autre carte', async () => {
  const julie = await banc.telephone('Julie');
  const { fid } = await famillePayee(julie);
  const maintenant = await julie.page.evaluate(() => Date.now());
  const ts = (ms) => s.Timestamp.fromMillis(ms);
  const images = process.env.IMAGES;
  const photo = async (nom) => { if (images) { await julie.page.waitForTimeout(600); await julie.page.screenshot({ path: `${images}/${nom}.png` }); } };
  await julie.page.evaluate((f) => localStorage.setItem('papote.sepaPlusTard', JSON.stringify({ [f]: Date.now() + 3 * 24 * 3600e3 })), fid);
  // Refusée : d'abord régler, pas de prélèvement proposé.
  await s.db.doc(`families/${fid}`).update({ 'paiement.refusLe': ts(maintenant - 3600e3), 'abonnement.statut': 'impaye', 'abonnement.graceJusqua': ts(maintenant + 7 * JOUR) });
  await recharger(julie);
  await julie.page.locator('#abo-banner', { hasText: 'Le dernier paiement a échoué' }).waitFor();
  assert.strictEqual(await encart(julie).isVisible(), false, 'on règle d\'abord');
  await photo('1-retard');
  // Réglé : la carte arrive sans recharger, malgré le « Plus tard » d'avant le refus.
  await s.db.doc(`families/${fid}`).update({ 'abonnement.statut': 'actif', 'abonnement.graceJusqua': null });
  await encart(julie).waitFor({ state: 'visible' });
  assert.match(await encart(julie).innerText(), /Passer au prélèvement[\s\S]*Un RIB n'expire pas/);
  await julie.page.evaluate(() => document.getElementById('sepa-encart').scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'instant' }));
  await photo('2-regle-carte');
  await ouvrir(julie);
  assert.match(await g.texteFenetre(julie), /Votre paiement est réglé, merci/);
  await photo('3-regle-fenetre');
  await g.repondre(julie, 'Plus tard');
  assert.strictEqual(await encart(julie).isVisible(), false, '« Plus tard » après le refus : respecté');

  // La carte finit ce mois-ci.
  const d = new Date(maintenant);
  const fin = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1));
  const mois = d.toISOString().slice(0, 7);
  if (fin - maintenant < 30 * JOUR) {
    await julie.page.evaluate(() => localStorage.removeItem('papote.sepaPlusTard'));
    await s.db.doc(`families/${fid}`).update({ 'paiement.carteExpire': mois });
    await recharger(julie);
    await encart(julie).waitFor({ state: 'visible' });
    assert.match(await encart(julie).innerText(), /Votre carte expire[\s\S]*Fin \S+ : à changer/);
    await julie.page.evaluate(() => document.getElementById('sepa-encart').scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'instant' }));
    await photo('4-expire-carte');
    await ouvrir(julie);
    await photo('5-expire-fenetre');
    assert.strictEqual(await julie.page.locator('.dialog .sc-cb strong').innerText(), `Fin ${mois.slice(5)}/${mois.slice(2, 4)}`, 'la date dessinée est celle de sa carte');
    const [r] = await Promise.all([
      julie.page.waitForRequest((x) => /stripe\.test/.test(x.url())),
      g.repondre(julie, 'Changer de carte'),
    ]);
    assert.ok(r);
    assert.strictEqual(g.nbAppels('portailClient'), 1);
    assert.strictEqual(g.nbAppels('passerAuSepa'), 0);
  }
});

// Tanguy, 29/12 : la date dessinée suit la vraie carte de chaque client, jamais une date d'exemple.
test('Carte dessinée : la date de chaque client, aucune si elle manque', async () => {
  const julie = await banc.telephone('Julie');
  await famillePayee(julie);
  const vues = await julie.page.evaluate(async () => {
    const { sceneCarteExpire } = await import(new URL('js/scenes.js', document.baseURI).href);
    return ['2026-12', '2027-03', '', undefined].map((fin) => sceneCarteExpire({ fin }).querySelector('.sc-cb strong')?.textContent ?? null);
  });
  assert.deepStrictEqual(vues, ['Fin 12/26', 'Fin 03/27', null, null]);
});
