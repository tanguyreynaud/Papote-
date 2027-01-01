// Essais des appels par la carte SIM (chantier téléphone, 29/10/2026) : Mamie appelle par téléphone,
// un proche appelle (Décrocher), SOS par SMS + appels un à un, visio refusée pendant un appel téléphone.
// Android (AppelGsm.java) est imité : la page reçoit Papote.onGsm({etat, sortant, uid, name, cause}).
// Lancement : node --test android/tests/
const test = require('node:test');
const assert = require('node:assert');
const { ouvrir, lot } = require('./banc');

const PROCHES = {
  faces: {}, birthdays: [],
  people: [
    { uid: 'julie', name: 'Julie', tel: '0612345678', responsable: false },
    { uid: 'paul', name: 'Paul', tel: '0700000000', responsable: true },
    { uid: 'anne', name: 'Anne', tel: '' },
  ],
};

async function tablette(etat = {}) {
  const b = await ouvrir('2026-10-26T10:00:00', { telephone: true, ...etat });
  await b.android('onPosts', lot([]));
  await b.android('onFamily', PROCHES);
  await b.avancer(500);
  return b;
}

async function sansErreur(b) {
  const erreurs = (await b.appels('erreurJS')).concat(await b.appels('logError'));
  assert.deepStrictEqual(erreurs, [], 'erreurs JavaScript');
}

const choisir = (b, prenom) => b.page.evaluate((p) => [...document.querySelectorAll('.call-person')].find((e) => e.textContent.includes(p)).click(), prenom);

// Tanguy, 11/12 : « Décrocher » d'un appel par téléphone doit être le même bouton que celui d'un appel vidéo
// (#ring-answer) : même taille, même couleur, même place à l'écran, même halo. Avant : 16 px plus bas, sans halo.
// Sans photo du proche, même écran aussi : la carte seule sur toute la largeur, le bouton au milieu de l'écran
// (avant : un panneau à droite avec l'initiale, le bouton dans la carte de gauche).
const PHOTO = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
// Les deux écrans de sonnerie dans la même page, avec le même prénom et la même photo (ou sans) : ce qui se mesure.
const deuxSonneries = (b, photo) => b.page.evaluate((src) => {
  document.getElementById('ring-name').textContent = 'Julie';
  const face = document.getElementById('ring-caller');
  if (src) { face.src = src; face.hidden = false; } else { face.hidden = true; face.removeAttribute('src'); }
  document.getElementById('call-ring').hidden = false;
  const boite = (e) => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; };
  const bouton = (e) => {
    const c = getComputedStyle(e), i = e.querySelector('svg'), ci = getComputedStyle(i);
    const o = { classes: [...e.classList].filter((k) => k === 'call-btn' || k === 'answer').sort().join(' '), boite: boite(e), icone: boite(i), mot: boite(e.querySelector('span')), iconeMarge: ci.marginRight, iconeHaut: ci.top, texte: e.textContent };
    ['minHeight', 'padding', 'margin', 'borderRadius', 'backgroundColor', 'color', 'fontFamily', 'fontSize', 'fontWeight', 'lineHeight', 'borderTopWidth',
      'animationName', 'animationDuration', 'animationTimingFunction', 'animationIterationCount', 'gridRowStart', 'gridColumnStart', 'justifySelf', 'zIndex'].forEach((p) => { o[p] = c[p]; });
    // Le halo bouge : on compare l'ombre au repos (animation coupée un instant).
    const a = e.style.animation; e.style.animation = 'none'; o.ombre = getComputedStyle(e).boxShadow; e.style.animation = a;
    return o;
  };
  const ecran = (racine, q) => {
    const c = getComputedStyle(racine), carte = getComputedStyle(racine, '::before');
    const t = racine.querySelector('.call-title'), sous = racine.querySelector('.call-sub');
    return {
      bouton: bouton(racine.querySelector(q)),
      ecran: boite(racine), colonnes: c.gridTemplateColumns, lignes: c.gridTemplateRows, marge: c.padding, fond: c.backgroundColor,
      // La carte crème (dessinée par ::before) : sa taille, sa place dans la grille, son fond, ses coins.
      carte: [carte.width, carte.height, carte.gridColumnStart, carte.gridRowStart, carte.backgroundColor, carte.borderRadius, carte.boxShadow],
      titre: boite(t), titreTexte: t.textContent, titreStyle: [getComputedStyle(t).fontFamily, getComputedStyle(t).fontSize, getComputedStyle(t).fontWeight, getComputedStyle(t).color, getComputedStyle(t).textAlign].join(' | '),
      sous: boite(sous), sousTexte: sous.textContent, sousStyle: [getComputedStyle(sous).fontSize, getComputedStyle(sous).fontWeight, getComputedStyle(sous).color].join(' | '),
    };
  };
  const out = { video: ecran(document.getElementById('call-ring'), '#ring-answer'), telephone: ecran(document.querySelector('.call-out.gsm-ring'), '.call-answer'),
    panneau: document.querySelectorAll('.call-out.gsm-ring .call-face').length, l: window.innerWidth, h: window.innerHeight };
  document.getElementById('call-ring').hidden = true;
  face.hidden = true; face.removeAttribute('src');
  return out;
}, photo);

