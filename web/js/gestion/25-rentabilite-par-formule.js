// gestion.js, chapitre 25 : Rentabilité par formule
import { prevenir, annoncer, ligneModifiable } from '../dialogue.js';
import { appeler, donnees as lireDonnees, messageErreur } from '../gestion-api.js';
import { $ } from './00-debut.js';
import { euros, h, remplirTable } from './01-mise-en-forme.js';
import { afficherTout } from './06-chargement.js';
import { ENCAISSEMENTS, FORMULES } from './08-calculs.js';
import { coutSim, lignesSim, saisieEnCours } from './12-lignes-sim.js';
import { enEuros } from './18-lecture-automatique-des-factures.js';
import { lierAfficherRentabilite, lierAfficherReglagesCalculs } from './liens.js';
import { donnees, fixerDonnees, stripe } from './etat.js';

lierAfficherRentabilite(afficherRentabilite);
lierAfficherReglagesCalculs(afficherReglagesCalculs);

// ---------- Rentabilité par formule ----------

// Un abonné rapporte chaque mois (prix − Stripe − forfait SIM, avant l'impôt sur les sociétés) et coûte au départ : la tablette et ce qui
// revient avec elle (achetés une fois, réutilisés), ce qui est consommé à chaque envoi (carton, papier, fiche), le port
// aller et retour, moins la mise en service. Les accessoires « en option » ne sont pas comptés.
function afficherRentabilite() {
  const r = donnees.reglages;
  // Frais Stripe réels de la période (part du montant encaissé), sinon ~3 % : carte, le cas le moins favorable
  // (1,5 % + 0,25 € et 0,7 % d'abonnement Stripe sur 25 €, Tanguy 2026-10-30).
  const paiements = stripe.mouvements.filter((m) => ENCAISSEMENTS.includes(m.nature));
  const encaisse = paiements.reduce((s, m) => s + m.montant, 0);
  const tauxFrais = encaisse ? paiements.reduce((s, m) => s + m.frais, 0) / encaisse : 0.03;
  const prixTablettes = donnees.stock.map((t) => t.prixAchat).filter((p) => p > 0);
  const tablette = prixTablettes.length ? Math.round(prixTablettes.reduce((s, p) => s + p, 0) / prixTablettes.length) : 12500; // ~125 € (Tab 60 Pro)
  const enService = lignesSim().filter((l) => !l.aResilier);
  const forfait = enService.length ? Math.round(enService.reduce((s, l) => s + coutSim(l.t), 0) / enService.length) : r.forfaitSim;
  const payants = stripe.abonnements.filter((a) => ['active', 'past_due'].includes(a.statut));
  const somme = (liste) => liste.reduce((s, a) => s + (a.prixAchat || 0), 0);
  const charges = (montant) => Math.round(montant * tauxFrais);
  // Offre unique : l'ancienne formule Wi-Fi n'apparaît que s'il reste un abonné.
  const lignes = Object.entries(FORMULES).filter(([cle]) => cle === 'sim' || payants.some((a) => a.formule === cle)).map(([cle, nom]) => {
    const abos = payants.filter((a) => a.formule === cle);
    const prix = abos.length ? Math.round(abos.reduce((s, a) => s + a.mensuel, 0) / abos.length) : (cle === 'sim' ? 2500 : 2000);
    const sim = cle === 'sim' ? forfait : 0;
    const parMois = prix - charges(prix) - sim;
    const colis = (donnees.accessoires || []).filter((a) => a.parEnvoi === 'tous' || a.parEnvoi === cle);
    const materiel = tablette + somme(colis.filter((a) => a.retour));
    const envoi = somme(colis.filter((a) => !a.retour)) + r.fraisEnvoi + r.fraisRetour;
    const depart = materiel + envoi - (r.miseEnService - charges(r.miseEnService));
    const mois = parMois > 0 ? Math.max(0, Math.ceil(depart / parMois)) : null;
    // Une fois amorti : le matériel réparti sur sa durée de vie, un client par tablette sur cette durée.
    const amorti = parMois - Math.round(Math.max(0, depart) / Math.max(1, r.vieTablette));
    return { nom, n: abos.length, prix, charges: charges(prix) + sim, parMois, depart, mois, amorti };
  });
  const signe = (c) => h('span', { class: c < 0 ? 'neg' : null }, euros(c));
  remplirTable($('t-rentabilite'), [
    { titre: 'Formule' }, { titre: 'Abonnés', n: 1 }, { titre: 'Prix', n: 1 }, { titre: 'Stripe, SIM', n: 1 },
    { titre: 'Reste / mois', n: 1 }, { titre: 'Coût de départ', n: 1 },
    { titre: 'Remboursé en', n: 1 }, { titre: 'Reste amorti / mois', n: 1 }, { titre: 'Total / mois', n: 1 },
  ], lignes.map((l) => [l.nom, String(l.n), euros(l.prix), euros(l.charges), signe(l.parMois), signe(l.depart), l.mois == null ? 'jamais' : `${l.mois} mois`, signe(l.amorti), signe(l.amorti * l.n)]), {
    total: lignes.length > 1 ? ['Total', String(lignes.reduce((s, l) => s + l.n, 0)), '', '', '', '', '', '',
      signe(lignes.reduce((s, l) => s + l.amorti * l.n, 0))] : null,
  });
  $('rentabilite-resume').textContent = `${euros(lignes.reduce((x, l) => x + l.amorti * l.n, 0))} par mois`;
  const accessoires = (donnees.accessoires || []).filter((a) => a.parEnvoi);
  const ligne = (nom, prix, note) => h('li', null, `${nom} : ${euros(prix)}`, note ? h('span', { class: 'muted' }, ` (${note})`) : null);
  $('rentabilite-colis').replaceChildren(
    h('ul', { class: 'small' },
      ligne('Tablette', tablette, prixTablettes.length ? 'prix moyen du stock, revient au retour' : 'prix par défaut, aucun prix dans le stock'),
      ...accessoires.map((a) => ligne(a.nom, a.prixAchat || 0, [
        a.parEnvoi === 'option' ? 'en option, non compté' : a.parEnvoi === 'tous' ? null : donnees.envoisAccessoire[a.parEnvoi],
        a.parEnvoi === 'option' ? null : a.retour ? 'revient au retour' : 'consommé',
      ].filter(Boolean).join(', '))),
      ligne('Envoi', r.fraisEnvoi), ligne('Retour', r.fraisRetour), ligne('Mise en service (en moins)', r.miseEnService)),
    h('p', { class: 'small' }, accessoires.length
      ? 'Modifier le contenu : Matériel, Accessoires.'
      : 'Aucun article de colis. Ajoutez-les dans Matériel, Accessoires, avec « Part avec : Chaque envoi ».'),
  );
  afficherReglagesCalculs();
}

