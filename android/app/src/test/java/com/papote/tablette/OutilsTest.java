package com.papote.tablette;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import java.io.IOException;
import org.junit.Test;

/** Petites fonctions de la tablette, essayées sans tablette (gradlew test). */
public class OutilsTest {

    @Test
    public void veilleDeNuitPasseMinuit() {
        assertTrue(Veille.inRange(23, 23, 7));
        assertTrue(Veille.inRange(0, 23, 7));
        assertTrue(Veille.inRange(6, 23, 7));
        assertFalse(Veille.inRange(7, 23, 7));
        assertFalse(Veille.inRange(12, 23, 7));
        assertFalse(Veille.inRange(22, 23, 7));
    }

    @Test
    public void veilleDansLaJournee() {
        assertTrue(Veille.inRange(13, 13, 15));
        assertFalse(Veille.inRange(15, 13, 15));
        assertFalse(Veille.inRange(9, 9, 9)); // de == a : jamais
    }

    @Test
    public void horodatageFirestore() {
        assertEquals(1761469200000L, Firebase.parseTimestamp("2025-10-26T09:00:00Z"));
        assertEquals(1761469200123L, Firebase.parseTimestamp("2025-10-26T09:00:00.123456Z"));
        assertEquals(1761469200500L, Firebase.parseTimestamp("2025-10-26T09:00:00.5Z"));
        assertEquals(0, Firebase.parseTimestamp(null));
        assertEquals(0, Firebase.parseTimestamp("2025-10-26"));
        assertEquals(0, Firebase.parseTimestamp("pas une date du tout"));
    }

    /** Réponse de MET Norway : heure par heure pendant 60 h, puis toutes les 6 h ; 10° le matin, 15° l'après-midi. */
    private static String reponseMeteo(String debutUtc, int jours) throws Exception {
        java.text.SimpleDateFormat iso = new java.text.SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss'Z'", java.util.Locale.US);
        iso.setTimeZone(java.util.TimeZone.getTimeZone("UTC"));
        long debut = iso.parse(debutUtc).getTime();
        org.json.JSONArray series = new org.json.JSONArray();
        for (int h = 0; h <= jours * 24; h += h < 60 ? 1 : 6) {
            java.util.Date t = new java.util.Date(debut + h * 3600_000L);
            int heure = Integer.parseInt(iso.format(t).substring(11, 13));
            org.json.JSONObject data = new org.json.JSONObject().put("instant", new org.json.JSONObject()
                    .put("details", new org.json.JSONObject().put("air_temperature", heure == 12 ? 15 : 10)));
            if (h < jours * 24) data.put("next_6_hours", new org.json.JSONObject()
                    .put("summary", new org.json.JSONObject().put("symbol_code", heure >= 9 && heure <= 13 ? "rain" : "clearsky_day")));
            series.put(new org.json.JSONObject().put("time", iso.format(t)).put("data", data));
        }
        return new org.json.JSONObject().put("properties", new org.json.JSONObject().put("timeseries", series)).toString();
    }

    @Test
    public void meteoDeLaSemaineAuNouvelAn() throws Exception {
        java.text.SimpleDateFormat iso = new java.text.SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss'Z'", java.util.Locale.US);
        iso.setTimeZone(java.util.TimeZone.getTimeZone("UTC"));
        long maintenant = iso.parse("2026-12-29T06:10:00Z").getTime();
        org.json.JSONObject jour = Meteo.parseForecast(reponseMeteo("2026-12-29T06:00:00Z", 9), maintenant).getJSONObject("daily");
        assertEquals("[\"2026-12-29\",\"2026-12-30\",\"2026-12-31\",\"2027-01-01\",\"2027-01-02\",\"2027-01-03\",\"2027-01-04\"]",
                jour.getJSONArray("time").toString());
        for (int d = 0; d < 7; d++) {
            assertEquals(63, jour.getJSONArray("weather_code").getInt(d));
            assertEquals(15, jour.getJSONArray("temperature_2m_max").getInt(d));
            assertEquals(10, jour.getJSONArray("temperature_2m_min").getInt(d));
        }
        // Réponse plus courte : les jours qui manquent ne sont pas inventés.
        org.json.JSONObject court = Meteo.parseForecast(reponseMeteo("2026-12-29T06:00:00Z", 3), maintenant).getJSONObject("daily");
        assertEquals(3, court.getJSONArray("time").length());
    }

    @Test
    public void symbolesMeteo() {
        assertEquals(0, Meteo.wmo("clearsky_day"));
        assertEquals(2, Meteo.wmo("partlycloudy_night"));
        assertEquals(80, Meteo.wmo("lightrainshowers_polartwilight"));
        assertEquals(95, Meteo.wmo("heavyrainandthunder"));
        assertEquals(3, Meteo.wmo(null));
    }

    @Test
    public void jetonAppCheckSeulementPourFirebase() {
        assertTrue(AppCheck.concerne("https://firestore.googleapis.com/v1/projects/x"));
        assertTrue(AppCheck.concerne("https://firebasestorage.googleapis.com/v0/b/x/o/y"));
        assertTrue(AppCheck.concerne("https://voix-abc.a.run.app/photo"));
        assertFalse(AppCheck.concerne("https://pirate.example/x.run.app/photo.jpg"));
        assertFalse(AppCheck.concerne("http://firestore.googleapis.com/v1"));
        assertFalse(AppCheck.concerne(null));
    }

