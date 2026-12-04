// gestion.js, chapitre 29 : Livres comptables archivés (clôture du mois)
import { appeler, signalerChangement, messageErreur } from '../gestion-api.js';
import { $ } from './00-debut.js';
import { euros, jour, moisNom, h, remplirTable, badge } from './01-mise-en-forme.js';
import { lienPiece } from './03-pieces-jointes.js';
import { lierControleVentes, lierAfficherArchives } from './liens.js';
import { donnees } from './etat.js';

lierControleVentes(controleVentes);
lierAfficherArchives(afficherArchives);

// ---------- Livres comptables archivés (clôture du mois) ----------

// Points à vérifier dans les factures de vente du dernier mois clos (gestion/archives, fiche.controle).
function controleVentes() {
  const mois = Object.entries((donnees && donnees.archives && donnees.archives.mois) || {}).sort(([x], [y]) => y.localeCompare(x));
  if (!mois.length) return [];
  const [cle, f] = mois[0];
  return (f.controle || []).slice(0, 8).map((t) => `${moisNom(cle)} : ${t}`);
}

// Colonne « Factures » : contrôle du mois (avant le 10/11, pas de contrôle : tiret).
function controleCellule(f) {
  if (!Array.isArray(f.controle)) return '—';
  if (!f.controle.length) return badge('OK', 'ok');
  return h('span', { title: f.controle.join('\n') }, badge(`${f.controle.length} à vérifier`, 'ko'));
}

function afficherArchives() {
  const a = (donnees && donnees.archives) || {};
  const mois = Object.entries(a.mois || {}).sort(([x], [y]) => y.localeCompare(x));
  // Libellés courts ; le fichier garde son nom complet (livre-des-recettes-2026-10.csv…).
  const fichiers = (f) => h('span', {}, ...(f.fichiers || []).map((p) => {
    const b = lienPiece(p);
    b.lastChild.textContent = p.nom.startsWith('livre') ? 'Recettes' : 'Achats';
    return b;
  }));
  const refaire = (cle) => h('button', {
    type: 'button', class: 'link', title: 'Refaire avec les données actuelles',
    onclick: (e) => { e.stopPropagation(); return cloturer(cle); }, // promesse rendue : pas de 2e clôture par double clic
  }, 'Refaire');
  remplirTable($('t-archives'), [
    { titre: 'Mois' }, { titre: 'Recettes', n: 1 }, { titre: 'Achats', n: 1 }, { titre: 'Factures' }, { titre: 'Fichiers' }, { titre: 'Figé le' }, { titre: '' },
  ], mois.map(([cle, f]) => [moisNom(cle), euros(f.recettes.total), euros(f.achats.total), controleCellule(f), fichiers(f), jour(f.le), refaire(cle)]),
  { vide: 'Premier archivage le 1er du mois prochain.' });
  const annees = Object.entries(a.annees || {}).sort(([x], [y]) => y.localeCompare(x));
  $('t-impots').hidden = !annees.length;
  if (annees.length) {
    remplirTable($('t-impots'), [
      { titre: 'Déclaration de revenus' }, { titre: 'Chiffre d\'affaires encaissé', n: 1 }, { titre: 'Où le reporter' }, { titre: 'Fichiers de l\'année' },
    ], annees.map(([an, f]) => [`Revenus ${an}`, euros(f.recettes.total),
      'Liasse fiscale de la société (2065 et 2033), à vérifier', fichiers(f)]));
  }
}

async function cloturer(cle) {
  const b = $('btn-cloturer');
  b.disabled = true;
  $('cloture').hidden = false;
  $('cloture').className = 'muted small';
  $('cloture').textContent = 'Archivage en cours…';
  try {
    const r = await appeler('gestionCloturer', cle ? { mois: cle } : {});
    $('cloture').textContent = !r.mois.length ? 'Rien de nouveau à archiver.'
      : `${r.mois.map(moisNom).join(', ')} archivé${r.mois.length > 1 ? 's' : ''}${r.envoye ? ' et envoyé par e-mail' : ', mais l\'e-mail n\'est pas parti'}.`;
    signalerChangement();
  } catch (e) {
    $('cloture').className = 'error small';
    $('cloture').textContent = messageErreur(e);
  } finally {
    b.disabled = false;
  }
}
$('btn-cloturer').addEventListener('click', () => cloturer());

