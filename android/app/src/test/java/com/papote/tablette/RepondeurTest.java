package com.papote.tablette;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import android.telephony.TelephonyManager;

import org.junit.Test;

/** Répondeur de la carte SIM coupé (##002#) : quand le refaire, comment lire la réponse d'Android. */
public class RepondeurTest {
    private static final long T = 1_800_000_000_000L;
    private static final long JOUR = Repondeur.REESSAI_MS;

    @Test
    public void codeStandardDesOperateursFrancais() {
        assertEquals("##002#", Repondeur.CODE);
    }

    @Test
    public void jamaisEssayeOnLeFait() {
        assertTrue(Repondeur.aFaire("", "", "8933", 0, T));
    }

    @Test
    public void dejaCoupeSurCetteCarteOnNeRefaitRien() {
        assertFalse(Repondeur.aFaire("ok", "8933", "8933", T - 1000, T));
        assertFalse("des mois après aussi", Repondeur.aFaire("ok", "8933", "8933", T - 100 * JOUR, T));
        // Carte illisible ce jour-là : on ne recommence pas pour rien.
        assertFalse(Repondeur.aFaire("ok", "8933", "", T - 1000, T));
    }

    @Test
    public void nouvelleCarteOnRecommenceToutDeSuite() {
        assertTrue(Repondeur.aFaire("ok", "8933", "8944", T - 1000, T));
    }

    @Test
    public void echecUnEssaiParJourAuPlus() {
        assertFalse(Repondeur.aFaire("refuse", "", "8933", T - JOUR + 60_000, T));
        assertTrue(Repondeur.aFaire("refuse", "", "8933", T - JOUR, T));
        assertTrue("horloge revenue en arrière", Repondeur.aFaire("delai", "", "8933", T + JOUR, T));
    }

    @Test
    public void reponsesDAndroid() {
        assertEquals("refuse", Repondeur.raison(TelephonyManager.USSD_RETURN_FAILURE));
        assertEquals("indisponible", Repondeur.raison(TelephonyManager.USSD_ERROR_SERVICE_UNAVAIL));
        assertEquals("delai", Repondeur.raison(Repondeur.DELAI));
        assertEquals("erreur", Repondeur.raison(12345));
        assertTrue(Repondeur.definitif("refuse"));
        assertTrue(Repondeur.definitif("sans-permission"));
        assertFalse("un délai se retente tout de suite", Repondeur.definitif("delai"));
        assertFalse(Repondeur.definitif("indisponible"));
    }

    /** Orange/Sosh refuse ##002# par sendUssdRequest (T-003, 05/12) : le code est alors composé comme sur un clavier. */
    @Test
    public void refusParLaVoieUssdOnComposeLeCode() {
        assertTrue(Repondeur.parLeComposeur("refuse"));
        assertTrue(Repondeur.parLeComposeur("indisponible"));
        assertTrue(Repondeur.parLeComposeur("delai"));
        assertTrue(Repondeur.parLeComposeur("erreur"));
        assertFalse("sans droit d'appel, composer ne marcherait pas non plus", Repondeur.parLeComposeur("sans-permission"));
        assertFalse(Repondeur.parLeComposeur("sans-reseau"));
        assertFalse("jamais pendant un appel", Repondeur.parLeComposeur("occupe"));
        assertFalse(Repondeur.parLeComposeur(null));
        assertFalse("déjà composé", Repondeur.parLeComposeur(Repondeur.ENVOYE));
    }

    @Test
    public void codeComposeJamaisRenvoyePourLaMemeCarte() {
        // Code composé : jamais renvoyé pour cette carte (chaque envoi ouvre la fenêtre « Transfert d'appel »
        // du système par-dessus Papote, vue sur T-003 le 09/12). Avant : renvoyé chaque jour.
        assertFalse(Repondeur.aFaire(Repondeur.ENVOYE, "", "8933", T - JOUR + 60_000, T));
        assertFalse(Repondeur.aFaire(Repondeur.ENVOYE, "", "8933", T - JOUR, T));
        assertFalse(Repondeur.aFaire(Repondeur.ENVOYE, "8933", "8933", T - 100 * JOUR, T));
        assertFalse("carte illisible", Repondeur.aFaire(Repondeur.ENVOYE, "8933", "", T - 100 * JOUR, T));
        assertTrue("autre carte", Repondeur.aFaire(Repondeur.ENVOYE, "8933", "8944", T - 1000, T));
    }

    @Test
    public void leFauxAppelDuCodeNEstPasUnAppelDeMamie() {
        assertTrue(Repondeur.codeDeService(Repondeur.CODE));
        assertTrue(Repondeur.codeDeService("*#61#"));
        assertFalse(Repondeur.codeDeService("0639981234"));
        assertFalse(Repondeur.codeDeService("+33639981234"));
        assertFalse(Repondeur.codeDeService(""));
        assertFalse(Repondeur.codeDeService(null));
        assertFalse(Repondeur.codeDeService("#"));
    }
}
