// gestion.js, chapitre 17 : Fenêtres et formulaires
import { annoncer, boutonCharge } from '../dialogue.js';
import { appeler, donnees as lireDonnees, signalerChangement, messageErreur } from '../gestion-api.js';
import { $ } from './00-debut.js';
import { pluriel, enCentimes, h } from './01-mise-en-forme.js';
import { envoyerPieces } from './03-pieces-jointes.js';
import { afficherTout } from './06-chargement.js';
import { preparerOfferte } from './10-commandes.js';
import { GROUPES_STOCK } from './11-stock.js';
import {
  materielLu, lierPreparerFormulaires, lierAllerNouveau, lierRemplirNouveau, lierFermerNouveau, lierDateSaisie,
  lierMessage, lierEnregistrer,
} from './liens.js';
import { donnees, fixerDonnees } from './etat.js';

lierPreparerFormulaires(preparerFormulaires);
lierAllerNouveau(allerNouveau);
lierRemplirNouveau(remplirNouveau);
lierFermerNouveau(fermerNouveau);
lierMessage(message);
lierEnregistrer(enregistrer);

// ---------- Fenêtres et formulaires ----------

document.querySelectorAll('dialog .fermer').forEach((b) => b.addEventListener('click', () => b.closest('dialog').close()));
// Clic sur le fond : ferme la fenêtre.
document.querySelectorAll('dialog').forEach((d) => d.addEventListener('click', (e) => { if (e.target === d) d.close(); }));

let formulairesPrets = false;
function preparerFormulaires() {
  if (formulairesPrets) return;
  formulairesPrets = true;
  $('filtre-stock').append(...Object.entries(GROUPES_STOCK).map(([k, [v]]) => h('option', { value: k }, v)),
    ...Object.entries(donnees.etats).map(([k, v]) => h('option', { value: k }, v)));
  $('filtre-sim').append(...Object.entries(donnees.statutsSim).map(([k, v]) => h('option', { value: k }, v)));
  $('f-depense').elements.categorie.append(...Object.entries(donnees.categories)
    .map(([k, v]) => h('option', { value: k, selected: k === 'autre' }, v)));
}

