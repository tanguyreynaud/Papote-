// Agenda : rappels (tous les jours, certains jours, une fois), modification, pause, confirmation de Mamie,
// anniversaires (celui donné à l'inscription, ajout, date impossible), suppression, rappels passés effacés.

const test = require('node:test');
const assert = require('node:assert');
const banc = require('../banc');
const g = require('../gestes');
const tablette = require('../tablette');

const { s } = banc;

banc.brancher();

const jour = (decalage = 0) => {
  const d = new Date();
  d.setDate(d.getDate() + decalage);
  return d.toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' }); // comme la page (le PC ou le serveur de tests peut être en UTC)
};

async function ouvrirAjout(t) {
  await t.page.click('#add-reminder');
  await t.page.locator('#sheet-reminder').waitFor({ state: 'visible' });
}

// L'instant où il est cette heure-là à Paris.
const aParis = (cle, h) => { const u = new Date(`${cle}T${h}:00Z`); return new Date(2 * u.getTime() - new Date(u.toLocaleString('sv-SE', { timeZone: 'Europe/Paris' }).replace(' ', 'T') + 'Z')); };
test('Rappel : un rendez-vous déplacé par un autre pendant que l\'appli était fermée n\'est pas effacé à la réouverture', async () => {
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  const uid = (await g.liste(`families/${fid}/members`)).find((m) => m.email === 'julie@exemple.fr').id;
  const ref = s.db.doc(`families/${fid}/reminders/rdv`);
  await ref.set({ title: 'Docteur', kind: 'rdv', time: '23:55', repeat: 'once', date: jour(0), days: [], avanceMin: 15, finLe: null, createdBy: 'Julie', auteur: uid, createdAt: new Date(), lastAck: null });
  await g.ouvrirTuile(julie, 'agenda');
  await julie.page.locator('#reminders li', { hasText: 'Docteur' }).waitFor();
  await julie.page.waitForTimeout(1000);
  await g.fermerAppli(julie);
  await ref.update({ date: jour(5) });
  await julie.page.clock.setFixedTime(aParis(jour(1), '12:00'));
  await g.ouvrir(julie);
  await g.attendreVue(julie, 'view-home');
  await julie.page.waitForTimeout(4000);
  // La copie du téléphone disait « hier » : effacé sans attendre la réponse du serveur, Mamie n'aurait jamais été prévenue.
  assert.ok((await ref.get()).exists, 'le rendez-vous déplacé est toujours là');
  // Vraiment passé, dit par le serveur : effacé tout seul, comme avant.
  await ref.update({ date: jour(0) });
  await g.attendreBase(async () => !(await ref.get()).exists, 'rendez-vous passé effacé');
});

test('Rappel : réseau lent, fenêtre refermée pendant l\'enregistrement puis ouverte sur un autre rappel', async () => {
  const julie = await banc.telephone('Julie');
  const p = julie.page;
  const { fid } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  const uid = (await g.liste(`families/${fid}/members`)).find((m) => m.email === 'julie@exemple.fr').id;
  for (const [id, title] of [['a', 'Gouttes'], ['b', 'Cachet']]) {
    await s.db.doc(`families/${fid}/reminders/${id}`).set({ title, kind: 'medicament', time: '08:00', repeat: 'daily', date: null, days: [], avanceMin: 15, finLe: null, createdBy: 'Julie', auteur: uid, createdAt: new Date(), lastAck: null });
  }
  await g.ouvrirTuile(julie, 'agenda');
  const toucher = async (titre) => {
    await p.locator('#reminders li', { hasText: titre }).locator('.reminder-title').click();
    await p.locator('#sheet-reminder').waitFor({ state: 'visible' });
  };
  await toucher('Cachet');
  let lacher;
  const attente = new Promise((r) => { lacher = r; });
  await p.route((u) => /Firestore\/Write/.test(u.pathname), async (r) => { await attente; return r.fallback(); });
  await p.fill('#rem-time', '09:00');
  await p.click('#btn-reminder');
  await p.waitForTimeout(600);
  await p.click('#reminder-close');
  await p.locator('#sheet-reminder').waitFor({ state: 'hidden' });
  await toucher('Gouttes');
  await p.fill('#rem-title', 'Gouttes du soir');
  lacher();
  await g.toast(julie, 'Rappel modifié');
  await p.waitForTimeout(500);
  assert.strictEqual(await p.inputValue('#rem-title'), 'Gouttes du soir', 'ce qui est tapé reste');
  await p.click('#btn-reminder');
  await p.locator('#sheet-reminder').waitFor({ state: 'hidden' });
  // Avant : un troisième rappel, « Gouttes » en double, donc deux sonneries pour le même médicament.
  const lire = async () => (await g.liste(`families/${fid}/reminders`)).map((r) => `${r.title} ${r.time}`).sort();
  await g.attendreBase(async () => (await lire()).includes('Gouttes du soir 08:00'), 'deuxième changement écrit');
  assert.deepStrictEqual(await lire(), ['Cachet 09:00', 'Gouttes du soir 08:00']);
});

