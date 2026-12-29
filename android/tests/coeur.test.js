// Le cœur de Mamie : un rond à côté de « OK », sur une photo, une vidéo ou un message en grand (idée de Tanguy, 15/12).
// Lancement : node --test android/tests/coeur.test.js
const test = require('node:test');
const assert = require('node:assert');
const { ouvrir, envoi, lot, ORIGIN } = require('./banc');

const COEUR = '#overlay-coeur';
const partis = async (b) => (await b.appels('sendHeart')).map((a) => a.args[0]);
const vus = async (b) => (await b.appels('markSeen')).map((a) => a.args[0]);
const mis = (b) => b.page.evaluate(() => document.getElementById('overlay-coeur').classList.contains('mis'));

// Ouvre la page, montre ces envois, lance l'essai, et vérifie qu'aucune erreur JavaScript n'est passée.
function essai(nom, envois, faire) {
  test(nom, async () => {
    const b = await ouvrir();
    try {
      const liste = envois();
      await b.android('onPosts', lot(liste.slice().reverse()));
      await b.avancer(900);
      await faire(b, liste);
      assert.deepStrictEqual((await b.appels('erreurJS')).concat(await b.appels('logError')), [], 'erreurs JavaScript');
    } finally { await b.fermer(); }
  });
}

essai('mis puis « OK » : un seul cœur part, à la fermeture, sans « vu » en double', () => [envoi({ text: 'La plage' })], async (b, [e]) => {
  assert.ok(await b.visible(COEUR));
  await b.toucher(COEUR);
  await b.avancer(300);
  assert.ok(await mis(b));
  assert.strictEqual(await b.texte('#overlay-from'), ' pour Julie');
  assert.deepStrictEqual(await partis(b), [], 'rien ne part tant que la photo est à l\'écran');
  await b.toucher('#overlay-close');
  await b.avancer(3000);
  assert.ok(!(await b.visible('#overlay')));
  assert.deepStrictEqual(await partis(b), [e.id]);
  assert.deepStrictEqual(await vus(b), [], 'le cœur marque aussi « vu » (Sync.markSeen) : une seule écriture');
});

essai('« OK » sans cœur : comme avant, aucun cœur', () => [envoi()], async (b, [e]) => {
  await b.toucher('#overlay-close');
  await b.avancer(3000);
  assert.deepStrictEqual(await partis(b), []);
  assert.deepStrictEqual(await vus(b), [e.id]);
});

essai('mis par erreur : un autre toucher l\'enlève, rien ne part', () => [envoi()], async (b, [e]) => {
  await b.toucher(COEUR);
  await b.avancer(1500);
  await b.toucher(COEUR);
  await b.avancer(300);
  assert.ok(!(await mis(b)));
  assert.strictEqual(await b.texte('#overlay-from'), '— Julie');
  await b.toucher('#overlay-close');
  await b.avancer(3000);
  assert.deepStrictEqual(await partis(b), []);
  assert.deepStrictEqual(await vus(b), [e.id]);
});

essai('main qui tremble : deux touchers rapprochés laissent le cœur', () => [envoi()], async (b, [e]) => {
  await b.page.evaluate(() => { const c = document.getElementById('overlay-coeur'); c.click(); c.click(); });
  await b.avancer(400);
  await b.toucher(COEUR);
  assert.ok(await mis(b));
  await b.toucher('#overlay-close');
  await b.avancer(500);
  assert.deepStrictEqual(await partis(b), [e.id]);
});

test('un doigt déjà parti quand la photo s\'affiche ne met pas de cœur', async () => {
  const b = await ouvrir();
  try {
    await b.android('onPosts', lot([envoi()]));
    await b.avancer(200);
    await b.toucher(COEUR);
    assert.ok(!(await mis(b)));
    assert.ok(await b.page.evaluate(() => document.getElementById('overlay-coeur').classList.contains('trop-tot')), 'le toucher se voit');
  } finally { await b.fermer(); }
});

