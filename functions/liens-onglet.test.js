// Site : un lien suivi en pleine tâche s'ouvre dans un nouvel onglet (Tanguy, 05/12 : « a chaque fois que ça propose
// un lien et que je suis déjà en train de faire un truc il faut que ce soit sur une nouvelle onglet »).
// Pages où le visiteur est en train de faire quelque chose (commander, résilier, se désinscrire, après le paiement),
// formulaires, alertes et bulle du chat : target="_blank" rel="noopener". Restent dans l'onglet : la barre du haut
// (logo, « ← Retour »), le bouton principal de la page (classe btn : « Commander », « Payer », « Ouvrir l'appli »),
// les adresses mailto:/tel:, les menus et le contenu des pages à lire (accueil, CGV, mentions, confidentialité).
// Les erreurs du serveur qui renvoient à un écran de l'admin donnent cet écran dans details (lien direct).
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const racine = path.join(__dirname, '..');
const lire = (f) => fs.readFileSync(path.join(racine, f), 'utf8');
const ligneDe = (src, i) => src.slice(0, i).split('\n').length;
const SANS_PAGE = /^(mailto:|tel:|javascript:|#)/;
const VIDES = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr']);
const attr = (attrs, nom) => {
  const m = attrs.match(new RegExp(`(?:^|\\s)${nom}\\s*=\\s*("([^"]*)"|'([^']*)')`, 'i'));
  return m ? (m[2] != null ? m[2] : m[3]) : null;
};

// Chaque <a> avec la liste des éléments qui l'entourent (lecteur de balises simple, scripts et commentaires sautés).
function liens(src) {
  const propre = src.replace(/<!--[\s\S]*?-->/g, (c) => c.replace(/[^\n]/g, ' '))
    .replace(/<(script|style|template)\b[\s\S]*?<\/\1>/gi, (c) => c.replace(/[^\n]/g, ' '));
  const pile = [];
  const sortie = [];
  const re = /<(\/?)([a-zA-Z][\w-]*)([^>]*)>/g;
  let m;
  while ((m = re.exec(propre))) {
    const [, fin, brut, attrs] = m;
    const nom = brut.toLowerCase();
    if (fin) {
      const i = pile.map((x) => x.nom).lastIndexOf(nom);
      if (i >= 0) pile.length = i;
      continue;
    }
    if (nom === 'a') sortie.push({ attrs, ligne: ligneDe(propre, m.index), dans: pile.slice() });
    if (!VIDES.has(nom)) pile.push({ nom, classe: attr(attrs, 'class') || '', role: attr(attrs, 'role') || '' });
  }
  return sortie;
}
const nouvelOnglet = (attrs) => attr(attrs, 'target') === '_blank' && /noopener/.test(attr(attrs, 'rel') || '');
const dansZone = (dans) => dans.some((x) => ['form', 'dialog'].includes(x.nom) || ['alert', 'status'].includes(x.role) || /(^|\s)alerte(\s|$)/.test(x.classe));
const dansHaut = (dans) => dans.some((x) => /(^|\s)haut(\s|$)/.test(x.classe));

const PAGES_EN_COURS = ['commande.html', 'resilier.html', 'desinscription.html', 'casse.html', 'merci.html'];
const PAGES = fs.readdirSync(path.join(racine, 'vitrine')).filter((f) => f.endsWith('.html'));

test('site : sur une page de tâche, dans un formulaire ou une alerte, un lien s\'ouvre dans un nouvel onglet', () => {
  const fautifs = [];
  let vus = 0;
  for (const page of PAGES) {
    const enCours = PAGES_EN_COURS.includes(page);
    for (const l of liens(lire(`vitrine/${page}`))) {
      const href = attr(l.attrs, 'href') || '';
      if (SANS_PAGE.test(href)) continue;
      if (!(enCours || dansZone(l.dans))) continue;
      // Barre du haut et bouton principal de la page : la navigation reste dans l'onglet.
      if (dansHaut(l.dans) || /(^|\s)btn(\s|$)/.test(attr(l.attrs, 'class') || '')) continue;
      vus += 1;
      if (!nouvelOnglet(l.attrs)) fautifs.push(`vitrine/${page}:${l.ligne} ${href}`);
    }
  }
  assert.ok(vus >= 1, 'au moins le lien des conditions de vente de la page Résilier est vu');
  assert.deepStrictEqual(fautifs, [], 'ajouter target="_blank" rel="noopener"');
});

test('site : un lien vers un autre site s\'ouvre toujours dans un nouvel onglet (cnil.fr, MET Norway…)', () => {
  // Lien externe (Tanguy, 05/12) : le visiteur garde la page Papote derrière. L'appli (app.mapapote.fr) reste un
  // lien de navigation du site : menu du haut et pied de page, même onglet ; la page Merci a déjà son nouvel onglet.
  const fautifs = [];
  let vus = 0;
  for (const page of PAGES) {
    for (const l of liens(lire(`vitrine/${page}`))) {
      const href = attr(l.attrs, 'href') || '';
      if (!/^https?:\/\//.test(href) || /^https:\/\/(www\.|app\.)?mapapote\.fr(\/|$)/.test(href)) continue;
      vus += 1;
      if (!nouvelOnglet(l.attrs)) fautifs.push(`vitrine/${page}:${l.ligne} ${href}`);
    }
  }
  assert.ok(vus >= 3, `liens externes vus : ${vus}`);
  assert.deepStrictEqual(fautifs, [], 'ajouter target="_blank" rel="noopener"');
});

test('bulle du chat (site) : les liens proposés en pleine conversation s\'ouvrent dans un nouvel onglet', () => {
  const src = lire('vitrine/chat-support.js');
  const fautifs = [];
  for (const m of src.matchAll(/(?:var\s+)?(\w+)\s*=\s*el\('a'/g)) {
    const nom = m[1];
    // La suite jusqu'à la pose du lien dans la page (appendChild), au plus 40 lignes.
    const suite = src.slice(m.index).split('\n').slice(0, 40).join('\n');
    const bout = suite.slice(0, Math.max(suite.indexOf(`appendChild(${nom})`), 0) || suite.length);
    if (new RegExp(`${nom}\\.href = 'mailto:`).test(bout)) continue;
    if (!new RegExp(`${nom}\\.target = '_blank'`).test(bout) || !new RegExp(`${nom}\\.rel = 'noopener'`).test(bout)) {
      fautifs.push(`chat-support.js:${ligneDe(src, m.index)} ${nom}`);
    }
  }
  assert.ok([...src.matchAll(/el\('a'/g)].length >= 4, 'liens de la bulle trouvés');
  assert.deepStrictEqual(fautifs, []);
});

test('erreurs du serveur qui renvoient à un autre écran de l\'admin : l\'écran est dans details (lien direct)', () => {
  const sim = lire('functions/sim-installation.js');
  // ICCID ni noté ni lu par la tablette (05/12) : plus un refus, le verdict porte la fiche de la carte dans details.
  assert.match(sim, /details: \{ simId: ordre\.sim \}/);
  assert.match(sim, /faites d'abord sa réception\.`, \{ tablette: fiche\.id \}\)/);
  const gestion = lire('functions/gestion.js');
  // Plus aucun refus de carte SIM levé sans son écran.
  assert.doesNotMatch(gestion, /throw new HttpsError\('failed-precondition', refusSim\)/);
  assert.doesNotMatch(gestion, /\(Réglages, Étiquettes Sendcloud\)\."\);/);
  assert.match(gestion, /arrêtez-le d'abord[^\n]*\{ commande: vivante\.id \}\)/);
  assert.doesNotMatch(lire('functions/index.js'), /throw new HttpsError\('failed-precondition', refusSim\)/);
});
