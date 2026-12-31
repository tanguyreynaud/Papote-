package com.papote.tablette;

import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

/** Ordres d'atelier : seulement par câble, jamais depuis une autre appli de la tablette. */
public class AtelierTest {
    @Test
    public void parCable() {
        assertTrue(Atelier.permis(true, false, "com.android.shell"));
        assertTrue(Atelier.permis(true, false, null)); // Android ne dit pas toujours d'où vient adb
    }

    @Test
    public void autreAppliRefusee() {
        assertFalse(Atelier.permis(true, false, "com.exemple.appli"));
        assertFalse(Atelier.permis(true, true, "com.android.shell")); // origine écrite à la main
    }

    @Test
    public void sansDebogageRienNePasse() {
        assertFalse(Atelier.permis(false, false, "com.android.shell"));
        assertFalse(Atelier.permis(false, false, null));
    }
}
