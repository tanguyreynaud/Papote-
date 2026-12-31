// Ordre d'appel du SOS (Tanguy, 18/11) : dans Réglages, carte « Ordre d'appel SOS », réservée aux responsables. Les
// proches qui ont un portable, dans l'ordre où la tablette les appelle ; flèches ↑/↓ (jamais de glisser), un double
// appui ne déplace qu'une fois, Enregistrer en double appui n'écrit qu'une fois (families/{fid}.sosOrdre + rev), l'ordre
// revient après actualisation, un proche arrivé après est appelé en dernier, « Revenir à l'ordre par défaut » efface
// le choix. Un proche qui n'est pas responsable ne voit pas la carte (les règles refusent aussi : tests/regles).

const test = require('node:test');
const assert = require('node:assert');
const banc = require('../banc');
const g = require('../gestes');

banc.brancher();

const CARTE = '#sos-ordre-card';
const FENETRE = '[data-reglage="sos-ordre-card"]'; // son formulaire, dans la fenêtre une fois ouvert
const lignes = (t) => t.page.locator('#sos-ordre-liste .sos-ordre-prenom').allInnerTexts();
// Position du bouton dans la page (pas à l'écran : le doigt fait défiler jusqu'à la flèche).
const hautDansLaPage = (t, sel) => t.page.locator(sel).evaluate((e) => Math.round(e.getBoundingClientRect().top + window.scrollY));
// Replié, la ligne dit seulement « SOS activé » ou « SOS désactivé » (Tanguy, 18/12) : l'ordre se lit en dépliant.
const etatReplie = (t, texte) => t.page.locator('#sos-ordre-value p', { hasText: new RegExp(`^${texte}$`) }).waitFor();
const fleche = (t, prenom, sens) => `#sos-ordre-liste li:has(.sos-ordre-prenom:text-is("${prenom}")) .${sens}`;

async function modifier(t) {
  await t.page.click(`${CARTE} .setting-modify`);
  await t.page.locator(`${FENETRE}`).waitFor({ state: 'visible' });
}

// L'ordre d'appel, lu en dépliant la carte (puis repliée sans rien changer).
async function attendreResume(t, attendu, message) {
  await etatReplie(t, 'SOS activé');
  await modifier(t);
  const debut = Date.now();
  let vu = [];
  while (Date.now() - debut < 15_000) {
    vu = await lignes(t);
    if (JSON.stringify(vu) === JSON.stringify(attendu)) break;
    await t.page.waitForTimeout(150);
  }
  await t.page.click(`${FENETRE} .setting-cancel`);
  await t.page.locator(`${FENETRE}`).waitFor({ state: 'hidden' });
  assert.deepStrictEqual(vu, attendu, message);
}

