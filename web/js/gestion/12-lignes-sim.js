// gestion.js, chapitre 12 : Lignes SIM
import {
  demander, saisir, prevenir, menuPoints, annoncer, boutonCharge, patienter, ligneModifiable,
} from '../dialogue.js';
import { appeler, donnees as lireDonnees, messageErreur } from '../gestion-api.js';
import { simVue, reseauMobile, go as enGo, BLOCAGES_SIM, CASE_HORS_FORFAIT, horsForfaitBloque } from '../sim.js';
import { $ } from './00-debut.js';
import {
  euros, jour, pluriel, codeCommande, enCentimes, h, remplirTable, stat, filtresPastilles, nomEtDetail, badge,
} from './01-mise-en-forme.js';
import { afficherTout } from './06-chargement.js';
import { etatTablette } from './08-calculs.js';
import {
  ouvrirTablette, listeAchats, lienAchat, dateSaisie, message, enregistrer, enEuros, lierLignesSim, lierAlertesSim,
  lierFin4, lierAfficherSim, lierOuvrirSim, lierRemplirPageSim,
} from './liens.js';
import { donnees, fixerDonnees } from './etat.js';

lierLignesSim(lignesSim);
lierAlertesSim(alertesSim);
lierAfficherSim(afficherSim);
lierOuvrirSim(ouvrirSim);
lierRemplirPageSim(remplirPageSim);

// ---------- Lignes SIM ----------

const ETATS_SANS_CLIENT = ['commandee', 'en-stock', 'revenue', 'a-reparer', 'perdue', 'hors-service'];
const coutSim = (t) => (t.simCout != null ? t.simCout : donnees.reglages.forfaitSim);

// Même règle que simAResilier (functions/gestion.js) : ligne active (payée), tablette sans client depuis 30 jours.
// Une carte pas encore activée ne coûte rien : pas d'alerte.
function lignesSim() {
  if (!donnees) return [];
  const parId = new Map(donnees.commandes.map((c) => [c.id, c]));
  const lignes = new Map(donnees.sims.map((l) => [l.id, l]));
  return donnees.stock.filter((t) => t.sim).map((t) => {
    const c = parId.get(t.commande);
    const ligne = lignes.get(t.simId);
    const finie = c && ((c.restitution && ['rendue', 'facturee'].includes(c.restitution.statut))
      || ['resilie', 'canceled'].includes(c.abonnement));
    const depuis = Math.max(0, ...(t.historique || []).map((x) => x.le || 0));
    const aResilier = (!ligne || ligne.statut === 'active') && (ETATS_SANS_CLIENT.includes(t.etat) || !!finie)
      && (!depuis || Date.now() - depuis > 30 * 864e5);
    return { t, c, aResilier };
  });
}

// Registre des cartes SIM : mêmes règles qu'alertesSim et coutLigne (functions/gestion.js).
const JOUR_MS = 864e5;
function coutLigne(l) {
  if (l.finPromo && l.finPromo < Date.now() && l.prixApres != null) return l.prixApres;
  return l.prix != null ? l.prix : null;
}
function alertesSim(l) {
  if (l.statut === 'resiliee') return [];
  const liste = [];
  const jours = (t) => Math.ceil((t - Date.now()) / JOUR_MS);
  if (l.finPromo) {
    const j = jours(l.finPromo);
    if (j < 0 && l.prixApres != null && l.prixApres !== l.prix) liste.push('promo terminée');
    else if (j >= 0 && j <= 30) liste.push(`promo finie dans ${j} j`);
  }
  if (l.statut === 'stock' && l.activerAvant) {
    const j = jours(l.activerAvant);
    if (j < 0) liste.push('date limite d\'activation dépassée');
    else if (j <= 45) liste.push(`à activer dans les ${j} j`);
  }
  const m = /^(\d{4})-(\d{2})$/.exec(l.cbExp || '');
  if (m) {
    const j = jours(Date.UTC(Number(m[1]), Number(m[2]), 0, 23));
    const carte = `carte bancaire${l.cb ? ` ${l.cb}` : ''}`;
    if (j < 0) liste.push(`${carte} expirée`);
    else if (j <= 60) liste.push(`${carte} expire dans ${j} j`);
  }
  if (l.statut === 'suspendue') liste.push('suspendue : à résilier ou réactiver');
  const recharge = alerteRecharge(l);
  if (recharge) liste.unshift(recharge);
  return liste;
}
// Forfait prépayé (Lyca, 30 jours) : même règle qu'alerteRecharge (functions/gestion.js).
function alerteRecharge(l) {
  if (l.statut !== 'active' || !l.prochaineRecharge) return null;
  const j = Math.ceil((l.prochaineRecharge - Date.now()) / JOUR_MS);
  if (l.renouvellementAuto) return j < -2 ? 'renouvellement pas vu : vérifier chez l\'opérateur' : null;
  if (j < 0) return 'forfait fini : à recharger';
  if (j === 0) return 'à recharger aujourd\'hui';
  return j <= 3 ? `à recharger dans ${j} j` : null;
}
const STATUT_CLASSE = { active: 'ok', stock: 'info', suspendue: 'ko', resiliee: '' };
const fin4 = (iccid) => (iccid ? `…${String(iccid).slice(-4)}` : ''); lierFin4(fin4);

