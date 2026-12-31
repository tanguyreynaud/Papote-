// Chaque geste qui répond « c'est fait » (Tanguy, 25/12, deuxième passe : un message affirmé doit être prouvé), essayé
// trois fois : téléphone sans réseau, serveur qui refuse, téléphone à la mauvaise heure. Sans réseau ou refusé, l'appli
// ne dit jamais que c'est fait et la base n'a pas bougé ; à la mauvaise heure, elle le dit et c'est vrai.
// Un nouveau geste s'ajoute dans GESTES : { nom, faire, dit (le mot de réussite), fait (la preuve dans la base) }.

const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const banc = require('../banc');
const g = require('../gestes');

const { s } = banc;
banc.brancher();

const REGLES = fs.readFileSync(path.join(__dirname, '..', '.regles', 'firestore.rules'), 'utf8');
// Tout se lit, plus rien ne s'écrit.
const REFUS = REGLES.replace(/allow ([a-z, ]+):\s*if/g, (tout, droits) => {
  const lire = droits.split(',').map((d) => d.trim()).filter((d) => ['read', 'get', 'list'].includes(d));
  return `${lire.length === droits.split(',').length ? '' : `allow ${droits}: if false; `}${lire.length ? `allow ${lire.join(', ')}: if` : 'allow delete: if false &&'}`;
});
async function regles(content) {
  const hote = process.env.FIRESTORE_EMULATOR_HOST || '127.0.0.1:8087';
  const r = await fetch(`http://${hote}/emulator/v1/projects/${banc.PROJET}/databases/europe:securityRules`, {
    method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ rules: { files: [{ name: 'firestore.rules', content }] } }),
  });
  assert.ok(r.ok, `règles de l'émulateur : ${r.status} ${await r.text()}`);
}
test.beforeEach(() => regles(REGLES));
test.after(() => regles(REGLES).catch(() => {}));

/** Tout ce que l'appli dit : petits mots, fenêtres et lignes d'erreur. */
const ecouter = (t) => t.page.evaluate(() => {
  window.__dits = [];
  const noter = (x) => { const m = String(x || '').replace(/\s+/g, ' ').trim(); if (m && window.__dits.at(-1) !== m) window.__dits.push(m); };
  new MutationObserver(() => {
    for (const d of document.querySelectorAll('.dialog-back:not(.closing) .dialog')) noter(d.innerText);
    const mot = document.getElementById('toast');
    if (mot && !mot.hidden) noter(mot.textContent);
  }).observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['hidden'] });
});
const dits = (t) => t.page.evaluate(() => window.__dits);

