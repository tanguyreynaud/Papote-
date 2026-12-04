// gestion.js, chapitre 13 : Accessoires
import { demander, prevenir, menuPoints, annoncer, patienter, ligneModifiable } from '../dialogue.js';
import { appeler, donnees as lireDonnees, messageErreur } from '../gestion-api.js';
import { $ } from './00-debut.js';
import {
  euros, jour, codeCommande, enCentimes, h, remplirTable, stat, nomEtDetail, badge,
} from './01-mise-en-forme.js';
import { csvMontant, csv } from './02-csv-pour-excel-separateur-virgule.js';
import { afficherTout } from './06-chargement.js';
import { etatCommande, etatTablette } from './08-calculs.js';
import { convertirEuros, saisieEnCours } from './12-lignes-sim.js';
import {
  listeAchats, lienAchat, message, enregistrer, enEuros, lierAccessoiresAPrevoir, lierAfficherAccessoires,
  lierRemplirPageAccessoire, lierBlocAlertes,
} from './liens.js';
import { donnees, fixerDonnees } from './etat.js';

lierAccessoiresAPrevoir(accessoiresAPrevoir);
lierAfficherAccessoires(afficherAccessoires);
lierRemplirPageAccessoire(remplirPageAccessoire);
lierBlocAlertes(blocAlertes);

// ---------- Accessoires ----------

function accessoiresAPrevoir() {
  const aEnvoyer = donnees.commandes.filter((c) => etatCommande(c) === 'a-envoyer');
  return donnees.accessoires.map((a) => {
    const besoin = a.parEnvoi ? aEnvoyer.filter((c) => a.parEnvoi === 'tous' || a.parEnvoi === c.formule).length : 0;
    const manque = Math.max(0, besoin - (a.quantite || 0));
    const bas = !manque && a.seuil != null && (a.quantite || 0) - besoin <= a.seuil;
    return { ...a, besoin, manque, bas };
  });
}

function afficherAccessoires() {
  remplirTable($('t-accessoires'), [
    { titre: 'Accessoire' }, { titre: 'En stock', n: 1 }, { titre: 'Part avec', classe: 'pc' }, { titre: 'À savoir', classe: 'pc' },
  ], accessoiresAPrevoir().sort((a, b) => a.nom.localeCompare(b.nom, 'fr')).map((a) => {
    const alerte = a.manque ? `il en manque ${a.manque} pour les envois` : a.bas ? 'stock bas' : null;
    return {
      onclick: () => ouvrirAccessoire(a.id),
      cellules: [nomEtDetail(a.nom, donnees.envoisAccessoire[a.parEnvoi || ''], alerte ? h('span', { class: 'texte-ko' }, alerte) : null),
        h('strong', {}, String(a.quantite || 0)), donnees.envoisAccessoire[a.parEnvoi || ''] || '',
        alerte ? h('span', { class: 'texte-ko' }, alerte) : h('span', { class: 'muted' }, a.retour ? 'revient avec la tablette' : 'consommé')],
    };
  }), { aucun: ['Aucun accessoire pour l\'instant.', 'Touchez « + Ajouter » pour noter le premier.'] });
}

// Page d'un accessoire : chaque information se modifie avec son crayon ; la livraison reçue et la suppression
// sont dans le ⋮. #accessoire/nouveau : le formulaire de saisie dans la page.
function ouvrirAccessoire(id) {
  location.hash = `#accessoire/${encodeURIComponent(id || 'nouveau')}`;
}
$('btn-accessoire').addEventListener('click', () => ouvrirAccessoire(null));

const entier = (v) => (String(v).trim() === '' ? null : /^-?\d+$/.test(String(v).trim()) ? Number(v) : NaN);

