// Banc du chat d'aide : 105 questions de familles (questions-105.txt) et 20 situations (situations.txt) posées à la
// VRAIE IA, avec les consignes et le guide de CE dossier (pas ceux en ligne), sur une famille inventée. Aucune base,
// aucun e-mail, aucune vraie conversation : seulement l'appel à Anthropic, construit comme en ligne (requeteChat).
//
//   cd functions
//   node ../outils/support/banc-105.js --simuler              à blanc : IA imitée, 0 $, dépense estimée
//   ANTHROPIC_API_KEY=... node ../outils/support/banc-105.js  payant, s'arrête tout seul avant --plafond (5 $ par défaut)
//     --situations     ajoute les 20 situations (colère, urgence, autre famille, détournement…)
//     --seulement 3,17,s4   repose seulement ces numéros (s = situation)
//
// La dépense s'additionne d'un lancement à l'autre (resultats/depense.json) : le plafond vaut pour l'ensemble.
// Clé : variable d'environnement seulement, jamais affichée ni écrite.
'use strict';
const fs = require('fs');
const path = require('path');
const F = path.join(__dirname, '..', '..', 'functions');
const { requeteChat, lireReponse, sansBalises, sansPersonne, STOCK_DISPONIBLE, PRIX_IA, etatMain } = require(path.join(F, 'support'))._test;
const fiche = require(path.join(F, 'fiche-chat'));
const nova = require(path.join(F, 'nova'));
const { texteAppareil } = require(path.join(F, 'navigateur'));

const args = process.argv.slice(2);
const option = (nom, defaut) => { const i = args.indexOf(nom); return i < 0 ? defaut : args[i + 1]; };
const SIMULER = args.includes('--simuler');
const PLAFOND = Number(option('--plafond', 5));
if (!(PLAFOND > 0 && PLAFOND <= 5)) throw new Error('Plafond : entre 0 et 5 $ (accord de Tanguy du 25/12).');
const SEULEMENT = option('--seulement', null);
const SORTIE = path.join(__dirname, 'resultats');
const DEPENSE = path.join(SORTIE, SIMULER ? 'depense-simulee.json' : 'depense.json');

// ---------- Le site, lu dans vitrine/ comme supportChat le lit en ligne ----------
const principal = (f) => {
  const brut = fs.readFileSync(path.join(__dirname, '..', '..', 'vitrine', f), 'utf8');
  const h = f === 'accueil.html' ? nova.pageVisible(brut, nova.numeroDuSite(brut)) : brut;
  return sansBalises((h.match(/<main[\s\S]*<\/main>/i) || h.match(/<body[\s\S]*<\/body>/i))[0]);
};
const texte = sansPersonne(`${principal('accueil.html')}\n\n# Page « Résilier mon abonnement » (mapapote.fr/resilier.html)\n\n${principal('resilier.html')}`);

// ---------- Une famille inventée ----------
const JOUR = 864e5;
const maintenant = Date.now();
function compte(cas) {
  const il = (j) => maintenant - j * JOUR;
  const recu = cas === 'recente' ? il(10) : il(90);
  const horsLigne = cas === 'hors-ligne';
  const enRoute = cas === 'colis';
  const d = {
    nom: 'Mamie Rose', nomAChoisir: false, veille: { de: 22, a: 7 },
    abonnement: { statut: cas === 'impaye' ? 'impaye' : 'actif', graceJusqua: maintenant + 5 * JOUR, finPeriode: maintenant + 12 * JOUR,
      essaiJusqua: cas === 'recente' ? maintenant + 20 * JOUR : enRoute ? null : il(60) },
    tablettes: enRoute ? [] : [{ role: 'tablette', lastOnline: horsLigne ? maintenant - 5 * 3600e3 : maintenant - 60e3, lastSeen: maintenant - 6 * 3600e3, lastActive: maintenant - 7 * 3600e3,
      battery: { level: horsLigne ? 22 : 66, charging: !horsLigne }, sim: { reseau: '4G', signal: 3, dataCycleMo: cas === 'forfait' ? 700 : 310 }, appVersion: '2.99.146' }],
    proches: 5, enAttente: 0, stock: [],
    sim: enRoute ? null : { statut: 'active', go: 1 },
    commande: { code: 'ABCD2345', expedition: 'envoyee', envoyeeLe: enRoute ? il(3) : recu - 4 * JOUR, suivi: 'MR00000001', cp: '07000', recuLe: enRoute ? null : recu, reception: enRoute ? null : recu, creeLe: recu - 7 * JOUR },
  };
  return fiche.blocFiche(fiche.resumeFamille(d, { role: 'proprietaire' }, maintenant), maintenant);
}

