// Captures des fiches Play Store et App Store : les vrais écrans de l'appli des proches (web/), dans l'état qu'elle a une
// fois installée, avec une famille inventée et les photos du site (vitrine/bebe.jpg, mamie.jpg). Tailles exactes
// demandées par les magasins, sans transparence. La barre du haut du téléphone (heure, batterie) est dessinée : un
// navigateur n'en a pas.
//
//   node magasins.js [--famille=<branche|ici|dossier>] [--photo=<image.jpg> ...] [--visages=<dossier>]
//                       →  sortie/magasins/
//   --appel : ce que filme la tablette (4:3) ; --selfie : la vignette de l'appel.
//   --visages : julie.jpg, thomas.jpg, anne.jpg, à la place des ronds de profil dessinés.
'use strict';

const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const { extraire, servir } = require('./commun');
const famille = require('./famille');

const VITRINE = path.join(__dirname, '..', '..', 'vitrine');
const FAM = 'families/famille-test';

// css × zoom = taille du fichier. haut : barre du téléphone ; bas : trait du bas de l'iPhone.
const TAILLES = [
  { nom: 'play-1080x1920', appli: 'android', largeur: 360, hauteur: 640, zoom: 3, haut: 24, bas: 0 },
  { nom: 'iphone-6,9-1320x2868', appli: 'iphone', largeur: 440, hauteur: 956, zoom: 3, haut: 62, bas: 24 },
  { nom: 'iphone-6,3-1206x2622', appli: 'iphone', largeur: 402, hauteur: 874, zoom: 3, haut: 62, bas: 24 },
];

const jpeg = (f) => `data:image/${path.extname(f) === '.png' ? 'png' : 'jpeg'};base64,${fs.readFileSync(f).toString('base64')}`;

function donnees(photos) {
  const d = famille.SCENES.find((s) => s.titre === 'Accueil').donnees();
  const docs = d.docs;
  const fam = docs[FAM];
  fam.faceTablette = photos.mamieRonde;
  for (const [prenom, face] of Object.entries(photos.visages)) {
    const fiche = Object.entries(docs).find(([chemin, m]) => chemin.startsWith(`${FAM}/members/`) && m.name === prenom);
    if (!fiche) throw new Error(`${prenom} n'est pas dans la famille inventée`);
    fiche[1].face = face;
  }
  // Une famille installée depuis longtemps : rien à régler, rien à payer sur les captures.
  const bebe = { type: 'photo', hasMedia: true, thumb: photos.bebe };
  const base = docs[`${FAM}/posts/photo0`];
  const poser = (id, plus, nom) => { docs[`${FAM}/posts/${id}`] = { ...docs[`${FAM}/posts/${id}`], ...plus, ...(nom ? { authorName: nom, authorUid: `u-${nom.toLowerCase()}` } : {}) }; };
  poser('photo0', { ...bebe, text: 'Regarde qui se tient debout !', seenAt: base.createdAt }, 'Julie');
  photos.autres.forEach((p, i) => poser(`photo${i + 1}`, { thumb: p.image, text: p.texte }, ['Thomas', 'Anne', 'Julie'][i % 3]));
  for (let i = photos.autres.length + 1; i < 9; i++) delete docs[`${FAM}/posts/photo${i}`];
  poser('msg0', { text: 'Bonjour Mamie ! On arrive dimanche vers midi.' }, 'Thomas');
  delete docs[`${FAM}/posts/msg1`];
  poser('msg2', { text: 'Coucou Mamie, on pense fort à toi !' }, 'Julie');
  docs[`${FAM}/posts/msg3`] = { ...docs[`${FAM}/posts/msg0`], text: 'J\'apporte le gâteau au chocolat', authorName: 'Anne', authorUid: 'u-anne' };
  docs[`${FAM}/reminders/r1`] = { ...docs[`${FAM}/reminders/r1`], kind: 'autre', title: 'Arroser les fleurs', time: '18:00' };
  docs[`${FAM}/reminders/r2`] = { ...docs[`${FAM}/reminders/r2`], kind: 'rdv', title: 'Coiffeur', time: '15:30' };
  docs[`${FAM}/reminders/r3`] = { ...docs[`${FAM}/reminders/r2`], title: 'Repas chez Julie', time: '12:00', date: '2026-11-01', createdBy: 'Julie' };
  return d;
}