function remplirPageAccessoire(id) {
  const zone = $('dx-corps');
  if (id === 'nouveau') {
    $('titre-page').textContent = 'Nouvel accessoire';
    const f = $('f-accessoire');
    if (zone.contains(f)) return;
    f.reset();
    f.parEnvoi.replaceChildren(...Object.entries(donnees.envoisAccessoire).map(([k, v]) => h('option', { value: k }, v)));
    f.quantite.value = 0;
    f.querySelector('.f-msg').hidden = true;
    zone.replaceChildren(h('div', { class: 'card' }, h('h2', {}, 'Nouvel accessoire'), f));
    f.nom.focus();
    return;
  }
  $('d-accessoire').append($('f-accessoire'));
  const a = accessoiresAPrevoir().find((x) => x.id === id);
  if (!a) {
    zone.replaceChildren(h('div', { class: 'card' }, h('p', {}, 'Accessoire introuvable (supprimé ?).')));
    return;
  }
  if (saisieEnCours(zone)) return;
  document.title = `Papote · ${a.nom}`;
  const changer = (champs, fait) => sauverAccessoire({ action: 'modifier', id: a.id, champs }, fait);
  const modif = (libelle, affiche, champ, opts = {}) => ligneModifiable(libelle, affiche, { ...opts, enregistrer: (v) => changer({ [champ]: v }) });
  const nombre = (v, vide) => {
    const n = entier(v);
    if (Number.isNaN(n) || (n == null && !vide) || n < 0) throw new Error('Un nombre entier, s\'il vous plaît.');
    return n;
  };
  // Livraison reçue : seulement la quantité. La facture arrive par factures@ (ou « Déposer une facture ») et
  // fait la dépense ; le prix unitaire se corrige avec son crayon.
  const livraison = h('form', { class: 'zone-remplacement no-print', hidden: true },
    h('p', {}, h('strong', {}, 'Livraison reçue. '), 'Combien en avez-vous reçu ? La quantité s\'ajoute au stock.'),
    h('div', { class: 'grille' },
      h('label', {}, 'Quantité reçue ', h('input', { name: 'quantite', inputmode: 'numeric', required: true }))),
    h('div', { class: 'boutons' }, h('button', { type: 'submit', class: 'primary small-btn' }, 'Ajouter au stock'),
      h('button', { type: 'button', class: 'secondary small-btn', onclick: () => { livraison.hidden = true; } }, 'Annuler')),
    h('p', { class: 'f-msg small', hidden: true }));
  livraison.addEventListener('submit', async (e) => {
    e.preventDefault();
    const quantite = entier(livraison.quantite.value);
    if (!quantite || quantite < 1 || Number.isNaN(quantite)) return message(livraison, 'Quantité illisible : un nombre entier.');
    await enregistrer(livraison, () => appeler('gestionAccessoire', { action: 'entree', id: a.id, quantite }), `+${quantite} au stock`);
  });
  const menu = menuPoints([
    { libelle: 'Livraison reçue…', faire: () => { livraison.hidden = false; livraison.quantite.focus(); } },
    { libelle: 'Supprimer l\'accessoire', danger: true, faire: async () => {
      if (!await demander(`Supprimer « ${a.nom} » de la liste des accessoires ?`, { oui: 'Supprimer', danger: true })) return;
      if (await sauverAccessoire({ action: 'supprimer', id: a.id }, 'Accessoire supprimé', 'Suppression de l\'accessoire…')) location.hash = '#stock/accessoires';
    } },
  ], `Actions pour ${a.nom}`);
  zone.replaceChildren(
    h('div', { class: 'tete-fiche' }, h('h2', {}, a.nom),
      a.manque ? badge(`il en manque ${a.manque}`, 'ko') : a.bas ? badge('stock bas', 'ko') : null,
      h('span', { class: 'espace' }), h('div', { class: 'tete-actions no-print' }, menu)),
    h('p', { class: 'sous-fiche muted' }, [donnees.envoisAccessoire[a.parEnvoi || ''], a.retour ? 'revient et repart chez le client suivant' : 'consommé à chaque envoi'].filter(Boolean).join(' · ')),
    h('div', { class: 'card' }, h('div', { class: 'tuiles trois' },
      stat(String(a.quantite || 0), 'en stock', a.seuil != null ? `alerte sous ${a.seuil}` : 'pas d\'alerte réglée', a.manque || a.bas ? 'neg' : null),
      stat(String(a.besoin || 0), 'à prévoir pour les envois', a.manque ? `il en manque ${a.manque}` : null, a.manque ? 'neg' : null),
      stat(a.prixAchat != null ? euros(a.prixAchat) : 'pas noté', 'prix unitaire', a.prixAchat != null && a.quantite ? `valeur du stock : ${euros(a.prixAchat * a.quantite)}` : null))),
    livraison,
    h('div', { class: 'deux-colonnes egales' },
      h('div', {}, h('div', { class: 'card' }, h('h2', {}, 'Le stock'),
        h('dl', { class: 'fiche kv' },
      ...modif('En stock', String(a.quantite || 0), 'quantite', { valeur: a.quantite || 0, mode: 'numeric', convertir: (v) => nombre(v) }),
      ...(a.besoin ? [h('dt', {}, 'Pour les envois'), h('dd', {}, `${a.besoin} à prévoir pour les commandes à envoyer`)] : []),
      ...modif('Alerte sous', a.seuil != null ? String(a.seuil) : null, 'seuil', { valeur: a.seuil ?? '', mode: 'numeric', vide: 'pas d\'alerte', convertir: (v) => nombre(v, true) }),
      ...modif('Prix unitaire', a.prixAchat != null ? euros(a.prixAchat) : null, 'prixAchat', { valeur: enEuros(a.prixAchat), mode: 'decimal', suffixe: '€', convertir: convertirEuros }),
      ...modif('Achats', (a.depenses || []).length ? h('span', {}, ...a.depenses.flatMap((x, i) => [i ? ', ' : null, lienAchat(x)])) : badge('aucun achat lié', 'neutre'),
        'depenses', { valeur: '', liste: listeAchats(false), titreListe: 'Choisir l\'achat à ajouter', convertir: (v) => (v ? [...(a.depenses || []), v] : (a.depenses || [])) }),
        ))),
      h('div', {}, h('div', { class: 'card' }, h('h2', {}, 'L\'accessoire'),
        h('dl', { class: 'fiche kv' },
      ...modif('Nom', a.nom, 'nom', { valeur: a.nom }),
      ...modif('Part avec', donnees.envoisAccessoire[a.parEnvoi || ''], 'parEnvoi', { valeur: a.parEnvoi || '', options: Object.entries(donnees.envoisAccessoire) }),
      ...modif('Au retour', a.retour ? 'Revient et repart chez le client suivant' : 'Consommé à chaque envoi', 'retour', {
        valeur: a.retour ? 'oui' : '', options: [['oui', 'Revient et repart chez le client suivant'], ['', 'Consommé à chaque envoi']], convertir: (v) => v === 'oui' }),
      ...modif('Note', a.note || null, 'note', { valeur: a.note || '', long: true, vide: 'aucune' }),
        )))));
}

