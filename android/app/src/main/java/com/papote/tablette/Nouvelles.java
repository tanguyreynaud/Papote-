package com.papote.tablette;

import android.content.Context;
import android.content.SharedPreferences;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.util.Calendar;
import java.util.Locale;
import java.util.TimeZone;

/**
 * « Nouvelles d'aujourd'hui » (Loisirs, 24/12) : écrites chaque matin à 6 h par le serveur (functions/nouvelles.js),
 * lues une fois par jour ici. Du texte seulement, environ 6 Ko par jour, donc aussi sur la carte SIM.
 *   nouvelles/jour      les mêmes pour toutes les tablettes
 *   nouvelles/dep-07    « Ma région », d'après la ville de la météo
 * Gardées dans la tablette : elles restent lisibles sans internet. La page décide quoi montrer d'après leur date.
 */
final class Nouvelles {
    /** Pas encore prêtes (ou serveur éteint) : on redemande au plus toutes les 2 heures, quelques octets à chaque fois. */
    static final long ATTENTE_MS = 2 * 3600_000L;
    /** 6 h 20 : le serveur commence à 6 h. */
    static final int PREMIERE_MINUTE = 6 * 60 + 20;

    private Nouvelles() { }

    private static Calendar paris(long ms) {
        Calendar c = Calendar.getInstance(TimeZone.getTimeZone("Europe/Paris"), Locale.FRANCE);
        c.setTimeInMillis(ms);
        return c;
    }

    /** Jour à Paris, AAAA-MM-JJ. */
    static String jour(long ms) {
        Calendar c = paris(ms);
        return String.format(Locale.US, "%04d-%02d-%02d", c.get(Calendar.YEAR), c.get(Calendar.MONTH) + 1, c.get(Calendar.DAY_OF_MONTH));
    }

    /** Faut-il lire ? Une seule lecture réussie par jour, jamais avant 6 h 20, essais espacés. */
    static boolean aLire(long now, String dateGardee, long dernierEssai) {
        if (jour(now).equals(dateGardee)) return false;
        long depuis = now - dernierEssai;
        if (depuis >= 0 && depuis < ATTENTE_MS) return false;
        Calendar c = paris(now);
        return c.get(Calendar.HOUR_OF_DAY) * 60 + c.get(Calendar.MINUTE) >= PREMIERE_MINUTE;
    }

    /** Document Firestore { date, json } → { date, liste: […] } ; null s'il manque ou ne se lit pas. */
    static JSONObject lire(JSONObject document) {
        JSONObject f = document == null ? null : document.optJSONObject("fields");
        if (f == null) return null;
        String date = Firebase.str(f, "date");
        String json = Firebase.str(f, "json");
        if (date == null || json == null) return null;
        try {
            return new JSONObject().put("date", date).put("liste", new JSONArray(json));
        } catch (JSONException e) {
            return null;
        }
    }

    /** Ce que la page reçoit : { date, liste } ; « Ma région » seulement si elle est du même jour. */
    static JSONObject reunir(JSONObject jour, JSONObject region) throws JSONException {
        if (jour == null) return region;
        if (region == null || !jour.optString("date").equals(region.optString("date"))) return jour;
        JSONArray liste = new JSONArray();
        JSONArray[] deux = {region.getJSONArray("liste"), jour.getJSONArray("liste")};
        for (JSONArray a : deux) for (int i = 0; i < a.length(); i++) liste.put(a.get(i));
        return new JSONObject().put("date", jour.getString("date")).put("liste", liste);
    }

    /** « 07 » pour la ville de la météo ; null sans ville ou sans réponse. Demandé une fois par ville. */
    private static String departement(Context context, Http http, SharedPreferences prefs) throws Exception {
        if (!Meteo.hasCity(context)) return null;
        String ville = Meteo.lat(context) + "," + Meteo.lon(context);
        if (ville.equals(prefs.getString("nouvellesVille", null))) return prefs.getString("nouvellesDep", null);
        Http.Response r = http.request("GET", String.format(Locale.US,
                "https://geo.api.gouv.fr/communes?lat=%.4f&lon=%.4f&fields=departement&format=json",
                Meteo.lat(context), Meteo.lon(context)), null, null, null);
        if (!r.ok()) return null;
        String code = code(r.body);
        prefs.edit().putString("nouvellesVille", ville).putString("nouvellesDep", code).apply();
        return code;
    }

    static String code(String communes) throws JSONException {
        JSONArray a = new JSONArray(communes);
        JSONObject d = a.length() == 0 ? null : a.getJSONObject(0).optJSONObject("departement");
        String code = d == null ? "" : d.optString("code");
        return code.matches("[0-9AB]{2,3}") ? code : null;
    }

    /** Lecture du jour ; null si rien de neuf. */
    static JSONObject rafraichir(Context context, Http http, Firebase firebase, SharedPreferences prefs, long now) throws Exception {
        JSONObject gardees = gardees(prefs);
        if (!aLire(now, gardees == null ? null : gardees.optString("date"), prefs.getLong("nouvellesEssai", 0))) return null;
        prefs.edit().putLong("nouvellesEssai", now).apply();
        JSONObject jour = lire(firebase.get("nouvelles/jour", "date", "json"));
        // Pas encore celles du matin : on garde les précédentes et on ne lit pas la région pour rien.
        if (jour == null || (gardees != null && jour.optString("date").equals(gardees.optString("date")))) return null;
        JSONObject region = null;
        try {
            String dep = departement(context, http, prefs);
            if (dep != null) region = lire(firebase.get("nouvelles/dep-" + dep, "date", "json"));
        } catch (Exception e) {
            android.util.Log.w("PapoteNouvelles", "Ma région", e); // les autres thèmes arrivent quand même
        }
        JSONObject tout = reunir(jour, region);
        prefs.edit().putString("nouvellesGardees", tout.toString()).apply();
        return tout;
    }

    static JSONObject gardees(SharedPreferences prefs) {
        String json = prefs.getString("nouvellesGardees", null);
        if (json == null) return null;
        try {
            return new JSONObject(json);
        } catch (JSONException e) {
            return null;
        }
    }

    /** Tablette remise à neuf : tout est oublié. */
    static void oublier(SharedPreferences prefs) {
        prefs.edit().remove("nouvellesGardees").remove("nouvellesEssai").remove("nouvellesVille").remove("nouvellesDep").apply();
    }
}
