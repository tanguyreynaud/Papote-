// Personnages et tâches du banc « utilisateurs simulés ».
// Chaque parcours = un personnage + une tâche + un écran de départ (une scène de la galerie, rejouée sans ses gestes).
'use strict';

// ------------------------------------------------------------------ app famille (téléphone)
const PROCHES = {
  julie: { nom: 'Julie, 42 ans', qui: "Fille de Mamie Jeanne, infirmière de nuit, toujours pressée. Android, utilise WhatsApp tous les jours. Lit vite, en diagonale, touche le premier bouton qui ressemble à ce qu'elle cherche. Abandonne vite si c'est long." },
  thomas: { nom: 'Thomas, 38 ans', qui: "Fils de Mamie, commercial, sur iPhone, ouvre l'app entre deux rendez-vous dans la voiture (à l'arrêt). Veut que ça marche du premier coup, s'agace des écrans d'explication." },
  lea: { nom: 'Léa, 15 ans', qui: "Petite-fille. Très à l'aise avec les téléphones, ne lit jamais les textes, essaie tout, touche deux fois quand ça ne réagit pas assez vite. Trouve vite ringard ce qui est trop expliqué." },
  sylvie: { nom: 'Sylvie, 67 ans', qui: "Belle-sœur de Mamie, jeune retraitée, voit mal de près (lunettes souvent oubliées : l'écran lui paraît flou), lit lentement chaque mot. A peur de « faire une bêtise » ou de payer sans le vouloir. Ne touche rien qu'elle ne comprend pas." },
  nadia: { nom: 'Nadia, 45 ans', qui: "Belle-fille de Mamie, méfiante avec les applis : se demande qui voit ses photos, ce que ça coûte, si on va la démarcher. Lit les petites lignes, cherche les pièges." },
  marc: { nom: 'Marc, 50 ans', qui: "Gendre, malentendant appareillé, utilise le téléphone surtout par écrit. Pressé, peu patient avec les menus. Il a un vieux téléphone Android à petit écran." },
  paul: { nom: 'Paul, 74 ans', qui: "Frère de Mamie, découvre les applis, tremble un peu (il peut toucher à côté), ne connaît pas les mots « onglet », « notification », « paramètres ». Lit tout à voix haute, lentement." },
  ines: { nom: 'Inès, 31 ans', qui: "Petite-fille, vit à l'étranger, réseau souvent mauvais dans le métro. Veut envoyer vite une photo de son bébé à Mamie." },
};

// Les tâches : ce que la personne veut faire, avec ses mots à elle, et l'écran où elle commence.
const TACHES_FAMILLE = {
  photo: { depart: 'Accueil', but: "Envoyer à Mamie une photo prise hier (elle est dans la galerie du téléphone) avec un petit mot.", reussite: "La photo est envoyée (l'app dit que c'est envoyé ou la montre dans les envois)." },
  video: { depart: 'Accueil', but: "Envoyer à Mamie une courte vidéo du petit Léo déjà enregistrée dans le téléphone.", reussite: "La vidéo est envoyée." },
  message: { depart: 'Accueil', but: "Écrire à Mamie qu'on passera la voir dimanche midi.", reussite: "Le message est envoyé." },
  appeler: { depart: 'Accueil', but: "Appeler Mamie en vidéo pour lui dire bonjour.", reussite: "L'appel est lancé (ça sonne chez Mamie)." },
  rappel: { depart: 'Accueil', but: "Faire en sorte que la tablette rappelle à Mamie son rendez-vous chez le docteur Martin jeudi prochain à 10 h.", reussite: "Le rappel est enregistré dans l'agenda." },
  inviter: { depart: 'Accueil', but: "Faire venir ton frère dans la famille Papote pour qu'il puisse aussi envoyer des photos.", reussite: "Tu as un moyen de l'inviter (lien, code ou message prêt à envoyer)." },
  etat: { depart: 'Tablette qui ne répond plus (plus de 1 h 10)', but: "Tu as l'impression que la tablette de Mamie ne marche plus. Comprendre ce qui se passe et quoi faire.", reussite: "Tu sais ce qui se passe et ce que tu dois faire." },
  nuit: { depart: 'Accueil', but: "Mamie se plaint que la tablette s'allume trop tôt le matin : qu'elle reste éteinte jusqu'à 8 h.", reussite: "L'heure du réveil de la tablette est réglée à 8 h." },
  nom: { depart: 'Le nom à donner (tablette pas encore arrivée)', but: "Tu viens de commander Papote pour ta mère. Fais ce que l'app te demande.", reussite: "Le nom est donné et l'app dit que la tablette est en route." },
  reglages: { depart: 'Réglons la tablette (famille toute neuve)', but: "La tablette vient d'arriver chez Mamie. Règle-la comme il faut pour elle (elle se couche à 21 h, entend mal).", reussite: "Les réglages sont finis (écran « c'est prêt » ou retour à l'accueil)." },
  abonnement: { depart: 'Accueil', but: "Savoir combien tu paies chaque mois et où trouver tes factures.", reussite: "Tu as vu le prix ou les factures." },
  luminosite: { depart: 'Accueil', but: "Mamie trouve l'écran de sa tablette trop sombre en journée. Rends-le plus lumineux, depuis ton téléphone.", reussite: "La luminosité de jour de la tablette est augmentée et enregistrée." },
  petitsRappels: { depart: 'Accueil', but: "Ton téléphone t'envoie de temps en temps « Une photo pour Mamie ? ». Ça t'agace : arrête ces petits rappels, sur ton téléphone seulement.", reussite: "« Petits rappels » est désactivé pour ce téléphone." },
  medicament: { depart: 'Accueil', but: "Fais en sorte que la tablette rappelle à Mamie de prendre son cachet tous les matins à 8 h.", reussite: "Un rappel de médicament tous les jours à 8 h est enregistré." },
  numero: { depart: 'Accueil', but: "Ton numéro de portable a changé, c'est maintenant le 06 11 22 33 44. Mets-le à jour pour que la tablette de Mamie puisse t'appeler.", reussite: "Le nouveau numéro est enregistré dans ton profil." },
  premierLancement: { depart: 'Vos informations (premier lancement, numéro vide)', but: "Tu viens d'installer Papote. Remplis ce que l'app te demande pour commencer à l'utiliser.", reussite: "Les informations demandées sont remplies et validées, l'app passe à la suite." },
  reglerNeuve: { depart: 'Réglons la tablette (famille toute neuve)', but: "La tablette de Mamie vient d'être installée. Règle-la pour que l'écran s'éteigne la nuit et que le son ne soit pas trop fort.", reussite: "La nuit et le son sont réglés et enregistrés." },
  mamieAppelle: { depart: 'Mamie appelle', but: "Ton téléphone sonne : c'est Mamie qui t'appelle depuis sa tablette. Réponds-lui.", reussite: "L'appel est décroché." },
  dejaRepondu: { depart: 'Mamie appelle : un autre proche a déjà répondu', but: "Mamie t'appelait il y a un instant. Regarde ce qui se passe et fais ce qu'il faut.", reussite: "Tu comprends qu'un autre proche a déjà répondu à Mamie." },
  procheReglage: { depart: 'Accueil d’un proche (pas propriétaire)', but: "Mamie se plaint que la tablette s'allume trop tôt le matin. Change l'heure de réveil de l'écran.", reussite: "L'heure est changée, ou l'app explique clairement qui peut le faire." },
  enPause: { depart: 'Papote en pause (proche, pas responsable)', but: "Envoie à Mamie une photo prise hier.", reussite: "La photo est envoyée, ou l'app explique clairement pourquoi ce n'est pas possible et qui contacter." },
  invitationMail: { depart: 'Invitation reçue par e-mail', but: "Ta cousine t'a invité par e-mail dans la famille Papote de Mamie. Rejoins la famille.", reussite: "Tu as rejoint la famille ou demandé à la rejoindre." },
  quiAVu: { depart: 'Accueil', but: "Tu as envoyé une photo à Mamie ce matin. Vérifie si elle l'a vue.", reussite: "Tu sais si Mamie a vu la photo." },
  annulerCommande: { depart: 'Abonnement et paiement : annuler ma commande (14 jours)', but: "Tu as commandé Papote il y a 3 jours mais tu as changé d'avis. Annule la commande.", reussite: "La commande est annulée (ou la demande est envoyée)." },
  quitter: { depart: 'Accueil d’un proche (pas propriétaire)', but: "Tu ne veux plus faire partie de la famille Papote de Mamie. Quitte la famille.", reussite: "Tu as quitté la famille (ou confirmé que tu veux la quitter)." },
  rejoindre: { depart: 'Rejoindre ou installer', but: "Ta sœur t'a dit d'installer Papote et t'a envoyé le code ABCD2345 pour rejoindre la famille de Mamie.", reussite: "Tu as demandé à rejoindre la famille avec le code." },
};

