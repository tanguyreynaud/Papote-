// Prix affichés dans l'appli selon la formule (web/js/prix-formule.js) : une famille sur la box ne lit jamais le prix
// de la carte SIM, et l'appli n'écrit plus aucun prix d'abonnement en dur. Lancer : node --test tests/prix-formule.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { prixDuMois, libelleFormule, questionReprise, surBox, gesteArrivee, textesSos } from '../web/js/prix-formule.js';

test('prix du mois : 19,90 € sur la box, 29,90 € avec la carte SIM ou sans formule connue', () => {
  assert.equal(prixDuMois('wifi'), '19,90 €');
  assert.equal(prixDuMois('sim'), '29,90 €');
  assert.equal(prixDuMois(undefined), '29,90 €');
  assert.equal(prixDuMois('autre'), '29,90 €');
});

test('carte « Abonnement » : le libellé suit la formule', () => {
  assert.equal(libelleFormule('wifi'), '19,90 € par mois, sur la box');
  assert.equal(libelleFormule('sim'), '29,90 € par mois, tout compris');
});

test('« Reprendre » : la question annonce le prix de la formule de la famille', () => {
  assert.match(questionReprise('wifi'), /reprend à 19,90 € par mois/);
  assert.doesNotMatch(questionReprise('wifi'), /29,90/);
  assert.match(questionReprise('sim', '\nLes 150 € prélevés vous sont remboursés.'), /reprend à 29,90 € par mois\.\nRien d'autre à payer, rien à renvoyer\.\nLes 150 €/);
});

test('famille.js : plus de prix d\'abonnement en dur, la reprise envoie la formule de la famille', () => {
  const code = fs.readFileSync(new URL('../web/js/famille.js', import.meta.url), 'utf8')
    .split('\n').filter((l) => !/^\s*\/\//.test(l)).join('\n');
  assert.doesNotMatch(code, /29,90 € par mois|20 € par mois|19,90 € par mois/);
  assert.match(code, /const formule = abo\.formule === 'wifi' \? 'wifi' : 'sim';/);
  assert.match(fs.readFileSync(new URL('../web/sw.js', import.meta.url), 'utf8'), /'js\/prix-formule\.js'/);
});

test('sur la box : aucun SMS ni appel téléphonique promis pour le SOS, et le code du Wi-Fi annoncé', () => {
  assert.equal(surBox({ formule: 'wifi' }), true);
  for (const abo of [{ formule: 'sim' }, {}, null, undefined]) assert.equal(surBox(abo), false);
  const box = textesSos(true);
  assert.doesNotMatch(box.option, /SMS|5 premiers/);
  assert.match(box.ordre, /sans SMS/);
  assert.match(box.aide, /ni SMS ni appel téléphonique/);
  assert.match(box.aide, /box est en panne.*ne peut pas partir/);
  assert.match(gesteArrivee(true), /code Wi-Fi de la box/);
  for (const box of [true, false]) assert.match(gesteArrivee(box), /3\ssecondes sur le bouton d'allumage/); // elle voyage éteinte (31/12)
  assert.doesNotMatch(gesteArrivee(false), /Wi-Fi/);
  for (const t of [box.option, box.aide, textesSos(false).option, textesSos(false).aide]) assert.match(t, /15 ou (le )?112/);
});

test('avec la carte SIM : les phrases du SOS sont celles déjà écrites dans la page', () => {
  const page = fs.readFileSync(new URL('../web/index.html', import.meta.url), 'utf8');
  assert.ok(page.includes(`id="aide-sos">${textesSos(false).aide}<`));
  assert.ok(page.includes(`id="sos-ordre-aide">${textesSos(false).ordre}<`));
});
