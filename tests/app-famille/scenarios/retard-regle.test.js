// Arrêt automatique pour impayé annoncé (Tanguy, 29/12) : « Régler » règle toute la somme en une fois et l'abonnement continue ;
// une fois réglé, « Arrêter l'abonnement » de l'e-mail mène à « Résilier », sans mois de plus avant cette date.
// Fonctions : index.js continuerSiRegle (PAPOTE_FONCTIONS=<dossier functions> tant que main ne l'a pas).

const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');
const banc = require('../banc');
const g = require('../gestes');

const { s } = banc;
const CAPTURES = process.env.PAPOTE_CAPTURES || '';
banc.brancher();

const ouvertes = (id) => [...s.stripe.etat.factures.values()].filter((x) => x.subscription === id && x.status === 'open');
async function relire(t) {
  await t.page.goto(banc.origine);
  await g.attendreVue(t, 'view-home');
}
async function reglages(t, nom) {
  await g.ouvrirProfil(t);
  await t.page.locator('#abo-profil-retard').scrollIntoViewIfNeeded();
  await capture(t, nom);
}
async function capture(t, nom) {
  if (!CAPTURES) return;
  await t.page.waitForTimeout(1900);
  await t.page.screenshot({ path: path.join(CAPTURES, nom) });
}