/** Ferme ce qui est ouvert, sans rien confirmer. */
async function ranger(t) {
  for (let i = 0; i < 5; i++) {
    const b = t.page.locator('.dialog-back:not(.closing) .dialog button').filter({ hasText: /^(Fermer|OK|Annuler|Garder|Plus tard|J'ai compris)$/ }).first();
    if (!await b.isVisible().catch(() => false)) break;
    await t.page.waitForTimeout(560);
    await b.click().catch(() => {});
    await t.page.waitForTimeout(400);
  }
  for (const b of await t.page.locator('.setting-cancel:visible').all()) await b.click().catch(() => {});
}

/**
 * Touche un bouton et attend que SA fenêtre parte. g.repondre attend qu'il n'en reste aucune : ici le refus s'affiche
 * aussitôt dans une autre, et chaque réponse coûtait 30 s (fichier entier coupé à 600 s par la CI, 26/12).
 */
async function repondre(t, libelle) {
  const fenetre = await t.page.locator('.dialog-back:not(.closing)', { has: t.page.locator('button', { hasText: libelle }) }).first().elementHandle();
  await t.page.waitForFunction(() => performance.now() - (window.__dernierToucher ?? -Infinity) >= 520, null, { timeout: 2000 });
  await t.page.locator('.dialog-back:not(.closing) .dialog button', { hasText: libelle }).first().click();
  // Partie, ou la même fenêtre attend ou dit le résultat (29/12 : question, attente et réponse au même endroit).
  await t.page.waitForFunction((f) => !f.isConnected || f.classList.contains('closing')
    || !!f.querySelector('.dialog[aria-busy=true], .dialog-fait, .dialog-sobre, .dialog-rate') || f.matches('.dialog-fait, .dialog-sobre, .dialog-rate'), fenetre);
}

const membre = (t, prenom) => t.page.click(`button[aria-label="Actions pour ${prenom}"]`);
const reglage = async (t, carte, remplir) => {
  await t.page.click(`#${carte} .setting-modify`);
  await remplir();
  await t.page.click(`[data-reglage="${carte}"] button[type=submit]`);
};
// Retour à l'accueil d'où que l'on soit (page ouverte par une autre : deux flèches à toucher).
async function accueil(t) {
  for (let i = 0; i < 4 && !await t.page.locator('#view-home').isVisible(); i++) {
    const maison = t.page.locator('.nav-item[data-tab="home"]');
    if (await maison.isVisible()) await maison.click();
    else await t.page.locator('.page-head .back').filter({ visible: true }).first().click({ timeout: 3000 }).catch(() => {});
    await t.page.waitForTimeout(700);
  }
}
const pageInviter = async (t) => { await t.page.click('#btn-invite'); await g.attendreVue(t, 'view-invite'); };
const GESTES = [
  { nom: 'Rendre Paul responsable', aller: g.ouvrirFamille, dit: null,
    faire: async (t) => { await membre(t, 'Paul'); await repondre(t, 'Rendre responsable'); await repondre(t, 'Rendre responsable'); },
    fait: async (f) => ((await g.lire(`families/${f.fid}`)).admins || []).includes(f.paul) },
  { nom: 'Annuler une invitation', aller: pageInviter, dit: /Invitation annulée/,
    faire: async (t) => { await t.page.locator('#invitations-sent li', { hasText: 'lea@exemple.fr' }).locator('button.invitation-annuler').click(); await repondre(t, 'Oui, annuler'); },
    fait: async (f) => !(await g.liste(`families/${f.fid}/invitations`)).length },
  { nom: 'Changer le code famille', aller: pageInviter, dit: /Nouveau code famille/,
    faire: async (t) => { await t.page.evaluate(() => { document.getElementById('btn-new-code').click(); }); await repondre(t, 'Changer'); },
    fait: async (f) => (await g.lire(`families/${f.fid}`)).code !== f.code },
  { nom: 'Alerte d\'inactivité à 3 jours', aller: (t) => g.ouvrirTuile(t, 'settings').then(() => g.panneau(t, 'tablette')), dit: /Alerte enregistrée|C'est fait/,
    faire: (t) => reglage(t, 'alerte-pas-vue-card', () => g.choisirDansListe(t, '#form-alerte-pas-vue .liste-papote', '3 jours')),
    fait: async (f) => (await g.lire(`families/${f.fid}`)).alertePasVueJours === 3 },
  { nom: 'Changer mon prénom', aller: g.ouvrirProfil, dit: /Prénom enregistré/,
    faire: (t) => reglage(t, 'my-name-card', () => t.page.fill('#my-name', 'Juliette')),
    fait: async (f) => (await g.lire(`families/${f.fid}/members/${f.julie}`)).name === 'Juliette' },
  { nom: 'Supprimer une photo', aller: (t) => g.ouvrirTuile(t, 'photos'), dit: /Photo supprimée/,
    faire: async (t) => { await t.page.locator('#photos li.shot', { hasText: 'Plage' }).locator('button.del').click(); await repondre(t, 'Supprimer'); },
    fait: async (f) => !(await g.liste(`families/${f.fid}/posts`)).some((p) => p.text === 'Plage') },
  { nom: 'Inviter Marc par e-mail', aller: pageInviter, dit: /Invitation (envoyée|prête)/,
    faire: async (t) => { await t.page.fill('#invite-email', 'marc@exemple.fr'); await t.page.locator('#invite-email').press('Enter'); await repondre(t, 'Inviter'); },
    fait: async (f) => (await g.liste(`families/${f.fid}/invitations`)).some((i) => i.email === 'marc@exemple.fr') },
  { nom: 'Supprimer un rappel', aller: (t) => g.ouvrirTuile(t, 'agenda'), dit: /Rappel supprimé/,
    faire: async (t) => { await t.page.click('#reminders .member-more'); await repondre(t, 'Supprimer'); await t.page.locator('.dialog', { hasText: 'Supprimer le rappel' }).waitFor(); await repondre(t, 'Supprimer'); },
    fait: async (f) => !(await g.liste(`families/${f.fid}/reminders`)).length },
  { nom: 'Retirer Paul', aller: g.ouvrirFamille, dit: /ne fait plus partie/,
    faire: async (t) => { await membre(t, 'Paul'); await repondre(t, 'Retirer de la famille'); await repondre(t, 'Retirer'); },
    fait: async (f) => !(await g.liste(`families/${f.fid}/members`)).some((m) => m.id === f.paul) },
];

// Un geste raté n'empêche pas d'essayer les suivants : tous les ratés sont dits à la fin.
async function suivre(rates, nom, essai) {
  try { await essai(); } catch (e) { rates.push(`${nom} : ${e.message.slice(0, 500)}`); }
}

async function preparer(avant = async () => {}) {
  const julie = await banc.telephone('Julie');
  await avant(julie);
  const { fid } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  const membres = await g.liste(`families/${fid}/members`);
  const uid = membres.find((m) => m.email === 'julie@exemple.fr').id;
  const ref = s.db.doc(`families/${fid}/members/paul-essai`);
  await ref.set({ name: 'Paul', role: 'famille', status: 'active', email: 'paul@exemple.fr', uid: 'paul-essai', joinedAt: s.Timestamp.now(), telephone: '0611111111' });
  await s.db.doc(`families/${fid}/invitations/lea@exemple.fr`).set({ email: 'lea@exemple.fr', createdBy: uid, createdAt: s.Timestamp.fromMillis(Date.now() - 86400e3) });
  await s.db.collection(`families/${fid}/reminders`).add({ title: 'Doliprane', kind: 'medicament', time: '10:30', repeat: 'daily', createdBy: 'Julie', auteur: uid, createdAt: s.Timestamp.now() });
  await s.db.collection(`families/${fid}/posts`).add({ type: 'photo', text: 'Plage', authorUid: uid, authorName: 'Julie', createdAt: s.FieldValue.serverTimestamp(), seenAt: null,
    thumb: `data:image/jpeg;base64,${(await banc_photo()).toString('base64')}` });
  await s.calme();
  return { t: julie, fid, julie: uid, paul: 'paul-essai', code: (await g.lire(`families/${fid}`)).code };
}
async function banc_photo() { const p = await g.photo({ texte: 'Plage' }); return typeof p === 'string' ? fs.readFileSync(p) : p.buffer || p; }

// Ce que l'appli répond quand rien n'est fait.
const REPONSE = /Réessayer|Pas enregistré|n'a pas pu|a échoué|Pas de réseau/i;
const BRUIT = /permission|false for '|insufficient|Could not reach|WebChannel|net::|Failed to load resource|access control|Failed to fetch|Load failed|offline|unavailable|internet|hors ligne|Pas de réseau|refus|Unexpected state|INTERNAL|failed-precondition/i;

for (const [mode, couper] of [
  ['sans réseau', async (f) => { await g.reseau(f.t, true); }],
  ['serveur qui refuse', async (f) => {
    await regles(REFUS);
    await f.t.context.route((u) => /\/[a-z][A-Za-z]+$/.test(u.pathname) && !/google\.firestore|identitytoolkit|securetoken/.test(u.href), (r) => (
      r.request().method() === 'POST' && /^\{"data"/.test(r.request().postData() || '')
        ? r.fulfill({ status: 403, headers: { 'access-control-allow-origin': '*' }, contentType: 'application/json', body: JSON.stringify({ error: { status: 'PERMISSION_DENIED', message: 'refus' } }) })
        : r.fallback()));
  }],
]) {
  test(`${mode} : aucun geste n'est dit fait, et chacun a une réponse`, { timeout: 500_000 }, async () => {
    const f = await preparer();
    const rates = [];
    for (const geste of GESTES) {
      await suivre(rates, geste.nom, async () => {
        await accueil(f.t);
        await geste.aller(f.t);
        if (geste === GESTES[0]) await couper(f);
        await ecouter(f.t);
        await geste.faire(f.t);
        // La réponse, 25 s au plus (le serveur muet est dit au bout de 15).
        await f.t.page.waitForFunction((m) => window.__dits.some((x) => new RegExp(m, 'i').test(x)), REPONSE.source, { timeout: 25_000 }).catch(() => {});
        await f.t.page.waitForTimeout(1500);
        const mots = await dits(f.t);
        console.log(`[${mode}] ${geste.nom} : ${JSON.stringify(mots.slice(-2))}`);
        if (geste.dit) assert.ok(!mots.some((m) => geste.dit.test(m)), `dit comme fait : ${JSON.stringify(mots)}`);
        assert.ok(mots.some((m) => REPONSE.test(m)), `aucune réponse claire : ${JSON.stringify(mots)}`);
        assert.strictEqual(await geste.fait(f), false, 'la base n\'a pas bougé');
        await ranger(f.t);
      });
    }
    banc.tolerer(f.t, BRUIT);
    assert.deepStrictEqual(rates, []);
    if (mode === 'sans réseau') await g.reseau(f.t, false);
  });
}

test('Panne de Papote notée par le serveur (beaucoup de tablettes muettes ensemble) : l\'accueil ne met pas la tablette de Mamie en cause', async () => {
  const f = await preparer();
  const tab = (await g.liste(`families/${f.fid}/members`)).find((m) => m.role === 'tablette');
  const ref = s.db.doc(`families/${f.fid}/members/${tab.id}`);
  await ref.update({ lastOnline: s.Timestamp.fromMillis(Date.now() - 5 * 3600e3), alerteType: 'silence', alerteRetenue: { le: s.Timestamp.now(), vueLe: s.Timestamp.now(), dite: false } });
  await f.t.page.locator('#activity.calme', { hasText: 'Plusieurs tablettes ne répondent plus' }).waitFor();
  assert.doesNotMatch(await f.t.page.locator('#activity').innerText(), /La tablette ne répond plus/);
  await f.t.page.click('#activity');
  assert.match(await g.texteFenetre(f.t), /sans doute de Papote/);
  await g.repondre(f.t, 'OK').catch(() => ranger(f.t));
  // La panne est finie, la sienne reste muette : le message habituel.
  await ref.update({ alerteRetenue: null });
  await f.t.page.locator('#activity.warn', { hasText: 'La tablette ne répond plus' }).waitFor();
});

test('téléphone en avance de 40 minutes : chaque geste est dit fait, et l\'est vraiment', { timeout: 500_000 }, async () => {
  const rates = [];
  const f = await preparer((t) => t.context.addInitScript((ecart) => {
    const Vraie = Date;
    window.Date = class extends Vraie { constructor(...a) { if (a.length) super(...a); else super(Vraie.now() + ecart); } static now() { return Vraie.now() + ecart; } };
  }, 40 * 60e3));
  for (const geste of GESTES) {
    await suivre(rates, geste.nom, async () => {
      await accueil(f.t);
      await geste.aller(f.t);
      await ecouter(f.t);
      await geste.faire(f.t);
      await g.attendreBase(() => geste.fait(f), geste.nom);
      if (geste.dit) await f.t.page.waitForFunction((m) => window.__dits.some((x) => new RegExp(m).test(x)), geste.dit.source, { timeout: 40_000 });
      await ranger(f.t);
    });
  }
  assert.deepStrictEqual(rates, []);
});
