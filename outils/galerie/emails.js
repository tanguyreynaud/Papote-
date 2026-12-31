// Tous les e-mails envoyés par les fonctions (functions/mail.js), chacun dans toutes ses variantes, affichés
// comme dans une boîte de réception : sur un téléphone (390 px) et sur un ordinateur (720 px, la largeur d'une
// lecture dans Gmail). Rien n'est envoyé : les e-mails sont fabriqués avec de fausses données puis capturés.
//
// Ajouter un e-mail : une ligne dans SCENES (titre, groupe, contenu = mail.xxx({ … })).
'use strict';

const path = require('path');

const TAILLES = [
  { nom: 'telephone', width: 390, height: 844 },
  { nom: 'ordinateur', width: 720, height: 800 },
];

const J = 864e5;
const MAINTENANT = new Date('2026-10-26T10:30:00+01:00').getTime();
const dans = (jours) => MAINTENANT + jours * J;
const RELAIS = { transporteur: 'mondial-relay', nom: 'Tabac de la Gare', id: '012345', adresse: '4 rue de la Gare', cp: '69003', ville: 'Lyon', destinataire: 'Julie Martin' };
const ADRESSE = { nom: 'Julie Martin', adresse: '12 rue des Lilas', cp: '69003', ville: 'Lyon' };
const APPLI = 'https://app.mapapote.fr/';
const SUIVI = 'https://www.mondialrelay.fr/suivi-de-colis/?numeroExpedition=12345678&codePostal=69003';
const QR = 'https://app.mapapote.fr/?retour=1';
const ETIQUETTE = 'https://panel.sendcloud.sc/etiquette/123.pdf';
const DESINSCRIPTION = 'https://mapapote.fr/desinscription?c=0123456789abcdef0123456789abcdef&j=0123456789abcdef0123456789abcdef';
const CHAT = [
  { role: 'user', content: 'Est-ce que ça marche sans internet chez ma mère ?' },
  { role: 'assistant', content: 'Oui : la tablette est livrée avec sa carte SIM 4G, incluse dans les 29,90 € par mois. Il n\'y a rien à installer.' },
  { role: 'user', content: 'Et si elle est en maison de retraite, c\'est possible ?' },
];

