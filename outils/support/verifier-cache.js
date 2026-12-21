// Essai sur la VRAIE IA : le cache du chat est-il bien relu ? (06/12/2026)
// Envoie deux questions d'une même conversation du site, construites exactement comme en ligne (support.js
// requeteChat), et lit usage.cache_read_input_tokens. Coût : environ 0,08 $ (une écriture du guide, une relecture).
//
//   cd functions && ANTHROPIC_API_KEY=... node ../outils/support/verifier-cache.js
//
// Clé : variable d'environnement seulement, jamais écrite dans le dépôt ni dans un journal.
'use strict';
const path = require('path');
const fs = require('fs');
const F = path.join(__dirname, '..', '..', 'functions');
const { requeteChat, sansBalises } = require(path.join(F, 'support'))._test;
const Anthropic = require(path.join(F, 'node_modules', '@anthropic-ai/sdk'));

const V = path.join(__dirname, '..', '..', 'vitrine');
const principal = (f) => { const h = fs.readFileSync(path.join(V, f), 'utf8'); return sansBalises((h.match(/<main[\s\S]*<\/main>/i) || h.match(/<body[\s\S]*<\/body>/i))[0]); };
const texte = `${principal('accueil.html')}\n\n# Page « Résilier mon abonnement » (mapapote.fr/resilier.html)\n\n${principal('resilier.html')}`;
const base = { texte, etat: '', compte: '', appareil: '', page: 'site', declaration: false };

(async () => {
  if (!process.env.ANTHROPIC_API_KEY) throw new Error('ANTHROPIC_API_KEY manquante');
  const client = new Anthropic();
  const q1 = [{ role: 'user', content: 'Combien coûte Papote ?' }];
  const q2 = [...q1, { role: 'assistant', content: 'Papote coûte 29,90 € par mois, avec 60 € de mise en service.' }, { role: 'user', content: 'Et pour résilier ?' }];
  const tours = [];
  for (const messages of [q1, q2]) {
    const r = await client.messages.create({ ...requeteChat({ ...base, messages }), max_tokens: 300 });
    const u = r.usage;
    tours.push(u);
    console.log(`question ${tours.length} : lu dans le cache ${u.cache_read_input_tokens}, écrit ${u.cache_creation_input_tokens}, hors cache ${u.input_tokens}, sortie ${u.output_tokens}`);
  }
  // La 2e question doit relire au moins tout ce que la 1re avait écrit (guide + site + début de conversation).
  const attendu = tours[0].cache_read_input_tokens + tours[0].cache_creation_input_tokens;
  if (tours[1].cache_read_input_tokens < attendu) {
    console.error(`ÉCHEC : ${tours[1].cache_read_input_tokens} jetons relus, ${attendu} attendus.`);
    process.exit(1);
  }
  console.log('OK : le cache est bien relu.');
})().catch((e) => { console.error(e.message); process.exit(1); });
