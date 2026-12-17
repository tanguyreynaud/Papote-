// Qui va recevoir la version qui vient d'être publiée ? (08/12 : une version publiée pour les tablettes de test
// n'était reçue par personne, T-003 n'étant plus sur le canal test, et le script disait seulement « publiée ».)
// Sans Firebase : essayé par qui-recoit.test.js. Lu par annoncer-version.js après chaque publication.
//
// tablettes : [{ nom, version (« 2.99.132 »), code (240, ou null avant la version qui le remonte),
//   canal ('test', 'stable', ou null : tablette d'avant, qui ne dit pas son canal) }]
// versions : { stable: 239, test: 240 } (numéros publiés).
// Rend { lignes: [texte], alerte: bool } : alerte quand la version de test ne sera reçue par aucune tablette.

const pluriel = (n, un, plusieurs) => `${n} ${n > 1 ? plusieurs : un}`;
const noms = (liste) => liste.map((t) => t.nom || 'sans nom').join(', ');

function quiRecoit(tablettes, versions) {
  const stable = Number(versions.stable) || 0;
  const test = Number(versions.test) || 0;
  const surTest = tablettes.filter((t) => t.canal === 'test');
  const normales = tablettes.filter((t) => t.canal === 'stable');
  const inconnues = tablettes.filter((t) => t.canal !== 'test' && t.canal !== 'stable');
  const lignes = [];
  let alerte = false;
  lignes.push(`Tablettes reliées à une famille : ${tablettes.length} (canal normal : ${normales.length}, canal test : ${surTest.length}`
    + `${inconnues.length ? `, canal non remonté : ${inconnues.length}` : ''}).`);
  if (inconnues.length) {
    lignes.push(`Canal non remonté (version d'avant, comptée sur le canal normal) : ${noms(inconnues)}.`);
  }
  if (test > stable) {
    // Publication pour les tablettes de test seulement.
    if (!surTest.length) {
      alerte = true;
      lignes.push(`ATTENTION : aucune tablette n'est sur le canal test. La version ${test} ne sera reçue par AUCUNE tablette.`);
      lignes.push('Pour l\'essayer : passer une tablette sur le canal test (admin, page de la tablette, Actions, « Canal des versions »),');
      lignes.push('ou la donner à toutes les tablettes : installation\\promouvoir-mise-a-jour.ps1');
    } else {
      lignes.push(`La version ${test} sera reçue par ${pluriel(surTest.length, 'tablette de test', 'tablettes de test')} : ${noms(surTest)}.`);
      lignes.push(`Les ${normales.length + inconnues.length} autres restent sur la version ${stable} jusqu'à promouvoir-mise-a-jour.ps1.`);
    }
  } else {
    lignes.push(`La version ${stable} sera reçue par toutes les tablettes${tablettes.length ? ` (${tablettes.length})` : ''}.`);
  }
  lignes.push('Le serveur vous écrit si une tablette en ligne ne l\'a pas prise 6 heures après.');
  return { lignes, alerte };
}

// Chaque tablette a DEUX fiches dans sa famille (voulu) : la fiche principale (écrite par la tablette toutes les
// 10 min : version, canal, dernière connexion) et celle de son « compte des appels » (visio, Firebase.java
// « tablette-appels-… »), qui ne remonte jamais de version. Les deux portent le même code de jumelage.
// On ne compte que les fiches principales : une fiche sans version ni connexion, dont une autre fiche de la même
// famille porte le même code de jumelage, est le compte des appels. Rend { tablettes, appels }.
function sansComptesAppels(tablettes) {
  const principale = (t) => Boolean(t.version || t.vu || t.canal);
  const appels = tablettes.filter((t) => !principale(t) && t.jumelage
    && tablettes.some((a) => a !== t && principale(a) && a.fid === t.fid && a.jumelage === t.jumelage));
  return { tablettes: tablettes.filter((t) => !appels.includes(t)), appels };
}

module.exports = { quiRecoit, sansComptesAppels };
