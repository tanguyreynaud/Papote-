// « Se déconnecter » retire ce téléphone des sonneries du compte (bug Tanguy 2026-11 : après un changement de
// compte, son téléphone sonnait pour les deux profils). Jeton de l'app Android simulé comme dans natif.test.js :
// page ouverte par l'app (referrer android-app://…) avec ?natif=<jeton>. Vraies règles Firestore.
// Hors ligne, la déconnexion se fait quand même (au plus ~3 s d'attente) ; le serveur rattrape
// (functions/jeton-unique.js, essayé dans les parcours serveur).

const test = require('node:test');
const assert = require('node:assert');
const banc = require('../banc');
const g = require('../gestes');

banc.brancher();

const NATIF = 'cJetonDuTel:APA91b' + 'N'.repeat(140);

async function jetons(fid, uid) {
  const d = await banc.s.db.doc(`families/${fid}/members/${uid}/private/push`).get();
  return d.exists ? d.data() : {};
}

// Julie connectée dans l'app Android : son jeton est rangé avec son compte.
async function julieDansLApp(email) {
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email, prenom: 'Julie' });
  const uid = (await g.liste(`families/${fid}/members`)).find((m) => m.email === email).id;
  await g.ouvrirParApp(julie, `?natif=${NATIF}`);
  await julie.page.locator('#tile-call').waitFor();
  await g.attendreBase(async () => ((await jetons(fid, uid)).natifs || []).includes(NATIF), 'jeton de l\'app rangé');
  await g.ouvrirProfil(julie);
  await g.attendreVue(julie, 'view-profile');
  return { julie, fid, uid };
}

const fenetresOuvertes = (t) => t.page.locator('.dialog-back:not(.closing) .dialog', { hasText: 'Se déconnecter' }).count();

test('Se déconnecter retire le jeton du téléphone ; un double appui ne fait qu\'une déconnexion', async () => {
  const { julie, fid, uid } = await julieDansLApp('julie.deco@exemple.fr');

  // Julie avait parlé à l'assistant : la conversation est gardée sur le téléphone (7 jours).
  await julie.page.evaluate(() => {
    localStorage.setItem('papote-support', JSON.stringify({ le: Date.now(), f: 'x', m: [{ role: 'user', content: 'Mon prélèvement ?' }, { role: 'assistant', content: 'Le 12.' }] }));
    localStorage.setItem('papote-support-contact', JSON.stringify({ nom: 'Julie', tel: '06 12 34 56 78' }));
    for (const c of ['demande', 'remarque', 'image']) sessionStorage.setItem(`papote-support-${c}`, 'x');
  });
  // Double appui : deux touchers coup sur coup sur « Se déconnecter » (avant que la fenêtre ne couvre le bouton).
  await julie.page.evaluate(() => {
    const b = document.querySelector('#view-profile [data-action="logout"]');
    b.click();
    b.click();
  });
  await julie.page.locator('.dialog-back:not(.closing) .dialog', { hasText: 'Se déconnecter' }).first().waitFor();
  assert.strictEqual(await fenetresOuvertes(julie), 1, 'une seule question');
  await g.repondre(julie, 'Se déconnecter');
  await g.attendreVue(julie, 'view-login');
  await julie.page.waitForTimeout(1000);
  assert.strictEqual(await fenetresOuvertes(julie), 0, 'pas de deuxième question après la déconnexion');
  await g.attendreVue(julie, 'view-login');
  assert.deepStrictEqual((await jetons(fid, uid)).natifs, [], 'ce téléphone ne sonne plus pour Julie');
  // La personne suivante sur ce téléphone ne relit pas la conversation de Julie avec l'assistant (passe sécurité du 04/12).
  assert.deepStrictEqual(await julie.page.evaluate(() => Object.keys(localStorage).concat(Object.keys(sessionStorage)).filter((k) => k.startsWith('papote-support'))), [], 'conversation avec l\'assistant effacée');

  // Annuler ne déconnecte pas et ne retire rien ; le bouton remarche ensuite.
  await g.seConnecter(julie, 'julie.deco@exemple.fr');
  await g.attendreVue(julie, 'view-home');
  await g.attendreBase(async () => ((await jetons(fid, uid)).natifs || []).includes(NATIF), 'jeton rangé à nouveau');
  await g.ouvrirProfil(julie);
  await julie.page.click('#view-profile [data-action="logout"]');
  await g.repondre(julie, 'Annuler');
  await julie.page.waitForTimeout(500);
  await g.attendreVue(julie, 'view-profile');
  assert.deepStrictEqual((await jetons(fid, uid)).natifs, [NATIF]);
  // L'appli Android oublie aussi ce qu'elle garde hors de la page (notifications, nom de la personne dans « Partager »).
  await julie.page.evaluate(() => { window.__oublis = 0; window.PapoteAndroid = { deconnexion: () => { window.__oublis += 1; } }; });
  await julie.page.click('#view-profile [data-action="logout"]');
  await g.repondre(julie, 'Se déconnecter');
  await g.attendreVue(julie, 'view-login');
  assert.strictEqual(await julie.page.evaluate(() => window.__oublis), 1);
  assert.deepStrictEqual((await jetons(fid, uid)).natifs, []);
});