test('un proche appelle par téléphone : « Décrocher » est le même bouton que celui d’un appel vidéo', async () => {
  const b = await tablette();
  try {
    await b.android('onFamily', { ...PROCHES, faces: { julie: PHOTO } });
    await b.android('onGsm', { etat: 'sonne', sortant: false, numero: '0612345678', uid: 'julie', name: 'Julie' });
    await b.avancer(500);
    const vu = await deuxSonneries(b, PHOTO);
    assert.strictEqual(vu.telephone.bouton.animationName, 'decrocher-halo', 'le halo qui s’élargit');
    assert.strictEqual(vu.telephone.bouton.backgroundColor, 'rgb(22, 101, 52)');
    assert.deepStrictEqual(vu.telephone, vu.video, 'mêmes classes, mêmes boîtes à l’écran (carte, prénom, bouton), mêmes styles');
    assert.strictEqual(vu.panneau, 1, 'avec une photo : la photo reste à droite');
    // Le reste de l'écran tient : prénom et « vous appelle » au-dessus du bouton, photo à droite, rien hors de l'écran.
    const place = await b.page.evaluate(() => {
      const r = (q) => { const x = document.querySelector(q).getBoundingClientRect(); return { g: x.left, h: x.top, d: x.right, b: x.bottom }; };
      return { titre: r('.call-out .call-title'), sous: r('.call-out .call-sub'), bouton: r('.call-out .call-answer'), photo: r('.call-out .call-face'), l: window.innerWidth, ht: window.innerHeight };
    });
    assert.ok(place.titre.b <= place.sous.h + 1 && place.sous.b < place.bouton.h, 'prénom, « vous appelle », puis le bouton');
    assert.ok(place.bouton.d < place.photo.g, 'le bouton ne touche pas la photo');
    assert.ok(place.bouton.g >= 0 && place.bouton.b <= place.ht && place.photo.d <= place.l && place.photo.b <= place.ht, 'tout est dans l’écran');
    // Le bouton décroche toujours.
    await b.toucher('.call-answer');
    assert.strictEqual((await b.appels('phoneAnswer')).length, 1);
    await sansErreur(b);
  } finally { await b.fermer(); }
});