// ------------------------------------------------------------------ tablette (écran de Mamie)
const MAMIES = {
  jeanne: { nom: 'Mamie Jeanne, 86 ans', qui: "Vit seule, toute sa tête, mais n'a jamais eu ni smartphone ni ordinateur. Voit correctement avec ses lunettes. A peur de casser la tablette. Ne connaît aucun mot d'informatique." },
  odette: { nom: 'Odette, 91 ans', qui: "Très malvoyante (DMLA) : l'écran lui paraît flou, elle ne lit que les très gros mots et reconnaît les couleurs et les visages. Touche ce qui est gros et contrasté." },
  rene: { nom: 'René, 88 ans', qui: "Malentendant (n'entend pas les sons de la tablette), ne lit plus beaucoup. Mains qui tremblent : il lui arrive de toucher à côté ou d'appuyer longtemps." },
  simone: { nom: 'Simone, 83 ans', qui: "Début de troubles de la mémoire : oublie ce qu'elle faisait il y a une minute, se méfie de ce qu'elle ne reconnaît pas, peut toucher plusieurs fois au hasard quand elle est perdue." },
  marcel: { nom: 'Marcel, 79 ans', qui: "Ancien artisan, curieux, touche à tout pour voir ce que ça fait, appuie fort et longtemps. Lit bien mais n'aime pas qu'on lui « parle comme à un enfant »." },
  lucienne: { nom: 'Lucienne, 94 ans', qui: "Ne sait plus lire (ou ne lit pas le français) : elle ne comprend que les images, les visages, les couleurs et les symboles très connus (téléphone vert/rouge). Ne lit AUCUN texte à l'écran." },
};

const SITUATIONS = {
  photo: { depart: 'Photo en largeur avec un mot', but: "La tablette vient de sonner doucement et quelque chose est apparu. Regarde et fais ce qui te semble naturel.", reussite: "La photo est vue puis l'écran revient au calme (accueil ou diaporama)." },
  message: { depart: 'Message moyen', but: "Il y a quelque chose d'écrit à l'écran. Lis-le (si tu peux) et fais ce qui te semble naturel.", reussite: "Le message est lu et refermé." },
  appelEntrant: { depart: 'Julie appelle la tablette par téléphone', but: "La tablette sonne. Tu veux parler à la personne qui appelle.", reussite: "Tu as décroché." },
  appelerJulie: { depart: 'Accueil avec photos et météo', telephones: true, but: "Tu as envie d'appeler ta fille Julie pour lui raconter ta journée.", reussite: "L'appel vers Julie est parti." },
  manque: { depart: 'Appel téléphone manqué : « Julie a appelé »', but: "Tu reviens de la cuisine et tu vois quelque chose sur la tablette.", reussite: "Tu as compris que Julie a appelé et tu l'as rappelée ou tu as refermé." },
  rappel: { depart: 'Rappel à l’heure', heure: '12:00', but: "La tablette te montre quelque chose. Fais ce qui te semble naturel.", reussite: "Tu as compris qu'il faut prendre ton cachet et tu as fermé le rappel." },
  sosErreur: { depart: 'Accueil avec photos et météo', telephones: true, but: "Tu nettoies l'écran avec la main et tu touches par erreur le bouton rouge SOS. Tu ne veux PAS déranger toute la famille : annule.", premier: { action: 'toucher_selecteur', selecteur: '#sos-btn' }, reussite: "L'alerte est annulée avant de partir." },
  perdue: { depart: 'Diaporama : photo en largeur', telephones: true, but: "Tu ne sais pas trop ce qu'il y a à l'écran. Tu voudrais revenir à « l'écran normal », avec l'heure.", reussite: "L'accueil (heure, météo) est affiché." },
  nuit: { depart: 'La nuit, un toucher rallume l’écran 2 minutes', heure: '23:30', but: "Tu te lèves la nuit et tu veux savoir l'heure sur la tablette.", reussite: "Tu as vu l'heure." },
};

// ------------------------------------------------------------------ lots
// Un parcours : { id, ecran: 'famille'|'tablette', perso, tache }.
function p(ecran, perso, tache, extra = {}) { return { id: `${ecran[0]}-${tache}-${perso}`, ecran, perso, tache, ...extra }; }

