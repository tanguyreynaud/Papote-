// 3e passe « états de transition » (10/12) : pendant la fin (décès déclaré, tablette renvoyée en avance, abonnement
// arrêté) ou une tablette déclarée en panne, l'accueil disait encore en rouge « La tablette de Mamie Emma ne répond
// plus… demandez à Mamie Emma de la brancher », « Pensez à rebrancher son chargeur » ou « Un petit appel ? ».
// L'état vient de families/{fid}.fin, recopié par le serveur (functions/colis-famille.js). Captures dans
// captures/fin-accueil/ (CAPTURES=<dossier> pour les ranger ailleurs).

const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');
const fs = require('node:fs');
const banc = require('../banc');
const g = require('../gestes');

const { s } = banc;
banc.brancher();

const DOSSIER = process.env.CAPTURES || path.join(__dirname, '..', 'captures', 'fin-accueil');
async function capture(t, nom) {
  await t.page.waitForTimeout(500);
  await fs.promises.mkdir(DOSSIER, { recursive: true });
  await t.page.screenshot({ path: path.join(DOSSIER, `${nom}.png`) });
}
const ilYa = (h) => s.Timestamp.fromMillis(Date.now() - h * 3600e3);
const texte = (t) => t.page.locator('#activity').evaluate((el) => (el.hidden ? '' : el.innerText.trim()));

test('Fin ou panne : plus de « ne répond plus », de « rebranchez » ni de « petit appel » en rouge', async () => {
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  const tab = (await g.liste(`families/${fid}/members`)).find((m) => m.role === 'tablette');
  const fiche = s.db.doc(`families/${fid}/members/${tab.id}`);
  const famille = s.db.doc(`families/${fid}`);

  // Rangée dans son carton : hors ligne depuis 6 h, débranchée. Avant : rouge, « demandez à Mamie Emma de la brancher ».
  await fiche.update({ lastOnline: ilYa(6), battery: { level: 64, charging: false, unpluggedAt: ilYa(6) } });
  await julie.page.locator('#activity.warn', { hasText: 'ne répond plus' }).waitFor();
  await capture(julie, '1-avant-hors-ligne');

  // Décès déclaré : rien sur l'état de la tablette.
  await famille.update({ fin: { etat: 'deces' } });
  await julie.page.waitForFunction(() => document.getElementById('activity').hidden);
  await capture(julie, '2-deces-hors-ligne');
  // Encore allumée, pas touchée depuis 6 jours : pas de « Un petit appel ? » non plus.
  await fiche.update({ lastOnline: s.Timestamp.now(), battery: { level: 80, charging: true }, lastActive: ilYa(150), lastSeen: ilYa(150) });
  await julie.page.waitForTimeout(800);
  assert.strictEqual(await texte(julie), '', 'décès : rien sur la tablette');

  // Tablette renvoyée en avance, rangée : une phrase calme.
  await famille.update({ fin: { etat: 'retour' } });
  await fiche.update({ lastOnline: ilYa(6), battery: { level: 64, charging: false, unpluggedAt: ilYa(6) } });
  await julie.page.locator('#activity.calme', { hasText: 'rangée pour le retour' }).waitFor();
  await capture(julie, '3-retour-hors-ligne');
  assert.doesNotMatch(await texte(julie), /brancher|ne répond plus/);

  // Déclarée en panne : ce qu'il faut faire.
  await famille.update({ fin: { etat: 'panne' } });
  await julie.page.locator('#activity.calme', { hasText: 'déclarée en panne' }).waitFor();
  await capture(julie, '4-panne-hors-ligne');

  // Pause hospitalisation (4e passe, 10/12) : éteinte, une phrase calme ; allumée sans signe depuis 6 jours, rien.
  await famille.update({ fin: { etat: 'hospitalisation', jusqua: Date.now() + 20 * 86400e3 } });
  await julie.page.locator('#activity.calme', { hasText: 'Pause hospitalisation jusqu' }).waitFor();
  await capture(julie, '5-hospitalisation-hors-ligne');
  assert.doesNotMatch(await texte(julie), /brancher|ne répond plus/);
  await fiche.update({ lastOnline: s.Timestamp.now(), battery: { level: 80, charging: true }, lastActive: ilYa(150), lastSeen: ilYa(150) });
  await julie.page.waitForFunction(() => document.getElementById('activity').hidden);
  // Date passée (Papote n'a pas encore touché « Reprendre ») : l'avertissement habituel revient.
  await famille.update({ fin: { etat: 'hospitalisation', jusqua: Date.now() - 3600e3 } });
  await julie.page.locator('#activity.warn', { hasText: 'Aucun signe depuis' }).waitFor();
  await fiche.update({ lastOnline: ilYa(6), battery: { level: 64, charging: false, unpluggedAt: ilYa(6) } });

  // Retour annulé (fin effacée) : l'avertissement habituel revient.
  await famille.update({ fin: s.FieldValue.delete() });
  await julie.page.locator('#activity.warn', { hasText: 'ne répond plus' }).waitFor();
});
