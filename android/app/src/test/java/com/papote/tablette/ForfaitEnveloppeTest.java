package com.papote.tablette;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

/** Enveloppe des vidéos reçues sur la SIM (07/12) : 20 % du forfait, le reste gardé pour les appels. */
public class ForfaitEnveloppeTest {
    @Test
    public void unGoDonne200Mo() {
        assertEquals(200_000_000L, Forfait.enveloppeVideoOctets(1000));
    }

    @Test
    public void sousEtAuDessus() {
        assertFalse(Forfait.enveloppeVideoAtteinte(1000, 199_999_999L));
        assertTrue(Forfait.enveloppeVideoAtteinte(1000, 200_000_000L));
    }

    @Test
    public void forfaitSansLimiteJamaisAtteinte() {
        assertFalse(Forfait.enveloppeVideoAtteinte(0, Long.MAX_VALUE - 1));
    }
}
