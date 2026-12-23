package com.papote.tablette;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertTrue;

import org.json.JSONObject;
import org.junit.Test;

/** Statut « chez Papote » : par tablette, muette avant l'arrivée, jamais l'écran de l'atelier chez le client. */
public class ChezPapoteTest {
    private static JSONObject famille(String cle, String motif, String uid) throws Exception {
        return new JSONObject("{\"name\":{\"stringValue\":\"Mamie\"},\"chezPapote\":{\"mapValue\":{\"fields\":{\"" + cle
                + "\":{\"mapValue\":{\"fields\":{\"motif\":{\"stringValue\":\"" + motif + "\"},\"uids\":{\"arrayValue\":{\"values\":[{\"stringValue\":\""
                + uid + "\"},{\"nullValue\":null}]}}}}}}}}}");
    }

    @Test
    public void parTablette() throws Exception {
        JSONObject f = famille("CODE1234", "reparation", "tab");
        assertEquals("reparation", ChezPapote.motif(f, "CODE1234", "x"));
        assertEquals("par son compte, sans code", "reparation", ChezPapote.motif(f, null, "tab"));
        assertNull("l'autre tablette de la famille", ChezPapote.motif(f, "AUTRE123", "vieille"));
        assertNull("famille d'avant le statut", ChezPapote.motif(new JSONObject("{\"name\":{\"stringValue\":\"Mamie\"}}"), "CODE1234", "tab"));
        assertNull(ChezPapote.motif(new JSONObject("{\"chezPapote\":{\"mapValue\":{}}}"), "CODE1234", "tab"));
        assertNull(ChezPapote.motif(null, "CODE1234", "tab"));
    }

    @Test
    public void ecranSelonLeDemarrage() {
        assertNull(ChezPapote.ecran(null, 4, 4));
        assertEquals("atelier", ChezPapote.ecran("preparation", 4, 4));
        assertEquals("rallumée : chez le client, pour ce que la tablette en sait", "voyage", ChezPapote.ecran("preparation", 4, 5));
    }

    @Test
    public void envoisDAvantLArrivee() {
        assertTrue(ChezPapote.avantArrivee(1000, 2000));
        assertFalse(ChezPapote.avantArrivee(3000, 2000));
        assertFalse("tablette d'avant le statut", ChezPapote.avantArrivee(1000, 0));
    }

    @Test
    public void heureDuDemarrage() {
        assertEquals(900_000, ChezPapote.demarreLe(1_000_000, 100_000));
        assertEquals("horloge pas à l'heure", 0, ChezPapote.demarreLe(50, 100_000));
    }

    @Test
    public void extinctionJamaisChezLaPersonne() {
        assertTrue(ChezPapote.extinctionPermise(false, null));
        assertTrue(ChezPapote.extinctionPermise(true, "preparation"));
        assertFalse(ChezPapote.extinctionPermise(true, null));
    }
}