function afficherSim() {
  const aResilier = new Set(lignesSim().filter((x) => x.aResilier).map((x) => x.t.id));
  const parTablette = new Map(donnees.stock.map((t) => [t.id, t]));
  const parCommande = new Map(donnees.commandes.map((c) => [c.id, c]));
  const filtre = $('filtre-sim').value;
  const nStatut = (st) => donnees.sims.filter((l) => l.statut === st).length;
  filtresPastilles($('filtres-sim'), [
    { valeur: '', libelle: 'En cours', n: donnees.sims.filter((l) => l.statut !== 'resiliee').length },
    ...Object.entries(donnees.statutsSim).map(([k, v]) => ({ valeur: k, libelle: v, n: nStatut(k) })),
  ], filtre, (v) => { $('filtre-sim').value = v; afficherSim(); });
  const ordre = { active: 0, suspendue: 1, stock: 2, resiliee: 3 };
  const lignes = donnees.sims.filter((l) => (filtre ? l.statut === filtre : l.statut !== 'resiliee'))
    .map((l) => {
      const t = l.tablette && parTablette.get(l.tablette);
      const alertes = alertesSim(l);
      if (t && aResilier.has(t.id) && l.statut === 'active') alertes.unshift('tablette plus chez un client : à résilier ou suspendre');
      return { l, t, c: t && parCommande.get(t.commande), alertes };
    })
    .sort((a, b) => b.alertes.length - a.alertes.length || (ordre[a.l.statut] ?? 9) - (ordre[b.l.statut] ?? 9));
  // Anciennes lignes saisies directement sur la fiche d'une tablette, avant le registre.
  const anciennes = donnees.stock.filter((t) => t.sim && !t.simId);
  const actives = donnees.sims.filter((l) => l.statut === 'active');
  const total = actives.reduce((s, l) => s + (coutLigne(l) || 0), 0) + anciennes.reduce((s, t) => s + coutSim(t), 0);
  const n = actives.length + anciennes.length;
  const aucuneSim = !donnees.sims.length && !anciennes.length;
  $('sim-resume').hidden = aucuneSim;
  $('sim-resume').textContent = `${n} ligne${n > 1 ? 's actives' : ' active'}, ${euros(total)} par mois · `
    + `${pluriel(donnees.sims.filter((l) => l.statut === 'stock').length, 'carte')} en stock`;
  const nomTab = (t) => (t ? t.ref || t.numero || t.modele || 'tablette' : '');
  remplirTable($('t-sim'), [
    { titre: 'Ligne' }, { titre: 'Statut' }, { titre: 'Opérateur', classe: 'pc' }, { titre: 'Tablette', classe: 'pc' },
    { titre: 'Par mois', n: 1, classe: 'pc' }, { titre: 'À regarder', classe: 'pc' },
  ], [
    ...lignes.map(({ l, t, c, alertes }) => ({
      onclick: () => ouvrirSim(l.id),
      cellules: [
        nomEtDetail(l.numero || `ICCID ${fin4(l.iccid)}` || 'Carte SIM', l.operateur, t ? `dans ${nomTab(t)}` : null, c ? c.nom || c.email : null,
          alertes.length ? h('span', { class: 'texte-ko' }, alertes[0]) : null),
        badge(donnees.statutsSim[l.statut] || l.statut, STATUT_CLASSE[l.statut]),
        l.operateur || '', t ? nomTab(t) : h('span', { class: 'muted' }, '—'), euros(coutLigne(l)),
        alertes.length ? h('span', { class: 'texte-ko' }, alertes.join(' · ')) : ''],
    })),
    ...anciennes.map((t) => ({
      onclick: () => ouvrirTablette(t.id),
      cellules: [nomEtDetail(t.sim, t.simOperateur, `dans ${nomTab(t)}`), badge('Active', 'ok'), t.simOperateur || '', nomTab(t), euros(coutSim(t)),
        aResilier.has(t.id) ? h('span', { class: 'texte-ko' }, 'à résilier ou suspendre') : h('span', { class: 'muted' }, 'fiche à compléter')],
    })),
  ], { vide: 'Aucune carte SIM ici.', aucun: aucuneSim ? ['Aucune carte SIM pour l\'instant.', 'Touchez « + Ajouter » pour noter la première.'] : null });
}
$('filtre-sim').addEventListener('change', afficherSim);

let simOuverte = null;
const dateChamp = (ms) => (ms ? new Date(ms).toLocaleDateString('sv-SE') : '');
// Carte existante : sa page ; nouvelle carte : la page « nouvelle », directement en saisie.
let simEdition = null; // id de la carte dont le formulaire est ouvert dans la page, ou 'nouvelle'
function ouvrirSim(id) {
  if (id) location.hash = `#sim/${encodeURIComponent(id)}`;
  else modifierSim(null);
}

