// Réglages de la tablette (propriétaire), dépannage à distance, profil, plusieurs familles,
// départ d'un proche, déconnexion et reconnexion.

const test = require('node:test');
const assert = require('node:assert');
const banc = require('../banc');
const g = require('../gestes');

const { s } = banc;

banc.brancher();

async function modifier(t, carte) {
  await t.page.click(`#${carte} .setting-modify`);
  await t.page.locator(`#${carte} .setting-edit`).waitFor({ state: 'visible' });
}
const enregistrer = (t, carte) => t.page.click(`#${carte} .setting-edit button[type=submit]`);

test('Réglages de la tablette : nom, options et jeux, volume, nuit, météo, photo de Mamie, dépannage', async () => {
  const julie = await banc.telephone('Julie');
  const { fid, tab } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  // Trois choix en haut de Réglages (Tanguy, 20/11) : un responsable arrive sur « La tablette » ; les membres et
  // « Inviter un proche » sont dans « La famille ».
  await g.ouvrirTuile(julie, 'settings');
  assert.deepStrictEqual(await julie.page.locator('#view-settings [data-reglages-choix]:visible').allInnerTexts(), ['La tablette', 'La famille', 'Mon profil']);
  await julie.page.locator('#rg-tablette').waitFor({ state: 'visible' });
  assert.strictEqual(await julie.page.locator('#members').isVisible(), false, 'les membres ne sont plus sous « La tablette »');
  await julie.page.locator('#tablette-etat', { hasText: /En ligne|Hors ligne/ }).waitFor();
  await g.panneau(julie, 'famille');
  await julie.page.locator('#members li', { hasText: 'Julie' }).locator('.badge', { hasText: 'Responsable' }).waitFor();
  // La tablette n'est pas un membre (Tanguy, 30/11) : seuls les proches sont listés.
  assert.strictEqual(await julie.page.locator('#members li', { hasText: 'Tablette' }).count(), 0, 'pas de ligne « Tablette » parmi les membres');
  assert.strictEqual(await julie.page.locator('#volume-card').isVisible(), false, 'les réglages de la tablette ne sont pas sous « La famille »');
  await julie.page.click('#btn-invite-famille');
  await g.attendreVue(julie, 'view-invite');
  // Retour : on revient sur Réglages, toujours sur « La famille ».
  await julie.page.click('#view-invite .back');
  await g.attendreVue(julie, 'view-settings');
  await julie.page.locator('#rg-famille').waitFor({ state: 'visible' });
  await g.panneau(julie, 'tablette');
  // Météo de la ville du point relais (commande), donnée par le serveur à l'installation.
  assert.strictEqual(await julie.page.locator('#meteo-current').innerText(), 'Saint-Martin-de-Valamas');

  // Nom de la tablette.
  await modifier(julie, 'family-name-card');
  assert.strictEqual(await julie.page.inputValue('#family-name'), 'Mamie Emma');
  await julie.page.fill('#family-name', 'Mamie Jeanne');
  await enregistrer(julie, 'family-name-card');
  await g.toast(julie, 'Nom enregistré');
  await julie.page.locator('#family-name-value', { hasText: 'Mamie Jeanne' }).waitFor();
  assert.strictEqual((await g.lire(`families/${fid}`)).name, 'Mamie Jeanne');

  // Les anciennes « Options de la tablette », rangées par sujet (Tanguy, 20/11).
  // Son : la lecture à voix haute se coupe sans « Enregistrer », mais après une confirmation (Tanguy, 12/12) ;
  // « Annuler » la laisse allumée sans rien écrire ; double appui = une seule fenêtre, une seule écriture.
  const rev0 = (await g.lire(`families/${fid}`)).rev || 0;
  assert.strictEqual(await julie.page.isChecked('#opt-lecture'), true, 'lecture activée au départ');
  await julie.page.locator('#opt-lecture-ligne').scrollIntoViewIfNeeded();
  await julie.page.click('#opt-lecture-ligne .toggle-text');
  assert.match(await g.texteFenetre(julie), /Couper la lecture à voix haute \? La tablette affichera toujours les messages et les rappels, mais ne les lira plus à voix haute\./);
  await g.repondre(julie, 'Annuler');
  assert.strictEqual(await julie.page.isChecked('#opt-lecture'), true, 'Annuler : la lecture reste allumée');
  assert.strictEqual((await g.lire(`families/${fid}`)).rev || 0, rev0, 'Annuler : rien d\'écrit');
  await g.doubleAppui(julie, '#opt-lecture-ligne .toggle-text');
  await g.texteFenetre(julie);
  await julie.page.waitForTimeout(400);
  assert.strictEqual(await julie.page.locator('.dialog-back:not(.closing)').count(), 1, 'double appui : une seule fenêtre');
  assert.strictEqual(await julie.page.isChecked('#opt-lecture'), false, 'pendant la question, l\'interrupteur montre le choix');
  await g.repondre(julie, 'Couper');
  await g.toast(julie, 'Lecture à voix haute coupée');
  await g.attendreBase(async () => (await g.lire(`families/${fid}`)).options.lecture === false, 'lecture coupée');
  await julie.page.waitForTimeout(600);
  assert.strictEqual((await g.lire(`families/${fid}`)).rev, rev0 + 1, 'double appui : une seule écriture');
  assert.strictEqual(await julie.page.isChecked('#opt-lecture'), false);
  // Durée d'un envoi à l'écran et luminosité : plus réglables (Tanguy, 14/12) ; la tablette garde 5 minutes et 70 %.
  for (const carte of ['duree-card', 'luminosite-card']) {
    assert.strictEqual(await julie.page.locator(`#${carte}`).count(), 0, `plus de réglage ${carte}`);
  }
  // Radio retirée le 07/12 (Tanguy) : plus de carte dans les réglages.
  assert.strictEqual(await julie.page.locator('#radio-card').count(), 0, 'plus de réglage Radio');
  // Jeux : éteints au départ ; un seul interrupteur pour les deux jeux (Tanguy, 14/12), un toucher et c'est envoyé.
  await julie.page.waitForTimeout(2800); // le toast précédent s'en va
  assert.strictEqual(await julie.page.isChecked('#opt-jeux'), false, 'jeux éteints au départ');
  assert.strictEqual(await julie.page.locator('#opt-jeu-paires, #opt-jeu-mots, #opt-jeu-solitaire').count(), 0, 'plus de choix jeu par jeu');
  await julie.page.click('#opt-jeux-ligne .toggle-text');
  await g.toast(julie, 'Jeux ajoutés sur la tablette');
  assert.strictEqual(await julie.page.locator('.dialog-back').count(), 0, 'allumer : aucune fenêtre');
  await g.attendreBase(async () => (await g.lire(`families/${fid}`)).options.jeux?.mots === true, 'jeux allumés');
  // Les enlever demande d'abord une confirmation ; Annuler laisse tout comme avant.
  await julie.page.waitForTimeout(2800);
  await julie.page.click('#opt-jeux-ligne .toggle-text');
  assert.match(await g.texteFenetre(julie), /Enlever les jeux de la tablette \?/);
  await g.repondre(julie, 'Annuler');
  assert.strictEqual(await julie.page.isChecked('#opt-jeux'), true, 'Annuler : les jeux restent');
  await julie.page.waitForTimeout(2800); // le toast précédent s'en va
  await julie.page.click('#opt-rappels-accueil-ligne .toggle-text');
  assert.match(await g.texteFenetre(julie), /Enlever le prochain rappel de l'accueil \?/);
  await g.repondre(julie, 'Enlever');
  await g.toast(julie, 'Prochain rappel enlevé de l\'accueil');
  // Rallumer ne demande rien (Tanguy, 12/12) ; puis on l'enlève de nouveau pour la suite.
  await julie.page.waitForTimeout(2800); // le toast précédent s'en va
  await julie.page.click('#opt-rappels-accueil-ligne .toggle-text');
  await g.toast(julie, 'Prochain rappel affiché sur l\'accueil');
  assert.strictEqual(await julie.page.locator('.dialog-back').count(), 0, 'rallumer : aucune fenêtre');
  await julie.page.waitForTimeout(2800);
  await julie.page.click('#opt-rappels-accueil-ligne .toggle-text');
  await g.repondre(julie, 'Enlever');
  await g.toast(julie, 'Prochain rappel enlevé de l\'accueil');
  // Météo : l'interrupteur seul, sans changer de ville.
  await modifier(julie, 'meteo-card');
  assert.strictEqual(await julie.page.isChecked('#opt-meteo'), true);
  // Un seul champ « Ville ou code postal », qui montre la ville en place (posée à la commande) : Tanguy, 09/12.
  assert.strictEqual(await julie.page.locator('#meteo-ville-titre').innerText(), 'Ville ou code postal');
  assert.strictEqual(await julie.page.inputValue('#meteo-ville'), 'Saint-Martin-de-Valamas');
  assert.strictEqual(await julie.page.locator('#meteo-villes').isVisible(), false);
  await julie.page.locator('#opt-meteo').setChecked(false);
  await enregistrer(julie, 'meteo-card');
  await g.toast(julie, 'Météo enlevée de l\'accueil');
  await julie.page.locator('#meteo-current', { hasText: 'Enlevée de l\'accueil · Saint-Martin-de-Valamas' }).waitFor();
  // Sécurité : le bouton SOS est sur la même ligne que l'ordre d'appel. Le couper n'enregistre pas d'ordre.
  await modifier(julie, 'sos-ordre-card');
  assert.strictEqual(await julie.page.isChecked('#opt-sos'), true, 'SOS activé à l\'installation');
  await julie.page.locator('#opt-sos').setChecked(false);
  await enregistrer(julie, 'sos-ordre-card');
  await g.toast(julie, 'SOS famille enlevé de la tablette');
  await julie.page.locator('#sos-ordre-value', { hasText: /^SOS désactivé$/ }).waitFor();
  let fam0 = await g.lire(`families/${fid}`);
  assert.strictEqual(fam0.sosOrdre, undefined, 'aucun ordre figé en coupant le bouton');
  await modifier(julie, 'sos-ordre-card');
  await julie.page.locator('#opt-sos').setChecked(true);
  await enregistrer(julie, 'sos-ordre-card');
  await g.toast(julie, 'SOS famille activé sur la tablette');
  // Bouton « Appeler le 15 » (Tanguy, 28/12) : même fenêtre, à part du SOS ; l'enlever demande une confirmation.
  await modifier(julie, 'sos-ordre-card');
  assert.strictEqual(await julie.page.isChecked('#opt-quinze'), true, 'affiché sans réglage');
  await julie.page.locator('#opt-sos').setChecked(false);
  assert.strictEqual(await julie.page.locator('#opt-quinze-ligne').isVisible(), false, 'sans SOS, pas de bouton du 15 à régler');
  await julie.page.locator('#opt-sos').setChecked(true);
  await julie.page.locator('#opt-quinze').setChecked(false);
  await enregistrer(julie, 'sos-ordre-card');
  assert.match(await g.texteFenetre(julie), /Enlever le bouton « Appeler le\s15 » \? Si personne ne répond au SOS, la tablette .* ne le proposera plus\. Pour appeler les secours, il faudra un autre téléphone\./);
  await g.repondre(julie, 'Annuler');
  assert.strictEqual(await julie.page.isChecked('#opt-quinze'), true, 'Annuler : rien ne change');
  assert.strictEqual((await g.lire(`families/${fid}`)).options.quinze, undefined);
  await julie.page.locator('#opt-quinze').setChecked(false);
  await enregistrer(julie, 'sos-ordre-card');
  await g.repondre(julie, 'Enlever');
  await g.toast(julie, 'Bouton « Appeler le 15 » enlevé de la tablette');
  fam0 = await g.lire(`families/${fid}`);
  assert.strictEqual(fam0.options.quinze, false);
  assert.strictEqual(fam0.options.sos, true, 'le SOS reste');
  assert.strictEqual(fam0.sosOrdre, undefined);
  await modifier(julie, 'sos-ordre-card');
  assert.strictEqual(await julie.page.isChecked('#opt-quinze'), false);
  await julie.page.locator('#opt-quinze').setChecked(true);
  await enregistrer(julie, 'sos-ordre-card');
  await g.toast(julie, 'Bouton « Appeler le 15 » remis sur la tablette');
  // Chaque réglage n'a changé que le sien : rien n'a été écrasé par un autre.
  fam0 = await g.lire(`families/${fid}`);
  const options = fam0.options;
  assert.strictEqual(options.dureeAffichage, undefined, 'plus de durée d\'affichage écrite');
  assert.strictEqual(options.lecture, false);
  assert.strictEqual(options.sos, true);
  assert.strictEqual(options.meteo, false);
  assert.strictEqual(options.rappelsAccueil, false);
  assert.strictEqual(options.radio, undefined, 'plus de radio dans les options');
  assert.deepStrictEqual(options.jeux, { paires: true, mots: true });

  // Volumes : sonnerie, vidéos et messages lus, appels. Glisser une barre ne fait rien sonner : la tablette ne
  // joue un son que sur « Écouter », une seule demande même au double appui (Tanguy, 19/11). Pas de
  // récapitulatif « La tablette sonne à 70 % » au-dessus d'Enregistrer (Tanguy, 17/11 : inutile).
  const essaisSon = async () => (await g.liste(`families/${fid}/commands`)).filter((d) => d.type === 'son');
  await modifier(julie, 'volume-card');
  assert.strictEqual(await julie.page.inputValue('#volume-appel'), '100', 'appels au plus fort par défaut');
  // Le bouton dit où ça sonne : « Sur la tablette » (Tanguy, 14/12 : le petit texte n'est jamais lu, il est retiré).
  assert.deepStrictEqual(await julie.page.locator('#form-volume .volume-essai').allInnerTexts(), ['Sur la tablette', 'Sur la tablette', 'Sur la tablette'], 'plus de « Écouter » dans Volumes');
  // Tablette hors ligne : « Écouter » le dit, sans « Écoute… » ni demande envoyée (09/12). Puis elle revient en ligne.
  await julie.page.locator('#volume-card .volume-essai[data-essai="sonnerie"]').click();
  await g.toast(julie, 'La tablette est hors ligne : elle ne peut pas sonner pour le moment.');
  assert.strictEqual(await julie.page.locator('#volume-card .volume-essai.en-cours').count(), 0);
  assert.strictEqual((await essaisSon()).length, 0, 'aucune demande partie');
  for (const m of (await g.liste(`families/${fid}/members`)).filter((x) => x.role === 'tablette')) {
    await s.db.doc(`families/${fid}/members/${m.id}`).update({ lastOnline: s.FieldValue.serverTimestamp() });
  }
  await julie.page.locator('#view-settings', { hasText: 'En ligne' }).first().waitFor();
  await julie.page.locator('#volume-sonnerie').fill('70');
  await julie.page.locator('#volume').fill('50');
  await julie.page.locator('#volume-appel').fill('80');
  for (const barre of ['#volume-sonnerie', '#volume', '#volume-appel']) {
    await julie.page.locator(barre).focus();
    await julie.page.keyboard.press('ArrowLeft');
    await julie.page.keyboard.press('ArrowRight');
  }
  await julie.page.locator('#volume-sonnerie-val', { hasText: '70 %' }).waitFor();
  await julie.page.waitForTimeout(1500);
  assert.strictEqual((await essaisSon()).length, 0, 'aucun son demandé en changeant un réglage');
  assert.strictEqual(await julie.page.locator('#volume-card').getByText(/La tablette (sonne|parle) à/).count(), 0, 'plus de récapitulatif');
  // Chaque « Écouter », touché deux fois de suite : une seule demande, et le bouton change tout de suite.
  const tablettes = (await g.liste(`families/${fid}/members`)).filter((m) => m.role === 'tablette').length;
  assert.ok(tablettes >= 1, 'une tablette dans la famille');
  const attendus = { sonnerie: [70, 'elle sonne.'], voix: [50, 'elle parle.'], appel: [80, 'elle parle comme pendant un appel.'] };
  let total = 0;
  // Chaque essai prévient d'abord, en gros, que ça sonne chez la personne (Tanguy, 14/12).
  // Annuler : rien ne part.
  await julie.page.click('#volume-card .volume-essai[data-essai="sonnerie"]');
  assert.match(await g.texteFenetre(julie), /La tablette de .+ va sonner chez elle, au volume choisi\./);
  await g.repondre(julie, 'Annuler');
  await julie.page.waitForTimeout(800);
  assert.strictEqual((await essaisSon()).length, 0, 'Annuler : rien ne sonne');
  for (const [quoi, [volume, mot]] of Object.entries(attendus)) {
    const bouton = `#volume-card .volume-essai[data-essai="${quoi}"]`;
    assert.strictEqual(await julie.page.locator(bouton).innerText(), 'Sur la tablette');
    await g.doubleAppui(julie, bouton);
    // Chaque essai redemande (Tanguy, 14/12) ; double appui : une seule question.
    await g.texteFenetre(julie);
    await julie.page.waitForTimeout(300);
    assert.strictEqual(await julie.page.locator('.dialog-back:not(.closing)').count(), 1, 'double appui : une seule question');
    await g.repondre(julie, quoi === 'sonnerie' ? 'Faire sonner' : 'Faire parler');
    await julie.page.locator(`#volume-card .volume-essai.en-cours[data-essai="${quoi}"]`, { hasText: quoi === 'sonnerie' ? 'Elle sonne…' : 'Elle parle…' }).waitFor();
    await g.toast(julie, `Écoutez la tablette : ${mot}`);
    total += tablettes;
    const c = await g.attendreBase(async () => { const l = await essaisSon(); return l.length >= total && l; }, `essai ${quoi}`);
    await julie.page.waitForTimeout(800);
    const deCeType = (await essaisSon()).filter((d) => d.quoi === quoi);
    assert.strictEqual(deCeType.length, tablettes, `double appui sur « Écouter » (${quoi}) : une seule demande`);
    assert.ok(deCeType.every((d) => d.volume === volume), `${quoi} au niveau de la barre`);
    if (quoi !== 'sonnerie') assert.match(deCeType[0].parle, /Vous m'entendez bien \?/);
    assert.ok(c.length >= total);
  }
  // Le son fini, le bouton redevient « Sur la tablette ».
  await julie.page.locator('#volume-card .volume-essai[data-essai="appel"]:not(.en-cours)', { hasText: 'Sur la tablette' }).waitFor();
  await enregistrer(julie, 'volume-card');
  await g.toast(julie, 'Volumes enregistrés');
  // La tablette repart hors ligne pour la suite (dépannage : « ne redémarrera qu'une fois reconnectée »).
  for (const m of (await g.liste(`families/${fid}/members`)).filter((x) => x.role === 'tablette')) {
    await s.db.doc(`families/${fid}/members/${m.id}`).update({ lastOnline: s.FieldValue.delete() });
  }
  await julie.page.locator('#view-settings', { hasText: 'Hors ligne' }).first().waitFor();
  const fam = await g.lire(`families/${fid}`);
  assert.deepStrictEqual([fam.volume, fam.volumeSonnerie, fam.volumeAppel], [50, 70, 80]);
  await julie.page.locator('#volume-text', { hasText: 'Sonnerie 70 · Vidéos 50 · Appels 80' }).waitFor();
  assert.strictEqual((await essaisSon()).length, total, 'Enregistrer ne fait rien sonner');

  // Sonnerie d'appel (Tanguy, 23/11 puis 14/12) : quatre sons, Défaut par défaut ; le son des envois
  // est figé (ding-dong), plus de choix ni de sous-titres.
  await julie.page.locator('#sons-value', { hasText: 'Défaut' }).waitFor();
  await modifier(julie, 'sons-card');
  assert.deepStrictEqual(await julie.page.locator('#sons-appel strong').allInnerTexts(), ['Défaut', 'Téléphone d\'autrefois', 'Classique', 'Titania']);
  assert.strictEqual(await julie.page.locator('#sons-arrivee, #form-sons legend').count(), 0, 'plus de choix du son des envois');
  assert.strictEqual(await julie.page.isChecked('#sons-appel input[value=tablette]'), true);
  // « Écouter » joue le son SUR LE TÉLÉPHONE (Tanguy, 09/12) : rien n'est demandé à la tablette, la coche ne bouge
  // pas, un seul son à la fois, « Arrêter » ou fermer la carte coupe le son. Chaque son a son « Écouter » (14/12).
  await julie.page.locator('#form-sons', { hasText: '« Écouter » joue le son sur votre téléphone, pas sur la tablette.' }).waitFor();
  assert.strictEqual(await julie.page.locator('#form-sons .son-essai').count(), 4, 'un « Écouter » par son, Défaut compris');
  await julie.page.evaluate(() => {
    window.__sons = [];
    const jouer = HTMLMediaElement.prototype.play;
    const pause = HTMLMediaElement.prototype.pause;
    HTMLMediaElement.prototype.play = function play() { window.__sons.push(`joue ${new URL(this.src).pathname}`); return jouer.call(this); };
    HTMLMediaElement.prototype.pause = function coupe() { if (this.src) window.__sons.push(`coupe ${new URL(this.src).pathname}`); return pause.call(this); };
  });
  const sons = () => julie.page.evaluate(() => window.__sons);
  const autrefois = '#sons-appel .son-ligne:nth-child(2) .son-essai';
  const classique = '#sons-appel .son-ligne:nth-child(3) .son-essai';
  const defaut = '#sons-appel .son-ligne:nth-child(1) .son-essai'; // 3,7 s
  await julie.page.locator(autrefois).click();
  await julie.page.locator(`${autrefois}.en-cours`, { hasText: 'Arrêter' }).waitFor();
  assert.deepStrictEqual(await sons(), ['joue /sons/sonnerie_autrefois.mp3']);
  assert.strictEqual(await julie.page.isChecked('#sons-appel input[value=tablette]'), true, 'écouter n\'est pas choisir');
  // Un autre son : le premier se tait.
  await julie.page.locator(classique).click();
  await julie.page.locator(`${classique}.en-cours`, { hasText: 'Arrêter' }).waitFor();
  await julie.page.locator(`${autrefois}:not(.en-cours)`, { hasText: 'Écouter' }).waitFor();
  assert.deepStrictEqual(await sons(), ['joue /sons/sonnerie_autrefois.mp3', 'coupe /sons/sonnerie_autrefois.mp3', 'joue /sons/sonnerie_classique.mp3']);
  // Le même bouton : « Arrêter ».
  await julie.page.locator(classique).click();
  await julie.page.locator(`${classique}:not(.en-cours)`, { hasText: 'Écouter' }).waitFor();
  assert.strictEqual((await sons()).at(-1), 'coupe /sons/sonnerie_classique.mp3');
  // Le son passe deux fois (4 s chacun), puis se tait de lui-même (Tanguy, 14/12).
  await julie.page.evaluate(() => { window.__sons = []; });
  await julie.page.locator(defaut).click();
  await julie.page.locator(`${defaut}.en-cours`).waitFor();
  await julie.page.locator(`${defaut}:not(.en-cours)`, { hasText: 'Écouter' }).waitFor({ timeout: 15000 });
  assert.deepStrictEqual((await sons()).filter((x) => x.startsWith('joue')), ['joue /sons/sonnerie_defaut.mp3', 'joue /sons/sonnerie_defaut.mp3']);
  // Fermer la carte pendant un son : il se tait.
  await julie.page.locator(autrefois).click();
  await julie.page.locator(`${autrefois}.en-cours`).waitFor();
  await julie.page.locator('#sons-card .setting-cancel').click();
  await g.attendreBase(async () => (await sons()).at(-1) === 'coupe /sons/sonnerie_autrefois.mp3', 'le son se tait quand la carte se ferme');
  // Rien n'est parti vers la tablette : seuls les essais de volume la font sonner.
  await julie.page.waitForTimeout(500);
  assert.strictEqual((await essaisSon()).length, total, 'aucune demande à la tablette');
  assert.ok((await essaisSon()).every((d) => !('son' in d) && d.quoi !== 'arrivee'));
  await modifier(julie, 'sons-card');
  await julie.page.locator('#sons-appel .son-ligne:nth-child(4) label').click();
  await enregistrer(julie, 'sons-card');
  await g.toast(julie, 'Sonnerie enregistrée');
  const famSons = await g.lire(`families/${fid}`);
  assert.strictEqual(famSons.sonAppel, 'titania');
  assert.ok(!('sonArrivee' in famSons), 'le son des envois n\'est plus écrit');
  await julie.page.locator('#sons-value', { hasText: 'Titania' }).waitFor();

  // Nuit : le coucher se choisit le soir (19 h à minuit, Tanguy 15/12), le réveil le matin (5 h à 10 h), par demi-heure
  // (Tanguy, 17/11) ; puis de 22 h à 6 h 30.
  await modifier(julie, 'sleep-card');
  const heures = (sel) => julie.page.locator(`${sel} option`).evaluateAll((os) => os.map((o) => o.textContent));
  assert.deepStrictEqual(await heures('#sleep-from'), ['19 h', '19 h 30', '20 h', '20 h 30', '21 h', '21 h 30', '22 h', '22 h 30', '23 h', '23 h 30', 'minuit']);
  assert.deepStrictEqual(await heures('#sleep-to'), ['5 h', '5 h 30', '6 h', '6 h 30', '7 h', '7 h 30', '8 h', '8 h 30', '9 h', '9 h 30', '10 h']);
  assert.deepStrictEqual([await julie.page.inputValue('#sleep-from'), await julie.page.inputValue('#sleep-to')], ['23:0', '5:0'], 'par défaut 23 h à 5 h (Tanguy, 17/11)');
  // T-003 (17/11) : réveil réglé à « 20 h 30 » dans l'ancienne liste de 0 h à 23 h 30 (8 h 30 voulu ?), la tablette
  // en nuit 23 h 30 sur 24. Plus aucune heure du soir dans le réveil, ni du matin dans le coucher.
  for (const [liste, interdite] of [['#sleep-to', '20:30'], ['#sleep-to', '12:0'], ['#sleep-from', '8:30'], ['#sleep-from', '0:30']]) {
    assert.strictEqual(await julie.page.locator(`${liste} option[value="${interdite}"]`).count(), 0, `${liste} ${interdite}`);
  }
  await julie.page.selectOption('#sleep-from', '22:0');
  await julie.page.selectOption('#sleep-to', '6:30');
  await enregistrer(julie, 'sleep-card');
  await g.toast(julie, 'Enregistré : écran éteint de 22 h à 6 h 30');
  assert.deepStrictEqual((await g.lire(`families/${fid}`)).veille, { active: true, de: 22, a: 6, aMin: 30 });
  await julie.page.locator('#sleep-value', { hasText: 'Écran éteint de 22 h à 6 h 30' }).waitFor();

  // Météo : code postal puis commune, et la météo remise sur l'accueil du même coup.
  await modifier(julie, 'meteo-card');
  await julie.page.locator('#opt-meteo').setChecked(true);
  const villes = () => julie.page.locator('#meteo-villes .ville-choix').evaluateAll((bs) => bs.map((b) => [...b.children].map((e) => e.textContent).join(' | ')));
  // Un code postal : toutes ses communes, par ordre alphabétique, le nom puis « code postal · département ».
  await julie.page.fill('#meteo-ville', '69650');
  await julie.page.locator('#meteo-villes .ville-choix').nth(1).waitFor();
  assert.deepStrictEqual(await villes(), ['Quincieux | 69650 · Rhône', 'Saint-Germain-au-Mont-d\'Or | 69650 · Rhône']);
  // Un nom tapé sans toucher la liste : rien n'est deviné.
  await enregistrer(julie, 'meteo-card');
  await julie.page.locator('#meteo-error', { hasText: 'Touchez la ville dans la liste.' }).waitFor();
  // Un début de nom, sans accent ni majuscule : les villes qui commencent ainsi.
  await julie.page.fill('#meteo-ville', 'saint-re');
  await julie.page.locator('#meteo-villes .ville-choix', { hasText: 'Saint-Remy-en-Bouzemont' }).waitFor();
  assert.deepStrictEqual(await villes(), ['Saint-Remy-en-Bouzemont-Saint-Genest-et-Isson | 51290 · Marne']);
  assert.strictEqual(await julie.page.locator('#meteo-error').isVisible(), false);
  // Rien trouvé : un mot calme, pas de liste vide.
  await julie.page.fill('#meteo-ville', 'zzzz');
  await julie.page.locator('#meteo-error', { hasText: 'Aucune ville trouvée. Vérifiez l\'orthographe, ou tapez son code postal.' }).waitFor();
  assert.strictEqual(await julie.page.locator('#meteo-villes').isVisible(), false);
  // On touche la ville : son nom va dans le champ, la liste se range, le code postal reste dit dessous.
  await julie.page.fill('#meteo-ville', 'saint-re');
  await julie.page.locator('#meteo-villes .ville-choix').first().click();
  assert.strictEqual(await julie.page.inputValue('#meteo-ville'), 'Saint-Remy-en-Bouzemont-Saint-Genest-et-Isson');
  assert.strictEqual(await julie.page.locator('#meteo-villes').isVisible(), false);
  assert.strictEqual(await julie.page.locator('#meteo-choisie').innerText(), 'Saint-Remy-en-Bouzemont-Saint-Genest-et-Isson · 51290 · Marne');
  await enregistrer(julie, 'meteo-card');
  await g.toast(julie, 'Ville envoyée à la tablette');
  const apresMeteo = await g.lire(`families/${fid}`);
  assert.strictEqual(apresMeteo.meteoVille.nom, 'Saint-Remy-en-Bouzemont-Saint-Genest-et-Isson');
  assert.strictEqual(apresMeteo.options.meteo, true);
  assert.strictEqual(apresMeteo.options.lecture, false, 'les autres options gardées');

  // Photo de Mamie (affichée quand elle appelle) : sur les deux fiches de la tablette.
  await julie.page.click('#family-name-card .setting-modify');
  await julie.page.locator('#tablet-face-card').waitFor({ state: 'visible' });
  await julie.page.setInputFiles('#in-tface-gallery', await g.photo({ largeur: 1000, hauteur: 1400, texte: 'Mamie' }));
  // Aperçu seulement : rien sur les fiches avant « Enregistrer » (Tanguy, 14/12).
  await julie.page.locator('#tface-attente', { hasText: 'Touchez Enregistrer pour la garder.' }).waitFor();
  await julie.page.locator('#tface-img').waitFor({ state: 'visible' });
  await julie.page.waitForTimeout(800);
  assert.ok(!(await g.lire(`families/${fid}/members/${tab.tabletUid}`)).face, 'pas encore sur la fiche');
  await julie.page.click('#family-name-card .setting-edit button[type=submit]');
  await g.toast(julie, 'Photo enregistrée');
  for (const uid of [tab.tabletUid, tab.callsUid]) {
    await g.attendreBase(async () => (await g.lire(`families/${fid}/members/${uid}`)).face, `photo sur la fiche ${uid}`);
  }

  // Enregistrée, la fiche se referme et la montre (Tanguy, 23/11).
  await julie.page.locator('#family-name-card .setting-edit').waitFor({ state: 'hidden' });
  await julie.page.locator('#tface-img').waitFor({ state: 'visible' });
  // Dépannage : « Vérifier la tablette », la tablette répond.
  await julie.page.locator('#remote-card').waitFor({ state: 'visible' });
  await julie.page.click('#remote-card summary');
  // Aucun signe de vie de la tablette (aucune vraie tablette ici) : « Redémarrer » n'est pas proposé (Tanguy, 08/12).
  assert.ok(await julie.page.locator('#remote-card [data-cmd="restart"]').isHidden());
  await julie.page.click('#remote-card [data-cmd="status"]');
  const [cmd] = await g.attendreBase(async () => { const l = await g.liste(`families/${fid}/commands`); return l.filter((c) => c.type === 'status').length && l.filter((c) => c.type === 'status'); }, 'commande écrite');
  assert.strictEqual(cmd.state, 'pending');
  assert.ok([tab.tabletUid, tab.callsUid].includes(cmd.target));
  await s.db.doc(`families/${fid}/commands/${cmd.id}`).update({ state: 'done', result: 'Wifi « Maison », internet OK, carte SIM présente (réseau 4G, Orange LTE bande 20 -97 dBm). Batterie 87 % (en charge). Version 2.99.135, canal normal.', doneAt: s.FieldValue.serverTimestamp() });
  // Sa réponse arrive en mots de tous les jours, dans une fenêtre (Tanguy, 11/12) : ni bande, ni dBm, ni canal.
  const etat = julie.page.locator('.dialog-etat-tablette');
  await etat.locator('.dialog-title', { hasText: 'La tablette va bien' }).waitFor();
  const lu = await etat.innerText();
  assert.match(lu, /« Maison »/);
  assert.match(lu, /87 %, en charge/);
  assert.doesNotMatch(lu, /dBm|bande|canal|internet OK/);
  await etat.locator('button', { hasText: 'OK' }).click();
  await etat.waitFor({ state: 'detached' });
  await g.attendreBase(async () => !(await g.liste(`families/${fid}/commands`)).some((c) => c.id === cmd.id), 'commande effacée');
  // Redémarrer : proposé maintenant que la tablette a répondu (avant, sans signe de vie, il ne l'était pas), confirmé avant.
  await julie.page.locator('#remote-card [data-cmd="restart"]').waitFor({ state: 'visible' });
  await julie.page.click('#remote-card [data-cmd="restart"]');
  await g.repondre(julie, 'Annuler');
  assert.strictEqual((await g.liste(`families/${fid}/commands`)).some((c) => c.type === 'restart'), false);
  await julie.page.click('#remote-card [data-cmd="restart"]');
  assert.match(await g.texteFenetre(julie), /Redémarrer la tablette de .+ \? Elle s'éteint et se rallume chez elle : Papote revient en une à quatre minutes\./);
  await g.repondre(julie, 'Redémarrer');
  await g.attendreBase(async () => (await g.liste(`families/${fid}/commands`)).some((c) => c.type === 'restart'), 'redémarrage demandé');
  // La tablette répond avec ses mots à elle (secondes, « verrouillée sur Papote ») : la famille lit une phrase simple.
  const redem = (await g.liste(`families/${fid}/commands`)).find((c) => c.type === 'restart');
  await s.db.doc(`families/${fid}/commands/${redem.id}`).update({ state: 'done', result: 'La tablette a redémarré : Papote est revenue en 12 s, verrouillée sur Papote.', doneAt: s.FieldValue.serverTimestamp() });
  // Dans une fenêtre, jamais en texte sous les boutons (Tanguy, 14/12).
  const fin = julie.page.locator('.dialog-etat-tablette');
  await fin.locator('.dialog-title', { hasText: 'La tablette a redémarré' }).waitFor();
  assert.match(await fin.innerText(), /Papote est de retour\./);
  assert.doesNotMatch(await fin.innerText(), /12 s|verrouillée/);
  assert.ok(await julie.page.locator('#remote-result-box').isHidden(), 'rien sous les boutons');
  await fin.locator('button', { hasText: 'OK' }).click();
});

test('Un proche (pas propriétaire) : réglages de la tablette réservés, profil, apparence, quitter la famille', async () => {
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  const paul = await banc.telephone('Paul');
  const uid = await g.rejoindre(julie, fid, paul, { email: 'paul@exemple.fr', prenom: 'Paul' });

  // Un proche n'a que deux choix : « La famille » (où il arrive) et « Mon profil ».
  await g.ouvrirTuile(paul, 'settings');
  assert.deepStrictEqual(await paul.page.locator('#view-settings [data-reglages-choix]:visible').allInnerTexts(), ['La famille', 'Mon profil']);
  await paul.page.locator('#tablet-owner-note', { hasText: "depuis le téléphone d'un responsable : Julie." }).waitFor();
  await paul.page.locator('#btn-invite-famille').waitFor({ state: 'visible' });
  for (const carte of ['opt-jeux-ligne', 'sons-card', 'sos-ordre-card', 'opt-lecture-ligne', 'opt-raccrocher-ligne', 'volume-card', 'sleep-card', 'meteo-card', 'family-name-card', 'remote-card']) {
    assert.strictEqual(await paul.page.locator(`#${carte}`).isVisible(), false, `${carte} caché pour un proche`);
  }
  await g.retourAccueil(paul); // Réglages : plus de flèche, la barre du bas (23/11)
  await g.attendreVue(paul, 'view-home');

  // Profil : prénom, genre, photo, apparence sombre.
  await g.ouvrirProfil(paul);
  await g.attendreVue(paul, 'view-profile');
  assert.match(await paul.page.locator('#account-email').innerText(), /paul@exemple\.fr/);
  await modifier(paul, 'my-name-card');
  await paul.page.fill('#my-name', 'Paulo');
  await enregistrer(paul, 'my-name-card');
  await g.toast(paul, 'Prénom enregistré');
  await modifier(paul, 'my-genre-card');
  assert.strictEqual(await paul.page.isChecked('input[name="my-genre"][value="homme"]'), true);
  await paul.page.check('input[name="my-genre"][value="femme"]');
  await enregistrer(paul, 'my-genre-card');
  await g.toast(paul, 'Enregistré');
  await g.attendreBase(async () => { const m = await g.lire(`families/${fid}/members/${uid}`); return m.name === 'Paulo' && m.genre === 'femme'; }, 'profil enregistré');
  await paul.page.setInputFiles('#in-face-gallery', await g.photo({ texte: 'Paulo' }));
  await paul.page.locator('#face-img').waitFor({ state: 'visible' });
  await paul.page.click('#apparence-card summary');
  await paul.page.click('[data-theme-choice="dark"]');
  assert.strictEqual(await paul.page.evaluate(() => document.documentElement.dataset.theme), 'dark');
  await paul.page.reload();
  await g.attendreVue(paul, 'view-home');
  assert.strictEqual(await paul.page.evaluate(() => document.documentElement.dataset.theme), 'dark', 'thème gardé');
  // Le nouveau prénom apparaît chez Julie.
  await g.ouvrirFamille(julie);
  await julie.page.locator('#members li', { hasText: 'Paulo' }).waitFor();

  // Julie (propriétaire et responsable) ne peut pas quitter sa famille ; Paul si.
  await g.retourAccueil(julie); // Réglages : plus de flèche, la barre du bas (23/11)
  await g.attendreVue(julie, 'view-home');
  await g.ouvrirProfil(julie);
  assert.strictEqual(await julie.page.locator('#btn-leave').isVisible(), false);
  await g.ouvrirProfil(paul);
  await paul.page.click('#btn-leave');
  assert.match(await g.texteFenetre(paul), /Quitter la famille de Mamie Emma/);
  await g.repondre(paul, 'Quitter');
  await g.attendreVue(paul, 'view-join');
  await g.attendreBase(async () => !(await g.liste(`families/${fid}/members`)).some((m) => m.id === uid), 'Paul parti');
});

test('Deux familles : changer de famille depuis l\'accueil ; déconnexion puis reconnexion', async () => {
  // Julie installe la tablette de Mamie Emma, puis celle de Papi Jean.
  const julie = await banc.telephone('Julie');
  const { fid: emma } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  await g.ouvrirProfil(julie);
  await julie.page.click('#view-profile [data-action="other-family"]');
  await g.attendreVue(julie, 'view-join');
  const tab2 = await g.tabletteAllumee({ commande: { email: 'julie@exemple.fr' } });
  const jean = await g.installer(julie, tab2, { nom: 'Papi Jean' });
  await g.fermerAccueil(julie);
  assert.notStrictEqual(jean, emma);

  // Le nom en haut de l'accueil devient un bouton pour changer de famille.
  await julie.page.locator('#family-switch', { hasText: 'Pour Papi Jean' }).waitFor();
  await julie.page.click('#family-switch');
  await g.repondre(julie, 'Famille de Mamie Emma');
  await julie.page.locator('#family-switch', { hasText: 'Pour Mamie Emma' }).waitFor();
  await g.ouvrirTuile(julie, 'messages');
  await julie.page.fill('#message-text', 'Pour Emma seulement');
  await julie.page.click('#btn-message');
  await g.attendreBase(async () => (await g.liste(`families/${emma}/posts`)).some((p) => p.text === 'Pour Emma seulement'), 'message chez Emma');
  assert.strictEqual((await g.liste(`families/${jean}/posts`)).some((p) => p.text === 'Pour Emma seulement'), false);
  await julie.page.click('#view-messages .back');
  await g.attendreVue(julie, 'view-home');

  // Fermer et rouvrir l'app : on retrouve la dernière famille choisie.
  await julie.page.reload();
  await g.attendreVue(julie, 'view-home');
  await julie.page.locator('#family-switch', { hasText: 'Pour Mamie Emma' }).waitFor();

  // Déconnexion, puis reconnexion : pas de nouvelles questions, retour direct à l'accueil.
  await g.ouvrirProfil(julie);
  await julie.page.click('#view-profile [data-action="logout"]');
  await g.repondre(julie, 'Se déconnecter');
  await g.attendreVue(julie, 'view-login');
  await g.seConnecter(julie, 'julie@exemple.fr');
  await g.attendreVue(julie, 'view-home');
});

// Tanguy, 17/11 : le nom de la tablette acceptait un numéro de téléphone, et la nuit se réglait de 0 h 30 à 23 h 30.
test('Nom de la tablette : jamais un numéro (message sous le champ) ; nuit : heures d\'avant hors des bornes ramenées', async () => {
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  await g.ouvrirTuile(julie, 'settings');

  await modifier(julie, 'family-name-card');
  // Testeur du 17/11 (V6) : « 12345 », émojis, balises et nom vidé passaient, ou rien ne se passait sans un mot.
  const MOTIFS = {
    '06 12 34 56 78': /ressemble à un numéro de téléphone/, '0612345678': /ressemble à un numéro/,
    '+33 6 12 34 56 78': /ressemble à un numéro/, 12345: /ressemble à un numéro/, 'Mamie 0612': /ressemble à un numéro/,
    12: /ressemble à un numéro/, '---': /avec des lettres/, 'Mamie 🙂🙂': /émojis/, '🙂🙂': /émojis/,
    'Mamie <b>Rose</b>': /< et >/, '   ': /Indiquez le nom de la tablette/, '': /Indiquez le nom de la tablette/,
  };
  for (const [nom, motif] of Object.entries(MOTIFS)) {
    await julie.page.fill('#family-name', nom);
    await enregistrer(julie, 'family-name-card');
    const erreur = julie.page.locator('#family-name-error');
    await erreur.waitFor();
    assert.match(await erreur.innerText(), motif, `« ${nom} »`);
    assert.ok(await julie.page.locator('#form-family-name').isVisible(), 'le champ reste ouvert pour corriger');
  }
  // Juste sous le champ, en calme : pas une fenêtre.
  assert.strictEqual(await julie.page.locator('.dialog-back').count(), 0);
  const ecart = await julie.page.evaluate(() => document.getElementById('family-name-error').getBoundingClientRect().top
    - document.getElementById('family-name').getBoundingClientRect().bottom);
  assert.ok(ecart >= 0 && ecart < 40, `sous le champ (${ecart} px)`);
  assert.strictEqual((await g.lire(`families/${fid}`)).name, 'Mamie Emma', 'rien d\'écrit');
  // Le message part dès qu'on corrige ; accents, trait d'union, apostrophe, espace et un chiffre vont bien.
  await julie.page.fill('#family-name', 'Pépé d\'Émile-André 2');
  assert.strictEqual(await julie.page.locator('#family-name-error').isVisible(), false);
  await enregistrer(julie, 'family-name-card');
  await g.toast(julie, 'Nom enregistré');
  assert.strictEqual((await g.lire(`families/${fid}`)).name, 'Pépé d\'Émile-André 2');
  // Rouvert : plus de message d'avant.
  await modifier(julie, 'family-name-card');
  assert.strictEqual(await julie.page.locator('#family-name-error').isVisible(), false);
  await julie.page.click('#family-name-card .setting-cancel');

  // responsable la ramène dans les bornes (simple borne, comme la tablette et le serveur : réveil 10 h) et l'envoie à la tablette, sans rien demander.
  // responsable la ramène dans les bornes (réveil le plus proche, en passant minuit : 5 h) et l'envoie à la tablette, sans rien demander.
  await s.db.doc(`families/${fid}`).update({ veille: { active: true, de: 21, a: 20, aMin: 30 } });
  await g.attendreBase(async () => require('node:util').isDeepStrictEqual((await g.lire(`families/${fid}`)).veille, { active: true, de: 21, a: 10 }), 'veille ramenée à 21 h – 10 h');
  await julie.page.locator('#sleep-value', { hasText: 'Écran éteint de 21 h à 10 h' }).waitFor();
  // Une nuit courte hors bornes (écrite par le serveur, ou les essais de la tablette) : affichée ramenée, pas
  // réécrite (la tablette ne dort pas trop longtemps).
  await s.db.doc(`families/${fid}`).update({ veille: { active: true, de: 15, a: 18 } });
  await julie.page.locator('#sleep-value', { hasText: 'Écran éteint de 19 h à 10 h' }).waitFor();
  await julie.page.waitForTimeout(1500);
  assert.deepStrictEqual((await g.lire(`families/${fid}`)).veille, { active: true, de: 15, a: 18 }, 'pas réécrite');
  // Ancien « écran jamais éteint » (active: false), coucher à 0 h 30 et réveil à midi : la nuit reste active (Tanguy,
  // 15/12 : plus d'interrupteur), affichés minuit et 10 h ; les listes ne sont jamais vides.
  await s.db.doc(`families/${fid}`).update({ veille: { active: false, de: 0, deMin: 30, a: 12 } });
  await julie.page.locator('#sleep-value', { hasText: 'Écran éteint de minuit à 10 h' }).waitFor();
  await modifier(julie, 'sleep-card');
  assert.strictEqual(await julie.page.locator('#sleep-on').count(), 0, 'plus d\'interrupteur');
  assert.deepStrictEqual([await julie.page.inputValue('#sleep-from'), await julie.page.inputValue('#sleep-to')], ['0:0', '10:0']);
  await julie.page.selectOption('#sleep-from', '19:0');
  await julie.page.selectOption('#sleep-to', '7:0');
  await enregistrer(julie, 'sleep-card');
  await g.toast(julie, 'Enregistré : écran éteint de 19 h à 7 h');
  assert.deepStrictEqual((await g.lire(`families/${fid}`)).veille, { active: true, de: 19, a: 7 });
  await julie.page.locator('#sleep-value', { hasText: 'Écran éteint de 19 h à 7 h' }).waitFor();
});

// Luminosité : plus réglable depuis l'appli (Tanguy, 14/12) ; le serveur pose 70 % à la création de la famille et la
// tablette la limite à 55 % le soir. La roue « La tablette applique le réglage… » est vérifiée ici avec les Volumes.
test('Réglage envoyé à la tablette : roue jusqu\'à sa réponse, mot calme si elle ne répond pas ; Paul (pas responsable) ne voit pas la carte', async () => {
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  await g.ouvrirTuile(julie, 'settings');
  assert.strictEqual((await g.lire(`families/${fid}`)).luminosite, 70, '70 % posé par le serveur');
  assert.strictEqual(await julie.page.locator('#luminosite-card').count(), 0, 'plus de réglage Luminosité');

  // Tablette qui sait répondre (Tanguy, 09/12) : une roue « La tablette applique le réglage… » jusqu'à sa réponse
  // (reglagesVus sur sa fiche), puis « C'est fait ». Plus de « envoyée » qui laisse deviner la suite.
  const tabs = (await g.liste(`families/${fid}/members`)).filter((m) => m.role === 'tablette');
  const repond = () => Promise.all(tabs.map((m) => s.db.doc(`families/${fid}/members/${m.id}`).update({ reglagesVus: s.FieldValue.serverTimestamp(), lastOnline: s.FieldValue.serverTimestamp() })));
  await repond();
  await julie.page.waitForTimeout(600);
  await julie.page.click('#volume-card .setting-modify');
  await julie.page.locator('#volume-sonnerie').fill('60');
  await julie.page.click('#volume-card .setting-edit button[type=submit]');
  await julie.page.locator('#toast.attente:not([hidden])', { hasText: 'La tablette applique le réglage…' }).waitFor();
  await julie.page.waitForTimeout(3200); // la roue reste tant que la tablette n'a pas répondu (un toast partait en 2,5 s)
  assert.strictEqual(await julie.page.locator('#toast.attente').isVisible(), true);
  await repond();
  await g.toast(julie, 'C\'est fait : la tablette a pris le réglage.');
  assert.strictEqual(await julie.page.locator('#toast.attente').count(), 0, 'plus de roue');
  // Tablette muette (éteinte, sans réseau) : un mot calme au bout de 30 s, le réglage est gardé.
  await julie.page.click('#volume-card .setting-modify');
  await julie.page.locator('#volume-sonnerie').fill('90');
  await julie.page.click('#volume-card .setting-edit button[type=submit]');
  await julie.page.locator('#toast.attente:not([hidden])').waitFor();
  // Les vraies 30 s, sans horloge imitée : avec page.clock, Firestore voyait parfois l'heure de la page en 1970
  // (« update time in the future », CI du lot u 10/12, 2 fois sur 4, Chromium et WebKit).
  await julie.page.waitForTimeout(30_500);
  await g.toast(julie, 'La tablette n\'a pas encore répondu. Le réglage est gardé : elle le prendra dès qu\'elle sera en ligne.');
  assert.strictEqual((await g.lire(`families/${fid}`)).volumeSonnerie, 90);

  await g.retourAccueil(julie); // Réglages : plus de flèche, la barre du bas (23/11)
  await g.attendreVue(julie, 'view-home');
  const paul = await banc.telephone('Paul');
  await g.rejoindre(julie, fid, paul, { email: 'paul@exemple.fr', prenom: 'Paul' });
  await g.ouvrirTuile(paul, 'settings');
  assert.strictEqual(await paul.page.locator('#volume-card').isVisible(), false);
});
