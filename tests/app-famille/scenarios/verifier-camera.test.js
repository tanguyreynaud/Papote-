// « Vérifier la caméra » (Tanguy, 14/12) : la tablette a été déplacée, un proche est à côté de Mamie. Dans Réglages,
// il touche « Vérifier la caméra » : la tablette montre l'image de sa caméra avec un cadre (vert quand le visage est
// bien vu), et le téléphone suit la même chose en direct, dans une seule fenêtre :
// - on prévient d'abord (« Commencer »), rien ne change sur la tablette avant ;
// - ce que la caméra voit, en mots simples, et quoi faire (rapprocher, relever, tourner la tablette) ;
// - « Visage bien vu », puis « OK » ;
// - tablette muette : 15 s au plus, mot calme et « Réessayer » ; occupée par un appel ; pas encore à jour ;
// - fenêtre fermée sur le téléphone : la demande est retirée (l'écran de la tablette se ferme).
// La tablette est simulée avec les droits du serveur : ici, elle ne répond que quand le scénario le dit.

const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');
const banc = require('../banc');
const g = require('../gestes');

const { s } = banc;

banc.brancher();

const capture = async (t, nom) => {
  if (!process.env.CAPTURES) return;
  await t.page.waitForTimeout(500);
  await t.page.screenshot({ path: path.join(process.env.CAPTURES, `${nom}.png`) });
};
const ficheTablette = async (fid) => (await g.liste(`families/${fid}/members`)).find((m) => m.role === 'tablette');
const ordres = async (fid) => (await g.liste(`families/${fid}/commands`)).filter((c) => c.type === 'camera');
const ordre = (fid) => g.attendreBase(async () => (await ordres(fid)).find((c) => c.state === 'pending'), 'ordre camera');
const plusDOrdre = (fid) => g.attendreBase(async () => (await ordres(fid)).length === 0, 'plus aucune demande gardée');
const fenetre = (t) => t.page.locator('.dialog-back:not(.closing) .dialog-camera');
const titre = (t, texte) => fenetre(t).locator('.dialog-title', { hasText: texte }).waitFor({ timeout: 20_000 });
const bouton = (t) => t.page.locator('#btn-verif-camera');
const repondre = (fid, id, donnees) => s.db.doc(`families/${fid}/commands/${id}`).update(donnees);

async function famille() {
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  const tab = await ficheTablette(fid);
  await s.db.doc(`families/${fid}/members/${tab.id}`).update({ lastOnline: s.Timestamp.now() });
  await g.ouvrirTuile(julie, 'settings');
  await bouton(julie).waitFor({ state: 'visible' });
  return { julie, fid, tab };
}
// « Commencer », « Réessayer » ne ferment pas la fenêtre : un toucher comme une main, sans attendre sa fermeture.
// La fenêtre ignore un toucher dans la demi-seconde qui suit un changement de ses boutons juste après un toucher
// (double appui, ui.js) : une main n'est jamais aussi rapide, Playwright si. On laisse donc 0,6 s avant chaque toucher.
async function toucher(t, libelle) {
  const b = fenetre(t).locator('button', { hasText: libelle }).first();
  await b.waitFor();
  await t.page.waitForTimeout(600);
  await b.click();
}
const fermerPar = async (t, libelle) => { await t.page.waitForTimeout(600); await g.repondre(t, libelle); };