// Page d'une carte SIM : ce qu'on sait d'elle en lecture, la tablette et le client où elle est.
function remplirPageSim(id) {
  const zone = $('dsi-corps');
  // Saisie en cours dans la page : ne pas l'effacer à la relecture des données.
  if ((simEdition === id && zone.contains($('f-sim'))) || (zone.dataset.id === id && saisieEnCours(zone))) return;
  zone.dataset.id = id;
  if (id === 'nouvelle') {
    if (simEdition !== 'nouvelle') { modifierSim(null); return; }
    document.title = 'Papote · Nouvelle carte SIM';
    zone.replaceChildren(h('div', { class: 'card' }, h('h2', {}, 'Nouvelle carte SIM'), $('f-sim')));
    $('f-sim').operateur.focus();
    return;
  }
  const l = donnees.sims.find((x) => x.id === id);
  if (!l) {
    zone.replaceChildren(h('div', { class: 'card' }, h('p', {}, 'Carte SIM introuvable (supprimée ?).')));
    return;
  }
  const titre = `Carte SIM ${l.numero || fin4(l.iccid) || ''}`.trim();
  document.title = `Papote · ${titre}`;
  const t = l.tablette && donnees.stock.find((x) => x.id === l.tablette);
  const c = t && t.commande && donnees.commandes.find((x) => x.id === t.commande);
  const ligne = (k, v) => (v ? [h('dt', {}, k), h('dd', {}, v)] : []);
  const cout = coutLigne(l);
  // Ce que la tablette remonte de sa carte (réseau, data), seulement s'il y a quelque chose.
  const vue = c && c.fid ? simVue(c.fid) : null;
  const alertes = [...alertesSim(l), ...(vue ? vue.alertes : [])];
  // Actions selon l'état de la ligne ; chaque information se modifie seule avec son crayon.
  const changer = (champs, question, fait) => async () => {
    if (question && !await demander(question, { oui: 'Confirmer' })) return;
    await modifierChampsSim(l.id, champs, fait, 'Enregistrement…');
  };
  const actions = [
    l.statut === 'stock' ? { libelle: 'Activer la ligne', faire: changer({ statut: 'active', ...(l.activation ? {} : { activation: Date.now() }) }, 'La ligne est activée chez l\'opérateur ? Elle passe « Active » (date d\'activation : aujourd\'hui).') } : null,
    l.statut === 'suspendue' ? { libelle: 'Réactiver la ligne', faire: changer({ statut: 'active' }, 'La ligne est réactivée chez l\'opérateur ?') } : null,
    l.statut === 'active' ? { libelle: 'Suspendre la ligne', faire: changer({ statut: 'suspendue' }, 'La ligne est suspendue chez l\'opérateur ?') } : null,
    l.tablette ? { libelle: 'Retirer de la tablette', faire: changer({ tablette: null }, 'Retirer cette carte de sa tablette ? La tablette n\'aura plus de carte SIM notée.') } : null,
    ['active', 'suspendue', 'stock'].includes(l.statut) ? { libelle: 'Résilier la ligne', danger: true, faire: changer({ statut: 'resiliee' }, 'La ligne est résiliée chez l\'opérateur ? Elle sort de sa tablette.') } : null,
    { libelle: 'Supprimer la carte (erreur de saisie)', danger: true, faire: () => supprimerSim(l.id) },
  ];
  const tete = h('div', { class: 'tete-fiche' }, h('h2', {}, titre),
    h('div', { class: 'tete-actions no-print' }, menuPoints(actions, `Actions pour ${titre}`)));
  const modif = (libelle, affiche, champ, opts = {}) => ligneModifiable(libelle, affiche, { ...opts,
    enregistrer: (v) => modifierChampsSim(l.id, { [champ]: v }) });
  const tablettesPossibles = donnees.stock.filter((x) => x.id === l.tablette || (!x.simId && !x.sim && !['perdue', 'hors-service'].includes(x.etat)));
  const facultatives = [
    [l.finPromo, modif('Fin de la promo', l.finPromo ? jour(l.finPromo) : null, 'finPromo', { valeur: dateChamp(l.finPromo), type: 'date', convertir: (v) => (v ? dateSaisie(v) : null) })],
    [l.client, modif('Identifiant client', l.client, 'client', { valeur: l.client })],
    [l.cb, modif('Carte bancaire', l.cb ? `…${l.cb}` : null, 'cb', { valeur: l.cb, mode: 'numeric', aide: '4 derniers chiffres' })],
    [l.cbExp, modif('Expiration de la carte', l.cbExp, 'cbExp', { valeur: l.cbExp, type: 'month' })],
    [l.note, modif('Note', l.note, 'note', { valeur: l.note, long: true })],
  ];
  const remplis = facultatives.filter(([v]) => v);
  const vides = facultatives.filter(([v]) => !v);
  const replieOuvert = !!zone.querySelector('details.a-completer[open]'); // reste ouvert après un enregistrement
  // Ce qui compte d'abord : la data du mois (forfait de 1 Go), la fin du forfait, le réseau, le hors-forfait.
  const go = l.go != null ? l.go : 1;
  const mo = vue && vue.sim.dataMoisMo != null ? vue.sim.dataMoisMo : null;
  const partData = mo != null && go ? Math.round((mo / (go * 1024)) * 100) : null;
  const jRecharge = l.prochaineRecharge ? Math.ceil((l.prochaineRecharge - Date.now()) / JOUR_MS) : null;
  const nBlocages = BLOCAGES_SIM.filter(([k]) => l.blocages && l.blocages[k] === true).length;
  const tuiles = l.statut === 'resiliee' ? [] : [
    mo != null ? stat(enGo(mo) || '0 Mo', `utilisés sur ${String(go).replace('.', ',')} Go ce mois`, partData != null ? `${partData} % du forfait` : null, partData >= 88 ? 'neg' : null) : null,
    stat(l.prochaineRecharge ? jour(l.prochaineRecharge) : 'pas notée', 'fin du forfait',
      jRecharge == null ? null : jRecharge > 1 ? `dans ${jRecharge} jours` : jRecharge === 1 ? 'demain' : jRecharge === 0 ? 'aujourd\'hui' : `il y a ${-jRecharge} j`,
      jRecharge != null && jRecharge <= 3 ? 'neg' : null),
    vue && vue.sim.reseau ? stat(vue.sim.reseau, 'réseau vu par la tablette', vue.sim.signal >= 0 ? `signal ${vue.sim.signal} / 4` : null, vue.sim.signal === 0 ? 'neg' : null) : null,
    stat(horsForfaitBloque(l) ? 'Bloqué' : 'Pas bloqué', 'hors-forfait', `${nBlocages} autre${nBlocages > 1 ? 's' : ''} blocage${nBlocages > 1 ? 's' : ''} sur ${BLOCAGES_SIM.length}`, horsForfaitBloque(l) ? null : 'neg'),
  ].filter(Boolean);
  tete.querySelector('h2').after(badge(donnees.statutsSim[l.statut] || l.statut, STATUT_CLASSE[l.statut]), h('span', { class: 'espace' }));
  const antennes = (() => {
    const r = vue ? reseauMobile(vue.sim) : null;
    return r && r.antennes.length ? r.antennes.map((a) => `${a.texte}${a.utilisee ? ' (utilisée)' : ''}`).join(' · ') : null;
  })();
  const recharges = carteRecharges(l, modif, vue);
  const blocages = carteBlocages(l);
  zone.replaceChildren(...[
    tete,
    h('p', { class: 'sous-fiche muted' }, [l.operateur, `${String(go).replace('.', ',')} Go par mois`, cout != null ? `${euros(cout)} par mois` : null].filter(Boolean).join(' · ')),
    alertes.length ? h('div', { class: 'bandeau rouge' }, h('ul', { class: 'bandeau-liste' }, ...alertes.map((a) => h('li', {}, a.charAt(0).toUpperCase() + a.slice(1))))) : null,
    tuiles.length ? h('div', { class: 'card' }, h('div', { class: `tuiles ${['', '', '', 'trois', 'quatre'][tuiles.length] || ''}` }, ...tuiles)) : null,
    h('div', { class: 'deux-colonnes egales' },
      h('div', {},
        h('div', { class: 'card' }, h('h2', {}, 'Chez qui'),
          h('dl', { class: 'fiche kv' },
            ...modif('Tablette', t ? h('a', { href: `#tablette/${encodeURIComponent(t.id)}` }, [t.ref, t.numero || t.modele].filter(Boolean).join(' · ') || 'tablette') : null,
        'tablette', { valeur: l.tablette || '', vide: 'dans aucune tablette',
          options: [['', 'Aucune'], ...tablettesPossibles.map((x) => [x.id, [x.ref, x.numero || x.modele, donnees.etats[etatTablette(x)]].filter(Boolean).join(' · ')])],
          convertir: (v) => v || null }),
            ...ligne('Commande', c ? h('a', { href: `#commande/${encodeURIComponent(c.id)}` }, `Commande ${codeCommande(c.code)}`) : null),
            ...ligne('Client', c && c.email ? h('a', { href: `#client/${encodeURIComponent(c.email.toLowerCase())}` }, c.nom || c.email) : null))),
        recharges),
      h('div', {},
        h('div', { class: 'card' }, h('h2', {}, 'La ligne'),
          h('dl', { class: 'fiche kv' },
            ...modif('Opérateur', l.operateur, 'operateur', { valeur: l.operateur }),
            ...modif('Numéro de ligne', l.numero, 'numero', { valeur: l.numero, mode: 'tel' }),
            ...modif('ICCID', l.iccid ? h('span', { class: 'iccid' }, l.iccid) : null, 'iccid', { valeur: l.iccid, mode: 'numeric' }),
            ...modif('Forfait', l.go != null ? `${l.go} Go par mois` : null, 'go', { valeur: l.go != null ? String(l.go) : '', mode: 'decimal', suffixe: 'Go',
              convertir: (v) => { if (!v.trim()) return null; const n = Number(v.replace(',', '.')); if (!Number.isFinite(n)) throw new Error('Un nombre de Go.'); return n; } }),
            ...modif('Prix par mois', l.prix != null ? euros(l.prix) : null, 'prix', { valeur: enEuros(l.prix), mode: 'decimal', suffixe: '€', convertir: convertirEuros }),
            ...(l.finPromo || l.prixApres != null ? modif('Prix après la promo', l.prixApres != null ? euros(l.prixApres) : null, 'prixApres', { valeur: enEuros(l.prixApres), mode: 'decimal', suffixe: '€', convertir: convertirEuros }) : []),
            ...ligne('Coût actuel', cout != null && cout !== l.prix ? euros(cout) : null),
            ...modif('Activée le', l.activation ? jour(l.activation) : null, 'activation', { valeur: dateChamp(l.activation), type: 'date', convertir: (v) => (v ? dateSaisie(v) : null) }),
            ...(l.statut === 'stock' ? modif('À activer avant', l.activerAvant ? jour(l.activerAvant) : null, 'activerAvant', { valeur: dateChamp(l.activerAvant), type: 'date', convertir: (v) => (v ? dateSaisie(v) : null) }) : []),
            ...modif('Achat', lienAchat(l.depense), 'depense', { valeur: l.depense || '', liste: listeAchats(), titreListe: 'Choisir l\'achat', convertir: (v) => v || null }),
            ...remplis.flatMap(([, ligneSim]) => ligneSim)),
          // Infos facultatives encore vides : repliées, pour ne pas aligner cinq « à compléter » (Tanguy, 20/11).
          vides.length ? h('details', { class: 'aide-repliee a-completer', open: replieOuvert || null },
            h('summary', {}, `Autres infos à compléter (${vides.length})`),
            h('dl', { class: 'fiche kv' }, ...vides.flatMap(([, ligneSim]) => ligneSim))) : null),
        blocages)),
    vue ? h('details', { class: 'card repli' },
      h('summary', {}, h('h2', {}, 'Ce que dit la tablette'), (vue.vuLe || vue.vue) ? h('span', { class: 'badge' }, `vue le ${(vue.vuLe || vue.vue).toLocaleDateString('fr-FR')}`) : null),
      h('dl', { class: 'fiche kv' },
        ...ligne('Réseau', vue.sim.reseau ? `${vue.sim.reseau}${vue.sim.signal >= 0 ? `, signal ${vue.sim.signal}/4` : ''}` : null),
        ...ligne('Data du mois', enGo(vue.sim.dataMoisMo)),
        ...ligne('Antennes chez le client', antennes),
        ...ligne('Carte vue le', vue.vuLe ? vue.vuLe.toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' }) : null),
        ...ligne('Tablette en ligne le', vue.vue ? vue.vue.toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' }) : null),
        ...ligne('ICCID lu', vue.sim.iccid && l.iccid && !String(vue.sim.iccid).endsWith(String(l.iccid).replace(/\D/g, '').slice(-6))
          ? h('span', { class: 'error' }, `…${String(vue.sim.iccid).slice(-6)} : ce n'est pas cette carte`) : null))) : null].filter(Boolean));
  zone.querySelectorAll('dl.fiche').forEach((d) => d.classList.add('kv'));
}

function convertirEuros(v) {
  const c = enCentimes(v);
  if (Number.isNaN(c)) throw new Error('Montant illisible (ex. 2,99).');
  return c;
}

// Recharges du forfait d'une ligne : fin du forfait, renouvellement, « J'ai rechargé » et les dépenses payées.
function carteRecharges(l, modif, vue) {
  const recharges = donnees.depenses.filter((d) => d.sim === l.id).sort((a, b) => (b.date || 0) - (a.date || 0));
  if (l.statut === 'resiliee' && !recharges.length) return null;
  const duree = l.dureeForfait || 30;
  const mensuel = l.periode === 'mois';
  const j = l.prochaineRecharge ? Math.ceil((l.prochaineRecharge - Date.now()) / JOUR_MS) : null;
  const fin = l.prochaineRecharge
    ? `${jour(l.prochaineRecharge)} (${j > 1 ? `dans ${j} jours` : j === 1 ? 'demain' : j === 0 ? 'aujourd\'hui' : `il y a ${-j} j`})` : null;
  const annee = new Date().getFullYear();
  const cetteAnnee = recharges.filter((d) => new Date(d.date).getFullYear() === annee).reduce((t, d) => t + (d.montant || 0), 0);
  const bouton = l.statut === 'active'
    ? h('button', { type: 'button', class: 'primary small-btn no-print', onclick: () => noterRecharge(l) }, 'J\'ai rechargé') : null;
  return h('div', { class: 'card' },
    h('div', { class: 'tete-fiche' }, h('h2', {}, 'Recharges du forfait'), h('div', { class: 'tete-actions' }, bouton)),
    h('dl', { class: 'fiche' },
      ...modif('Fin du forfait', fin, 'prochaineRecharge', { valeur: dateChamp(l.prochaineRecharge), type: 'date', vide: 'pas notée',
        convertir: (v) => (v ? dateSaisie(v) : null) }),
      // Mensuel par défaut (Tanguy, 8/11) : même date chaque mois, fin de mois gérée. En jours pour un pass (Lyca 30 jours).
      // Une ligne notée avant le 8/11 sans période reste en jours, comme le compte le serveur.
      ...modif('Durée du forfait', mensuel ? '1 mois (même date chaque mois)' : 'En jours (pass)', 'periode', {
        valeur: mensuel ? 'mois' : 'jours', options: [['mois', '1 mois (même date chaque mois)'], ['jours', 'En jours (pass)']] }),
      ...(mensuel ? [] : modif('Nombre de jours', `${duree} jours`, 'dureeForfait', { valeur: String(duree), mode: 'numeric', suffixe: 'jours',
        convertir: (v) => { const n = Number(v); if (!Number.isInteger(n) || n < 1 || n > 366) throw new Error('Un nombre de jours, ex. 30.'); return n; } })),
      ...modif('Renouvellement', l.renouvellementAuto ? 'automatique, par l\'opérateur' : 'à la main', 'renouvellementAuto', {
        valeur: l.renouvellementAuto ? 'oui' : '', options: [['', 'À la main'], ['oui', 'Automatique, par l\'opérateur']], convertir: (v) => v === 'oui' }),
      ...ligneFinForfait(l),
      ...(cetteAnnee ? [h('dt', {}, `Payé en ${annee}`), h('dd', {}, euros(cetteAnnee))] : []),
      ...ligneGardeFou(vue && vue.sim)),
    h('details', { class: 'aide-repliee' }, h('summary', {}, 'Comment ça marche ?'), h('p', {}, l.renouvellementAuto
      ? 'Les factures de l\'opérateur envoyées à factures@mapapote.fr se rangent ici toutes seules. Sans facture 2 jours après la fin du forfait, une alerte s\'affiche.'
      : 'Rappel 3 jours avant la fin du forfait. Une facture envoyée à factures@mapapote.fr se range aussi ici toute seule.',
      ' La tablette reçoit le forfait (Go notés plus haut, 1 Go sinon) et la date de recharge : à 70 % elle réduit l\'image des appels, à 88 % encore plus, à 95 % elle les passe sans image et les vidéos attendent le Wi-Fi.')),
    recharges.length ? h('div', { class: 'table cartes' }, tableRecharges(recharges)) : h('p', { class: 'muted small' }, 'Aucune recharge notée.'));
}
// Blocages demandés à l'opérateur (Tanguy, 11/11 et 19/11) : le hors-forfait, obligatoire, puis les quatre autres.
// Notés une fois sur la carte : « Préparer l'envoi » ne les redemande plus, et le serveur refuse l'étiquette et
// « Colis déposé » tant qu'il en manque un.
// Tanguy 27/11 : de vraies cases à cocher (les boutons « appuyés » passaient en texte blanc), et rien n'est envoyé
// avant « Enregistrer » : on coche ce qu'on veut, on enregistre une fois. Un seul envoi même en touchant deux fois.
function carteBlocages(l) {
  if (l.statut === 'resiliee') return null;
  const enregistre = { horsForfait: horsForfaitBloque(l), ...Object.fromEntries(BLOCAGES_SIM.map(([k]) => [k, !!(l.blocages && l.blocages[k] === true)])) };
  let envoi = false;
  const caseDe = (cle, texte, attrs = {}) => {
    const entree = h('input', { type: 'checkbox', checked: enregistre[cle], 'data-blocage': cle, ...attrs });
    return { cle, entree, ligne: h('label', { class: `ligne-case no-print${cle === 'horsForfait' ? ' case-hors-forfait' : ''}` }, entree, h('span', {}, texte)) };
  };
  const horsForfait = caseDe('horsForfait', CASE_HORS_FORFAIT, { 'data-hors-forfait': '' });
  const autres = BLOCAGES_SIM.map(([k, texte]) => caseDe(k, texte.charAt(0).toUpperCase() + texte.slice(1)));
  const cases = [horsForfait, ...autres];
  const aide = h('p', { class: 'small', 'data-hors-forfait-aide': '' });
  aide.textContent = enregistre.horsForfait
    ? `Noté${l.horsForfaitBloqueLe ? ` le ${jour(l.horsForfaitBloqueLe)}` : ''}${l.horsForfaitBloquePar ? ` par ${l.horsForfaitBloquePar}` : ''} : aucun hors-forfait possible sur cette ligne.`
    : 'Tant que cette case n\'est pas cochée, la tablette de cette ligne ne part pas. Activez le blocage du hors-forfait dans l\'espace client de l\'opérateur, puis cochez-la.';
  if (enregistre.horsForfait) aide.classList.add('muted');
  const resume = h('p', { class: 'small' });
  const bouton = h('button', { type: 'button', class: 'primary no-print', 'data-enregistrer-blocages': '', disabled: true }, 'Enregistrer');
  const change = () => cases.some((c) => c.entree.checked !== enregistre[c.cle]);
  const afficher = () => {
    bouton.disabled = envoi || !change();
    const reste = cases.filter((c) => !enregistre[c.cle]).length;
    resume.textContent = change() ? 'Pas encore enregistré.'
      : reste ? `Encore ${reste} à faire : pas d'étiquette ni de « Colis déposé » pour cette carte.`
        : '✓ Tout est bloqué : la carte peut partir.';
    resume.className = `bilan-blocages ${!change() && !reste ? 'ok' : 'a-faire'}`;
  };
  for (const c of cases) c.entree.addEventListener('change', afficher);
  bouton.addEventListener('click', async () => {
    if (envoi || !change()) return;
    envoi = true;
    cases.forEach((c) => { c.entree.disabled = true; });
    afficher();
    const champs = {};
    if (horsForfait.entree.checked !== enregistre.horsForfait) champs.horsForfaitBloque = horsForfait.entree.checked;
    if (autres.some((c) => c.entree.checked !== enregistre[c.cle])) champs.blocages = Object.fromEntries(autres.map((c) => [c.cle, c.entree.checked]));
    // Réussi : la fiche est redessinée avec ce qui est enregistré. Raté : les cases restent comme on les a cochées.
    boutonCharge(bouton, true);
    const ok = await modifierChampsSim(l.id, champs, 'Blocages enregistrés');
    boutonCharge(bouton, false);
    if (!ok) { envoi = false; cases.forEach((c) => { c.entree.disabled = false; }); afficher(); }
  });
  afficher();
  return h('div', { class: 'card' },
    h('h2', {}, 'Blocages chez l\'opérateur'),
    h('div', { class: 'liste-blocages', role: 'group', 'aria-label': 'Blocages chez l\'opérateur' },
      h('div', { class: 'bloc-hors-forfait' }, horsForfait.ligne, aide),
      ...autres.map((c) => c.ligne)),
    resume,
    bouton,
    h('details', { class: 'aide-repliee' }, h('summary', {}, 'Comment faire ?'),
      h('p', {}, 'Activez chaque blocage dans l\'espace client de la ligne (ou au service client), cochez-le ici, puis touchez « Enregistrer ». C\'est la seule protection qui tient si quelqu\'un sort de l\'appli de la tablette.')));
}

// Ce que fait l'opérateur au bout du forfait (Tanguy, 5/11) : débit réduit (Lyca, Bouygues) ou internet coupé
// (Sosh 1 Go bloqué). Recopié sur la famille : l'alerte de fin de forfait et l'app famille adaptent leur message.
// Deux boutons de même taille, sans confirmation : le choix s'affiche tout de suite, une roue pendant l'envoi,
// un seul envoi même en touchant deux fois.
const FINS_FORFAIT = [['reduit', 'Débit réduit'], ['bloque', 'Internet coupé']];
function ligneFinForfait(l) {
  const actuel = l.finForfait === 'bloque' ? 'bloque' : 'reduit';
  let envoi = false;
  const boutons = FINS_FORFAIT.map(([v, texte]) => h('button', {
    type: 'button', class: 'choix-fin-forfait no-print', 'data-fin': v, 'aria-pressed': String(v === actuel),
  }, texte));
  const marquer = (choisi) => boutons.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.fin === choisi)));
  for (const b of boutons) {
    b.addEventListener('click', async () => {
      if (envoi || b.getAttribute('aria-pressed') === 'true') return;
      envoi = true;
      marquer(b.dataset.fin);
      b.classList.add('charge');
      const fait = b.dataset.fin === 'bloque' ? 'Noté : internet coupé à la fin du forfait' : 'Noté : débit réduit à la fin du forfait';
      const ok = await modifierChampsSim(l.id, { finForfait: b.dataset.fin }, fait);
      b.classList.remove('charge');
      if (!ok) marquer(actuel);
      envoi = false;
    });
  }
  return [h('dt', {}, 'À la fin du forfait'), h('dd', {},
    h('div', { class: 'fins-forfait', role: 'group', 'aria-label': 'À la fin du forfait' }, ...boutons),
    h('span', { class: 'muted small' }, actuel === 'bloque'
      ? 'Internet coupé jusqu\'au forfait suivant : la famille est prévenue à 95 % (« internet sera coupé jusqu\'au … »).'
      : 'Débit réduit jusqu\'au forfait suivant : la famille est prévenue à 95 % (« les appels vidéo seront plus lents »).'))];
}

