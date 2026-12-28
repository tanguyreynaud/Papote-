// Vrai essai du 05/12 (iPhone d'une cousine) : Mamie était déjà en appel, mais « Appeler » (la carte SIM de la
// tablette) et « Appel vidéo » restaient comme d'habitude. Les deux tuiles restent à leur place, estompées dans leur
// couleur, avec « Déjà en appel » ; les toucher ne lance rien et dit calmement pourquoi. Appel vidéo Papote (fiche
// families/{fid}/calls qui sonne ou décrochée) ou appel par la carte SIM (callable.occupe sur la fiche de la tablette).

const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');
const banc = require('../banc');
const g = require('../gestes');

const { s } = banc;

banc.brancher();

// Captures pour les retours d'essai (PAPOTE_CAPTURES=dossier, PAPOTE_CAPTURES_QUAND=avant|apres).
const capture = async (t, nom) => {
  if (!process.env.PAPOTE_CAPTURES) return;
  await t.page.waitForTimeout(500); // fondu fini
  await t.page.screenshot({ path: path.join(process.env.PAPOTE_CAPTURES, `9-appel-occupe-${process.env.PAPOTE_CAPTURES_QUAND || 'apres'}-${nom}.png`) });
};

const TUILES = ['#tile-phone', '#tile-call'];

async function famillePrete(email) {
  const julie = await banc.telephone('Julie');
  const { fid, tab } = await g.familleInstallee(julie, { email, prenom: 'Julie' });
  // La tablette a sa carte SIM : la tuile « Appeler » est là.
  await s.db.doc(`families/${fid}/members/${tab.tabletUid}`).update({ telephone: '06 98 76 54 32' });
  await julie.page.locator('#tile-phone').waitFor({ state: 'visible' });
  await julie.page.locator('#tile-call:not([disabled]):not(.tile-off)').waitFor();
  return { julie, fid, tab };
}

async function tuilesOccupees(t, oui) {
  for (const id of TUILES) {
    await t.page.waitForFunction(({ id, oui }) => document.querySelector(id).classList.contains('tile-occupee') === oui, { id, oui }, { timeout: 15_000 })
      .catch(() => assert.fail(`${id} : ${oui ? 'pas estompée' : 'toujours estompée'}`));
    const note = t.page.locator(`${id} .tile-note`);
    if (oui) assert.strictEqual((await note.innerText()).trim(), 'Déjà en appel', `${id} dit « Déjà en appel »`);
    else assert.ok(await note.isHidden(), `${id} : plus de « Déjà en appel »`);
    // Toujours touchable : jamais un bouton mort.
    assert.strictEqual(await t.page.locator(id).isDisabled(), false, `${id} reste touchable`);
  }
  assert.strictEqual(await t.page.locator('#tile-call span').first().evaluate((e) => e.firstChild.textContent.trim()), 'Appel vidéo', 'le nom de la tuile reste');
  // Estompée en douceur, dans sa couleur (pas grise) : l'icône s'estompe (opacité réduite, pas de filtre gris), le nom
  // passe en gris doux ; la tuile elle-même garde toute son opacité, pour que « Déjà en appel » reste lisible
  // (contraste 2,2 quand toute la tuile était estompée : balayage accessibilité du 05/12). Le fondu prend un moment :
  // l'opacité se lit une fois la tuile posée (lue juste après la classe, elle valait encore 0,98 en CI).
  if (oui) {
    await t.page.waitForFunction(() => Number(getComputedStyle(document.querySelector('#tile-call .tile-icon')).opacity) < 0.7, null, { timeout: 3_000 })
      .catch(() => {});
  }
  const style = await t.page.locator('#tile-call').evaluate((e) => {
    const icone = e.querySelector('.tile-icon');
    return { op: getComputedStyle(icone).opacity, filtre: getComputedStyle(icone).filter, transition: getComputedStyle(icone).transitionProperty,
      tuile: getComputedStyle(e).opacity, filtreTuile: getComputedStyle(e).filter };
  });
  if (oui) {
    assert.ok(Number(style.op) < 0.7, `opacité de l'icône ${style.op}`);
    assert.strictEqual(style.filtre, 'none');
    assert.strictEqual(style.filtreTuile, 'none');
    assert.strictEqual(Number(style.tuile), 1, '« Déjà en appel » n\'est pas estompé avec la tuile');
    assert.match(style.transition, /opacity/, 'le passage se fait en fondu');
  }
}