// ---------- 4e passe (01/01) : ce qui pourrait doubler ou faire rater un médicament ----------
const RESEAU = /net::ERR|Could not reach Cloud Firestore|WebChannelConnection|Failed to load resource/;
async function avecRappels(rappels) {
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  const uid = (await g.liste(`families/${fid}/members`)).find((m) => m.email === 'julie@exemple.fr').id;
  const ref = (id) => s.db.doc(`families/${fid}/reminders/${id}`);
  for (const [id, r] of Object.entries(rappels)) {
    await ref(id).set({ title: 'Gouttes', kind: 'medicament', time: '08:00', repeat: 'daily', date: null, days: [], avanceMin: 15, finLe: null, createdBy: 'Julie', auteur: uid, createdAt: new Date(), lastAck: null, ...r });
  }
  await g.ouvrirTuile(julie, 'agenda');
  const ligne = (titre) => julie.page.locator('#reminders li', { hasText: titre });
  const modifier = async (titre) => { await ligne(titre).locator('.reminder-title').click(); await julie.page.locator('#sheet-reminder').waitFor({ state: 'visible' }); };
  return { julie, p: julie.page, ref, ligne, modifier, lire: () => g.liste(`families/${fid}/reminders`) };
}

test('Rappel : appli fermée pendant l\'enregistrement, il est ajouté une seule fois et « Nouveau rappel » ne revient pas rempli', async () => {
  const { julie, p, lire } = await avecRappels({});
  let retenues = 0;
  await p.route((u) => /Firestore\/Write/.test(u.pathname), () => { retenues++; }); // ne répond jamais
  await ouvrirAjout(julie);
  await p.fill('#rem-title', 'Cachet du cœur');
  await p.click('#btn-reminder');
  await g.attendreBase(() => retenues > 0, 'écriture commencée');
  await p.waitForTimeout(400);
  await g.fermerAppli(julie);
  await g.ouvrir(julie);
  await g.attendreBase(async () => (await lire()).length === 1, 'rappel parti à la réouverture', 30_000);
  await julie.page.waitForTimeout(3000);
  if (process.env.PAPOTE_CAPTURES) await julie.page.screenshot({ path: `${process.env.PAPOTE_CAPTURES}/rouverte.png` });
  assert.strictEqual(await julie.page.locator('#sheet-reminder').isVisible(), false, 'pas de fenêtre remplie, prête à l\'ajouter une 2e fois');
  if (await g.vue(julie) !== 'view-agenda') await g.ouvrirTuile(julie, 'agenda');
  await ouvrirAjout(julie);
  assert.strictEqual(await julie.page.inputValue('#rem-title'), '', 'rien à reprendre');
  banc.tolerer(julie, RESEAU);
});

test('Rappel : « Enregistrer » touché deux fois sans rien changer n\'ajoute pas un 2e médicament', async () => {
  const { p, modifier, lire } = await avecRappels({ a: {} });
  await modifier('Gouttes');
  await p.evaluate(() => { const b = document.getElementById('btn-reminder'); b.click(); return new Promise((r) => { setTimeout(() => { b.click(); r(); }, 0); }); });
  await p.locator('#sheet-reminder').waitFor({ state: 'hidden' });
  await p.waitForTimeout(1500);
  assert.strictEqual((await lire()).length, 1);
  assert.strictEqual(await p.locator('#view-agenda').isVisible(), true, 'toujours sur les rappels');
});

