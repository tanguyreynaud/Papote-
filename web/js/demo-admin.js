// Réglages > Personnes, « Démonstration pour Apple et Google » (30/12) : ouvre ou ferme le compte de démonstration des
// examinateurs (functions/compte-demo.js, gestionDemo). Responsable seulement. L'adresse et le code ne sont montrés
// qu'une fois, à l'ouverture : le serveur ne garde pas le code.
import { dialog } from './ui.js';
import { appeler, messageErreur } from './gestion-api.js';
import { demander, prevenir, annoncer } from './dialogue.js';
import { mesDroits } from './droits.js';

const $ = (id) => document.getElementById(id);
const leJour = (ms) => new Date(ms).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }).replace(/^1 /, '1er ');
let ouvert = false;

function montrer(d) {
  ouvert = !!d.ouvert;
  $('demo-etat').textContent = !ouvert ? (d.reste ? 'Pas ouverte : la dernière demande n\'est pas allée au bout. Touchez « Ouvrir », ou « Fermer » pour tout effacer.' : 'Fermée.')
    : `Ouverte depuis le ${leJour(d.le)}. ${d.visiteLe ? `Dernière visite le ${leJour(d.visiteLe)}.` : 'Aucune visite pour le moment.'}`;
  $('demo-adresse').textContent = ouvert ? `Adresse : ${d.email}` : '';
  $('demo-adresse').hidden = !ouvert;
  $('btn-demo-ouvrir').textContent = ouvert ? 'Changer l\'adresse et le code' : 'Ouvrir';
  $('btn-demo-ouvrir').className = ouvert ? 'secondary small-btn' : 'primary small-btn';
  $('btn-demo-ouvrir').hidden = false;
  $('btn-demo-fermer').hidden = !ouvert && !d.reste;
}

export async function chargerDemo() {
  if (!$('carte-demo') || !mesDroits().responsable) return;
  try {
    montrer(await appeler('gestionDemo', { action: 'etat' }));
    $('demo-erreur').hidden = true;
  } catch (e) {
    $('demo-erreur').textContent = messageErreur(e);
    $('demo-erreur').hidden = false;
  }
}

function ligneACopier(nom, valeur) {
  const ligne = document.createElement('div');
  ligne.className = 'demo-ligne';
  const texte = document.createElement('span');
  const titre = document.createElement('span');
  titre.className = 'muted small';
  titre.textContent = nom;
  const v = document.createElement('strong');
  v.textContent = valeur;
  texte.append(titre, v);
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'secondary small-btn';
  b.textContent = 'Copier';
  b.setAttribute('aria-label', `Copier : ${nom}`);
  b.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(valeur); b.textContent = 'Copié'; } catch (e) { getSelection().selectAllChildren(v); }
  });
  ligne.append(texte, b);
  return ligne;
}

async function ouvrir(bouton) {
  if (ouvert && !await demander('Changer l\'adresse et le code ?\n\nCeux donnés à Apple et à Google ne marcheront plus. Il faudra y recopier les nouveaux.', { oui: 'Changer', danger: true })) return;
  bouton.disabled = true;
  try {
    const d = await appeler('gestionDemo', { action: 'ouvrir' });
    montrer(d);
    const corps = document.createElement('div');
    corps.append(ligneACopier('Adresse e-mail', d.email), ligneACopier('Code', d.code));
    await dialog('La démonstration est ouverte\nRecopiez les deux chez Apple et chez Google. Le code ne sera plus affiché ensuite.', [
      { label: 'C\'est noté', value: true, cls: 'primary' },
    ], { corps, cls: 'dialog-admin' });
  } catch (e) {
    prevenir(messageErreur(e));
  } finally {
    bouton.disabled = false;
  }
}

async function fermer(bouton) {
  if (!await demander('Fermer la démonstration ?\n\nApple et Google ne pourront plus se connecter. Tant que l\'appli est dans les magasins, ils peuvent la revérifier à tout moment.', { oui: 'Fermer la démonstration', danger: true })) return;
  bouton.disabled = true;
  try {
    montrer(await appeler('gestionDemo', { action: 'fermer' }));
    annoncer('Démonstration fermée');
  } catch (e) {
    prevenir(messageErreur(e));
  } finally {
    bouton.disabled = false;
  }
}

$('btn-demo-ouvrir')?.addEventListener('click', (e) => ouvrir(e.currentTarget));
$('btn-demo-fermer')?.addEventListener('click', (e) => fermer(e.currentTarget));