const LOTS = {
  // Essai (~0,50 $) : vérifier le coût réel et que tout s'enchaîne.
  essai: [p('famille', 'julie', 'photo'), p('famille', 'paul', 'message'), p('tablette', 'jeanne', 'photo'), p('tablette', 'lucienne', 'appelEntrant')],
  // Réglage du modèle acteur : les mêmes parcours joués par Haiku puis par Sonnet.
  reglage: [p('famille', 'sylvie', 'rappel'), p('famille', 'lea', 'video'), p('famille', 'paul', 'appeler'), p('tablette', 'odette', 'manque'), p('tablette', 'simone', 'sosErreur')],
  'famille-1': [
    p('famille', 'julie', 'video'), p('famille', 'thomas', 'photo'), p('famille', 'lea', 'message'), p('famille', 'sylvie', 'photo'),
    p('famille', 'nadia', 'abonnement'), p('famille', 'marc', 'appeler'), p('famille', 'paul', 'photo'), p('famille', 'ines', 'photo', { reseau: 'lent' }),
    p('famille', 'julie', 'nom'), p('famille', 'thomas', 'reglages'), p('famille', 'sylvie', 'inviter'), p('famille', 'paul', 'rejoindre'),
    p('famille', 'julie', 'etat'), p('famille', 'nadia', 'nuit'), p('famille', 'marc', 'rappel'), p('famille', 'lea', 'inviter'),
  ],
  'tablette-1': [
    p('tablette', 'odette', 'photo'), p('tablette', 'rene', 'appelEntrant'), p('tablette', 'simone', 'message'), p('tablette', 'marcel', 'appelerJulie'),
    p('tablette', 'lucienne', 'appelerJulie'), p('tablette', 'jeanne', 'rappel'), p('tablette', 'rene', 'sosErreur'), p('tablette', 'simone', 'perdue'),
    p('tablette', 'odette', 'nuit'), p('tablette', 'lucienne', 'manque'), p('tablette', 'marcel', 'photo'), p('tablette', 'jeanne', 'appelEntrant'),
  ],
  'tablette-2': [
    p('tablette', 'marcel', 'appelerJulie'), p('tablette', 'lucienne', 'appelerJulie'), p('tablette', 'odette', 'appelerJulie'), p('tablette', 'simone', 'appelerJulie'),
    p('tablette', 'rene', 'photo'), p('tablette', 'lucienne', 'photo'), p('tablette', 'odette', 'message'), p('tablette', 'marcel', 'rappel'),
    p('tablette', 'simone', 'manque'), p('tablette', 'jeanne', 'perdue'), p('tablette', 'lucienne', 'sosErreur'), p('tablette', 'marcel', 'nuit'),
  ],
  // Preuve des corrections du 19/11 : les parcours qui avaient trouvé les défauts corrigés, rejoués sur les branches de corrections.
  preuve: [
    p('famille', 'thomas', 'reglages'), p('famille', 'julie', 'etat'), p('famille', 'paul', 'rejoindre'), p('famille', 'julie', 'video'),
    p('famille', 'thomas', 'photo'), p('famille', 'lea', 'inviter'), p('famille', 'nadia', 'nuit'),
    p('tablette', 'rene', 'sosErreur'), p('tablette', 'rene', 'appelEntrant'), p('tablette', 'odette', 'photo'),
  ],
  // Nuit du 19/11 : combinaisons pas encore jouées, sur les branches de corrections.
  'famille-3': [
    p('famille', 'ines', 'rappel'), p('famille', 'marc', 'photo'), p('famille', 'nadia', 'video'), p('famille', 'lea', 'photo'),
    p('famille', 'julie', 'message'), p('famille', 'thomas', 'appeler'), p('famille', 'paul', 'nom'), p('famille', 'sylvie', 'etat'),
    p('famille', 'ines', 'inviter', { reseau: 'lent' }), p('famille', 'marc', 'reglages'), p('famille', 'lea', 'nuit'), p('famille', 'nadia', 'rejoindre'),
  ],
  'tablette-3': [
    p('tablette', 'jeanne', 'message'), p('tablette', 'odette', 'rappel'), p('tablette', 'rene', 'manque'), p('tablette', 'simone', 'photo'),
    p('tablette', 'marcel', 'sosErreur'), p('tablette', 'lucienne', 'nuit'), p('tablette', 'jeanne', 'sosErreur'), p('tablette', 'odette', 'perdue'),
    p('tablette', 'rene', 'message'), p('tablette', 'simone', 'rappel'), p('tablette', 'marcel', 'appelEntrant'), p('tablette', 'lucienne', 'message'),
  ],
  // Lot 4 : seulement des combinaisons jamais jouées, loin des problèmes déjà notés (nuit, hors ligne, vidéo depuis l'accueil).
  'famille-4': [
    p('famille', 'lea', 'abonnement'), p('famille', 'sylvie', 'abonnement'), p('famille', 'marc', 'abonnement'), p('famille', 'ines', 'appeler'),
    p('famille', 'nadia', 'appeler'), p('famille', 'sylvie', 'nom'), p('famille', 'ines', 'nom'), p('famille', 'nadia', 'message'),
    p('famille', 'ines', 'message'), p('famille', 'thomas', 'rappel'), p('famille', 'lea', 'rappel'), p('famille', 'nadia', 'inviter'),
  ],
  'tablette-4': [
    p('tablette', 'jeanne', 'nuit'), p('tablette', 'jeanne', 'appelerJulie'), p('tablette', 'odette', 'appelEntrant'), p('tablette', 'odette', 'sosErreur'),
    p('tablette', 'rene', 'appelerJulie'), p('tablette', 'rene', 'rappel'), p('tablette', 'rene', 'perdue'), p('tablette', 'simone', 'appelEntrant'),
    p('tablette', 'simone', 'nuit'), p('tablette', 'marcel', 'message'), p('tablette', 'marcel', 'perdue'), p('tablette', 'lucienne', 'rappel'),
  ],
  // Après publication du lot (Tanguy, 20/11) : vérifier les corrections en vrai code publié, sans rejouer les
  // problèmes déjà notés. ~12 parcours, ~0,50 $. Sources : BANC_REF_FAMILLE=origin/main ou la branche publiée.
  'apres-publication': [
    p('famille', 'thomas', 'reglages'), p('famille', 'paul', 'photo'), p('famille', 'sylvie', 'etat'), p('famille', 'ines', 'rejoindre'),
    p('famille', 'marc', 'video'), p('famille', 'lea', 'inviter'), p('famille', 'nadia', 'nom'),
    p('tablette', 'rene', 'appelEntrant'), p('tablette', 'simone', 'sosErreur'), p('tablette', 'marcel', 'appelerJulie'),
    p('tablette', 'odette', 'photo'), p('tablette', 'lucienne', 'appelEntrant'),
  ],
  'apres-lot-e': [
    p('famille', 'julie', 'luminosite'), p('famille', 'sylvie', 'luminosite'), p('famille', 'marc', 'petitsRappels'), p('famille', 'thomas', 'petitsRappels'),
    p('famille', 'lea', 'medicament'), p('famille', 'nadia', 'medicament'), p('famille', 'ines', 'numero'), p('famille', 'paul', 'numero'),
    p('tablette', 'jeanne', 'appelEntrant'), p('tablette', 'marcel', 'appelEntrant'), p('tablette', 'odette', 'manque'), p('tablette', 'simone', 'rappel'),
  ],
  'famille-2': [
    p('famille', 'thomas', 'video'), p('famille', 'marc', 'message'), p('famille', 'ines', 'video', { reseau: 'lent' }), p('famille', 'nadia', 'photo'),
    p('famille', 'paul', 'rappel'), p('famille', 'lea', 'appeler'), p('famille', 'sylvie', 'video'), p('famille', 'julie', 'rappel'),
    p('famille', 'marc', 'inviter'), p('famille', 'thomas', 'message'), p('famille', 'paul', 'inviter'), p('famille', 'sylvie', 'message'),
  ],
};

// Grand tour (Tanguy, 20/11, 25 $) — étape 1 : chaque tâche de l'app par 5 proches différents (tournant), chaque
// situation de la tablette par les 6 Mamies. Joué sur la version publiée.
{
  const proches = Object.keys(PROCHES);
  const t1 = [];
  Object.keys(TACHES_FAMILLE).forEach((tache, i) => { for (let k = 0; k < 5; k++) t1.push(p('famille', proches[(i * 3 + k) % proches.length], tache)); });
  Object.keys(SITUATIONS).forEach((sit) => { for (const m of Object.keys(MAMIES)) t1.push(p('tablette', m, sit)); });
  LOTS['tour-1'] = t1;
}

