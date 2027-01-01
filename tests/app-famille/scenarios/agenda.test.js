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

test('Rappels : ajout, erreurs, modification, pause, confirmation par la tablette, suppression', async () => {
  // Dans l'heure qui suit la sonnerie, l'appli ne propose pas « Seulement … » (le rappel est encore affiché) : l'essai était
  // rouge le mardi et le vendredi entre 14 h 30 et 15 h 30 (vu le 29/12). Une autre heure est prise à ce moment-là.
  const heureParis = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', hour: '2-digit', minute: '2-digit' }).format(new Date());
  const heureKine = heureParis >= '14:20' && heureParis < '15:35' ? '18:30' : '14:30';
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  // L'anniversaire donné à l'inscription est déjà là, dans l'onglet Anniversaires (21/12).
  await g.ouvrirTuile(julie, 'anniversaires');
  const anniv = julie.page.locator('#birthdays li', { hasText: 'Julie' });
  await anniv.waitFor();
  assert.match(await anniv.innerText(), /12 mai/);
  // Les deux onglets de la page Rappels (21/12) : chacun sa liste ; « retour » ramène à l'accueil, pas à l'autre onglet.
  await julie.page.click('#agenda-onglets [data-onglet="agenda"]');
  await julie.page.locator('#reminders-empty').waitFor({ state: 'visible' });
  assert.strictEqual(await julie.page.locator('#birthdays').isVisible(), false, 'onglet Rappels : pas la liste des anniversaires');
  assert.strictEqual(await julie.page.locator('#add-birthday').isVisible(), false);
  await julie.page.click('#agenda-onglets [data-onglet="anniversaires"]');
  await anniv.waitFor();
  await julie.page.goBack();
  await g.attendreVue(julie, 'view-home');
  await g.ouvrirTuile(julie, 'agenda');
  assert.strictEqual(await julie.page.locator('#reminders-empty').isVisible(), true, 'Rappels : aucun rappel (l\'anniversaire est à part)');

  // Tous les jours à 9 h.
  await ouvrirAjout(julie);
  await julie.page.click('#btn-reminder');
  await julie.page.locator('#rem-error', { hasText: 'Écrivez ce qu\'il faut rappeler' }).waitFor();
  await julie.page.fill('#rem-title', 'Prendre le Doliprane');
  await julie.page.click('#btn-reminder');
  await julie.page.locator('#sheet-reminder').waitFor({ state: 'hidden' });
  const doliprane = julie.page.locator('#reminders li', { hasText: 'Prendre le Doliprane' });
  await doliprane.waitFor();
  assert.match(await doliprane.innerText(), /Tous les jours à 9 h/);
  assert.match(await doliprane.innerText(), /La tablette prévient 15 min avant/);

  // Certains jours : il faut au moins un jour.
  await ouvrirAjout(julie);
  await julie.page.fill('#rem-title', 'Kiné');
  await julie.page.check('input[name="rem-kind"][value="rdv"]');
  await julie.page.selectOption('#rem-repeat', 'weekly');
  await julie.page.fill('#rem-time', heureKine);
  await julie.page.click('#btn-reminder');
  await julie.page.locator('#rem-error', { hasText: 'Choisissez au moins un jour' }).waitFor();
  await julie.page.locator('#rem-days label', { hasText: 'Mar' }).locator('input').check();
  await julie.page.locator('#rem-days label', { hasText: 'Ven' }).locator('input').check();
  await julie.page.selectOption('#rem-avance', '60');
  await julie.page.fill('#rem-fin', jour(-1));
  await julie.page.click('#btn-reminder');
  await julie.page.locator('#rem-error', { hasText: 'La date de fin est déjà passée' }).waitFor();
  await julie.page.fill('#rem-fin', jour(60));
  await julie.page.click('#btn-reminder');
  const kine = julie.page.locator('#reminders li', { hasText: 'Kiné' });
  await kine.waitFor();
  assert.match(await kine.innerText(), new RegExp(`Le mar, ven à ${heureKine.replace(':', ' h ')}`));
  assert.match(await kine.innerText(), /, jusqu'au .*\s*La tablette prévient 1 h avant/);

  // Une seule fois, demain.
  await ouvrirAjout(julie);
  await julie.page.fill('#rem-title', 'Coiffeur');
  await julie.page.selectOption('#rem-repeat', 'once');
  await julie.page.fill('#rem-date', jour(1));
  await julie.page.fill('#rem-time', '10:00');
  await julie.page.click('#btn-reminder');
  await julie.page.locator('#reminders li', { hasText: 'Coiffeur' }).waitFor();

  const rappels = await g.attendreBase(async () => { const l = await g.liste(`families/${fid}/reminders`); return l.length === 3 && l; }, '3 rappels enregistrés');
  const k = rappels.find((r) => r.title === 'Kiné');
  assert.deepStrictEqual({ kind: k.kind, repeat: k.repeat, days: k.days.sort(), time: k.time, avanceMin: k.avanceMin, finLe: k.finLe },
    { kind: 'rdv', repeat: 'weekly', days: [2, 5], time: heureKine, avanceMin: 60, finLe: jour(60) });
  assert.strictEqual(rappels.find((r) => r.title === 'Coiffeur').date, jour(1));

  // Modifier : le Doliprane passe à 10 h 30.
  const menu = async (ligne, choix) => { await ligne.locator('.member-more').click(); await g.repondre(julie, choix); };
  await menu(doliprane, 'Modifier');
  await julie.page.locator('#sheet-reminder').waitFor({ state: 'visible' });
  assert.strictEqual(await julie.page.inputValue('#rem-title'), 'Prendre le Doliprane');
  await julie.page.fill('#rem-time', '10:30');
  await julie.page.click('#btn-reminder');
  await g.toast(julie, 'Rappel modifié');
  await doliprane.filter({ hasText: 'Tous les jours à 10 h 30' }).waitFor();

  // Pause d'une semaine, puis reprise.
  await menu(doliprane, 'Mettre en pause');
  await g.repondre(julie, '1 semaine');
  await g.toast(julie, 'Rappel en pause');
  await doliprane.locator('.pause-note', { hasText: 'En pause jusqu\'au' }).waitFor();
  await menu(doliprane, 'Reprendre');
  await g.toast(julie, 'Rappel repris');
  await doliprane.locator('.pause-note').waitFor({ state: 'detached' });

  // Prévu demain une seule fois, pause d'une semaine : prévenu qu'il ne sonnera jamais (Tanguy, 31/12) ; « Annuler » ne change rien.
  const coiffeur = julie.page.locator('#reminders li', { hasText: 'Coiffeur' });
  await menu(coiffeur, 'Mettre en pause');
  await g.repondre(julie, '1 semaine', { suite: true });
  await julie.page.locator('.dialog-back:not(.closing) .dialog', { hasText: /Ce rappel est prévu .*, pendant la pause\. Il ne sonnera jamais/ }).waitFor();
  if (process.env.PAPOTE_CAPTURES) { await julie.page.waitForTimeout(550); await julie.page.screenshot({ path: `${process.env.PAPOTE_CAPTURES}/pause-jamais.png` }); }
  await julie.page.waitForTimeout(550);
  await g.repondre(julie, 'Annuler');
  assert.strictEqual(await coiffeur.locator('.pause-note').count(), 0, 'pas mis en pause');
  await menu(coiffeur, 'Mettre en pause');
  await g.repondre(julie, '1 semaine', { suite: true });
  await julie.page.locator('.dialog-back:not(.closing) .dialog', { hasText: /Ce rappel est prévu/ }).waitFor();
  await julie.page.waitForTimeout(550); // une fenêtre toute neuve ignore un toucher (ui.js, nouveauxDepuis)
  await g.repondre(julie, 'Mettre en pause');
  await coiffeur.locator('.pause-note').waitFor();
  await menu(coiffeur, 'Reprendre');
  await coiffeur.locator('.pause-note').waitFor({ state: 'detached' });

  // Sauter seulement la prochaine fois (ap13, 19/12) : le Kiné (mardi et vendredi 14 h 30) ne sonnera pas au prochain
  // mardi ou vendredi, puis sonne à nouveau. La tablette suit enPauseJusquau, rien d'autre.
  // À l'heure de Paris, comme la page.
  // Un mardi ou un vendredi entre 14 h 30 et 15 h 30, la tablette montre encore le Kiné et l'appli ne propose pas de
  // le sauter (voulu) : Mamie l'a confirmé, pour que l'essai passe à toute heure.
  await s.db.doc(`families/${fid}/reminders/${k.id}`).update({ lastAck: `${jour(0)}T14:31` });
  const prochain = (() => {
    const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
      .formatToParts(new Date()).map((x) => [x.type, x.value]));
    for (let i = 0; i < 8; i++) {
      const d = new Date(Date.UTC(Number(p.year), Number(p.month) - 1, Number(p.day) + i));
      if (i === 0 && `${p.hour}:${p.minute}` >= heureKine) continue;
      if ([2, 5].includes(d.getUTCDay())) return d.toISOString().slice(0, 10);
    }
    return null;
  })();
  const jourDit = new Date(`${prochain}T00:00`).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }).replace(/ 1 /, ' 1er ');
  await menu(kine, 'Mettre en pause');
  await julie.page.locator('button', { hasText: 'Aujourd\'hui seulement' }).waitFor({ state: 'detached' });
  await g.repondre(julie, `Seulement ${jourDit}`);
  await g.toast(julie, `Le rappel ne sonnera pas ${jourDit}`);
  await kine.locator('.pause-note', { hasText: `${jourDit.replace(/^./, (c) => c.toUpperCase())} : ne sonnera pas sur la tablette` }).waitFor();
  const kineId = k.id;
  await g.attendreBase(async () => {
    const d = (await s.db.doc(`families/${fid}/reminders/${kineId}`).get()).data();
    return d.enPauseJusquau === prochain && d.pauseUneFois === true;
  }, 'jour sauté une seule fois');
  // Jour sauté, heure passée : « en pause », jamais « n'a pas sonné » (la tablette, sans réseau, a pu sonner ; 26/12).
  const auj = new Date().toLocaleDateString('en-CA', { timeZone: 'Europe/Paris' });
  const heure = k.time;
  await s.db.doc(`families/${fid}/reminders/${kineId}`).update({ enPauseJusquau: auj, time: '00:00' });
  await kine.locator('.pause-note', { hasText: /^Aujourd'hui : en pause$/ }).waitFor();
  await s.db.doc(`families/${fid}/reminders/${kineId}`).update({ enPauseJusquau: prochain, time: heure });
  await menu(kine, `Le laisser sonner ${jourDit.split(' ')[0]}`);
  await g.toast(julie, `Le rappel sonnera bien ${jourDit}`);
  await kine.locator('.pause-note').waitFor({ state: 'detached' });
  await g.attendreBase(async () => {
    const d = (await s.db.doc(`families/${fid}/reminders/${kineId}`).get()).data();
    return !('enPauseJusquau' in d) && !('pauseUneFois' in d);
  }, 'jour sauté retiré');

  // Mamie confirme sur la tablette.
  const id = rappels.find((r) => r.title === 'Prendre le Doliprane').id;
  await s.db.doc(`families/${fid}/reminders/${id}`).update({ lastAck: `${jour(0)}T10:32` });
  await doliprane.locator('.seen', { hasText: 'Mamie Emma a confirmé aujourd\'hui à 10 h 32' }).waitFor();

  // Suppression.
  await menu(kine, 'Supprimer');
  await g.repondre(julie, 'Supprimer');
  await kine.waitFor({ state: 'detached' });
  await g.attendreBase(async () => (await g.liste(`families/${fid}/reminders`)).length === 2, 'rappel supprimé');
});

