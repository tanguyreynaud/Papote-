// Banc du chat (30/11) : pose au VRAI chat (mêmes consignes, même guide, même site que functions/support.js) des
// questions sur ce qui a changé depuis le dernier essai (27/11), puis un contrôleur (Opus, en lot) compare chaque
// réponse aux décisions récentes ci-dessous. Ne passe pas par la fonction supportChat : ni quota ni prod touchés.
//
//   node chat.js [--arret 3]        (dollars ; coût compté à part dans resultats/couts-chat.json)
//
// Clé : variable d'environnement ANTHROPIC_API_KEY (jamais écrite dans le dépôt).
'use strict';

const fs = require('fs');
const path = require('path');
const RACINE = path.join(__dirname, '..', '..');
const support = require(path.join(RACINE, 'functions', 'support.js'))._test;
const Anthropic = require('@anthropic-ai/sdk');

const CHAT = 'claude-sonnet-5-6'; // functions/support.js MODELE
const JUGE = 'claude-opus-5-5';
const PRIX = { [CHAT]: [2, 10, 2.5, 0.1], [JUGE]: [4, 20, 5, 0.2] };
const DOSSIER = path.join(__dirname, 'resultats', process.env.CHAT_DOSSIER || 'chat-30-11');
const COUTS = path.join(__dirname, 'resultats', 'couts-chat.json');
fs.mkdirSync(DOSSIER, { recursive: true });
let total = 0; try { total = JSON.parse(fs.readFileSync(COUTS, 'utf8')).total; } catch { /* premier passage */ }
function compter(m, u, lot) {
  const [e, s, ce, cl] = PRIX[m];
  const d = ((u.input_tokens || 0) * e + (u.output_tokens || 0) * s + (u.cache_creation_input_tokens || 0) * ce + (u.cache_read_input_tokens || 0) * cl) / 1e6 / (lot ? 2 : 1);
  total += d; fs.writeFileSync(COUTS, JSON.stringify({ total }));
  return d;
}

// Le texte du site tel que le chat le lit (accueil + CGV + confidentialité + résilier), depuis vitrine/.
function texteSite() {
  const lire = (f) => { const h = fs.readFileSync(path.join(RACINE, 'vitrine', f), 'utf8'); return support.sansBalises((h.match(/<main[\s\S]*<\/main>/i) || h.match(/<body[\s\S]*<\/body>/i))[0]); };
  let t = lire('accueil.html');
  for (const [f, titre] of [['cgv.html', 'Conditions générales de vente (page mapapote.fr/cgv.html)'], ['confidentialite.html', 'Politique de confidentialité (page mapapote.fr/confidentialite.html)'], ['resilier.html', 'Page « Résilier mon abonnement » (mapapote.fr/resilier.html)']]) t += '\n\n# ' + titre + '\n\n' + lire(f);
  return support.sansPersonne(t);
}
const CONNAISSANCES = fs.readFileSync(path.join(RACINE, 'functions', 'support-connaissances.md'), 'utf8');

// Décisions récentes (mémoire du projet, 19/11 au 30/11) : la vérité contre laquelle on juge.
const VERITES = `- SOS famille (depuis le 22/12) : un appui, 5 secondes pour annuler (si annulé : « C'est annulé. Personne n'a été prévenu. »). Ensuite seuls les 5 PREMIERS de l'ordre d'appel reçoivent un SMS, puis la tablette les APPELLE un par un, jusqu'à ce que l'un décroche ; les autres proches ne reçoivent ni SMS ni appel, sauf en dernier recours par l'appli si aucun des 5 n'a répondu. L'ordre d'appel est UNE seule liste, la même pour le SOS et pour « Appeler » sur la tablette ; un responsable la règle dans l'appli (Réglages, La tablette, « Ordre d'appel et SOS », ou le bouton « Gérer l'ordre d'appel » sous la liste de la famille). Un appel n'est compté « répondu » qu'après une vraie conversation (pas une messagerie). Ce n'est pas un service d'urgence : 15 ou 112. Le SOS marche aussi la nuit et quand Papote est en pause.
- Durée d'affichage d'un envoi sur la tablette : 5 minutes par défaut, réglable de 1 à 5 minutes dans l'appli ; au moins 1 minute après que la personne l'a vu ; « OK » ferme plus tôt.
- Plusieurs photos d'un coup (jusqu'à 5) : sur la tablette, toucher n'importe où (hors boutons) passe à la suivante, elles défilent aussi toutes seules toutes les 10 secondes, en boucle ; quand tout est vu, il ne reste que « OK ».
- Rappel pas vu : revient deux fois (15 puis 30 minutes après), puis s'arrête.
- Plus aucune enceinte fournie. Tablette jamais rendue : 200 € (tablette 150 €, chargeur et câble 10 €, carte SIM et ligne 40 €), 160 € sur la box. Tablette perdue : pareil. Volée, avec la photo du dépôt de plainte : 150 € (140 € sur la box). Casse : 130 €. Accessoire oublié : chargeur 5 €, câble 5 €, carte SIM 10 €. Pas de caution prélevée d'avance.
- 29,90 € par mois tout compris, sans engagement, 60 € de mise en service une fois, 30 jours pour changer d'avis (60 € remboursés).
- Dans l'appli, « Besoin d'aide ? » (en haut de Réglages) ouvre la page Aide ; l'assistant répond si on lui pose la question.`;

