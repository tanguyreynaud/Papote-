package com.papote.tablette;

import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

/** Signes de vie « vue par la caméra » et « touchée » : un envoi à part par heure au plus (forfait SIM, 07/12). */
public class SyncSigneTest {
    private static final long MIN = 60_000, T = 1_796_000_000_000L;

    @Test
    public void premierSigneToutDeSuite() {
        assertTrue(Sync.signeTout(T, null, false));
    }

    @Test
    public void ensuiteUnParHeure() {
        assertFalse(Sync.signeTout(T + 5 * MIN, T, false));
        assertFalse(Sync.signeTout(T + 59 * MIN, T, false));
        assertTrue(Sync.signeTout(T + 60 * MIN, T, false));
    }

    @Test
    public void alerteDeLaFamilleToutDeSuite() {
        assertTrue(Sync.signeTout(T + 5 * MIN, T, true));
    }

    /** Signal « en ligne » : à l'échéance (44 min le jour), ou tout de suite pour annoncer une vidéo retenue par le forfait. */
    @Test
    public void signalEnLigneALEcheanceOuPourUneVideoRetenue() {
        assertTrue(Sync.signalDu(T, null, 44 * MIN, false));
        assertFalse(Sync.signalDu(T + 10 * MIN, T, 44 * MIN, false));
        assertTrue(Sync.signalDu(T + 44 * MIN, T, 44 * MIN, false));
        assertTrue(Sync.signalDu(T + 10 * MIN, T, 44 * MIN, true));
    }
}