test('Anniversaires : ajout, date impossible, modification ; rappel passé effacé tout seul', async () => {
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  await g.ouvrirTuile(julie, 'anniversaires');

  // « Ajouter » de l'onglet Anniversaires : la fenêtre d'un anniversaire, sans choix à faire (21/12).
  await julie.page.click('#add-birthday');
  await julie.page.locator('#sheet-reminder').waitFor({ state: 'visible' });
  assert.strictEqual(await julie.page.locator('#reminder-title').innerText(), 'Nouvel anniversaire');
  assert.strictEqual(await julie.page.locator('#rem-fields').isVisible(), false);
  assert.strictEqual(await julie.page.locator('#btn-reminder').innerText(), 'Ajouter l\'anniversaire');
  await julie.page.fill('#bday-name', 'Léa');
  // Jour et mois à choisir (31/12) : « 1 janvier » déjà rempli s'enregistrait sans qu'on l'ait voulu.
  await julie.page.fill('#bday-year', '2016');
  await julie.page.click('#btn-reminder');
  await julie.page.locator('#rem-error', { hasText: 'Choisissez le jour' }).waitFor();
  await julie.page.selectOption('#bday-day', '31');
  await julie.page.click('#btn-reminder');
  await julie.page.locator('#rem-error', { hasText: 'Choisissez le mois' }).waitFor();
  await julie.page.selectOption('#bday-month', '4');
  await julie.page.click('#btn-reminder');
  await julie.page.locator('#rem-error', { hasText: 'Il n\'y a pas de 31 avril' }).waitFor();
  await julie.page.selectOption('#bday-day', '29');
  await julie.page.selectOption('#bday-month', '2');
  await julie.page.fill('#bday-year', '1850');
  await julie.page.click('#btn-reminder');
  await julie.page.locator('#rem-error', { hasText: 'L\'année ne semble pas juste' }).waitFor();
  await julie.page.fill('#bday-year', '2016');
  await julie.page.click('#btn-reminder');
  const lea = julie.page.locator('#birthdays li', { hasText: 'Léa' });
  await lea.waitFor();
  assert.match(await lea.innerText(), /29 février/);

  // Un an tout rond : « 1 an », jamais « 1 ans » (31/12).
  await s.db.collection(`families/${fid}/birthdays`).add({ name: 'Zoé', day: 1, month: 1, year: Number(jour(0).slice(0, 4)) - (jour(0).endsWith('-01-01') ? 1 : 0), createdBy: 'Julie' });
  await julie.page.locator('#birthdays li', { hasText: 'Zoé' }).filter({ hasText: /1 an(?!s)/ }).waitFor();

  // Modifier l'année.
  await lea.locator('.member-more').click();
  await g.repondre(julie, 'Modifier');
  await julie.page.fill('#bday-year', '2015');
  await julie.page.click('#btn-reminder');
  await g.toast(julie, 'Anniversaire modifié');
  const b = await g.attendreBase(async () => (await g.liste(`families/${fid}/birthdays`)).find((x) => x.name === 'Léa' && x.year === 2015), 'année modifiée');
  assert.deepStrictEqual([b.day, b.month], [29, 2]);
  // Supprimer, par le même menu.
  await lea.locator('.member-more').click();
  await g.repondre(julie, 'Supprimer');
  await julie.page.locator('.dialog', { hasText: 'Supprimer l\'anniversaire de Léa' }).waitFor();
  await g.repondre(julie, 'Supprimer');
  await lea.waitFor({ state: 'detached' });
  await g.attendreBase(async () => !(await g.liste(`families/${fid}/birthdays`)).some((x) => x.name === 'Léa'), 'anniversaire supprimé');

  // Un rappel « une seule fois » d'hier (téléphone resté fermé) : effacé à l'ouverture de l'agenda.
  await s.db.collection(`families/${fid}/reminders`).add({
    title: 'Pharmacie', kind: 'autre', time: '09:00', repeat: 'once', date: jour(-1), days: [],
    createdBy: 'Julie', createdAt: s.FieldValue.serverTimestamp(), lastAck: null,
  });
  await g.attendreBase(async () => !(await g.liste(`families/${fid}/reminders`)).length, 'rappel passé effacé');
  await julie.page.locator('#reminders li').waitFor({ state: 'detached' });
});

