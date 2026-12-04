// gestion.js, chapitre 28 : Factures reçues par e-mail
import { boutonCharge } from '../dialogue.js';
import { appeler, donnees as lireDonnees, messageErreur } from '../gestion-api.js';
import { $ } from './00-debut.js';
import { pluriel, h } from './01-mise-en-forme.js';
import { afficherTout } from './06-chargement.js';
import { lierAfficherCourrier } from './liens.js';
import { donnees, fixerDonnees } from './etat.js';

lierAfficherCourrier(afficherCourrier);

// ---------- Factures reçues par e-mail ----------

function afficherCourrier() {
  const c = donnees && donnees.courrier;
  if (!c) {
    $('courrier').replaceChildren('Pas encore relevée.');
    return;
  }
  const quand = new Date(c.le).toLocaleString('fr-FR', { dateStyle: 'long', timeStyle: 'short' });
  $('courrier').replaceChildren(
    h('strong', {}, `Dernier relevé le ${quand}.`), h('br'),
    `${c.rangees.length ? `${pluriel(c.rangees.length, 'facture')} rangée${c.rangees.length > 1 ? 's' : ''} (${c.rangees.join(' ; ')})` : 'Aucune nouvelle facture'}`,
    c.recus != null ? ` (boîte ${c.boite || ''} : ${pluriel(c.recus, 'e-mail')} reçu${c.recus > 1 ? 's' : ''} ces 4 jours, dont ${c.pourFactures || 0} adressé${c.pourFactures > 1 ? 's' : ''} à factures@).` : '.',
    ...c.ignorees.map((x) => h('span', {}, h('br'), `Ignoré : ${x}`)),
    ...c.erreurs.map((x) => h('span', { class: 'error' }, h('br'), x)),
    ...(c.precedent ? [h('br'), `Dernier e-mail traité le ${new Date(c.precedent.le).toLocaleString('fr-FR', { dateStyle: 'long', timeStyle: 'short' })} : `,
      c.precedent.rangees.length ? `rangé (${c.precedent.rangees.join(' ; ')})` : 'rien de rangé',
      ...c.precedent.ignorees.map((x) => h('span', {}, h('br'), `Ignoré : ${x}`)),
      ...c.precedent.erreurs.map((x) => h('span', { class: 'error' }, h('br'), x))] : []),
  );
}

// « Relever maintenant » (remis le 19/11, Tanguy) : relève factures@ tout de suite (gestionCourrierMaintenant), puis
// relit les données pour mettre à jour le détail ci-dessus et « À faire ». Un seul relevé à la fois (double appui).
let releveEnCours = false;
$('btn-courrier').addEventListener('click', async () => {
  if (releveEnCours) return;
  releveEnCours = true;
  const b = $('btn-courrier');
  const etat = $('courrier-etat');
  b.disabled = true;
  boutonCharge(b, true);
  etat.className = 'small muted';
  etat.textContent = 'Relevé en cours…';
  try {
    const r = await appeler('gestionCourrierMaintenant');
    fixerDonnees(await lireDonnees(true));
    afficherTout();
    const n = (r && r.erreurs && r.erreurs.length) || 0;
    etat.className = n ? 'small error' : 'small muted';
    etat.textContent = n ? `Relevé fait, ${pluriel(n, 'problème')} : détail ci-dessus.` : 'Relevé fait.';
  } catch (e) {
    etat.className = 'small error';
    etat.textContent = `Relevé impossible : ${messageErreur(e)}`;
  } finally {
    releveEnCours = false;
    boutonCharge(b, false);
    b.disabled = false;
  }
});

