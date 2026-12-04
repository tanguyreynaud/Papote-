// Espace d'administration, partie gestion : navigation entre les sections, accueil « À faire »,
// commandes, stock de tablettes, factures et comptabilité. Tout passe par les fonctions serveur
// gestion* (functions/gestion.js) : l'argent vient de Stripe, le stock et les dépenses de Firestore.
// Les factures déposées sont lues automatiquement (gestionLireFacture) pour préremplir les fiches.
// La connexion et les sections familles, envois et maintenance sont dans admin.js.
// Rangé par chapitres le 04/12 (dossier gestion/). Ce fichier charge les bibliothèques puis les chapitres, dans
// l'ordre d'avant : ne pas changer cet ordre. Nouveau chapitre : l'ajouter ici, dans les modulepreload de la page,
// et dans PRECACHE (web/sw.js) si ce fichier y est (c'est le cas de l'appli, pas de l'admin).
import './retour.js';
import './silence.js';
import './impaye.js';
import './declarations.js';
import './dialogue.js';
import 'https://www.gstatic.com/firebasejs/12.19.0/firebase-app.js';
import 'https://www.gstatic.com/firebasejs/12.19.0/firebase-auth.js';
import './gestion-api.js';
import './parcours.js';
import 'https://www.gstatic.com/firebasejs/12.19.0/firebase-firestore.js';
import './sim.js';
import './gestion/etat.js';
import './gestion/liens.js';
import './gestion/00-debut.js';
import './gestion/01-mise-en-forme.js';
import './gestion/02-csv-pour-excel-separateur-virgule.js';
import './gestion/03-pieces-jointes.js';
import './gestion/04-etat.js';
import './gestion/05-navigation.js';
import './gestion/06-chargement.js';
import './gestion/07-periode.js';
import './gestion/08-calculs.js';
import './gestion/09-accueil.js';
import './gestion/10-commandes.js';
import './gestion/11-stock.js';
import './gestion/12-lignes-sim.js';
import './gestion/13-accessoires.js';
import './gestion/14-agir-sur-une-tablette-a.js';
import './gestion/15-factures.js';
import './gestion/16-comptabilite.js';
import './gestion/17-fenetres-et-formulaires.js';
import './gestion/18-lecture-automatique-des-factures.js';
import './gestion/19-automatismes.js';
import './gestion/20-recherche.js';
import './gestion/21-graphiques.js';
import './gestion/22-impot-sur-les-societes.js';
import './gestion/23-scan-des-numeros-de-serie.js';
import './gestion/24-franchise-de-tva.js';
import './gestion/25-rentabilite-par-formule.js';
import './gestion/26-adresse-des-etiquettes-sendcloud.js';
import './gestion/27-recap-du-lundi.js';
import './gestion/28-factures-recues-par-e-mail.js';
import './gestion/29-livres-comptables-archives-cloture-du.js';
import './gestion/30-clients-et-e-mails-d.js';
import './gestion/31-reception-d-une-tablette-pas.js';
import './gestion/32-installer-une-tablette-par-qr.js';
import './gestion/33-reception-d-accessoires-routeurs-4g.js';
import './gestion/34-que-faire-si-question-libre.js';
