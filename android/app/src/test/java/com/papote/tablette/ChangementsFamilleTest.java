package com.papote.tablette;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

/** Changements de la famille la nuit ou sur un réseau faible, et « vu » donné sans internet (relecture du 31/12). */
public class ChangementsFamilleTest {
    private static final long MIN = 60_000;

    @Test
    public void rappelChangeLaNuitLuToutDeSuite() {
        // Veille à 20 h, médicament ajouté à 20 h 30 pour 21 h : syncPosts vient de remettre la dernière lecture à 0.
        assertFalse(Sync.attendreLeMatin(true, true, 0));
        assertTrue("rien de changé : la relecture périodique attend le matin", Sync.attendreLeMatin(true, true, 123));
        assertFalse("jamais lus : lus même la nuit", Sync.attendreLeMatin(true, false, 123));
        assertFalse(Sync.attendreLeMatin(false, true, 123));
    }

    @Test
    public void lectureRateeNouvelEssaiSansAttendreLeTour() {
        long tour = 45 * MIN;
        assertEquals(tour, Sync.delaiRelectureRatee(tour, false, 0));
        assertEquals(MIN, Sync.delaiRelectureRatee(tour, true, 0));
        assertEquals(5 * MIN, Sync.delaiRelectureRatee(tour, true, 10 * MIN));
        assertEquals("après 2 heures : le rythme normal, carte SIM épargnée", tour, Sync.delaiRelectureRatee(tour, true, 121 * MIN));
        assertEquals("jamais plus tard que prévu", 4_000, Sync.delaiRelectureRatee(4_000, true, 0));
    }

    @Test
    public void vuEtCoeurDonnesSansInternetGardes() {
        Sync.Post connu = new Sync.Post(), lu = new Sync.Post();
        connu.seenAt = 1_000;
        connu.hearts = 1;
        Sync.garderVu(lu, connu);
        assertEquals(1_000, lu.seenAt);
        assertEquals(1, lu.hearts);
        lu.seenAt = 2_000; // l'heure du serveur, une fois l'écriture partie
        Sync.garderVu(lu, connu);
        assertEquals(2_000, lu.seenAt);
    }

    @Test
    public void fichierAbandonneUneNouvelleChanceToutesLesSixHeures() {
        long h = 60 * MIN, t = 1_800_000_000_000L;
        assertFalse("rien de raté", Sync.pardonner(false, 0, t));
        assertFalse(Sync.pardonner(true, t - 5 * h, t));
        assertTrue("sans attendre la relecture complète du lendemain", Sync.pardonner(true, t - 6 * h, t));
        assertTrue("horloge remise en arrière", Sync.pardonner(true, t + h, t));
    }
}
