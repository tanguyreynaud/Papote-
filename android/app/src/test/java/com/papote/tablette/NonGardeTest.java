package com.papote.tablette;

import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

/** Envoi « Afficher dans son diaporama : Non » (Tanguy, 17/12) : oublié par la tablette dès qu'il a été vu. */
public class NonGardeTest {
    private static final long MINUTE = 60_000L;
    private static final long MAINTENANT = 1_800_000_000_000L;

    @Test
    public void nonGardeVuOublie() {
        assertTrue(Sync.nonGardeExpire(false, MAINTENANT - 11 * MINUTE, MAINTENANT));
    }

    @Test
    public void nonGardeEncoreALEcranGarde() {
        assertFalse(Sync.nonGardeExpire(false, MAINTENANT - 2 * MINUTE, MAINTENANT));
    }

    @Test
    public void nonGardeJamaisVuReste() {
        assertFalse(Sync.nonGardeExpire(false, 0, MAINTENANT));
    }

    @Test
    public void envoiGardeJamaisOublie() {
        assertFalse(Sync.nonGardeExpire(true, MAINTENANT - 365L * 86_400_000L, MAINTENANT));
    }
}