// Ajouts (achat de tablettes, dépense, commande offerte) : le formulaire s'affiche dans sa page
// (#nouveau/…), plus dans une fenêtre par-dessus ; « Retour » ou l'enregistrement ramènent d'où l'on venait.
const NOUVEAUX = {
  achat: { form: 'f-stock', titre: 'Ajouter un achat de tablettes', menu: 'compta' },
  depense: { form: 'f-depense', titre: 'Ajouter une dépense', menu: 'compta' },
  offerte: { form: 'f-offerte', titre: 'Commande offerte', menu: 'commandes' },
};
const CLE_NOUVEAU = { 'd-achat': 'achat', 'd-depense': 'depense', 'd-offerte': 'offerte' };
let retourNouveau = null;
const nouveauOuvert = () => (location.hash.match(/^#nouveau\/(\w+)/) || [])[1] || null;
function allerNouveau(cle) {
  if (!nouveauOuvert()) retourNouveau = location.hash || '#accueil';
  $(NOUVEAUX[cle].form).dataset.pret = '1';
  if (location.hash !== `#nouveau/${cle}`) location.hash = `#nouveau/${cle}`;
  else remplirNouveau(cle);
}
function remplirNouveau(cle) {
  const n = NOUVEAUX[cle];
  if (!n) { location.hash = '#accueil'; return; }
  const f = $(n.form);
  // Données relues pendant la saisie : rien ne bouge.
  if ($('nv-corps').contains(f) && !f.dataset.pret) return;
  // Page ouverte directement (lien, rechargement) : formulaire remis à zéro.
  if (!f.dataset.pret) {
    if (cle === 'offerte') preparerOfferte(); else viderFormulaire(f);
  }
  delete f.dataset.pret;
  $('titre-page').textContent = n.titre;
  document.title = `Papote · ${n.titre}`;
  $('nv-titre').textContent = n.titre;
  $('nv-retour').href = retourNouveau || `#${n.menu}`;
  document.querySelectorAll('.nav a[data-page]').forEach((a) => a.classList.toggle('actif', a.dataset.page === n.menu));
  // Le formulaire d'un autre ajout retourne à sa place cachée.
  for (const x of [...$('nv-corps').children]) if (x !== f) document.getElementById(Object.keys(CLE_NOUVEAU).find((d) => NOUVEAUX[CLE_NOUVEAU[d]].form === x.id)).append(x);
  if (!$('nv-corps').contains(f)) $('nv-corps').append(f);
  (f.querySelector('input:not([type="file"]):not([type="date"]), select') || f).focus();
}
// Page quittée : le formulaire retourne à sa place cachée (la prochaine ouverture repart de zéro).
window.addEventListener('hashchange', () => {
  if (nouveauOuvert()) return;
  for (const x of [...$('nv-corps').children]) document.getElementById(Object.keys(CLE_NOUVEAU).find((d) => NOUVEAUX[CLE_NOUVEAU[d]].form === x.id)).append(x);
});
function fermerNouveau() {
  const cle = nouveauOuvert();
  location.hash = retourNouveau || (cle ? `#${NOUVEAUX[cle].menu}` : '#accueil');
  retourNouveau = null;
}
function viderFormulaire(f) {
  f.reset();
  materielLu.delete(f);
  const aujourdhui = new Date().toLocaleDateString('sv-SE');
  f.querySelectorAll('input[type="date"]').forEach((i) => { i.value = aujourdhui; });
  f.querySelector('.f-msg').hidden = true;
}
function ouvrirFormulaire(id) {
  viderFormulaire($(id).querySelector('form') || $(NOUVEAUX[CLE_NOUVEAU[id]].form));
  allerNouveau(CLE_NOUVEAU[id]);
}
$('btn-achat-2').addEventListener('click', () => $('btn-achat').click());
$('btn-achat').addEventListener('click', () => ouvrirFormulaire('d-achat'));
$('btn-depense').addEventListener('click', () => ouvrirFormulaire('d-depense'));

const dateSaisie = (v) => {
  const [a, m, j] = v.split('-').map(Number);
  return new Date(a, m - 1, j, 12).getTime();
}; lierDateSaisie(dateSaisie);

function message(form, texte, ok) {
  const p = form.querySelector('.f-msg');
  p.textContent = texte;
  p.className = `f-msg small ${ok ? 'muted' : 'error'}`;
  p.hidden = false;
}

// Action d'un formulaire : bouton désactivé pendant l'envoi, message d'erreur lisible, relecture des données.
// Pendant l'envoi : une roue dans le bouton qui valide ; à la fin, « Enregistré ✓ » en bas de l'écran.
async function enregistrer(form, action, annonce = 'Enregistré') {
  const boutons = form.querySelectorAll('button');
  const valider = form.querySelector('button[type="submit"]') || form.querySelector('button.primary');
  boutons.forEach((b) => { b.disabled = true; });
  boutonCharge(valider, true);
  form.querySelector('.f-msg').hidden = true;
  try {
    await action();
    fixerDonnees(await lireDonnees(true));
    afficherTout();
    annoncer(typeof annonce === 'string' && !annonce.endsWith('…') ? annonce : 'Enregistré');
    document.dispatchEvent(new CustomEvent('papote:listes'));
    return true;
  } catch (e) {
    console.error(e);
    message(form, messageErreur(e));
    return false;
  } finally {
    boutons.forEach((b) => { b.disabled = false; });
    boutonCharge(valider, false);
  }
}

$('f-stock').addEventListener('submit', async (e) => {
  e.preventDefault();
  const f = e.target;
  const prix = enCentimes(f.prix.value);
  const tva = enCentimes(f.tva.value);
  if (!prix || Number.isNaN(tva)) return message(f, 'Montant illisible (ex. 89,90).');
  const numeros = f.numeros.value.split('\n').map((n) => n.trim()).filter(Boolean);
  const quantite = Number(f.quantite.value);
  if (numeros.length > quantite) return message(f, `${numeros.length} numéros pour ${pluriel(quantite, 'tablette')}.`);
  const fichiers = [...f.piece.files];
  const ok = await enregistrer(f, async () => {
    const r = await appeler('gestionStock', {
      action: 'ajouter', quantite, modele: f.modele.value, fournisseur: f.fournisseur.value,
      prixAchat: prix, tva, acheteeLe: dateSaisie(f.date.value), numeros, numeroFacture: f.numero.value,
      materiel: materielLu.get(f) || null,
    });
    if (fichiers.length && r.depense) await envoyerPieces('depenses', r.depense, fichiers);
  });
  if (ok) {
    fermerNouveau();
    signalerChangement();
  }
});

$('f-depense').addEventListener('submit', async (e) => {
  e.preventDefault();
  const f = e.target;
  const montant = enCentimes(f.montant.value);
  const tva = enCentimes(f.tva.value);
  if (!montant || Number.isNaN(tva)) return message(f, 'Montant illisible (ex. 12,00).');
  const fichiers = [...f.piece.files];
  const ok = await enregistrer(f, async () => {
    const r = await appeler('gestionDepense', {
      action: 'ajouter', date: dateSaisie(f.date.value), categorie: f.categorie.value,
      fournisseur: f.fournisseur.value, libelle: f.libelle.value, montant, tva,
      numero: f.numero.value, recurrente: f.recurrente.checked, materiel: materielLu.get(f) || null,
    });
    if (fichiers.length) await envoyerPieces('depenses', r.id, fichiers);
  });
  if (ok) {
    fermerNouveau();
    signalerChangement();
  }
});


export { NOUVEAUX, nouveauOuvert, ouvrirFormulaire, message };
