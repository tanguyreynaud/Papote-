// Essai du 31/12 : Claude Sonnet 5.5 (code d'avant) et 5.6 (code de cette branche), mêmes questions, mêmes factures.
//   BANC_AVANT=dossier du code 5.5 (avec functions/node_modules) node outils/banc-ia/comparer.js
//   BANC_FAUX=1 : faux modèle, sans clé ni coût.
// Clé : ANTHROPIC_API_KEY (secret GitHub BANC_ANTHROPIC), jamais écrite. Vérifiée d'abord par un appel gratuit.
// Coût cumulé d'un lancement à l'autre dans resultats/couts.json. Arrêt AVANT le plafond : chaque appel en route
// réserve RESERVE dollars.
'use strict';
const fs = require('fs');
const path = require('path');
const ICI = __dirname;
const APRES = path.join(ICI, '..', '..');
const AVANT = path.resolve(process.env.BANC_AVANT || '/nulle-part');
const RES = path.join(ICI, 'resultats');
fs.mkdirSync(RES, { recursive: true });
const PLAFOND = 1.9;
const RESERVE = 0.06;
const MAINTENANT = Date.parse('2026-12-21T09:17:00Z');
const FAUX = !!process.env.BANC_FAUX;
const Anthropic = require(path.join(APRES, 'functions/node_modules/@anthropic-ai/sdk'));
const { chat: CHAT, admin: ADMIN, adminPlus } = require('./selection');

const code = (racine) => {
  const F = path.join(racine, 'functions');
  return { support: require(path.join(F, 'support.js'))._test, fiche: require(path.join(F, 'fiche-chat.js')), nav: require(path.join(F, 'navigateur.js')),
    ia: require(path.join(F, 'ia-admin.js'))._test, lireDocument: require(path.join(F, 'gestion.js')).regles.lireDocument };
};
const BRAS = { '5.5': { modele: 'claude-sonnet-5-5', ...code(AVANT) }, '5.6': { modele: 'claude-sonnet-5-6', ...code(APRES) } };

const rep = { model: 'faux', content: [{ type: 'text', text: '{"estUneFacture":true}' }], stop_reason: 'end_turn', usage: { input_tokens: 10, output_tokens: 10 } };
const client = FAUX ? null : new Anthropic({ maxRetries: 1, timeout: 90_000 });

const COUTS = path.join(RES, 'couts.json');
let couts = { total: 0 };
try { couts = JSON.parse(fs.readFileSync(COUTS, 'utf8')); } catch { /* premier lancement */ }
let enRoute = 0;
let arret = null;
async function appel(bras, etape, corps, envoyer) {
  if (corps.model !== BRAS[bras].modele) throw new Error(`mauvais modèle : ${corps.model}`);
  if (arret) throw new Error(arret);
  if (couts.total + (enRoute + 1) * RESERVE > PLAFOND) throw new Error('PLAFOND');
  enRoute++;
  const t = Date.now();
  let premierMot = null;
  try {
    const r = FAUX ? rep : await envoyer(corps, () => { premierMot = premierMot || Date.now() - t; });
    const u = r.usage || {};
    // Les deux modèles ont le même prix ($ par million) : entrée 2, sortie 10, écriture du cache 2,5, lecture 0,1.
    const cout = ((u.input_tokens || 0) * 2 + (u.output_tokens || 0) * 10 + (u.cache_creation_input_tokens || 0) * 2.5 + (u.cache_read_input_tokens || 0) * 0.1) / 1e6;
    couts.total += cout;
    couts[`${etape} ${bras}`] = (couts[`${etape} ${bras}`] || 0) + cout;
    fs.writeFileSync(COUTS, JSON.stringify(couts, null, 1));
    return { r, mesure: { ms: Date.now() - t, premierMot, cout, sortie: u.output_tokens, entree: u.input_tokens, cacheLu: u.cache_read_input_tokens, cacheEcrit: u.cache_creation_input_tokens, fin: r.stop_reason, modele: r.model } };
  } catch (e) {
    // Clé refusée ou crédit épuisé : inutile d'insister.
    if (!FAUX && (e.status === 401 || e.status === 403 || /credit balance/i.test(e.message || ''))) arret = `ARRÊT ${e.status} : ${String(e.message).slice(0, 200)}`;
    throw e;
  } finally { enRoute--; }
}
const texteDe = (r) => (r.stop_reason === 'refusal' ? '' : (r.content || []).filter((b) => b.type === 'text').map((b) => b.text).join('\n').trim());
const creer = (c) => client.messages.create(c);
const enFlux = (c, mot) => { const f = client.messages.stream(c); f.on('text', mot); return f.finalMessage(); };
const erreur = (e) => String(e.message || e).slice(0, 300);
const ranger = (nom, x) => fs.writeFileSync(path.join(RES, nom), JSON.stringify(x, null, 1));

