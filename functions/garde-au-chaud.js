// Garder éveillées les fonctions que quelqu'un attend (Tanguy, 27/12 : « ce genre de truc est optimisé de partout ? »).
//
// Mesuré en ligne du 13 au 27/12 : Google endort une fonction qui n'a rien reçu depuis 15 minutes, et la demande suivante
// attend son réveil (2 à 3 s au lieu de 0,1 à 0,4 s, 95 fois sur 100). Avec peu de familles, presque chaque appel, chaque
// connexion et une visite du site sur trois tombait dessus. La surveillance des tablettes, qui tourne déjà toutes les
// 5 minutes (alertes.js), leur fait donc un signe : aucune ne reste 15 minutes sans rien recevoir.
//
// Le signe ne lance JAMAIS la fonction elle-même : rien n'est lu, écrit ni envoyé.
//   publiques      (appelées par une page) : OPTIONS, la question que le navigateur pose avant sa vraie demande ;
//                  la réponse vient de la bibliothèque (cors), ou d'une ligne en tête de la fonction (accueil…).
//   déclencheurs   (lancés par la base : sonnerie, SOS) : PUT « {} », auquel functions-framework répond 404 sans appeler
//                  la fonction (elle n'écoute que POST ; essayé avec le vrai le 27/12 : un GET sans corps, lui, fait une
//                  erreur 500 dans les journaux). Service privé : il faut le jeton du compte des fonctions.
// Coût : environ 3 500 signes par jour, soit 5 % des 2 millions de demandes gratuites du mois.
// Raté : rien de grave, la fonction se réveille à la demande suivante, comme avant.
const { logger } = require('firebase-functions/v2');

// Appels et SOS : jour et nuit.
const DECLENCHEURS = ['reveilAppel', 'appelsSonnerie'];
const TOUJOURS = ['sosJeMenOccupe'];
// Le reste : de 6 h à minuit (heure de Paris).
const LE_JOUR = [
  'accueil', 'temoignages', 'stockDisponible', 'commander', 'couverture', // site
  'lienConnexion', 'connexionParCode', 'demanderCodeTelephone', 'verifierCodeTelephone', // entrer dans l'appli
  'inviterParEmail', 'finDeContrat', 'supportChat', // appli et chat d'aide
];
const DECLENCHEURS_LE_JOUR = ['reveilOrdre']; // « Dépanner » : la tablette répond pendant que le proche regarde
const DELAI_MS = 4000;

// Adresse des services Cloud Run du projet (celle des journaux) ; un service privé reste privé, l'adresse seule n'ouvre rien.
const SUFFIXE = '-vofl73l7uq-ew.a.run.app';
const adressePublique = (nom) => `https://europe-west1-${process.env.GCLOUD_PROJECT || 'papote-famille'}.cloudfunctions.net/${nom}`;
const adressePrivee = (nom) => `https://${nom.toLowerCase()}${SUFFIXE}`;

const deJour = (ms) => Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Paris', hour: '2-digit', hourCycle: 'h23' }).format(new Date(ms))) >= 6;

// Jeton d'identité du compte des fonctions pour ce service, donné par Google à la machine elle-même.
async function jetonPour(adresse, appel) {
  const r = await appel(`http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/identity?audience=${encodeURIComponent(adresse)}`,
    { headers: { 'Metadata-Flavor': 'Google' }, signal: AbortSignal.timeout(DELAI_MS) });
  if (!r.ok) throw new Error(`jeton : ${r.status}`);
  return (await r.text()).trim();
}

// Ne lève jamais d'erreur. Rend { signes, rates: [nom, …] }.
async function garder({ maintenant = Date.now(), appel = fetch, enLigne = !!process.env.K_SERVICE && !process.env.FIRESTORE_EMULATOR_HOST } = {}) {
  if (!enLigne) return { signes: 0, rates: [] };
  const jour = deJour(maintenant);
  const publiques = [...TOUJOURS, ...(jour ? LE_JOUR : [])];
  const privees = [...DECLENCHEURS, ...(jour ? DECLENCHEURS_LE_JOUR : [])];
  const rates = [];
  const signe = async (nom, faire) => {
    try { await faire(); } catch (e) { rates.push(`${nom} (${e && e.message})`); }
  };
  await Promise.all([
    ...publiques.map((nom) => signe(nom, async () => {
      const r = await appel(adressePublique(nom), {
        method: 'OPTIONS', signal: AbortSignal.timeout(DELAI_MS), redirect: 'manual',
        headers: { Origin: 'https://mapapote.fr', 'Access-Control-Request-Method': 'POST' },
      });
      if (r.status !== 204) throw new Error(`réponse ${r.status}`);
    })),
    ...privees.map((nom) => signe(nom, async () => {
      const adresse = adressePrivee(nom);
      const jeton = await jetonPour(adresse, appel);
      const r = await appel(adresse, {
        method: 'PUT', body: '{}', signal: AbortSignal.timeout(DELAI_MS),
        headers: { Authorization: `Bearer ${jeton}`, 'Content-Type': 'application/json' },
      });
      // 404 aux essais ; en ligne, 200 en 3 ms sans que la fonction ne tourne (journaux du 29/12) : éveillée dans les deux cas.
      if (r.status !== 404 && r.status !== 200) throw new Error(`réponse ${r.status}`); // 403 : le compte n'a pas le droit de l'appeler
    })),
  ]);
  if (rates.length) logger.info('Fonctions pas gardées éveillées', { rates });
  return { signes: publiques.length + privees.length, rates };
}

module.exports = { garder, DECLENCHEURS, TOUJOURS, LE_JOUR, DECLENCHEURS_LE_JOUR };