test('Ordre d\'appel SOS : monter, double appui, enregistré, relu après actualisation, nouveau proche en dernier, ordre par défaut ; caché pour un proche', async () => {
  const julie = await banc.telephone('Julie');
  const paul = await banc.telephone('Paul');
  const lea = await banc.telephone('Léa');
  const { fid } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  const uidPaul = await g.rejoindre(julie, fid, paul, { email: 'paul@exemple.fr', prenom: 'Paul' });
  const uidLea = await g.rejoindre(julie, fid, lea, { email: 'lea@exemple.fr', prenom: 'Léa', genre: 'femme' });
  const uidJulie = (await g.lire(`families/${fid}`)).createdBy;
  await g.attendreBase(async () => (await g.liste(`families/${fid}/members`)).filter((m) => m.role === 'famille' && m.telephone).length === 3,
    'les trois numéros enregistrés');

  // Par défaut : la responsable (Julie) d'abord, puis les prénoms par ordre alphabétique.
  await g.ouvrirTuile(julie, 'settings');
  await julie.page.locator(CARTE).waitFor({ state: 'visible' });
  assert.strictEqual(await julie.page.locator(`${CARTE} h2`).innerText(), 'Ordre d\'appel et SOS');
  await attendreResume(julie, ['Julie', 'Léa', 'Paul'], 'ordre par défaut');

  await modifier(julie);
  assert.deepStrictEqual(await lignes(julie), ['Julie', 'Léa', 'Paul']);
  // SMS et appels aux 5 premiers seulement (Tanguy, 22/12) : dit sur l'écran ; à 3 proches, personne n'est
  // « Dernier recours », et plus aucun « SMS seulement ».
  await julie.page.locator('#sos-ordre-zone', { hasText: 'un SMS part aux 5 premiers, puis la tablette les appelle un par un.' }).waitFor();
  assert.strictEqual(await julie.page.locator('#sos-ordre-liste .sos-ordre-apres').count(), 0);
  assert.strictEqual(await julie.page.locator('#sos-ordre-zone', { hasText: 'SMS seulement' }).count(), 0);
  // Une seule flèche par personne, pour monter (Tanguy, 29/12) ; le premier n'en a pas, il est marqué « En premier ».
  const tailles = await julie.page.locator('#sos-ordre-liste .sos-ordre-btn').evaluateAll((bs) => bs.map((b) => `${b.offsetWidth}x${b.offsetHeight}`));
  assert.strictEqual(new Set(tailles).size, 1, `flèches de tailles différentes : ${tailles}`);
  assert.ok(parseInt(tailles[0], 10) >= 48, `flèches trop petites : ${tailles[0]}`);
  assert.strictEqual(tailles.length, 2, 'une flèche par personne, sauf la première');
  assert.strictEqual(await julie.page.locator(fleche(julie, 'Julie', 'monter')).count(), 0);
  assert.strictEqual(await julie.page.locator('#sos-ordre-liste li:has(.sos-ordre-premier) .sos-ordre-prenom').innerText(), 'Julie');

  // Rien ne bouge sous le doigt : les boutons du bas restent à leur place quand le mot apparaît.
  // La fenêtre a fini de s'ouvrir : elle monte de 40 px (animation « rise »). On attend que l'animation ait disparu, pas
  // une durée : sur une machine lente, iPhone 15 était encore 40 px plus bas après 400 ms. Et pas « finished » : WebKit
  // le dit fini environ 100 ms avant de poser la fenêtre à sa place (mesuré en CI le 31/12).
  await julie.page.waitForFunction((s) => document.querySelector(s).getAnimations().length === 0, '.dialog-reglage');
  const avant = await hautDansLaPage(julie, `${FENETRE} button[type=submit]`);

  // Double appui sur ↑ de Paul : il monte d'une place seulement (le 2e appui ne fait pas monter Léa, arrivée dessous).
  // D'abord, la carte a fini de s'ouvrir (elle glisse en douceur) : sur une machine lente, la flèche bougeait encore
  // sous le doigt et les deux appuis tombaient sur celle de Léa (CI du 2/12).
  const fl = julie.page.locator(fleche(julie, 'Paul', 'monter'));
  let pos = '';
  for (let i = 0; i < 40; i += 1) {
    const b = await fl.boundingBox();
    const ici = b ? `${Math.round(b.x)},${Math.round(b.y)}` : '';
    if (ici && ici === pos) break;
    pos = ici;
    await julie.page.waitForTimeout(100);
  }
  await g.doubleAppui(julie, fleche(julie, 'Paul', 'monter'));
  await julie.page.waitForTimeout(300);
  assert.deepStrictEqual(await lignes(julie), ['Julie', 'Paul', 'Léa'], 'un seul déplacement au double appui');
  await julie.page.locator('#sos-ordre-liste li.vient-de-bouger .sos-ordre-prenom', { hasText: 'Paul' }).waitFor();
  await julie.page.locator('#sos-ordre-annonce', { hasText: 'Paul passe en n° 2' }).waitFor();
  assert.strictEqual(await hautDansLaPage(julie, `${FENETRE} button[type=submit]`), avant, 'Enregistrer n\'a pas bougé');
  // Rien d'écrit avant Enregistrer.
  assert.strictEqual((await g.lire(`families/${fid}`)).sosOrdre, undefined);

  // Un appui de plus, un peu après : Paul en tête.
  await julie.page.waitForTimeout(600);
  await julie.page.click(fleche(julie, 'Paul', 'monter'));
  assert.deepStrictEqual(await lignes(julie), ['Paul', 'Julie', 'Léa']);
  await julie.page.locator('#sos-ordre-annonce', { hasText: 'Paul passe en n° 1' }).waitFor();
  assert.strictEqual(await julie.page.locator(fleche(julie, 'Paul', 'monter')).count(), 0);
  assert.strictEqual(await julie.page.locator('#sos-ordre-liste li:has(.sos-ordre-premier) .sos-ordre-prenom').innerText(), 'Paul');

  // Enregistrer en double appui : une seule écriture (rev + 1), l'ordre des uid.
  const rev = (await g.lire(`families/${fid}`)).rev || 0;
  await g.doubleAppui(julie, `${FENETRE} button[type=submit]`);
  await g.toast(julie, 'Ordre d\'appel envoyé à la tablette');
  await g.attendreBase(async () => Array.isArray((await g.lire(`families/${fid}`)).sosOrdre), 'ordre enregistré');
  await julie.page.waitForTimeout(1000);
  const fam = await g.lire(`families/${fid}`);
  assert.deepStrictEqual(fam.sosOrdre, [uidPaul, uidJulie, uidLea]);
  assert.strictEqual(fam.rev, rev + 1, 'une seule écriture');
  await julie.page.locator(`${FENETRE}`).waitFor({ state: 'hidden' });
  await attendreResume(julie, ['Paul', 'Julie', 'Léa'], 'résumé après Enregistrer');

  // Page rechargée : l'ordre enregistré revient, dans le résumé et dans la liste à modifier.
  await g.rechargerAccueil(julie, 30_000);
  await g.ouvrirTuile(julie, 'settings');
  await attendreResume(julie, ['Paul', 'Julie', 'Léa'], 'ordre relu après actualisation');
  await modifier(julie);
  assert.deepStrictEqual(await lignes(julie), ['Paul', 'Julie', 'Léa']);
  await julie.page.click(`${FENETRE} .setting-cancel`);

  // Paul n'est pas responsable : pas de carte.
  await g.ouvrirFamille(paul);
  await paul.page.locator('#tablet-owner-note').waitFor({ state: 'visible' });
  assert.strictEqual(await paul.page.locator(CARTE).isVisible(), false, 'carte cachée pour un proche');

  // Marc arrive après : appelé en dernier, sans rien changer à l'ordre choisi.
  await g.retourAccueil(julie); // Réglages : plus de flèche, la barre du bas (23/11)
  await g.attendreVue(julie, 'view-home');
  const marc = await banc.telephone('Marc');
  const uidMarc = await g.rejoindre(julie, fid, marc, { email: 'marc@exemple.fr', prenom: 'Marc' });
  await g.attendreBase(async () => (await g.lire(`families/${fid}/members/${uidMarc}`)).telephone, 'numéro de Marc');
  await g.ouvrirTuile(julie, 'settings');
  await attendreResume(julie, ['Paul', 'Julie', 'Léa', 'Marc'], 'Marc en dernier');
  await modifier(julie);
  assert.deepStrictEqual(await lignes(julie), ['Paul', 'Julie', 'Léa', 'Marc']);

  // Revenir à l'ordre par défaut : la liste se remet (responsable d'abord, puis l'alphabet), enregistré = effacé.
  await julie.page.click('#sos-ordre-defaut');
  assert.deepStrictEqual(await lignes(julie), ['Julie', 'Léa', 'Marc', 'Paul']);
  await julie.page.locator('#sos-ordre-annonce', { hasText: 'Ordre par défaut remis' }).waitFor();
  await julie.page.click(`${FENETRE} button[type=submit]`);
  await g.toast(julie, 'Ordre par défaut envoyé à la tablette');
  await g.attendreBase(async () => !('sosOrdre' in (await g.lire(`families/${fid}`))), 'ordre effacé');
  await attendreResume(julie, ['Julie', 'Léa', 'Marc', 'Paul'], 'ordre par défaut après Enregistrer');
});

