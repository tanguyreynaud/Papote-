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

const MORCEAUX = [
  [
    'admin-colis-en-route.test.js', 'admin-tablette-perdue.test.js', 'admin-etat.test.js', 'admin-remplacement.test.js', 'admin-sim-installation.test.js',
    'changement-compte.test.js', 'deux-proches.test.js', 'envois.test.js', 'limites.test.js', 'natif.test.js',
    'proches.test.js', 'retrait-certain.test.js', 'connexion-passe-2.test.js', 'connexion-passe-3.test.js', 'connexion-passe-4.test.js', 'reglages.test.js', 'reseau.test.js', 'sos-ordre.test.js', 'sos-rappel.test.js',
  ],
  [
    'accueil.test.js', 'accueil-3e-passe.test.js', 'accueil-4e-passe.test.js', 'admin-hors-forfait.test.js', 'admin-journee.test.js', 'agenda.test.js',
    'alerte-pas-vue.test.js', 'badges.test.js', 'chat-aller.test.js', 'clavier-bas.test.js',
    'debordement.test.js', 'installation.test.js', 'largeur.test.js', 'mauvais-jours.test.js',
    'mes-informations.test.js', 'retour-balayage.test.js', 'wifi.test.js',
    'changer-famille-propre.test.js', // 31/12 (rien de commencé ne passe d'une famille à l'autre)
    'admin-panne-annulee.test.js', // 10/12 (lot v)
    'appels-sim-cloche.test.js', // 18/12 (appels SIM dans la cloche)
    'visionneuse-total.test.js', // 18/12 (vrai total de la visionneuse)
    'mise-a-jour.test.js', // 19/12 (mise à jour toute seule au retour à l'écran, ~30 s)
    'bucket-oublie.test.js', // 19/12 (réglage gardé sans bucket : relu)
    'appel-coupe.test.js', // 31/12 (appel coupé : « Rappeler » ; pas de réseau)
    'messages-ecran.test.js', 'messages-passe-3.test.js', 'messages-passe-4.test.js', 'photos-envoi-clair.test.js', // 31/12 (une passe par écran)
    'appel-sombre.test.js', // 25/12 (écrans d'appel en mode sombre)
  ],
  [
    'messages-preuve-2.test.js', // 26/12 (preuve en retard ou perdue)
    'abonnement.test.js', 'admin-sim-bloquee.test.js', 'appel-android.test.js', 'declaration.test.js',
    'liens-invitation.test.js', 'deconnexion.test.js', 'forfait.test.js', 'que-faire.test.js', 'horsligne.test.js',
    'mise-en-route.test.js', 'notifs-reconnexion.test.js', 'panne.test.js',
    'partage.test.js', 'retour.test.js', 'navigation-fluide.test.js', 'sans-rechargement.test.js',
    'connexion-payeur.test.js', // 09/12 (lot u)
    'premier-jour-arrivee.test.js', 'responsable-avant.test.js', // 31/12 (tablette arrivée : questions du responsable)
    'chez-papote.test.js', // 24/12 (statut « chez Papote » : relier, panne, colis repris)
    'admin-materiel-retouche.test.js', // 24/12 (« Matériel reçu » retouché après une carte refusée)
  ],
  [
    'videos-ecran.test.js', // 31/12 (une passe par écran)
    'sos-fin.test.js', 'messages-preuve.test.js', 'autorisations.test.js', 'boite-noire.test.js', 'premier-contact.test.js', 'photos-2e-passe.test.js', 'photos-3e-passe.test.js', 'photos-4e-passe.test.js', 'proches-attente.test.js', 'proches-retour.test.js', 'proches-4e-passe.test.js',
    'resiliation-responsables.test.js', 'resiliation.test.js',
    'photos-multiples.test.js', 'renvoi.test.js', 'reseau-parcours.test.js', 'boite-noire-touchers.test.js',
    'installer-navigateurs.test.js',
    'signaler.test.js',// 25/12 (applis à installer : signaler, masquer, effacer ses envois)
    'ecoute-reprise.test.js', 'rafraichir.test.js', // 29/12 (écoute rouverte après un refus, page rechargée)
  ],
  // 04/12 soir : 5e morceau (WebKit iPhone 15, morceau 3 coupé à 25 min tout vert, 84 essais verts, après les essais
  // d'interruptions et de réseau faible ; les quatre autres morceaux finissaient entre 19 et 20 min).
  [
    'interruptions.test.js', 'lien-connexion.test.js', 'plusieurs-proches.test.js', 'appels.test.js',
    'navigateurs.test.js', 'reseau-faible.test.js', 'appli-iphone.test.js', 'configurer.test.js',
    'progression.test.js', // 04/12, ~1 min 30
    'tablette-occupee.test.js', 'appel-croise.test.js', 'appel-perdu.test.js', 'appel-4e-passe.test.js', 'reglages-a-deux.test.js', 'reglages-deux-familles.test.js', 'deux-familles.test.js', 'reglages-reseau-lent.test.js', 'reglages-sos-pendant.test.js', 'tablette-arrivee.test.js', // vrai essai du 05/12, ~1 min 30 à eux deux
    'payer-a-la-place.test.js', // 09/12 (lot u)
    'panne-prorata-admin.test.js', // 29/12 (panne finie : rembourser les jours sans tablette ?)
    'hospitalisation-admin.test.js', // 24/12 (dates d'entrée et de sortie, mois déjà prélevé remboursé)
    'carte-payeur.test.js', // 24/12 (payeur changé dans l'admin : sa carte est demandée)
    'vieux-navigateur.test.js', // 10/12, Chromium seulement, ~1 min
  ],
  // 6e morceau (lot v, 10/12) : les 5 autres touchaient les 25 min sous WebKit (iPhone 15, morceau 3 coupé à 25 min).
  [
    'essai-son.test.js', // 29/12 (essai du son dans une seule fenêtre), ~1 min 30
    'actions-fenetre.test.js', // 29/12 (attente, échec, réponse dans la fenêtre)
    'chaine-commande.test.js', 'roles-etats.test.js', 'roles-etats-7e.test.js', 'clavier-7e.test.js',
    'vieux-telephones-3.test.js', // iPhone sans notifications, vidéo impossible, sonnerie, iPhone SE grands caractères, ~2 min
    // Venus du morceau 2 (iPhone 15 coupé à 25 min le 10/12, le 6e finissait en 5 min).
    'touchers.test.js', 'sepa.test.js', 'session-perdue.test.js', 'clavier-saisies.test.js',
    // Venus du morceau 3 (iPhone 15 coupé à 25 min tout vert, 79 essais en 23 min, le 10/12 au soir ; le 6e finissait en 12 min).
    'clavier-haut.test.js', 'depanner-debranchee.test.js',
    // 13/12 (lot z)
    'feuilles-glisser.test.js', 'notifications-reponse.test.js',
    'telecharger-mois.test.js', // 20/12 (ap41, Tout télécharger mois par mois)
    'petits-defauts-photos.test.js', // 23/12 (photo en grand, appui long, toast, barre du bas ; ~2 min)
    'ne-repond-pas.test.js', // 23/12 (« Réessayer » quand quelque chose ne répond pas)
  ],
  // 7e morceau (18/12) : l'étape « Confirmez votre numéro » (code SMS) rallonge chaque inscription ; morceaux 4 et 6
  // coupés à 25 min tout verts (run 50303148089), le 1 à 24 min. Les derniers de ces trois morceaux passent ici.
  [
    'tel-unique.test.js', 'webkit-liste.test.js',
    'horloge.test.js', 'notification-appel.test.js', 'appel-deux-familles.test.js', 'fichiers-appli-android.test.js', 'video-appli-android.test.js', 'session-effacee.test.js', 'admin-payeur.test.js',
    'notifications-2e-passe.test.js', 'fin-accueil.test.js',
    'raccrocher-tablette.test.js', 'retourner-camera.test.js', 'verifier-camera.test.js', 'voir-ecran.test.js',
    'enregistrer-changements.test.js', 'reglages-fenetres.test.js',
    'admin-changements-surs.test.js', 'deux-fenetres.test.js', 'qualite-visio.test.js', // 20/12 (lot 4, qualité des appels vidéo)
    // venus du 5 (24 min 49, run 50307550113)
    // venus du 2 (iPhone 15 au-delà de 35 min, run 51423605187) :
    'fenetre-numero.test.js', 'reactions.test.js', 'coeur-mamie.test.js',
    'retard-regle.test.js', // 29/12, déplacé du 5 le 30/12 (croisé coupé à 35 min) (arrêt pour impayé annoncé, puis retard réglé)
    'offrir-admin.test.js', // 25/12 (service offert à une famille abonnée, contrôle de nuit dans « À faire »)
  ],
  // 28/12 : 8e morceau. Avec 7, Chromium atteignait 34 min (le croisé coupe à 35) et WebKit iPhone 15 jusqu'à 42-45 min :
  // les derniers de chaque morceau y passent.
  [
    'sos.test.js',
    'listes-reessayer.test.js', // 31/12 (cinq lignes par liste, « Réessayer » partout)
    'reseau-muet.test.js', // 31/12 (3e passe : pas chargé n'est jamais dit vide, chaque « Réessayer » en vrai)
    'visionneuse-bout.test.js',
    'acces.test.js', 'noms-entiers.test.js',
    'badge-stockage.test.js',
    'vie-client.test.js', 'offre-box.test.js',
    'notifs-historique.test.js', 'cloche-passe.test.js', 'cloche-passe-3.test.js', 'cloche-passe-4.test.js',
    'suite-defilement.test.js',
    'lancement-sans-reseau.test.js', // 26/12 (ouverte sans internet, VPN allumé, ~2 min)
    'premiere-visite.test.js',
    'arrivee-pause.test.js', // 30/12 (arrivée dans une famille en pause ; tablette sortie de la famille)
    'vieux-safari.test.js',
    'admin-ideal.test.js',
    'admin-modifier-telephone.test.js',
    'gros-probleme.test.js',
    'hors-reseau.test.js',
    'messages-surs.test.js',
    'admin-racheter.test.js', // 28/12 (« Racheter » sur chaque article du stock)
    'admin-commande-en-retard.test.js', // 29/12 (« Commande … toujours pas reçue »)
    'perdue-volee.test.js', 'admin-rentabilite.test.js', 'admin-taches.test.js', 'prevenir-familles.test.js', // 29/12 (tablette perdue ou volée, 200 €)
    'code-promo-gratuit.test.js', // 30/12 (code promo tout gratuit dans l'appli)
    'famille-profil-2e-passe.test.js', // 31/12 (la famille et l'abonnement, à deux en même temps)
    'famille-profil-3e-passe.test.js', // 01/01 (deux familles : chaque question reste à la sienne)
    'famille-profil-4e-passe.test.js', // 01/01 (retour de la page de paiement, rôle retiré pendant une question)
    'admin-paiement-verifier.test.js', // 30/12 (paiement à vérifier avant l'envoi)
    'admin-paiement-conteste.test.js', // 30/12 (paiement contesté à la banque)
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