test('Rappel : « Mettre en pause » pendant qu\'un autre proche le met en pause ne le fait pas repartir ; heure changée pendant le choix', async () => {
  const { julie, p, ref, ligne } = await avecRappels({ a: {} });
  const pause = { enPauseJusquau: '9999-12-31' };
  await ligne('Gouttes').locator('.member-more').click();
  await ref('a').update(pause);
  await ligne('Gouttes').locator('.pause-note').waitFor();
  await g.repondre(julie, 'Mettre en pause');
  await p.waitForTimeout(1500);
  assert.strictEqual((await ref('a').get()).get('enPauseJusquau'), pause.enPauseJusquau, 'toujours en pause');
  await p.locator('.dialog', { hasText: 'vient d\'être mis en pause' }).waitFor();
  await g.repondre(julie, 'OK');
  await p.locator('.dialog-back').waitFor({ state: 'detached' });

  // Le jour à sauter était calculé pour 8 h ; un autre proche passe le rappel à 20 h pendant le choix.
  await ref('a').update({ enPauseJusquau: null });
  await ligne('Gouttes').locator('.pause-note').waitFor({ state: 'detached' });
  await ligne('Gouttes').locator('.member-more').click();
  await g.repondre(julie, 'Mettre en pause', { suite: true });
  await p.locator('.dialog-back:not(.closing) .dialog button', { hasText: '1 semaine' }).waitFor();
  await ref('a').update({ time: '20:00' });
  await ligne('Gouttes').filter({ hasText: 'à 20 h' }).waitFor();
  await g.repondre(julie, /^Seulement /);
  await p.locator('.dialog', { hasText: 'vient d\'être modifié par un autre proche' }).waitFor();
  assert.ok(!(await ref('a').get()).get('enPauseJusquau'), 'rien n\'est sauté d\'après l\'ancienne heure');
});

test('Rappel : jour sauté gardé quand l\'heure change ; heure avancée à un moment déjà passé, c\'est dit', async () => {
  const { julie, p, ref, ligne, modifier } = await avecRappels({ a: { enPauseJusquau: jour(2), pauseUneFois: true }, b: { title: 'Cachet', time: '18:00' }, c: { title: 'Docteur', kind: 'rdv', repeat: 'once', date: jour(9), time: '10:00', enPauseJusquau: jour(7) } });
  const capture = async (nom) => { if (process.env.PAPOTE_CAPTURES) { await p.waitForTimeout(550); await p.screenshot({ path: `${process.env.PAPOTE_CAPTURES}/${nom}.png` }); } };
  await p.clock.setFixedTime(aParis(jour(1), '12:00'));
  await p.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  // Demain sauté (opération, par exemple), puis 8 h devient 9 h : demain reste sauté.
  await modifier('Gouttes');
  await p.fill('#rem-time', '09:00');
  await p.click('#btn-reminder');
  await g.attendreBase(async () => (await ref('a').get()).get('time') === '09:00', 'heure changée');
  assert.strictEqual((await ref('a').get()).get('enPauseJusquau'), jour(2), 'le jour reste sauté');
  // 20 h : aujourd'hui sonnerait aussi, la pause le cacherait. Le saut est retiré, et c'est dit.
  await p.locator('#sheet-reminder').waitFor({ state: 'hidden' });
  await modifier('Gouttes');
  await p.fill('#rem-time', '20:00');
  await p.click('#btn-reminder');
  await p.locator('.dialog', { hasText: /sonnera de nouveau .* à 20 h/ }).waitFor();
  await capture('saut');
  assert.ok(!(await ref('a').get()).get('enPauseJusquau'));
  await p.waitForTimeout(550);
  await g.repondre(julie, 'OK');
  // 18 h remis à 8 h, à midi : ni 8 h ni 18 h aujourd'hui.
  await modifier('Cachet');
  await p.fill('#rem-time', '08:00');
  await p.click('#btn-reminder');
  await p.locator('.dialog', { hasText: 'Il ne sonnera donc pas aujourd\'hui' }).waitFor();
  await ligne('Cachet').filter({ hasText: 'à 8 h' }).waitFor();
  await capture('avance');
  await p.waitForTimeout(550);
  await g.repondre(julie, 'OK');
  // Rendez-vous en pause, ramené à un jour de la pause : il ne sonnerait jamais.
  await modifier('Docteur');
  await p.fill('#rem-date', jour(4));
  await p.click('#btn-reminder');
  await p.locator('.dialog', { hasText: 'Ce rappel est en pause : il ne sonnera pas' }).waitFor();
});

