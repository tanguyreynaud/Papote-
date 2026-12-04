// gestion.js, chapitre 11 : Stock
import { $ } from './00-debut.js';
import {
  euros, pluriel, codeCommande, h, remplirTable, filtresPastilles, nomEtDetail, badge,
} from './01-mise-en-forme.js';
import {
  etatCommande, etatTablette, classeEtat, DISPONIBLES, dansUneFamille, nomFamille, tabletteLibre, alerteJumelage,
  tablettesPretes, badgesInstallation,
} from './08-calculs.js';
import { ouvrirTablette, lierAfficherStock } from './liens.js';
import { donnees } from './etat.js';

lierAfficherStock(afficherStock);

// ---------- Stock ----------

// Regroupements du filtre de la liste des tablettes (les chiffres du haut) : [libellé, états, condition].
const GROUPES_STOCK = {
  // Ni dans une famille, ni d'essai, ni hors critères pas gardée (installation par QR) : pas libre pour un client.
  'g:disponibles': ['En stock, libres', DISPONIBLES, (t) => !t.commande && !t.fid && t.essai !== true && !t.horsCriteres],
  'g:reservees': ['Réservées pour un envoi', DISPONIBLES, (t) => !!t.commande],
  'g:famille': ['Dans une famille, pas à vendre', DISPONIBLES, dansUneFamille],
  'g:chez': ['Chez les clients', ['envoyee', 'chez-client', 'en-retour']],
  'g:verifier': ['À vérifier ou réparer', ['revenue', 'a-reparer']],
  'g:sorties': ['Perdues ou hors service', ['perdue', 'hors-service']],
};
const dansGroupe = (g, t) => g[1].includes(t.affiche) && (!g[2] || g[2](t));

function afficherStock() {
  const stock = donnees.stock.map((t) => ({ ...t, affiche: etatTablette(t) }));
  const compte = (etats) => stock.filter((t) => etats.includes(t.affiche)).length;
  const aEnvoyer = donnees.commandes.filter((c) => etatCommande(c) === 'a-envoyer').length;
  const dispo = tablettesPretes().length;
  const nGroupe = (cle) => stock.filter((t) => dansGroupe(GROUPES_STOCK[cle], t)).length;
  const filtre = $('filtre-stock').value;
  // Filtres en pastilles : chacun montre ses tablettes, avec leur nombre.
  filtresPastilles($('filtres-stock'), [
    { valeur: '', libelle: 'Toutes', n: stock.length },
    { valeur: 'g:disponibles', libelle: 'Libres', n: nGroupe('g:disponibles') },
    { valeur: 'g:reservees', libelle: 'Réservées', n: nGroupe('g:reservees') },
    { valeur: 'g:chez', libelle: 'Chez les clients', n: nGroupe('g:chez') },
    { valeur: 'g:verifier', libelle: 'À vérifier', n: nGroupe('g:verifier') },
    { valeur: 'commandee', libelle: 'Commandées', n: compte(['commandee']) },
    { valeur: 'g:famille', libelle: 'Dans une famille', n: nGroupe('g:famille') },
    { valeur: 'g:sorties', libelle: 'Perdues ou HS', n: nGroupe('g:sorties') },
  ], filtre, (v) => { $('filtre-stock').value = v; afficherStock(); });
  const valeurChez = stock.filter((t) => dansGroupe(GROUPES_STOCK['g:chez'], t)).reduce((x, t) => x + (t.prixAchat || 0), 0);
  const valeurLibres = stock.filter((t) => dansGroupe(GROUPES_STOCK['g:disponibles'], t)).reduce((x, t) => x + (t.prixAchat || 0), 0);
  $('kpi-stock-suite').textContent = !stock.length ? '' : [
    valeurLibres ? `Tablettes libres : ${euros(valeurLibres)}` : null,
    valeurChez ? `tablettes chez les clients : ${euros(valeurChez)}` : null,
    donnees.aVendre == null ? null : donnees.aVendre
      ? `le site peut encore en vendre ${donnees.aVendre}`
      : 'le site n\'a plus rien à vendre (il propose « Être prévenu »)',
  ].filter(Boolean).join(' · ').replace(/^./, (c) => c.toUpperCase());
  const manque = aEnvoyer - dispo;
  $('alerte-stock').hidden = manque <= 0;
  $('alerte-stock').textContent = manque > 0
    ? `Il manque ${pluriel(manque, 'tablette')} pour envoyer toutes les commandes.` : '';

  const parId = new Map(donnees.commandes.map((c) => [c.id, c]));
  $('x-stock').parentElement.hidden = !stock.length;
  // Une ligne par tablette : son nom, son état, le client, la carte SIM, une seule chose à savoir. Le reste est
  // dans sa page (achat, pièces, prix, date).
  remplirTable($('t-stock'), [
    { titre: 'Tablette' }, { titre: 'État' }, { titre: 'Client', classe: 'pc' }, { titre: 'SIM', classe: 'pc' },
    { titre: 'À savoir', classe: 'pc' },
  ], stock.filter((t) => !filtre || (GROUPES_STOCK[filtre] ? dansGroupe(GROUPES_STOCK[filtre], t) : t.affiche === filtre))
    .sort((a, b) => String(a.ref || '~').localeCompare(String(b.ref || '~'), 'fr', { numeric: true }))
    .map((t) => {
      const c = parId.get(t.commande);
      const client = c ? c.nom || c.email || codeCommande(c.code) : DISPONIBLES.includes(t.etat) && dansUneFamille(t) ? nomFamille(t.fid) : '';
      const alertes = [alerteJumelage(t), t.usure, ...badgesInstallation(t).filter((b) => b.classList.contains('ko')).map((b) => b.textContent)].filter(Boolean);
      const aSavoir = alertes.length ? h('span', { class: 'texte-ko' }, alertes.join(' · '))
        : t.essai === true ? h('span', { class: 'muted' }, 'tablette d\'essai')
          : DISPONIBLES.includes(t.etat) && dansUneFamille(t) ? h('span', { class: 'muted' }, 'pas à vendre')
          : tabletteLibre(t) && t.enVente === false ? h('span', { class: 'muted' }, 'pas en vente')
          : t.modele && !/tab 60 pro/i.test(t.modele) ? h('span', { class: 'muted' }, t.modele) : '';
      return {
        onclick: () => ouvrirTablette(t.id),
        cellules: [
          nomEtDetail(t.ref || t.numero || t.serieAndroid || 'Tablette', client || (t.ref ? t.numero : null), alertes.length ? h('span', { class: 'texte-ko' }, alertes[0]) : null),
          badge(donnees.etats[t.affiche] || t.affiche, classeEtat(t.affiche)),
          client || h('span', { class: 'muted' }, '—'),
          t.sim || h('span', { class: 'muted' }, '—'),
          aSavoir,
        ],
      };
    }), { vide: 'Aucune tablette ici.', aucun: stock.length ? null : ['Aucune tablette pour l\'instant.', 'Touchez « + Ajouter » pour noter la première.'] });
}
$('filtre-stock').addEventListener('change', afficherStock);


export { GROUPES_STOCK };
