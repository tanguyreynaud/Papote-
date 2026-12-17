package com.papote.tablette;

import android.app.usage.NetworkStats;
import android.app.usage.NetworkStatsManager;
import android.content.Context;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.net.ConnectivityManager;
import android.os.Process;
import android.telephony.TelephonyManager;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.Calendar;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.TimeZone;

/**
 * Relevé quotidien de la carte SIM (15/12, Tanguy : « comprendre en fin de mois où est passé le forfait »).
 * Un petit document par jour, families/{fid}/members/{uid}/consoSim/{AAAA-MM-JJ}, lu par l'admin :
 * total du jour sur la SIM, en Ko, rangé par appli (Papote, Google, Blackview, système, autres) + les 5 plus
 * grosses applis hors Papote par leur nom, et le compteur du forfait à ce moment-là. Android garde ~15 jours
 * d'historique par appli : la tablette rattrape jusqu'à 7 jours manqués. Papote est propriétaire de l'appareil,
 * ce qui lui donne accès à la conso de toutes les applis (NetworkStatsManager, sans autre autorisation).
 */
final class ConsoJour {
    private ConsoJour() { }

    static final TimeZone PARIS = TimeZone.getTimeZone("Europe/Paris");
    static final int RATTRAPAGE_JOURS = 7;
    /** Le jour en cours est réécrit au plus toutes les 6 h (journée à moitié faite, utile pour regarder « aujourd'hui »). */
    static final long INTERVALLE_MS = 6 * 3600_000L;
    /** Règles pas encore en ligne (refus) : on ne réessaie pas avant 24 h. */
    static final long PAUSE_REFUS_MS = 24 * 3600_000L;
    private static final String PREFS = "conso_jour";