// Garde-fou du forfait vu par la tablette (Forfait.java) : Mo passés par la carte depuis le début du pass,
// sur le forfait recopié dans sa famille (Go de la carte, 1 Go sinon), et ce qu'elle retient.
const PALIERS = ['normal', 'visio Éco', 'visio très réduite', 'appels sans image', 'appels sans image, ni vidéo, ni météo, ni mise à jour'];
const moTexte = (mo) => (mo >= 1000 ? `${(mo / 1000).toLocaleString('fr-FR', { maximumFractionDigits: 2 })} Go` : `${Math.round(mo)} Mo`);
function ligneGardeFou(sim) {
  if (!sim || !(sim.plafondMo > 0) || !(sim.dataCycleMo >= 0)) return [];
  const pc = Math.round((sim.dataCycleMo * 100) / sim.plafondMo);
  return [h('dt', {}, 'Utilisé sur la tablette'), h('dd', {},
    `${moTexte(sim.dataCycleMo)} sur ${moTexte(sim.plafondMo)} (${pc} %)`,
    sim.niveau ? h('span', {}, ' ', badge(PALIERS[sim.niveau] || `palier ${sim.niveau}`, sim.niveau >= 3 ? 'ko' : 'info')) : null,
    sim.cycleDebut ? h('span', { class: 'muted small' }, ` depuis le ${jour(Date.parse(`${sim.cycleDebut}T12:00:00`))}`) : null)];
}

