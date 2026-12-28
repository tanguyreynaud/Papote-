package com.papote.tablette;

import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

/** Sans famille et sur batterie, la tablette s'endort au bout d'une demi-heure ; jamais chez un client (28/12). */
public class ReposTest {
    private static final long MIN = 60_000;

    @Test
    public void sansFamilleSurBatterieUneDemiHeure() {
        assertFalse(Repos.faut(true, false, false, 0));
        assertFalse(Repos.faut(true, false, false, 30 * MIN - 1));
        assertTrue(Repos.faut(true, false, false, 30 * MIN));
        assertTrue(Repos.faut(true, false, false, 48 * 60 * MIN));
    }

    @Test
    public void jamaisAvecUneFamille() {
        assertFalse(Repos.faut(false, false, false, 48 * 60 * MIN));
    }

    @Test
    public void jamaisSurLeChargeurNiPendantUnAppel() {
        assertFalse(Repos.faut(true, true, false, 48 * 60 * MIN));
        assertFalse(Repos.faut(true, false, true, 48 * 60 * MIN));
    }

    @Test
    public void horlogeIncoherente() {
        assertFalse(Repos.faut(true, false, false, -1));
    }
}
