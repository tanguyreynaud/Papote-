// Tanguy, 17-18/12 : les appels par la carte SIM de la tablette (Mamie appelle un proche, ou un proche appelle
// Mamie au téléphone) apparaissent aussi dans la cloche, sans « par téléphone » (Tanguy 18/12) ; seuls les appels
// Papote disent « en vidéo ». La tablette les note une fois finis (sim: true, appels.js
// papoteNoterAppelSim). Mêmes règles que les appels Papote : ceux des autres comptent, les miens sont affichés hors
// du chiffre, un appel manqué compte. Pas de durée. PAPOTE_CAPTURES=<dossier> : captures avant/après de la cloche.

const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');
const banc = require('../banc');
const g = require('../gestes');

const { s } = banc;

banc.brancher();

const badge = (t) => t.page.evaluate(() => {
  const b = document.getElementById('nav-badge');
  return b.hidden ? null : b.textContent;
});

async function notifsArrivees(t, textes) {
  await t.page.waitForFunction((attendus) => {
    // Cinq lignes à l'ouverture (Tanguy, 31/12) : dépliées ici, pour lire aussi les autres.
    const plus = document.getElementById('notifs-plus');
    if (!plus.hidden && document.querySelectorAll('#notifs li').length === 5) plus.click();
    const tout = document.getElementById('notifs').innerText;
    return attendus.every((x) => tout.includes(x));
  }, textes, { timeout: 15_000 }).catch(async () => {
    assert.fail(`[${t.nom}] notifications attendues : ${textes.join(' / ')} ; affiché : ${await t.page.locator('#notifs').innerText()}`);
  });
  await t.page.waitForTimeout(1500);
}

async function capture(t, nom) {
  if (!process.env.PAPOTE_CAPTURES) return;
  await t.page.click('#btn-bell');
  await g.attendreVue(t, 'view-notifs');
  await t.page.waitForTimeout(800);
  await t.page.screenshot({ path: path.join(process.env.PAPOTE_CAPTURES, `${nom}.png`) });
  await g.retourAccueil(t);
}

test('Cloche : les appels par la carte SIM, sans « vidéo », comptés comme les appels Papote', async () => {
  const julie = await banc.telephone('Julie');
  const { fid, tab } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  const marc = await banc.telephone('Marc');
  await g.rejoindre(julie, fid, marc, { email: 'marc@exemple.fr', prenom: 'Marc' });
  await marc.context.close();
  const membres = await g.liste(`families/${fid}/members`);
  const uJulie = membres.find((m) => m.email === 'julie@exemple.fr').id;
  const uMarc = membres.find((m) => m.email === 'marc@exemple.fr').id;
  const mamie = tab.callsUid || tab.tabletUid;
  const il = (min) => banc.admin.firestore.Timestamp.fromMillis(Date.now() - min * 60_000);
  // Une photo déjà vue, pour que la cloche ne soit pas vide sur la capture « avant ».
  await s.db.collection(`families/${fid}/posts`).add({
    type: 'reply', text: 'Merci pour les photos', authorUid: tab.tabletUid, authorName: 'Mamie Emma', createdAt: il(300),
  });
  await notifsArrivees(julie, ['Merci pour les photos']);
  await capture(julie, 'avant');
  await julie.page.click('#btn-bell');
  await g.attendreVue(julie, 'view-notifs');
  await g.retourAccueil(julie);
  // Les appels arrivent après ce passage : quelques secondes plus tard, dans l'ordre.
  await julie.page.waitForTimeout(8000);
  const vu = (sec) => banc.admin.firestore.Timestamp.fromMillis(Date.now() - sec * 1000);
  const appelSim = (sec, data) => s.db.collection(`families/${fid}/calls`).add({ sim: true, createdAt: vu(sec), endedAt: vu(sec), ...data });

  await appelSim(6, { callerUid: uMarc, callerName: 'Marc', calleeUid: null, calleeName: null, state: 'ended', answer: { uid: mamie } });
  await appelSim(5, { callerUid: mamie, callerName: 'Mamie Emma', calleeUid: uMarc, calleeName: 'Marc', state: 'ended', answer: { uid: uMarc, name: 'Marc' } });
  await appelSim(4, { callerUid: uMarc, callerName: 'Marc', calleeUid: null, calleeName: null, state: 'missed' });
  await appelSim(3, { callerUid: mamie, callerName: 'Mamie Emma', calleeUid: uMarc, calleeName: 'Marc', state: 'missed' });
  await appelSim(2, { callerUid: uJulie, callerName: 'Julie', calleeUid: null, calleeName: null, state: 'ended', answer: { uid: mamie } });
  await appelSim(1, { callerUid: mamie, callerName: 'Mamie Emma', calleeUid: uJulie, calleeName: 'Julie', state: 'ended', answer: { uid: uJulie, name: 'Julie' } });
  await notifsArrivees(julie, [
    'Marc a appelé Mamie Emma',
    'Mamie Emma a appelé Marc',
    'Mamie Emma n\'a pas répondu',
    'Marc n\'a pas répondu',
    'Vous avez appelé Mamie Emma',
    'Mamie Emma vous a appelé',
  ]);
  const tout = await julie.page.locator('#notifs').innerText();
  assert.ok(!/vidéo/.test(tout), `jamais « vidéo » pour un appel SIM : ${tout}`);
  // Comptent : les 4 appels entre Mamie et Marc (2 décrochés, 2 manqués). Pas ceux de Julie (son appel, et celui de
  // Mamie auquel elle a répondu elle-même), comme pour les appels Papote.
  assert.strictEqual(await badge(julie), '4', 'appels des autres comptés, pas les miens');
  // Ce qui était nouveau reste en gras pendant qu'on lit la page (Tanguy 18/12), même si le chiffre est remis à zéro ;
  // à la visite suivante, plus rien en gras.
  const enGras = () => julie.page.locator('#notifs li.fresh').count();
  await julie.page.click('#btn-bell');
  await g.attendreVue(julie, 'view-notifs');
  await julie.page.waitForTimeout(1500);
  assert.strictEqual(await badge(julie), null, 'chiffre remis à zéro');
  assert.strictEqual(await enGras(), 4, 'les 4 nouveaux en gras pendant la lecture');
  if (process.env.PAPOTE_CAPTURES) await julie.page.screenshot({ path: path.join(process.env.PAPOTE_CAPTURES, 'apres-nouveaux.png') });
  await g.retourAccueil(julie);
  await capture(julie, 'apres');
  await julie.page.click('#btn-bell');
  await g.attendreVue(julie, 'view-notifs');
  await julie.page.waitForTimeout(800);
  assert.strictEqual(await enGras(), 0, 'déjà vus : plus en gras');
  // « Mamie Emma a appelé Marc » touchée : propose de l'appeler, sans quitter la cloche (Tanguy, 31/12).
  await julie.page.locator('#notifs li', { hasText: 'Mamie Emma a appelé Marc' }).click();
  await julie.page.locator('.dialog-back:not(.closing) .dialog', { hasText: /^\s*Appeler Mamie Emma (par téléphone|en vidéo) \?/ }).waitFor();
  if (process.env.PAPOTE_CAPTURES) { await julie.page.waitForTimeout(550); await julie.page.screenshot({ path: path.join(process.env.PAPOTE_CAPTURES, 'cloche-appeler.png') }); }
  await g.repondre(julie, 'Annuler');
  assert.ok(await julie.page.locator('#view-notifs').isVisible(), 'toujours sur la cloche');
  banc.tolerer(julie, /Firestore|ERR_FAILED|net::|WebChannel|Notifications vues/);
});
