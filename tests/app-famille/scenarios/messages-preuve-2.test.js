// Suite de messages-preuve (Tanguy, 25/12 : un message affirmé doit être prouvé) : ce que l'appli dit quand la preuve
// arrive tard, jamais, ou se perd en route. Retour de Stripe, réglage refusé après coup, code du SMS, compte supprimé.

const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const banc = require('../banc');
const g = require('../gestes');

const { s } = banc;
banc.brancher();

const REGLES = fs.readFileSync(path.join(__dirname, '..', '.regles', 'firestore.rules'), 'utf8');
async function regles(content) {
  const hote = process.env.FIRESTORE_EMULATOR_HOST || '127.0.0.1:8087';
  const r = await fetch(`http://${hote}/emulator/v1/projects/${banc.PROJET}/databases/europe:securityRules`, {
    method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ rules: { files: [{ name: 'firestore.rules', content }] } }),
  });
  assert.ok(r.ok, `règles de l'émulateur : ${r.status} ${await r.text()}`);
}
test.beforeEach(() => regles(REGLES)); // aussi après un essai raté en plein refus
test.after(() => regles(REGLES).catch(() => {}));

const ECRITURES = /Firestore\/Write\//;
const BRUIT = /permission|false for '|Could not reach|WebChannel|net::|Failed to load resource|access control|Failed to fetch|Load failed|internal|INTERNAL|CORS/i;

async function famille(email) {
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email, prenom: 'Julie' });
  const uid = (await g.liste(`families/${fid}/members`)).find((m) => m.email === email).id;
  return { julie, fid, uid, ref: s.db.doc(`families/${fid}`) };
}
const fenetre = (t, mot) => t.page.locator('.dialog-back:not(.closing) .dialog', { hasText: mot });

for (const { nom, retour, pasNote, note, fait, enCours } of [
  { nom: 'Passer au prélèvement', retour: '?sepa=ok', pasNote: { paiement: { moyen: 'carte' } }, note: () => ({ paiement: { moyen: 'sepa' } }),
    fait: 'prochains mois seront prélevés', enCours: 'demande de prélèvement est en cours' },
  { nom: 'Payer à la place d\'un proche', retour: '?payeur=ok', pasNote: { payeurUid: 'un-autre' }, note: (uid) => ({ payeurUid: uid }),
    fait: 'vous payez maintenant', enCours: 'changement de payeur est en cours' },
]) {
  test(`${nom} : « c'est noté » seulement quand le serveur l'a noté, sinon « en cours »`, async () => {
    const { julie, uid, ref } = await famille('julie@exemple.fr');
    await ref.update(pasNote);
    await julie.page.goto(`${banc.origine}/${retour}`);
    await fenetre(julie, enCours).waitFor({ timeout: 45_000 });
    assert.ok(!await fenetre(julie, fait).isVisible(), 'rien n\'est noté : pas dit comme fait');
    await g.repondre(julie, 'OK');
    // Le serveur l'écrit pendant que l'appli attend.
    await julie.page.goto(`${banc.origine}/${retour}`);
    await g.attendreVue(julie, 'view-home', 30_000);
    await ref.update(note(uid));
    await fenetre(julie, fait).waitFor({ timeout: 15_000 });
  });
}