test('un proche sans photo appelle par téléphone : le même écran qu’un appel vidéo sans photo, « Décrocher » au milieu', async () => {
  const b = await tablette(); // PROCHES : personne n'a de photo
  try {
    await b.android('onGsm', { etat: 'sonne', sortant: false, numero: '0612345678', uid: 'julie', name: 'Julie' });
    await b.avancer(500);
    const vu = await deuxSonneries(b, null);
    assert.strictEqual(vu.panneau, 0, 'plus de panneau à droite avec l’initiale');
    assert.deepStrictEqual(vu.telephone, vu.video, 'même carte, même prénom, même « vous appelle », même bouton, aux mêmes places');
    const bt = vu.telephone.bouton.boite;
    assert.ok(Math.abs(bt[0] + bt[2] / 2 - vu.l / 2) < 1, '« Décrocher » au milieu de l’écran');
    const t = vu.telephone.titre;
    assert.ok(Math.abs(t[0] + t[2] / 2 - vu.l / 2) < 1, 'le prénom au milieu de l’écran');
    assert.strictEqual(vu.telephone.colonnes.split(' ').length, 1, 'une seule carte, toute la largeur');
    // Un prénom très long tient encore au-dessus du bouton.
    await b.android('onGsm', { etat: 'fin', cause: 'manque', sortant: false, numero: '0612345678', uid: 'julie', name: 'Julie' });
    await b.avancer(8000);
    await b.android('onGsm', { etat: 'sonne', sortant: false, numero: '0600000000', name: 'Marie-Christine et Jean-Baptiste' });
    await b.avancer(500);
    const long = await b.page.evaluate(() => {
      const r = (q) => { const x = document.querySelector('.call-out.gsm-ring ' + q).getBoundingClientRect(); return { g: x.left, h: x.top, d: x.right, b: x.bottom }; };
      return { titre: r('.call-title'), sous: r('.call-sub'), bouton: r('.call-answer'), l: window.innerWidth };
    });
    assert.ok(long.titre.g >= 0 && long.titre.d <= long.l && long.titre.h >= 0, 'le prénom long reste dans l’écran');
    assert.ok(long.titre.b <= long.sous.h + 1 && long.sous.b < long.bouton.h, 'prénom, « vous appelle », puis le bouton');
    await b.toucher('.call-answer');
    assert.strictEqual((await b.appels('phoneAnswer')).length, 1, 'le bouton décroche');
    await sansErreur(b);
  } finally { await b.fermer(); }
});

test('Mamie appelle Julie par téléphone : ça sonne, en ligne, puis « Appel terminé »', async () => {
  const b = await tablette();
  try {
    await b.toucher('#view-home .call-btn');
    await b.avancer(700); // le temps de viser un visage (double appui écarté, 01/01/2027)
    await choisir(b, 'Julie');
    const appels = await b.appels('phoneCall');
    assert.deepStrictEqual(appels.map((a) => a.args[0]), ['0612345678']);
    assert.match(await b.texte('.call-out'), /Appel vers Julie/);
    await b.android('onGsm', { etat: 'appel', sortant: true, numero: '0612345678', uid: 'julie', name: 'Julie' });
    assert.match(await b.texte('.call-out'), /Ça sonne/);
    assert.match(await b.texte('.call-out'), /Chez Julie/);
    await b.avancer(6000); // Julie décroche après quelques sonneries (avant 4,5 s, ce serait sa messagerie)
    await b.android('onGsm', { etat: 'enLigne', sortant: true, numero: '0612345678', uid: 'julie', name: 'Julie' });
    assert.match(await b.texte('.call-out'), /En ligne avec Julie/);
    assert.ok(await b.visible('.call-hangup'), 'bouton Raccrocher');
    await b.toucher('.call-hangup');
    assert.strictEqual((await b.appels('phoneHangup')).length, 1, 'Raccrocher passe par Android');
    await b.android('onGsm', { etat: 'fin', sortant: true, cause: 'raccroche', uid: 'julie', name: 'Julie' });
    assert.match(await b.texte('.call-out'), /Appel terminé/);
    // La photo de Julie (son initiale), pas le collage de la famille (bug du 29/10 : trois visages).
    assert.strictEqual(await b.page.evaluate(() => document.querySelectorAll('.call-out .call-face').length), 1);
    assert.strictEqual(await b.texte('.call-out .call-face'), 'J');
    await b.avancer(4500);
    assert.ok(!(await b.visible('.call-out')), 'retour à l’accueil');
    await sansErreur(b);
  } finally { await b.fermer(); }
});

test('Julie ne répond pas : la tablette raccroche au bout de 18 s (avant sa messagerie), puis la liste des personnes', async () => {
  const b = await tablette();
  try {
    await b.toucher('#view-home .call-btn');
    await b.avancer(700); // le temps de viser un visage (double appui écarté, 01/01/2027)
    await choisir(b, 'Julie');
    await b.android('onGsm', { etat: 'appel', sortant: true, uid: 'julie', name: 'Julie' });
    await b.avancer(17000);
    assert.strictEqual((await b.appels('phoneHangup')).length, 0);
    await b.avancer(2000);
    assert.strictEqual((await b.appels('phoneHangup')).length, 1, 'raccroché à 18 s');
    assert.match((await b.appels('logAppel'))[0].args[0], /Appel : Julie sans réponse après 18 s/);
    await b.android('onGsm', { etat: 'fin', sortant: true, cause: 'raccroche', uid: 'julie', name: 'Julie' });
    assert.match(await b.texte('.call-out'), /Julie n’a pas pu répondre/);
    await b.avancer(4500);
    assert.match(await b.texte('.call-out'), /Qui voulez-vous appeler/);
    await sansErreur(b);
  } finally { await b.fermer(); }
});