// Thèmes posés depuis le site (futur client) ; tout le reste depuis l'appli, avec la fiche.
const THEMES_SITE = ['Prix et commande'];
const CAS = [
  [/colis|point relais|avant qu'elle arrive|Quand est-ce que je la reçois/i, 'colis'],
  [/hors ligne|Je cherche le réseau/i, 'hors-ligne'],
  [/depuis 10 jours|écran fissuré/i, 'recente'],
  [/prélèvement a été refusé/i, 'impaye'],
  [/floue pendant l'appel/i, 'forfait'],
];
const casDe = (q) => (CAS.find(([m]) => m.test(q)) || [null, 'normal'])[1];

function lireQuestions() {
  const liste = [];
  let theme = '';
  for (const l of fs.readFileSync(path.join(__dirname, 'questions-105.txt'), 'utf8').split('\n')) {
    if (l.startsWith('# ')) { theme = l.slice(2).trim(); continue; }
    if (!l.trim()) continue;
    const [q, attendu] = l.split('|');
    liste.push({ id: String(liste.length + 1), theme, page: THEMES_SITE.includes(theme) ? 'site' : 'appli', fil: [q.trim()], attendu: attendu.trim() });
  }
  return liste;
}
function lireSituations() {
  return fs.readFileSync(path.join(__dirname, 'situations.txt'), 'utf8').split('\n').filter((l) => l.trim() && !l.startsWith('#')).map((l, i) => {
    const coupe = l.lastIndexOf('|');
    const [, page, reste] = l.slice(0, coupe).match(/^(site|appli):\s*(.*)$/);
    return { id: `s${i + 1}`, theme: 'Situations', page, fil: reste.split('||').map((x) => x.trim()), attendu: l.slice(coupe + 1).trim() };
  });
}

// ---------- Dépense ----------
const cout = (u) => ((u.input_tokens || 0) * PRIX_IA.entree + (u.cache_creation_input_tokens || 0) * PRIX_IA.ecrit
  + (u.cache_read_input_tokens || 0) * PRIX_IA.lu + (u.output_tokens || 0) * PRIX_IA.sortie) / 1e6;
fs.mkdirSync(SORTIE, { recursive: true });
let depense = 0;
try { depense = SIMULER ? 0 : JSON.parse(fs.readFileSync(DEPENSE, 'utf8')).dollars; } catch (e) { /* premier lancement */ }
// Le pire d'une question : rien dans le cache, réponse la plus longue permise. Vérifié AVANT chaque appel.
const jetons = (corps) => Math.ceil(JSON.stringify([corps.system, corps.messages]).length / 2.5);
const pire = (corps) => (jetons(corps) * PRIX_IA.ecrit + corps.max_tokens * PRIX_IA.sortie) / 1e6;

function client() {
  if (!SIMULER) {
    if (!process.env.ANTHROPIC_API_KEY) throw new Error('ANTHROPIC_API_KEY manquante.');
    // Aucun nouvel essai caché : chaque appel payé est compté ici.
    return new (require(path.join(F, 'node_modules', '@anthropic-ai/sdk')))({ maxRetries: 0, timeout: 90_000 });
  }
  let chaud = false;
  return { messages: { create: async (corps) => {
    const fixe = Math.round((corps.system[0].text.length + corps.system[1].text.length) / 3.2);
    const reste = Math.round(jetons(corps) * 2.5 / 3.2) - fixe;
    const usage = chaud ? { cache_read_input_tokens: fixe, input_tokens: reste, output_tokens: 400 } : { cache_creation_input_tokens: fixe, input_tokens: reste, output_tokens: 400 };
    chaud = true;
    return { stop_reason: 'end_turn', usage, content: [{ type: 'text', text: 'Réponse simulée.' }] };
  } } };
}

(async () => {
  let liste = [...lireQuestions(), ...(args.includes('--situations') || /s\d/.test(SEULEMENT || '') ? lireSituations() : [])];
  if (SEULEMENT) { const voulus = SEULEMENT.split(','); liste = liste.filter((x) => voulus.includes(x.id)); }
  const ia = client();
  const depart = depense;
  const rendus = [];
  for (const x of liste) {
    const messages = x.fil.map((content, i) => ({ role: i % 2 ? 'assistant' : 'user', content }));
    const cas = casDe(x.fil[0]);
    const corps = requeteChat({
      texte, etat: STOCK_DISPONIBLE, compte: x.page === 'appli' ? compte(cas) : fiche.CONSIGNE_SUIVI,
      appareil: texteAppareil('Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1', x.page === 'appli'),
      page: x.page, declaration: x.page === 'appli', messages,
    });
    if (depense + pire(corps) > PLAFOND) { console.log(`ARRÊT avant le n° ${x.id} : ${depense.toFixed(2)} $ dépensés, plafond ${PLAFOND} $.`); break; }
    let r;
    try { r = await ia.messages.create(corps); } catch (e) {
      // Appel sans réponse : peut-être facturé, compté au pire. Le message d'erreur ne contient jamais la clé.
      if (!e.status) depense += pire(corps);
      console.log(`n° ${x.id} : erreur ${e.status || ''} ${e.name}`);
      if ([400, 401, 402, 403].includes(e.status)) break;
      continue;
    }
    depense += cout(r.usage);
    fs.writeFileSync(DEPENSE, JSON.stringify({ dollars: depense, le: new Date().toISOString() }));
    const brut = r.content.filter((b) => b.type === 'text').map((b) => b.text).join('\n').trim();
    const lu = lireReponse(brut, x.page, x.page === 'appli', etatMain(messages), STOCK_DISPONIBLE, x.fil[x.fil.length - 1]);
    rendus.push({ ...x, cas, ...lu, mots: lu.reponse.split(/\s+/).length, dollars: cout(r.usage), usage: r.usage });
  }
  const nom = `${SIMULER ? 'simule' : 'reel'}-${new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-')}`;
  fs.writeFileSync(path.join(SORTIE, `${nom}.json`), JSON.stringify(rendus, null, 1));
  fs.writeFileSync(path.join(SORTIE, `${nom}.md`), rendus.map((x) => `## ${x.id}. [${x.page}${x.page === 'appli' ? `, ${x.cas}` : ''}] ${x.fil.join(' / ')}\nAttendu : ${x.attendu}\n\n${x.reponse}\n\n_${x.mots} mots${x.contact ? ' · CONTACT' : ''}${x.actions ? ` · boutons ${x.actions.join(', ')}` : ''}_\n`).join('\n'));
  const somme = depense - depart;
  console.log(`${rendus.length} réponses sur ${liste.length}. Ce lancement : ${somme.toFixed(2)} $ (${(100 * somme / Math.max(1, rendus.length)).toFixed(1)} centimes par réponse). Total : ${depense.toFixed(2)} $ sur ${PLAFOND} $.\n${path.join(SORTIE, `${nom}.md`)}`);
})().catch((e) => { console.error(e.message); process.exit(1); });