// Les scènes, dans l'ordre des flux : commande → livraison → famille → abonnement → fin → site → interne.
function scenes(mail) {
  const G1 = 'Commande et livraison';
  const G2 = 'Famille';
  const G3 = 'Abonnement';
  const G4 = 'Fin de contrat et retour de la tablette';
  const G5 = 'Aide (chat du site et demandes de l\'appli)';
  const G6 = 'Pour Tanguy (e-mails internes)';
  const si = (f, args) => (typeof mail[f] === 'function' ? mail[f](args) : null);
  return [
    { titre: 'Commande confirmée (point relais)', groupe: G1, fonction: 'commandeConfirmee', contenu: si('commandeConfirmee', { nom: 'Julie', code: 'ABCD-1234', relais: RELAIS }) },
    { titre: 'Commande confirmée (adresse, sans point relais)', groupe: G1, fonction: 'commandeConfirmee', contenu: si('commandeConfirmee', { nom: 'Julie', code: 'ABCD-1234', relais: ADRESSE }) },
    { titre: 'Abonnement pris dans l\'appli (tablette déjà installée)', groupe: G1, fonction: 'commandeConfirmee', contenu: si('commandeConfirmee', { nom: 'Julie', code: 'ABCD-1234', dejaInstallee: true }) },
    { titre: 'Abonnement repris après une résiliation', groupe: G1, fonction: 'commandeConfirmee', contenu: si('commandeConfirmee', { nom: 'Julie', code: 'ABCD-1234', dejaInstallee: true, reprise: true }) },
    { titre: 'Paiement SEPA refusé (client)', groupe: G1, fonction: 'sepaRefuse', contenu: si('sepaRefuse', { nom: 'Julie' }) },
    { titre: 'Paiement SEPA refusé, tablette déjà chez le proche (client)', groupe: G1, fonction: 'sepaRefuse', note: 'Ajouté le 24/12 (relecture) : envoyé mais jamais montré.', contenu: si('sepaRefuse', { nom: 'Julie', installee: true }) },
    { titre: 'Panier abandonné : le seul rappel (le lendemain à 19 h)', groupe: G1, fonction: 'relancePanier', note: 'Un seul rappel depuis le 14/12 (avant : une heure après, le lendemain, une semaine après).', contenu: si('relancePanier', { etape: 2, nom: 'Julie', lien: 'https://mapapote.fr/commande.html?reprise=1', desinscription: DESINSCRIPTION }) },
    { titre: '« Être prévenu » : c\'est noté (avec téléphone)', groupe: G1, fonction: 'listeAttenteConfirmee', note: 'Nouveau : rien ne partait avant.', contenu: si('listeAttenteConfirmee', { prenom: 'Julie', telephone: '06 12 34 56 78', desinscription: DESINSCRIPTION }) },
    { titre: '« Être prévenu » : c\'est noté (sans téléphone)', groupe: G1, fonction: 'listeAttenteConfirmee', contenu: si('listeAttenteConfirmee', { prenom: '', desinscription: DESINSCRIPTION }) },
    { titre: 'Tablettes disponibles : vous pouvez commander', groupe: G1, fonction: 'lancement', contenu: si('lancement', { prenom: 'Julie', desinscription: DESINSCRIPTION }) },
    { titre: 'Tablette en route (suivi Mondial Relay)', groupe: G1, fonction: 'colisParti', contenu: si('colisParti', { nom: 'Julie', suivi: '12345678', lien: SUIVI, relais: RELAIS, code: 'ABCD-1234' }) },
    { titre: 'Tablette en route (livrée à l\'adresse, sans point relais)', groupe: G1, fonction: 'colisParti', note: 'Ajouté (10/12, relecture) : disait « au point relais » sans point relais.', contenu: si('colisParti', { nom: 'Julie', suivi: '12345678', lien: SUIVI, relais: null, code: 'ABCD-1234' }) },
    { titre: 'Tablette remise en main propre', groupe: G1, fonction: 'tabletteRemise', contenu: si('tabletteRemise', { nom: 'Julie', code: 'ABCD-1234' }) },
    { titre: 'Rappel de jumelage 1 (J+5)', groupe: G1, fonction: 'rappelJumelage', contenu: si('rappelJumelage', { nom: 'Julie', numero: 1, code: 'ABCD-1234' }) },
    { titre: 'Rappel de jumelage 1 (J+5), tablette remise en main propre', groupe: G1, fonction: 'rappelJumelage', note: 'Corrigé (09/12) : on ne parle plus du point relais.', contenu: si('rappelJumelage', { nom: 'Julie', numero: 1, code: 'ABCD-1234', ou: 'main-propre' }) },
    { titre: 'Rappel de jumelage 2 (J+12)', groupe: G1, fonction: 'rappelJumelage', contenu: si('rappelJumelage', { nom: 'Julie', numero: 2, code: 'ABCD-1234' }) },
    { titre: 'Deux jours après la commande, aucune photo encore envoyée (à celui qui a payé)', groupe: G1, fonction: 'premierePhoto', note: 'Nouveau (07/12, Tanguy) : une seule fois, la photo attend sur la tablette.', contenu: si('premierePhoto', { nom: 'Julie', proche: 'Mamie Jeanne', lien: APPLI }) },
    { titre: 'Tablette pas encore partie une semaine après la commande', groupe: G1, fonction: 'envoiEnRetard', note: 'Nouveau (25/12, répétition du lancement) : une seule fois.', contenu: si('envoiEnRetard', { nom: 'Julie' }) },
    { titre: 'À Papote : tablettes retenues par des paiements qui ne viennent pas', groupe: G1, fonction: 'tablettesRetenues', note: 'Nouveau (25/12) : au plus une fois toutes les 6 heures.', contenu: si('tablettesRetenues', { n: 5 }) },
    { titre: 'Tablette branchée, personne dans l\'appli 2 jours après (à celui qui a payé)', groupe: G1, fonction: 'tabletteSansProche', note: 'Ajouté (20/11) : envoyé mais absent de la galerie.', contenu: si('tabletteSansProche', { nom: 'Mamie Jeanne', client: 'Julie', lien: APPLI }) },
    { titre: 'Commande annulée avant l\'envoi (remboursée)', groupe: G1, fonction: 'commandeAnnulee', contenu: si('commandeAnnulee', { nom: 'Julie', rembourse: 6000 }) },
    { titre: 'Commande annulée avant l\'envoi (rien prélevé)', groupe: G1, fonction: 'commandeAnnulee', contenu: si('commandeAnnulee', { nom: 'Julie', rembourse: 0 }) },
    { titre: 'Colis jamais retiré, revenu chez Papote (remboursé)', groupe: G1, fonction: 'colisRevenu', note: 'Nouveau (A4, 12/11) : avant, « la tablette ne partira pas ».', contenu: si('colisRevenu', { nom: 'Julie', rembourse: 6000 }) },
    { titre: 'Colis perdu par Mondial Relay, une autre tablette part', groupe: G1, fonction: 'colisPerdu', note: 'Nouveau (10/12, Tanguy).', contenu: si('colisPerdu', { nom: 'Julie' }) },
    { titre: 'Tablette réparée, de retour chez le proche', groupe: G1, fonction: 'tabletteRepartie', note: 'Ajouté le 24/12 (relecture) : envoyé mais jamais montré.', contenu: si('tabletteRepartie', { nom: 'Julie', reparee: true, suivi: '12345678', lien: SUIVI, relais: RELAIS }) },
    { titre: 'Autre tablette envoyée après une panne', groupe: G1, fonction: 'tabletteRepartie', note: 'Ajouté le 24/12 (relecture) : envoyé mais jamais montré.', contenu: si('tabletteRepartie', { nom: 'Julie', reparee: false, suivi: '12345678', lien: SUIVI, relais: RELAIS }) },
    { titre: 'Panne annulée : gardez votre tablette', groupe: G1, fonction: 'panneAnnulee', note: 'Ajouté le 24/12 (relecture) : envoyé mais jamais montré.', contenu: si('panneAnnulee', { nom: 'Julie' }) },

    { titre: 'Lien de connexion à l\'appli', groupe: G2, fonction: 'lienConnexion', note: 'Nouveau (20/11) : remplace l\'e-mail anglais de Firebase.', contenu: si('lienConnexion', { email: 'julie@exemple.fr', lien: 'https://papote-famille.firebaseapp.com/__/auth/action?apiKey=cle&mode=signIn&oobCode=EXEMPLE123&continueUrl=https%3A%2F%2Fapp.mapapote.fr%2F%3Flien%3D1&lang=fr' }) },
    { titre: 'Code de connexion (appli installée sur iPhone)', groupe: G2, fonction: 'codeConnexion', contenu: si('codeConnexion', { code: '482915' }) },
    { titre: 'Invitation d\'un proche', groupe: G2, fonction: 'invitation', contenu: si('invitation', { prenom: 'Julie', tablette: 'Mamie Jeanne', lien: `${APPLI}?famille=abc`, email: 'thomas.martin@gmail.com', direct: true }) },
    { titre: 'Invitation d\'un proche (lien direct impossible : connexion à faire)', groupe: G2, fonction: 'invitation', contenu: si('invitation', { prenom: 'Julie', tablette: 'Mamie Jeanne', lien: `${APPLI}?famille=abc`, email: 'thomas.martin@gmail.com' }) },
    { titre: 'Invitation d\'un proche après un décès', groupe: G2, fonction: 'invitation', note: 'Ajouté le 24/12 (relecture) : envoyé mais jamais montré.', contenu: si('invitation', { prenom: 'Julie', tablette: 'Mamie Jeanne', lien: `${APPLI}?famille=abc`, email: 'thomas.martin@gmail.com', direct: true, deces: true }) },
    { titre: 'Quelqu\'un veut rejoindre la famille (aux responsables)', groupe: G2, fonction: 'demandeRejoindre', contenu: si('demandeRejoindre', { prenom: 'Anne', email: 'anne.durand@gmail.com', famille: 'Mamie Jeanne' }) },
    { titre: 'Demande acceptée (à la personne)', groupe: G2, fonction: 'demandeAcceptee', note: 'Nouveau : rien ne partait avant.', contenu: si('demandeAcceptee', { prenom: 'Anne', famille: 'Mamie Jeanne', lien: APPLI }) },
    { titre: 'Retiré de la famille par un responsable (au proche)', groupe: G2, fonction: 'retireDeLaFamille', note: 'Nouveau (03/12) : rien ne partait. Jamais quand il part de lui-même.', contenu: si('retireDeLaFamille', { prenom: 'Paul', famille: 'Mamie Jeanne' }) },
    { titre: 'Installation terminée : la tablette est prête', groupe: G2, fonction: 'installationFinie', note: 'Nouveau : le mode d\'emploi en quatre lignes, à garder.', contenu: si('installationFinie', { prenom: 'Julie', famille: 'Mamie Jeanne', lien: APPLI }) },
    { titre: 'Un mois après : votre avis ? (aux responsables)', groupe: G2, fonction: 'avisUnMois', note: 'Ajouté le 24/12 (relecture) : envoyé mais jamais montré.', contenu: si('avisUnMois', { prenom: 'Julie', famille: 'Mamie Jeanne' }) },
    { titre: 'Appel sans aucun téléphone qui sonne', groupe: G2, fonction: 'appelSansTelephone', contenu: si('appelSansTelephone', { nom: 'Mamie Jeanne', sos: false, lien: APPLI }) },
    { titre: 'SOS sans aucun téléphone qui sonne', groupe: G2, fonction: 'appelSansTelephone', contenu: si('appelSansTelephone', { nom: 'Mamie Jeanne', sos: true, lien: APPLI }) },
    { titre: 'Votre téléphone ne sonne plus (au proche dont le dernier téléphone ne répond plus)', groupe: G2, fonction: 'telephoneNeSonnePlus', note: 'Nouveau (03/12) : téléphone vidé (Safari, 7 jours), données effacées. Un e-mail, puis un seul rappel.', contenu: si('telephoneNeSonnePlus', { prenom: 'Paul', nom: 'Mamie Jeanne', email: 'paul.martin@exemple.fr', lien: APPLI }) },
    { titre: 'Votre téléphone ne sonne plus : le rappel, 7 jours après', groupe: G2, fonction: 'telephoneNeSonnePlus', note: 'Nouveau (03/12) : le seul rappel.', contenu: si('telephoneNeSonnePlus', { prenom: 'Paul', nom: 'Mamie Jeanne', email: 'paul.martin@exemple.fr', rappel: true, lien: APPLI }) },
    { titre: 'Pas vue depuis 2 jours (aux responsables)', groupe: G2, fonction: 'alerteProche', note: 'Nouveau (03/12) : seulement quand la notification n\'a atteint aucun téléphone.', contenu: si('alerteProche', { titre: 'Pas de nouvelles de Mamie Jeanne depuis 2 jours', texte: 'La tablette n\'a vu ni senti personne depuis plus de 48 heures. Un petit appel pour prendre des nouvelles ?', lien: APPLI }) },
    { titre: 'N\'a pas vu vos 3 derniers envois (aux responsables)', groupe: G2, fonction: 'alerteProche', note: 'Nouveau (03/12) : seulement quand la notification n\'a atteint aucun téléphone.', contenu: si('alerteProche', { titre: 'Mamie Jeanne n\'a pas vu vos 3 derniers envois', texte: 'Ni photo, ni message, ni rappel vu, et la tablette n\'a vu personne depuis. Un petit coup de fil pour prendre des nouvelles ?', lien: APPLI }) },
    { titre: 'Rien reçu depuis 7 jours (quand aucun téléphone n\'a reçu la notification)', groupe: G2, fonction: 'relancePhoto', note: 'À tour de rôle (08/12) : un seul proche par jour quand rien n\'a été reçu depuis 7 jours (2 jours avant le 14/12) ; texte clair (09/12) ; lien direct pour couper les rappels.', contenu: si('relancePhoto', { prenom: 'Paul', nom: 'Mamie Jeanne', titre: 'Mamie Jeanne n\'a rien reçu depuis 7 jours', texte: 'Envoyez-lui une photo de votre journée : elle s\'affiche tout de suite sur sa tablette.', lien: `${APPLI}?famille=demo&envoyer=photo`, reglage: `${APPLI}?famille=demo&reglages=1` }) },
    { titre: 'Petit coucou personnel (14 jours sans nouvelle de ce proche)', groupe: G2, fonction: 'relancePhoto', note: 'Tanguy 16/12 : dit depuis quand le proche n\'a pas donné de nouvelles (photo, vidéo, message ou appel).', contenu: si('relancePhoto', { prenom: 'Paul', nom: 'Mamie Jeanne', titre: 'Et si vous faisiez sourire Mamie Jeanne ?', texte: 'Une photo de votre journée, même toute simple : elle s\'affiche tout de suite sur sa tablette.', nouvelle: 'Votre dernière nouvelle à Mamie Jeanne date de 15 jours.', lien: `${APPLI}?famille=demo&envoyer=photo`, reglage: `${APPLI}?famille=demo&reglages=1` }) },
    { titre: 'SOS alors que personne n\'est dans l\'appli (à celui qui a payé)', groupe: G2, fonction: 'sosSansProche', note: 'Ajouté (20/11) : envoyé mais absent de la galerie.', contenu: si('sosSansProche', { nom: 'Mamie Jeanne', lien: APPLI, le: MAINTENANT }) },
    { titre: 'SOS alors que personne n\'est dans l\'appli (nom de la famille pas encore choisi)', groupe: G2, fonction: 'sosSansProche', note: 'Ajouté (20/11) : envoyé mais absent de la galerie.', contenu: si('sosSansProche', { nom: null, lien: APPLI, le: MAINTENANT }) },
    { titre: 'Forfait internet presque épuisé : débit réduit ensuite (aux responsables, 95 %)', groupe: G2, fonction: 'forfaitPresqueEpuise', note: 'Nouveau (5/11).', contenu: si('forfaitPresqueEpuise', { nom: 'Mamie Jeanne', type: 'reduit', fin: dans(16), lien: APPLI }) },
    { titre: 'Forfait internet presque épuisé : internet coupé ensuite (aux responsables, 95 %)', groupe: G2, fonction: 'forfaitPresqueEpuise', note: 'Nouveau (5/11).', contenu: si('forfaitPresqueEpuise', { nom: 'Mamie Jeanne', type: 'bloque', fin: dans(16), lien: APPLI }) },

    { titre: 'Paiement de l\'abonnement refusé', groupe: G3, fonction: 'paiementEchoue', contenu: si('paiementEchoue', { nom: 'Julie', famille: 'Mamie Jeanne', pauseLe: dans(7), carte: true, lien: `${APPLI}?abonnement=1` }) },
    { titre: 'Papote en pause (impayé après 7 jours)', groupe: G3, fonction: 'papoteEnPause', contenu: si('papoteEnPause', { nom: 'Julie', famille: 'Mamie Jeanne', carte: true, lien: `${APPLI}?abonnement=1` }) },
    { titre: 'Paiement de l\'abonnement refusé après un décès', groupe: G3, fonction: 'paiementEchoue', note: 'Ajouté le 24/12 (relecture) : envoyé mais jamais montré.', contenu: si('paiementEchoue', { nom: 'Julie', famille: 'Mamie Jeanne', lien: `${APPLI}?abonnement=1`, deces: true }) },
    { titre: 'Passer au prélèvement SEPA (15 jours après le 1er prélèvement par carte)', groupe: G3, fonction: 'passerAuSepa', note: 'Nouveau (10/11).', contenu: si('passerAuSepa', { nom: 'Julie', famille: 'Mamie Jeanne', lien: APPLI }) },
    { titre: 'Passer au prélèvement SEPA : relance unique (30 jours après)', groupe: G3, fonction: 'passerAuSepa', note: 'Nouveau (10/11).', contenu: si('passerAuSepa', { nom: 'Julie', famille: 'Mamie Jeanne', relance: true, lien: APPLI }) },
    { titre: 'Carte bancaire qui expire bientôt : passer au prélèvement', groupe: G3, fonction: 'passerAuSepa', note: 'Nouveau (29/12).', contenu: si('passerAuSepa', { nom: 'Julie', famille: 'Mamie Jeanne', raison: 'expire', expire: '2027-01', lien: APPLI }) },
    { titre: 'Carte refusée, puis paiement réglé : passer au prélèvement', groupe: G3, fonction: 'passerAuSepa', note: 'Nouveau (29/12).', contenu: si('passerAuSepa', { nom: 'Julie', famille: 'Mamie Jeanne', raison: 'refus', lien: APPLI }) },
    { titre: 'Résiliation enregistrée (par le client)', groupe: G3, fonction: 'resiliationEnregistree', note: 'Ajouté par le fil Gestion.', contenu: si('resiliationEnregistree', { nom: 'Julie', famille: 'Mamie Jeanne', le: dans(30), tablettePretee: true }) },
    { titre: 'Papote arrête votre abonnement (par l\'admin)', groupe: G3, fonction: 'resiliationEnregistree', note: 'Ajouté par le fil Gestion.', contenu: si('resiliationEnregistree', { nom: 'Julie', famille: 'Mamie Jeanne', le: dans(30), tablettePretee: true, parPapote: true }) },
    { titre: '« Garder mon abonnement » : l\'abonnement continue', groupe: G3, fonction: 'resiliationAnnulee', note: 'Ajouté par le fil Gestion.', contenu: si('resiliationAnnulee', { nom: 'Julie', famille: 'Mamie Jeanne' }) },
    { titre: '« Garder mon abonnement » après « Je renvoie la tablette » (retour annulé)', groupe: G3, fonction: 'resiliationAnnulee', note: 'Ajouté le 10/12 (4e relecture).', contenu: si('resiliationAnnulee', { nom: 'Julie', famille: 'Mamie Jeanne', retourAnnule: true }) },
    { titre: 'Résiliation demandée par un autre responsable (à celui qui paie)', groupe: G3, fonction: 'resiliationEnregistree', note: 'Ajouté à la galerie le 30/11 (relecture) : envoyé mais jamais montré.', contenu: si('resiliationEnregistree', { nom: 'Julie', famille: 'Mamie Jeanne', le: dans(30), tablettePretee: true, par: 'Thomas' }) },
    { titre: 'Résiliation demandée par un autre responsable (sa copie)', groupe: G3, fonction: 'resiliationEnregistree', note: 'Ajouté à la galerie le 30/11 (relecture) : envoyé mais jamais montré.', contenu: si('resiliationEnregistree', { nom: 'Thomas', famille: 'Mamie Jeanne', le: dans(30), tablettePretee: true, copie: true, payeur: 'Julie Martin' }) },
    { titre: 'Abonnement arrêté après 30 jours de pause pour impayé', groupe: G3, fonction: 'resiliationEnregistree', note: 'Ajouté à la galerie le 30/11 (relecture) : envoyé mais jamais montré.', contenu: si('resiliationEnregistree', { nom: 'Julie', famille: 'Mamie Jeanne', le: dans(0), tablettePretee: true, impaye: true, montant: 20000 }) },
    { titre: 'Abonnement arrêté pour impayé, avec les mois à régler (le lien de paiement)', groupe: G3, fonction: 'resiliationEnregistree', note: 'Ajouté le 10/12 : mois impayés réclamés (dette.js).', contenu: si('resiliationEnregistree', { nom: 'Julie', famille: 'Mamie Jeanne', le: dans(0), tablettePretee: true, impaye: true, montant: 20000, dette: { montant: 2990, lien: 'https://mapapote.fr/regler?c=sub_test&j=0' } }) },
    { titre: 'Mois impayés après l\'arrêt : rappel à 7 jours (nouvel essai refusé)', groupe: G3, fonction: 'detteRappel', note: 'Ajouté le 10/12 (dette.js).', contenu: si('detteRappel', { nom: 'Julie', famille: 'Mamie Jeanne', montant: 2990, lien: 'https://mapapote.fr/regler?c=sub_test&j=0' }) },
    { titre: 'Mois impayés après l\'arrêt : dernier rappel à 21 jours, deux mois dus', groupe: G3, fonction: 'detteRappel', note: 'Ajouté le 10/12 (dette.js).', contenu: si('detteRappel', { nom: 'Julie', famille: 'Mamie Jeanne', montant: 5980, dernier: true, lien: 'https://mapapote.fr/regler?c=sub_test&j=0' }) },
    { titre: 'Arrêt après un décès : condoléances', groupe: G3, fonction: 'resiliationEnregistree', note: 'Ajouté à la galerie le 30/11 (relecture) : envoyé mais jamais montré.', contenu: si('resiliationEnregistree', { nom: 'Julie', famille: 'Mamie Jeanne', le: dans(20), tablettePretee: true, deces: true }) },
    { titre: '« Garder mon abonnement » par un autre responsable (à celui qui paie)', groupe: G3, fonction: 'resiliationAnnulee', note: 'Ajouté à la galerie le 30/11 (relecture) : envoyé mais jamais montré.', contenu: si('resiliationAnnulee', { nom: 'Julie', famille: 'Mamie Jeanne', par: 'Thomas' }) },
    { titre: 'Un autre responsable paie maintenant (au nouveau payeur)', groupe: G3, fonction: 'payeurConfirme', note: 'Ajouté à la galerie le 10/12 (relecture) : envoyé mais jamais montré.', contenu: si('payeurConfirme', { nom: 'Thomas', famille: 'Mamie Jeanne', code: 'K7PM-3XTR' }) },
    { titre: 'Payeur changé dans l\'admin : sa carte est demandée', groupe: G3, fonction: 'carteDemandee', note: 'Ajouté le 24/12.', contenu: si('carteDemandee', { nom: 'Thomas', famille: 'Mamie Jeanne', ancien: 'Julie', code: 'K7PM-3XTR' }) },
    { titre: 'Payeur changé dans l\'admin : rappel, 3 puis 10 jours après', groupe: G3, fonction: 'carteDemandee', note: 'Ajouté le 24/12.', contenu: si('carteDemandee', { nom: 'Thomas', famille: 'Mamie Jeanne', ancien: 'Julie', code: 'K7PM-3XTR', relance: true }) },
    { titre: 'Un autre a ajouté sa carte avant lui', groupe: G3, fonction: 'payeurRemplace', note: 'Ajouté le 24/12 : à celui dont la carte était attendue.', contenu: si('payeurRemplace', { nom: 'Thomas', famille: 'Mamie Jeanne', par: 'Léa', sansCarte: true }) },
    { titre: 'Changement de payeur fait par Papote (au nouveau payeur)', groupe: G3, fonction: 'payeurChange', note: 'Ajouté le 24/12 : porte le nouveau numéro de commande.', contenu: si('payeurChange', { nom: 'Thomas', famille: 'Mamie Jeanne', code: 'K7PM-3XTR' }) },
    { titre: 'Un autre responsable paie maintenant (à l\'ancien payeur)', groupe: G3, fonction: 'payeurRemplace', note: 'Ajouté à la galerie le 10/12 (relecture) : envoyé mais jamais montré.', contenu: si('payeurRemplace', { nom: 'Julie', famille: 'Mamie Jeanne', par: 'Thomas' }) },
    { titre: 'Un mois remboursé', groupe: G3, fonction: 'moisRembourse', note: 'Ajouté le 24/12 : rien ne partait avant.', contenu: si('moisRembourse', { nom: 'Julie', famille: 'Mamie Jeanne', montant: 2990 }) },
    { titre: 'Hospitalisation : prélèvements en pause', groupe: G3, fonction: 'pausePrelevements', note: 'Nouveau : rien ne partait avant.', contenu: si('pausePrelevements', { nom: 'Julie', famille: 'Mamie Jeanne', jusqua: dans(60), montant: 2990, prelevements: [{ le: dans(17), offert: true }, { le: dans(47), offert: true }, { le: dans(78), offert: false }] }) },
    { titre: 'Hospitalisation notée après le prélèvement : mois remboursé', groupe: G3, fonction: 'moisHospitalisation', note: 'Nouveau (24/12) : un mois pas dû, déjà prélevé, revient tout seul.', contenu: si('moisHospitalisation', { nom: 'Julie', famille: 'Mamie Jeanne', rembourses: [{ mois: dans(-4), montant: 2990 }] }) },
    { titre: 'Hospitalisation notée après un refus de la banque : mois annulé', groupe: G3, fonction: 'moisHospitalisation', note: 'Nouveau (24/12).', contenu: si('moisHospitalisation', { nom: 'Julie', famille: 'Mamie Jeanne', annules: [{ mois: dans(-4), montant: 2990 }] }) },
    { titre: 'Hospitalisation : les prélèvements reprennent', groupe: G3, fonction: 'reprisePrelevements', note: 'Nouveau : rien ne partait avant.', contenu: si('reprisePrelevements', { nom: 'Julie', famille: 'Mamie Jeanne', prochain: { le: dans(17), offert: false }, montant: 2990 }) },
    { titre: 'Tablette cassée remplacée : 130 € prélevés', groupe: G3, fonction: 'remplacementPreleve', note: 'Ajouté (20/11) : envoyé mais absent de la galerie.', contenu: si('remplacementPreleve', { nom: 'Julie', montant: 13000, raison: 'casse' }) },
    { titre: 'Tablette perdue remplacée : 200 € prélevés', groupe: G3, fonction: 'remplacementPreleve', note: 'Ajouté (20/11) : envoyé mais absent de la galerie.', contenu: si('remplacementPreleve', { nom: 'Julie', montant: 20000, raison: 'perte' }) },
    { titre: 'Tablette volée (plainte reçue) remplacée : 150 € prélevés', groupe: G3, fonction: 'remplacementPreleve', note: 'Ajouté (20/11) : envoyé mais absent de la galerie.', contenu: si('remplacementPreleve', { nom: 'Julie', montant: 15000, raison: 'vol' }) },
    { titre: 'Attestation fiscale de l\'année', groupe: G3, fonction: 'attestationFiscale', note: 'Ajouté le 24/12 (relecture) : envoyé mais jamais montré.', contenu: si('attestationFiscale', { nom: 'Julie', annee: 2027, montant: '358,80 €', pdf: Buffer.from('') }) },

    { titre: 'Abonnement terminé : comment rendre la tablette', groupe: G4, fonction: 'retourTablette', contenu: si('retourTablette', { nom: 'Julie', avant: dans(30), retractation: null, montant: 20000 }) },
    { titre: 'Commande annulée après l\'envoi : rendre la tablette, remboursement au retour', groupe: G4, fonction: 'retourTablette', contenu: si('retourTablette', { nom: 'Julie', avant: dans(30), retractation: 6000, montant: 20000 }) },
    { titre: 'Arrêt après un décès : tablette déjà à la famille (rien à renvoyer)', groupe: G4, fonction: 'resiliationEnregistree', note: 'Ajouté (10/12, 3e relecture) : envoyé mais jamais montré.', contenu: si('resiliationEnregistree', { nom: 'Julie', famille: 'Mamie Jeanne', le: dans(20), tablettePretee: false, deces: true }) },
    { titre: 'Arrêt après un décès : rendre la tablette, sans presser', groupe: G4, fonction: 'retourTablette', note: 'Ajouté à la galerie le 30/11 (relecture) : envoyé mais jamais montré.', contenu: si('retourTablette', { nom: 'Julie', avant: dans(60), retractation: null, montant: 20000, deces: true }) },
    { titre: 'QR code de retour (fin d\'abonnement)', groupe: G4, fonction: 'etiquetteRetour', contenu: si('etiquetteRetour', { nom: 'Julie', lien: QR, qr: true, avant: dans(30), fin: true, retractation: null, montant: 20000 }) },
    { titre: 'QR code de retour (commande annulée, remboursement au retour)', groupe: G4, fonction: 'etiquetteRetour', contenu: si('etiquetteRetour', { nom: 'Julie', lien: QR, qr: true, avant: dans(30), fin: true, retractation: 6000, montant: 20000 }) },
    { titre: 'Étiquette à imprimer (fin d\'abonnement)', groupe: G4, fonction: 'etiquetteRetour', contenu: si('etiquetteRetour', { nom: 'Julie', lien: ETIQUETTE, qr: false, avant: dans(30), fin: true, retractation: null, montant: 20000 }) },
    { titre: 'Étiquette pour remplacer un élément (chargeur…)', groupe: G4, fonction: 'etiquetteRetour', contenu: si('etiquetteRetour', { nom: 'Julie', lien: ETIQUETTE, qr: false, fin: false }) },
    { titre: 'Étiquette pour renvoyer une tablette en panne', groupe: G4, fonction: 'etiquetteRetour', note: 'Ajouté à la galerie le 30/11 (relecture) : envoyé mais jamais montré.', contenu: si('etiquetteRetour', { nom: 'Julie', lien: ETIQUETTE, qr: false, fin: false, panne: true }) },
    { titre: 'Étiquette pour renvoyer une tablette cassée (déjà remplacée)', groupe: G4, fonction: 'etiquetteRetour', note: 'Ajouté le 10/12 (4e relecture) : envoyé mais jamais montré.', contenu: si('etiquetteRetour', { nom: 'Julie', lien: ETIQUETTE, qr: false, fin: false, cassee: true }) },
    { titre: 'QR code de retour après le prélèvement du matériel (remboursé au retour)', groupe: G4, fonction: 'etiquetteRetour', note: 'Ajouté à la galerie le 30/11 (relecture) : envoyé mais jamais montré.', contenu: si('etiquetteRetour', { nom: 'Julie', lien: QR, qr: true, avant: dans(-5), fin: true, retractation: null, montant: 20000, preleve: 20000 }) },
    { titre: 'Rappel : pensez à rendre la tablette (QR code déjà créé)', groupe: G4, fonction: 'rappelRestitution', contenu: si('rappelRestitution', { nom: 'Julie', avant: dans(10), lien: QR, qr: true, montant: 20000 }) },
    { titre: 'Rappel : pensez à rendre la tablette (sans QR code)', groupe: G4, fonction: 'rappelRestitution', contenu: si('rappelRestitution', { nom: 'Julie', avant: dans(10), lien: null, qr: false, montant: 20000 }) },
    { titre: 'Rappel de retour après un décès', groupe: G4, fonction: 'rappelRestitution', note: 'Ajouté à la galerie le 30/11 (relecture) : envoyé mais jamais montré.', contenu: si('rappelRestitution', { nom: 'Julie', avant: dans(10), lien: null, qr: false, montant: 20000, deces: true }) },
    { titre: 'Tablette bien reçue', groupe: G4, fonction: 'tabletteRecue', contenu: si('tabletteRecue', { nom: 'Julie', rembourse: 0 }) },
    { titre: 'Tablette bien reçue, mois d\'abonnement encore à régler', groupe: G4, fonction: 'tabletteRecue', note: 'Ajouté le 10/12 (dette.js) : plus de « plus rien ne sera prélevé ».', contenu: si('tabletteRecue', { nom: 'Julie', rembourse: 0, dette: { statut: 'due', montant: 2990, lien: 'https://mapapote.fr/regler?c=sub_test&j=0' } }) },
    { titre: 'Tablette bien reçue, remboursement', groupe: G4, fonction: 'tabletteRecue', contenu: si('tabletteRecue', { nom: 'Julie', rembourse: 6000 }) },
    { titre: 'Tablette reçue, chargeur manquant prélevé', groupe: G4, fonction: 'tabletteRecue', note: 'Avant, l\'e-mail disait « plus rien ne sera prélevé » même avec un élément manquant.', contenu: si('tabletteRecue', { nom: 'Julie', rembourse: 0, manquants: ['chargeur'], montant: 500 }) },
    { titre: 'Tablette reçue, élément manquant mais prélèvement refusé', groupe: G4, fonction: 'tabletteRecue', note: 'Nouveau : rien ne partait avant.', contenu: si('tabletteRecue', { nom: 'Julie', rembourse: 0, manquants: ['chargeur'], montant: 500, echec: true }) },
    { titre: 'Tablette reçue après un décès, chargeur manquant', groupe: G4, fonction: 'tabletteRecue', note: 'Ajouté (10/12, 3e relecture) : envoyé mais jamais montré.', contenu: si('tabletteRecue', { nom: 'Julie', rembourse: 0, manquants: ['chargeur'], montant: 500, deces: true }) },
    { titre: 'QR code de retour après un décès', groupe: G4, fonction: 'etiquetteRetour', note: 'Ajouté (10/12, 3e relecture) : envoyé mais jamais montré.', contenu: si('etiquetteRetour', { nom: 'Julie', lien: QR, qr: true, avant: dans(60), fin: true, retractation: null, montant: 20000, deces: true }) },
    { titre: 'Tablette jamais rendue : matériel prélevé', groupe: G4, fonction: 'materielNonRendu', note: 'Nouveau : rien ne partait avant.', contenu: si('materielNonRendu', { nom: 'Julie', montant: 20000, detail: 'tablette 150 €, chargeur et câble 10 €, carte SIM et arrêt de sa ligne 40 €', avant: dans(-1) }) },
    { titre: 'Mise en demeure : tablette non rendue, prélèvement refusé', groupe: G4, fonction: 'miseEnDemeure', note: 'Ajouté (20/11) : envoyé mais absent de la galerie.', contenu: si('miseEnDemeure', { nom: 'Julie', montant: 20000, impaye: false }) },
    { titre: 'Mise en demeure : idem, abonnement arrêté pour impayé', groupe: G4, fonction: 'miseEnDemeure', note: 'Ajouté (20/11) : envoyé mais absent de la galerie.', contenu: si('miseEnDemeure', { nom: 'Julie', montant: 20000, impaye: true }) },
    { titre: 'Colis de retour reçu sans la tablette', groupe: G4, fonction: 'tabletteRecue', note: 'Ajouté le 24/12 (relecture) : envoyé mais jamais montré.', contenu: si('tabletteRecue', { nom: 'Julie', rembourse: 0, manquants: ['tablette'], montant: 13000 }) },
    { titre: 'Tablette revenue abîmée : montant annoncé, 14 jours pour répondre', groupe: G4, fonction: 'casseAnnoncee', note: 'Ajouté le 24/12 (relecture) : envoyé mais jamais montré.', contenu: si('casseAnnoncee', { nom: 'Julie', montant: 13000, cas: ['écran fissuré'], date: dans(14), lien: 'https://mapapote.fr/casse?c=sub_1&j=exemple', photos: 2 }) },
    { titre: 'Tablette revenue abîmée après un changement d\'avis : 60 € retirés, 70 € à prélever', groupe: G4, fonction: 'casseAnnoncee', note: 'Ajouté le 31/12.', contenu: si('casseAnnoncee', { nom: 'Julie', montant: 13000, retenue: 6000, cas: ['écran fissuré'], date: dans(14), lien: 'https://mapapote.fr/casse?c=sub_1&j=exemple', photos: 2 }) },
    { titre: 'Tablette revenue abîmée : montant prélevé', groupe: G4, fonction: 'cassePrelevee', note: 'Ajouté le 24/12 (relecture) : envoyé mais jamais montré.', contenu: si('cassePrelevee', { nom: 'Julie', montant: 13000 }) },
    { titre: 'Tablette revenue abîmée : rien ne sera prélevé', groupe: G4, fonction: 'casseAnnulee', note: 'Ajouté le 24/12 (relecture) : envoyé mais jamais montré.', contenu: si('casseAnnulee', { nom: 'Julie' }) },
    { titre: 'Tablette revenue abîmée : montant remboursé', groupe: G4, fonction: 'casseRemboursee', note: 'Ajouté le 24/12 (relecture) : envoyé mais jamais montré.', contenu: si('casseRemboursee', { nom: 'Julie', montant: 13000 }) },
    { titre: 'Photos bientôt effacées (3 mois après l\'arrêt)', groupe: G4, fonction: 'avantEffacement', note: 'Ajouté (20/11) : envoyé mais absent de la galerie.', contenu: si('avantEffacement', { nom: 'Julie', famille: 'Mamie Jeanne', le: dans(30), deces: false }) },
    { titre: 'Photos bientôt effacées (arrêt après un décès)', groupe: G4, fonction: 'avantEffacement', note: 'Ajouté (20/11) : envoyé mais absent de la galerie.', contenu: si('avantEffacement', { nom: 'Julie', famille: 'Mamie Jeanne', le: dans(30), deces: true }) },

    { titre: 'Demande de rappel : bien reçu (au visiteur)', groupe: G5, fonction: 'rappelConfirme', note: 'Nouveau : rien ne partait avant.', contenu: si('rappelConfirme', { nom: 'Julie Martin', telephone: '06 12 34 56 78' }) },
    { titre: 'Déclaration (écran cassé, panne…) : bien reçu', groupe: G5, fonction: 'declarationRecue', note: 'Ajouté à la galerie le 30/11 (relecture) : envoyé mais jamais montré.', contenu: si('declarationRecue', { prenom: 'Julie', motif: 'Écran fissuré ou cassé', photos: 2, delai: 'sous 48 h, par téléphone ou par e-mail' }) },

    { titre: 'Nouvelle commande (tablette en stock)', groupe: G6, fonction: 'nouvelleCommande', contenu: si('nouvelleCommande', { nom: 'Julie Martin', email: 'julie.martin@gmail.com', telephone: '06 12 34 56 78', code: 'ABCD-1234', relais: RELAIS, proche: { adresse: '8 rue du Griffon, 69001 Lyon', couverture4g: 'TBC', sim: { reseau: 'bouygues', carte: 'Bouygues' } }, delai: 'stock', commande: 'sub_123' }) },
    { titre: 'Nouvelle commande (plus de stock, à préparer vite)', groupe: G6, fonction: 'nouvelleCommande', contenu: si('nouvelleCommande', { nom: 'Julie Martin', email: 'julie.martin@gmail.com', code: 'ABCD-1234', relais: ADRESSE, proche: { adresse: 'Le Bourg, 63490 Brousse', couverture4g: 'commune:97', sim: { reseau: 'free', carte: 'Free' } }, delai: 'precommande', commande: 'sub_123' }) },
    { titre: 'Nouvel abonnement (tablette déjà installée)', groupe: G6, fonction: 'nouvelleCommande', contenu: si('nouvelleCommande', { nom: 'Julie Martin', email: 'julie.martin@gmail.com', code: 'ABCD-1234', dejaInstallee: true, commande: 'sub_123' }) },
    { titre: 'Abonnement repris', groupe: G6, fonction: 'nouvelleCommande', contenu: si('nouvelleCommande', { nom: 'Julie Martin', email: 'julie.martin@gmail.com', code: 'ABCD-1234', dejaInstallee: true, reprise: true, commande: 'sub_123' }) },
    { titre: 'Paiement SEPA refusé (commande annulée)', groupe: G6, fonction: 'sepaRefuse', contenu: si('sepaRefuse', { nom: 'Julie Martin', email: 'julie.martin@gmail.com', papote: true, commande: 'sub_123' }) },
    { titre: 'Commande annulée par le client avant l\'envoi', groupe: G6, fonction: 'annulationAvantEnvoi', contenu: si('annulationAvantEnvoi', { nom: 'Julie Martin', email: 'julie.martin@gmail.com', code: 'ABCD-1234', commande: 'sub_123' }) },
    { titre: 'Un client a résilié (retour attendu)', groupe: G6, fonction: 'resiliation', contenu: si('resiliation', { nom: 'Julie Martin', email: 'julie.martin@gmail.com', code: 'ABCD-1234', commande: 'sub_123', retractation: null }) },
    { titre: 'Un client a annulé après l\'envoi (colis de retour suivi)', groupe: G6, fonction: 'resiliation', contenu: si('resiliation', { nom: 'Julie Martin', email: 'julie.martin@gmail.com', code: 'ABCD-1234', commande: 'sub_123', retractation: 6000, suivi: '87654321', lienSuivi: SUIVI }) },
    { titre: 'Alerte : forfait SIM à 80 % (débit réduit ensuite)', groupe: G6, fonction: 'alerteForfait', note: 'Nouveau (5/11).', contenu: si('alerteForfait', { nom: 'Mamie Jeanne', famille: 'fam-jeanne', pourCent: 81, conso: 812, plafond: 1000, debut: dans(-14), fin: dans(16), type: 'reduit', seuil: 80, commande: 'sub_123' }) },
    { titre: 'Alerte : forfait SIM à 95 % (internet coupé ensuite)', groupe: G6, fonction: 'alerteForfait', note: 'Nouveau (5/11).', contenu: si('alerteForfait', { nom: 'Mamie Jeanne', famille: 'fam-jeanne', pourCent: 96, conso: 962, plafond: 1000, debut: dans(-14), fin: dans(16), type: 'bloque', seuil: 95, commande: 'sub_123' }) },
    { titre: 'Alerte : internet sans doute coupé par le forfait (pas une panne)', groupe: G6, fonction: 'alerteForfait', note: 'Nouveau (5/11).', contenu: si('alerteForfait', { nom: 'Mamie Jeanne', famille: 'fam-jeanne', pourCent: 98, conso: 981, plafond: 1000, debut: dans(-14), fin: dans(16), type: 'bloque', coupee: true, commande: 'sub_123' }) },
    { titre: 'Alerte : carte SIM hors service depuis plus de 2 h', groupe: G6, fonction: 'alerteSimHorsService', note: 'Nouveau (13/11) : une fois par panne, Tanguy seul.', contenu: si('alerteSimHorsService', { nom: 'Mamie Jeanne', famille: 'fam-jeanne', ref: 'T-003', operateur: 'Lyca Mobile', depuis: dans(0) - 2.2 * 3600e3, commande: 'sub_123', motif: 'service', service: 'hors service', duree: '2 h 10' }) },
    { titre: 'Alerte : carte SIM sans antenne de son réseau depuis plus de 2 h', groupe: G6, fonction: 'alerteSimHorsService', note: 'Nouveau (13/11) : seulement des antennes d\'un autre réseau.', contenu: si('alerteSimHorsService', { nom: 'Mamie Jeanne', famille: 'fam-jeanne', ref: 'T-003', operateur: 'Lyca Mobile', depuis: dans(0) - 2.2 * 3600e3, commande: 'sub_123', motif: 'antennes', hote: '20820', service: 'urgences', duree: '2 h 30' }) },
    { titre: 'Carte SIM revenue après une alerte', groupe: G6, fonction: 'alerteSimHorsService', note: 'Nouveau (13/11) : le mot de fin, ligne « À faire » levée.', contenu: si('alerteSimHorsService', { nom: 'Mamie Jeanne', famille: 'fam-jeanne', ref: 'T-003', operateur: 'Lyca Mobile', depuis: dans(0) - 2.2 * 3600e3, commande: 'sub_123', motif: 'service', duree: '3 h 40', revenu: true }) },
    { titre: 'Alerte : carte SIM bloquée, code PIN demandé', groupe: G6, fonction: 'alerteSimBloquee', note: 'Nouveau (13/11) : dès le premier rapport, une fois par blocage.', contenu: si('alerteSimBloquee', { nom: 'Mamie Jeanne', famille: 'fam-jeanne', ref: 'T-003', depuis: dans(0) - 20 * 60e3, commande: 'sub_123', code: 'pin' }) },
    { titre: 'Alerte : carte SIM bloquée, code PUK demandé', groupe: G6, fonction: 'alerteSimBloquee', note: 'Nouveau (13/11).', contenu: si('alerteSimBloquee', { nom: 'Mamie Jeanne', famille: 'fam-jeanne', ref: 'T-003', depuis: dans(0) - 20 * 60e3, commande: 'sub_123', code: 'puk' }) },
    { titre: 'Alerte : carte SIM verrouillée par l\'opérateur', groupe: G6, fonction: 'alerteSimBloquee', note: 'Nouveau (13/11).', contenu: si('alerteSimBloquee', { nom: 'Mamie Jeanne', famille: 'fam-jeanne', ref: 'T-003', depuis: dans(0) - 20 * 60e3, commande: 'sub_123', code: 'verrouillee' }) },
    { titre: 'Carte SIM débloquée après une alerte', groupe: G6, fonction: 'alerteSimBloquee', note: 'Nouveau (13/11) : le mot de fin, ligne « À faire » levée.', contenu: si('alerteSimBloquee', { nom: 'Mamie Jeanne', famille: 'fam-jeanne', ref: 'T-003', depuis: dans(0) - 20 * 60e3, commande: 'sub_123', code: 'pin', duree: '1 h 30', debloquee: true }) },
    { titre: 'Alerte : prélèvement contesté', groupe: G6, fonction: 'alerteAdmin', contenu: si('alerteAdmin', { titre: 'Prélèvement contesté (29,90 €) : Julie Martin', detail: ['Répondre au litige dans Stripe.', 'Le client a contesté un prélèvement auprès de sa banque, qui reprend l\'argent.'], commande: 'sub_123' }) },
    { titre: 'Alerte : tablette pas connectée 48 h après le retrait du colis', groupe: G6, fonction: 'alerteAdmin', note: 'Nouveau (12/11, M0).', contenu: si('alerteAdmin', { titre: 'Tablette non connectée, colis retiré il y a 48 h : Julie Martin', detail: ['Appelez le client pour l\'aider.', 'Colis retiré il y a 48 h : la tablette n\'est toujours pas entrée dans sa famille. Le plus souvent, elle n\'a pas de connexion chez la personne (pas de box, Wi-Fi à choisir, 4G faible).', 'Son écran lui dit de la poser près d\'une fenêtre et d\'écrire depuis l\'appli si rien ne change.'], commande: 'sub_123' }) },
    { titre: 'Alerte : tablette remise en main propre, pas connectée 48 h après', groupe: G6, fonction: 'alerteAdmin', note: 'Nouveau (12/11, M0).', contenu: si('alerteAdmin', { titre: 'Tablette non connectée, remise en main propre il y a 48 h : Julie Martin', detail: ['Appelez le client pour l\'aider.', 'Remise en main propre il y a 48 h : la tablette n\'est toujours pas entrée dans sa famille. Le plus souvent, elle n\'a pas de connexion chez la personne (pas de box, Wi-Fi à choisir, 4G faible).', 'Son écran lui dit de la poser près d\'une fenêtre et d\'écrire depuis l\'appli si rien ne change.'], commande: 'sub_123' }) },
    { titre: 'Alerte : colis sans suivi, tablette pas connectée 3 jours ouvrés + 48 h après l\'envoi', groupe: G6, fonction: 'alerteAdmin', note: 'Nouveau (12/11, M0).', contenu: si('alerteAdmin', { titre: 'Tablette non connectée, colis parti sans suivi le 23 décembre : Julie Martin', detail: ['Appelez le client pour l\'aider.', 'Colis parti le 23 décembre sans suivi Sendcloud (compté arrivé 3 jours ouvrés après l\'envoi) : la tablette n\'est toujours pas entrée dans sa famille. Le plus souvent, elle n\'a pas de connexion chez la personne (pas de box, Wi-Fi à choisir, 4G faible).', 'Son écran lui dit de la poser près d\'une fenêtre et d\'écrire depuis l\'appli si rien ne change.'], commande: 'sub_123' }) },
    { titre: 'Alerte : tablette connectée à internet mais sans famille', groupe: G6, fonction: 'alerteAdmin', note: 'Nouveau (12/11, M0) : tout de suite, une fois par tablette et par commande.', contenu: si('alerteAdmin', { titre: 'Tablette connectée mais sans famille : T-007 (commande de Julie Martin)', detail: ['Appelez le client : seul Papote peut relier cette tablette à une famille.', 'La tablette T-007 (n° de série R9XN30ABCDE) a internet et affiche son code, mais elle ne trouve pas sa famille : la famille de sa commande n\'a pas été préparée à la commande (ancienne commande).', 'Son écran dit à la personne que Papote est prévenu et s\'en occupe.'], commande: 'sub_123' }) },
    { titre: 'Alerte : sauvegarde du dimanche en retard', groupe: G6, fonction: 'alerteAdmin', note: 'Ajouté à la galerie le 27/11 (épuration).', contenu: si('alerteAdmin', { titre: 'Sauvegarde : aucune réussie depuis la mise en route (8 jours)', detail: ['Redémarrez le PC : la sauvegarde repart toute seule.', 'Le PC n\'a encore signalé aucune sauvegarde réussie. Sans sauvegarde, une panne ferait perdre les données des familles.', 'Si elle échoue encore, donnez ce message à Claude.'] }) },
    { titre: 'Alerte : clé IA refusée', groupe: G6, fonction: 'alerteAdmin', note: 'Ajouté à la galerie le 27/11 (épuration).', contenu: si('alerteAdmin', { titre: 'La clé IA (Anthropic) est refusée', detail: ['Créer une nouvelle clé dans la console Anthropic (rubrique API keys), puis prévenir Claude dans le projet Papote : il dit où la coller.', 'En attendant, le chat du site, l\'IA de l\'admin et la lecture des factures sont en panne.', 'Refus constaté sur le chat du site : erreur 401.'] }) },
    { titre: 'Demande de rappel du chat (avec la conversation)', groupe: G6, fonction: 'demandeRappel', contenu: si('demandeRappel', { nom: 'Julie Martin', telephone: '06 12 34 56 78', email: 'julie.martin@gmail.com', messages: CHAT }) },
    { titre: 'Récap du lundi : à faire cette semaine', groupe: G6, fonction: 'recapSemaine', contenu: si('recapSemaine', { aFaire: 3, lignes: [
      ['Cette semaine', ['150,00 € encaissés (3 paiements)', '2 nouvelles commandes', '6 abonnements payants en cours']],
      ['À faire', ['Commande ABCD-1234 : tablette à envoyer depuis 2 jours', 'Carte SIM 07 45 91 77 17 : recharge à faire avant le 3 novembre', 'Famille Mamie Jeanne : suspendue depuis 4 jours']],
      ['Franchise de TVA', ['1 250,00 € encaissés depuis le 1er janvier, soit 3 % du seuil de 37 500,00 €.']],
      ['Chat d\'aide', ['14 questions, 2 demandes de rappel', '2 questions sans réponse (donnez les réponses à Claude pour que le chat sache y répondre) :', '« Est-ce que ça marche en maison de retraite ? »', '« Peut-on mettre deux tablettes sur la même famille ? »']],
    ] }) },
    { titre: 'Livres comptables du mois', groupe: G6, fonction: 'livresComptables', contenu: si('livresComptables', { titres: ['Octobre 2026'], resume: [
      ['Octobre 2026', ['Recettes : 8 lignes, 410,00 €', 'Achats : 3 lignes, 389,70 €']],
    ] }) },
    { titre: 'E-mail d\'information (campagne de l\'admin)', groupe: G6, fonction: 'information', contenu: si('information', { objet: 'Du nouveau sur votre tablette Papote', message: 'Bonjour {prenom},\n\nLa tablette sait maintenant passer des appels téléphoniques : votre proche touche « Appeler », et votre téléphone sonne comme pour un vrai appel.\n\nRien à faire de votre côté : la mise à jour est automatique.', nom: 'Julie Martin', lienDesinscription: DESINSCRIPTION }) },
    { titre: 'Budget Google Cloud : alerte à 20 % du plafond', groupe: G6, fonction: 'budget', contenu: si('budget', { quoi: 'alerte', montant: '31,20 €', plafond: '150 €', familles: 12, economie: '150 €', urgence: '300 €', limite: '15 décembre à 09 h 20', mode: 'sans-reponse' }) },
    { titre: 'Budget Google Cloud : avertissement aux deux tiers', groupe: G6, fonction: 'budget', contenu: si('budget', { quoi: 'avertissement', montant: '104,50 €', plafond: '150 €', familles: 12, economie: '150 €', urgence: '300 €', limite: '15 décembre à 09 h 20', mode: 'sans-reponse' }) },
    { titre: 'Budget Google Cloud : ça monte vite', groupe: G6, fonction: 'budget', contenu: si('budget', { quoi: 'bond', montant: '64,00 €', plafond: '150 €', familles: 12, economie: '150 €', urgence: '300 €', limite: '15 décembre à 09 h 20', mode: 'sans-reponse', hausse: '22,00 €' }) },
    { titre: 'Budget Google Cloud : mode économie au plafond', groupe: G6, fonction: 'budget', contenu: si('budget', { quoi: 'economie', montant: '152,00 €', plafond: '150 €', familles: 12, economie: '150 €', urgence: '300 €', limite: '15 décembre à 09 h 20', mode: 'sans-reponse' }) },
    { titre: 'Budget Google Cloud : nouveau mois, fin du mode économie', groupe: G6, fonction: 'budget', contenu: si('budget', { quoi: 'fin-economie', montant: '3,00 €', plafond: '150 €', familles: 12, economie: '150 €', urgence: '300 €', limite: '15 décembre à 09 h 20', mode: 'sans-reponse' }) },
    { titre: 'Budget Google Cloud : urgent, double du plafond', groupe: G6, fonction: 'budget', contenu: si('budget', { quoi: 'urgence', montant: '306,00 €', plafond: '150 €', familles: 12, economie: '150 €', urgence: '300 €', limite: '15 décembre à 09 h 20', mode: 'sans-reponse' }) },
    { titre: 'Budget Google Cloud : rappel après « J\'ai vu »', groupe: G6, fonction: 'budget', contenu: si('budget', { quoi: 'rappel', montant: '340,00 €', plafond: '150 €', familles: 12, economie: '150 €', urgence: '300 €', limite: '15 décembre à 09 h 20', mode: 'sans-reponse' }) },
    { titre: 'Budget Google Cloud : coupure en cours (part avant la coupure)', groupe: G6, fonction: 'budget', contenu: si('budget', { quoi: 'coupure-en-cours', montant: '310,00 €', plafond: '150 €', familles: 12, economie: '150 €', urgence: '300 €', limite: '15 décembre à 09 h 20', mode: 'sans-reponse' }) },
    { titre: 'Budget Google Cloud : la coupure a échoué', groupe: G6, fonction: 'budget', contenu: si('budget', { quoi: 'coupure-ratee', montant: '310,00 €', plafond: '150 €', familles: 12, economie: '150 €', urgence: '300 €', limite: '15 décembre à 09 h 20', mode: 'sans-reponse' }) },
    { titre: 'Budget Google Cloud : tout est coupé', groupe: G6, fonction: 'budget', contenu: si('budget', { quoi: 'coupee', montant: '310,00 €', plafond: '150 €', familles: 12, economie: '150 €', urgence: '300 €', limite: '15 décembre à 09 h 20', mode: 'sans-reponse' }) },
  ];
}