test('Paul est déjà en ligne : « occupé » ; l’appel qui ne part pas : « n’a pas pu partir »', async () => {
  const b = await tablette();
  try {
    await b.toucher('#view-home .call-btn');
    await b.avancer(700); // le temps de viser un visage (double appui écarté, 01/01/2027)
    await choisir(b, 'Paul');
    assert.deepStrictEqual((await b.appels('phoneCall')).map((a) => a.args[0]), ['0700000000']);
    await b.android('onGsm', { etat: 'fin', sortant: true, cause: 'occupe', uid: 'paul', name: 'Paul' });
    assert.match(await b.texte('.call-out'), /Paul est déjà en ligne/);
    await b.avancer(5000); // la liste revient à 4 s ; un toucher dans les 0,7 s qui suivent ne compte pas
    await b.etat({ telephoneKo: true });
    await choisir(b, 'Paul');
    assert.match(await b.texte('.call-out'), /n’a pas pu partir/);
    await sansErreur(b);
  } finally { await b.fermer(); }
});

test('Anne n’a pas de numéro : elle n’est pas dans « Appeler » (Tanguy, 13/11 : pas d’appel par internet depuis la liste)', async () => {
  const b = await tablette({ appelsKo: true });
  try {
    await b.toucher('#view-home .call-btn');
    await b.avancer(700); // le temps de viser un visage (double appui écarté, 01/01/2027)
    const noms = await b.page.evaluate(() => [...document.querySelectorAll('.call-person')].map((e) => e.textContent));
    assert.ok(noms.some((n) => /Julie/.test(n)) && noms.some((n) => /Paul/.test(n)), 'les proches avec un numéro');
    assert.ok(!noms.some((n) => /Anne/.test(n)), 'Anne, sans numéro, n’est pas proposée');
    await sansErreur(b);
  } finally { await b.fermer(); }
});

test('Aucun proche avec un numéro : pas de bouton « Appeler » (le SOS reste)', async () => {
  const b = await tablette();
  try {
    await b.android('onFamily', { faces: {}, birthdays: [], people: [{ uid: 'anne', name: 'Anne', tel: '' }] });
    await b.avancer(500);
    assert.ok(!(await b.visible('#view-home .call-btn')), 'bouton caché');
    await b.android('onFamily', { faces: {}, birthdays: [], people: [{ uid: 'julie', name: 'Julie', tel: '0612345678' }] });
    await b.avancer(500);
    assert.ok(await b.visible('#view-home .call-btn'), 'bouton revenu dès qu’un proche a un numéro');
    await sansErreur(b);
  } finally { await b.fermer(); }
});
test('Julie appelle par téléphone : ça sonne avec sa photo, « Décrocher » répond, Julie raccroche', async () => {
  const b = await tablette();
  try {
    await b.android('onGsm', { etat: 'sonne', sortant: false, numero: '0612345678', uid: 'julie', name: 'Julie' });
    assert.ok(await b.visible('.call-out'), 'écran d’appel');
    assert.match(await b.texte('.call-out .call-title'), /Julie/);
    assert.match(await b.texte('.call-out'), /vous appelle/);
    assert.deepStrictEqual((await b.appels('ring')).map((a) => a.args[0]), [true], 'sonnerie');
    assert.strictEqual((await b.appels('phoneAnswer')).length, 0, 'jamais décroché tout seul');
    await b.avancer(30000);
    assert.strictEqual((await b.appels('phoneAnswer')).length, 0, 'toujours pas décroché tout seul');
    await b.toucher('.call-answer');
    assert.strictEqual((await b.appels('phoneAnswer')).length, 1);
    await b.android('onGsm', { etat: 'enLigne', sortant: false, numero: '0612345678', uid: 'julie', name: 'Julie' });
    assert.match(await b.texte('.call-out'), /En ligne avec Julie/);
    assert.ok((await b.appels('ring')).some((a) => a.args[0] === false), 'sonnerie arrêtée');
    await b.android('onGsm', { etat: 'fin', sortant: false, cause: 'raccroche', uid: 'julie', name: 'Julie' });
    assert.match(await b.texte('.call-out'), /Appel terminé/);
    await sansErreur(b);
  } finally { await b.fermer(); }
});

