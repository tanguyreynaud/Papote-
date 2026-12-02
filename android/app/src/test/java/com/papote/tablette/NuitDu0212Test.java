package com.papote.tablette;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

/** Passe de nuit du 02/12 : identité de la tablette gardée, un seul tour de relecture, réponse au redémarrage. */
public class NuitDu0212Test {
    private static final long H = 3600_000L;
    private static final long T = 1_800_000_000_000L;

    // ----- Le compte de la tablette n'est recréé que s'il a vraiment disparu -----

    @Test
    public void compteSupprimeOnEnCreeUnAutre() {
        assertTrue(Firebase.compteDisparu(400, "{\"error\":{\"message\":\"EMAIL_NOT_FOUND\"}}"));
        assertTrue(Firebase.compteDisparu(400, "{\"error\":{\"message\":\"INVALID_LOGIN_CREDENTIALS\"}}"));
        assertTrue(Firebase.compteDisparu(400, "{\"error\":{\"message\":\"INVALID_PASSWORD\"}}"));
    }

    @Test
    public void refusPassagerLaTabletteGardeSonCompte() {
        assertFalse(Firebase.compteDisparu(400, "{\"error\":{\"message\":\"TOO_MANY_ATTEMPTS_TRY_LATER\"}}"));
        assertFalse(Firebase.compteDisparu(400, "{\"error\":{\"message\":\"USER_DISABLED\"}}"));
        assertFalse("clé refusée un moment", Firebase.compteDisparu(400, "{\"error\":{\"message\":\"API key not valid. Please pass a valid API key.\"}}"));
        assertFalse(Firebase.compteDisparu(400, "{\"error\":{\"message\":\"OPERATION_NOT_ALLOWED\"}}"));
        assertFalse("portail wifi qui répond à la place de Google", Firebase.compteDisparu(400, "<html>Bad Request</html>"));
        assertFalse(Firebase.compteDisparu(400, ""));
        assertFalse(Firebase.compteDisparu(400, null));
    }

    @Test
    public void panneDuServeurLaTabletteGardeSonCompte() {
        assertFalse(Firebase.compteDisparu(500, "EMAIL_NOT_FOUND"));
        assertFalse(Firebase.compteDisparu(503, ""));
        assertFalse(Firebase.compteDisparu(429, "INVALID_PASSWORD"));
        assertFalse(Firebase.compteDisparu(403, "INVALID_LOGIN_CREDENTIALS"));
    }

    // ----- Un seul prochain tour de relecture (données de la carte SIM) -----

    @Test
    public void sansReveilPendantLeTourLeSuivantAttendSonDelai() {
        assertFalse(Sync.tourToutDeSuite(4, 4));
    }

    @Test
    public void reveilPendantLeTourLeSuivantPartToutDeSuite() {
        assertTrue(Sync.tourToutDeSuite(4, 5));
        assertTrue(Sync.tourToutDeSuite(4, 9));
        assertTrue("compteur revenu à zéro", Sync.tourToutDeSuite(Integer.MAX_VALUE, Integer.MIN_VALUE));
    }

    // ----- Réponse à l'ordre « redémarrer » gardée tant qu'internet n'est pas revenu -----

    @Test
    public void reponseAuRedemarrageGardeeSixHeures() {
        assertTrue(Sync.redemarrageARepondre(T, T + 60_000));
        assertTrue(Sync.redemarrageARepondre(T, T + 6 * H));
        assertFalse(Sync.redemarrageARepondre(T, T + 6 * H + 1));
        assertTrue("date de la demande inconnue", Sync.redemarrageARepondre(0, T));
    }

    @Test
    public void horlogeFausseAuDemarrageOnNeGardePasPourToujours() {
        assertTrue("petit écart d'horloge", Sync.redemarrageARepondre(T, T - 10 * 60_000));
        assertFalse("horloge revenue en 1970", Sync.redemarrageARepondre(T, 5 * 60_000));
    }

    // ----- Serveur injoignable : un essai par minute 10 minutes, puis toutes les 5 minutes -----

    @Test
    public void horsLigneUnEssaiParMinutePuisToutesLesCinqMinutes() {
        assertEquals(60_000L, Sync.delaiHorsLigne(0));
        assertEquals(60_000L, Sync.delaiHorsLigne(9 * 60_000L + 59_000));
        assertEquals(5 * 60_000L, Sync.delaiHorsLigne(10 * 60_000L));
        assertEquals(5 * 60_000L, Sync.delaiHorsLigne(72 * H));
        assertEquals("horloge de démarrage incohérente : le plus économe", 5 * 60_000L, Sync.delaiHorsLigne(-1));
    }

