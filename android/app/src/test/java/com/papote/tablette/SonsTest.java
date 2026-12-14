package com.papote.tablette;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

/** Sonneries choisies dans l'appli des proches : un son inconnu ou absent = le son d'origine. */
public class SonsTest {
    @Test
    public void sonInconnuOuAbsentDonneLeSonDOrigine() {
        assertEquals("classique", Sons.appel(null));
        assertEquals("classique", Sons.appel("cloche")); // un son d'arrivée n'est pas une sonnerie d'appel
        assertEquals("classique", Sons.appel("tablette")); // valeur d'avant le 14/12 : la sonnerie Blackview n'existe plus
        assertEquals("grave", Sons.appel("grave"));
        assertEquals("horloge", Sons.appel("horloge"));
        assertEquals("dingdong", Sons.arrivee(""));
        assertEquals("dingdong", Sons.arrivee("horloge"));
        assertEquals("dingdong", Sons.arrivee("sonnette")); // 14/12 : son des envois figé
    }

    @Test
    public void lesTroisSonsDeChaqueListeSontConnus() {
        for (String s : Sons.APPEL) assertTrue(Sons.appelConnu(s));
        for (String s : Sons.ARRIVEE) assertTrue(Sons.arriveeConnue(s));
        assertFalse(Sons.appelConnu(null));
        assertFalse(Sons.arriveeConnue("tablette"));
    }
}