test('Double appui sur « Décrocher » : le « Raccrocher » apparu sous le doigt ne coupe pas l’appel (Tanguy, 19/11)', async () => {
  const b = await tablette();
  try {
    await b.android('onGsm', { etat: 'sonne', sortant: false, numero: '0612345678', uid: 'julie', name: 'Julie' });
    await b.toucher('.call-answer');
    await b.android('onGsm', { etat: 'enLigne', sortant: false, numero: '0612345678', uid: 'julie', name: 'Julie' });
    await b.toucher('.call-hangup'); // le 2e appui, juste après
    assert.strictEqual((await b.appels('phoneHangup')).length, 0, 'appel gardé');
    assert.match(await b.texte('.call-out'), /En ligne avec Julie/);
    await b.avancer(1500);
    await b.toucher('.call-hangup'); // un vrai « Raccrocher », plus tard
    assert.strictEqual((await b.appels('phoneHangup')).length, 1, 'raccroche ensuite normalement');
    await sansErreur(b);
  } finally { await b.fermer(); }
});

test('un appel non décroché se termine par « Julie a appelé »', async () => {
  const b = await tablette();
  try {
    await b.android('onGsm', { etat: 'sonne', sortant: false, uid: 'julie', name: 'Julie' });
    assert.strictEqual(await b.page.locator('.call-decline').count(), 0, 'plus de « Pas maintenant »');
    await b.android('onGsm', { etat: 'fin', sortant: false, cause: 'refuse', uid: 'julie', name: 'Julie' });
    assert.match(await b.texte('.call-out'), /Julie a appelé/);
    await b.avancer(4500);
    assert.ok(!(await b.visible('.call-out')));
    await sansErreur(b);
  } finally { await b.fermer(); }
});

test('la nuit, un appel téléphone rallume l’écran le temps de l’appel', async () => {
  const b = await ouvrir('2026-10-26T23:30:00', { telephone: true });
  try {
    await b.android('onPosts', lot([]));
    await b.android('onFamily', PROCHES);
    await b.avancer(2000);
    assert.ok((await b.appels('setSleep')).some((a) => a.args[0] === true), 'en veille');
    await b.vider();
    await b.android('onGsm', { etat: 'sonne', sortant: false, uid: 'julie', name: 'Julie' });
    assert.deepStrictEqual((await b.appels('setSleep')).map((a) => a.args[0]), [false], 'écran rallumé');
    const voileNoir = () => b.page.evaluate(() => document.querySelector('.night-clock').parentElement.style.display !== 'none');
    assert.strictEqual(await voileNoir(), false, 'l’écran noir de veille ne cache pas l’appel');
    await b.avancer(3000);
    assert.strictEqual(await voileNoir(), false, 'toujours visible pendant que ça sonne');
    assert.ok(!(await b.appels('setSleep')).some((a) => a.args[0] === true), 'pas rendormie pendant l’appel');
    await b.android('onGsm', { etat: 'fin', sortant: false, cause: 'manque', uid: 'julie', name: 'Julie' });
    await b.avancer(5500); // « Julie a appelé » 4 s, puis la veille reprend
    assert.ok((await b.appels('setSleep')).some((a) => a.args[0] === true), 'écran éteint après l’appel');
    assert.strictEqual(await voileNoir(), true);
    await sansErreur(b);
  } finally { await b.fermer(); }
});

