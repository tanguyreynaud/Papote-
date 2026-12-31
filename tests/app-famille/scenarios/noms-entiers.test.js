// Un nom à tiret ne se coupe jamais après son tiret (Tanguy, 29/12 : « la tablette de Essai T- / 004 » sur l'accueil),
// et « de » s'élide devant une voyelle (« d'Essai T-004 »). Voir garderLesNomsEntiers (web/js/ui.js).
const test = require('node:test');
const assert = require('node:assert');
const banc = require('../banc');
const g = require('../gestes');

const { s } = banc;
banc.brancher();

test('Nom à tiret : jamais coupé après son tiret, à aucune largeur, et « d\'Essai T-004 »', async () => {
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  await s.db.doc(`families/${fid}`).update({ name: 'Essai T-004' });
  const { page } = julie;
  await page.waitForFunction(() => /tablette d'Essai T-004$/.test(document.querySelector('#photo-nudge .small').textContent.trim()));
  const { height } = page.viewportSize();
  for (let width = 320; width <= 440; width += 10) {
    await page.setViewportSize({ width, height });
    const lignes = await page.evaluate(() => {
      // Le vrai texte de l'accueil et un texte posé ensuite, comme un petit message ou une fenêtre.
      const p = document.createElement('p');
      p.textContent = 'Vous pourrez appeler Marie-Claude et Essai T-004 en Wi-Fi dès que la tablette sera branchée.';
      document.querySelector('main').append(p);
      return new Promise((fini) => requestAnimationFrame(() => {
        const mots = [...p.querySelectorAll('mot-entier')];
        const r = { mots: mots.map((m) => m.textContent), lignes: mots.map((m) => m.getClientRects().length), texte: p.textContent,
          accueil: new Set([...document.querySelector('#photo-nudge .grand-name').getClientRects()].map((q) => Math.round(q.bottom))).size };
        p.remove();
        fini(r);
      }));
    });
    assert.deepStrictEqual(lignes.mots, ['Marie-Claude', 'T-004', 'Wi-Fi']);
    assert.deepStrictEqual(lignes.lignes, [1, 1, 1], `${width} px : aucun mot sur deux lignes`);
    assert.ok(lignes.accueil <= 1, `${width} px : le nom de l'accueil tient sur une ligne`);
    assert.strictEqual(lignes.texte, 'Vous pourrez appeler Marie-Claude et Essai T-004 en Wi-Fi dès que la tablette sera branchée.', 'texte lu inchangé');
  }
});