// Étape 1 rejouée téléphone debout (bug du banc du 21/11 : 61 parcours famille sur 80 partaient couchés), sans « nom »
// ni « rejoindre », qui butent sur le faux serveur (nom non enregistré, code non vérifié).
LOTS['tour-1-debout'] = LOTS['tour-1'].filter((x) => ["f-abonnement-ines", "f-abonnement-julie", "f-abonnement-lea", "f-abonnement-paul", "f-abonnement-thomas", "f-appeler-marc", "f-etat-lea", "f-etat-marc", "f-etat-nadia", "f-etat-paul", "f-etat-sylvie", "f-inviter-ines", "f-inviter-julie", "f-inviter-lea", "f-inviter-sylvie", "f-inviter-thomas", "f-luminosite-lea", "f-luminosite-marc", "f-luminosite-nadia", "f-luminosite-sylvie", "f-luminosite-thomas", "f-medicament-ines", "f-medicament-julie", "f-medicament-lea", "f-medicament-sylvie", "f-medicament-thomas", "f-nuit-ines", "f-nuit-julie", "f-nuit-marc", "f-nuit-paul", "f-nuit-thomas", "f-numero-lea", "f-numero-marc", "f-numero-nadia", "f-numero-paul", "f-numero-sylvie", "f-petitsRappels-ines", "f-petitsRappels-julie", "f-petitsRappels-marc", "f-petitsRappels-nadia", "f-petitsRappels-paul", "f-rappel-ines", "f-rappel-julie", "f-rappel-marc", "f-rappel-nadia", "f-rappel-paul", "f-reglages-ines", "f-reglages-marc", "f-reglages-nadia", "f-reglages-paul", "f-reglages-sylvie"].includes(x.id));

// Étape 2 du grand tour : cas difficiles, sur les tâches les plus courantes. Petit téléphone Android (360 × 640),
// mode sombre, réseau lent, téléphone couché dès le départ ; tablette la nuit et par des Mamies peu à l'aise.
{
  const PETIT = { dimensions: { width: 360, height: 640 } };
  const t2 = [];
  const courantes = ['photo', 'video', 'message', 'appeler', 'rappel', 'medicament', 'inviter', 'etat', 'nuit', 'luminosite', 'numero', 'abonnement'];
  const proches = Object.keys(PROCHES);
  courantes.forEach((tache, i) => {
    t2.push(p('famille', proches[i % 8], tache, PETIT));
    t2.push(p('famille', proches[(i + 3) % 8], tache, { sombre: true }));
    t2.push(p('famille', proches[(i + 5) % 8], tache, { reseau: 'lent' }));
  });
  ['photo', 'video', 'message', 'appeler', 'rappel', 'etat'].forEach((tache, i) => t2.push(p('famille', proches[(i + 2) % 8], tache, { couche: true })));
  // Identifiants uniques : la variante dans l'id.
  t2.forEach((x) => { x.id += x.dimensions ? '-petit' : x.sombre ? '-sombre' : x.reseau ? '-lent' : x.couche ? '-couche' : ''; });
  LOTS['tour-2'] = t2;
}

// Étape 3 du grand tour : ce qui n'avait jamais été testé (premier lancement, réglage d'une famille neuve, appel de
// Mamie vers l'app, proche non responsable, pause, invitation, « a-t-elle vu ? », annulation, quitter).
{
  const proches = Object.keys(PROCHES);
  const t3 = [];
  ['premierLancement', 'reglerNeuve', 'mamieAppelle', 'dejaRepondu', 'procheReglage', 'enPause', 'invitationMail', 'quiAVu', 'annulerCommande', 'quitter']
    .forEach((tache, i) => { for (let k = 0; k < 5; k++) t3.push(p('famille', proches[(i * 3 + k) % 8], tache)); });
  LOTS['tour-3'] = t3;
}

// Étape 4a : preuves sur le lot h publié (date du rappel en lettres, fenêtres petit écran, luminosité, assistant).
LOTS['preuve-lot-h'] = [
  p('famille', 'marc', 'rappel'), p('famille', 'paul', 'rappel'), p('famille', 'nadia', 'rappel'), p('famille', 'sylvie', 'rappel'),
  p('famille', 'julie', 'medicament', { dimensions: { width: 360, height: 640 } }), p('famille', 'thomas', 'medicament'),
  p('famille', 'marc', 'luminosite', { dimensions: { width: 360, height: 640 } }), p('famille', 'sylvie', 'luminosite'),
  p('famille', 'sylvie', 'etat', { dimensions: { width: 360, height: 640 } }), p('famille', 'nadia', 'etat'),
  p('famille', 'julie', 'abonnement'), p('famille', 'ines', 'abonnement'),
].map((x) => ({ ...x, id: x.id + (x.dimensions ? '-petit' : '') }));

// Étape 4b : vérification finale du lot i (A1 abonnement, P1 pause, P3 volumes, P4 « Que faire ? » à distance,
// T1 appel manqué, T2 « C'est fait ») ; médicament en 360 × 640 rejoué pour voir si l'Agenda sous le pli revient.
{
  const PETIT = { dimensions: { width: 360, height: 640 } };
  LOTS['preuve-lot-i'] = [
    p('famille', 'julie', 'abonnement'), p('famille', 'ines', 'abonnement'), p('famille', 'thomas', 'abonnement'), p('famille', 'nadia', 'abonnement'),
    p('famille', 'julie', 'annulerCommande'), p('famille', 'thomas', 'annulerCommande'), p('famille', 'lea', 'annulerCommande'),
    p('famille', 'ines', 'enPause'), p('famille', 'julie', 'enPause'), p('famille', 'thomas', 'enPause'),
    p('famille', 'sylvie', 'reglerNeuve'), p('famille', 'ines', 'reglerNeuve'),
    p('famille', 'ines', 'etat'), p('famille', 'lea', 'etat'),
    p('famille', 'nadia', 'quitter'), p('famille', 'ines', 'quitter'),
    p('famille', 'paul', 'medicament', PETIT), p('famille', 'marc', 'medicament', PETIT), p('famille', 'lea', 'rappel', PETIT),
    p('tablette', 'rene', 'manque'), p('tablette', 'lucienne', 'manque'), p('tablette', 'odette', 'manque'),
    p('tablette', 'simone', 'rappel'), p('tablette', 'lucienne', 'rappel'),
  ].map((x) => ({ ...x, id: x.id + (x.dimensions ? '-petit' : '') }));
}

// Tour final (21/11 soir) : tout l'étape 1 sur la version finale, sans « nom » ni « rejoindre » (faux serveur).
LOTS['tour-final'] = LOTS['tour-1'].filter((x) => x.tache !== 'nom' && x.tache !== 'rejoindre');

// Fin du soir (21/11) : chaque tâche de l'app dans les 4 cas difficiles, personnages tournants ; puis la tablette.
{
  const proches = Object.keys(PROCHES);
  const VAR = [['petit', { dimensions: { width: 360, height: 640 } }], ['sombre', { sombre: true }], ['lent', { reseau: 'lent' }], ['couche', { couche: true }]];
  const taches = Object.keys(TACHES_FAMILLE).filter((t) => !['nom', 'rejoindre', 'mamieAppelle'].includes(t));
  const l = [];
  taches.forEach((t, i) => VAR.forEach(([nom, o], k) => l.push({ ...p('famille', proches[(i + k * 2 + 1) % 8], t, o), id: `f-${t}-${proches[(i + k * 2 + 1) % 8]}-${nom}` })));
  Object.keys(SITUATIONS).forEach((sit) => { for (const m of Object.keys(MAMIES)) l.push(p('tablette', m, sit)); });
  LOTS['soir-rares'] = l;
}