test('SOS par téléphone : un SMS aux proches de l’ordre, Paul (responsable) appelé d’abord, puis Julie, qui décroche', async () => {
  const b = await tablette();
  try {
    await b.toucher('#sos-btn');
    await b.avancer(5500);
    const sms = await b.appels('sendSms');
    assert.strictEqual(sms.length, 1, 'un SMS');
    assert.strictEqual(sms[0].args[0], '0700000000,0612345678', 'responsable en tête, Anne sans numéro');
    assert.match(sms[0].args[1], /SOS Papote : Mamie a appuyé sur le bouton SOS/);
    assert.deepStrictEqual((await b.appels('phoneCall')).map((a) => a.args[0]), ['0700000000']);
    // Un écran SOS clair, pas « Appel vers Paul… » (galerie du 29/10).
    assert.match(await b.texte('.call-out .call-title'), /SOS : on appelle Paul/);
    assert.match(await b.texte('.call-out'), /Votre SOS est parti par SMS/);
    assert.ok(await b.page.evaluate(() => /\bsos\b/.test(document.querySelector('.call-out').className)), 'classe sos');
    await b.android('onGsm', { etat: 'appel', sortant: true, numero: '0700000000', uid: 'paul', name: 'Paul' });
    assert.match(await b.texte('.call-out .call-title'), /SOS : ça sonne chez Paul/);
    await b.avancer(46000);
    assert.strictEqual((await b.appels('phoneHangup')).length, 1, 'Paul ne répond pas : raccroché');
    await b.android('onGsm', { etat: 'fin', sortant: true, cause: 'raccroche', numero: '0700000000', uid: 'paul', name: 'Paul' });
    assert.deepStrictEqual((await b.appels('phoneCall')).map((a) => a.args[0]), ['0700000000', '0612345678'], 'Julie ensuite');
    assert.match(await b.texte('.call-out .call-title'), /SOS : on appelle Julie/);
    // Android répète la fin de l'appel de Paul (onCallRemoved) : l'appel de Julie continue.
    await b.android('onGsm', { etat: 'fin', sortant: true, cause: 'raccroche', numero: '0700000000', uid: 'paul', name: 'Paul' });
    assert.match(await b.texte('.call-out .call-title'), /SOS : on appelle Julie/);
    assert.strictEqual((await b.appels('phoneCall')).length, 2, 'pas d’appel sauté');
    await b.avancer(6000);
    await b.android('onGsm', { etat: 'enLigne', sortant: true, uid: 'julie', name: 'Julie' });
    assert.match(await b.texte('.call-out'), /En ligne avec Julie/);
    await b.page.evaluate(() => { window.__etat.appelGsm = { etat: 'enLigne', sortant: true }; }); // Android : l'appel est toujours là
    await b.avancer(136000); // une vraie conversation (≥ 2 min 15) : une messagerie (2 min 07 au plus) ne compte pas comme une réponse
    await b.page.evaluate(() => { window.__etat.appelGsm = {}; });
    await b.android('onGsm', { etat: 'fin', sortant: true, cause: 'raccroche', uid: 'julie', name: 'Julie' });
    assert.match(await b.texte('.call-out'), /Appel terminé/);
    assert.strictEqual((await b.appels('phoneCall')).length, 2, 'personne d’autre appelé');
    await sansErreur(b);
  } finally { await b.fermer(); }
});

test('SOS par téléphone : personne ne décroche, pas d’appel internet → l’écran dit seulement ce qui est vrai (SMS reçu)', async () => {
  const b = await tablette({ appelsKo: true });
  try {
    await b.toucher('#sos-btn');
    await b.avancer(5500);
    for (const [uid, name] of [['paul', 'Paul'], ['julie', 'Julie']]) {
      await b.android('onGsm', { etat: 'appel', sortant: true, uid, name });
      await b.avancer(46000);
      await b.android('onGsm', { etat: 'fin', sortant: true, cause: 'raccroche', uid, name });
    }
    assert.strictEqual((await b.appels('phoneCall')).length, 2);
    // appels.js ne charge pas (appelsKo) : pas de 2e essai par internet. Le SMS du SOS est parti (banc) :
    // l'écran le dit, sans promettre de rappel (audits Fable et promesses, 05/11).
    assert.match(await b.texte('.call-out'), /Votre SOS est parti/);
    assert.doesNotMatch(await b.texte('.call-out'), /va vous rappeler/);
    await sansErreur(b);
  } finally { await b.fermer(); }
});

