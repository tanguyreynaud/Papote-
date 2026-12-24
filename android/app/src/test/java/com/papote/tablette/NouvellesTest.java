package com.papote.tablette;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertTrue;

import org.json.JSONObject;
import org.junit.Test;

/** « Nouvelles d'aujourd'hui » : une lecture par jour, pas avant 6 h 20, région du même jour seulement. */
public class NouvellesTest {
    private static final long MIN = 60_000L, H = 60 * MIN;
    private static final long MINUIT = 1798066800000L; // 24/12/2026 0 h à Paris

    private static JSONObject doc(String date, String json) throws Exception {
        return new JSONObject().put("fields", new JSONObject().put("date", Firebase.string(date)).put("json", Firebase.string(json)));
    }

    @Test
    public void uneLectureParJour() {
        assertEquals("2026-12-24", Nouvelles.jour(MINUIT));
        assertEquals("2026-12-23", Nouvelles.jour(MINUIT - 1));
        assertFalse(Nouvelles.aLire(MINUIT + 6 * H + 19 * MIN, "2026-12-23", 0));
        assertTrue(Nouvelles.aLire(MINUIT + 6 * H + 20 * MIN, "2026-12-23", 0));
        assertTrue(Nouvelles.aLire(MINUIT + 8 * H, null, 0));
        assertFalse(Nouvelles.aLire(MINUIT + 8 * H, "2026-12-24", 0));
    }

    @Test
    public void pasPretesOnRedemandeDeuxHeuresPlusTard() {
        long essai = MINUIT + 7 * H;
        assertFalse(Nouvelles.aLire(essai + H, "2026-12-23", essai));
        assertTrue(Nouvelles.aLire(essai + 2 * H, "2026-12-23", essai));
        // Horloge revenue en arrière : pas de blocage.
        assertTrue(Nouvelles.aLire(essai, "2026-12-23", essai + 48 * H));
    }

    @Test
    public void regionDuMemeJourSeulement() throws Exception {
        JSONObject jour = Nouvelles.lire(doc("2026-12-24", "[{\"theme\":\"sport\"}]"));
        JSONObject region = Nouvelles.lire(doc("2026-12-24", "[{\"theme\":\"region\"}]"));
        JSONObject hier = Nouvelles.lire(doc("2026-12-23", "[{\"theme\":\"region\"}]"));
        assertEquals(2, Nouvelles.reunir(jour, region).getJSONArray("liste").length());
        assertEquals("region", Nouvelles.reunir(jour, region).getJSONArray("liste").getJSONObject(0).getString("theme"));
        assertEquals(1, Nouvelles.reunir(jour, hier).getJSONArray("liste").length());
        assertEquals(1, Nouvelles.reunir(jour, null).getJSONArray("liste").length());
    }

    @Test
    public void documentIllisible() throws Exception {
        assertNull(Nouvelles.lire(null));
        assertNull(Nouvelles.lire(new JSONObject()));
        assertNull(Nouvelles.lire(doc("2026-12-24", "pas du json")));
    }

    @Test
    public void departement() throws Exception {
        assertEquals("07", Nouvelles.code("[{\"departement\":{\"code\":\"07\",\"nom\":\"Ardèche\"}}]"));
        assertEquals("2A", Nouvelles.code("[{\"departement\":{\"code\":\"2A\"}}]"));
        assertNull(Nouvelles.code("[]"));
        assertNull(Nouvelles.code("[{\"departement\":{\"code\":\"../x\"}}]"));
    }
}
