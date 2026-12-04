// gestion.js, chapitre 20 : Recherche
import { $ } from './00-debut.js';
import { euros, jour, h } from './01-mise-en-forme.js';
import { changerPeriode } from './07-periode.js';
import { etatCommande, ETATS_COMMANDE, nomCommande, etatTablette } from './08-calculs.js';
import { ouvrirCommande } from './10-commandes.js';
import { fin4, ouvrirSim } from './12-lignes-sim.js';
import { ouvrirAccessoire } from './13-accessoires.js';
import { ouvrirTablette } from './14-agir-sur-une-tablette-a.js';
import { donnees } from './etat.js';

// ---------- Recherche ----------

const normaliser = (t) => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

// Commande d'une tablette : celle d'aujourd'hui, sinon la dernière de son historique (tablette revenue, commande
// close) : pour un retour, on voit tout de suite à qui elle était.
function derniereCommande(t) {
  const id = t.commande || (t.historique || []).filter((x) => x.commande && x.le).sort((a, b) => b.le - a.le).map((x) => x.commande)[0];
  return (id && donnees.commandes.find((c) => c.id === id)) || null;
}

// Suivis Mondial Relay d'une commande : aller, retour, et ceux des remplacements.
const suivisCommande = (c) => [c.suivi, c.etiquettes?.aller?.suivi, c.etiquettes?.retour?.suivi, c.restitution?.suivi];

function rechercher(q) {
  const n = normaliser(q).trim();
  if (n.length < 2 || !donnees) return [];
  const compact = n.replace(/[\s-]/g, '');
  // Code scanné (étiquette Mondial Relay, code-barres du fabricant) : souvent plus long que le numéro noté,
  // qu'il contient. On l'accepte dans ce sens aussi, seulement pour un numéro noté assez long (8 caractères).
  const trouve = (...champs) => champs.some((c) => {
    const x = normaliser(c);
    if (!x) return false;
    const xc = x.replace(/[\s-]/g, '');
    return x.includes(n) || (compact.length >= 3 && xc.includes(compact)) || (xc.length >= 8 && compact.includes(xc));
  });
  const res = [];
  for (const c of donnees.commandes) {
    const tablettes = donnees.stock.filter((t) => t.commande === c.id).map((t) => t.ref);
    // Numéro dicté avec un autre début (« CMD-RS45 », « commande RS45 ») : la fin du code suffit (30/11).
    const fin = compact.replace(/^(cmd|papo|commande|n°|no)/, '');
    const parLaFin = fin !== compact && fin.length >= 3 && normaliser(c.code).replace(/[\s-]/g, '').endsWith(fin);
    if (parLaFin || trouve(c.code, c.nom, c.email, c.telephone, c.famille, ...suivisCommande(c), c.preparation?.tabletteLue, ...tablettes)) {
      res.push({ texte: nomCommande(c), detail: `Commande · ${ETATS_COMMANDE[etatCommande(c)][0]}`, ouvrir: () => ouvrirCommande(c) });
    }
  }
  for (const t of donnees.stock) {
    if (trouve(t.ref, t.numero, t.serieAndroid, t.modele, t.sim, t.notes)) {
      const c = derniereCommande(t);
      res.push({
        texte: `Tablette ${[t.ref, t.numero || t.serieAndroid || t.modele].filter(Boolean).join(' · ')}`,
        detail: [donnees.etats[etatTablette(t)] || t.etat, c ? `${t.commande ? '' : 'était à '}${nomCommande(c)}` : null].filter(Boolean).join(' · '),
        ouvrir: () => ouvrirTablette(t.id),
      });
    }
  }
  for (const l of donnees.sims) {
    if (trouve(l.numero, l.iccid, l.operateur, l.client, l.note)) {
      const t = l.tablette && donnees.stock.find((x) => x.id === l.tablette);
      res.push({ texte: `Carte SIM ${l.numero || fin4(l.iccid)}`, detail: [donnees.statutsSim[l.statut], t ? `tablette ${t.numero || t.modele || ''}` : null].filter(Boolean).join(' · '), ouvrir: () => ouvrirSim(l.id) });
    }
  }
  for (const a of donnees.accessoires) {
    if (trouve(a.nom)) res.push({ texte: a.nom, detail: `Accessoire · ${a.quantite || 0} en stock`, ouvrir: () => ouvrirAccessoire(a.id) });
  }
  for (const f of donnees.familles) {
    if (trouve(f.nom) && !donnees.commandes.some((c) => c.fid === f.id)) {
      res.push({ texte: f.nom, detail: 'Famille', ouvrir: () => { location.hash = `#clients/familles/${encodeURIComponent(f.id)}`; } });
    }
  }
  for (const d of donnees.depenses) {
    if (trouve(d.fournisseur, d.libelle, d.numero)) {
      res.push({ texte: d.libelle, detail: `Dépense · ${jour(d.date)} · ${euros(d.montant)}`, ouvrir: () => voirDepense(d) });
    }
  }
  return res.slice(0, 12);
}

// Dépense : la comptabilité sur son mois.
function voirDepense(d) {
  const debut = new Date(d.date);
  $('p-choix').value = 'perso';
  $('p-du').value = new Date(debut.getFullYear(), debut.getMonth(), 1).toLocaleDateString('sv-SE');
  $('p-au').value = new Date(debut.getFullYear(), debut.getMonth() + 1, 0).toLocaleDateString('sv-SE');
  location.hash = '#compta/depenses';
  changerPeriode();
}

let resultats = [];
function afficherResultats() {
  resultats = rechercher($('recherche').value);
  const q = $('recherche').value.trim();
  $('resultats').hidden = q.length < 2;
  $('resultats').replaceChildren(...(resultats.length
    ? resultats.map((r) => h('li', {}, h('button', { type: 'button', onclick: () => choisir(r) }, r.texte, h('small', {}, r.detail))))
    : [h('li', { class: 'muted small' }, donnees ? 'Aucun résultat.' : 'Chargement…')]));
}
function choisir(r) {
  $('resultats').hidden = true;
  $('recherche').value = '';
  r.ouvrir();
}
$('recherche').addEventListener('input', afficherResultats);
$('recherche').addEventListener('focus', afficherResultats);
$('recherche').addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && resultats[0]) {
    // Sinon la touche « Entrée » appuie aussi sur le bouton de fermeture de la fiche ouverte.
    e.preventDefault();
    choisir(resultats[0]);
  }
  if (e.key === 'Escape') $('resultats').hidden = true;
});
document.addEventListener('click', (e) => {
  if (!e.target.closest('.recherche')) $('resultats').hidden = true;
});

// Pas de « Scanner » dans la recherche (retiré le 27/11, Tanguy : on tape plus vite qu'on ne vise) ; il reste dans les
// fiches où l'on saisit un long numéro (tablette, lot de tablettes, carte SIM).