// Tanguy, 27/11 : deux proches au même prénom ne se distinguaient pas dans l'ordre d'appel. Chaque ligne montre la photo
// (ou l'initiale) ; les homonymes ont en plus leur numéro, en entier.
test('Ordre d\'appel SOS : photo ou initiale sur chaque ligne ; deux « Paul » se distinguent par leur numéro', async () => {
  const julie = await banc.telephone('Julie');
  const paul = await banc.telephone('Paul');
  const pol = await banc.telephone('Pol');
  const { fid } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  const uidPaul = await g.rejoindre(julie, fid, paul, { email: 'paul@exemple.fr', prenom: 'Paul' });
  const uidPol = await g.rejoindre(julie, fid, pol, { email: 'pol@exemple.fr', prenom: 'Pol' });
  await g.attendreBase(async () => (await g.liste(`families/${fid}/members`)).filter((m) => m.role === 'famille' && m.telephone).length === 3,
    'les trois numéros enregistrés');
  // Le second s'appelle Paul lui aussi, et a une photo.
  const PHOTO = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEAYABgAAD/2wBDAAMCAgICAgMCAgIDAwMDBAYEBAQEBAgGBgUGCQgKCgkICQkKDA8MCgsOCwkJDRENDg8QEBEQCgwSExIQEw8QEBD/yQALCAABAAEBAREA/8wABgAQEAX/2gAIAQEAAD8A0s8g/9k=';
  await banc.s.db.doc(`families/${fid}/members/${uidPaul}`).update({ face: null });
  await banc.s.db.doc(`families/${fid}/members/${uidPol}`).update({ name: 'Paul', face: PHOTO });
  const telDe = async (uid) => (await g.lire(`families/${fid}/members/${uid}`)).telephone.replace(/\s/g, '');
  const fin = (tel) => tel.replace(/(\d{2})(?=\d)/g, '$1 ');

  await g.ouvrirTuile(julie, 'settings');
  await etatReplie(julie, 'SOS activé');
  await modifier(julie);
  if (process.env.CAPTURE) { await julie.page.waitForTimeout(5000); await julie.page.locator('#sos-ordre-card').screenshot({ path: process.env.CAPTURE }); }
  const vues = await julie.page.locator('#sos-ordre-liste li').evaluateAll((lis) => lis.map((li) => ({
    uid: li.dataset.uid, prenom: li.querySelector('.sos-ordre-prenom').textContent,
    tete: li.querySelector('.sos-ordre-tete').tagName === 'IMG' ? 'photo' : li.querySelector('.sos-ordre-tete').textContent,
    fin: li.querySelector('.sos-ordre-role')?.textContent || '',
    large: li.scrollWidth <= li.clientWidth && [...li.querySelectorAll('.sos-ordre-prenom, .sos-ordre-role')].every((e) => e.scrollWidth <= e.clientWidth),
    mesures: [li.scrollWidth, li.clientWidth, ...[...li.querySelectorAll('.sos-ordre-prenom, .sos-ordre-role')].flatMap((e) => [e.scrollWidth, e.clientWidth])].join(' '),
  })));
  const de = (uid) => vues.find((v) => v.uid === uid);
  assert.deepStrictEqual(vues.map((v) => v.prenom), ['Julie', 'Paul', 'Paul']);
  assert.strictEqual(vues[0].fin, '', 'pas de numéro quand le prénom est seul');
  assert.strictEqual(de(uidPaul).tete, 'P');
  assert.strictEqual(de(uidPol).tete, 'photo');
  assert.strictEqual(de(uidPaul).fin, fin(await telDe(uidPaul)));
  assert.strictEqual(de(uidPol).fin, fin(await telDe(uidPol)));
  assert.ok(vues.every((v) => v.large), `aucune ligne ne déborde, aucun texte coupé : ${vues.map((v) => v.mesures).join(' | ')}`);
});

