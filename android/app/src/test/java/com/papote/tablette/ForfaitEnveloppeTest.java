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

    // videosRetenues(surSim, bloque, reserve, niveau, enveloppe, epuise) : ap06, 21/12.
    @Test
    public void jamaisSurLeWifi() {
        assertFalse(Forfait.videosRetenues(false, true, true, 4, true, false));
    }

    @Test
    public void carteCoupeeRetientA95OuEnveloppe() {
        assertTrue(Forfait.videosRetenues(true, true, false, 4, false, false));
        assertTrue(Forfait.videosRetenues(true, true, false, 0, true, false));
        assertTrue(Forfait.videosRetenues(true, true, false, 4, false, true));
        assertFalse(Forfait.videosRetenues(true, true, false, 3, false, false));
    }

    @Test
    public void carteAuRalentiSansReserveNeRetientJamais() {
        assertFalse(Forfait.videosRetenues(true, false, false, 4, true, false));
        assertFalse(Forfait.videosRetenues(true, false, false, 4, true, true));
    }

    @Test
    public void carteAuRalentiAvecReserveRetientJusquALEpuisement() {
        assertTrue(Forfait.videosRetenues(true, false, true, 4, false, false));
        assertTrue(Forfait.videosRetenues(true, false, true, 0, true, false));
        assertFalse(Forfait.videosRetenues(true, false, true, 4, true, true));
        assertFalse(Forfait.videosRetenues(true, false, true, 2, false, false));
    }

    @Test
    public void epuiseAuPlafond() {
        assertFalse(Forfait.epuise(1000, 999));
        assertTrue(Forfait.epuise(1000, 1000));
        assertFalse(Forfait.epuise(0, 5000));
    }
}
