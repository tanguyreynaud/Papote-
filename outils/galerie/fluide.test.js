// Le balayage « rien de brusque » (fluide.js) mord bien : chaque défaut fabriqué exprès est vu, et une page douce
// passe. Sans ce test, un balayage vert pourrait seulement vouloir dire que la sonde ne voit plus rien.
'use strict';

const test = require('node:test');
const assert = require('node:assert');
const { chromium } = require('playwright');
const { essayer } = require('./fluide');

const STYLE = `<style>
  body { margin: 0; font: 16px sans-serif; } button { padding: 12px 20px; margin: 8px; }
  .bloc { height: 300px; background: #ddf; }
  @keyframes fondu { from { opacity: 0; } }
  .doux { animation: fondu .3s ease-out; }
  .roue { width: 24px; height: 24px; border: 3px solid #999; border-radius: 50%; }
</style>`;

const PAGES = {
  recharge: `<button onclick="location.reload()">Valider</button>`,
  sec: `<button onclick="document.body.insertAdjacentHTML('beforeend','<div class=bloc>Nouveau</div>')">Ouvrir</button>`,
  doux: `<button onclick="document.body.insertAdjacentHTML('beforeend','<div class=\\'bloc doux\\'>Nouveau</div>')">Ouvrir</button>`,
  chargement: `<button onclick="document.body.insertAdjacentHTML('beforeend','<div class=roue></div><button>Continuer</button>')">Charger</button>`,
  chargementPuisBouton: `<button onclick="const r=document.createElement('div');r.className='roue';document.body.append(r);setTimeout(()=>{r.remove();document.body.insertAdjacentHTML('beforeend','<button>Continuer</button>')},300)">Charger</button>`,
  autrePage: `<a class="btn" href="/autre.html">Autre page</a>`,
};

function partie(html) {
  return {
    mod: {
      async ouvrir(browser) {
        const ctx = await browser.newContext({ viewport: { width: 390, height: 700 } });
        const page = await ctx.newPage();
        await page.route('http://papote.test/**', (r) => r.fulfill({ contentType: 'text/html', body: `<!doctype html>${STYLE}${r.request().url().endsWith('autre.html') ? '<p>Autre</p>' : html}` }));
        await page.goto('http://papote.test/index.html');
        return { ctx, page };
      },
    },
  };
}

let browser;
test.before(async () => { browser = await chromium.launch(); });
test.after(async () => { await browser.close(); });

async function juger(nom, bouton, surface = 'famille') {
  const r = await essayer(partie(PAGES[nom]), browser, '', {}, {}, bouton, surface);
  assert.ok(r, `${nom} : le bouton ${bouton} n'a pas été trouvé`);
  return r.problemes.map((p) => p.type);
}

test('page rechargée en entier : vue', async () => {
  assert.deepStrictEqual(await juger('recharge', '« Valider »'), ['recharge']);
});
test('gros bloc qui arrive d\'un coup : vu ; le même en fondu : rien à dire', async () => {
  assert.deepStrictEqual(await juger('sec', '« Ouvrir »'), ['sec']);
  assert.deepStrictEqual(await juger('doux', '« Ouvrir »'), []);
});
test('bouton visible pendant un chargement : vu ; bouton qui arrive après : rien à dire', async () => {
  assert.ok((await juger('chargement', '« Charger »')).includes('bouton-chargement'));
  assert.deepStrictEqual(await juger('chargementPuisBouton', '« Charger »'), []);
});
test('lien vers une autre page : normal sur le site, signalé dans l\'appli', async () => {
  assert.deepStrictEqual(await juger('autrePage', '« Autre page »', 'vitrine'), []);
  assert.deepStrictEqual(await juger('autrePage', '« Autre page »', 'famille'), ['recharge']);
});