test('refusé, en pause, arrêt annoncé : « Régler » règle les deux mois en une fois ; l\'e-mail mène à « Résilier », sans dernier mois', async () => {
  const julie = await banc.telephone('Julie');
  const { fid, tab } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  s.avancer(31);
  s.stripe.finirEssai(tab.commande);
  await s.calme();
  s.avancer(30);
  const paul = await banc.telephone('Paul');
  await g.rejoindre(julie, fid, paul, { email: 'paul@exemple.fr', prenom: 'Paul' });
  s.stripe.banqueRefusePrelevement(tab.commande);
  await s.calme();
  const bandeau = julie.page.locator('#abo-banner');
  const bouton = julie.page.locator('#abo-banner-btn');
  await relire(julie);
  await bandeau.locator('.retard-somme', { hasText: /^29,90\s€$/ }).waitFor();
  assert.match(await bandeau.innerText(), /Paiement refusé[\s\S]*À régler avant le \d+(er)? \S+\n[\s\S]*Tout fonctionne encore jusque-là\.[\s\S]*Régler/);
  await bandeau.locator('.cb-croix').waitFor();
  assert.ok(await julie.page.locator('#photo-nudge').isVisible(), 'tout marche encore');
  await relire(paul);
  assert.strictEqual(await paul.page.locator('#abo-banner').isVisible(), false, 'un proche n\'est pas inquiété');
  await capture(julie, 'refuse-accueil.png');
  // Somme pas encore connue (Stripe n'a pas répondu) : la date passe quand même sous le dessin de la carte.
  await julie.page.evaluate(async () => {
    const { dessinerRetard } = await import('/js/retard.js');
    dessinerRetard(document.querySelector('#abo-banner .retard'), { type: 'refuse', avant: '5 janvier' });
  });
  await julie.page.waitForTimeout(1900);
  const [dessin, date] = await Promise.all(['.retard-cb .cb', '.retard-quand'].map((x) => bandeau.locator(x).boundingBox()));
  assert.ok(date.y >= dessin.y + dessin.height, `date ${JSON.stringify(date)}, dessin ${JSON.stringify(dessin)}`);
  await capture(julie, 'refuse-sans-somme.png');
  await reglages(julie, 'refuse-reglages.png');

  const jours = async (de, a, chaque) => {
    for (let j = de; j < a; j += 1) {
      s.avancer(1);
      if (j === 30) { s.stripe.moisEnBrouillon(tab.commande, 'past_due'); await s.calme(); }
      if (!chaque && (j < 6 || (j > 8 && j < 35))) continue;
      for (const x of ['finDeGrace', 'restitutions']) { await s.tache(x); await s.calme(); }
    }
  };
  await jours(0, 9);
  // Le téléphone garde l'heure réelle : les dates simulées sont bien après.
  await relire(julie);
  await bouton.filter({ hasText: /^Régler 29,90\s€$/ }).waitFor();
  assert.match(await bandeau.innerText(), /Papote est en pause\s+Tout revient dès que c'est réglé\./);
  for (const id of ['#photo-nudge', '#tile-call', '#tile-phone', '#btn-invite', '#badges']) assert.strictEqual(await julie.page.locator(id).isVisible(), false, `${id} retiré en pause`);
  assert.ok(await julie.page.locator('#nav-aide').isVisible(), 'la barre du bas reste');
  // Le bouton est entier, au-dessus de la barre du bas.
  const [bas, barre] = await Promise.all([bouton, julie.page.locator('#nav')].map((x) => x.boundingBox()));
  assert.ok(bas.y + bas.height <= barre.y, `bouton ${JSON.stringify(bas)}, barre ${JSON.stringify(barre)}`);
  await capture(julie, 'pause-accueil.png');
  // Petits téléphones : tout tient, le bouton reste entier au-dessus de la barre.
  const taille = julie.page.viewportSize();
  for (const [width, height] of [[360, 640], [320, 568]]) {
    await julie.page.setViewportSize({ width, height });
    const [x, n] = await Promise.all([bouton, julie.page.locator('#nav')].map((e) => e.boundingBox()));
    assert.ok(x.y + x.height <= n.y, `${width} × ${height} : bouton ${JSON.stringify(x)}, barre ${JSON.stringify(n)}`);
    await capture(julie, `pause-${width}.png`);
  }
  await julie.page.setViewportSize(taille);
  await relire(paul);
  await paul.page.locator('#abo-banner', { hasText: /C'est Julie qui peut régler/ }).waitFor();
  assert.doesNotMatch(await paul.page.locator('#abo-banner').innerText(), /€/, 'pas de somme pour un proche');
  assert.strictEqual(await paul.page.locator('#abo-banner-btn').isVisible(), false);
  await capture(paul, 'pause-proche.png');
  await reglages(julie, 'pause-reglages.png');

  await jours(9, 38);
  await relire(julie);
  const du = ouvertes(tab.commande).reduce((t, x) => t + x.amount_due, 0);
  const somme = `${(du / 100).toFixed(2).replace('.', ',')}`;
  assert.strictEqual(ouvertes(tab.commande).length, 2);
  await bouton.filter({ hasText: `Régler ${somme}` }).waitFor();
  assert.match(await bandeau.innerText(), /Papote s'arrête le \d+(er)? \S+\s+Réglez avant, et tout revient\./);
  await capture(julie, 'arret-accueil.png');
  await julie.page.emulateMedia({ colorScheme: 'dark' });
  await capture(julie, 'arret-accueil-sombre.png');
  await julie.page.emulateMedia({ colorScheme: 'light' });
  await reglages(julie, 'arret-reglages.png');
  const texte = await julie.page.locator('#abo-card').innerText();
  assert.match(texte, /À régler avant le [\s\S]*Ensuite, l'abonnement s'arrête\.[\s\S]*Régler/);
  assert.doesNotMatch(texte, /renvoyer/);

  // « Régler » : une carte refusée, puis une bonne ; les deux mois en une fois.
  const page = async () => {
    await relire(julie);
    await Promise.all([julie.page.waitForRequest((r) => /checkout\.stripe/.test(r.url())), bouton.click()]);
    return [...s.stripe.etat.sessions.values()].at(-1).id;
  };
  s.stripe.mettreSaCarte(await page(), { numero: '0341' });
  await s.calme();
  assert.strictEqual(ouvertes(tab.commande).length, 2, 'refusée : rien de réglé');
  const bonne = await page();
  await julie.page.goto(`${banc.origine}/?regle=ok`);
  await bouton.filter({ hasText: 'Paiement en cours…' }).waitFor();
  s.stripe.mettreSaCarte(bonne);
  await s.calme();
  assert.match(await g.texteFenetre(julie), /Merci, c'est réglé/);
  await capture(julie, 'regle-merci.png');
  await g.repondre(julie, 'OK');
  assert.strictEqual(ouvertes(tab.commande).length, 0);
  await julie.page.locator('#photo-nudge').waitFor();
  assert.strictEqual(await bandeau.isVisible(), false);
  assert.strictEqual((await g.lire(`families/${fid}`)).abonnement.resiliationLe, null);

  await julie.page.goto(`${banc.origine}/?abonnement=arreter`);
  await g.attendreVue(julie, 'view-abonnement');
  await julie.page.locator('#btn-resilier').click();
  await g.repondre(julie, 'Une autre raison');
  const partir = julie.page.locator('.dialog-back:not(.closing) .dialog', { hasText: 'Avant de partir' });
  await partir.waitFor();
  assert.match(await partir.innerText(), /à la fin du mois en cours\. Plus rien ne sera prélevé\./);
  await capture(julie, 'retard-resilier.png');
});

test('résilier avec un paiement en retard : la fenêtre dit que le retard reste à régler', async () => {
  const julie = await banc.telephone('Julie');
  const { tab } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  s.avancer(31);
  s.stripe.finirEssai(tab.commande);
  await s.calme();
  s.avancer(30);
  s.stripe.banqueRefusePrelevement(tab.commande);
  await s.calme();
  const ouvrir = async (texte, nom) => {
    await julie.page.goto(`${banc.origine}/?abonnement=arreter`);
    await g.attendreVue(julie, 'view-abonnement');
    await julie.page.locator('#btn-resilier').click();
    await g.repondre(julie, 'Une autre raison');
    const partir = julie.page.locator('.dialog-back:not(.closing) .dialog', { hasText: 'Avant de partir' });
    await partir.waitFor();
    assert.match(await partir.innerText(), texte);
    await capture(julie, nom);
  };
  await ouvrir(/Le paiement en retard reste à régler\. Ce dernier mois est prélevé à l'arrêt, puis plus rien\./, 'resilier-refuse.png');
  s.avancer(8);
  await s.tache('finDeGrace');
  await s.calme();
  await ouvrir(/à la fin du mois en cours\. Les mois en retard restent à régler\./, 'resilier-pause.png');
});