/** Paul a sa famille (Papi Jean) et entre aussi dans celle de Julie (Mamie Emma). */
async function paulDansDeuxFamilles() {
  const julie = await banc.telephone('Julie');
  const { fid: emma } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  const paul = await banc.telephone('Paul');
  const { fid: jean } = await g.familleInstallee(paul, { email: 'paul@exemple.fr', prenom: 'Paul', nom: 'Papi Jean', genre: 'homme' });
  const { code } = await g.lire(`families/${emma}`);
  await g.ouvrir(paul, `?code=${code}&pour=Mamie%20Emma`);
  await g.attendreVue(paul, 'view-join');
  await paul.page.click('#form-join button[type=submit]');
  await g.repondre(paul, 'OK');
  await g.attendreVue(paul, 'view-home');
  await g.ouvrirCarte(julie, '#badges-liste > .join-card:has-text("Paul")');
  await g.repondre(julie, 'Accepter');
  await g.attendreBase(async () => (await g.liste(`families/${emma}/members`)).find((m) => m.email === 'paul@exemple.fr')?.status === 'active', 'Paul accepté');
  await g.ouvrir(paul, `?code=${code}&pour=Mamie%20Emma`);
  await g.attendreVue(paul, 'view-home');
  await g.fermerAccueil(paul);
  await paul.page.locator('#family-switch', { hasText: 'Pour Mamie Emma' }).waitFor();
  return { julie, paul, emma, jean };
}

test('Deux familles sur le même téléphone : un rappel commencé ou enregistré pour l\'une n\'arrive jamais chez l\'autre', async () => {
  const { paul, emma, jean } = await paulDansDeuxFamilles();
  banc.tolerer(paul, RESEAU);
  const p = paul.page;
  const titres = async (fid) => (await g.liste(`families/${fid}/reminders`)).map((r) => r.title).sort();
  const passerA = async (nom) => { await p.click('#family-switch'); await g.repondre(paul, nom); await p.locator('#family-switch', { hasText: `Pour ${nom}` }).waitFor(); };
  // Enregistré pour Emma, réseau lent ; on passe à Jean sans attendre et on y ouvre « Nouveau rappel ».
  await g.ouvrirTuile(paul, 'agenda');
  const muet = banc.retenue();
  const ecriture = (u) => /Firestore\/Write/.test(u.pathname);
  await p.route(ecriture, (r) => muet.tenir(r));
  await ouvrirAjout(paul);
  await p.fill('#rem-title', 'Cachet d\'Emma');
  await p.click('#btn-reminder');
  await p.waitForTimeout(500);
  await p.click('#reminder-close');
  await p.locator('#sheet-reminder').waitFor({ state: 'hidden' });
  await g.retourAccueil(paul);
  await passerA('Papi Jean');
  await g.ouvrirTuile(paul, 'agenda');
  await ouvrirAjout(paul);
  assert.strictEqual(await p.inputValue('#rem-title'), '', 'rien d\'Emma dans la fenêtre de Jean');
  assert.strictEqual(await p.locator('#reminders li').count(), 0, 'liste de Jean');
  await p.fill('#rem-title', 'Gouttes de Jean');
  await p.unroute(ecriture);
  await muet.lacher();
  await g.attendreBase(async () => (await titres(emma)).length === 1, 'rappel d\'Emma écrit', 40_000);
  await p.waitForTimeout(500);
  assert.strictEqual(await p.inputValue('#rem-title'), 'Gouttes de Jean');
  await p.click('#btn-reminder');
  await g.attendreBase(async () => (await titres(jean)).length === 1, 'rappel de Jean écrit', 30_000);
  assert.deepStrictEqual([await titres(emma), await titres(jean)], [['Cachet d\'Emma'], ['Gouttes de Jean']]);

  // Fenêtre ouverte chez Emma, Paul n'est plus dans sa famille : l'appli passe seule à Jean.
  await p.locator('#sheet-reminder').waitFor({ state: 'hidden' });
  await g.retourAccueil(paul);
  await passerA('Mamie Emma');
  await g.ouvrirTuile(paul, 'agenda');
  await ouvrirAjout(paul);
  await p.fill('#rem-title', 'Piqûre d\'Emma');
  const moi = (await g.liste(`families/${emma}/members`)).find((m) => m.email === 'paul@exemple.fr').id;
  await s.db.doc(`families/${emma}/members/${moi}`).delete();
  await p.locator('.dialog', { hasText: 'Vous ne faites plus partie' }).waitFor();
  await p.waitForTimeout(600);
  await g.repondre(paul, 'OK');
  await p.locator('#family-title, #family-switch').filter({ hasText: 'Papi Jean' }).first().waitFor({ state: 'attached', timeout: 20_000 });
  await p.waitForTimeout(2500);
  if (await p.locator('#sheet-reminder').isVisible()) { await p.evaluate(() => document.getElementById('btn-reminder').click()); await p.waitForTimeout(2500); }
  assert.deepStrictEqual(await titres(jean), ['Gouttes de Jean'], 'rien d\'Emma chez Jean');
  assert.strictEqual(await p.locator('#sheet-reminder').isVisible(), false, 'la fenêtre d\'Emma est refermée');
});

