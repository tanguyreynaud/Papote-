package com.papote.tablette;

import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

/** Envois faits avant l'arrivée de la tablette dans la famille (Tanguy, 17/12) : seulement dans le diaporama. */
public class AvantArriveeTest {
    private static final long ARRIVEE = 1_800_000_000_000L;

    @Test
    public void envoiDAvant() {
        assertTrue(Sync.avantArrivee(ARRIVEE - 60_000L, ARRIVEE));
    }

    @Test
    public void envoiDApres() {
        assertFalse(Sync.avantArrivee(ARRIVEE + 1_000L, ARRIVEE));
    }

    @Test
    public void arriveeInconnueRienDAvant() {
        assertFalse(Sync.avantArrivee(ARRIVEE - 60_000L, 0));
    }

    @Test
    public void heureDEnvoiInconnuePasDAvant() {
        assertFalse(Sync.avantArrivee(0, ARRIVEE));
    }
}
