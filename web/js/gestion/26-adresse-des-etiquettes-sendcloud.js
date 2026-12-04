// gestion.js, chapitre 26 : Adresse des étiquettes Sendcloud
import { ligneModifiable } from '../dialogue.js';
import { $ } from './00-debut.js';
import { saisieEnCours } from './12-lignes-sim.js';
import { sauverReglages, nombreSaisi } from './25-rentabilite-par-formule.js';
import { lierAfficherExpediteur } from './liens.js';
import { donnees } from './etat.js';

lierAfficherExpediteur(afficherExpediteur);

// ---------- Adresse des étiquettes Sendcloud ----------

const CHAMPS_EXPEDITEUR = [['nom', 'Nom'], ['adresse', 'Adresse'], ['cp', 'Code postal', 'numeric'], ['ville', 'Ville'],
  ['telephone', 'Téléphone', 'tel'], ['email', 'E-mail', 'email']];
function afficherExpediteur() {
  const zone = $('reglages-expediteur');
  if (saisieEnCours(zone)) return;
  const e = donnees.reglages.expediteur || {};
  zone.replaceChildren(
    ...CHAMPS_EXPEDITEUR.flatMap(([k, libelle, mode]) => ligneModifiable(libelle, e[k] || null, {
      valeur: e[k] || '', mode: mode || null, type: mode === 'email' ? 'email' : null,
      // Le serveur reçoit toujours l'adresse entière : les autres lignes restent telles quelles.
      enregistrer: (v) => sauverReglages({ expediteur: { ...Object.fromEntries(CHAMPS_EXPEDITEUR.map(([c]) => [c, e[c] || ''])), [k]: v.trim() } }, 'Adresse enregistrée'),
    })),
    ...ligneModifiable('Poids d\'un colis', `${donnees.reglages.poidsColis} g`, {
      valeur: donnees.reglages.poidsColis, mode: 'numeric', suffixe: 'g',
      convertir: (v) => nombreSaisi(v, { entier: true, min: 100, max: 30000 }),
      enregistrer: (v) => sauverReglages({ poidsColis: v }),
    }),
  );
}