// Tanguy, 27/11 : « tout doit passer au style Papote ». La date d'un rappel s'ouvre en calendrier Papote sous le champ,
// l'heure en deux listes (heures, minutes) ; plus aucune roue ni calendrier standard du téléphone.
test('Rappel : date choisie dans le calendrier Papote, heure dans les listes, jours sans case à cocher', async () => {
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email: 'julie.dates@exemple.fr', prenom: 'Julie' });
  await g.ouvrirTuile(julie, 'agenda');
  await ouvrirAjout(julie);
  await julie.page.fill('#rem-title', 'Dentiste');
  await g.choisirDansListe(julie, '#rem-fields label:has(#rem-repeat) .liste-papote', 'Une seule fois');
  // Aucun champ standard visible dans la fenêtre.
  const nus = await julie.page.evaluate(() => [...document.querySelectorAll('#sheet-reminder select, #sheet-reminder input[type=date], #sheet-reminder input[type=time]')]
    .filter((e) => !e.classList.contains('liste-native') || getComputedStyle(e).opacity !== '0').map((e) => e.id));
  assert.deepStrictEqual(nus, []);

  // Calendrier : sous (ou sur) le champ, dans l'écran ; hier ne peut pas être choisi ; après-demain est choisi.
  const date = julie.page.locator('#rem-date-wrap .date-papote');
  await date.click();
  const cal = julie.page.locator('.calendrier-papote');
  await cal.waitFor();
  const place = await cal.evaluate((c) => { const r = c.getBoundingClientRect(); return { haut: Math.round(r.top), bas: Math.round(innerHeight - r.bottom), coupe: c.scrollHeight - c.clientHeight }; });
  assert.ok(place.haut >= 0 && place.bas >= 0 && place.coupe <= 2, `calendrier entier dans l'écran : ${JSON.stringify(place)}`);
  assert.strictEqual(await cal.getByRole('button', { name: 'Effacer' }).count(), 0, 'date obligatoire : pas de « Effacer »');
  const hier = cal.locator(`[data-jour="${jour(-1)}"]`);
  if (await hier.count()) assert.strictEqual(await hier.isDisabled(), true, 'hier ne se choisit pas');
  const cible = jour(2);
  if (!(await cal.locator(`[data-jour="${cible}"]`).count())) await cal.getByRole('button', { name: 'Mois suivant' }).click();
  await cal.locator(`[data-jour="${cible}"]`).click();
  await cal.waitFor({ state: 'detached' });
  assert.strictEqual(await julie.page.inputValue('#rem-date'), cible);
  // Plus de 2e ligne bleue : le champ dit le jour en toutes lettres ; « Demain » et « Aujourd'hui » en clair.
  assert.strictEqual(await julie.page.locator('#rem-date-jour').count(), 0);
  const attendu = new Date(`${cible}T12:00`).toLocaleDateString('fr-FR', { weekday: 'long' });
  assert.match((await date.innerText()).trim().toLowerCase(), new RegExp(`^${attendu} \\d`));
  await julie.page.fill('#rem-date', jour(1));
  assert.strictEqual((await date.innerText()).trim(), 'Demain');
  await julie.page.fill('#rem-date', jour(0));
  assert.strictEqual((await date.innerText()).trim(), 'Aujourd\'hui');
  await julie.page.fill('#rem-date', cible);

  // Heure : 14 h, puis 30.
  await g.choisirDansListe(julie, '.heure-papote .liste-papote >> nth=0', '14 h');
  await g.choisirDansListe(julie, '.heure-papote .liste-papote >> nth=1', '30');
  assert.strictEqual(await julie.page.inputValue('#rem-time'), '14:30');
  await julie.page.click('#btn-reminder');
  await julie.page.locator('#reminders li', { hasText: 'Dentiste' }).waitFor();
  await g.attendreBase(async () => (await g.liste(`families/${fid}/reminders`)).some((x) => x.title === 'Dentiste'), 'rappel écrit');
  const r = (await g.liste(`families/${fid}/reminders`)).find((x) => x.title === 'Dentiste');
  assert.strictEqual(r.date, cible);
  assert.strictEqual(r.time, '14:30');

  // Rouvert en modification : le bouton montre la date et l'heure enregistrées.
  await ouvrirAjout(julie);
  await g.choisirDansListe(julie, '#rem-fields label:has(#rem-repeat) .liste-papote', 'Certains jours de la semaine');
  const jours = await julie.page.locator('#rem-days label').evaluateAll((ls) => ls.map((l) => { const b = l.getBoundingClientRect(); return { w: Math.round(b.width), y: Math.round(b.top), case: getComputedStyle(l.querySelector('input')).opacity }; }));
  assert.strictEqual(new Set(jours.map((j) => j.y)).size, 1, 'les sept jours sur une ligne');
  assert.ok(jours.every((j) => j.case === '0' && j.w >= 40), `sept cases égales sans case à cocher : ${JSON.stringify(jours)}`);
  await julie.page.locator('#rem-days label', { hasText: 'Mar' }).click();
  assert.strictEqual(await julie.page.locator('#rem-days input[value="2"]').isChecked(), true);
  // Jour choisi : bleu clair, bord et texte bleus (pas une case pleine).
  const choisi = await julie.page.locator('#rem-days label', { hasText: 'Mar' }).evaluate((l) => { const c = getComputedStyle(l); return { fond: c.backgroundColor, bord: c.borderTopColor, texte: c.color }; });
  assert.ok(choisi.bord === choisi.texte && choisi.fond !== choisi.bord, `jour choisi en bleu clair : ${JSON.stringify(choisi)}`);
  // Petits écrans (Tanguy, 27/11) : 360 px = les sept jours sur une ligne ; 320 px = deux lignes de quatre. Toujours
  // assez larges pour le doigt, mot entier, rien hors de l'écran ; « Médicament » tient dans sa case.
  const grand = julie.page.viewportSize();
  for (const [large, rangs] of [[360, 1], [320, 2]]) {
    await julie.page.setViewportSize({ width: large, height: grand.height });
    const m = await julie.page.locator('#rem-days label, #rem-fields .choice-ligne label').evaluateAll((ls) => ls.filter((l) => l.checkVisibility()).map((l) => { const b = l.getBoundingClientRect();
      return { mot: l.textContent.trim(), jour: !!l.closest('#rem-days'), w: Math.round(b.width), h: Math.round(b.height), y: Math.round(b.top), dehors: b.left < 0 || b.right > innerWidth, coupe: l.scrollWidth > l.clientWidth + 1 }; }));
    const js = m.filter((x) => x.jour);
    assert.strictEqual(js.length, 7, `${large} px : sept jours`);
    assert.strictEqual(new Set(js.map((j) => j.y)).size, rangs, `${large} px : jours sur ${rangs} ligne(s) : ${JSON.stringify(js)}`);
    assert.ok(js.every((j) => j.w >= 40 && j.h >= 44), `${large} px : jours assez grands pour le doigt : ${JSON.stringify(js)}`);
    assert.ok(m.every((x) => !x.dehors && !x.coupe), `${large} px : aucun mot coupé ni hors de l'écran : ${JSON.stringify(m)}`);
    const champs = await julie.page.locator('#rem-fields .liste-papote').evaluateAll((bs) => bs.filter((b) => b.checkVisibility()).map((b) => ({ mot: b.textContent.trim(), coupe: b.scrollWidth > b.clientWidth + 1 || [...b.children].some((c) => c.scrollWidth > c.clientWidth + 1) })));
    assert.ok(champs.every((c) => !c.coupe), `${large} px : aucun champ au texte coupé : ${JSON.stringify(champs)}`);
  }
  await julie.page.setViewportSize(grand);
  // « Jusqu'au (facultatif) » : une date choisie peut être effacée.
  await julie.page.locator('#rem-fin-wrap .date-papote').click();
  await cal.waitFor();
  await cal.locator('.cal-jour:not([disabled])').last().click();
  assert.notStrictEqual(await julie.page.inputValue('#rem-fin'), '');
  await julie.page.locator('#rem-fin-wrap .date-papote').click();
  await cal.getByRole('button', { name: 'Effacer' }).click();
  assert.strictEqual(await julie.page.inputValue('#rem-fin'), '');
});