const pause = (p, ms = 900) => p.waitForTimeout(ms);
const tuile = (nom) => async (p) => { await p.locator(`.tile[data-page="${nom}"]`).first().click(); await pause(p); };

const ECRANS = [
  { nom: '1-accueil', faire: async () => {} },
  { nom: '2-photos', faire: tuile('photos') },
  { nom: '3-appel-video', faire: async (p, photos) => {
    await p.evaluate(({ mamie, bebe, appel, selfie }) => {
      const $ = (id) => document.getElementById(id);
      const c = $('call');
      c.classList.remove('audio', 'sonne');
      $('call-name').textContent = 'Mamie Jeanne';
      $('call-timer').textContent = '';
      $('call-status').hidden = true;
      $('call-hangup').hidden = false;
      c.hidden = false;
      const [loin, moi] = [$('call-remote'), $('call-local')];
      loin.poster = appel || mamie;
      moi.poster = selfie || bebe;
      moi.style.objectFit = 'cover';
      moi.style.objectPosition = selfie ? '62% 41%' : '50% 12%';
      moi.style.transform = 'none';
      // Même cadre qu'un vrai appel (famille.js, cadrerImage) : la tablette, couchée, envoie du 4:3 ; le téléphone debout
      // en garde les 60 % du milieu, au centre, sur fond crème.
      const largeur = c.clientWidth / 0.6;
      const hauteur = largeur * 3 / 4;
      Object.assign(loin.style, { objectFit: 'cover', objectPosition: appel ? '50% 50%' : '68% 50%', width: `${largeur}px`, height: `${hauteur}px`, left: `${(c.clientWidth - largeur) / 2}px`, top: `${(c.clientHeight - hauteur) / 2}px` });
    }, photos);
    await pause(p, 1200);
  } },
  { nom: '4-envoyer', faire: async (p, photos) => {
    await tuile('photos')(p);
    await p.locator('#view-photos .fab').click();
    await pause(p);
    await p.setInputFiles('#in-photo-gallery', photos.fichier);
    await pause(p, 2500);
    await p.locator('#post-text').first().fill('Elle marche presque !').catch(() => {});
    await p.evaluate(() => document.activeElement?.blur());
    await pause(p);
  } },
  { nom: '5-messages', faire: tuile('messages') },
  { nom: '6-rappels', faire: tuile('agenda') },
];

// La page rangée entre la barre du haut et le bas du téléphone, comme dans l'appli (encarts du système).
async function habiller(browser, capture, t, sombre) {
  const p = await browser.newPage({ viewport: { width: t.largeur, height: t.hauteur }, deviceScaleFactor: t.zoom });
  const couleur = sombre ? '#fff' : '#24212f';
  const iphone = t.appli === 'iphone';
  await p.setContent(`<body style="margin:0;background:${capture.fond};position:relative;height:${t.hauteur}px;overflow:hidden;font:600 ${iphone ? 17 : 13}px system-ui,'DejaVu Sans',sans-serif;color:${couleur}">
    <img src="data:image/png;base64,${capture.png.toString('base64')}" style="position:absolute;left:0;top:${t.haut}px;width:${t.largeur}px;display:block">
    ${t.bas ? `<div style="position:absolute;left:0;right:0;bottom:0;height:${t.bas}px;background:${capture.fondBas}"></div>` : ''}
    <div style="position:absolute;left:0;right:0;top:0;height:${t.haut}px;display:flex;align-items:center;justify-content:space-between;padding:0 ${iphone ? 34 : 14}px;box-sizing:border-box">
      <span>10:30</span>
      <svg width="${iphone ? 27 : 20}" height="${iphone ? 13 : 10}" viewBox="0 0 27 13" fill="none"><rect x=".5" y=".5" width="23" height="12" rx="3.5" stroke="${couleur}" opacity=".5"/><rect x="2" y="2" width="17" height="9" rx="2" fill="${couleur}"/><path d="M25 4.500v4a2.200 2.200 0 0 0 0-4z" fill="${couleur}" opacity=".5"/></svg>
    </div>
    ${t.bas ? `<div style="position:absolute;left:50%;bottom:8px;width:${Math.round(t.largeur * 0.34)}px;height:5px;margin-left:-${Math.round(t.largeur * 0.17)}px;border-radius:3px;background:${couleur}"></div>` : ''}
  </body>`);
  await pause(p, 200);
  const png = await p.screenshot({ type: 'png', omitBackground: false });
  await p.close();
  return png;
}