function tableRecharges(recharges) {
  const table = h('table');
  remplirTable(table, [{ titre: 'Date' }, { titre: 'Libellé' }, { titre: 'Montant', n: 1 }], recharges.slice(0, 24).map((d) => ({
    onclick: () => { location.hash = `#depense/${encodeURIComponent(d.id)}`; },
    cellules: [jour(d.date), h('span', {}, d.libelle, d.aVerifier ? h('span', {}, ' ', badge('à vérifier', 'ko')) : null), euros(d.montant)],
  })));
  return table;
}

// « J'ai rechargé » : le montant payé (prix du forfait proposé), puis la dépense et la nouvelle fin du forfait.
async function noterRecharge(l) {
  const v = await saisir(`Noter la recharge de ${l.numero || 'cette carte'} ?\n\nMontant payé aujourd'hui, en euros :`, enEuros(coutLigne(l)) || '', { oui: 'Noter la recharge' });
  if (v == null) return;
  let montant;
  try {
    montant = convertirEuros(v);
    if (!montant) throw new Error('Montant manquant (ex. 4,99).');
  } catch (e) {
    prevenir(e.message);
    return;
  }
  try {
    const r = await patienter('Recharge notée…', async () => {
      const res = await appeler('gestionSim', { action: 'recharger', id: l.id, montant });
      fixerDonnees(await lireDonnees(true));
      return res;
    });
    afficherTout();
    annoncer(r.prochaineRecharge ? `Recharge notée, prochaine le ${jour(r.prochaineRecharge)}` : 'Recharge notée');
  } catch (e) {
    prevenir(messageErreur(e));
  }
}