// ---------- 5e passe (01/01) ----------
test('Rappel : un SOS ou un appel de Mamie arrivé pendant l\'enregistrement n\'est pas refermé par lui, et « Ajouter » marche toujours après', async () => {
  const julie = await banc.telephone('Julie');
  const p = julie.page;
  const { fid, tab } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  await g.ouvrirTuile(julie, 'agenda');
  const titres = async () => (await g.liste(`families/${fid}/reminders`)).map((r) => r.title).sort();
  const sos = (valeur) => s.db.doc(`families/${fid}/members/${tab.tabletUid}`).update({ sos: valeur });
  const fenetre = p.locator('.dialog-back:not(.closing) .dialog');
  // L'écriture du rappel reste en route le temps voulu ; lacher() la laisse partir.
  const ajouter = async (titre) => {
    let lacher;
    let vues = 0;
    const attente = new Promise((r) => { lacher = r; });
    const ecriture = (u) => /Firestore\/Write/.test(u.pathname);
    await p.route(ecriture, async (r) => { vues++; await attente; return r.fallback(); });
    await ouvrirAjout(julie);
    await p.fill('#rem-title', titre);
    await p.click('#btn-reminder');
    await g.attendreBase(() => vues > 0, 'écriture commencée');
    return async () => { lacher(); await p.unroute(ecriture); };
  };

  let lacher = await ajouter('Cachet du cœur');
  await sos({ debut: Date.now(), fin: '', uid: '', nom: '' });
  await fenetre.waitFor();
  const texte = await g.texteFenetre(julie);
  await lacher();
  await g.attendreBase(async () => (await titres()).includes('Cachet du cœur'), 'rappel parti');
  await p.waitForTimeout(1500);
  if (process.env.PAPOTE_CAPTURES) await p.screenshot({ path: `${process.env.PAPOTE_CAPTURES}/sos.png` });
  assert.strictEqual(await fenetre.count(), 1, 'la fenêtre du SOS est toujours là');
  assert.strictEqual(await g.texteFenetre(julie), texte);
  assert.strictEqual(await p.locator('#sheet-reminder').isVisible(), false, 'le rappel ajouté ne reste pas à ajouter');
  await sos({ debut: Date.now() - 1000, fin: 'termine', uid: '', nom: '' });
  await p.keyboard.press('Escape');
  if (await fenetre.count()) await fenetre.locator('button').last().click();
  await fenetre.waitFor({ state: 'detached' });
  assert.strictEqual(await g.vue(julie), 'view-agenda');

  // Mamie appelle : ça sonne toujours, et la fenêtre du rappel est refermée derrière.
  const mamie = await tablette.ouvrir(fid, tab);
  lacher = await ajouter('Gouttes');
  const cid = await tablette.appeler(mamie, {});
  await p.locator('#incoming').waitFor();
  await lacher();
  await g.attendreBase(async () => (await titres()).includes('Gouttes'), 'rappel parti');
  await p.waitForTimeout(1200);
  assert.strictEqual(await p.locator('#incoming').isVisible(), true, 'ça sonne toujours');
  await tablette.ref(mamie, cid).update({ state: 'missed', endedAt: s.FieldValue.serverTimestamp() });
  await p.locator('#incoming').waitFor({ state: 'hidden' });
  await p.waitForTimeout(500);
  if (process.env.PAPOTE_CAPTURES) await p.screenshot({ path: `${process.env.PAPOTE_CAPTURES}/apres-appel.png` });
  assert.strictEqual(await p.locator('#sheet-reminder').isVisible(), false, 'pas de fenêtre vide dont le bouton ne répond plus');
  await ouvrirAjout(julie);
  await p.fill('#rem-title', 'Sirop');
  await p.click('#btn-reminder');
  await p.locator('#sheet-reminder').waitFor({ state: 'hidden' });
  await g.attendreBase(async () => (await titres()).length === 3, 'le suivant s\'ajoute');
  assert.deepStrictEqual(await titres(), ['Cachet du cœur', 'Gouttes', 'Sirop']);
  // Le Retour du téléphone mène encore à l'accueil, en une fois.
  await p.goBack();
  await g.attendreVue(julie, 'view-home');
  await mamie.arreterRelais?.();
});

