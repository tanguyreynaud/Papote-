package com.papote.tablette;

import static org.junit.Assert.assertEquals;

import org.json.JSONArray;
import org.junit.Test;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** Relevé quotidien de la carte SIM (15/12) : jours à écrire, familles d'applis, 5 plus grosses applis. */
public class ConsoJourTest {
    // 15/12/2026 13 h 00 à Paris (12 h 00 UTC).
    private static final long MIDI = 1797336000000L;

    @Test
    public void premierEnvoiRattrape7JoursPuisAujourdhui() {
        List<long[]> j = ConsoJour.joursAEcrire(null, MIDI);
        assertEquals(8, j.size());
        assertEquals("2026-12-08", ConsoJour.jour(j.get(0)[0]));
        assertEquals("2026-12-14", ConsoJour.jour(j.get(6)[0]));
        assertEquals(ConsoJour.minuit(MIDI, 0), j.get(6)[1]);
        assertEquals("2026-12-15", ConsoJour.jour(j.get(7)[0]));
        assertEquals(MIDI, j.get(7)[1]);
    }

    @Test
    public void hierDejaEnvoyeNeRepartPas() {
        List<long[]> j = ConsoJour.joursAEcrire("2026-12-14", MIDI);
        assertEquals(1, j.size());
        assertEquals("2026-12-15", ConsoJour.jour(j.get(0)[0]));
        assertEquals(2, ConsoJour.joursAEcrire("2026-12-13", MIDI).size());
    }

    @Test
    public void familles() {
        assertEquals("google", ConsoJour.famille("com.google.android.gms", 10100));
        assertEquals("google", ConsoJour.famille("com.android.vending", 10101));
        assertEquals("blackview", ConsoJour.famille("com.blackview.artorial", 10102));
        assertEquals("systeme", ConsoJour.famille("android", 1000));
        assertEquals("systeme", ConsoJour.famille(null, -5));
        assertEquals("autres", ConsoJour.famille("com.exemple.jeu", 10103));
    }

    @Test
    public void topLimiteA5EtIgnoreLesMiettes() throws Exception {
        Map<String, Long> m = new LinkedHashMap<>();
        for (int i = 1; i <= 7; i++) m.put("app" + i, i * 100L * 1024);
        m.put("miette", 10L * 1024);
        JSONArray t = ConsoJour.top(m, 5);
        assertEquals(5, t.length());
        assertEquals("app7 700", t.getJSONObject(0).getString("stringValue"));
    }

    @Test
    public void heuresDuJour() {
        long minuit = ConsoJour.minuit(MIDI, 0);
        List<long[]> h = ConsoJour.heures(minuit, MIDI);
        assertEquals(13, h.size()); // 0 h à 13 h, la dernière finit à 13 h pile
        assertEquals(minuit, h.get(0)[0]);
        assertEquals(MIDI, h.get(12)[1]);
        assertEquals(24, ConsoJour.heures(ConsoJour.minuit(MIDI, -1), minuit).size());
        // 25/10/2026, passage à l'heure d'hiver : 25 heures.
        long d = ConsoJour.minuit(1792926000000L, 0);
        assertEquals("2026-10-25", ConsoJour.jour(d));
        assertEquals(25, ConsoJour.heures(d, ConsoJour.minuit(d + 3600_000L * 12, 1)).size());
    }
}