async function sauverAccessoire(donneesAppel, fait = 'Enregistré', attente) {
  const travail = async () => {
    await appeler('gestionAccessoire', donneesAppel);
    fixerDonnees(await lireDonnees(true));
  };
  try {
    await (attente ? patienter(attente, travail) : travail());
    afficherTout();
    annoncer(fait);
    return true;
  } catch (e) {
    prevenir(messageErreur(e));
    return false;
  }
}

$('dx-annuler').addEventListener('click', () => { location.hash = '#stock/accessoires'; });

$('f-accessoire').addEventListener('submit', async (e) => {
  e.preventDefault();
  const f = e.target;
  const quantite = entier(f.quantite.value);
  const seuil = entier(f.seuil.value);
  const prixAchat = enCentimes(f.prixAchat.value);
  if (quantite == null || Number.isNaN(quantite) || Number.isNaN(seuil)) return message(f, 'Quantité illisible : un nombre entier.');
  if (Number.isNaN(prixAchat)) return message(f, 'Prix illisible (ex. 9,90).');
  const champs = { nom: f.nom.value, parEnvoi: f.parEnvoi.value, quantite, seuil, prixAchat, retour: f.retour.checked, note: f.note.value };
  let nouveau = null;
  const ok = await enregistrer(f, async () => {
    nouveau = await appeler('gestionAccessoire', { action: 'ajouter', champs });
  }, 'Accessoire ajouté');
  if (ok) {
    $('d-accessoire').append(f);
    location.hash = nouveau && nouveau.id ? `#accessoire/${encodeURIComponent(nouveau.id)}` : '#stock/accessoires';
  }
});

$('x-stock').addEventListener('click', () => {
  const parId = new Map(donnees.commandes.map((c) => [c.id, c]));
  csv('stock', ['N° de série', 'Modèle', 'Fournisseur', 'État', 'Commande', 'Client', 'SIM', 'Prix d\'achat', 'Achetée le', 'Notes'],
    donnees.stock.map((t) => {
      const c = parId.get(t.commande);
      return [t.numero, t.modele, t.fournisseur, donnees.etats[etatTablette(t)] || t.etat, c ? codeCommande(c.code) : '',
        c ? c.nom || c.email : '', t.sim, csvMontant(t.prixAchat), jour(t.acheteeLe), t.notes];
    }), false);
});