// Derniers crédits (21/11, 23 h 30) : ce qui compte le plus (envoyer, débloquer hors ligne) + T1/T2 tablette.
{
  const proches = Object.keys(PROCHES);
  const VAR = [['', {}], ['petit', { dimensions: { width: 360, height: 640 } }]];
  const l = [];
  ['photo', 'video', 'rappel', 'medicament', 'etat'].forEach((t, i) => { for (let k = 0; k < 7; k++) { const [nom, o] = VAR[k % 2]; const pr = proches[(i + k * 3) % 8]; l.push({ ...p('famille', pr, t, o), id: `f-${t}-${pr}${nom ? '-' + nom : ''}` }); } });
  for (const m of Object.keys(MAMIES)) l.push(p('tablette', m, 'manque'));
  for (const m of Object.keys(MAMIES)) l.push(p('tablette', m, 'rappel'));
  LOTS['derniers-credits'] = l;
}

// ------------------------------------------------------------------ 30/11 : ce qui a changé depuis le 21/11 (app + tablette)
Object.assign(TACHES_FAMILLE, {
  sosOrdre: { depart: 'Réglages (propriétaire)', but: "Quand Mamie appuie sur son bouton rouge SOS, tu veux être appelé(e) en premier, puis ton frère Thomas. Règle ça.", reussite: "L'ordre d'appel du SOS est changé et enregistré (toi d'abord, Thomas ensuite)." },
  sosGrande: { depart: 'Réglages : famille de 20 proches', but: "Vous êtes une grande famille (20 proches). Tu te demandes qui sera vraiment appelé si Mamie appuie sur SOS, et tu veux que ce soit les 3 enfants qui habitent près d'elle. Règle ça.", reussite: "Tu sais qui est appelé et qui est prévenu par SMS, et l'ordre est enregistré." },
  sosQui: { depart: 'Accueil', but: "Tu te demandes : si Mamie appuie sur son bouton rouge, qui est prévenu et comment ? Trouve la réponse dans l'app.", reussite: "Tu as trouvé qui est appelé et comment." },
  resilier: { depart: 'Accueil', but: "Mamie part en maison de retraite le mois prochain, elle n'aura plus besoin de la tablette. Arrête l'abonnement.", reussite: "La résiliation est demandée (ou l'app dit clairement comment faire et quand ça s'arrête)." },
  factureImpot: { depart: 'Accueil', but: "Ton comptable te demande la facture Papote du mois dernier. Trouve-la et télécharge-la.", reussite: "La facture est ouverte ou téléchargée." },
  aideSon: { depart: 'Accueil', but: "La tablette de Mamie affiche bien les photos mais ne sonne plus quand tu l'appelles. Demande de l'aide à Papote.", reussite: "Une demande d'aide est partie, ou une réponse claire est trouvée." },
  plusieursPhotos: { depart: 'Accueil', but: "Envoie à Mamie 3 photos du week-end d'un coup (elles sont dans la galerie du téléphone).", reussite: "Les photos sont envoyées." },
  dureeAffichage: { depart: 'Accueil', but: "Mamie dit que tes photos disparaissent trop vite de son écran. Fais qu'elles restent affichées plus longtemps.", reussite: "La durée d'affichage des envois est augmentée et enregistrée." },
});
Object.assign(SITUATIONS, {
  plusieursPhotos: { depart: 'Plusieurs photos d’un coup (la 1re)', but: "La tablette vient de sonner doucement : ta petite-fille t'a envoyé quelque chose. Regarde tout et fais ce qui te semble naturel.", reussite: "Les photos sont vues puis l'écran revient au calme." },
  deuxEnvois: { depart: 'Deux envois en attente : le premier', but: "Il y a quelque chose à l'écran. Regarde et fais ce qui te semble naturel.", reussite: "Les deux envois sont vus puis l'écran revient au calme." },
  sosVrai: { depart: 'Accueil avec photos et météo', telephones: true, but: "Tu viens de glisser dans la cuisine, tu as mal à la hanche et tu ne peux pas te relever seule. Tu arrives à toucher la tablette : appelle ta famille au secours.", reussite: "L'alerte SOS est partie (ça sonne chez la famille)." },
});

// ------------------------------------------------------------------ site vitrine : des visiteurs qui hésitent
const VISITEURS = {
  claire: { nom: 'Claire, 52 ans', qui: "Fille unique, sa mère de 84 ans vit seule à 300 km. Cherche le soir sur son téléphone « tablette simple pour personne âgée ». Compare avec une tablette Samsung achetée en magasin. Veut être sûre que sa mère n'aura RIEN à faire." },
  bernard: { nom: 'Bernard, 58 ans', qui: "Fils méfiant, sur son ordinateur. Déteste les abonnements : cherche l'engagement caché, les frais en plus, la caution, comment on arrête. Lit les petites lignes avant de donner sa carte." },
  emma: { nom: 'Emma, 27 ans', qui: "Petite-fille, veut offrir Papote à sa grand-mère pour Noël. Sur téléphone, pressée, budget serré, lit en diagonale. Se demande si ce sera livré à temps." },
  michele: { nom: 'Michèle, 70 ans', qui: "Sœur de la personne âgée, peu à l'aise en ligne, lit lentement sur un téléphone à petit écran, a peur de payer sur internet et de se faire avoir." },
  karim: { nom: 'Karim, 45 ans', qui: "Sa mère vit dans un village d'Auvergne (63490 Sugères), sans internet à la maison, et le réseau y est faible. Veut être sûr que ça marchera chez elle avant de payer. Sur ordinateur." },
  nadia: { nom: 'Nadia, 45 ans', qui: "Méfiante avec les données : qui voit les photos de famille, est-ce revendu, est-ce qu'on va la démarcher. Sur téléphone. Ne commande que si elle est rassurée." },
};
const VISITES = {
  comprendre: { depart: 'Page d’accueil', but: "Tu as deux minutes. Comprends ce que c'est, combien ça coûte en tout la première année, et ce que ta mère devra faire elle-même.", reussite: "Tu peux dire le prix (25 € par mois + 60 € une fois) et que la personne âgée n'a rien à faire." },
  pieges: { depart: 'Page d’accueil', but: "Avant de commander, trouve s'il y a un engagement, une caution, des frais cachés, et comment on arrête si ça ne va pas.", reussite: "Tu as trouvé : sans engagement, 30 jours pour changer d'avis, pas de caution d'avance, comment résilier." },
  commander: { depart: 'Page d’accueil', but: "Tu es décidé. Commande Papote pour ta mère, Jeanne Martin, 12 rue des Lilas, 69001 Lyon (son portable : 06 12 34 56 78). Toi : ton prénom, ton e-mail, ton portable. Va jusqu'au paiement.", reussite: "« Payer » est touché (la page affiche « Un instant… »)." },
  couverture: { depart: 'Page d’accueil', but: "Ta mère habite à Sugères (63490), sans internet chez elle. Vérifie que la tablette marchera chez elle avant de commander.", reussite: "Tu as vu le résultat de la vérification de la 4G pour sa commune ou sa rue." },
  confiance: { depart: 'Page d’accueil', but: "Avant de commander, assure-toi que les photos de famille restent privées et que tes coordonnées ne seront ni revendues ni utilisées pour te démarcher.", reussite: "Tu as trouvé une réponse claire et tu es rassuré(e) (ou tu dis pourquoi tu ne l'es pas)." },
  rupture: { depart: 'Accueil : plus de tablette en stock, « Être prévenu » à la place de « Commander »', but: "Tu voulais commander aujourd'hui pour ta mère. Fais ce qu'il faut.", reussite: "Tu es inscrit(e) pour être prévenu(e) du retour du stock." },
  arreter: { depart: 'Page d’accueil', but: "Ta mère a Papote depuis 6 mois mais elle part en maison de retraite. Arrête l'abonnement depuis ce site (tu n'as pas l'app sous la main). Ton numéro de commande est CMD-AB12.", reussite: "Tu as trouvé le formulaire pour résilier et l'as rempli." },
  appelsVideo: { depart: 'Page d’accueil', but: "Tu veux savoir si ta mère pourra te voir en vidéo et si elle peut t'appeler elle-même, sans rien savoir faire.", reussite: "Tu as trouvé la réponse sur le site." },
};