// attente : texte de la carte « en cours » pour une action du ⋮ (un crayon a déjà sa roue dans son bouton).
async function modifierChampsSim(id, champs, fait, attente) {
  const travail = async () => {
    await appeler('gestionSim', { action: 'modifier', id, champs });
    fixerDonnees(await lireDonnees(true));
  };
  try {
    await (attente ? patienter(attente, travail) : travail());
    afficherTout();
    annoncer(fait || 'Enregistré');
    return true;
  } catch (e) {
    prevenir(messageErreur(e));
    return false;
  }
}

// Un champ en cours de saisie dans cette zone : ne pas la redessiner à la relecture des données.
const saisieEnCours = (zone) => !!zone.querySelector('.saisie-champ:not([data-envoi])');

async function supprimerSim(id) {
  if (!await demander('Supprimer cette carte du registre ?\n\nSeulement pour une erreur de saisie. Pour une ligne arrêtée, mettez plutôt le statut « Résiliée ».', { oui: 'Supprimer', danger: true })) return;
  try {
    await patienter('Suppression de la carte…', async () => {
      await appeler('gestionSim', { action: 'supprimer', id });
      fixerDonnees(await lireDonnees(true));
    });
    annoncer('Carte supprimée');
    location.hash = '#stock/sim';
    afficherTout();
  } catch (e) {
    prevenir(messageErreur(e));
  }
}