test('sans téléphone (tablette Wi-Fi) : le SOS et les appels passent par internet comme avant', async () => {
  const b = await tablette({ telephone: false, appelsKo: true });
  try {
    await b.toucher('#sos-btn');
    await b.avancer(5500);
    assert.strictEqual((await b.appels('sendSms')).length, 0);
    assert.strictEqual((await b.appels('phoneCall')).length, 0);
    await sansErreur(b);
  } finally { await b.fermer(); }
});

test('Raccrocher alors qu’Android n’a plus d’appel : l’écran se ferme quand même (bug du 29/10)', async () => {
  const b = await tablette({ raccrocherKo: true });
  try {
    await b.toucher('#view-home .call-btn');
    await b.avancer(700); // le temps de viser un visage (double appui écarté, 01/01/2027)
    await choisir(b, 'Julie');
    await b.avancer(6000);
    await b.android('onGsm', { etat: 'enLigne', sortant: true, uid: 'julie', name: 'Julie' });
    assert.match(await b.texte('.call-out'), /En ligne avec Julie/);
    await b.toucher('.call-hangup');
    assert.strictEqual((await b.appels('phoneHangup')).length, 1);
    // Pas de « fin » d'Android : l'écran dit quand même « Appel terminé », puis l'accueil.
    assert.match(await b.texte('.call-out'), /Appel terminé/);
    await b.avancer(4500);
    assert.ok(!(await b.visible('.call-out')), 'retour à l’accueil');
    await sansErreur(b);
  } finally { await b.fermer(); }
});

test('écran d’appel sans nouvelle d’Android pendant 60 s : il se ferme si l’appel n’existe plus', async () => {
  const b = await tablette();
  try {
    await b.toucher('#view-home .call-btn');
    await b.avancer(700); // le temps de viser un visage (double appui écarté, 01/01/2027)
    await choisir(b, 'Julie');
    await b.avancer(6000); // un vrai décroché : avant 4,5 s, ce serait sa messagerie
    await b.etat({ appelGsm: { etat: 'enLigne', sortant: true, uid: 'julie', name: 'Julie' } });
    await b.android('onGsm', { etat: 'enLigne', sortant: true, uid: 'julie', name: 'Julie' });
    // Android dit toujours « en ligne » : l'écran reste, aussi longtemps que dure l'appel.
    await b.avancer(124000);
    assert.match(await b.texte('.call-out'), /En ligne avec Julie/);
    // Android n'a plus d'appel (phoneState vide) sans l'avoir dit : au contrôle suivant, l'écran se ferme.
    await b.page.evaluate(() => { window.__etat.appelGsm = {}; });
    await b.avancer(58000); // contrôle suivant à 186 s
    assert.match(await b.texte('.call-out'), /Appel terminé/);
    await b.avancer(4500);
    assert.ok(!(await b.visible('.call-out')), 'retour à l’accueil');
    await sansErreur(b);
  } finally { await b.fermer(); }
});

test('« Appel vers Julie… » sans aucun état d’Android : fermé au bout de 60 s, liste des personnes', async () => {
  const b = await tablette();
  try {
    await b.toucher('#view-home .call-btn');
    await b.avancer(700); // le temps de viser un visage (double appui écarté, 01/01/2027)
    await choisir(b, 'Julie');
    await b.avancer(59000);
    assert.match(await b.texte('.call-out'), /Appel vers Julie/);
    await b.avancer(2000);
    assert.match(await b.texte('.call-out'), /Julie n’a pas pu répondre/);
    await b.avancer(4500);
    assert.match(await b.texte('.call-out'), /Qui voulez-vous appeler/);
    await sansErreur(b);
  } finally { await b.fermer(); }
});