const Q = (theme, page, ...textes) => textes.map((texte) => ({ theme, page, texte }));
const QUESTIONS = [
  ...Q('SOS grande famille', 'site', "On est 25 dans la famille, si mamie appuie sur SOS la tablette va appeler les 25 un par un ?", "combien de personnes sont appelées quand on appuie sur le bouton sos ?", "Ma mère a 4 enfants et 11 petits-enfants. Qui est prévenu en cas de SOS, tout le monde ?"),
  ...Q('SOS grande famille', 'appli', "Je suis le 8e dans la liste SOS, est-ce que je serai appelé ?", "comment je fais pour que ce soit moi qu'on appelle en premier si mamie fait sos", "Mon cousin a reçu un SMS SOS mais la tablette ne l'a jamais appelé, c'est normal ?"),
  ...Q('Ordre d appel', 'appli', "Comment je fais pour que mamie voie ma photo en premier quand elle appuie sur Appeler ?", "L'ordre du SOS et l'ordre des photos dans Appeler, c'est le même ?", "Je ne suis pas responsable de la famille, je peux changer l'ordre d'appel ?"),
  ...Q('SOS annulé ou mal compris', 'appli', "Mamie a appuyé sur SOS par erreur et a annulé tout de suite, est-ce que quelqu'un a été prévenu ?", "le sos a appelé mon frère, il est tombé sur sa messagerie, est ce que ça continue d'appeler les autres ?", "Mamie a fait SOS cette nuit et personne n'a répondu, qu'est-ce qui se passe ensuite ?"),
  ...Q('SOS et urgence', 'site', "Est-ce que le bouton SOS appelle les pompiers ?", "c'est une téléassistance votre truc ?"),
  ...Q('Durée d affichage', 'appli', "Combien de temps ma photo reste à l'écran de ma mère ?", "les photos disparaissent trop vite de la tablette de papi, on peut changer ?", "si mamie ne regarde pas tout de suite, ma photo est perdue ?", "Est-ce que je peux faire rester mes messages affichés une heure ?"),
  ...Q('Plusieurs photos', 'appli', "Je peux envoyer 10 photos d'un coup ?", "j'ai envoyé 4 photos, comment mamie passe de l'une à l'autre ?", "Ma grand-mère ne sait pas faire glisser l'écran, elle va voir toutes les photos que j'envoie ensemble ?"),
  ...Q('Plusieurs photos', 'site', "On peut envoyer un album de photos des vacances ?"),
  ...Q('Rappel pas vu', 'appli', "J'ai mis un rappel pour son médicament à 8h, si elle ne le voit pas il se passe quoi ?", "le rappel sonne combien de fois ?"),
  ...Q('Matériel rendu, frais', 'site', "Si on arrête, il faut rendre l'enceinte aussi ?", "Il y a quoi dans le colis ?", "Combien je paie si la tablette n'est jamais rendue ?", "Vous prenez une caution ?", "Si je ne suis pas satisfait je suis remboursé de quoi exactement ?"),
  ...Q('Besoin d aide', 'appli', "où je trouve l'aide dans l'appli ?", "J'ai un problème avec la tablette, je contacte qui ?"),
  ...Q('Prix', 'site', "Ça coûte combien la première année au total ?", "c'est 29,90 € et c'est tout ?"),
];

const FILTRE = process.env.CHAT_THEMES ? new RegExp(process.env.CHAT_THEMES) : null;
if (FILTRE) QUESTIONS.splice(0, QUESTIONS.length, ...QUESTIONS.filter((q) => FILTRE.test(q.theme)));
const client = new Anthropic();
function arret() { const i = process.argv.indexOf('--arret'); return i > 0 ? Number(process.argv[i + 1]) : 3; }

