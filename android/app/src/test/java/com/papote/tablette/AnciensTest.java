package com.papote.tablette;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

import java.util.List;

/** Photos et vidéos plus anciennes gardées sur la tablette (Tanguy, 29/12) : 500 envois, dont 50 vidéos. */
public class AnciensTest {
    private static final long MINUTE = 60_000L, JOUR = 24 * 60 * MINUTE;

    @Test
    public void vieilliOuEfface() {
        assertTrue("sorti des 60 derniers", Anciens.vieilli(true, 1000, 999));
        assertFalse("effacé parmi les récents", Anciens.vieilli(true, 1000, 1500));
        assertFalse("la relecture contient tout : effacé", Anciens.vieilli(false, 1000, 999));
        assertFalse("sans date", Anciens.vieilli(true, 1000, 0));
    }

    @Test
    public void seulementPhotosEtVideosGardees() {
        assertTrue(Anciens.concerne("photo", true));
        assertTrue(Anciens.concerne("video", true));
        assertFalse(Anciens.concerne("message", true));
        assertFalse(Anciens.concerne("voice", true));
        assertFalse("« Afficher dans son diaporama : Non »", Anciens.concerne("photo", false));
    }

    @Test
    public void controleRareSurLaSim() {
        assertTrue(Anciens.controler(false, false, JOUR));
        assertFalse(Anciens.controler(false, true, JOUR));
        assertTrue(Anciens.controler(false, true, 7 * JOUR));
        assertTrue("effacement possible", Anciens.controler(true, true, 30 * MINUTE));
        assertFalse("pas à chaque réglage changé", Anciens.controler(true, true, 5 * MINUTE));
        assertTrue("horloge reculée", Anciens.controler(false, true, -1));
    }

    @Test
    public void limites() {
        List<Boolean> photos = Anciens.tiennent(new boolean[600]);
        assertTrue(photos.get(499));
        assertFalse(photos.get(500));
        boolean[] v = new boolean[100];
        for (int i = 0; i < 60; i++) v[i] = true;
        List<Boolean> videos = Anciens.tiennent(v);
        assertTrue(videos.get(49));
        assertFalse("51e vidéo", videos.get(50));
        assertTrue("les photos plus vieilles restent", videos.get(99));
        assertEquals(100, videos.size());
    }
}