test('« Vérifier la caméra » : on prévient, la tablette répond en direct, « Visage bien vu », la demande est retirée', async () => {
  const { julie, fid, tab } = await famille();
  // Dans la section « Écran » des réglages de la tablette, en première ligne (Tanguy, 14/12).
  const place = await julie.page.evaluate(() => {
    const b = document.getElementById('btn-verif-camera');
    const liste = b.parentElement;
    const titre = liste.previousElementSibling;
    return { section: titre.textContent.trim(), premiere: liste.querySelector('button, .card') === b, avantNuit: b.nextElementSibling.id };
  });
  assert.deepStrictEqual(place, { section: 'Écran', premiere: true, avantNuit: 'qualite-visio-card' }); // lot 4 (19/12) : « Qualité des appels vidéo » juste dessous, puis Nuit
  await julie.page.evaluate(() => document.getElementById('btn-verif-camera').scrollIntoView({ block: 'center' }));
  await julie.page.waitForTimeout(300);
  await capture(julie, 'appli-1-reglages');
  await bouton(julie).click();
  // 1. On prévient d'abord : rien n'est encore demandé à la tablette.
  await titre(julie, 'Vérifier la caméra');
  assert.match(await g.texteFenetre(julie), /La caméra de la tablette de Mamie Emma va s'allumer chez elle, et son écran montrera l'image avec un rond\. Installez Mamie Emma à sa place habituelle : le rond devient vert quand son visage est bien vu\./);
  assert.strictEqual((await ordres(fid)).length, 0, 'rien de demandé avant « Commencer »');
  await capture(julie, 'appli-2-prevenir');
  // 2. « Commencer » : on attend la tablette, sans bouton (la croix reste).
  await toucher(julie, 'Allumer la caméra');
  await fenetre(julie).locator('p', { hasText: 'On attend la réponse de la tablette…' }).waitFor();
  await ordre(fid);
  // La demande part aux deux comptes de la tablette (Android et page) ; seule la page sait y répondre.
  const demandes = await ordres(fid);
  const comptes = (await g.liste(`families/${fid}/members`)).filter((m) => m.role === 'tablette').map((m) => m.id);
  assert.ok(comptes.includes(tab.id));
  assert.deepStrictEqual(demandes.map((c) => c.target).sort(), comptes.sort());
  const o = demandes.find((c) => c.target.startsWith('tablette-'));
  assert.strictEqual(await fenetre(julie).locator('.dialog-buttons button').count(), 0, 'aucun bouton pendant l\'attente');
  assert.ok(await fenetre(julie).locator('.dialog-croix').isVisible(), 'la croix reste');
  await capture(julie, 'appli-3-attente');
  // 3. La tablette ouvre sa caméra, puis dit ce qu'elle voit.
  await repondre(fid, o.id, { state: 'running', vue: 'cherche' });
  await titre(julie, 'La caméra s\'ouvre…');
  await repondre(fid, o.id, { vue: 'personne' });
  await titre(julie, 'On ne voit personne');
  assert.match(await g.texteFenetre(julie), /Installez Mamie Emma devant la tablette, à sa place habituelle\./);
  await capture(julie, 'appli-4-personne');
  await repondre(fid, o.id, { vue: 'loin' });
  await titre(julie, 'Visage trop loin');
  assert.match(await g.texteFenetre(julie), /Rapprochez la tablette\./);
  await capture(julie, 'appli-5-loin');
  await repondre(fid, o.id, { vue: 'haut' });
  await titre(julie, 'Visage trop haut dans l\'image');
  assert.match(await g.texteFenetre(julie), /Relevez un peu la tablette\./);
  await repondre(fid, o.id, { vue: 'cote' });
  await titre(julie, 'Visage sur le bord de l\'image');
  assert.match(await g.texteFenetre(julie), /Tournez la tablette vers Mamie Emma\./);
  // Rien de technique, rien de rouge, « Terminer » toujours là.
  assert.doesNotMatch(await g.texteFenetre(julie), /running|cote|détect|erreur/i);
  assert.ok(await fenetre(julie).locator('button', { hasText: 'Terminer' }).isVisible());
  // 4. Visage dans le cadre : vert.
  await repondre(fid, o.id, { vue: 'bien' });
  await titre(julie, 'Visage bien vu');
  await fenetre(julie).and(julie.page.locator('.bien')).waitFor();
  await capture(julie, 'appli-6-bien');
  // 5. La tablette a fini (elle revient seule à son accueil) : « La tablette est bien placée. », « OK ».
  await repondre(fid, o.id, { state: 'done', result: 'ok', vue: 'bien', doneAt: s.FieldValue.serverTimestamp() });
  await fenetre(julie).locator('p', { hasText: 'La tablette est bien placée.' }).waitFor();
  await capture(julie, 'appli-7-fini');
  await plusDOrdre(fid);
  await fermerPar(julie, 'OK');
  await fenetre(julie).waitFor({ state: 'detached' });
  // On peut recommencer tout de suite.
  await bouton(julie).click();
  await titre(julie, 'Vérifier la caméra');
  await fermerPar(julie, 'Annuler');
  assert.strictEqual((await ordres(fid)).length, 0, '« Annuler » : rien de demandé');
});