test('la photo du proche a les coins arrondis, sans cadre ni animation ; contour vert en ligne', async () => {
  const b = await tablette();
  try {
    const cadre = () => b.page.evaluate(() => {
      const c = getComputedStyle(document.querySelector('.call-out .call-face'));
      return { largeur: parseFloat(c.borderTopWidth), couleur: c.borderTopColor, rayon: c.borderTopLeftRadius, ombre: c.boxShadow, animation: c.animationName };
    });
    // Julie a une photo (11/12 : sans photo, la sonnerie n'a plus de panneau à droite ; ce cadre est celui de la photo).
    await b.android('onFamily', { ...PROCHES, faces: { julie: PHOTO } });
    await b.android('onGsm', { etat: 'sonne', sortant: false, uid: 'julie', name: 'Julie' });
    let c = await cadre();
    // Coins arrondis choisis par Tanguy le 25/12 : ils remplacent le cadre indigo à coins carrés du 02/11.
    assert.strictEqual(c.largeur, 0, 'plus de cadre indigo');
    assert.ok(parseFloat(c.rayon) >= 15, `coins arrondis : ${c.rayon}`);
    assert.strictEqual(c.ombre, 'none');
    assert.strictEqual(c.animation, 'none');
    await b.android('onGsm', { etat: 'enLigne', sortant: false, uid: 'julie', name: 'Julie' });
    c = await cadre();
    assert.match(c.ombre, /^rgb\(22, 163, 74\) 0px 0px 0px [5-9]/, 'contour vert en ligne');
    await sansErreur(b);
  } finally { await b.fermer(); }
});

test('page rechargée pendant un appel téléphone : l’écran d’appel revient', async () => {
  const b = await ouvrir('2026-10-26T10:00:00', { telephone: true, appelGsm: { etat: 'enLigne', sortant: true, uid: 'julie', name: 'Julie' } });
  try {
    await b.android('onPosts', lot([]));
    await b.android('onFamily', PROCHES);
    await b.avancer(2000);
    assert.match(await b.texte('.call-out'), /En ligne avec Julie/);
    await sansErreur(b);
  } finally { await b.fermer(); }
});

test('déjà en visio par internet : un appel téléphone qui arrive est refusé', async () => {
  const b = await tablette();
  try {
    await b.page.evaluate(() => { document.getElementById('call-view').hidden = false; });
    await b.android('onGsm', { etat: 'sonne', sortant: false, uid: 'julie', name: 'Julie' });
    assert.strictEqual((await b.appels('phoneHangup')).length, 1, 'refusé');
    assert.strictEqual((await b.appels('ring')).length, 0, 'pas de sonnerie');
    await sansErreur(b);
  } finally { await b.fermer(); }
});

// Tanguy, 13/12 : « Raccrocher » enlevé depuis l'admin (options.raccrocher = false), pour une Mamie qui touche
// l'écran n'importe comment. Le bouton n'est plus à l'écran ; l'appel se termine quand le proche raccroche.
test('« Raccrocher » enlevé depuis l\'admin : appel par téléphone sans bouton rouge, et il revient si on le remet', async () => {
  const b = await tablette();
  try {
    await b.android('onPosts', lot([], { options: { lecture: true, sos: true, raccrocher: false } }));
    await b.toucher('#view-home .call-btn');
    await b.avancer(700); // le temps de viser un visage (double appui écarté, 01/01/2027)
    await choisir(b, 'Julie');
    await b.android('onGsm', { etat: 'appel', sortant: true, numero: '0612345678', uid: 'julie', name: 'Julie' });
    assert.match(await b.texte('.call-out'), /Ça sonne/);
    assert.ok(!(await b.visible('.call-hangup')), 'pas de « Raccrocher » pendant que ça sonne');
    await b.avancer(6000);
    await b.android('onGsm', { etat: 'enLigne', sortant: true, numero: '0612345678', uid: 'julie', name: 'Julie' });
    assert.match(await b.texte('.call-out'), /En ligne avec Julie/);
    assert.ok(!(await b.visible('.call-hangup')), 'pas de « Raccrocher » en ligne');
    assert.strictEqual((await b.appels('phoneHangup')).length, 0);
    // Le réglage est remis pendant l'appel : le bouton revient.
    await b.android('onPosts', lot([], { options: { lecture: true, sos: true } }));
    assert.ok(await b.visible('.call-hangup'), '« Raccrocher » revenu');
    await b.android('onPosts', lot([], { options: { lecture: true, sos: true, raccrocher: false } }));
    // Julie raccroche : l'appel se termine tout seul.
    await b.android('onGsm', { etat: 'fin', sortant: true, cause: 'raccroche', uid: 'julie', name: 'Julie' });
    assert.match(await b.texte('.call-out'), /Appel terminé/);
    await sansErreur(b);
  } finally { await b.fermer(); }
});