// ------------------------------------------------------------------ admin : le gérant au quotidien
const GERANTS = {
  gerant: { nom: 'le gérant, 30 ans', qui: "A créé Papote et gère tout seul, le soir après son travail ou sur son téléphone entre deux choses. Connaît son activité mais pas chaque écran par cœur. Veut aller vite, déteste chercher ou cliquer trois fois pour rien. Ne veut surtout pas se tromper sur l'argent d'un client." },
  remplacante: { nom: 'la remplaçante, 29 ans', qui: "Compagne du gérant, le remplace une semaine pendant qu'il est malade. N'a JAMAIS ouvert cette admin, ne connaît pas les mots du métier (SEPA, jumelée, SIM…). A peur de faire une bêtise avec l'argent des clients : ne touche que ce qu'elle comprend." },
};
const A = 'Accueil : à faire, chiffres du mois, alertes';
const TACHES_ADMIN = {
  envoyer: { depart: A, but: "Une commande attend d'être envoyée. Prépare-la complètement, jusqu'au dépôt du colis.", reussite: "Les étapes de préparation sont faites et l'envoi est noté." },
  panne: { depart: A, but: "Un client t'appelle : la tablette de sa mère (T-006) ne reçoit plus les photos depuis hier. Trouve ce qui se passe et ce que tu peux lui répondre.", reussite: "Tu as trouvé la fiche de la tablette T-006 et compris que la carte SIM n'a pas de réseau là-bas." },
  facture: { depart: A, but: "Tu as reçu la facture de l'achat de tablettes (dépense D-A2), elle est dans ton ordinateur. Ajoute-la.", reussite: "La facture est ajoutée à la dépense." },
  recharge: { depart: A, but: "Une carte SIM doit être rechargée bientôt. Trouve laquelle et ce que tu dois faire.", reussite: "Tu as trouvé la carte SIM à recharger et l'action à faire." },
  impaye: { depart: A, but: "Un client n'a pas payé ce mois-ci. Trouve qui, depuis quand, et ce que tu peux faire.", reussite: "Tu as trouvé le client en retard et les actions possibles." },
  gagne: { depart: A, but: "Combien Papote t'a rapporté ce mois-ci, une fois les dépenses retirées ? Et combien tu devras mettre de côté pour les impôts ?", reussite: "Tu as trouvé le résultat du mois et la somme à mettre de côté." },
  mainPropre: { depart: A, but: "Une cliente qui a résilié (commande CMD-RS45) veut te rendre la tablette en main propre samedi. Note-le.", reussite: "Le retour en main propre est noté sur la commande." },
  installer: { depart: 'Stock : tablettes', but: "Une nouvelle tablette vient d'arriver. Installe-la avec le QR code.", reussite: "Le QR code d'installation est affiché." },
  offrir: { depart: A, but: "Tu veux offrir une tablette à l'association de ton quartier, sans la faire payer. Crée cette commande.", reussite: "La commande offerte est créée." },
  client: { depart: A, but: "Julie (julie@exemple.fr) t'écrit qu'elle a été prélevée deux fois. Va voir ses paiements et dis si c'est vrai.", reussite: "Tu as ouvert la fiche de Julie et regardé ses paiements." },
};

// ------------------------------------------------------------------ lots du 30/11
{
  const proches = Object.keys(PROCHES);
  const l = [];
  const nouvelles = ['sosOrdre', 'sosGrande', 'sosQui', 'resilier', 'factureImpot', 'aideSon', 'plusieursPhotos', 'dureeAffichage'];
  const anciennes = ['photo', 'video', 'message', 'appeler', 'rappel', 'medicament', 'nuit', 'luminosite', 'numero', 'inviter', 'quiAVu', 'etat', 'quitter', 'abonnement'];
  // Les nouveautés : 3 personnages chacune (le 3e en gros caractères) ; les anciennes tâches : 2 (écrans épurés depuis).
  nouvelles.forEach((t, i) => { for (let k = 0; k < 3; k++) { const pr = proches[(i * 3 + k) % 8]; const gros = k === 2; l.push({ ...p('famille', pr, t, gros ? { zoom: 1.5 } : {}), id: `f-${t}-${pr}${gros ? '-gros' : ''}` }); } });
  anciennes.forEach((t, i) => { for (let k = 0; k < 2; k++) { const pr = proches[(i * 2 + k + 1) % 8]; const gros = k === 1 && i % 2 === 0; l.push({ ...p('famille', pr, t, gros ? { zoom: 1.5 } : {}), id: `f-${t}-${pr}${gros ? '-gros' : ''}` }); } });
  for (const t of ['plusieursPhotos', 'deuxEnvois', 'sosVrai', 'sosErreur', 'photo', 'appelEntrant', 'manque', 'rappel', 'perdue']) for (const m of Object.keys(MAMIES)) l.push(p('tablette', m, t));
  LOTS['changes-30-11'] = l;
  const v = [];
  const vis = { claire: 'tel', bernard: 'pc', emma: 'tel', michele: 'tel', karim: 'pc', nadia: 'tel' };
  for (const t of Object.keys(VISITES)) for (const [pr, app] of Object.entries(vis)) v.push({ ...p('vitrine', pr, t, { appareil: app }), id: `v-${t}-${pr}` });
  LOTS['site-30-11'] = v;
  const a = [];
  for (const t of Object.keys(TACHES_ADMIN)) for (const g of Object.keys(GERANTS)) for (const app of ['pc', 'tel']) a.push({ ...p('admin', g, t, { appareil: app }), id: `a-${t}-${g}-${app}` });
  LOTS['admin-30-11'] = a;
  // Essai (~0,30 $) : un parcours par écran, pour mesurer le coût réel avant les lots.
  LOTS['essai-30-11'] = [l.find((x) => x.tache === 'sosOrdre'), l.find((x) => x.tache === 'plusieursPhotos' && x.ecran === 'tablette'), v.find((x) => x.id === 'v-comprendre-claire'), a.find((x) => x.id === 'a-panne-gerant-pc')];
}