// Batterie relevée par la tablette (en direct si elle est jumelée, sinon le dernier relevé gardé).
const SANTES = { bonne: 'bonne', surchauffe: 'surchauffe', morte: 'morte', surtension: 'surtension', froide: 'trop froide', panne: 'en panne', inconnue: 'inconnue' };
const ilYA = (le) => {
  const min = Math.round((Date.now() - le) / 60000);
  return min < 2 ? "à l'instant" : min < 60 ? `il y a ${min} min` : min < 48 * 60 ? `il y a ${Math.round(min / 60)} h` : `le ${jour(le)}`;
};
function afficherBatterie(t) {
  const b = t.batterie;
  const zone = $('dt-batterie');
  // Le niveau et l'heure sont déjà dans « Derniers relevés » : cette carte ne sert que s'il y a plus à dire.
  zone.hidden = !b || !(b.sante || b.cycles != null || b.temperature != null || t.usure || (b.fuseau && b.fuseau !== 'Europe/Paris'));
  if (zone.hidden) return;
  const infos = [
    b.niveau != null ? `${b.niveau} %${b.enCharge ? ', en charge' : ''}` : null,
    b.sante ? `santé ${SANTES[b.sante] || b.sante}` : null,
    b.temperature != null ? `${String(Math.round(b.temperature * 10) / 10).replace('.', ',')} °C` : null,
    b.cycles != null ? `${b.cycles} cycles` : null,
  ].filter(Boolean).join(' · ');
  const vues = [b.le ? `relevé ${ilYA(b.le)}` : null, b.enLigneLe ? `en ligne ${ilYA(b.enLigneLe)}` : null,
    b.vueLe ? `Mamie vue ${ilYA(b.vueLe)}` : null].filter(Boolean).join(' · ');
  // Fuseau horaire relevé par la tablette : tout sauf Europe/Paris décale la veille et les rappels.
  const fuseau = b.fuseau ? h('p', { class: 'small' }, h('strong', {}, 'Fuseau horaire '), b.fuseau, ' ',
    b.fuseau === 'Europe/Paris' ? null : badge('pas Europe/Paris : veille et rappels décalés', 'ko')) : null;
  zone.replaceChildren(...[
    h('p', { class: 'small' }, h('strong', {}, 'Batterie '), infos || 'pas encore de relevé', t.usure ? ' ' : null, t.usure ? badge(t.usure, 'ko') : null),
    vues ? h('p', { class: 'small muted' }, vues) : null,
    fuseau,
  ].filter(Boolean));
}

