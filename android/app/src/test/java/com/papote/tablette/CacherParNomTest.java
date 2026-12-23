package com.papote.tablette;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

/** Applis du fabricant cachées par un morceau de leur nom (Installation.aCacherParNom), et relecture complète une fois par jour. */
public class CacherParNomTest {
    private static final String PAPOTE = "com.papote.tablette";

    @Test
    public void artorialEtCplogCaches() {
        assertTrue(Installation.aCacherParNom("com.blackview.artorial", 0, PAPOTE));
        assertTrue(Installation.aCacherParNom("com.sprd.cplog", 0, PAPOTE));
        assertTrue(Installation.aCacherParNom("com.unisoc.CPLog.ui", 0, PAPOTE));
    }

    @Test
    public void autresApplisGardees() {
        assertFalse(Installation.aCacherParNom("com.android.phone", 0, PAPOTE));
        assertFalse(Installation.aCacherParNom("com.google.android.gms", 0, PAPOTE));
        assertFalse(Installation.aCacherParNom("com.sprd.logmanager", 0, PAPOTE));
        assertFalse(Installation.aCacherParNom(null, 0, PAPOTE));
        assertFalse(Installation.aCacherParNom(PAPOTE, 0, PAPOTE));
    }

    @Test
    public void jamaisUneAppliPersistante() {
        // ApplicationInfo.FLAG_PERSISTENT = 8 : téléphone, modem, système ; même avec « cplog » dans le nom.
        assertFalse(Installation.aCacherParNom("com.sprd.cplog", 8, PAPOTE));
        assertFalse(Installation.aCacherParNom("com.sprd.cplog", 8 | 1, PAPOTE));
        assertTrue(Installation.aCacherParNom("com.sprd.cplog", 1, PAPOTE)); // appli système ordinaire (FLAG_SYSTEM)
    }

    @Test
    public void relectureCompleteUneFoisParJour() {
        assertEquals(24 * 3600_000L, Sync.FULL_REFRESH_MS);
    }
}