function modifierSim(id) {
  const l = id ? donnees.sims.find((x) => x.id === id) : { statut: 'stock' };
  if (!l) return;
  simOuverte = id || null;
  const f = $('f-sim');
  f.reset();
  $('ds-titre').textContent = id ? `Carte SIM ${l.numero || fin4(l.iccid)}`.trim() : 'Nouvelle carte SIM';
  f.statut.replaceChildren(...Object.entries(donnees.statutsSim).map(([k, v]) => h('option', { value: k, selected: k === l.statut }, v)));
  // Tablettes sans autre carte, plus celle de cette ligne.
  f.tablette.replaceChildren(h('option', { value: '' }, 'Aucune'),
    ...donnees.stock.filter((t) => t.id === l.tablette || (!t.simId && !t.sim && !['perdue', 'hors-service'].includes(t.etat)))
      .map((t) => h('option', { value: t.id, selected: t.id === l.tablette },
        [t.ref, t.numero || (t.ref ? null : 'sans n° de série'), t.modele, donnees.etats[etatTablette(t)]].filter(Boolean).join(' · '))));
  for (const k of ['operateur', 'numero', 'iccid', 'client', 'cb', 'cbExp', 'note']) f.elements[k].value = l[k] || '';
  f.go.value = l.go != null ? l.go : '';
  f.prix.value = enEuros(l.prix);
  f.prixApres.value = enEuros(l.prixApres);
  for (const k of ['finPromo', 'activation', 'activerAvant']) f.elements[k].value = dateChamp(l[k]);
  f.querySelector('.f-msg').hidden = true;
  // Le formulaire s'ouvre dans la page de la carte (plus de fenêtre par-dessus).
  simEdition = id || 'nouvelle';
  const cible = `#sim/${encodeURIComponent(simEdition)}`;
  if (location.hash !== cible) location.hash = cible;
  else remplirPageSim(simEdition);
}
$('ds-annuler').addEventListener('click', () => {
  const id = simEdition;
  simEdition = null;
  $('d-sim').append($('f-sim'));
  if (id === 'nouvelle') location.hash = '#stock/sim';
  else remplirPageSim(id);
});
$('btn-sim').addEventListener('click', () => ouvrirSim(null));

