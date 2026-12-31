// Le numéro de la page (web/index.html) et celui des scripts (web/js/page-a-jour.js) sont les mêmes : différents, l'appli
// ne démarrerait pour personne. Et c'est bien le premier module chargé, avant tout ce qui lit la page.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const lire = (f) => fs.readFileSync(path.join(__dirname, '../web', f), 'utf8');

test('la page et les scripts portent le même numéro, vérifié avant tout le reste', () => {
  const page = lire('index.html').match(/<meta name="papote-page" content="([^"]+)">/)?.[1];
  assert.ok(page, 'numéro dans index.html');
  assert.strictEqual(lire('js/page-a-jour.js').match(/const PAGE = '([^']+)'/)?.[1], page);
  assert.strictEqual(lire('js/famille.js').match(/^import\b.*$/m)?.[0].startsWith("import './page-a-jour.js'"), true, 'premier import de famille.js');
});