    @Test
    public void troisJoursDeRefusDuServeurCoutentCinqFoisMoinsDeTours() {
        long tours = 0;
        for (long t = 0; t < 72 * H; t += Sync.delaiHorsLigne(t)) tours++;
        assertTrue("au plus 880 tours en 72 h (avant : 4 320)", tours <= 880);
    }

    // ----- Morceaux de mise à jour oubliés -----

    @Test
    public void vieuxMorceauxDeMiseAJourEffaces() {
        long j = 24 * H;
        assertTrue(Updater.resteDeMaj("maj-0123456789abcdef.apk.part", T - 8 * j, T));
        assertTrue(Updater.resteDeMaj("maj-0123456789abcdef.apk.part.info", T - 8 * j, T));
        assertTrue(Updater.resteDeMaj("maj-0123456789abcdef.apk", T - 30 * j, T));
        assertFalse("téléchargement en cours ou d'hier : gardé pour la reprise", Updater.resteDeMaj("maj-0123456789abcdef.apk.part", T - j, T));
        assertFalse(Updater.resteDeMaj("journal.txt", T - 30 * j, T));
        assertFalse(Updater.resteDeMaj("cache.json", T - 30 * j, T));
        assertFalse(Updater.resteDeMaj(null, T - 30 * j, T));
        assertFalse("date inconnue", Updater.resteDeMaj("maj-0123456789abcdef.apk.part", 0, T));
    }

    @Test
    public void installationSansAttenteReporteeSiAppelEnCours() {
        assertFalse(Updater.attendreLibre(() -> true, 0, 10));
        assertTrue(Updater.attendreLibre(() -> false, 0, 10));
    }

    // ----- Photo dont le téléchargement a été coupé : reprise dans les 5 minutes -----

    @Test
    public void photoPasEncoreLaAttendUnNouvelEssai() {
        assertTrue(Sync.photoEnAttente(true, false, 0, 0));
        assertTrue("2 des 3 suivantes seulement", Sync.photoEnAttente(true, true, 2, 3));
        assertFalse(Sync.photoEnAttente(true, true, 3, 3));
        assertFalse(Sync.photoEnAttente(true, true, 0, 0));
        assertFalse("vieille photo hors du diaporama : pas téléchargée", Sync.photoEnAttente(false, false, 0, 2));
    }

    @Test
    public void fichierEnAttenteLeTourVientDansCinqMinutes() {
        assertEquals(5 * 60_000L, Sync.delaiAvecMedia(30 * 60_000L, true));
        assertEquals(5 * 60_000L, Sync.delaiAvecMedia(2 * H, true));
        assertEquals("jamais rallongé", 60_000L, Sync.delaiAvecMedia(60_000L, true));
        assertEquals(30 * 60_000L, Sync.delaiAvecMedia(30 * 60_000L, false));
    }

    // ----- Tablette pas encore reliée : une lecture ratée ne vide plus l'écran d'attente -----

    @Test
    public void jumelageRateNouvelEssaiDansLaMinute() {
        assertEquals(60_000L, Sync.delaiJumelageRate(15 * 60_000L, true));
        assertEquals("jamais rallongé", 4_000L, Sync.delaiJumelageRate(4_000L, true));
        assertEquals(15 * 60_000L, Sync.delaiJumelageRate(15 * 60_000L, false));
    }

    // ----- Retour d'internet : un seul réveil, pas un par variation du débit de la 4G -----

    @Test
    public void seulLeVraiRetourDInternetReveille() {
        assertTrue(Sync.retourDInternet(true, false, true));
        assertFalse("internet déjà vu sur ce réseau : simple variation de débit", Sync.retourDInternet(true, true, true));
        assertFalse("le dernier tour avait réussi", Sync.retourDInternet(true, false, false));
        assertFalse("réseau sans internet", Sync.retourDInternet(false, false, true));
    }

    @Test
    public void pendantLInstallationLEcranDAttenteResteMemeSansReseau() {
        assertTrue(Sync.ecranInstallationGarde("ok", true));
        assertTrue(Sync.ecranInstallationGarde("offline", true));
        assertFalse("un message d'installation à lire passe toujours", Sync.ecranInstallationGarde("setup", true));
        assertFalse(Sync.ecranInstallationGarde("ok", false));
        assertFalse(Sync.ecranInstallationGarde("offline", false));
    }

    // ----- Jeton App Check : après une coupure, nouvel essai dans la minute -----

    @Test
    public void jetonAppCheckRedemandeViteApresUneCoupure() {
        assertEquals(60_000L, AppCheck.attenteApresEchec(true));
        assertEquals("le serveur a dit non : on n'insiste pas", 10 * 60_000L, AppCheck.attenteApresEchec(false));
    }
}