// Alertes envoyées aux proches (journal du serveur, 90 derniers jours) : un chiffre par sorte d'alerte, qui ouvre
// la liste datée (Tanguy, 27/10 : « compter chaque alerte pour analyser »). Sur l'accueil (toutes) et sur la page
// de chaque tablette (les siennes).
function blocAlertes(zone, liste, { titre, avecTablette }) {
  zone.hidden = !donnees.genresAlerte;
  if (zone.hidden) return;
  const jours = donnees.alertesJours || 90;
  const genres = donnees.genresAlerte;
  const parGenre = new Map();
  for (const a of liste) parGenre.set(a.genre, [...(parGenre.get(a.genre) || []), a]);
  const detail = h('ul', { class: 'alertes-liste small', hidden: true });
  let ouvert = null;
  const montrer = (genre) => {
    ouvert = ouvert === genre ? null : genre;
    detail.hidden = !ouvert;
    zone.querySelectorAll('[data-genre]').forEach((s) => { s.classList.toggle('actif', s.dataset.genre === ouvert); s.setAttribute('aria-pressed', String(s.dataset.genre === ouvert)); });
    if (!ouvert) return;
    detail.replaceChildren(...(ouvert === '*' ? liste : parGenre.get(ouvert)).map((a) => {
      const morceaux = [
        ouvert === '*' ? genres[a.genre] || a.genre : null,
        avecTablette && a.fiche ? h('a', { href: `#tablette/${encodeURIComponent(a.fiche)}` }, a.fiche) : null,
        avecTablette ? a.famille : null,
        a.telephones != null ? h('span', { class: 'muted' }, `${a.telephones} téléphone${a.telephones > 1 ? 's' : ''} prévenu${a.telephones > 1 ? 's' : ''}`) : null,
      ].filter(Boolean);
      return h('li', {},
        h('span', { class: 'quand' }, a.le ? new Date(a.le).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' }) : '?'),
        ...morceaux.flatMap((m, i) => [i ? ' · ' : ' ', m]));
    }));
  };
  // Une ligne par sorte (« Tablette débranchée · 1 ») : touchée, elle déplie la liste datée en dessous.
  const chiffre = (genre, n, texte) => h('button', { type: 'button', class: 'ligne-kv', 'data-genre': genre, 'aria-pressed': 'false', onclick: () => montrer(genre) },
    h('span', {}, texte === 'en tout' ? 'En tout' : String(texte).replace(/^./, (x) => x.toUpperCase())), h('span', { class: 'n' }, String(n)));
  zone.replaceChildren(
    h('div', { class: 'carte-tete' }, h('h2', {}, titre), h('span', { class: 'muted small' }, `${jours} jours`)),
    liste.length
      ? h('div', { class: 'lignes-kv', role: 'group' },
        ...[...parGenre.entries()].sort((x, y) => y[1].length - x[1].length).map(([g, l]) => chiffre(g, l.length, genres[g] || g)),
        chiffre('*', liste.length, 'en tout'))
      : h('p', { class: 'muted small' }, 'Aucune alerte.'),
    detail,
  );
}

// Garde-fous de la tablette (functions/gestion.js, gardeFous) : chaque fois qu'elle s'est remise d'aplomb toute
// seule (écran bloqué, page rechargée, appli relancée, tablette redémarrée), lu dans son journal. Un chiffre par
// sorte, qui ouvre la liste datée (Tanguy, 29/10).
function blocGardeFous(zone, t) {
  const genres = donnees.genresGardeFou;
  zone.hidden = !genres || !t.tabletUid;
  if (zone.hidden) return;
  const liste = t.gardeFous || [];
  const parGenre = new Map();
  for (const g of liste) parGenre.set(g.genre, [...(parGenre.get(g.genre) || []), g]);
  const detail = h('ul', { class: 'alertes-liste small', hidden: true });
  let ouvert = null;
  const montrer = (genre) => {
    ouvert = ouvert === genre ? null : genre;
    detail.hidden = !ouvert;
    zone.querySelectorAll('[data-genre]').forEach((s) => { s.classList.toggle('actif', s.dataset.genre === ouvert); s.setAttribute('aria-pressed', String(s.dataset.genre === ouvert)); });
    if (!ouvert) return;
    detail.replaceChildren(...(ouvert === '*' ? liste : parGenre.get(ouvert)).map((g) => h('li', {},
      h('span', { class: 'quand' }, new Date(g.le).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })), ' ',
      ouvert === '*' ? `${genres[g.genre] || g.genre} · ` : '', h('span', { class: 'muted' }, g.texte))));
  };
  // Une pastille par sorte (« Tablette débranchée 1 ») : touchée, elle déplie la liste datée en dessous.
  const chiffre = (genre, n, texte) => h('button', { type: 'button', 'data-genre': genre, 'aria-pressed': 'false', onclick: () => montrer(genre) },
    texte === 'en tout' ? 'En tout' : String(texte).replace(/^./, (x) => x.toUpperCase()), h('span', { class: 'n' }, String(n)));
  zone.replaceChildren(
    h('h2', {}, 'Garde-fous de la tablette'),
    liste.length
      ? h('div', { class: 'filtres', role: 'group' }, chiffre('*', liste.length, 'en tout'),
        ...Object.keys(genres).filter((g) => parGenre.has(g)).map((g) => chiffre(g, parGenre.get(g).length, genres[g])))
      : h('p', { class: 'muted small' }, 'Aucun dans son journal.'),
    h('p', { class: 'muted small' }, 'Comptés dans le journal de la tablette (ses 200 dernières lignes).'),
    detail,
  );
}


export { ouvrirAccessoire, ilYA, afficherBatterie, blocAlertes, blocGardeFous };
