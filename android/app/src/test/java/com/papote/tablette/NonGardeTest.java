package com.papote.tablette;

import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

/** Envoi « Garder : Non » (Tanguy, 16/12) : oublié par la tablette environ 30 jours après avoir été vu. */
public class NonGardeTest {
    private static final long JOUR = 86_400_000L;
    private static final long MAINTENANT = 1_800_000_000_000L;

    @Test
    public void nonGardeVuIlYAPlusDe30JoursOublie() {
        assertTrue(Sync.nonGardeExpire(false, MAINTENANT - 31 * JOUR, MAINTENANT));
    }

    @Test
    public void nonGardeVuRecemmentReste() {
        assertFalse(Sync.nonGardeExpire(false, MAINTENANT - 29 * JOUR, MAINTENANT));
    }

    @Test
    public void nonGardeJamaisVuReste() {
        assertFalse(Sync.nonGardeExpire(false, 0, MAINTENANT));
    }

    @Test
    public void envoiGardeJamaisOublie() {
        assertFalse(Sync.nonGardeExpire(true, MAINTENANT - 365 * JOUR, MAINTENANT));
    }
}