    static SharedPreferences prefs(Context c) {
        return c.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    /** Faut-il écrire maintenant ? (dernier envoi il y a plus de 6 h, et pas de refus depuis moins de 24 h). */
    static boolean aFaire(Context c, long now) {
        SharedPreferences p = prefs(c);
        return now - p.getLong("envoyeLe", 0) >= INTERVALLE_MS && now - p.getLong("refuseLe", 0) >= PAUSE_REFUS_MS;
    }

    static void noterEnvoi(Context c, long now, String dernierJourComplet) {
        prefs(c).edit().putLong("envoyeLe", now).putString("jourComplet", dernierJourComplet).apply();
    }

    static void noterRefus(Context c, long now) {
        prefs(c).edit().putLong("refuseLe", now).putLong("envoyeLe", now).apply();
    }

    /** « AAAA-MM-JJ » du jour (heure de Paris) qui contient l'instant donné. */
    static String jour(long ms) {
        Calendar d = Calendar.getInstance(PARIS);
        d.setTimeInMillis(ms);
        return String.format(Locale.US, "%04d-%02d-%02d", d.get(Calendar.YEAR), d.get(Calendar.MONTH) + 1, d.get(Calendar.DAY_OF_MONTH));
    }

    /** Minuit (heure de Paris) du jour de l'instant donné, décalé de « decalage » jours. */
    static long minuit(long ms, int decalage) {
        Calendar d = Calendar.getInstance(PARIS);
        d.setTimeInMillis(ms);
        d.set(Calendar.HOUR_OF_DAY, 0);
        d.set(Calendar.MINUTE, 0);
        d.set(Calendar.SECOND, 0);
        d.set(Calendar.MILLISECOND, 0);
        d.add(Calendar.DAY_OF_MONTH, decalage);
        return d.getTimeInMillis();
    }

    /**
     * Jours à écrire : les jours complets pas encore envoyés (7 au plus, du plus ancien au plus récent), puis
     * aujourd'hui (partiel). Chaque élément = {début, fin} en ms.
     */
    static List<long[]> joursAEcrire(String dernierJourComplet, long now) {
        List<long[]> jours = new ArrayList<>();
        for (int i = RATTRAPAGE_JOURS; i >= 1; i--) {
            long debut = minuit(now, -i);
            if (dernierJourComplet != null && jour(debut).compareTo(dernierJourComplet) <= 0) continue;
            jours.add(new long[] {debut, minuit(now, -i + 1)});
        }
        jours.add(new long[] {minuit(now, 0), now});
        return jours;
    }

    /** Famille d'une appli d'après son nom de paquet (Papote est rangée à part, par son uid). */
    static String famille(String paquet, int uid) {
        if (uid >= 0 && uid < Process.FIRST_APPLICATION_UID) return "systeme";
        if (paquet == null || paquet.isEmpty()) return uid < 0 ? "systeme" : "autres";
        String p = paquet.toLowerCase(Locale.ROOT);
        if (p.startsWith("com.google.") || p.startsWith("com.android.vending") || p.startsWith("com.android.chrome")) return "google";
        if (p.contains("blackview") || p.contains("artorial") || p.contains("doke")) return "blackview";
        return "autres";
    }

    /**
     * Lit la conso SIM entre debut et fin, rangée par appli. Renvoie les champs Firestore du document du jour,
     * ou null si Android ne répond pas (pas de carte SIM, statistiques illisibles).
     */
    @SuppressWarnings({"MissingPermission", "deprecation"})
    static JSONObject releve(Context context, long debut, long fin, boolean complet) {
        NetworkStats stats = null;
        try {
            NetworkStatsManager nsm = (NetworkStatsManager) context.getSystemService(Context.NETWORK_STATS_SERVICE);
            TelephonyManager tm = (TelephonyManager) context.getSystemService(Context.TELEPHONY_SERVICE);
            String abonne = null;
            try { abonne = tm == null ? null : tm.getSubscriberId(); } catch (SecurityException ignored) { }
            stats = nsm.querySummary(ConnectivityManager.TYPE_MOBILE, abonne, debut, fin);
            Map<Integer, Long> parUid = new HashMap<>();
            NetworkStats.Bucket b = new NetworkStats.Bucket();
            while (stats.hasNextBucket()) {
                stats.getNextBucket(b);
                long o = b.getRxBytes() + b.getTxBytes();
                if (o > 0) parUid.merge(b.getUid(), o, Long::sum);
            }
            JSONObject f = champs(context, parUid, complet);
            f.put("heuresKo", new JSONObject().put("arrayValue", new JSONObject().put("values", heuresKo(nsm, abonne, debut, fin))));
            return f;
        } catch (Exception e) {
            return null;
        } finally {
            if (stats != null) stats.close();
        }
    }

    private static JSONObject champs(Context context, Map<Integer, Long> parUid, boolean complet) throws JSONException {
        PackageManager pm = context.getPackageManager();
        int moi = Process.myUid();
        Map<String, Long> familles = new HashMap<>();
        Map<String, Long> parAppli = new HashMap<>();
        long total = 0;
        for (Map.Entry<Integer, Long> e : parUid.entrySet()) {
            int uid = e.getKey();
            long o = e.getValue();
            total += o;
            if (uid == moi) { familles.merge("papote", o, Long::sum); continue; }
            String paquet = null;
            try {
                String[] p = uid >= 0 ? pm.getPackagesForUid(uid) : null;
                paquet = p != null && p.length > 0 ? p[0] : null;
            } catch (Exception ignored) { }
            familles.merge(famille(paquet, uid), o, Long::sum);
            String nom = paquet != null ? paquet : uid == -5 ? "partage de connexion" : uid == -4 ? "applis supprimées" : "système " + uid;
            parAppli.merge(nom, o, Long::sum);
        }
        JSONObject f = new JSONObject()
                .put("totalKo", entier(total / 1024))
                .put("complet", new JSONObject().put("booleanValue", complet));
        for (String cle : new String[] {"papote", "google", "blackview", "systeme", "autres"}) {
            Long o = familles.get(cle);
            f.put(cle + "Ko", entier((o == null ? 0 : o) / 1024));
        }
        f.put("top", new JSONObject().put("arrayValue", new JSONObject().put("values", top(parAppli, 5))));
        return f;
    }

    /** Les n plus grosses applis hors Papote, « paquet 1234 » (Ko), 50 Ko au moins. */
    static JSONArray top(Map<String, Long> parAppli, int n) throws JSONException {
        List<Map.Entry<String, Long>> l = new ArrayList<>(parAppli.entrySet());
        l.sort((a, b) -> Long.compare(b.getValue(), a.getValue()));
        JSONArray out = new JSONArray();
        for (Map.Entry<String, Long> e : l) {
            if (out.length() >= n || e.getValue() < 50 * 1024) break;
            String nom = e.getKey().length() > 60 ? e.getKey().substring(0, 60) : e.getKey();
            out.put(new JSONObject().put("stringValue", nom + " " + e.getValue() / 1024));
        }
        return out;
    }

    static JSONObject entier(long v) throws JSONException {
        return new JSONObject().put("integerValue", String.valueOf(v));
    }

    /** Au plus 25 heures dans une journée (jour du passage à l'heure d'hiver). */
    static final int HEURES_MAX = 25;

    /**
     * Les heures de la journée, de debut (minuit à Paris) à fin, chacune {début, fin} (la dernière peut être
     * entamée). Tanguy 15/12 : « je pensais avoir un relevé par heure » ; voir le jour et la nuit séparément.
     */
    static List<long[]> heures(long debut, long fin) {
        List<long[]> l = new ArrayList<>();
        for (long h = debut; h < fin && l.size() < HEURES_MAX; h += 3600_000L) l.add(new long[] {h, Math.min(fin, h + 3600_000L)});
        return l;
    }

    /**
     * Conso de toute la tablette sur la SIM, heure par heure, en Ko (Android garde le total de l'appareil heure par
     * heure). Une heure illisible vaut -1.
     */
    @SuppressWarnings("MissingPermission")
    private static JSONArray heuresKo(NetworkStatsManager nsm, String abonne, long debut, long fin) throws JSONException {
        JSONArray out = new JSONArray();
        for (long[] h : heures(debut, fin)) {
            long ko;
            try {
                NetworkStats.Bucket b = nsm.querySummaryForDevice(ConnectivityManager.TYPE_MOBILE, abonne, h[0], h[1]);
                ko = b == null ? 0 : (b.getRxBytes() + b.getTxBytes()) / 1024;
            } catch (Exception e) {
                ko = -1;
            }
            out.put(entier(ko));
        }
        return out;
    }
}