    @Test
    public void ecrituresGardeesSeulementSiCaPeutPasser() {
        assertTrue(Sync.retryable(new IOException("pas de réseau")));
        assertTrue(Sync.retryable(new Firebase.ApiException(503, "")));
        assertTrue(Sync.retryable(new Firebase.ApiException(429, "")));
        assertTrue(Sync.retryable(new Firebase.ApiException(401, "")));
        assertFalse(Sync.retryable(new Firebase.ApiException(400, "FAILED_PRECONDITION"))); // envoi supprimé
        assertFalse(Sync.retryable(new Firebase.ApiException(403, "")));
        assertFalse(Sync.retryable(new Firebase.ApiException(404, "")));
    }

    @Test
    public void forfaitPaliers() {
        assertEquals(0, Forfait.niveau(1000, 0));
        assertEquals(0, Forfait.niveau(1000, 649));
        assertEquals(1, Forfait.niveau(1000, 650)); // 65 % (Tanguy, 07/12 : 2 h de visio nette avec 200 Mo de vidéos)
        assertEquals(2, Forfait.niveau(1000, 700));
        assertEquals(2, Forfait.niveau(1000, 799));
        assertEquals(3, Forfait.niveau(1000, 800)); // au-dessus de 80 % : appels sans image (Tanguy, 04/12)
        assertEquals(3, Forfait.niveau(1000, 949));
        assertEquals(4, Forfait.niveau(1000, 950));
        assertEquals(0, Forfait.niveau(0, 5000));   // pas de limite
        assertEquals(0, Forfait.niveau(1000, -1));  // compteur inconnu : on ne bride pas
        assertEquals(2, Forfait.niveau(2000, 1500)); // forfait 2 Go : 75 %
    }

    @Test
    public void forfaitDebutDuCycle() {
        java.util.TimeZone paris = java.util.TimeZone.getTimeZone("Europe/Paris");
        java.util.Calendar c = java.util.Calendar.getInstance(paris);
        c.clear();
        c.set(2026, java.util.Calendar.OCTOBER, 28, 13, 0, 0);
        long now = c.getTimeInMillis();
        // Jour du mois : le 15 → 15 octobre ; le 1er → 1er octobre.
        c.clear(); c.set(2026, java.util.Calendar.OCTOBER, 15, 0, 0, 0);
        assertEquals(c.getTimeInMillis(), Forfait.debutCycle(15, "", now));
        c.clear(); c.set(2026, java.util.Calendar.OCTOBER, 1, 0, 0, 0);
        assertEquals(c.getTimeInMillis(), Forfait.debutCycle(1, "", now));
        // Recharge Lyca du 20 septembre, cycles de 30 jours : 20 septembre, 20 octobre.
        c.clear(); c.set(2026, java.util.Calendar.OCTOBER, 20, 0, 0, 0);
        assertEquals(c.getTimeInMillis(), Forfait.debutCycle(1, "2026-09-20", now));
        // Recharge dans le futur (faute de frappe) : cycle précédent, jamais une date après aujourd'hui.
        assertTrue(Forfait.debutCycle(1, "2026-11-05", now) < now);
    }

    /** Passe « dates et heures » (09/12) : forfait du 29, 30 ou 31, février, année bissextile, nouvel an. */
    @Test
    public void forfaitDebutDuCycleFinDeMois() {
        assertEquals(paris(2027, 0, 31, 0), Forfait.debutCycle(31, "", paris(2027, 1, 10, 13)));  // 10 févr. : 31 janv.
        assertEquals(paris(2027, 1, 28, 0), Forfait.debutCycle(31, "", paris(2027, 2, 1, 9)));    // 1er mars : 28 févr.
        assertEquals(paris(2027, 2, 31, 0), Forfait.debutCycle(31, "", paris(2027, 2, 31, 10)));  // 31 mars : 31 mars
        assertEquals(paris(2027, 3, 30, 0), Forfait.debutCycle(31, "", paris(2027, 4, 15, 10)));  // 15 mai : 30 avril
        assertEquals(paris(2028, 1, 29, 0), Forfait.debutCycle(30, "", paris(2028, 2, 5, 10)));   // 2028 bissextile
        assertEquals(paris(2026, 11, 13, 0), Forfait.debutCycle(13, "", paris(2027, 0, 5, 10)));  // Sosh, nouvel an
        assertEquals(paris(2027, 0, 13, 0), Forfait.debutCycle(13, "", paris(2027, 0, 13, 0)));   // minuit pile du 13
        assertEquals(paris(2027, 2, 13, 0), Forfait.debutCycle(13, "", paris(2027, 2, 28, 3)));   // après l'heure d'été
    }

    private static long paris(int an, int mois, int jour, int heure) {
        java.util.Calendar c = java.util.Calendar.getInstance(java.util.TimeZone.getTimeZone("Europe/Paris"));
        c.clear();
        c.set(an, mois, jour, heure, 0, 0);
        return c.getTimeInMillis();
    }

    @Test
    public void texteApresRedemarrage() {
        assertEquals("La tablette a redémarré : Papote est revenue en 38 s, verrouillée sur Papote.",
                Sync.texteRedemarrage(38_400, true));
        assertEquals("La tablette a redémarré : Papote est revenue en 1 s, mais SANS le mode kiosque (à vérifier).",
                Sync.texteRedemarrage(0, false));
    }
}