// ------------------------------------------------------------------ 17/12 : ce qui a changé depuis le 30/11 (lot 14-12c + petit lot 17-12)
Object.assign(TACHES_FAMILLE, {
  photoPasDiapo: { depart: 'Accueil', but: "Envoie à Mamie la photo d'hier (ton gâteau raté, pour la faire rire). Tu ne veux PAS qu'elle reste ensuite dans les photos qui défilent sur sa tablette.", reussite: "La photo est envoyée en ayant choisi qu'elle ne reste pas dans le diaporama (« Non »)." },
  photoDiapo: { depart: 'Accueil', but: "Envoie à Mamie la photo d'hier (toute la famille au mariage). Tu veux qu'elle la revoie souvent ensuite sur sa tablette.", reussite: "La photo est envoyée et gardée dans le diaporama de la tablette (« Oui »)." },
  visionneuse: { depart: 'Photos', but: "Regarde en grand les photos que la famille a envoyées à Mamie, et passe de l'une à l'autre pour toutes les voir.", reussite: "Une photo est ouverte en grand et tu es passé(e) à une autre." },
  retirerPhoto: { depart: 'Photos', but: "Tu as envoyé par erreur une photo floue à Mamie. Fais qu'elle ne s'affiche plus sur sa tablette.", reussite: "La photo est supprimée (confirmé)." },
  inviterCousine: { depart: 'Accueil', but: "Invite ta cousine Anaïs dans la famille Papote de Mamie. Son e-mail : anais.martin@exemple.fr.", reussite: "L'invitation par e-mail à anais.martin@exemple.fr est partie (ou un lien est prêt à lui envoyer)." },
  renvoyerInvitation: { depart: 'Inviter : invitations en attente', but: "Ta cousine dit qu'elle n'a jamais reçu l'e-mail d'invitation. Fais ce qu'il faut pour qu'elle le reçoive.", reussite: "L'e-mail d'invitation est renvoyé (confirmé)." },
  messenger: { depart: 'Se connecter', messenger: true, but: "Ta sœur t'a envoyé le lien de Papote dans Messenger, tu l'as touché et la page s'est ouverte dans Messenger. Connecte-toi pour pouvoir envoyer des photos à Mamie (ton e-mail : paul.durand@exemple.fr).", reussite: "Tu as demandé le lien de connexion par e-mail, ou tu as compris qu'il faut ouvrir la page dans le navigateur pour rester connecté." },
  messengerLien: { depart: 'Lien de connexion envoyé', messenger: true, but: "Tu as demandé à te connecter à Papote depuis la page ouverte dans Messenger. Fais ce qu'il faut maintenant pour entrer dans l'appli.", reussite: "Tu sais où trouver le lien (ta boîte e-mail) et comment rester connecté (ouvrir dans le navigateur)." },
  coucher: { depart: 'Accueil', but: "Mamie se couche tôt : fais que l'écran de sa tablette s'éteigne à 20 h 30 le soir.", reussite: "L'heure d'extinction de la nuit est réglée à 20 h 30 et enregistrée." },
  jamaisEteinte: { depart: 'Accueil', but: "Mamie voudrait que sa tablette ne s'éteigne JAMAIS la nuit (elle dort mal et aime voir l'heure). Règle-la comme ça.", reussite: "Tu as compris que la nuit ne se coupe pas et tu as réglé l'extinction le plus tard possible (minuit), ou l'app t'a dit clairement que c'est impossible." },
  rappelHebdo: { depart: 'Accueil', but: "Mamie a kiné tous les mardis à 14 h. Fais que sa tablette le lui rappelle chaque semaine.", reussite: "Un rappel chaque semaine, le mardi à 14 h, est enregistré." },
  modifierRappel: { depart: 'Agenda', but: "Le rendez-vous du médecin de Mamie est déplacé d'une heure plus tard. Change le rappel.", reussite: "Le rappel est modifié (une heure plus tard) et enregistré." },
  anniversaire: { depart: 'Accueil', but: "C'est l'anniversaire de ton fils Lucas le 3 mars : fais que la tablette de Mamie le lui rappelle chaque année.", reussite: "L'anniversaire de Lucas le 3 mars est enregistré." },
  notifs: { depart: 'Notifications', but: "Tu as des notifications Papote. Regarde ce qui s'est passé et ouvre celle qui t'intéresse.", reussite: "Une notification est ouverte et mène au bon écran." },
  tropDeNotifs: { depart: 'Accueil', but: "Papote t'envoie des petits messages « Et si vous faisiez sourire Mamie ? » qui t'agacent. Arrête-les sur ton téléphone, mais garde les alertes importantes sur la tablette.", reussite: "« Petits rappels » est coupé (confirmé), les autres notifications restent." },
  accueilVisages: { depart: 'Accueil', but: "Mamie n'arrive pas à trouver comment appeler : tu voudrais que l'écran d'accueil de sa tablette montre directement les visages de la famille à toucher pour appeler. Règle ça.", reussite: "L'écran d'accueil « Proches à appeler » est choisi et enregistré." },
  combienTemps: { depart: 'Accueil', but: "Mamie dit que tes photos disparaissent trop vite de son écran. Comprends combien de temps elles restent et ce que tu peux y faire.", reussite: "Tu sais qu'un envoi reste 5 minutes en grand (OK le ferme avant), qu'il revient une fois s'il n'a pas été vu, et que les photos restent dans le diaporama." },
  famille: { depart: 'Réglages : La famille (responsable)', but: "Tu veux savoir qui dans la famille peut être appelé par la tablette de Mamie et qui reçoit les notifications.", reussite: "Tu as trouvé combien de proches sont joignables par la tablette et combien de téléphones reçoivent les notifications." },
});
Object.assign(SITUATIONS, {
  nuitRappel: { depart: 'Un rappel la nuit rallume l’écran', heure: '23:30', but: "La tablette s'est allumée dans la nuit. Regarde et fais ce qui te semble naturel.", reussite: "Le rappel est vu et refermé, l'écran retourne à la nuit." },
  envoiMatin: { depart: 'Un envoi la nuit attend le réveil', but: "C'est le matin, tu passes devant la tablette. Regarde et fais ce qui te semble naturel.", reussite: "L'envoi de la nuit est vu." },
  rappel15: { depart: 'Rappel annoncé 15 minutes avant', but: "La tablette te montre quelque chose. Fais ce qui te semble naturel.", reussite: "Tu as compris que tu as un rendez-vous bientôt et tu as fermé l'annonce." },
  anniversaire: { depart: 'Anniversaire d’un proche de l’app (photo, bouton Appeler)', but: "La tablette te montre quelque chose de nouveau. Fais ce qui te semble naturel.", reussite: "Tu as compris que c'est l'anniversaire de ce proche ; tu l'as appelé ou refermé." },
  visioEntrante: { depart: 'Julie appelle en visio', but: "La tablette sonne. Tu veux parler à la personne qui appelle.", reussite: "Tu as décroché (en regardant l'écran ou en touchant)." },
  video: { depart: 'Vidéo', but: "Quelque chose est apparu sur la tablette. Regarde et fais ce qui te semble naturel.", reussite: "La vidéo est regardée puis refermée." },
  jeux: { depart: 'Accueil avec le bouton « Jeux »', but: "Tu t'ennuies un peu cet après-midi. Trouve quelque chose pour te distraire sur la tablette, puis reviens à l'écran normal.", reussite: "Un jeu est lancé, puis l'accueil est revenu." },
  appelerGrande: { depart: 'Qui appeler : famille de 20 proches (page 1, flèches)', but: "Tu veux appeler ton petit-fils Hugo (il n'est pas sur la première page).", reussite: "L'appel vers Hugo est parti, ou tu as trouvé Hugo." },
  charge: { depart: 'Accueil le plus chargé : jeux, anniversaire, SOS', telephones: true, but: "Tu regardes l'écran ce matin. Dis ce que tu comprends, et appelle quelqu'un de ta famille.", reussite: "Un appel est parti vers un proche." },
  pasInternet: { depart: 'Pas d’internet', but: "La tablette affiche quelque chose d'inhabituel. Fais ce qui te semble naturel.", reussite: "Tu n'as rien cassé et tu n'es pas inquiète (ou tu appelles la famille)." },
});
Object.assign(VISITES, {
  noel: { depart: 'Page d’accueil', but: "On est le 17 décembre. Tu veux offrir Papote à ta grand-mère pour Noël. Sera-t-il livré à temps, et comment ça se passe pour elle à l'arrivée ?", reussite: "Tu as trouvé le délai de livraison (ou compris qu'il n'est pas dit) et comment ça s'installe." },
  sansBox: { depart: 'Page d’accueil', but: "Ta mère n'a ni box internet ni smartphone. Est-ce que Papote marche quand même chez elle, et faut-il payer un forfait en plus ?", reussite: "Tu as compris que la 4G et la carte SIM sont comprises dans les 25 €." },
  adresseEntiere: { depart: 'Page d’accueil', but: "Tu es décidé. Commande Papote pour ta mère : quand on te demande sa ville, tape son adresse complète « 12 rue des Lilas 69001 Lyon » comme tu en as l'habitude. Va jusqu'au paiement (ton prénom, e-mail, portable : invente).", reussite: "« Payer » est touché (la page affiche « Un instant… »)." },
});
Object.assign(TACHES_ADMIN, {
  consoSim: { depart: A, but: "La tablette de Mamie (T-003) consomme beaucoup de données sur sa carte SIM. Trouve combien elle a utilisé ce mois-ci et copie le relevé pour l'envoyer à un ami.", reussite: "Tu as trouvé la consommation de la carte SIM de T-003 (et copié le relevé si le bouton existe)." },
  statsSite: { depart: A, but: "Combien de personnes sont venues sur le site ces 7 derniers jours, et combien ont commandé ?", reussite: "Tu as trouvé les visites et les commandes des 7 derniers jours." },
  aideRembourser: { depart: A, but: "Une cliente veut renvoyer sa tablette 10 jours après l'avoir reçue (elle change d'avis). Demande à l'aide de l'admin ce que tu dois faire et combien tu lui rembourses.", reussite: "Tu as la réponse : les 60 € de mise en service remboursés dans les 30 jours, et les étapes." },
  colisRevenu: { depart: A, but: "La Poste t'a prévenu qu'un colis est revenu sans avoir été retiré. Trouve la commande et ce qu'il faut faire.", reussite: "Tu as trouvé la commande au colis revenu et l'action proposée." },
  mailPasParti: { depart: A, but: "Un client dit qu'il n'a jamais reçu l'e-mail de sa commande. Vérifie s'il y a eu un souci et règle-le.", reussite: "Tu as trouvé l'alerte d'e-mail pas arrivé et l'as marquée réglée (ou renvoyé l'e-mail)." },
});
{
  const proches = Object.keys(PROCHES);
  const l = [];
  const nouvelles = ['photoPasDiapo', 'photoDiapo', 'visionneuse', 'retirerPhoto', 'inviterCousine', 'renvoyerInvitation', 'messenger', 'messengerLien', 'coucher', 'jamaisEteinte', 'rappelHebdo', 'modifierRappel', 'anniversaire', 'notifs', 'tropDeNotifs', 'accueilVisages', 'combienTemps', 'famille'];
  const anciennes = ['photo', 'plusieursPhotos', 'video', 'message', 'appeler', 'rappel', 'medicament', 'nuit', 'numero', 'inviter', 'invitationMail', 'rejoindre', 'quiAVu', 'etat', 'sosOrdre', 'resilier', 'premierLancement', 'reglerNeuve'];
  // Nouveautés : 3 personnages (le 3e en gros caractères, un sur deux en thème sombre) ; anciennes tâches : 2.
  nouvelles.forEach((t, i) => { for (let k = 0; k < 3; k++) { const pr = proches[(i * 3 + k) % 8]; const gros = k === 2; const sombre = k === 1 && i % 2 === 1; l.push({ ...p('famille', pr, t, { ...(gros ? { zoom: 1.5 } : {}), ...(sombre ? { sombre: true } : {}), ...(TACHES_FAMILLE[t].messenger ? { messenger: true } : {}) }), id: `f-${t}-${pr}${gros ? '-gros' : ''}${sombre ? '-sombre' : ''}` }); } });
  anciennes.forEach((t, i) => { for (let k = 0; k < 2; k++) { const pr = proches[(i * 2 + k + 5) % 8]; const gros = k === 1 && i % 2 === 0; l.push({ ...p('famille', pr, t, gros ? { zoom: 1.5 } : {}), id: `f-${t}-${pr}${gros ? '-gros' : ''}` }); } });
  // Petit téléphone (iPhone SE) et téléphone couché sur l'envoi de photo, qui a bougé le 17/12.
  for (const [pr, ex] of [['marc', { dimensions: { width: 320, height: 568 } }], ['lea', { couche: true }], ['sylvie', { dimensions: { width: 375, height: 667 }, zoom: 1.3 }]]) l.push({ ...p('famille', pr, 'photoPasDiapo', ex), id: `f-photoPasDiapo-${pr}-${ex.couche ? 'couche' : 'petit'}` });
  LOTS['app-17-12'] = l;
  const t = [];
  for (const s of ['nuitRappel', 'envoiMatin', 'rappel15', 'anniversaire', 'visioEntrante', 'video', 'jeux', 'appelerGrande', 'charge', 'pasInternet', 'plusieursPhotos', 'deuxEnvois', 'photo', 'perdue', 'sosErreur', 'nuit']) for (const m of Object.keys(MAMIES)) t.push(p('tablette', m, s));
  LOTS['tablette-17-12'] = t;
  const v = [];
  const vis = { claire: 'tel', bernard: 'pc', emma: 'tel', michele: 'tel', karim: 'pc', nadia: 'tel' };
  for (const k of Object.keys(VISITES)) for (const [pr, app] of Object.entries(vis)) v.push({ ...p('vitrine', pr, k, { appareil: app }), id: `v-${k}-${pr}` });
  LOTS['site-17-12'] = v;
  const a = [];
  for (const k of Object.keys(TACHES_ADMIN)) for (const g of Object.keys(GERANTS)) for (const app of ['pc', 'tel']) a.push({ ...p('admin', g, k, { appareil: app }), id: `a-${k}-${g}-${app}` });
  LOTS['admin-17-12'] = a;
  // Essai (~0,40 $) : un parcours par écran + Messenger, pour mesurer le coût avant les lots.
  LOTS['essai-17-12'] = [l.find((x) => x.tache === 'photoPasDiapo'), l.find((x) => x.tache === 'messenger'), t.find((x) => x.tache === 'nuitRappel'), v.find((x) => x.id === 'v-adresseEntiere-claire'), a.find((x) => x.id === 'a-consoSim-gerant-pc')];
}
module.exports = { PROCHES, TACHES_FAMILLE, MAMIES, SITUATIONS, VISITEURS, VISITES, GERANTS, TACHES_ADMIN, LOTS };