// Tanguy, 31/12 : au plus 5 lignes à la fois, la liste défile dans son cadre ; « Enregistrer » reste à l'écran, et faire
// monter quelqu'un marche pareil tout en bas.
test('Ordre d\'appel SOS, famille nombreuse : la liste défile dans son cadre, au doigt, et on y déplace quelqu\'un', async () => {
  const julie = await banc.telephone('Julie', { largeur: 390, hauteur: 844, android: true });
  const { fid } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  const prenoms = ['Anne', 'Bruno', 'Claire', 'David', 'Emma', 'Fanny', 'Gilles', 'Hugo', 'Inès', 'Jules', 'Karim'];
  for (const [i, name] of prenoms.entries()) {
    await banc.s.db.doc(`families/${fid}/members/faux${i}`).set({ name, role: 'famille', status: 'active', telephone: `+336120000${10 + i}`, joinedAt: banc.s.Timestamp.now() });
  }
  const p = julie.page;
  await g.ouvrirTuile(julie, 'settings');
  await etatReplie(julie, 'SOS activé');
  await modifier(julie);
  await p.waitForFunction(() => document.querySelectorAll('#sos-ordre-liste li').length === 12);
  await p.waitForFunction((s) => document.querySelector(s).getAnimations().length === 0, '.dialog-reglage');
  const cadre = () => p.evaluate(() => {
    const l = document.getElementById('sos-ordre-liste');
    const r = l.getBoundingClientRect();
    const entieres = [...l.children].filter((li) => { const x = li.getBoundingClientRect(); return x.top >= r.top - 1 && x.bottom <= r.bottom + 1; });
    const enr = l.closest('form').querySelector('button[type=submit]').getBoundingClientRect();
    return { haut: r.top, bas: r.bottom, milieu: r.left + r.width / 2, defile: l.scrollTop, fin: l.scrollHeight - l.clientHeight, entieres: entieres.map((li) => li.querySelector('.sos-ordre-prenom').textContent), enregistrer: enr.bottom <= innerHeight && enr.top > r.bottom };
  });
  let c = await cadre();
  assert.ok(c.entieres.length >= 4 && c.entieres.length <= 5, `4 ou 5 lignes entières : ${c.entieres}`);
  assert.ok(c.enregistrer, '« Enregistrer » à l\'écran');
  assert.strictEqual(c.defile, 0);

  // Au doigt : la liste défile, la fenêtre ne bouge pas.
  const cdp = await p.context().newCDPSession(p);
  const toucher = (type, points) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points });
  const glisser = async (dy) => { // un doigt, du milieu de la liste
    const y = (c.haut + c.bas) / 2 - dy / 2;
    await toucher('touchStart', [{ x: c.milieu, y }]);
    for (let i = 1; i <= 10; i += 1) { await toucher('touchMove', [{ x: c.milieu, y: y + (dy * i) / 10 }]); await p.waitForTimeout(16); }
    await toucher('touchEnd', []);
    await p.waitForTimeout(500);
  };
  const auBout = async (dy, fini) => { for (let i = 0; i < 12 && !await fini(); i += 1) await glisser(dy); };
  await auBout(-180, async () => { const x = await cadre(); return x.defile >= x.fin - 1; });
  const dernier = await cadre();
  assert.strictEqual(Math.round(dernier.haut), Math.round(c.haut), 'la fenêtre n\'a pas bougé');
  assert.strictEqual(dernier.entieres.at(-1), 'Karim');

  // Karim monte six fois : il reste entier dans le cadre, la liste suit.
  for (let i = 1; i <= 6; i += 1) {
    await p.waitForTimeout(600);
    await p.click(fleche(julie, 'Karim', 'monter'));
    await p.waitForTimeout(300);
    c = await cadre();
    assert.ok(c.entieres.includes('Karim'), `Karim visible après ${i} : ${c.entieres}`);
    assert.strictEqual((await lignes(julie)).indexOf('Karim'), 11 - i);
  }
  // Et la liste remonte au doigt jusqu'au premier.
  await auBout(180, async () => (await cadre()).defile === 0);
  assert.strictEqual((await cadre()).defile, 0);
  await p.click('#sos-ordre-defaut');
  assert.strictEqual((await lignes(julie)).at(-1), 'Karim');

  // Petit écran : quelques lignes de moins, et la fenêtre défile encore jusqu'à « Enregistrer » en partant de la liste.
  await p.setViewportSize({ width: 360, height: 600 });
  await p.waitForTimeout(300);
  c = await cadre();
  assert.ok(c.entieres.length >= 3, `3 lignes au moins : ${c.entieres}`);
  await auBout(-120, async () => { c = await cadre(); return c.enregistrer; });
  assert.ok((await cadre()).enregistrer, 'le doigt sur la liste amène « Enregistrer »');
});
