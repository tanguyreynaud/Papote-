// Ce qu'un chapitre de famille.js utilise d'un chapitre chargé APRÈS lui (fichier écrit par outils/ranger/decouper.mjs).
// Les chapitres se chargent dans l'ordre de leur numéro ; un chapitre n'importe donc directement que les précédents.
// Chaque valeur ci-dessous est posée par son chapitre au moment où il se charge, et ne sert qu'ensuite (au toucher,
// à l'arrivée d'une donnée…), comme quand tout était dans un seul fichier.
export let amFamilyAdmin; // 04-besoin-d-aide-l-assistant.js
export function lierAmFamilyAdmin(v) { amFamilyAdmin = v; }
export let defilementAGarder; // 04-besoin-d-aide-l-assistant.js
export function lierDefilementAGarder(v) { defilementAGarder = v; }
export let empiler; // 04-besoin-d-aide-l-assistant.js
export function lierEmpiler(v) { empiler = v; }
export let fonduSousLesChoix; // 04-besoin-d-aide-l-assistant.js
export function lierFonduSousLesChoix(v) { fonduSousLesChoix = v; }
export let majReglagesChoix; // 04-besoin-d-aide-l-assistant.js
export function lierMajReglagesChoix(v) { majReglagesChoix = v; }
export let ouvrirOnglet; // 04-besoin-d-aide-l-assistant.js
export function lierOuvrirOnglet(v) { ouvrirOnglet = v; }
export let redescendreSurAccueil; // 04-besoin-d-aide-l-assistant.js
export function lierRedescendreSurAccueil(v) { redescendreSurAccueil = v; }
export let remplacer; // 04-besoin-d-aide-l-assistant.js
export function lierRemplacer(v) { remplacer = v; }
export let resterEnHaut; // 04-besoin-d-aide-l-assistant.js
export function lierResterEnHaut(v) { resterEnHaut = v; }
export let surUnOnglet; // 04-besoin-d-aide-l-assistant.js
export function lierSurUnOnglet(v) { surUnOnglet = v; }
export let VUES_PARCOURS; // 04-besoin-d-aide-l-assistant.js
export function lierVUES_PARCOURS(v) { VUES_PARCOURS = v; }
export let VUES_REGLAGES; // 04-besoin-d-aide-l-assistant.js
export function lierVUES_REGLAGES(v) { VUES_REGLAGES = v; }
export let watchType; // 04-besoin-d-aide-l-assistant.js
export function lierWatchType(v) { watchType = v; }
export let renderPhotos; // 05-photos-et-videos-galerie.js
export function lierRenderPhotos(v) { renderPhotos = v; }
export let renderVideos; // 05-photos-et-videos-galerie.js
export function lierRenderVideos(v) { renderVideos = v; }
export let closeViewer; // 06-visionneuse.js
export function lierCloseViewer(v) { closeViewer = v; }
export let openPhoto; // 06-visionneuse.js
export function lierOpenPhoto(v) { openPhoto = v; }
export let openVideo; // 06-visionneuse.js
export function lierOpenVideo(v) { openVideo = v; }
export let renderMessages; // 07-messages.js
export function lierRenderMessages(v) { renderMessages = v; }
export let verifierLimiteMessages; // 07-messages.js
export function lierVerifierLimiteMessages(v) { verifierLimiteMessages = v; }
export let showIntroTablette; // 08-premiere-ouverture-regler-la-tablette.js
export function lierShowIntroTablette(v) { showIntroTablette = v; }
export let closeSheets; // 10-ajouter-une-photo-ou-une.js
export function lierCloseSheets(v) { closeSheets = v; }
export let envoyerGarde; // 12-envois-en-attente-de-reseau.js
export function lierEnvoyerGarde(v) { envoyerGarde = v; }
export let oublierEnvoi; // 12-envois-en-attente-de-reseau.js
export function lierOublierEnvoi(v) { oublierEnvoi = v; }
export let outbox; // 12-envois-en-attente-de-reseau.js
export function lierOutbox(v) { outbox = v; }
export let queue; // 12-envois-en-attente-de-reseau.js
export function lierQueue(v) { queue = v; }
export let renderOutbox; // 12-envois-en-attente-de-reseau.js
export function lierRenderOutbox(v) { renderOutbox = v; }
export let MAX_VIDEO_SECONDS; // 13-fichiers-dans-firebase-storage.js
export function lierMAX_VIDEO_SECONDS(v) { MAX_VIDEO_SECONDS = v; }
export let removePost; // 13-fichiers-dans-firebase-storage.js
export function lierRemovePost(v) { removePost = v; }
export let sendPhotos; // 13-fichiers-dans-firebase-storage.js
export function lierSendPhotos(v) { sendPhotos = v; }
export let sendVideo; // 13-fichiers-dans-firebase-storage.js
export function lierSendVideo(v) { sendVideo = v; }
export let avatar; // 14-support.js
export function lierAvatar(v) { avatar = v; }
export let pruneOld; // 15-nettoyage-rester-dans-le-quota.js
export function lierPruneOld(v) { pruneOld = v; }
export let renderPhoneCard; // 16-reglages.js
export function lierRenderPhoneCard(v) { renderPhoneCard = v; }
export let renderRappelsPhotos; // 16-reglages.js
export function lierRenderRappelsPhotos(v) { renderRappelsPhotos = v; }
export let renderSettings; // 16-reglages.js
export function lierRenderSettings(v) { renderSettings = v; }
export let autoriserMedia; // 17-appel-video.js
export function lierAutoriserMedia(v) { autoriserMedia = v; }
export let recolorerBarres; // 17-appel-video.js
export function lierRecolorerBarres(v) { recolorerBarres = v; }
export let ouvrirReglagePause; // 18-mamie-appelle-audio.js
export function lierOuvrirReglagePause(v) { ouvrirReglagePause = v; }
export let hangupCall; // 19-sos-suivi-en-direct-un.js
export function lierHangupCall(v) { hangupCall = v; }
export let offerVideoMessage; // 19-sos-suivi-en-direct-un.js
export function lierOfferVideoMessage(v) { offerVideoMessage = v; }
export let quandSos; // 19-sos-suivi-en-direct-un.js
export function lierQuandSos(v) { quandSos = v; }
export let sosDeLaTablette; // 19-sos-suivi-en-direct-un.js
export function lierSosDeLaTablette(v) { sosDeLaTablette = v; }
export let sosFenetre; // 19-sos-suivi-en-direct-un.js
export function lierSosFenetre(v) { sosFenetre = v; }
export let tuileLibre; // 19-sos-suivi-en-direct-un.js
export function lierTuileLibre(v) { tuileLibre = v; }
export let renderRequests; // 20-famille-nom-de-la-personne.js
export function lierRenderRequests(v) { renderRequests = v; }
export let couleurBarres; // 21-apparence-clair-sombre-ou-automatique.js
export function lierCouleurBarres(v) { couleurBarres = v; }
export let ouvrirAbonnement; // 22-abonnement.js
export function lierOuvrirAbonnement(v) { ouvrirAbonnement = v; }
export let paused; // 22-abonnement.js
export function lierPaused(v) { paused = v; }
export let renderFactures; // 22-abonnement.js
export function lierRenderFactures(v) { renderFactures = v; }
export let carteReglages; // 23-boutons-de-l-assistant-bulle.js
export function lierCarteReglages(v) { carteReglages = v; }
export let euros; // 24-fin-de-contrat-annulation-de.js
export function lierEuros(v) { euros = v; }
export let jourMois; // 24-fin-de-contrat-annulation-de.js
export function lierJourMois(v) { jourMois = v; }
export let arreterSuiviWifi; // 25-tablette-a-distance-responsables.js
export function lierArreterSuiviWifi(v) { arreterSuiviWifi = v; }
export let renderRemote; // 25-tablette-a-distance-responsables.js
export function lierRenderRemote(v) { renderRemote = v; }
export let renderWifi; // 25-tablette-a-distance-responsables.js
export function lierRenderWifi(v) { renderWifi = v; }
export let appelActuel; // 26-reglages-chaque-valeur-s-affiche.js
export function lierAppelActuel(v) { appelActuel = v; }
export let closeSetting; // 26-reglages-chaque-valeur-s-affiche.js
export function lierCloseSetting(v) { closeSetting = v; }
export let estResponsable; // 26-reglages-chaque-valeur-s-affiche.js
export function lierEstResponsable(v) { estResponsable = v; }
export let etatReglage; // 26-reglages-chaque-valeur-s-affiche.js
export function lierEtatReglage(v) { etatReglage = v; }
export let etatsOuverture; // 26-reglages-chaque-valeur-s-affiche.js
export function lierEtatsOuverture(v) { etatsOuverture = v; }
export let OPTIONS_COUCHER; // 26-reglages-chaque-valeur-s-affiche.js
export function lierOPTIONS_COUCHER(v) { OPTIONS_COUCHER = v; }
export let OPTIONS_REVEIL; // 26-reglages-chaque-valeur-s-affiche.js
export function lierOPTIONS_REVEIL(v) { OPTIONS_REVEIL = v; }
export let RADIOS; // 26-reglages-chaque-valeur-s-affiche.js
export function lierRADIOS(v) { RADIOS = v; }
export let renderGenre; // 26-reglages-chaque-valeur-s-affiche.js
export function lierRenderGenre(v) { renderGenre = v; }
export let renderMeteo; // 26-reglages-chaque-valeur-s-affiche.js
export function lierRenderMeteo(v) { renderMeteo = v; }
export let renderRadioCarte; // 26-reglages-chaque-valeur-s-affiche.js
export function lierRenderRadioCarte(v) { renderRadioCarte = v; }
export let renderSosOrdre; // 26-reglages-chaque-valeur-s-affiche.js
export function lierRenderSosOrdre(v) { renderSosOrdre = v; }
export let renderTel; // 26-reglages-chaque-valeur-s-affiche.js
export function lierRenderTel(v) { renderTel = v; }
export let sansVocal; // 26-reglages-chaque-valeur-s-affiche.js
export function lierSansVocal(v) { sansVocal = v; }
export let sonnerieActuelle; // 26-reglages-chaque-valeur-s-affiche.js
export function lierSonnerieActuelle(v) { sonnerieActuelle = v; }
export let valeurHeure; // 26-reglages-chaque-valeur-s-affiche.js
export function lierValeurHeure(v) { valeurHeure = v; }
export let veilleActuelle; // 26-reglages-chaque-valeur-s-affiche.js
export function lierVeilleActuelle(v) { veilleActuelle = v; }
export let veilleChoisie; // 26-reglages-chaque-valeur-s-affiche.js
export function lierVeilleChoisie(v) { veilleChoisie = v; }
export let volumeActuel; // 26-reglages-chaque-valeur-s-affiche.js
export function lierVolumeActuel(v) { volumeActuel = v; }
export let renderPreparee; // 27-supprimer-la-famille-et-toutes.js
export function lierRenderPreparee(v) { renderPreparee = v; }
export let isAndroid; // 28-ajouter-a-l-ecran-d.js
export function lierIsAndroid(v) { isAndroid = v; }
export let isIos; // 28-ajouter-a-l-ecran-d.js
export function lierIsIos(v) { isIos = v; }
export let ago; // 29-veille-activite-de-la-tablette.js
export function lierAgo(v) { ago = v; }
export let numeroTablette; // 29-veille-activite-de-la-tablette.js
export function lierNumeroTablette(v) { numeroTablette = v; }
export let renderActivity; // 29-veille-activite-de-la-tablette.js
export function lierRenderActivity(v) { renderActivity = v; }
export let renderContact; // 29-veille-activite-de-la-tablette.js
export function lierRenderContact(v) { renderContact = v; }
export let renderTuileTelephone; // 29-veille-activite-de-la-tablette.js
export function lierRenderTuileTelephone(v) { renderTuileTelephone = v; }
export let tabletteEnLigne; // 29-veille-activite-de-la-tablette.js
export function lierTabletteEnLigne(v) { tabletteEnLigne = v; }
export let bumpFamilyRev; // 30-demarrage.js
export function lierBumpFamilyRev(v) { bumpFamilyRev = v; }
export let PRENOM_MANQUANT; // 30-demarrage.js
export function lierPRENOM_MANQUANT(v) { PRENOM_MANQUANT = v; }
export let rememberGenre; // 30-demarrage.js
export function lierRememberGenre(v) { rememberGenre = v; }
export let rememberPrenom; // 30-demarrage.js
export function lierRememberPrenom(v) { rememberPrenom = v; }
export let rememberTel; // 30-demarrage.js
export function lierRememberTel(v) { rememberTel = v; }
export let rememberVisage; // 30-demarrage.js
export function lierRememberVisage(v) { rememberVisage = v; }
export let renommerMonAnniversaire; // 30-demarrage.js
export function lierRenommerMonAnniversaire(v) { renommerMonAnniversaire = v; }
export let SANS_VISAGE; // 30-demarrage.js
export function lierSANS_VISAGE(v) { SANS_VISAGE = v; }
export let savedPrenom; // 30-demarrage.js
export function lierSavedPrenom(v) { savedPrenom = v; }
export let TEL_INVALIDE; // 30-demarrage.js
export function lierTEL_INVALIDE(v) { TEL_INVALIDE = v; }
export let TEL_MANQUANT; // 30-demarrage.js
export function lierTEL_MANQUANT(v) { TEL_MANQUANT = v; }
export let telDouble; // 30-demarrage.js
export function lierTelDouble(v) { telDouble = v; }
export let telPrisPar; // 30-demarrage.js
export function lierTelPrisPar(v) { telPrisPar = v; }
export let telPropre; // 30-demarrage.js
export function lierTelPropre(v) { telPropre = v; }
export let viderEcransFamille; // 30-demarrage.js
export function lierViderEcransFamille(v) { viderEcransFamille = v; }
export let ADRESSE_INCOMPLETE; // 31-connexion-et-choix-de-la.js
export function lierADRESSE_INCOMPLETE(v) { ADRESSE_INCOMPLETE = v; }
export let adresseIncomplete; // 31-connexion-et-choix-de-la.js
export function lierAdresseIncomplete(v) { adresseIncomplete = v; }
export let forgetInviteCode; // 31-connexion-et-choix-de-la.js
export function lierForgetInviteCode(v) { forgetInviteCode = v; }
export let INVITE_CODE_KEY; // 31-connexion-et-choix-de-la.js
export function lierINVITE_CODE_KEY(v) { INVITE_CODE_KEY = v; }
export let inviteCode; // 31-connexion-et-choix-de-la.js
export function lierInviteCode(v) { inviteCode = v; }
export let invitePour; // 31-connexion-et-choix-de-la.js
export function lierInvitePour(v) { invitePour = v; }
export let stopSession; // 31-connexion-et-choix-de-la.js
export function lierStopSession(v) { stopSession = v; }
export let defaultName; // 32-code-a-6-chiffres-appli.js
export function lierDefaultName(v) { defaultName = v; }
export let enterApp; // 32-code-a-6-chiffres-appli.js
export function lierEnterApp(v) { enterApp = v; }
export let renderFamilySwitch; // 32-code-a-6-chiffres-appli.js
export function lierRenderFamilySwitch(v) { renderFamilySwitch = v; }
export let showCode; // 32-code-a-6-chiffres-appli.js
export function lierShowCode(v) { showCode = v; }
