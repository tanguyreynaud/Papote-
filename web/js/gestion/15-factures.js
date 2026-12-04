// gestion.js, chapitre 15 : Factures
import { $ } from './00-debut.js';
import {
  euros, jour, pluriel, h, remplirTable, stat, filtresPastilles, nomEtDetail, badge,
} from './01-mise-en-forme.js';
import { csvMontant, csv } from './02-csv-pour-excel-separateur-virgule.js';
import { STATUTS_FACTURE, ouvrirCommande } from './10-commandes.js';
import { lierAfficherFactures } from './liens.js';
import { donnees, stripe } from './etat.js';

lierAfficherFactures(afficherFactures);

// ---------- Factures ----------

function afficherFactures() {
  const toutes = stripe.factures.slice().sort((a, b) => b.le - a.le);
  const filtre = $('filtre-factures').value;
  const liste = toutes.filter((f) => !filtre || f.statut === filtre);
  const somme = (l, k) => l.reduce((s, f) => s + (f[k] || 0), 0);
  const ouvertes = toutes.filter((f) => f.statut === 'open');
  const nb = (st) => toutes.filter((f) => f.statut === st).length;
  filtresPastilles($('filtres-factures'), [
    { valeur: '', libelle: 'Toutes', n: toutes.length },
    { valeur: 'open', libelle: 'À payer', n: nb('open') },
    { valeur: 'paid', libelle: 'Payées', n: nb('paid') },
    { valeur: 'uncollectible', libelle: 'Irrécouvrables', n: nb('uncollectible') },
    { valeur: 'void', libelle: 'Annulées', n: nb('void') },
  ], filtre, (v) => { $('filtre-factures').value = v; afficherFactures(); });
  // Les chiffres en une ligne sous la liste (au lieu de trois grosses cases).
  const emises = toutes.filter((f) => f.statut !== 'draft' && f.statut !== 'void').length;
  $('kpi-factures').replaceChildren(
    stat(String(emises), `facture${emises > 1 ? 's' : ''} émise${emises > 1 ? 's' : ''}`),
    stat(euros(somme(toutes.filter((f) => f.statut === 'paid'), 'total')), 'payés'),
    stat(ouvertes.length ? euros(somme(ouvertes, 'du')) : '0,00 €', 'à encaisser', ouvertes.length ? pluriel(ouvertes.length, 'facture') : 'rien en attente'),
  );
  const parAbonnement = new Map(donnees ? donnees.commandes.map((c) => [c.id, c]) : []);
  remplirTable($('t-factures'), [
    { titre: 'Client' }, { titre: 'Statut' }, { titre: 'N°', classe: 'pc' }, { titre: 'Date', classe: 'pc' },
    { titre: 'TTC', n: 1 }, { titre: 'PDF', classe: 'pc' },
  ], liste.map((f) => {
    const [texte, classe] = STATUTS_FACTURE[f.statut] || [f.statut, ''];
    const c = parAbonnement.get(f.abonnement);
    return {
      onclick: c ? () => ouvrirCommande(c) : null,
      cellules: [nomEtDetail(f.client || f.email || '—', f.numero, jour(f.le), euros(f.total)), badge(texte, classe),
        f.numero || '—', jour(f.le), euros(f.total),
        f.lienPdf ? h('a', { href: f.lienPdf, target: '_blank', rel: 'noopener', onclick: (e) => e.stopPropagation() }, 'PDF') : ''],
    };
  }), {
    total: liste.length ? ['Total', '', '', '', euros(somme(liste, 'total')), ''] : null,
    vide: 'Aucune facture.',
  });
}
$('filtre-factures').addEventListener('change', afficherFactures);

function exporterFactures() {
  csv('factures', ['N°', 'Date', 'Client', 'E-mail', 'Détail', 'HT', 'TVA', 'TTC', 'Payé', 'Reste dû', 'Statut', 'Lien PDF'],
    stripe.factures.slice().sort((a, b) => a.le - b.le).map((f) => [f.numero, jour(f.le), f.client, f.email, f.lignes,
      csvMontant(f.ht), csvMontant(f.tva), csvMontant(f.total), csvMontant(f.paye), csvMontant(f.du),
      (STATUTS_FACTURE[f.statut] || [f.statut])[0], f.lienPdf]));
}
$('x-factures').addEventListener('click', exporterFactures);


export { exporterFactures };