essai('photo suivante : le rond est de nouveau vide, chaque cœur va à sa photo', () => [envoi(), envoi({ authorName: 'Paul' })], async (b, [e1, e2]) => {
  await b.toucher(COEUR);
  await b.toucher('#overlay-close');
  await b.avancer(1500);
  assert.strictEqual(await b.texte('#overlay-from'), '— Paul');
  assert.ok(!(await mis(b)));
  await b.toucher('#overlay-close');
  await b.avancer(500);
  assert.deepStrictEqual(await partis(b), [e1.id]);
  assert.deepStrictEqual(await vus(b), [e2.id]);
});

essai('elle s\'en va sans toucher « OK » : la photo se ferme seule, le cœur part et la photo ne revient pas', () => [envoi()], async (b, [e]) => {
  await b.toucher(COEUR);
  for (let i = 0; i < 12; i++) await b.avancer(30000);
  assert.ok(!(await b.visible('#overlay')));
  assert.deepStrictEqual(await partis(b), [e.id]);
  await b.page.clock.fastForward(70 * 60000);
  await b.avancer(5000);
  assert.ok(!(await b.visible('#overlay')), 'pas de retour une heure après : elle l\'a vue');
  assert.deepStrictEqual((await b.appels('carillonRetour')), []);
});

essai('photo supprimée par le proche pendant qu\'elle est affichée : le cœur ne part pas', () => [envoi(), envoi()], async (b, [e1, e2]) => {
  await b.toucher(COEUR);
  await b.android('onPosts', lot([e2]));
  await b.avancer(3000);
  assert.deepStrictEqual(await partis(b), [], `rien pour ${e1.id}`);
});

essai('plusieurs photos : le cœur vient avec « OK », une fois toutes vues', () => [envoi({ images: [`${ORIGIN}/photos/b.jpg`] })], async (b, [e]) => {
  assert.strictEqual(await b.texte('#overlay-close'), 'Suivante');
  assert.ok(!(await b.visible(COEUR)));
  await b.toucher('#overlay-close');
  await b.avancer(1500);
  assert.strictEqual(await b.texte('#overlay-close'), 'OK');
  assert.ok(await b.visible(COEUR));
  await b.toucher(COEUR);
  await b.toucher('#overlay-close');
  await b.avancer(500);
  assert.deepStrictEqual(await partis(b), [e.id]);
});

essai('vidéo : le cœur vient après la lecture, avec « OK »', () => [envoi({ type: 'video', image: null, video: `${ORIGIN}/photos/v.mp4`, duration: 5 })], async (b, [e]) => {
  assert.ok(!(await b.visible(COEUR)), 'pas avant de l\'avoir regardée');
  await b.toucher('#overlay-play');
  await b.avancer(500);
  await b.page.evaluate(() => window.Papote.onVoiceEnded());
  await b.avancer(500);
  assert.ok(await b.visible(COEUR));
  await b.toucher(COEUR);
  await b.toucher('#overlay-close');
  await b.avancer(500);
  assert.deepStrictEqual(await partis(b), [e.id]);
});

essai('message écrit : cœur comme sur une photo ; l\'heure revient si elle l\'enlève', () => [envoi({ type: 'message', image: null, text: 'Bonjour Mamie' })], async (b, [e]) => {
  assert.ok(await b.visible(COEUR));
  const signature = await b.texte('#overlay-from');
  assert.match(signature, /^— Julie.*à \d+h\d\d/);
  await b.toucher(COEUR);
  await b.avancer(1500);
  assert.strictEqual(await b.texte('#overlay-from'), ' pour Julie');
  await b.toucher(COEUR);
  await b.avancer(1500);
  assert.strictEqual(await b.texte('#overlay-from'), signature);
  await b.toucher(COEUR);
  await b.avancer(300);
  await b.toucher('#overlay-close');
  await b.avancer(3000);
  assert.deepStrictEqual(await partis(b), [e.id]);
  assert.deepStrictEqual(await vus(b), []);
});

