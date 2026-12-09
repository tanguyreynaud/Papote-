package com.papote.tablette;

import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

/** Demande de redémarrage restée en attente (Tanguy, 09/12) : exécutée seulement si elle a moins de 10 minutes. */
public class OrdreRedemarrageTest {
    private static final long T = 1_765_000_000_000L;
    private static final long MIN = 60_000L;

    @Test
    public void demandeRecenteExecutee() {
        assertFalse(Sync.redemarrageTropVieux(T, T + 5_000));
        assertFalse("l'admin attend 4 min", Sync.redemarrageTropVieux(T, T + 4 * MIN));
        assertFalse(Sync.redemarrageTropVieux(T, T + 10 * MIN));
    }

    @Test
    public void demandeDeTroisJoursIgnoree() {
        assertTrue(Sync.redemarrageTropVieux(T, T + 10 * MIN + 1));
        assertTrue("tablette rallumée 3 jours après", Sync.redemarrageTropVieux(T, T + 3 * 24 * 60 * MIN));
    }

    @Test
    public void dateOuHeureInconnueCommeAvant() {
        assertFalse("demande sans date", Sync.redemarrageTropVieux(0, T));
        assertFalse("heure inconnue", Sync.redemarrageTropVieux(T, 0));
        assertFalse("horloge un peu en retard", Sync.redemarrageTropVieux(T, T - 2 * MIN));
    }
}