test('tablette muette : 15 s, mot calme et « Réessayer » ; « Terminer » ou la croix retire la demande (l\'écran de la tablette se ferme)', async () => {
  const { julie, fid } = await famille();
  await bouton(julie).click();
  const debut = Date.now();
  await toucher(julie, 'Allumer la caméra');
  const premier = await ordre(fid);
  await titre(julie, 'La tablette ne répond pas pour le moment');
  const duree = Date.now() - debut;
  assert.ok(duree >= 14_000 && duree < 20_000, `réponse attendue 15 s (${duree} ms)`);
  assert.match(await g.texteFenetre(julie), /Vérifiez sur place qu'elle est allumée et branchée\./);
  const couleur = await fenetre(julie).locator('.dialog-title').evaluate((e) => getComputedStyle(e).color);
  const [r, v] = couleur.match(/\d+/g).map(Number);
  assert.ok(!(r > 150 && v < 100), `titre pas rouge (${couleur})`);
  await capture(julie, 'appli-8-ne-repond-pas');
  // « Réessayer » : l'ancienne demande est retirée, une seule reste ; cette fois la tablette répond.
  await toucher(julie, 'Réessayer');
  await g.attendreBase(async () => !(await ordres(fid)).some((c) => c.id === premier.id), 'première demande retirée');
  const second = await ordre(fid);
  await repondre(fid, second.id, { state: 'running', vue: 'personne' });
  await titre(julie, 'On ne voit personne');
  // « Terminer » : la fenêtre se ferme, la demande est retirée (c'est ce qui ferme l'écran de la tablette).
  await fermerPar(julie, 'Terminer');
  await fenetre(julie).waitFor({ state: 'detached' });
  await plusDOrdre(fid);
  // La croix pendant l'attente : pareil.
  await bouton(julie).click();
  await toucher(julie, 'Allumer la caméra');
  await ordre(fid);
  await julie.page.waitForTimeout(600);
  await fenetre(julie).locator('.dialog-croix').click();
  await fenetre(julie).waitFor({ state: 'detached' });
  await plusDOrdre(fid);
});

test('tablette en appel, écran fermé sur la tablette, tablette pas encore à jour : chaque fin est dite simplement', async () => {
  const { julie, fid } = await famille();
  await bouton(julie).click();
  await toucher(julie, 'Allumer la caméra');
  let o = await ordre(fid);
  // En appel : la tablette n'ouvre rien.
  await repondre(fid, o.id, { state: 'failed', result: 'occupee', doneAt: s.FieldValue.serverTimestamp() });
  await titre(julie, 'La tablette est occupée');
  assert.match(await g.texteFenetre(julie), /Un appel est en cours\. Réessayez juste après\./);
  await capture(julie, 'appli-9-occupee');
  // « Réessayer » : elle ouvre, puis quelqu'un touche « Fermer » sur la tablette.
  await toucher(julie, 'Réessayer');
  o = await ordre(fid);
  await repondre(fid, o.id, { state: 'running', vue: 'loin' });
  await titre(julie, 'Visage trop loin');
  await repondre(fid, o.id, { state: 'done', result: 'fermee', vue: 'loin', doneAt: s.FieldValue.serverTimestamp() });
  await titre(julie, 'Vérification arrêtée');
  assert.match(await g.texteFenetre(julie), /L'écran a été fermé sur la tablette, avant que le visage soit bien vu\./);
  // « Recommencer » : une tablette d'avant cette nouveauté répond « fait » sans rien montrer (ou « Ordre inconnu. »).
  await toucher(julie, 'Recommencer');
  o = await ordre(fid);
  await repondre(fid, o.id, { state: 'done' });
  await titre(julie, 'Pas encore sur cette tablette');
  assert.match(await g.texteFenetre(julie), /Cette vérification arrive avec la prochaine mise à jour de la tablette\./);
  await fermerPar(julie, 'OK');
  await bouton(julie).click();
  await toucher(julie, 'Allumer la caméra');
  o = await ordre(fid);
  await repondre(fid, o.id, { state: 'failed', result: 'Ordre inconnu.' });
  await titre(julie, 'Pas encore sur cette tablette');
  await fermerPar(julie, 'OK');
  await plusDOrdre(fid);
});

test('la tablette ne donne plus de nouvelles pendant la vérification : la fenêtre ne tourne pas sans fin ; un proche sans badge ne voit pas le réglage', async () => {
  const { julie, fid } = await famille();
  await julie.page.evaluate(() => { window.__papoteCameraSilenceMs = 3000; });
  await bouton(julie).click();
  await toucher(julie, 'Allumer la caméra');
  const o = await ordre(fid);
  await repondre(fid, o.id, { state: 'running', vue: 'personne' });
  await titre(julie, 'On ne voit personne');
  await titre(julie, 'Vérification arrêtée');
  assert.match(await g.texteFenetre(julie), /Le visage n'a pas été bien vu en 2 minutes\. La tablette est revenue à son accueil\./);
  await plusDOrdre(fid);
  await fermerPar(julie, 'Fermer');
  // Un proche qui n'est pas responsable : pas de « Vérifier la caméra » (comme Dépanner).
  await g.retourAccueil(julie);
  const paul = await banc.telephone('Paul');
  await g.rejoindre(julie, fid, paul, { email: 'paul@exemple.fr', prenom: 'Paul' });
  await g.ouvrirTuile(paul, 'settings');
  await paul.page.waitForTimeout(800);
  assert.ok(await paul.page.locator('#btn-verif-camera').evaluate((e) => e.hidden), 'réglage caché pour un proche sans badge');
  assert.ok(await paul.page.locator('#remote-card').evaluate((e) => e.hidden), 'comme Dépanner');
});