test('Réglage gardé par le téléphone puis refusé par le serveur : c\'est dit, au lieu de rester « enregistré dès son retour »', async () => {
  const { julie, fid, uid } = await famille('julie@exemple.fr');
  await g.ouvrirProfil(julie);
  await julie.context.route(ECRITURES, (r) => r.abort());
  await julie.page.click('#my-name-card .setting-modify');
  await julie.page.fill('#my-name', 'Juliette');
  await julie.page.click('[data-reglage="my-name-card"] button[type=submit]');
  await julie.page.waitForFunction(() => (window.__toastsVus || []).some((v) => /enregistré dès son retour/.test(v.texte)), null, { timeout: 30_000 });
  await regles(REGLES.replace(/allow ([a-z, ]*(?:write|create|update|delete)[a-z, ]*):\s*if/g, (tout, d) => (/read|get|list/.test(d) ? tout : `allow ${d}: if false &&`)));
  await julie.context.unroute(ECRITURES);
  await julie.page.waitForFunction(() => (window.__toastsVus || []).some((v) => /dernier changement n'a pas pu être enregistré/.test(v.texte)), null, { timeout: 60_000 });
  assert.strictEqual((await g.lire(`families/${fid}/members/${uid}`)).name, 'Julie');
  banc.tolerer(julie, BRUIT);
});

test('Envoi qui attend alors que le téléphone a de nouveau du réseau : jamais « Pas de réseau »', async () => {
  const { julie, fid } = await famille('julie@exemple.fr');
  await g.ouvrirTuile(julie, 'messages');
  await julie.page.fill('#message-text', 'Bisous');
  // Un trou d'un instant, pile au toucher : le message est mis en attente, mais le réseau est déjà revenu.
  await julie.page.evaluate(() => {
    let ligne = false;
    Object.defineProperty(Navigator.prototype, 'onLine', { get: () => ligne, configurable: true });
    window.__toastsVus = [];
    document.getElementById('btn-message').click();
    ligne = true;
  });
  await g.toast(julie, 'Pas encore envoyé. Nouvel essai automatique dans un instant.');
  assert.ok(!(await julie.page.evaluate(() => window.__toastsVus.map((v) => v.texte))).some((m) => /Pas de réseau/.test(m)));
  // Et il part vraiment tout seul.
  await julie.page.evaluate(() => window.dispatchEvent(new Event('online')));
  await g.attendreBase(async () => (await g.liste(`families/${fid}/posts`)).some((p) => p.text === 'Bisous'), 'message parti');
  banc.tolerer(julie, BRUIT);
});

test('Code du SMS, le serveur se trompe : « n\'a pas pu être vérifié », jamais « Pas de connexion » ni « Code faux »', async () => {
  const { ref } = await famille('julie@exemple.fr');
  const paul = await banc.telephone('Paul');
  await g.ouvrir(paul, `?code=${(await ref.get()).get('code')}`);
  await g.seConnecter(paul, 'paul.code@exemple.fr');
  await paul.context.route('**/demanderCodeTelephone', (r) => r.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*' }, contentType: 'application/json', body: JSON.stringify({ result: { ok: true } }) }));
  await paul.context.route('**/verifierCodeTelephone', (r) => r.fulfill({ status: 500, headers: { 'access-control-allow-origin': '*' }, contentType: 'application/json', body: JSON.stringify({ error: { status: 'INTERNAL', message: 'INTERNAL' } }) }));
  await g.remplirMoi(paul, { prenom: 'Paul', genre: 'homme', code: null });
  const vue = paul.page.locator('#view-moi-tel:not([hidden])');
  await vue.waitFor({ timeout: 15_000 });
  await paul.page.fill('#moi-code', '123456');
  await paul.page.click('#moi-code-valider');
  await paul.page.locator('#view-moi-tel', { hasText: 'Le code n\'a pas pu être vérifié' }).waitFor({ timeout: 15_000 });
  assert.doesNotMatch(await vue.innerText(), /Pas de connexion|Code faux|pas le bon code/);
  banc.tolerer(paul, BRUIT);
});

test('Compte supprimé mais réponse perdue : « Votre compte est supprimé », pas « n\'a pas pu être supprimé »', async () => {
  const leo = await banc.telephone('Léo');
  await g.inscrire(leo, 'leo.perdu@exemple.fr', 'Léo', { genre: 'homme' });
  await leo.page.evaluate(() => {
    window.__dits = [];
    new MutationObserver(() => { for (const d of document.querySelectorAll('.dialog')) window.__dits.push(d.innerText); }).observe(document.body, { childList: true, subtree: true });
  });
  // Le serveur fait le travail, sa réponse n'arrive jamais.
  await leo.page.route('**/supprimerMonCompte', async (r) => { if (r.request().method() === 'POST') await r.fetch().catch(() => {}); else { await r.continue(); return; } await r.abort('connectionreset'); });
  await g.attendreVue(leo, 'view-join');
  await leo.page.click('#join-supprimer');
  await g.repondre(leo, 'Supprimer');
  await g.fait(leo, 'Votre compte est supprimé');
  assert.ok(!(await leo.page.evaluate(() => window.__dits)).some((d) => /n'a pas pu être supprimé/.test(d)));
  banc.tolerer(leo, BRUIT);
});
