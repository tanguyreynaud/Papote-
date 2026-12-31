// L'écoute en direct rouverte après un refus (web/js/ecoute.js).
import test from 'node:test';
import assert from 'node:assert';
import { ecouteDurable } from '../web/js/ecoute.js';

const attendre = (ms) => new Promise((ok) => { setTimeout(ok, ms); });
function banc(surErreur, delais = [20, 60]) {
  const page = Object.assign(new EventTarget(), { visibilityState: 'visible' });
  const vu = { ouvertes: 0, arretees: 0, rate: null, page };
  vu.stop = ecouteDurable((rate) => { vu.ouvertes += 1; vu.rate = rate; return () => { vu.arretees += 1; }; }, surErreur, { page, delais });
  return vu;
}

test('refusée : rouverte toute seule, de plus en plus tard', async () => {
  const erreurs = [];
  const v = banc((e) => { erreurs.push(e.code); });
  v.rate({ code: 'permission-denied' });
  assert.equal(v.ouvertes, 1);
  await attendre(35);
  assert.equal(v.ouvertes, 2);
  v.rate({ code: 'permission-denied' });
  await attendre(35);
  assert.equal(v.ouvertes, 2, 'le deuxième essai attend plus longtemps');
  await attendre(50);
  assert.equal(v.ouvertes, 3);
  assert.equal(erreurs.length, 2);
  v.stop();
});

test('retour dans l\'appli : rouverte tout de suite, une seule fois', async () => {
  const v = banc(null, [40]);
  v.page.dispatchEvent(new Event('visibilitychange'));
  assert.equal(v.ouvertes, 1, 'rien à rouvrir tant qu\'elle marche');
  v.rate({});
  v.page.dispatchEvent(new Event('visibilitychange'));
  v.page.dispatchEvent(new Event('visibilitychange'));
  await attendre(60);
  assert.equal(v.ouvertes, 2);
  v.stop();
});

test('arrêtée, ou erreur à ne pas reprendre : plus jamais rouverte', async () => {
  const v = banc(null);
  v.rate({});
  v.stop();
  v.rate({});
  v.page.dispatchEvent(new Event('visibilitychange'));
  const w = banc(() => false);
  w.rate({});
  let x = null;
  x = banc(() => { x.stop(); }); // la sortie de la famille arrête l'écoute pendant l'erreur
  x.rate({});
  await attendre(40);
  assert.deepEqual([v.ouvertes, w.ouvertes, x.ouvertes], [1, 1, 1]);
  w.stop();
});