test('Son anniversaire à elle (21/12) : la carte de l\'onglet, la date sur la fiche de la famille, puis sa ligne en tête', async () => {
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email: 'julie.soi@exemple.fr', prenom: 'Julie' });
  const nom = (await g.lire(`families/${fid}`)).name;
  await g.ouvrirTuile(julie, 'anniversaires');
  const p = julie.page;
  await p.locator('#anniv-soi-vide').waitFor({ state: 'visible' });
  assert.match(await p.locator('#anniv-soi-vide').innerText(), new RegExp(`Anniversaire (de |d')${nom}`));
  await p.click('#anniv-soi-ajouter');
  await p.locator('#sheet-reminder').waitFor({ state: 'visible' });
  assert.strictEqual(await p.locator('#reminder-title').innerText(), `Anniversaire ${/^[aeiouyhàâäéèêëîïôöûüœ]/i.test(nom) ? 'd\'' : 'de '}${nom}`);
  assert.strictEqual(await p.locator('#bday-name').isVisible(), false, 'pas de prénom à écrire');
  assert.strictEqual(await p.locator('#bday-photo-choisir').isVisible(), false, 'pas de photo');
  await p.selectOption('#bday-day', '3');
  await p.selectOption('#bday-month', '5');
  await p.fill('#bday-year', '1941');
  await p.click('#btn-reminder');
  await p.locator('#sheet-reminder').waitFor({ state: 'hidden' });
  await g.attendreBase(async () => JSON.stringify((await g.lire(`families/${fid}`)).naissance) === JSON.stringify({ day: 3, month: 5, year: 1941 }), 'date sur la fiche');
  const ligne = p.locator('#birthdays li[data-anniv="personne"]');
  await ligne.waitFor();
  assert.match(await ligne.innerText(), /Son anniversaire/i);
  assert.match(await ligne.innerText(), /3 mai/);
  assert.strictEqual(await ligne.locator('button[aria-label^="Supprimer"]').count(), 0, 'pas de corbeille');
  assert.strictEqual(await p.locator('#anniv-soi-vide').isVisible(), false);
  assert.strictEqual(await p.locator('#birthdays li').first().getAttribute('data-anniv'), 'personne', 'en tête');
  assert.strictEqual((await g.liste(`families/${fid}/birthdays`)).some((b) => b.name === nom), false, 'pas dans la liste des anniversaires');

  // Modifier : la même fenêtre, remplie.
  await ligne.locator('.member-more').click();
  assert.doesNotMatch(await g.texteFenetre({ page: p }), /Supprimer/, 'le sien ne se supprime pas');
  await g.repondre({ page: p }, 'Modifier');
  await p.locator('#sheet-reminder').waitFor({ state: 'visible' });
  assert.strictEqual(await p.locator('#bday-year').inputValue(), '1941');
  await p.selectOption('#bday-day', '4');
  await p.click('#btn-reminder');
  await p.locator('#sheet-reminder').waitFor({ state: 'hidden' });
  await g.attendreBase(async () => (await g.lire(`families/${fid}`)).naissance?.day === 4, 'date changée');

  // Ensuite, « Ajouter » de l'onglet redonne la fenêtre d'un anniversaire ordinaire (prénom, photo).
  await p.click('#add-birthday');
  await p.locator('#sheet-reminder').waitFor({ state: 'visible' });
  assert.strictEqual(await p.locator('#reminder-title').innerText(), 'Nouvel anniversaire');
  assert.strictEqual(await p.locator('#bday-name').isVisible(), true);
});