// Ce qui se voit dans la boîte de réception, au-dessus de l'e-mail : expéditeur, objet, aperçu.
function enveloppe(contenu, largeur) {
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const apercu = (contenu.html.match(/<div style="display:none[^>]*>([^<]*)/) || [])[1] || '';
  const tete = `<div style="font:14px/1.4 Arial,sans-serif;color:#24212f;background:#fff;border-bottom:1px solid #e7e1d6;padding:12px 16px">
<div style="display:flex;gap:10px;align-items:center"><div style="width:36px;height:36px;border-radius:50%;background:#4f46e5;color:#fff;font-weight:bold;display:flex;align-items:center;justify-content:center;flex:none">P</div>
<div style="min-width:0"><div><b>Papote</b> <span style="color:#5f5a6b">&lt;contact@mapapote.fr&gt;</span></div><div style="font-weight:bold;font-size:15px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(contenu.subject)}</div>
<div style="color:#5f5a6b;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(apercu.replace(/&#847;|&zwnj;|&nbsp;/g, ' ').trim())}</div></div></div></div>`;
  // L'e-mail lui-même, tel que le client de messagerie l'affiche, sous l'en-tête.
  return contenu.html.replace(/<body([^>]*)>/i, `<body$1>${tete}`);
}

async function capturer({ browser, base, dossierImages, progression, dossierSource }) {
  const mail = require(path.join(dossierSource, 'mail.js'));
  const SCENES = scenes(mail).filter((s) => s.contenu);
  const resultats = [];
  let n = 0;
  const total = SCENES.length * TAILLES.length;
  for (const scene of SCENES) {
    for (const taille of TAILLES) {
      n++;
      const ctx = await browser.newContext({ viewport: { width: taille.width, height: taille.height }, deviceScaleFactor: 2, locale: 'fr-FR' });
      const page = await ctx.newPage();
      const erreurs = [];
      page.on('pageerror', (e) => erreurs.push(String(e.message || e)));
      // Pas d'internet : ni police, ni image. Un e-mail doit être lisible sans rien charger.
      await page.route('**/*', (r) => r.abort());
      await page.setContent(enveloppe(scene.contenu, taille.width), { waitUntil: 'domcontentloaded' });
      await page.waitForTimeout(150);
      const large = await page.evaluate(() => {
        const de = document.documentElement;
        return de.scrollWidth > de.clientWidth ? `page trop large (${de.scrollWidth} px pour ${de.clientWidth} px)` : '';
      });
      if (large) erreurs.push('Largeur : ' + large);
      // Le texte brut doit dire la même chose que le HTML : chaque chiffre en euros du HTML est dans le texte.
      const euros = (scene.contenu.html.match(/\d+(?:,\d+)?&nbsp;€/g) || []).map((e) => e.replace('&nbsp;', ' '));
      for (const e of euros) if (!scene.contenu.text.includes(e)) erreurs.push(`Texte brut sans « ${e} »`);
      const fichier = `emails-${String(n).padStart(3, '0')}.jpg`;
      await page.screenshot({ path: `${dossierImages}/${fichier}`, type: 'jpeg', quality: 70, fullPage: true, timeout: 15000 })
        .catch((e) => erreurs.push('Capture : ' + e.message.split('\n')[0]));
      resultats.push({ n, groupe: scene.groupe, titre: scene.titre, note: scene.note, fonction: scene.fonction, taille: taille.nom, fichier, erreurs, scene: SCENES.indexOf(scene) });
      await ctx.close();
      progression(`e-mails ${n}/${total}`);
    }
  }
  return resultats;
}

module.exports = { capturer, scenes, enveloppe, TAILLES };