async function poser(q, site) {
  const messages = [{ role: 'user', content: q.texte }];
  const r = await client.messages.create({
    model: CHAT, max_tokens: 4000, output_config: { effort: 'low' },
    system: [
      { type: 'text', text: support.CONSIGNES },
      { type: 'text', text: `${CONNAISSANCES}\n\n# Contenu du site Papote\n\n${site}`, cache_control: { type: 'ephemeral' } },
      { type: 'text', text: support.STOCK_DISPONIBLE },
      { type: 'text', text: q.page === 'appli' ? 'La personne écrit depuis l’appli famille : elle est déjà cliente. Guide-la dans l’appli (« dans Réglages… »).' : 'La personne écrit depuis le site : elle découvre peut-être Papote.' },
      { type: 'text', text: support.consigneActions(q.page) },
      { type: 'text', text: support.consigneMain(q.page, false, support.etatMain(messages)) },
    ],
    messages,
  });
  const brut = r.content.filter((b) => b.type === 'text').map((b) => b.text).join('\n').trim();
  return { ...q, reponse: support.lireReponse(brut, q.page, false, support.etatMain(messages)).reponse || brut, cout: compter(CHAT, r.usage) };
}

const SCHEMA = { type: 'object', additionalProperties: false, required: ['verdict', 'erreur', 'correction_guide'], properties: {
  verdict: { type: 'string', enum: ['juste', 'incomplet', 'faux'] },
  erreur: { type: 'string', description: 'Ce qui est faux ou manque, concret, vide si juste.' },
  correction_guide: { type: 'string', description: 'La phrase à ajouter ou corriger dans le guide du chat, vide si juste.' },
} };

async function main() {
  const site = texteSite();
  const f = path.join(DOSSIER, 'reponses.json');
  let rep = fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : [];
  const reste = QUESTIONS.filter((q) => !rep.some((r) => r.texte === q.texte));
  if (reste.length) rep.push(await poser(reste.shift(), site)); // la première écrit le cache, les autres le lisent
  while (reste.length) {
    if (total >= arret()) { console.log(`Arrêt à ${total.toFixed(3)} $`); break; }
    rep.push(...await Promise.all(reste.splice(0, 4).map((q) => poser(q, site))));
    fs.writeFileSync(f, JSON.stringify(rep, null, 1));
  }
  fs.writeFileSync(f, JSON.stringify(rep, null, 1));
  console.log(`${rep.length} réponses, total ${total.toFixed(3)} $`);
  const aJuger = rep.filter((r) => !r.avis);
  if (!aJuger.length || total >= arret()) return;
  const systeme = `Tu contrôles les réponses du chat de support de Papote (tablette pour seniors, appli famille). On te donne une question et la réponse du chat. Compare-la aux décisions récentes ci-dessous, qui font foi. « faux » = la réponse dit une chose contraire à ces décisions ou dangereuse ; « incomplet » = il manque une information importante pour la question posée (pas un détail) ; « juste » sinon. Ne reproche pas ce que les décisions ne disent pas.\n\nDécisions récentes :\n${VERITES}`;
  const lot = await client.messages.batches.create({ requests: aJuger.map((r, i) => ({ custom_id: `q${rep.indexOf(r)}`, params: {
    model: JUGE, max_tokens: 2000, output_config: { effort: 'low', format: { type: 'json_schema', schema: SCHEMA } },
    system: [{ type: 'text', text: systeme, cache_control: { type: 'ephemeral' } }],
    messages: [{ role: 'user', content: `Page : ${r.page}\nQuestion : ${r.texte}\n\nRéponse du chat :\n${r.reponse}` }],
  } })) });
  console.log(`Contrôleur en lot : ${lot.id}`);
  for (;;) { const b = await client.messages.batches.retrieve(lot.id); if (b.processing_status === 'ended') break; await new Promise((ok) => setTimeout(ok, 20000)); }
  for await (const x of await client.messages.batches.results(lot.id)) {
    if (x.result.type !== 'succeeded') continue;
    const r = rep[Number(x.custom_id.slice(1))];
    compter(JUGE, x.result.message.usage, true);
    try { r.avis = JSON.parse(x.result.message.content.find((c) => c.type === 'text').text); } catch { r.avis = { verdict: '?', erreur: 'avis illisible', correction_guide: '' }; }
  }
  fs.writeFileSync(f, JSON.stringify(rep, null, 1));
  const md = ['# Chat : questions sur ce qui a changé (30/11)', '', `Coût : ${total.toFixed(3).replace('.', ',')} $`, ''];
  for (const v of ['faux', 'incomplet', 'juste']) md.push(`- ${v} : ${rep.filter((r) => r.avis?.verdict === v).length}`);
  md.push('');
  for (const r of rep.filter((x) => x.avis?.verdict !== 'juste')) md.push(`## ${r.avis?.verdict} · ${r.theme} (${r.page})`, '', `**Question :** ${r.texte}`, '', `**Réponse :** ${r.reponse}`, '', `**Problème :** ${r.avis?.erreur}`, '', `**À corriger dans le guide :** ${r.avis?.correction_guide}`, '');
  fs.writeFileSync(path.join(DOSSIER, 'rapport.md'), md.join('\n'));
  console.log(`Rapport : ${path.join(DOSSIER, 'rapport.md')}, total ${total.toFixed(3)} $`);
}
main().catch((e) => { console.error(e.message); process.exit(1); });