$('f-sim').addEventListener('submit', async (e) => {
  e.preventDefault();
  const f = e.target;
  const prix = enCentimes(f.prix.value);
  const prixApres = enCentimes(f.prixApres.value);
  if (Number.isNaN(prix) || Number.isNaN(prixApres)) return message(f, 'Prix illisible (ex. 2,99).');
  const go = f.go.value.trim() ? Number(f.go.value.replace(',', '.')) : null;
  if (go != null && !Number.isFinite(go)) return message(f, 'Forfait illisible : un nombre de Go.');
  const date = (v) => (v ? dateSaisie(v) : null);
  const champs = {
    statut: f.statut.value, tablette: f.tablette.value || null, operateur: f.operateur.value, numero: f.numero.value,
    iccid: f.iccid.value, client: f.client.value, go, prix, prixApres, finPromo: date(f.finPromo.value),
    activation: date(f.activation.value), activerAvant: date(f.activerAvant.value), cb: f.cb.value, cbExp: f.cbExp.value,
    note: f.note.value,
  };
  await enregistrer(f, async () => {
    const r = await appeler('gestionSim', simOuverte ? { action: 'modifier', id: simOuverte, champs } : { action: 'ajouter', champs });
    // Saisie terminée : le formulaire retourne à sa place, la page montre la carte enregistrée.
    simEdition = null;
    $('d-sim').append(f);
    if (!simOuverte) location.hash = r && r.id ? `#sim/${encodeURIComponent(r.id)}` : '#stock/sim';
  });
});


export { coutSim, lignesSim, fin4, dateChamp, ouvrirSim, convertirEuros, saisieEnCours };
