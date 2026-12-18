package com.papote.tablette;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

/** Accusé d'envoi des SMS (18/12) : « parti » seulement quand le réseau a pris tous les morceaux. */
public class SmsEnvoiTest {

    @Test
    public void attendTousLesMorceaux() {
        assertEquals("attente", SmsEnvoi.bilan(2, 1, 0));
        assertEquals("attente", SmsEnvoi.bilan(0, 0, 0));
        assertEquals("parti", SmsEnvoi.bilan(2, 2, 0));
    }

    @Test
    public void unMorceauRateSuffitAEchouer() {
        assertEquals("echec", SmsEnvoi.bilan(2, 1, 1));
        assertEquals("echec", SmsEnvoi.bilan(1, 0, 1));
    }

    @Test
    public void reessaisPendant30Minutes() {
        assertTrue(SmsEnvoi.encoreAReessayer(0, 29 * 60_000L));
        assertFalse(SmsEnvoi.encoreAReessayer(0, 30 * 60_000L));
        assertEquals(10_000L, SmsEnvoi.REESSAI_MS);
    }
}