for (const [cas, text] of [['court', 'Bonjour'], ['long', 'Coucou Mamie, on pense fort à toi ! On arrive dimanche vers midi avec les enfants, le gâteau et le chien. Surtout ne prépare rien, on s\'occupe de tout. Gros bisous de toute la famille.']]) {
  essai(`message ${cas} : les trois boutons tiennent, rien ne couvre le mot, rien ne bouge quand le cœur est mis`, () => [envoi({ type: 'message', image: null, authorName: 'Emmanuelle', text })], async (b) => {
    const lire = () => b.page.evaluate(() => {
      const r = (s) => { const x = document.querySelector(s).getBoundingClientRect(); return [x.left, x.top, x.right, x.bottom].map(Math.round); };
      return { carte: r('#overlay .ln-note'), mot: r('#overlay-text'), de: r('#overlay-from'), b: ['#overlay-listen', '#overlay-close', '#overlay-coeur'].map(r) };
    });
    await b.avancer(1100);
    const avant = await lire();
    await b.toucher(COEUR);
    await b.avancer(2500);
    const apres = await lire();
    for (const m of [avant, apres]) {
      assert.ok(m.b.every((x) => x[0] >= m.carte[0] && x[2] <= m.carte[2] && x[3] <= m.carte[3] && x[1] >= m.de[3]), JSON.stringify(m));
      assert.ok(m.b[0][2] < m.b[1][0] && m.b[1][2] < m.b[2][0] && m.de[1] >= m.mot[3] - 2, JSON.stringify(m));
    }
    assert.deepStrictEqual([apres.mot, apres.b[1]], [avant.mot, avant.b[1]]);
  });
}

essai('place : les trois boutons tiennent dans la carte, le mot ne bouge pas quand le cœur est mis', () => [envoi({ text: 'Une belle photo prise en haut de la montagne', authorName: 'Emmanuelle' })], async (b) => {
  const lire = () => b.page.evaluate(() => {
    const r = (s) => document.querySelector(s).getBoundingClientRect();
    const carte = r('#overlay .ln-note'), de = document.getElementById('overlay-from');
    return {
      dedans: ['#overlay-listen', '#overlay-close', '#overlay-coeur'].every((s) => r(s).width >= 90 && r(s).left >= carte.left && r(s).right <= carte.right),
      sansCroisement: r('#overlay-listen').right < r('#overlay-close').left && r('#overlay-close').right < r('#overlay-coeur').left,
      mot: r('#overlay-text').top, ligne: de.scrollWidth <= de.clientWidth + 1,
    };
  });
  for (const ratio of [null, 'overlay ln mode-photo papier wide']) { // en hauteur, puis en largeur (carte étroite)
    if (ratio) await b.page.evaluate((c) => { document.getElementById('overlay').className = c; }, ratio);
    const avant = await lire();
    await b.avancer(1100);
    await b.toucher(COEUR);
    const apres = await lire();
    assert.ok(avant.dedans && apres.dedans && avant.sansCroisement, JSON.stringify({ avant, apres }));
    assert.ok(apres.ligne, 'prénom long sur une ligne');
    assert.ok(Math.abs(avant.mot - apres.mot) < 1, 'le mot ne bouge pas');
    await b.avancer(1100);
    await b.toucher(COEUR);
  }
});

// Tanguy, 29/12 : « si le nom est long ça donne quoi ? »
for (const nom of ['Marie-Christine', 'Marie-Christine et Jean-Pierre']) {
  essai(`prénom long (${nom}) : même taille que la signature, en entier, rien ne bouge`, () => [envoi({ text: 'On a volé au-dessus du lac !', authorName: nom })], async (b) => {
    await b.page.evaluate(() => { document.getElementById('overlay').className = 'overlay ln mode-photo papier wide'; });
    await b.avancer(1100);
    const lire = () => b.page.evaluate(() => {
      const de = document.getElementById('overlay-from'), r = de.getBoundingClientRect(), t = document.createRange();
      t.selectNodeContents(de);
      const x = t.getBoundingClientRect();
      return { taille: getComputedStyle(de).fontSize, haut: Math.round(r.top), h: Math.round(r.height), dedans: x.bottom <= r.bottom + 4 && x.right <= r.right + 1, texte: de.textContent };
    });
    const avant = await lire();
    await b.toucher(COEUR);
    await b.avancer(300);
    const apres = await lire();
    assert.ok(apres.texte.endsWith(nom), apres.texte);
    assert.ok(apres.dedans, JSON.stringify(apres));
    assert.deepStrictEqual([apres.taille, apres.haut, apres.h], [avant.taille, avant.haut, avant.h]);
  });
}