async function main() {
  const args = process.argv.slice(2);
  const source = (args.find((a) => a.startsWith('--famille=')) || '--famille=origin/claude/project-thread-dlattc').slice(10);
  const dir = fs.existsSync(path.join(source, 'index.html')) ? path.resolve(source) : extraire(source, 'web').dir;
  const sortie = path.join(__dirname, 'sortie', 'magasins');
  fs.rmSync(sortie, { recursive: true, force: true });
  const autres = args.filter((a) => a.startsWith('--photo=')).map((a) => { const [f, texte] = a.slice(8).split('|'); return { image: jpeg(f), texte: texte || '' }; });
  const dossierVisages = (args.find((a) => a.startsWith('--visages=')) || '').slice(10);
  const visages = dossierVisages ? Object.fromEntries(['Julie', 'Thomas', 'Anne'].map((n) => [n, jpeg(path.join(dossierVisages, `${n.toLowerCase()}.jpg`))])) : {};
  const une = (nom) => { const a = args.find((x) => x.startsWith(`--${nom}=`)); return a ? jpeg(a.slice(nom.length + 3)) : ''; };
  const photos = { visages, appel: une('appel'), selfie: une('selfie'), bebe: jpeg(path.join(VITRINE, 'bebe.jpg')), mamie: jpeg(path.join(VITRINE, 'mamie.jpg')), autres, fichier: path.join(VITRINE, 'bebe.jpg') };
  const browser = await chromium.launch({ args: ['--lang=fr-FR', '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] });
  const serveur = await servir(dir);
  let soucis = 0;
  try {
    // Le visage de Mamie, découpé dans la photo du site.
    const p0 = await browser.newPage({ viewport: { width: 200, height: 200 } });
    await p0.setContent(`<body style="margin:0;width:200px;height:200px;overflow:hidden"><img src="${photos.mamie}" style="position:absolute;height:520px;left:-538px;top:-20px">`);
    await pause(p0, 300);
    photos.mamieRonde = `data:image/jpeg;base64,${(await p0.screenshot({ type: 'jpeg', quality: 88 })).toString('base64')}`;
    await p0.close();
    for (const t of TAILLES) {
      const dossier = path.join(sortie, t.nom);
      fs.mkdirSync(dossier, { recursive: true });
      await Promise.all(ECRANS.map(async (e) => {
        const scene = { donnees: () => donnees(photos), appli: t.appli, zoom: t.zoom, faire: (p) => e.faire(p, photos) };
        const { ctx, page, erreurs } = await famille.ouvrir(browser, serveur.url, scene, { width: t.largeur, height: t.hauteur - t.haut - t.bas });
        await page.evaluate(() => document.querySelector('#configurer')?.remove());
        const png = await page.screenshot({ type: 'png' });
        const [fond, fondBas] = e.sombre ? ['#000', '#000'] : await page.evaluate(() => {
          const c = (y) => { for (let el = document.elementFromPoint(8, y); el; el = el.parentElement) { const b = getComputedStyle(el).backgroundColor; if (!/, 0\)$|transparent/.test(b)) return b; } return '#fdfaf5'; };
          return [c(2), c(innerHeight - 2)];
        });
        fs.writeFileSync(path.join(dossier, `${e.nom}.png`), await habiller(browser, { png, fond, fondBas }, t, e.sombre));
        for (const x of erreurs) { soucis++; console.error(`${t.nom} ${e.nom} : ${x}`); }
        await ctx.close();
      }));
      console.log(`${t.nom} : ${ECRANS.length} captures`);
    }
  } finally {
    serveur.close();
    await browser.close();
  }
  if (soucis) process.exitCode = 1;
}

main().catch((e) => { console.error(e); process.exit(1); });
