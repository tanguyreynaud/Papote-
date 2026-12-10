// La mesure « libellé / valeur » (mesures.js, 5/12) mord bien : le défaut de la carte « Matériel » de l'admin
// (un lien-bouton avec un padding dans la valeur pousse son texte 4 px plus bas que le libellé) est vu, et les lignes
// bien alignées, ou empilées (libellé au-dessus de la valeur, téléphone), passent.
'use strict';

const test = require('node:test');
const assert = require('node:assert');
const { chromium } = require('playwright');
const { mesurer } = require('./mesures');

const STYLE = `<style>
  body { margin: 0; font: 14px/1.4 sans-serif; }
  dl { display: grid; grid-template-columns: auto minmax(0, 1fr); margin: 0; width: 600px; }
  dt, dd { margin: 0; padding: 8px 0; }
  button.link { display: inline-flex; padding: 4px 0; border: 0; background: none; font: inherit; color: blue; }
  .empile dl { grid-template-columns: 1fr; }
  .ligne-kv { display: flex; justify-content: space-between; width: 400px; }
  .vue { position: relative; display: flex; align-items: center; justify-content: space-between; padding: 12px 14px 12px 48px; width: 500px; }
  .vue::before { content: '✓'; position: absolute; left: 14px; top: 12px; width: 22px; height: 22px; border-radius: 50%; background: green; }
  .vue button { height: 36px; padding: 0 12px; }
  .vue.ok { align-items: baseline; padding-left: 14px; gap: 10px; }
  .vue.ok::before { position: static; flex: none; display: grid; place-items: center; font-size: 13px; }
  .vue.ok span { flex: 1; }
</style>`;

const PAGES = {
  // Le défaut du 5/12 : « Tablette » en gris, « T-003 · Préparée › » dans un bouton-lien qui garde son padding.
  decale: `<dl><dt>Tablette</dt><dd><button class="link">T-003 · Préparée ›</button></dd></dl>`,
  aligne: `<dl><dt>Tablette</dt><dd><button class="link" style="margin:-4px 0">T-003 · Préparée ›</button></dd><dt>Nom</dt><dd>Claire</dd></dl>`,
  empile: `<div class="empile"><dl><dt>Tablette</dt><dd><button class="link">T-003 · Préparée ›</button></dd></dl></div>`,
  // Le défaut du 5/12 : « ✓ Couverture 4G vérifiée le … Revoir », rond en haut, phrase et bouton centrés plus bas.
  couverture: `<div class="vue"><span>Couverture 4G vérifiée le 05/12/2026</span><button>Revoir</button></div>`,
  couvertureOk: `<div class="vue ok"><span>Couverture 4G vérifiée le 05/12/2026</span><button>Revoir</button></div>`,
  kv: `<div class="ligne-kv"><span>Appels</span><span class="n" style="padding-top:6px;display:inline-block">12</span></div>`,
};

test('libellé et valeur, rangée icône + texte + bouton : le décalage est vu, l\'alignement et l\'empilement passent', async () => {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 800, height: 600 } });
    const lv = async (html) => {
      await page.setContent(STYLE + html);
      const t = await page.evaluate(mesurer, { pasBouton: '', texteLibre: '', longLibre: '', rangees: '', largeursLibres: true, textesLongs: false });
      return t.filter((d) => d.type === 'libelle-valeur');
    };
    lv.page = async (html) => {
      await page.setContent(STYLE + html);
      return page.evaluate(mesurer, { pasBouton: '', texteLibre: '', longLibre: '', rangees: '', largeursLibres: true, textesLongs: false });
    };
    const d = await lv(PAGES.decale);
    assert.strictEqual(d.length, 1, 'le décalage de la carte Matériel doit être vu');
    assert.match(d[0].detail, /Tablette/);
    assert.match(d[0].detail, /valeur plus basse/);
    assert.deepStrictEqual(await lv(PAGES.aligne), [], 'des lignes alignées passent');
    assert.deepStrictEqual(await lv(PAGES.empile), [], 'libellé au-dessus de la valeur : pas mesuré');
    assert.strictEqual((await lv(PAGES.kv)).length, 1, 'une ligne .ligne-kv décalée est vue');
    const rt = async (html) => (await lv.page(html)).filter((d) => d.type === 'rangee-texte');
    const r = await rt(PAGES.couverture);
    assert.strictEqual(r.length, 1, 'le rond de « Couverture 4G vérifiée » plus haut que sa phrase doit être vu');
    assert.match(r[0].detail, /icône « rond ✓ »/);
    assert.deepStrictEqual(await rt(PAGES.couvertureOk), [], 'rond, phrase et bouton sur la même ligne : passe');
  } finally {
    await browser.close();
  }
});

// Les deux mesures du 09/12 : « Rejoindre une famille » avait sa carte collée sous « Papote » et « Retour » (0 px), et
// « Partager le lien » touchait le bord de son bouton, sans qu'aucune mesure ne le dise.
test('sous le haut de page et mot au bord du bouton : le défaut est vu, la page corrigée passe', async () => {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 360, height: 780 } });
    const style = `<style>body { margin: 0; padding: 20px; font: 16px/1.4 sans-serif; } .join-top { display: flex; justify-content: space-between; }
      .card { background: #fff; border: 1px solid #ccc; border-radius: 16px; padding: 18px; } h1 { margin: 0; }
      button { border: 1px solid #333; background: #eee; border-radius: 12px; height: 44px; font: inherit; }</style>`;
    const voir = async (html) => {
      await page.setContent(style + html);
      return page.evaluate(mesurer, { entete: '.page-head, .join-top, .brand', pasBouton: '.retour', texteLibre: '', longLibre: '', rangees: '', largeursLibres: true, textesLongs: false });
    };
    const haut = '<div class="join-top"><h1 class="brand">Papote</h1><button class="retour">Retour</button></div>';
    const colle = (await voir(haut + '<div class="card"><h2>Rejoindre une famille</h2></div>')).filter((d) => d.type === 'sous-entete');
    assert.strictEqual(colle.length, 1, 'la carte collée sous « Papote » doit être vue');
    assert.match(colle[0].detail, /Rejoindre une famille/);
    const aere = (await voir(haut + '<div class="card" style="margin-top:14px"><h2>Rejoindre une famille</h2></div>')).filter((d) => d.type === 'sous-entete');
    assert.deepStrictEqual(aere, [], '14 px sous le haut de page : passe');
    const bord = (await voir('<button style="width:112px;padding:0;white-space:nowrap">Partager le lien</button>')).filter((d) => d.type === 'touche-bord');
    assert.strictEqual(bord.length, 1, 'le mot qui touche le bord du bouton doit être vu');
    const large = (await voir('<button style="padding:0 16px">Partager le lien</button>')).filter((d) => d.type === 'touche-bord');
    assert.deepStrictEqual(large, [], 'un bouton avec de la marge passe');
    const nomLong = '<span style="min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">T-003 · Tab60P15EEA026347 · Blackview Tab 60 Pro</span>';
    const coupeBien = (await voir(`<button style="display:flex;width:200px;padding:0 12px">${nomLong}<i style="flex:none;width:18px"></i></button>`)).filter((d) => d.type === 'touche-bord');
    assert.deepStrictEqual(coupeBien, [], 'un nom long coupé par « … » avec de la marge passe');
    const coupeColle = (await voir(`<button style="display:flex;width:200px;padding:0 2px">${nomLong}</button>`)).filter((d) => d.type === 'touche-bord');
    assert.strictEqual(coupeColle.length, 1, 'un nom coupé par « … » collé au bord doit être vu');
  } finally {
    await browser.close();
  }
});