// Toucher les deux tuiles pendant l'appel : un mot calme, aucune fenêtre, aucun appel, aucun numéro composé.
async function toucherPendantAppel(t, fid, nomCapture = null) {
  const navigations = await g.espionnerNavigation(t);
  const appelsAvant = (await g.liste(`families/${fid}/calls`)).length;
  await t.page.click('#tile-phone');
  await g.toast(t, 'Mamie Emma est déjà en appel. Réessayez dans un moment.');
  await t.page.click('#tile-call');
  await g.toast(t, 'Mamie Emma est déjà en appel. Réessayez dans un moment.');
  if (nomCapture) await capture(t, nomCapture);
  await t.page.waitForTimeout(800);
  assert.strictEqual(await g.fenetresOuvertes(t), 0, 'pas de « Appeler Mamie Emma en vidéo ? »');
  assert.ok(await t.page.locator('#call').isHidden(), 'aucun écran d\'appel');
  assert.strictEqual((await g.liste(`families/${fid}/calls`)).length, appelsAvant, 'aucun appel écrit');
  assert.deepStrictEqual(navigations.filter((u) => u.startsWith('tel:')), [], 'aucun numéro composé');
}

test('Mamie au téléphone par la carte SIM : « Appeler » et « Appel vidéo » estompés « Déjà en appel », un mot calme au toucher, puis libres', async () => {
  const { julie, fid, tab } = await famillePrete('julie@exemple.fr');
  const ref = s.db.doc(`families/${fid}/members/${tab.tabletUid}`);
  // Ce que la tablette écrit quand un appel par la carte SIM commence (appels.js de la tablette, toutes les 2 s).
  await ref.update({ callable: { occupe: true, depuis: s.Timestamp.now() } });
  await julie.page.locator('#tile-call', { hasText: 'Déjà en appel' }).waitFor();
  await capture(julie, 'telephone');
  await tuilesOccupees(julie, true);
  await toucherPendantAppel(julie, fid, 'toucher');
  // Appel fini : les deux tuiles reviennent, en fondu.
  await ref.update({ callable: true });
  await tuilesOccupees(julie, false);
  // Libre : « Appel vidéo » demande de nouveau confirmation.
  await julie.page.click('#tile-call');
  assert.match(await g.texteFenetre(julie), /Appeler Mamie Emma en vidéo/);
  await g.repondre(julie, 'Annuler');
});

test('Tablette éteinte en plein appel par la carte SIM : plus « Déjà en appel » après 50 min sans signe de vie', async () => {
  const { julie, fid, tab } = await famillePrete('julie3@exemple.fr');
  const ref = s.db.doc(`families/${fid}/members/${tab.tabletUid}`);
  await ref.update({ callable: { occupe: true, depuis: s.Timestamp.now() } });
  await julie.page.locator('#tile-call', { hasText: 'Déjà en appel' }).waitFor();
  // Long appel, mais elle vient de se signaler : toujours occupée.
  await ref.update({ callable: { occupe: true, depuis: s.Timestamp.fromMillis(Date.now() - 60 * 60_000) }, lastOnline: s.Timestamp.now() });
  await julie.page.waitForTimeout(1500);
  assert.match(await julie.page.locator('#tile-call').innerText(), /Déjà en appel/);
  // Elle s'éteint : sa fiche garde « occupée », son dernier signe de vie vieillit.
  await ref.update({ callable: { occupe: true, depuis: s.Timestamp.fromMillis(Date.now() - 60 * 60_000) }, lastOnline: s.Timestamp.fromMillis(Date.now() - 55 * 60_000) });
  await julie.page.waitForFunction(() => !document.querySelector('#tile-phone').classList.contains('tile-occupee'), null, { timeout: 15_000 });
  assert.doesNotMatch(await julie.page.locator('#tile-call').innerText(), /Déjà en appel/);
});

test('Mamie en appel vidéo avec Paul : les deux tuiles estompées chez Julie, puis libres quand il raccroche', async () => {
  const { julie, fid, tab } = await famillePrete('julie2@exemple.fr');
  // Appel vidéo décroché entre la tablette et un autre proche (même fiche qu'un vrai appel de Mamie).
  const appel = await s.db.collection(`families/${fid}/calls`).add({
    callerUid: tab.tabletUid, callerName: 'Mamie Emma', calleeUid: 'paul-ailleurs', calleeName: 'Paul',
    state: 'accepted', createdAt: s.Timestamp.now(),
  });
  await julie.page.locator('#tile-call', { hasText: 'Déjà en appel' }).waitFor();
  await capture(julie, 'video');
  await tuilesOccupees(julie, true);
  await toucherPendantAppel(julie, fid);
  await appel.update({ state: 'ended', endedAt: s.Timestamp.now() });
  await tuilesOccupees(julie, false);
});