test('Anniversaire : photo encore en préparation, elle part avec lui, et jamais sur un autre', async () => {
  const julie = await banc.telephone('Julie');
  const p = julie.page;
  const { fid } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  await g.ouvrirTuile(julie, 'anniversaires');
  const fichier = await g.photo({ texte: 'L' });
  // Grande photo, téléphone lent : la préparation prend le temps voulu.
  const lent = (ms) => p.evaluate((d) => {
    const vrai = window.__vraiSrc || (window.__vraiSrc = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, 'src'));
    Object.defineProperty(HTMLImageElement.prototype, 'src', { ...vrai, set(v) { if (d && String(v).startsWith('blob:') && !this.isConnected) setTimeout(() => vrai.set.call(this, v), d); else vrai.set.call(this, v); } });
  }, ms);
  const remplir = async (nom, j) => {
    await p.click('#add-birthday');
    await p.locator('#sheet-reminder').waitFor({ state: 'visible' });
    await p.fill('#bday-name', nom);
    await p.selectOption('#bday-day', String(j));
    await p.selectOption('#bday-month', '3');
    await p.fill('#bday-year', '1990');
  };
  const un = async (nom) => (await g.liste(`families/${fid}/birthdays`)).find((b) => b.name === nom);

  // « Ajouter » touché avant que la photo soit prête.
  await lent(1500);
  await remplir('Léo', 4);
  await p.setInputFiles('#in-bday-photo', fichier);
  await p.click('#btn-reminder');
  const leo = await g.attendreBase(() => un('Léo'), 'anniversaire de Léo');
  assert.match(String(leo.photo), /^data:image\//, 'la photo choisie est enregistrée');
  await p.locator('#sheet-reminder').waitFor({ state: 'hidden' });

  // Fenêtre refermée pendant la préparation, puis un autre anniversaire : sans la photo du premier.
  await remplir('Marie', 8);
  await p.setInputFiles('#in-bday-photo', fichier);
  await p.click('#reminder-close');
  await p.locator('#sheet-reminder').waitFor({ state: 'hidden' });
  await remplir('Paul', 9);
  await p.waitForTimeout(2200);
  assert.strictEqual(await p.locator('#bday-photo-img').isVisible(), false, 'pas la photo de Marie');
  await p.click('#btn-reminder');
  const paul = await g.attendreBase(() => un('Paul'), 'anniversaire de Paul');
  assert.strictEqual(paul.photo ?? null, null);
  assert.strictEqual(await un('Marie'), undefined);
});

