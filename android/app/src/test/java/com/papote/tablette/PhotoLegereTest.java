package com.papote.tablette;

import static org.junit.Assert.assertEquals;

import org.junit.Test;

/**
 * Copie légère des photos (ap42, Tanguy 19/12) : sur la carte SIM, la tablette prend la photo en 1 280 px quand
 * l'envoi en a une ; en Wi-Fi, la photo en 2 048 px ; sans copie (envoi d'avant, photo déjà petite), la grande.
 */
public class PhotoLegereTest {
    private static final String GRANDE = "https://firebasestorage.googleapis.com/v0/b/x/o/a.jpg";
    private static final String LEGERE = "https://firebasestorage.googleapis.com/v0/b/x/o/b.jpg";

    @Test
    public void surSimLaCopieLegere() {
        assertEquals(LEGERE, Sync.adressePhoto(GRANDE, LEGERE, true));
    }

    @Test
    public void enWifiLaGrande() {
        assertEquals(GRANDE, Sync.adressePhoto(GRANDE, LEGERE, false));
    }

    @Test
    public void sansCopieLaGrandeMemeSurSim() {
        assertEquals(GRANDE, Sync.adressePhoto(GRANDE, null, true));
        assertEquals(GRANDE, Sync.adressePhoto(GRANDE, "", true)); // photo 2 à 5 sans copie dans un envoi multiple
    }
}
