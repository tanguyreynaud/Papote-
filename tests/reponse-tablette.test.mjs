// ad03 (mini lot 7, 19/12) : les réponses brutes de la tablette sont redites simplement dans l'admin.
import { test } from 'node:test';
import assert from 'node:assert/strict';

globalThis.document = { addEventListener() {}, documentElement: { classList: { add() {}, toggle() {} } }, querySelector() { return null; } };
globalThis.window = globalThis;
globalThis.addEventListener = () => {};
globalThis.localStorage = { getItem() { return null; }, setItem() {} };
const { reponseTablette } = await import('../web/js/reponse-tablette.js');

const brut = /dBm|bande|Exception|refusé|java|kiosque|Ordre inconnu|, canal (test|normal)/i;

test('chaque réponse de la tablette est redite sans mot technique', () => {
  const cas = [
    ['status', 'Wifi « Maison », internet OK, carte SIM présente (réseau LTE, Orange 4G bande 20 -95 dBm). Batterie 80 % (en charge). Version 2.99.141, canal normal.', true, /La tablette va bien/],
    ['maj', 'Impossible de vérifier la version : java.net.UnknownHostException: Unable to resolve host', false, /Version pas vérifiée/],
    ['maj', 'Déjà à jour (version 2.99.141, canal test).', true, /Déjà à jour/],
    ['canal', 'Canal des versions : test (nouvelles versions en premier). Déjà à jour (version 2.99.141, canal test).', true, /Canal Test/],
    ['usine', 'Remise à zéro refusée : le n° de série de l\'ordre ne correspond pas à cette tablette.', false, /Pas fait/],
    ['verrouiller', 'Verrouillage refusé : le n° de série de l\'ordre ne correspond pas à cette tablette.', false, /Pas fait/],
    ['restart', 'La tablette a redémarré : Papote est revenue en 34 s, mais SANS le mode kiosque (à vérifier).', true, /Redémarrée/],
    ['restart', 'Demande de redémarrage trop ancienne : la tablette ne redémarre pas. Redemandez-le si besoin.', false, /Pas redémarrée/],
    ['bonjour', '« Bonjour » s\'affiche sur la tablette (6 secondes).', true, /C'est fait/],
    ['recharger', 'Ordre inconnu.', false, /Pas fait/],
  ];
  for (const [type, texte, ok, titre] of cas) {
    const r = reponseTablette(type, texte, ok);
    assert.match(r.titre, titre, `${type} : ${texte}`);
    assert.doesNotMatch(`${r.titre} ${r.texte}`, brut, `${type} : ${texte}`);
  }
});
