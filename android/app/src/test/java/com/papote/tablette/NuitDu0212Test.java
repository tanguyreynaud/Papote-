package com.papote.tablette;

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
}
