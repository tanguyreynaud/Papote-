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
        assertTrue(ChezPapote.auDiaporama("photo", 1000, 2000));
        assertTrue(ChezPapote.auDiaporama("video", 1000, 2000));
        assertFalse(ChezPapote.auDiaporama("photo", 3000, 2000));
        assertFalse("tablette d'avant le statut", ChezPapote.auDiaporama("photo", 1000, 0));
        // Pas de place pour eux dans le diaporama : l'appli n'en envoie plus avant l'arrivée (29/12) ; s'il en reste un, il est montré.
        for (String type : new String[]{"message", "text", "voice", null}) assertFalse("" + type, ChezPapote.auDiaporama(type, 1000, 2000));
    }

    @Test
    public void photoEnvoyeePendantBonjour() {
        long a = 1_800_000_000_000L;
        assertEquals("l'accueil apparaît à la fin de « Bonjour »", a + 8_000, ChezPapote.arriveeApresBonjour(a, a + 8_000));
        assertEquals("« Redire Bonjour » le lendemain", a, ChezPapote.arriveeApresBonjour(a, a + 86_400_000L));
        assertEquals("pas d'arrivée connue", 0, ChezPapote.arriveeApresBonjour(0, a));
        assertEquals("horloge reculée", a, ChezPapote.arriveeApresBonjour(a, a - 1));
    }

    @Test
    public void toursRapprochesDepuisInternet() {
        long push = 45 * 60_000L;
        assertEquals(15_000, ChezPapote.delaiArrivee(push, 0));
        assertEquals(15_000, ChezPapote.delaiArrivee(push, 9 * 60_000L));
        assertEquals("après 10 minutes en ligne", push, ChezPapote.delaiArrivee(push, 10 * 60_000L));
        assertEquals("pas en ligne, ou chez sa famille", push, ChezPapote.delaiArrivee(push, -1));
        assertEquals(5_000, ChezPapote.delaiArrivee(5_000, 0));
    }

    @Test
    public void wifiDeLaMaisonGardePendantUneReparation() {
        java.util.List<String> connus = java.util.Arrays.asList("Livebox-Mamie", "Papote-Atelier", "");
        java.util.Set<String> mamie = java.util.Collections.singleton("Livebox-Mamie");
        assertEquals("celui de l'établi n'est pas gardé", mamie, ChezPapote.wifiMaison(connus, true, "Papote-Atelier"));
        assertEquals("sur la carte SIM", mamie, ChezPapote.wifiMaison(java.util.Collections.singletonList("Livebox-Mamie"), false, ""));
        assertTrue("nom illisible : aucun, dans le doute", ChezPapote.wifiMaison(connus, true, "").isEmpty());
        assertTrue(ChezPapote.wifiMaison(connus, true, null).isEmpty());
        // Entrée en réparation sur sa carte SIM : l'atelier, déjà connu, est écarté au moment de l'éteindre.
        java.util.Set<String> notes = ChezPapote.wifiMaison(connus, false, "");
        assertEquals(mamie, ChezPapote.wifiMaison(notes, true, "Papote-Atelier"));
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
