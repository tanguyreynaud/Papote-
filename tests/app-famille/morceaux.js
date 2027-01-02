// Les scénarios coupés en morceaux pour la CI : chaque morceau tourne dans sa propre tâche GitHub, avec ses propres
// émulateurs, en parallèle des autres (.github/workflows/app-famille.yml, et app-famille-croise.yml de main).
// Toute la suite dans une seule tâche prenait près de 30 min par navigateur (WebKit iPhone : jusqu'à 50) ; en
// 3 morceaux d'environ 10 min, la CI tient en moins de 30 min de bout en bout (Tanguy, 19/11).
//
//   node morceaux.js verifier   chaque fichier de scenarios/ est dans exactement un morceau (code 1 sinon)
//   node morceaux.js lancer K   vérifie, puis lance le morceau K (1, 2, 3…) exactement comme « npm test »
//                               (même commande, celle du package.json, avec les fichiers du morceau à la place
//                               de scenarios/*.test.js)
//
// Un scénario ajouté doit être rangé ici dans un morceau, sinon la CI est rouge (aucun scénario oublié). Morceaux
// équilibrés sur les durées mesurées en CI (pour chaque fichier, la plus longue de Chromium, run 44517288935, et de WebKit
// iPhone 15 et SE, run 44522085882, du 19/11 : ~13 min de scénarios par morceau) : garder des totaux proches.
// 28/11 : touchers et wifi passés du morceau 3 au 2 (WebKit iPhone 15, morceau 3 : tout vert mais 25 min, coupé par la limite).
// 03/12 : 4e morceau (WebKit iPhone 15 coupé à 25 min en morceau 1 puis 3, après les essais d'autorisations, d'horloge,
// de réseau et de boîte noire) : les plus récents y passent, la CI garde ses 4 tâches en parallèle.

// 04/12 : WebKit iPhone 15, morceau 4 coupé à 25 min tout vert (il lui restait deux essais) alors que le morceau 2 finissait en
// 15 min : touchers, sepa et session-perdue (~5 min) passent du 4 au 2.

const { execSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
// 02/01 : 45 min dépassées sur 6 morceaux de 8 (GitHub les coupait, sans dire pourquoi un essai était rouge). Tout est
// réparti à neuf, sur les durées mesurées ce jour-là (la plus longue des trois appareils), à environ 26 min par morceau.
const MORCEAUX = [
  [
    'admin-paiement-conteste.test.js', 'badge-stockage.test.js', 'bucket-oublie.test.js', 'carte-payeur.test.js',
    'chaine-commande.test.js', 'debordement.test.js', 'plusieurs-proches.test.js', 'premiere-visite.test.js',
    'proches-4e-passe.test.js', 'reglages-reseau-lent.test.js', 'retour.test.js', 'roles-etats.test.js',
    'touchers.test.js',
  ],
  [
    'admin-sim-installation.test.js', 'clavier-haut.test.js', 'horloge.test.js', 'hors-reseau.test.js',
    'installation.test.js', 'mauvais-jours.test.js', 'messages-passe-3.test.js', 'mise-a-jour.test.js',
    'perdue-volee.test.js', 'qualite-visio.test.js', 'retrait-certain.test.js', 'tablette-occupee.test.js',
    'webkit-liste.test.js',
  ],
  [
    'accueil-4e-passe.test.js', 'accueil.test.js', 'admin-sim-bloquee.test.js', 'autorisations.test.js',
    'connexion-payeur.test.js', 'famille-profil-4e-passe.test.js', 'messages-ecran.test.js', 'messages-preuve-2.test.js',
    'panne-prorata-admin.test.js', 'reglages-deux-familles.test.js', 'reglages-fenetres.test.js', 'signaler.test.js',
    'visionneuse-bout.test.js',
  ],
  [
    'admin-rentabilite.test.js', 'alerte-pas-vue.test.js', 'appel-croise.test.js', 'appels.test.js',
    'connexion-passe-3.test.js', 'declaration.test.js', 'deconnexion.test.js', 'essai-son.test.js',
    'fin-accueil.test.js', 'navigation-fluide.test.js', 'reglages-sos-pendant.test.js', 'reseau-muet.test.js',
    'telecharger-mois.test.js',
  ],
  [
    'admin-remplacement.test.js', 'admin-taches.test.js', 'agenda.test.js', 'boite-noire.test.js',
    'changer-famille-propre.test.js', 'chez-papote.test.js', 'coeur-mamie.test.js', 'ecoute-reprise.test.js',
    'feuilles-glisser.test.js', 'responsable-avant.test.js', 'retard-regle.test.js', 'session-effacee.test.js',
    'vie-client.test.js',
  ],
  [
    'admin-modifier-telephone.test.js', 'clavier-7e.test.js', 'depanner-debranchee.test.js', 'noms-entiers.test.js',
    'notifications-reponse.test.js', 'reactions.test.js', 'reglages-a-deux.test.js', 'retourner-camera.test.js',
    'sos-rappel.test.js', 'sos.test.js', 'videos-ecran.test.js', 'vieux-safari.test.js',
    'voir-ecran.test.js',
  ],
  [
    'admin-etat.test.js', 'chat-aller.test.js', 'clavier-bas.test.js', 'messages-surs.test.js',
    'notifs-reconnexion.test.js', 'photos-4e-passe.test.js', 'premier-contact.test.js', 'rafraichir.test.js',
    'sans-rechargement.test.js', 'suite-defilement.test.js', 'tel-unique.test.js', 'video-appli-android.test.js',
    'visionneuse-total.test.js',
  ],
  [
    'admin-materiel-retouche.test.js', 'admin-paiement-verifier.test.js', 'appel-deux-familles.test.js', 'gros-probleme.test.js',
    'interruptions.test.js', 'messages-preuve.test.js', 'natif.test.js', 'photos-2e-passe.test.js',
    'proches-attente.test.js', 'reseau-parcours.test.js', 'reseau.test.js', 'resiliation-responsables.test.js',
    'vieux-navigateur.test.js',
  ],
  [
    'accueil-3e-passe.test.js', 'admin-panne-annulee.test.js', 'agenda-2.test.js', 'appels-sim-cloche.test.js',
    'arrivee-pause.test.js', 'connexion-passe-2.test.js', 'fenetre-numero.test.js', 'hospitalisation-admin.test.js',
    'largeur.test.js', 'limites.test.js', 'panne.test.js', 'photos-3e-passe.test.js',
    'retour-balayage.test.js',
  ],
  [
    'admin-commande-en-retard.test.js', 'appel-4e-passe.test.js', 'appel-sombre.test.js', 'cloche-passe-4.test.js',
    'deux-familles.test.js', 'deux-fenetres.test.js', 'installer-navigateurs.test.js', 'lien-connexion.test.js',
    'notifs-historique.test.js', 'partage.test.js', 'payer-a-la-place.test.js', 'reseau-faible.test.js',
    'vieux-telephones-3.test.js',
  ],
  [
    'actions-fenetre.test.js', 'admin-payeur.test.js', 'badges.test.js', 'cloche-passe.test.js',
    'horsligne.test.js', 'listes-reessayer.test.js', 'mes-informations.test.js', 'mise-en-route.test.js',
    'offrir-admin.test.js', 'petits-defauts-photos.test.js', 'proches.test.js', 'que-faire.test.js',
    'raccrocher-tablette.test.js',
  ],
  [
    'admin-colis-en-route.test.js', 'admin-ideal.test.js', 'appel-perdu.test.js', 'boite-noire-touchers.test.js',
    'code-promo-gratuit.test.js', 'famille-profil-2e-passe.test.js', 'lancement-sans-reseau.test.js', 'notifications-2e-passe.test.js',
    'photos-multiples.test.js', 'proches-retour.test.js', 'reglages.test.js', 'tablette-arrivee.test.js',
    'wifi.test.js',
  ],
  [
    'admin-changements-surs.test.js', 'admin-journee.test.js', 'appel-coupe.test.js', 'appli-iphone.test.js',
    'cloche-passe-3.test.js', 'envois.test.js', 'forfait.test.js', 'navigateurs.test.js',
    'prevenir-familles.test.js', 'progression.test.js', 'renvoi.test.js', 'resiliation.test.js',
    'roles-etats-7e.test.js',
  ],
  [
    'acces.test.js', 'admin-hors-forfait.test.js', 'admin-tablette-perdue.test.js', 'appel-android.test.js',
    'changement-compte.test.js', 'connexion-passe-4.test.js', 'liens-invitation.test.js', 'ne-repond-pas.test.js',
    'notification-appel.test.js', 'sepa.test.js', 'sos-fin.test.js', 'sos-ordre.test.js',
    'verifier-camera.test.js',
  ],
  [
    'abonnement.test.js', 'admin-racheter.test.js', 'clavier-saisies.test.js', 'configurer.test.js',
    'deux-proches.test.js', 'enregistrer-changements.test.js', 'famille-profil-3e-passe.test.js', 'fichiers-appli-android.test.js',
    'messages-passe-4.test.js', 'offre-box.test.js', 'photos-envoi-clair.test.js', 'premier-jour-arrivee.test.js',
    'session-perdue.test.js',
  ],
];

const ici = __dirname;
const GLOB = 'scenarios/*.test.js';

function verifier() {
  const presents = fs.readdirSync(path.join(ici, 'scenarios')).filter((f) => f.endsWith('.test.js')).sort();
  const vus = new Map();
  const soucis = [];
  MORCEAUX.forEach((m, i) => m.forEach((f) => {
    if (vus.has(f)) soucis.push(`${f} est dans les morceaux ${vus.get(f)} et ${i + 1} (il tournerait deux fois)`);
    else vus.set(f, i + 1);
  }));
  for (const f of presents) if (!vus.has(f)) soucis.push(`${f} n'est dans aucun morceau (il ne tournerait pas) : l'ajouter dans tests/app-famille/morceaux.js`);
  for (const f of vus.keys()) if (!presents.includes(f)) soucis.push(`${f} est dans un morceau mais n'existe pas dans scenarios/`);
  if (soucis.length) {
    for (const s of soucis) console.error(`::error::${s}`);
    process.exit(1);
  }
  console.log(`${presents.length} scénarios, chacun dans exactement un des ${MORCEAUX.length} morceaux :`);
  MORCEAUX.forEach((m, i) => console.log(`  morceau ${i + 1} (${m.length}) : ${m.join(' ')}`));
}

function lancer(k) {
  verifier();
  const morceau = MORCEAUX[k - 1];
  if (!morceau) {
    console.error(`::error::Morceau ${k} inconnu (il y en a ${MORCEAUX.length}).`);
    process.exit(1);
  }
  const test = require('./package.json').scripts.test;
  if (!test.includes(GLOB)) {
    console.error(`::error::Le script « test » du package.json ne contient plus ${GLOB} : morceaux.js à mettre à jour.`);
    process.exit(1);
  }
  const fichiers = morceau.map((f) => `scenarios/${f}`).join(' ');
  console.log(`\nMorceau ${k}/${MORCEAUX.length} : ${morceau.length} scénarios.\n`);
  const opts = { cwd: ici, stdio: 'inherit' };
  try {
    execSync('node preparer.js', opts); // comme « pretest »
    execSync(test.replace(GLOB, fichiers), opts);
  } catch (e) {
    process.exit(e.status || 1);
  }
}

const [quoi, k] = process.argv.slice(2);
if (quoi === 'verifier') verifier();
else if (quoi === 'lancer' && /^\d+$/.test(k || '')) lancer(Number(k));
else if (quoi === 'nombre') console.log(MORCEAUX.length);
else {
  console.error('Usage : node morceaux.js verifier | lancer <K> | nombre');
  process.exit(2);
}