// « Ajouter à mon agenda » (Tanguy, 29/12) : une copie du rappel dans l'agenda du proche, même s'il ne peut pas le modifier.
test('Ajouter à mon agenda : Google rempli à l\'heure de Paris, répétition reprise, pont Android, rien pour un rappel en pause', async () => {
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email: 'julie.agenda@exemple.fr', prenom: 'Julie' });
  const base = { kind: 'rdv', days: [], avanceMin: 15, finLe: null, createdBy: 'Paul', auteur: 'paul', createdAt: s.FieldValue.serverTimestamp(), lastAck: null };
  const col = s.db.collection(`families/${fid}/reminders`);
  await col.add({ ...base, title: 'Cardiologue', repeat: 'once', date: '2099-07-01', time: '14:30' });
  await col.add({ ...base, title: 'Kiné', repeat: 'weekly', days: [2, 5], date: null, time: '09:00' });
  await col.add({ ...base, title: 'Gouttes', repeat: 'daily', date: null, time: '08:00', enPauseJusquau: '9999-12-31' });
  // Les liens ouverts sont notés, jamais suivis.
  await julie.page.evaluate(() => {
    window.__liens = [];
    const clic = HTMLAnchorElement.prototype.click;
    HTMLAnchorElement.prototype.click = function () { if (/calendar\.google|^blob:/.test(this.href)) window.__liens.push({ href: this.href, cible: this.target, fichier: this.download }); else clic.call(this); };
  });
  await g.ouvrirTuile(julie, 'agenda');
  const ligne = (titre) => julie.page.locator('#reminders li', { hasText: titre });
  const menu = async (titre) => { await ligne(titre).locator('.member-more').click(); return g.texteFenetre(julie); };
  const appareil = (nom) => julie.page.evaluate((n) => Object.defineProperty(navigator, 'userAgent', { configurable: true, get: () => n }), nom);
  const liens = () => julie.page.evaluate(() => window.__liens);
  await ligne('Gouttes').waitFor();
  assert.doesNotMatch(await menu('Gouttes'), /agenda/, 'en pause sans fin : rien à copier');
  await julie.page.keyboard.press('Escape');
  await julie.page.locator('.dialog').waitFor({ state: 'detached' });

  // iPhone : deux agendas possibles, une fenêtre demande lequel.
  await appareil('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile Safari/604.1');
  await menu('Cardiologue');
  await g.repondre(julie, 'Ajouter à mon agenda');
  await julie.page.locator('.dialog-mon-agenda').waitFor();
  const dit = await julie.page.locator('.dialog-mon-agenda').innerText();
  assert.match(dit, /C'est une copie : si le rappel change dans Papote, votre agenda ne changera pas/);
  assert.match(dit, /Agenda de l'iPhone/);
  assert.doesNotMatch(dit, /répétition/);
  await g.repondre(julie, 'Google Agenda');
  const [lien] = await liens();
  const q = new URL(lien.href).searchParams;
  assert.strictEqual(lien.cible, '_blank');
  assert.strictEqual(q.get('text'), 'Cardiologue (Mamie Emma)');
  assert.strictEqual(q.get('dates'), '20990701T123000Z/20990701T133000Z');
  await julie.page.locator('.dialog').waitFor({ state: 'detached' });

  // Android : un seul agenda, il s'ouvre au premier toucher ; la répétition à vérifier est dite sous le bouton.
  await appareil('Mozilla/5.0 (Linux; Android 15; Pixel 8) AppleWebKit/537.36 Chrome/140.0 Mobile Safari/537.36');
  assert.match(await menu('Kiné'), /Vérifiez la répétition avant d'enregistrer/);
  await g.repondre(julie, 'Ajouter à mon agenda');
  await julie.page.locator('.dialog').waitFor({ state: 'detached' });
  assert.strictEqual((await liens()).length, 2, 'un toucher, un lien, pas d\'autre fenêtre');
  assert.strictEqual(new URL((await liens())[1].href).searchParams.get('recur'), 'RRULE:FREQ=WEEKLY;BYDAY=TU,FR');

  // Appli Android Papote qui connaît agenda() : l'agenda du téléphone, répétition comprise, sans lien.
  await appareil('Mozilla/5.0 (Linux; Android 15; Pixel 8) AppleWebKit/537.36 Chrome/140.0 Mobile Safari/537.36 PapoteAndroid/1.3');
  await julie.page.evaluate(() => { window.PapoteAndroid = { agenda: (...a) => { window.__pont = a; } }; });
  assert.doesNotMatch(await menu('Kiné'), /répétition/);
  await g.repondre(julie, 'Ajouter à mon agenda');
  const pont = await julie.page.evaluate(() => window.__pont);
  assert.strictEqual(pont[0], 'Kiné (Mamie Emma)');
  assert.strictEqual(pont[3] - pont[2], 3600_000);
  assert.strictEqual(pont[4], 'FREQ=WEEKLY;BYDAY=TU,FR');
});

// 30/12 : 9 h et « Aujourd'hui » sont proposés d'office. L'après-midi, « Rappel ajouté » s'affichait et la tablette ne
// sonnait jamais (elle ne montre un rappel que jusqu'à une heure après).
test('Rappel d\'une seule fois à une heure ou un jour déjà passés : dit sous le champ, rien n\'est ajouté pour rien', async () => {
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  await g.ouvrirTuile(julie, 'agenda');
  await ouvrirAjout(julie);
  await julie.page.fill('#rem-title', 'Appeler le docteur');
  await julie.page.selectOption('#rem-repeat', 'once');
  await julie.page.fill('#rem-date', jour(0));
  await julie.page.fill('#rem-time', '00:00');
  await julie.page.click('#btn-reminder');
  await julie.page.locator('#rem-error', { hasText: 'Cette heure est déjà passée aujourd\'hui' }).waitFor();
  await julie.page.fill('#rem-date', jour(-1));
  await julie.page.click('#btn-reminder');
  await julie.page.locator('#rem-error', { hasText: 'Ce jour est déjà passé' }).waitFor();
  assert.strictEqual((await g.liste(`families/${fid}/reminders`)).length, 0);
  // Une heure à venir : ajouté.
  await julie.page.fill('#rem-date', jour(1));
  await julie.page.click('#btn-reminder');
  const ligne = julie.page.locator('#reminders li', { hasText: 'Appeler le docteur' });
  await ligne.waitFor();
  await julie.page.locator('#sheet-reminder').waitFor({ state: 'hidden' });
  // Rappel d'aujourd'hui déjà sonné : corriger seulement son texte reste possible.
  const [r] = await g.attendreBase(async () => { const l = await g.liste(`families/${fid}/reminders`); return l.length === 1 && l; }, 'rappel écrit');
  await s.db.doc(`families/${fid}/reminders/${r.id}`).update({ date: jour(0) });
  await ligne.locator('.member-more').click();
  await g.repondre(julie, 'Modifier');
  await julie.page.locator('#sheet-reminder').waitFor({ state: 'visible' });
  await julie.page.waitForFunction((d) => document.getElementById('rem-date').value === d, jour(0));
  await julie.page.fill('#rem-title', 'Appeler le docteur Roux');
  await julie.page.click('#btn-reminder');
  await julie.page.locator('#reminders li', { hasText: 'docteur Roux' }).waitFor();
});

// Tanguy, 31/12 : « l'heure devrait tout simplement s'adapter si on met aujourd'hui ».
test('Rappel d\'une seule fois, aujourd\'hui : l\'heure proposée est à venir, les heures passées ne sont pas dans la liste', async () => {
  const julie = await banc.telephone('Julie');
  await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  await g.ouvrirTuile(julie, 'agenda');
  // Une heure de Paris, aujourd'hui, quelle que soit celle de l'essai.
  const aParis = async (hhmm) => {
    const utc = new Date(`${jour(0)}T${hhmm}:00Z`);
    const la = new Date(utc.toLocaleString('sv-SE', { timeZone: 'Europe/Paris' }).replace(' ', 'T') + 'Z');
    await julie.page.clock.setFixedTime(new Date(utc.getTime() - (la - utc)));
  };
  const heure = () => julie.page.inputValue('#rem-time');
  const options = async (n) => {
    await julie.page.locator('.heure-papote .liste-papote').nth(n).click();
    const menu = julie.page.locator('.liste-papote-menu');
    await menu.waitFor();
    const l = await menu.getByRole('option').allInnerTexts();
    await julie.page.keyboard.press('Escape');
    await menu.waitFor({ state: 'detached' });
    return l.map((t) => t.trim());
  };
  await aParis('14:22');
  await ouvrirAjout(julie);
  assert.strictEqual(await heure(), '09:00', 'tous les jours : 9 h');
  await julie.page.selectOption('#rem-repeat', 'once');
  assert.strictEqual(await heure(), '15:00');
  assert.strictEqual((await options(0))[0], '14 h');
  // 14 h choisi : la première minute encore à venir.
  await g.choisirDansListe(julie, '.heure-papote .liste-papote >> nth=0', '14 h');
  assert.strictEqual(await heure(), '14:25');
  assert.strictEqual((await options(1))[0], '25');
  // Heure choisie à la main : gardée un autre jour, où toutes les heures reviennent.
  await julie.page.fill('#rem-date', jour(1));
  assert.strictEqual(await heure(), '14:25');
  assert.strictEqual((await options(0)).length, 24);
  // 9 h demain, puis aujourd'hui, puis demain : 9 h revient.
  await julie.page.fill('#rem-time', '09:00');
  await julie.page.fill('#rem-date', jour(0));
  assert.strictEqual(await heure(), '15:00');
  await julie.page.fill('#rem-date', jour(1));
  assert.strictEqual(await heure(), '09:00');
  await julie.page.click('#reminder-close');
  await julie.page.locator('#sheet-reminder').waitFor({ state: 'hidden' });
  // Tard le soir : demain, 9 h.
  await julie.page.evaluate(() => { document.getElementById('rem-date').value = ''; });
  await aParis('23:20');
  await ouvrirAjout(julie);
  await julie.page.selectOption('#rem-repeat', 'once');
  assert.strictEqual(await julie.page.inputValue('#rem-date'), jour(1));
  assert.strictEqual(await heure(), '09:00');
  // Aujourd'hui choisi quand même à cette heure-là : la première minute à venir.
  await julie.page.fill('#rem-date', jour(0));
  assert.strictEqual(await heure(), '23:25');
  // Essai joué l'après-midi ou le soir : 14 h 22 est avant l'heure du serveur, Firestore le note. Rien d'autre n'est toléré.
  banc.tolerer(julie, /Detected an update time that is in the future/);
});

// 2e passe par écran, 31/12 : ce qui trompait sans rien dire.
test('Rappel : neuf à chaque ajout, fin trop tôt, deux proches en même temps, déjà confirmé, appli rouverte le lendemain', async () => {
  const julie = await banc.telephone('Julie');
  const p = julie.page;
  const { fid } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  await g.ouvrirTuile(julie, 'agenda');
  // La page seule est à demain, midi à Paris (après l'heure du serveur : Firestore signale une heure en retard).
  const utc = new Date(`${jour(1)}T12:00:00Z`);
  const midi = utc.getTime() - (new Date(utc.toLocaleString('sv-SE', { timeZone: 'Europe/Paris' }).replace(' ', 'T') + 'Z') - utc);
  await p.clock.setFixedTime(new Date(midi));
  const fermee = () => p.locator('#sheet-reminder').waitFor({ state: 'hidden' });

  await ouvrirAjout(julie);
  await p.fill('#rem-title', 'Kiné');
  await p.check('input[name="rem-kind"][value="rdv"]');
  await p.selectOption('#rem-repeat', 'weekly');
  const semaine = (n) => new Date(`${jour(n)}T12:00:00Z`).getUTCDay();
  await p.locator(`#rem-days input[value="${semaine(4)}"]`).check();
  await p.fill('#rem-time', '14:30');
  // Jusqu'à demain, alors qu'il tombe dans 3 jours : il n'aurait jamais sonné.
  await p.fill('#rem-fin', jour(2));
  await p.click('#btn-reminder');
  await p.locator('#rem-error', { hasText: 'Il ne sonnera pas d\'ici là' }).waitFor();
  await p.fill('#rem-fin', jour(4));
  await p.click('#btn-reminder');
  await fermee();
  await ouvrirAjout(julie);
  assert.deepStrictEqual(await p.evaluate(() => [document.querySelector('input[name="rem-kind"]:checked').value, document.getElementById('rem-repeat').value, document.getElementById('rem-time').value]),
    ['medicament', 'daily', '09:00'], 'rien du rappel précédent');
  await p.fill('#rem-title', 'Gouttes');
  await p.click('#btn-reminder');
  await fermee();
  const gouttes = p.locator('#reminders li', { hasText: 'Gouttes' });
  const lire = async () => (await g.liste(`families/${fid}/reminders`)).find((r) => /^Gouttes/.test(r.title));
  const { id } = await g.attendreBase(lire, 'rappel écrit');
  const ref = s.db.doc(`families/${fid}/reminders/${id}`);

  // Fenêtre ouverte, un autre proche change l'heure : corriger le texte ne remet pas l'ancienne heure.
  await gouttes.locator('.reminder-title').click();
  await p.locator('#sheet-reminder').waitFor({ state: 'visible' });
  await ref.update({ time: '08:00' });
  await gouttes.filter({ hasText: 'à 8 h' }).waitFor();
  await p.fill('#rem-title', 'Gouttes des yeux');
  await p.click('#btn-reminder');
  await fermee();
  const r = await g.attendreBase(async () => { const x = await lire(); return x.title === 'Gouttes des yeux' && x; }, 'texte modifié');
  assert.strictEqual(r.time, '08:00', 'l\'heure de l\'autre proche est gardée');

  // « Enregistrer » sans rien changer : rien n'est écrit.
  await gouttes.locator('.reminder-title').click();
  await p.locator('#sheet-reminder').waitFor({ state: 'visible' });
  await p.click('#btn-reminder');
  await fermee();
  await g.toast(julie, 'Rien n\'a changé');
  assert.ok((await lire()).modifieLe.isEqual(r.modifieLe));

  // Confirmé ce matin, remis à ce soir : la tablette ne sonnera pas aujourd'hui, c'est dit.
  await ref.update({ lastAck: `${jour(1)} 08:05` });
  await gouttes.locator('.seen').waitFor();
  await gouttes.locator('.reminder-title').click();
  await p.locator('#sheet-reminder').waitFor({ state: 'visible' });
  await p.fill('#rem-time', '20:00');
  await p.click('#btn-reminder');
  await p.locator('.dialog', { hasText: /a déjà confirmé ce rappel aujourd'hui\. Il ne sonnera donc pas aujourd'hui à 20 h/ }).waitFor();
  await p.waitForTimeout(550);
  await g.repondre(julie, 'OK');

  // Un rendez-vous confirmé puis repoussé sonne à sa nouvelle heure (tablette 2.99.155) : rien à dire.
  await ref.update({ kind: 'rdv' });
  await gouttes.filter({ hasText: /Rendez-vous/i }).waitFor();
  await gouttes.locator('.reminder-title').click();
  await p.locator('#sheet-reminder').waitFor({ state: 'visible' });
  await p.fill('#rem-time', '21:00');
  await p.click('#btn-reminder');
  await gouttes.filter({ hasText: 'à 21 h' }).waitFor();
  await p.waitForTimeout(900);
  assert.strictEqual(await p.locator('.dialog', { hasText: 'déjà confirmé' }).count(), 0);

  // Appli rouverte le lendemain, sans rien de neuf dans la base : la confirmation d'hier n'est plus « aujourd'hui ».
  await p.clock.setFixedTime(new Date(midi + 86_400_000));
  await p.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await gouttes.locator('.seen').waitFor({ state: 'detached', timeout: 5000 });
});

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
