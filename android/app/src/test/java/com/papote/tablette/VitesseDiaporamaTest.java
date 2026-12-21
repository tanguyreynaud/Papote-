package com.papote.tablette;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNull;

import org.junit.Test;

/**
 * Vitesse des photos réglée par la famille (options.diaporama, ap74) : « lent » et « rapide » passent à la page,
 * tout le reste vaut le rythme normal. Le rythme à l'écran est couvert par android/tests/diaporama-vitesse.test.js.
 */
public class VitesseDiaporamaTest {
    @Test
    public void lentEtRapideGardes() {
        assertEquals("lent", Sync.vitesseDiaporama("lent"));
        assertEquals("rapide", Sync.vitesseDiaporama("rapide"));
    }

    @Test
    public void autreChoseNormal() {
        assertNull(Sync.vitesseDiaporama(null));
        assertNull(Sync.vitesseDiaporama(""));
        assertNull(Sync.vitesseDiaporama("normal"));
        assertNull(Sync.vitesseDiaporama("LENT"));
    }
}
