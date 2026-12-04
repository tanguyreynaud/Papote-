// gestion.js, chapitre 33 : Réception d'accessoires (routeurs 4G…), pas à pas
import { appeler, signalerChangement } from '../gestion-api.js';
import { ouvrirParcours } from '../parcours.js';
import { $ } from './00-debut.js';
import { enCentimes, h } from './01-mise-en-forme.js';
import { donnees } from './etat.js';

// ---------- Réception d'accessoires (routeurs 4G…), pas à pas ----------

const estRouteur = (a) => /routeur|4g|modem|cl[ée]/i.test((a && a.nom) || '');

function etapesReceptionAccessoire() {
  const acc = (e) => donnees.accessoires.find((a) => a.id === e.id);
  return [
    {
      cle: 'choix',
      titre: 'Ce qui est arrivé',
      contenu(zone, e, maj) {
        const liste = donnees.accessoires.slice().sort((a, b) => estRouteur(b) - estRouteur(a) || a.nom.localeCompare(b.nom, 'fr'));
        if (!liste.length) {
          zone.append(h('p', { class: 'error small' }, 'Aucun accessoire : créez-le d\'abord (Ajouter un accessoire).'));
          return;
        }
        e.id = e.id || liste[0].id;
        const form = h('form', { class: 'grille', onsubmit: (ev) => ev.preventDefault() },
          h('label', {}, 'Accessoire ', h('select', { name: 'acc' }, ...liste.map((a) => h('option', { value: a.id, selected: a.id === e.id }, a.nom)))),
          h('label', {}, 'Quantité reçue ', h('input', { name: 'quantite', inputmode: 'numeric', value: e.quantite || '' })),
          h('label', {}, 'Montant payé (€) ', h('input', { name: 'montant', inputmode: 'decimal', placeholder: 'facultatif', value: e.montant || '' })),
          h('label', {}, 'Vendeur ', h('input', { name: 'fournisseur', placeholder: 'facultatif', value: e.fournisseur || '' })));
        const lire = () => {
          e.id = form.acc.value;
          e.quantite = form.quantite.value.trim();
          e.montant = form.montant.value.trim();
          e.fournisseur = form.fournisseur.value.trim();
          maj();
        };
        form.addEventListener('input', lire);
        form.addEventListener('change', lire);
        zone.append(form);
      },
      pret: (e) => !!acc(e) && /^\d+$/.test(e.quantite || '') && Number(e.quantite) > 0,
      valider(e) { e.bons = String(e.quantite); },
    },
    {
      cle: 'test',
      titre: 'Tester',
      texte: (e) => (estRouteur(acc(e)) ? 'Testez chaque routeur, un par un :' : 'Vérifiez chaque article :'),
      cases: (e) => (estRouteur(acc(e)) ? [
        'Carte SIM de test glissée dans le routeur',
        'Routeur branché sur une prise USB : le voyant s\'allume',
        'Après une minute, son Wi-Fi apparaît sur le téléphone (nom et mot de passe sous le capot)',
        'Téléphone connecté à ce Wi-Fi : une page internet s\'ouvre',
        'Carte SIM de test retirée',
      ] : ['Complet et en bon état']),
      apres: true,
      contenu(zone, e, maj) {
        const bons = h('input', { inputmode: 'numeric', value: e.bons || e.quantite, 'aria-label': 'Combien fonctionnent' });
        bons.addEventListener('input', () => { e.bons = bons.value.trim(); maj(); });
        zone.append(h('label', { class: 'pc-champ' }, `Combien fonctionnent, sur ${e.quantite} ?`, bons));
      },
      pret: (e) => /^\d+$/.test(e.bons || '') && Number(e.bons) <= Number(e.quantite),
    },
    {
      cle: 'stock',
      titre: 'Ranger',
      texte: (e) => {
        const ko = Number(e.quantite) - Number(e.bons);
        return `${e.bons} ${acc(e) ? acc(e).nom : ''} ajouté${Number(e.bons) > 1 ? 's' : ''} au stock.${ko ? ` Mettez de côté ${ko === 1 ? 'celui qui ne marche pas' : `les ${ko} qui ne marchent pas`} : à renvoyer au vendeur.` : ''}`;
      },
      cases: ['Rangés avec le stock'],
      bouton: 'Ajouter au stock',
      async valider(e) {
        if (Number(e.bons) > 0) {
          await appeler('gestionAccessoire', {
            action: 'entree', id: e.id, quantite: Number(e.bons), montant: enCentimes(e.montant) || null, fournisseur: e.fournisseur || null,
          });
        }
      },
    },
  ];
}

$('btn-recevoir-accessoire').addEventListener('click', async () => {
  if (!donnees) return;
  await ouvrirParcours({ titre: 'Recevoir une livraison', etapes: etapesReceptionAccessoire(), etat: { etape: 0, faits: {} } });
  signalerChangement();
});

// « ← Retour » : revient à la page d'avant, comme le bouton retour du téléphone. Sans page d'avant
// dans l'admin (lien ouvert directement), il mène à la liste parente (son lien ou son bouton).
const pilePages = [location.hash];
window.addEventListener('hashchange', () => {
  if (pilePages.length > 1 && pilePages[pilePages.length - 2] === location.hash) pilePages.pop();
  else pilePages.push(location.hash);
});
document.addEventListener('click', (e) => {
  const r = e.target.closest('.retour');
  if (!r || pilePages.length < 2) return;
  e.preventDefault();
  e.stopImmediatePropagation();
  history.back();
}, true);

