package com.papote.tablette;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

/** Sonneries choisies dans l'appli des proches : un son inconnu ou absent = le son d'origine. */
public class SonsTest {
    @Test
    public void sonInconnuOuAbsentDonneLeSonDOrigine() {
        assertEquals("tablette", Sons.appel(null));
        assertEquals("tablette", Sons.appel("cloche")); // un son d'arrivée n'est pas une sonnerie d'appel
        assertEquals("titania", Sons.appel("titania"));
        assertEquals("classique", Sons.appel("classique"));
        assertEquals("tablette", Sons.appel("horloge")); // retiré le 14/12 : Défaut
        assertEquals("dingdong", Sons.arrivee(""));
        assertEquals("dingdong", Sons.arrivee("autrefois"));
        assertEquals("dingdong", Sons.arrivee("sonnette")); // 14/12 : son des envois figé
    }

    @Test
    public void lesTroisSonsDeChaqueListeSontConnus() {
        for (String s : Sons.APPEL) assertTrue(Sons.appelConnu(s));
        for (String s : Sons.ARRIVEE) assertTrue(Sons.arriveeConnue(s));
        assertFalse(Sons.appelConnu(null));
        assertFalse(Sons.arriveeConnue("tablette"));
    }

    @Test
    public void lePlusPetitReglageSEntendEncore() {
        assertEquals(1, Sons.cran(7, 10)); // 0 avant le 01/01/2027 : sonnerie muette
        assertEquals(2, Sons.cran(15, 10));
        assertEquals(6, Sons.cran(7, 85));
        assertEquals(7, Sons.cran(7, 100));
        assertEquals(15, Sons.cran(15, 100));
    }
}