// Un réglage modifié seul (crayon) : seuls les champs envoyés changent côté serveur.
async function sauverReglages(valeurs, fait = 'Réglage enregistré') {
  try {
    await appeler('gestionReglages', valeurs);
    fixerDonnees(await lireDonnees(true));
    afficherTout();
    annoncer(fait);
    return true;
  } catch (e) {
    prevenir(messageErreur(e));
    return false;
  }
}

function nombreSaisi(v, { centimes = false, entier = false, min = 0, max = 1e9 } = {}) {
  const n = Number(String(v).replace(/\s|€|%|g/g, '').replace(',', '.'));
  if (String(v).trim() === '' || !Number.isFinite(n) || n < min || n > max || (entier && !Number.isInteger(n))) throw new Error('Valeur illisible.');
  return centimes ? Math.round(n * 100) : n;
}

function afficherReglagesCalculs() {
  const zone = $('reglages-calculs');
  if (saisieEnCours(zone)) return;
  const r = donnees.reglages;
  const reglage = (libelle, cle, affiche, valeur, opts = {}) => ligneModifiable(libelle, affiche, {
    valeur, mode: 'decimal', ...opts, convertir: (v) => nombreSaisi(v, opts.nombre), enregistrer: (v) => sauverReglages({ [cle]: v }),
  });
  zone.replaceChildren(
    ...reglage('Seuil de franchise de TVA', 'seuilTva', euros(r.seuilTva), enEuros(r.seuilTva), { suffixe: '€', nombre: { centimes: true } }),
    ...reglage('Impôt sur les sociétés', 'tauxIs', `${String(r.tauxIs).replace('.', ',')} %`, String(r.tauxIs).replace('.', ','), { suffixe: '%', nombre: { max: 100 } }),
    ...reglage('Forfait SIM par défaut', 'forfaitSim', `${euros(r.forfaitSim)} par mois`, enEuros(r.forfaitSim), { suffixe: '€ par mois', nombre: { centimes: true } }),
    ...reglage('Durée de vie d\'une tablette', 'vieTablette', `${r.vieTablette} mois`, r.vieTablette, { mode: 'numeric', suffixe: 'mois', nombre: { entier: true, min: 1 } }),
    ...reglage('Mise en service', 'miseEnService', euros(r.miseEnService), enEuros(r.miseEnService), { suffixe: '€', nombre: { centimes: true } }),
    ...reglage('Envoi d\'un colis', 'fraisEnvoi', euros(r.fraisEnvoi), enEuros(r.fraisEnvoi), { suffixe: '€', nombre: { centimes: true } }),
    ...reglage('Retour d\'un colis', 'fraisRetour', euros(r.fraisRetour), enEuros(r.fraisRetour), { suffixe: '€', nombre: { centimes: true } }),
  );
}


export { sauverReglages, nombreSaisi };