// 2e agent neuf, 31/12 : l'heure, la date et le type du rappel qu'on vient de modifier restaient dans l'ajout suivant.
test('Ajouter après avoir modifié : la fenêtre repart de zéro, pas des valeurs de l\'autre rappel', async () => {
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  await s.db.collection(`families/${fid}/reminders`).add({ title: 'Cardiologue', kind: 'rdv', repeat: 'once', date: jour(20), time: '14:30', days: [], avanceMin: 60, finLe: null, createdBy: 'Julie', createdAt: s.FieldValue.serverTimestamp(), lastAck: null });
  await g.ouvrirTuile(julie, 'agenda');
  const lire = () => julie.page.evaluate(() => ({
    kind: document.querySelector('input[name="rem-kind"]:checked').value,
    ...Object.fromEntries(['rem-title', 'rem-repeat', 'rem-date', 'rem-time', 'rem-avance'].map((id) => [id, document.getElementById(id).value])),
  }));
  await ouvrirAjout(julie);
  const neuf = await lire();
  await julie.page.click('#reminder-close');
  await julie.page.locator('#sheet-reminder').waitFor({ state: 'hidden' });
  await julie.page.locator('#reminders li', { hasText: 'Cardiologue' }).locator('.member-more').click();
  await g.repondre(julie, 'Modifier');
  await julie.page.locator('#sheet-reminder').waitFor({ state: 'visible' });
  assert.strictEqual(await julie.page.inputValue('#rem-time'), '14:30');
  await julie.page.click('#reminder-close');
  await julie.page.locator('#sheet-reminder').waitFor({ state: 'hidden' });
  await ouvrirAjout(julie);
  assert.deepStrictEqual(await lire(), neuf);
});

// Même passe : réseau lent, la fenêtre fermée puis rouverte sur un autre rappel avant la réponse du premier.
test('Réseau lent : un 2e rappel ouvert pendant l\'enregistrement du 1er garde son texte et reste une modification', async () => {
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  const base = { kind: 'autre', repeat: 'daily', time: '09:00', days: [], avanceMin: 15, finLe: null, createdBy: 'Julie', createdAt: s.FieldValue.serverTimestamp(), lastAck: null };
  for (const title of ['Premier', 'Second']) await s.db.collection(`families/${fid}/reminders`).add({ ...base, title });
  await g.ouvrirTuile(julie, 'agenda');
  const modifier = async (titre) => {
    await julie.page.locator('#reminders li', { hasText: titre }).locator('.member-more').click();
    await g.repondre(julie, 'Modifier');
    await julie.page.locator('#sheet-reminder').waitFor({ state: 'visible' });
  };
  const lent = banc.retenue();
  await julie.page.route((u) => /Firestore\/Write/.test(u.pathname), (route) => lent.tenir(route));
  await modifier('Premier');
  await julie.page.fill('#rem-title', 'Premier corrigé');
  await julie.page.click('#btn-reminder');
  await julie.page.click('#reminder-close');
  await julie.page.locator('#sheet-reminder').waitFor({ state: 'hidden' });
  await modifier('Second');
  await julie.page.fill('#rem-title', 'Second corrigé');
  lent.lacher();
  await g.attendreBase(async () => (await g.liste(`families/${fid}/reminders`)).some((r) => r.title === 'Premier corrigé'), '1er enregistré');
  await julie.page.locator('#btn-reminder:not([disabled])').waitFor();
  assert.strictEqual(await julie.page.inputValue('#rem-title'), 'Second corrigé');
  await julie.page.click('#btn-reminder');
  await julie.page.locator('#sheet-reminder').waitFor({ state: 'hidden' });
  await g.attendreBase(async () => (await g.liste(`families/${fid}/reminders`)).some((r) => r.title === 'Second corrigé'), '2e enregistré');
  assert.deepStrictEqual((await g.liste(`families/${fid}/reminders`)).map((r) => r.title).sort(), ['Premier corrigé', 'Second corrigé']);
});
