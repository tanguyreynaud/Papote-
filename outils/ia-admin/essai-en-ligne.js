// Essai de l'assistant de l'admin EN LIGNE, avec le vrai modèle, après publication : affiche un petit programme à
// coller dans la console de la page admin (ordinateur, touche F12, onglet « Console »), connecté en admin. Il pose
// les vraies questions de questions.js à la vraie fonction iaAdmin (qui a déjà sa clé côté serveur : aucune clé ici)
// et affiche chaque réponse. Les réponses portent sur les VRAIES données du moment : on les relit à la main.
// Coût : environ 1,5 centime par question (Claude Sonnet 5.5), soit ~0,35 € pour les 24 ; elles comptent dans les
// 40 questions par jour de l'assistant.
//
//   node outils/ia-admin/essai-en-ligne.js            → le programme à coller
//   node outils/ia-admin/essai-en-ligne.js 5          → seulement les 5 premières questions
'use strict';
const QUESTIONS = require('./questions');

const n = Number(process.argv[2]) || QUESTIONS.length;
const liste = QUESTIONS.slice(0, n).map(({ q, suite }) => ({ q, suite: !!suite }));
console.log(`(async () => {
  const { appeler } = await import(new URL('js/gestion-api.js', location.href).href);
  const questions = ${JSON.stringify(liste)};
  let historique = [];
  const lignes = [];
  for (const [i, x] of questions.entries()) {
    if (!x.suite) historique = [];
    const debut = Date.now();
    let r;
    try { r = await appeler('iaAdmin', { question: x.q, historique }); } catch (e) { r = { ok: false, reponse: 'ERREUR ' + (e.code || '') + ' ' + e.message }; }
    const s = ((Date.now() - debut) / 1000).toFixed(1);
    console.log('%c' + (i + 1) + '. ' + x.q + '%c  (' + s + ' s)\\n' + r.reponse, 'font-weight:bold', 'color:gray');
    lignes.push((i + 1) + '. ' + x.q + ' (' + s + ' s)\\n' + r.reponse);
    historique = [...historique, { q: x.q, r: r.reponse }];
  }
  console.log('Terminé. Tout le texte est copié : collez-le dans le fil Papote.');
  try { await navigator.clipboard.writeText(lignes.join('\\n\\n')); } catch (e) { console.log(lignes.join('\\n\\n')); }
})();`);