test('Hors ligne : la déconnexion se fait quand même, sans attendre le réseau', async () => {
  const { julie, fid, uid } = await julieDansLApp('julie.horsligne@exemple.fr');
  await julie.context.setOffline(true);
  await julie.page.click('#view-profile [data-action="logout"]');
  const debut = Date.now();
  await g.repondre(julie, 'Se déconnecter');
  await g.attendreVue(julie, 'view-login', 10_000);
  const duree = Date.now() - debut;
  assert.ok(duree < 8000, `déconnecté en ${duree} ms`);
  // Le retrait n'a pas pu partir : le jeton est encore là (le serveur le retirera quand un autre compte l'inscrira).
  assert.deepStrictEqual((await jetons(fid, uid)).natifs, [NATIF]);
  // Toujours déconnecté après un redémarrage de l'app, même sans réseau.
  await julie.context.setOffline(false);
  await julie.page.reload();
  await g.attendreVue(julie, 'view-login', 30_000);
});

// Choix de Tanguy, 31/12 : le rappel ajouté sans réseau était perdu sans un mot.
test('Rappel ajouté sans réseau, puis « Se déconnecter » : la fenêtre prévient qu\'il sera perdu ; une fois parti, plus rien', async () => {
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  banc.tolerer(julie, /ERR_INTERNET_DISCONNECTED|ERR_FAILED|Could not reach Cloud Firestore|WebChannelConnection|net::|internet|hors ligne|Failed to fetch|Load failed|offline|unavailable/i);
  const question = async () => {
    await julie.page.evaluate(() => document.querySelector('[data-action=logout]').click());
    const f = julie.page.locator('.dialog-back:not(.closing) .dialog', { hasText: 'Se déconnecter de Papote' });
    await f.waitFor();
    const texte = await f.innerText();
    await f.getByRole('button', { name: 'Annuler' }).click();
    await f.waitFor({ state: 'detached' });
    return texte;
  };
  assert.doesNotMatch(await question(), /sera perdu/);
  await g.ouvrirTuile(julie, 'agenda');
  await g.reseau(julie, true);
  await julie.page.click('#add-reminder');
  await julie.page.fill('#rem-title', 'Cachet du soir');
  await julie.page.click('#btn-reminder');
  await julie.page.locator('#sheet-reminder').waitFor({ state: 'hidden' });
  assert.match(await question(), /Un changement n'est pas encore enregistré\. Il sera perdu\./);
  await g.reseau(julie, false);
  await g.attendreBase(async () => (await g.liste(`families/${fid}/reminders`)).length === 1, 'rappel parti', 60_000);
  assert.doesNotMatch(await question(), /sera perdu/);
});
