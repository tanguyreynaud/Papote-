// Banc des boutons du chat d'aide (23/12) : questions de proches posées au VRAI modèle avec le vrai code
// (functions/support.js : consignes, guide, site, boutons, lireReponse). Pas de juge : le bouton attendu est connu.
// Clé : ANTHROPIC_API_KEY (secret BANC_ANTHROPIC), jamais écrite. Plafond de coût : PLAFOND (2 $ par défaut).
'use strict';
const fs = require('fs');
const path = require('path');
const RACINE = path.join(__dirname, '..', '..');
const F = path.join(RACINE, 'functions');
const Anthropic = require(path.join(F, 'node_modules', '@anthropic-ai/sdk'));
const support = require(path.join(F, 'support.js'))._test;
const fiche = require(path.join(F, 'fiche-chat.js'));
const nav = require(path.join(F, 'navigateur.js'));
const QUESTIONS = require('./questions');
const MAINTENANT = Date.parse('2026-12-23T10:17:00Z');
const PLAFOND = Number(process.env.PLAFOND || 2);
const PRIX = [2, 10, 2.5, 0.1];
const client = new Anthropic({ maxRetries: 4, timeout: 120_000 });
let cout = 0;
const lire = (f, motif) => support.sansBalises(fs.readFileSync(path.join(RACINE, 'vitrine', f), 'utf8').match(motif)[0]);
const SITE = support.sansPersonne(lire('accueil.html', /<main[\s\S]*<\/main>/i)
  + '\n\n# Page « Résilier mon abonnement » (mapapote.fr/resilier.html)\n\n' + lire('resilier.html', /<main[\s\S]*<\/main>|<body[\s\S]*<\/body>/i));
const FAM = require('./fiches')(MAINTENANT).enLigne;
const COMPTE = fiche.blocFiche(fiche.resumeFamille(FAM.d, { role: FAM.role }, MAINTENANT), MAINTENANT);
const UA = 'Mozilla/5.0 (Linux; Android 14; SM-A546B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';

async function une([texte, attendu]) {
  if (cout >= PLAFOND) throw new Error('PLAFOND');
  const messages = [{ role: 'user', content: texte }];
  const corps = support.requeteChat({ texte: SITE, etat: support.STOCK_DISPONIBLE, compte: COMPTE, appareil: nav.texteAppareil(UA, true), page: 'appli', declaration: true, messages });
  const r = await client.messages.create(corps);
  const u = r.usage || {};
  cout += ((u.input_tokens || 0) * PRIX[0] + (u.output_tokens || 0) * PRIX[1] + (u.cache_creation_input_tokens || 0) * PRIX[2] + (u.cache_read_input_tokens || 0) * PRIX[3]) / 1e6;
  const brut = (r.content || []).filter((b) => b.type === 'text').map((b) => b.text).join('\n').trim();
  const lu = support.lireReponse(brut, 'appli', true, '', support.STOCK_DISPONIBLE, texte);
  const ecrans = (lu.actions || []).filter((a) => a !== 'remarque');
  const premier = ecrans[0] || 'aucun';
  const balises = (brut.match(/\[ALLER\s*:\s*[a-z]+\s*\]/gi) || []).join(' ');
  return { texte, attendu, obtenu: ecrans, balises, bon: attendu.includes(premier), reponse: lu.reponse };
}

(async () => {
  const res = [];
  res.push(await une(QUESTIONS[0])); // écrit le cache, les autres le relisent
  let i = 1;
  await Promise.all(Array.from({ length: 4 }, async () => {
    while (i < QUESTIONS.length) { const k = i++; try { res[k] = await une(QUESTIONS[k]); } catch (e) { res[k] = { texte: QUESTIONS[k][0], erreur: String(e.message).slice(0, 200) }; } }
  }));
  const bons = res.filter((x) => x && x.bon).length;
  const sortie = { bons, total: QUESTIONS.length, cout: Number(cout.toFixed(3)), resultats: res };
  fs.writeFileSync(path.join(__dirname, 'resultats.json'), JSON.stringify(sortie, null, 1));
  console.log(`${bons}/${QUESTIONS.length} bons boutons, ${cout.toFixed(2)} $`);
  for (const x of res) if (x && !x.bon) console.log('RATÉ', JSON.stringify({ q: x.texte, attendu: x.attendu, obtenu: x.obtenu, balises: x.balises, erreur: x.erreur }));
})().catch((e) => { console.error(e.message); fs.writeFileSync(path.join(__dirname, 'resultats.json'), JSON.stringify({ erreur: String(e.message).slice(0, 300) })); });
