// Le chat donne les étapes du VRAI navigateur de la personne (Tanguy, 03/12) : jamais « dans Safari » à quelqu'un qui
// est dans Chrome, jamais « dans Chrome » à quelqu'un qui est dans Samsung Internet.
const test = require('node:test');
const assert = require('node:assert');
const { appareilDe, texteAppareil } = require('./navigateur');

const UA = {
  safari17: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.6 Mobile/15E148 Safari/604.1',
  safari18: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.6 Mobile/15E148 Safari/604.1',
  chromeIos: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0.6778.73 Mobile/15E148 Safari/604.1',
  firefoxIos: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) FxiOS/133.0 Mobile/15E148 Safari/605.1.15',
  edgeIos: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 EdgiOS/131.0.2903.68 Mobile/15E148 Safari/605.1.15',
  messengerIos: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 [FBAN/MessengerLiteForiOS;FBAV/485.0.0;FBDV/iPhone15,2]',
  chrome: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
  samsung: 'Mozilla/5.0 (Linux; Android 14; SAMSUNG SM-S921B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/27.0 Chrome/125.0.0.0 Mobile Safari/537.36',
  firefox: 'Mozilla/5.0 (Android 14; Mobile; rv:133.0) Gecko/133.0 Firefox/133.0',
  edge: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36 EdgA/131.0.0.0',
  opera: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36 OPR/86.0.0.0',
  instagram: 'Mozilla/5.0 (Linux; Android 14; Pixel 8 Build/UQ1A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0.0.0 Mobile Safari/537.36 Instagram 360.0.0.52.192 Android',
  pcChrome: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  pcEdge: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0',
  mac: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15',
};

test('chaque navigateur est reconnu pour ce qu\'il est', () => {
  const attendu = {
    safari17: ['iPhone', 'Safari'], safari18: ['iPhone', 'Safari'], chromeIos: ['iPhone', 'Chrome'], firefoxIos: ['iPhone', 'Firefox'],
    edgeIos: ['iPhone', 'Edge'], messengerIos: ['iPhone', 'autre'], chrome: ['Android', 'Chrome'], samsung: ['Android', 'Samsung Internet'],
    firefox: ['Android', 'Firefox'], edge: ['Android', 'Edge'], opera: ['Android', 'Opera'], instagram: ['Android', 'autre'],
    pcChrome: ['ordinateur', 'Chrome'], pcEdge: ['ordinateur', 'Edge'], mac: ['ordinateur', 'Safari'],
  };
  for (const [cle, [systeme, nav]] of Object.entries(attendu)) {
    const a = appareilDe(UA[cle]);
    assert.deepStrictEqual([a.systeme, a.nav], [systeme, nav], cle);
  }
  assert.strictEqual(appareilDe(UA.safari17).iosAncien, true);
  assert.strictEqual(appareilDe(UA.safari18).iosAncien, false);
  assert.strictEqual(appareilDe(''), null);
  assert.strictEqual(texteAppareil(undefined), '');
});

// La ligne « Installer l'appli » de chaque navigateur ne cite que SON menu.
const installer = (ua, installee) => texteAppareil(ua, installee).split('\n').find((l) => l.startsWith('- Installer'));
test('installer : le menu du navigateur utilisé, pas celui d\'un autre', () => {
  assert.match(installer(UA.safari18), /Partager de Safari/);
  assert.match(installer(UA.chromeIos), /Partager de Chrome/);
  assert.match(installer(UA.firefoxIos), /Partager de Firefox/);
  assert.match(installer(UA.edgeIos), /passer par Safari/);
  assert.match(installer(UA.chrome), /menu ⋮ de Chrome/);
  assert.match(installer(UA.samsung), /menu ☰ de Samsung Internet/);
  assert.match(installer(UA.firefox), /menu ⋮ de Firefox/);
  assert.match(installer(UA.edge), /menu d'Edge/);
  assert.match(installer(UA.opera), /menu ⋮ d'Opera/);
  assert.match(installer(UA.instagram), /passer par Chrome/);
  assert.match(installer(UA.pcChrome), /rien à installer/);
  for (const cle of ['samsung', 'firefox', 'edge', 'opera']) assert.doesNotMatch(installer(UA[cle]), /Chrome|Safari/, cle);
  for (const cle of ['safari17', 'safari18']) assert.doesNotMatch(installer(UA[cle]), /Chrome/, cle);
  assert.match(installer(UA.safari18, true), /déjà fait/);
});

test('caméra et micro : le chemin change avec le navigateur, la version d\'iOS et l\'appli installée', () => {
  const camera = (ua, i) => texteAppareil(ua, i).split('\n').find((l) => l.startsWith('- Caméra'));
  assert.match(camera(UA.safari17), /« aA »/);
  assert.match(camera(UA.safari18), /Réglages de site web/);
  assert.match(camera(UA.safari18, true), /Réglages de l'iPhone, toucher « Apps », puis « Safari »/);
  assert.match(camera(UA.safari17, true), /descendre jusqu'à « Safari »/);
  assert.match(camera(UA.chromeIos), /« Apps », puis « Chrome »/);
  assert.match(camera(UA.chrome), /deux petits curseurs.*« Autorisations »/);
  assert.match(camera(UA.samsung), /un cadenas.*« OK »/);
  assert.match(camera(UA.firefox), /« Bloqué »/);
  assert.match(camera(UA.chrome, true), /Infos sur l'appli/);
  assert.match(camera(UA.pcChrome), /cliquer/);
});

test('jamais « refusé », et la page ouverte dans Messenger ou Instagram est signalée', () => {
  for (const [cle, ua] of Object.entries(UA)) {
    for (const i of [false, true]) {
      const t = texteAppareil(ua, i);
      assert.doesNotMatch(t.replace('Ne dis jamais « refusé »', ''), /refus/i, cle);
      assert.match(t, /^# Appareil de la personne/, cle);
    }
  }
  assert.match(texteAppareil(UA.messengerIos), /connexion avec Google n'y marche pas/);
  assert.match(texteAppareil(UA.instagram), /connexion avec Google n'y marche pas/);
  assert.doesNotMatch(texteAppareil(UA.chrome), /connexion avec Google/);
});
