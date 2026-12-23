package fr.mapapote.famille;

import static org.junit.Assert.assertArrayEquals;
import static org.junit.Assert.assertNull;

import org.junit.Test;

/** Taille de la vidéo préparée par le téléphone : mêmes règles que la page (web/js/video.js, 960 px). */
public class VideoPreteTest {
    @Test
    public void grandeVideoRameneeA960() {
        assertArrayEquals(new int[] {960, 540}, VideoPrete.taille(1920, 1080));
        assertArrayEquals(new int[] {540, 960}, VideoPrete.taille(1080, 1920));
    }

    @Test
    public void cotesPairs() {
        int[] t = VideoPrete.taille(4000, 2251);
        assertArrayEquals(new int[] {960, 540}, t);
    }

    @Test
    public void petiteVideoInchangee() {
        assertNull(VideoPrete.taille(640, 480));
        assertNull(VideoPrete.taille(0, 0));
    }
}