function texteSite(s) {
  const lire = (f, m) => s.sansBalises(fs.readFileSync(path.join(APRES, 'vitrine', f), 'utf8').match(m)[0]);
  return s.sansPersonne(lire('accueil.html', /<main[\s\S]*<\/main>/i) + '\n\n# Page « Résilier mon abonnement » (mapapote.fr/resilier.html)\n\n' + lire('resilier.html', /<main[\s\S]*<\/main>|<body[\s\S]*<\/body>/i));
}
const FAMILLES = require('./fiches')(MAINTENANT);
const UA = {
  appli: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Mobile/15E148 Safari/604.1',
  site: 'Mozilla/5.0 (Linux; Android 14; SM-A546B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
};
async function conversation(bras, item) {
  const { support: s, fiche, nav } = BRAS[bras];
  const { page } = item;
  const appli = page === 'appli';
  const messages = [];
  const reponses = [];
  for (const [k, t] of item.tours.entries()) {
    messages.push({ role: 'user', content: t });
    let compte = fiche.CONSIGNE_SUIVI;
    if (appli) { const { role, d } = FAMILLES[item.profil]; compte = fiche.blocFiche(fiche.resumeFamille(d, { role }, MAINTENANT), MAINTENANT); }
    const image = item.fichier && k === 0 ? { type: 'image/jpeg', data: fs.readFileSync(path.join(ICI, 'images', item.fichier)).toString('base64') } : null;
    const etat = s.STOCK_DISPONIBLE;
    const corps = s.requeteChat({ texte: BRAS[bras].site = BRAS[bras].site || texteSite(s), etat, compte, appareil: nav.texteAppareil(UA[page], appli), page, declaration: appli, messages: messages.slice(), image });
    try {
      const { r, mesure } = await appel(bras, 'chat', corps, enFlux);
      const brut = texteDe(r);
      const main = s.etatMain(messages);
      const lu = s.filetQuelquUn(s.lireReponse(brut, page, appli, main, etat, t.replace(/^\(image jointe\)\s*/, ''), compte), messages, page, appli, main);
      reponses.push({ ...lu, brut, mesure });
      messages.push({ role: 'assistant', content: lu.reponse || '(pas de réponse)' });
    } catch (e) { reponses.push({ erreur: erreur(e) }); break; }
  }
  return reponses;
}
async function etapeChat() {
  const sortie = [];
  const un = async (i) => {
    const [a, b] = await Promise.all([conversation('5.5', CHAT[i]), conversation('5.6', CHAT[i])]);
    sortie[i] = { ...CHAT[i], '5.5': a, '5.6': b };
    ranger('chat.json', sortie);
  };
  await un(0); // écrit le cache (consignes, guide, site) que les suivantes relisent
  let i = 1;
  await Promise.all([0, 1, 2].map(async () => { while (i < CHAT.length) await un(i++); }));
}
async function etapeAdmin() {
  const texte = fs.readFileSync(path.join(ICI, 'etat-admin.md'), 'utf8').trim();
  const etat = { texte, liens: [...new Set([...texte.matchAll(/\]\((#[^)\s]+)\)/g)].map((m) => m[1]))] };
  const base = require('../ia-admin/questions');
  const questions = [...ADMIN.map((q) => { const x = base.find((y) => y.q === q); if (!x) throw new Error(`question absente : ${q}`); return x; }), ...adminPlus];
  const sortie = questions.map(({ q, attendu, suite }) => ({ q, attendu, suite }));
  await Promise.all(Object.keys(BRAS).map(async (bras) => {
    const { ia } = BRAS[bras];
    let historique = [];
    for (const x of sortie) {
      if (!x.suite) historique = [];
      try {
        const { r, mesure } = await appel(bras, 'admin', ia.requete(x.q, etat, MAINTENANT, historique), creer);
        const reponse = ia.filtrerLiens(texteDe(r), [...ia.LIENS_FIXES, ...etat.liens]);
        x[bras] = { reponse, mesure };
        historique = [...historique, { q: x.q, r: reponse }];
      } catch (e) { x[bras] = { erreur: erreur(e) }; }
      ranger('admin.json', sortie);
    }
  }));
}
const TYPES = { '.pdf': 'application/pdf', '.txt': 'text/plain', '.jpg': 'image/jpeg' };
function comparer(attendu, lu) {
  const ecarts = [];
  const proche = (a, b) => Math.abs(Number(a) - Number(b)) < 0.011;
  const sans = (s) => String(s || '').replace(/\s/g, '').toLowerCase();
  for (const [k, v] of Object.entries(attendu)) {
    if (k === 'tablettes' || k === 'cartesSim') {
      if (v === null) { if (lu[k]) ecarts.push(`${k} rempli alors qu'il devait rester vide`); continue; }
      if (!lu[k]) { ecarts.push(`${k} vide`); continue; }
      for (const [k2, v2] of Object.entries(v)) {
        const l2 = lu[k][{ goParMois: 'go', periodeForfait: 'periode' }[k2] || k2];
        const ok = Array.isArray(v2) ? JSON.stringify(v2.map(sans)) === JSON.stringify((l2 || []).map(sans)) : typeof v2 === 'number' ? proche(v2, l2) : l2 === v2;
        if (!ok) ecarts.push(`${k}.${k2} : attendu ${JSON.stringify(v2)}, lu ${JSON.stringify(l2)}`);
      }
      continue;
    }
    const l = lu[k];
    let ok;
    if (k === 'date') ok = l && new Date(l).toISOString().slice(0, 10) === v;
    else if (typeof v === 'number') ok = l != null && proche(v, l / 100); // le formulaire compte en centimes
    else if (k === 'fournisseur') ok = sans(l).includes(sans(v));
    else if (k === 'ligne' || k === 'numero') ok = sans(l) === sans(v);
    else ok = l === v;
    if (!ok) ecarts.push(`${k} : attendu ${JSON.stringify(v)}, lu ${JSON.stringify(k === 'date' && l ? new Date(l).toISOString().slice(0, 10) : l)}`);
  }
  return ecarts;
}
async function etapeFactures(bras) {
  const attendus = JSON.parse(fs.readFileSync(path.join(ICI, 'factures', 'attendus.json'), 'utf8'));
  const sortie = [];
  const noms = Object.keys(attendus);
  let i = 0;
  await Promise.all([0, 1, 2].map(async () => {
    while (i < noms.length) {
      const f = noms[i++];
      const mesures = [];
      const compteur = { beta: { messages: { create: async (c) => { const { r, mesure } = await appel(bras, 'factures', c, (x) => client.beta.messages.create(x)); mesures.push(mesure); return r; } } } };
      try {
        const lu = await BRAS[bras].lireDocument(fs.readFileSync(path.join(ICI, 'factures', f)).toString('base64'), TYPES[path.extname(f)], { client: compteur });
        sortie.push({ fichier: f, ecarts: comparer(attendus[f], lu), lu, mesures });
      } catch (e) { sortie.push({ fichier: f, erreur: erreur(e), mesures }); }
      ranger(`factures-${bras}.json`, sortie);
    }
  }));
  console.log(`factures ${bras} : ${sortie.filter((x) => x.ecarts && !x.ecarts.length).length}/${sortie.length} sans écart`);
}
(async () => {
  if (!FAUX) {
    if (!process.env.ANTHROPIC_API_KEY) throw new Error('CLÉ ABSENTE : le secret BANC_ANTHROPIC n’existe plus. Rien dépensé.');
    for (const b of Object.values(BRAS)) await client.models.retrieve(b.modele); // gratuit
    console.log('clé bonne, les deux modèles sont accessibles');
  }
  // Les factures 5.5 en dernier : déjà mesurées le 21/12 (11 sur 11), elles sautent si le plafond approche.
  for (const [nom, fn] of [['factures 5.6', () => etapeFactures('5.6')], ['chat', etapeChat], ['admin', etapeAdmin], ['factures 5.5', () => etapeFactures('5.5')]]) {
    await fn();
    console.log(`${nom} fini ; coût cumulé ${couts.total.toFixed(3)} $${arret ? ` ; ${arret}` : ''}`);
    if (arret) { process.exitCode = 1; break; }
  }
})().catch((e) => { console.error('ÉCHEC', erreur(e)); process.exitCode = 1; });
