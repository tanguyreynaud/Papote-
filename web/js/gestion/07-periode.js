// gestion.js, chapitre 7 : Période
import { appeler } from '../gestion-api.js';
import { $ } from './00-debut.js';
import { jour } from './01-mise-en-forme.js';
import { erreur } from './04-etat.js';
import { afficherTout } from './06-chargement.js';
import { lierEtiquettePeriode, lierLireStripeAnnee, lierChangerPeriode } from './liens.js';
import { fixerStripe, periode, fixerPeriode } from './etat.js';

lierEtiquettePeriode(etiquettePeriode);
lierLireStripeAnnee(lireStripeAnnee);
lierChangerPeriode(changerPeriode);

// ---------- Période ----------

function calculerPeriode() {
  const n = new Date();
  const a = n.getFullYear();
  const m = n.getMonth();
  switch ($('p-choix').value) {
    case 'mois': return { debut: new Date(a, m, 1), fin: new Date(a, m + 1, 1) };
    case 'mois-1': return { debut: new Date(a, m - 1, 1), fin: new Date(a, m, 1) };
    case 'trimestre': {
      const t = Math.floor(m / 3) * 3;
      return { debut: new Date(a, t, 1), fin: new Date(a, t + 3, 1) };
    }
    case 'annee-1': return { debut: new Date(a - 1, 0, 1), fin: new Date(a, 0, 1) };
    case 'perso': {
      const du = $('p-du').value;
      const au = $('p-au').value;
      if (!du || !au) return null;
      const [y1, m1, d1] = du.split('-').map(Number);
      const [y2, m2, d2] = au.split('-').map(Number);
      return { debut: new Date(y1, m1 - 1, d1), fin: new Date(y2, m2 - 1, d2 + 1) };
    }
    default: return { debut: new Date(a, 0, 1), fin: new Date(a + 1, 0, 1) };
  }
}

function etiquettePeriode() {
  if (!periode) return '';
  const iso = (ms) => new Date(ms).toLocaleDateString('sv-SE');
  return `${iso(periode.debut)}_${iso(periode.fin - 1)}`;
}

const dans = (p, ms) => ms != null && ms >= p.debut && ms < p.fin;
const dansPeriode = (ms) => dans(periode, ms);

// Stripe est lu une seule fois pour l'année en cours, partagé par l'accueil et le bilan : une période qui tient dans
// l'année (ce mois-ci, ce trimestre, cette année…) en est tirée sans nouvel appel, avec le même filtre par date
// que le serveur. Avant, l'ouverture et chaque modification relisaient deux fois la même année dans Stripe.
let anneeStripe = null;
function bornesAnnee() {
  const a = new Date().getFullYear();
  return { debut: new Date(a, 0, 1).getTime(), fin: new Date(a + 1, 0, 1).getTime() };
}
function lireStripeAnnee(relire = false) {
  const b = bornesAnnee();
  if (relire || !anneeStripe || anneeStripe.debut !== b.debut) {
    const promesse = appeler('gestionStripe', b);
    anneeStripe = { debut: b.debut, promesse };
    promesse.catch(() => { if (anneeStripe && anneeStripe.promesse === promesse) anneeStripe = null; });
  }
  return anneeStripe.promesse;
}
function lireStripe(p) {
  const b = bornesAnnee();
  if (p.debut < b.debut || p.fin > b.fin) return appeler('gestionStripe', p);
  return lireStripeAnnee().then((a) => ({
    ...a,
    factures: a.factures.filter((f) => dans(p, f.le)),
    mouvements: a.mouvements.filter((m) => dans(p, m.le)),
  }));
}

let demande = 0;
async function changerPeriode() {
  const perso = $('p-choix').value === 'perso';
  $('p-du-l').hidden = !perso;
  $('p-au-l').hidden = !perso;
  const p = calculerPeriode();
  if (!p || p.fin <= p.debut) {
    $('p-etat').textContent = 'Choisissez les deux dates.';
    return;
  }
  fixerPeriode({ debut: p.debut.getTime(), fin: p.fin.getTime() });
  $('bilan-titre').textContent = `Bilan Papote du ${jour(periode.debut)} au ${jour(periode.fin - 1)}`;
  $('p-etat').textContent = 'Lecture de Stripe…';
  const n = ++demande;
  try {
    const r = await lireStripe(periode);
    if (n !== demande) return;
    fixerStripe(r);
    $('p-etat').textContent = `Du ${jour(periode.debut)} au ${jour(periode.fin - 1)}`;
    afficherTout();
  } catch (e) {
    if (n === demande) {
      $('p-etat').textContent = '';
      erreur(e);
    }
  }
}
$('p-choix').addEventListener('change', changerPeriode);
$('p-du').addEventListener('change', changerPeriode);
$('p-au').addEventListener('change', changerPeriode);


export { dans, dansPeriode, changerPeriode };
