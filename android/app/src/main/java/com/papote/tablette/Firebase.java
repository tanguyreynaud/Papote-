package com.papote.tablette;

import android.content.Context;
import android.content.SharedPreferences;
import android.net.Uri;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.IOException;

/**
 * Accès à Firebase par ses API REST : compte de la tablette (e-mail et mot de passe) et Firestore.
 * Pas de SDK Firebase : l'appli reste petite et sans dépendance.
 */
final class Firebase {
    static final String PROJECT = "papote-famille";
    private static final String API_KEY = "AIzaSyAvoivJR8p-u2VxUWzlyHzTgP20-5ZG_-E";
    /**
     * Base Firestore utilisée : « (default) » (États-Unis) puis « eu » (Europe) après la migration.
     * La tablette lit config/base.database dans l'ancienne base et bascule d'elle-même (Sync).
     */
    static final String DEFAULT_DATABASE = "(default)";
    private static volatile String database = DEFAULT_DATABASE;

    static String database() { return database; }

    /** Bucket Firebase Storage (médias) : lu dans config/base.bucket, sinon celui d'origine. */
    private static volatile String bucket = "papote-famille.firebasestorage.app";

    static String bucket() { return bucket; }

    static void setBucket(String b) { if (b != null && !b.trim().isEmpty()) bucket = b.trim(); }

    /** Dépose un fichier dans Storage (compte de la tablette) et renvoie son adresse de téléchargement. */
    String uploadMedia(String path, String contentType, byte[] bytes) throws IOException, JSONException {
        String url = "https://firebasestorage.googleapis.com/v0/b/" + bucket + "/o?uploadType=media&name="
                + Uri.encode(path);
        Http.Response r = http.upload(url, contentType, bytes, token());
        if (!r.ok()) throw new ApiException(r.code, r.body);
        String tokens = new JSONObject(r.body).optString("downloadTokens", "");
        String tok = tokens.split(",")[0];
        return "https://firebasestorage.googleapis.com/v0/b/" + bucket + "/o/" + Uri.encode(path)
                + "?alt=media" + (tok.isEmpty() ? "" : "&token=" + tok);
    }

    static void setDatabase(String name) {
        database = name == null || name.trim().isEmpty() ? DEFAULT_DATABASE : name.trim();
    }

    /** Chemin des documents de la base en cours. */
    static String docs() { return docs(database); }

    static String docs(String db) { return "projects/" + PROJECT + "/databases/" + db + "/documents"; }
    private static final String FIRESTORE = "https://firestore.googleapis.com/v1/";

    /** Erreur HTTP renvoyée par Firebase. */
    static final class ApiException extends IOException {
        final int code;

        ApiException(int code, String body) {
            super("HTTP " + code + " " + body);
            this.code = code;
        }
    }

    private final Http http;
    private final SharedPreferences prefs;
    private String idToken;
    private long idTokenExpiry;

    Firebase(Context context, SharedPreferences prefs) {
        this.http = new Http(context);
        this.prefs = prefs;
    }

    String uid() {
        return prefs.getString("uid", null);
    }

    // ---------- Compte de la tablette (e-mail et mot de passe, plus de compte anonyme) ----------

    private static final String ACCOUNT_DOMAIN = "@tablettes.papote-famille.web.app";
    private static final String AUTH = "https://identitytoolkit.googleapis.com/v1/accounts:";

    synchronized String token() throws IOException, JSONException {
        if (idToken != null && System.currentTimeMillis() < idTokenExpiry) return idToken;
        String refresh = prefs.getString("refreshToken", null);
        if (refresh != null) {
            Http.Response r = http.request("POST",
                    "https://securetoken.googleapis.com/v1/token?key=" + API_KEY,
                    "application/x-www-form-urlencoded",
                    "grant_type=refresh_token&refresh_token=" + Uri.encode(refresh), null);
            if (r.ok()) {
                JSONObject j = new JSONObject(r.body);
                remember(j.getString("id_token"), j.getString("refresh_token"),
                        j.getString("user_id"), j.optLong("expires_in", 3600));
                return idToken;
            }
            if (r.code != 400) throw new ApiException(r.code, r.body);
            // Jeton refusé : on se reconnecte avec l'e-mail et le mot de passe de la tablette.
        }
        String email = prefs.getString("email", null);
        String password = prefs.getString("password", null);
        if (email != null && password != null) {
            Http.Response r = authCall("signInWithPassword", email, password, null);
            if (r.ok()) {
                rememberAuth(new JSONObject(r.body));
                prefs.edit().putBoolean("accountConverted", true).apply();
                return idToken;
            }
            // Refus passager (trop d'essais, compte suspendu un moment) : on garde ce compte. En créer un
            // autre changerait l'identité de la tablette, qui sortirait de sa famille pour de bon.
            // Tout autre refus aussi (clé refusée un moment, panne côté Google, quota) : un nouveau compte n'est
            // créé que si Firebase dit que celui-ci n'existe plus ou que son mot de passe est faux (nuit du 02/12).
            if (!compteDisparu(r.code, r.body)) throw new ApiException(r.code, r.body);
        }
        // Première installation : le compte est créé directement avec e-mail et mot de passe.
        email = "tablette-" + randomString(20).toLowerCase() + ACCOUNT_DOMAIN;
        password = randomString(32);
        prefs.edit().putString("email", email).putString("password", password).apply();
        Http.Response r = authCall("signUp", email, password, null);
        if (!r.ok()) throw new ApiException(r.code, r.body);
        rememberAuth(new JSONObject(r.body));
        prefs.edit().putBoolean("accountConverted", true).apply();
        return idToken;
    }

    /**
     * Connexion refusée avec l'e-mail et le mot de passe gardés : vrai seulement si Firebase dit que ce compte
     * n'existe plus (ou que le mot de passe est faux). Alors seulement la tablette se crée un nouveau compte.
     */
    static boolean compteDisparu(int code, String body) {
        if (code != 400 || body == null) return false;
        return body.contains("EMAIL_NOT_FOUND") || body.contains("INVALID_LOGIN_CREDENTIALS")
                || body.contains("INVALID_PASSWORD");
    }

    /**
     * Ancien compte anonyme : Firebase n'accepte pas d'y ajouter une adresse non vérifiée.
     * Quand on donne un nouveau code tablette, on l'abandonne : la tablette crée son compte
     * e-mail et mot de passe et rejoint la famille avec ce code.
     */
    /** Remise sur l'écran Bienvenue : la tablette oublie ses comptes (tablette et appels). */
    synchronized void forgetAll() {
        idToken = null;
        idTokenExpiry = 0;
        prefs.edit().remove("refreshToken").remove("uid").remove("email").remove("password")
                .remove("accountConverted").remove("callEmail").remove("callPassword")
                .remove("callAccountCreated").remove("callUid").apply();
    }

    synchronized void forgetAnonymous() {
        if (prefs.getBoolean("accountConverted", false)) return;
        idToken = null;
        idTokenExpiry = 0;
        prefs.edit().remove("refreshToken").remove("uid").remove("email").remove("password").apply();
    }

    boolean isAnonymous() {
        return !prefs.getBoolean("accountConverted", false);
    }

    private Http.Response authCall(String action, String email, String password, String idTokenOrNull)
            throws IOException, JSONException {
        JSONObject body = new JSONObject().put("email", email).put("password", password)
                .put("returnSecureToken", true);
        if (idTokenOrNull != null) body.put("idToken", idTokenOrNull);
        return http.request("POST", AUTH + action + "?key=" + API_KEY, "application/json", body.toString(), null);
    }

    private void rememberAuth(JSONObject j) throws JSONException {
        remember(j.getString("idToken"), j.getString("refreshToken"),
                j.getString("localId"), j.optLong("expiresIn", 3600));
    }

    /**
     * Second compte, pour les appels vidéo (appels.js a sa propre connexion Firebase) :
     * créé une fois sur Firebase, puis toujours le même. {"email": "...", "password": "..."}
     */
    // Verrou à part : appelée par la page (pont JavaScript, la page attend la réponse), elle ne doit pas
    // attendre token() ou ensureCallsAccount(), qui gardent le verrou de l'objet pendant un appel réseau
    // (jusqu'à 50 s sur un réseau lent). Précaution : les gels vus le 11/11 venaient du banc d'essai, pas d'ici.
    private final Object callsLock = new Object();

    String callsAccount() {
        String email, password;
        synchronized (callsLock) {
            email = prefs.getString("callEmail", null);
            password = prefs.getString("callPassword", null);
            if (email == null || password == null) {
                email = "tablette-appels-" + randomString(20).toLowerCase() + ACCOUNT_DOMAIN;
                password = randomString(32);
                prefs.edit().putString("callEmail", email).putString("callPassword", password).apply();
            }
        }
        try {
            return new JSONObject().put("email", email).put("password", password).toString();
        } catch (JSONException e) {
            return "{}";
        }
    }

    /** Crée le compte des appels sur Firebase s'il n'existe pas encore (hors du fil principal). */
    synchronized void ensureCallsAccount() {
        if (prefs.getBoolean("callAccountCreated", false) && prefs.getString("callUid", null) != null) return;
        try {
            JSONObject creds = new JSONObject(callsAccount());
            Http.Response r = authCall("signUp", creds.getString("email"), creds.getString("password"), null);
            if (!r.ok() && r.body.contains("EMAIL_EXISTS")) {
                r = authCall("signInWithPassword", creds.getString("email"), creds.getString("password"), null);
            }
            if (r.ok()) {
                prefs.edit().putBoolean("callAccountCreated", true)
                        .putString("callUid", new JSONObject(r.body).getString("localId")).apply();
            } else {
                android.util.Log.w("Papote", "Compte des appels : HTTP " + r.code + " " + r.body);
            }
        } catch (Exception e) {
            android.util.Log.w("Papote", "Compte des appels", e);
        }
    }

    String callsUid() {
        return prefs.getString("callUid", null);
    }

    static String randomString(int length) {
        String alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";
        java.security.SecureRandom rnd = new java.security.SecureRandom();
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < length; i++) sb.append(alphabet.charAt(rnd.nextInt(alphabet.length())));
        return sb.toString();
    }

    private void remember(String id, String refresh, String uid, long expiresIn) {
        idToken = id;
        idTokenExpiry = System.currentTimeMillis() + (expiresIn - 300) * 1000;
        prefs.edit().putString("refreshToken", refresh).putString("uid", uid).apply();
    }

    // ---------- Firestore ----------

    /** Lit un document ; renvoie null s'il n'existe pas. */
    JSONObject get(String path, String... fieldMask) throws IOException, JSONException {
        StringBuilder url = new StringBuilder(FIRESTORE).append(docs()).append('/').append(path);
        char sep = '?';
        for (String f : fieldMask) {
            url.append(sep).append("mask.fieldPaths=").append(Uri.encode(f));
            sep = '&';
        }
        Http.Response r = http.request("GET", url.toString(), null, null, token());
        if (r.code == 404) return null;
        if (!r.ok()) throw new ApiException(r.code, r.body);
        return new JSONObject(r.body);
    }

    /** Liste les documents d'une collection (jusqu'à 300), seulement les champs demandés (tous si aucun). */
    JSONArray list(String path, String... fieldMask) throws IOException, JSONException {
        StringBuilder url = new StringBuilder(FIRESTORE).append(docs()).append('/').append(path).append("?pageSize=300");
        for (String f : fieldMask) url.append("&mask.fieldPaths=").append(Uri.encode(f));
        Http.Response r = http.request("GET", url.toString(), null, null, token());
        if (!r.ok()) throw new ApiException(r.code, r.body);
        JSONArray docs = new JSONObject(r.body).optJSONArray("documents");
        return docs == null ? new JSONArray() : docs;
    }

    JSONArray runQuery(String parent, JSONObject structuredQuery) throws IOException, JSONException {
        String url = FIRESTORE + docs() + (parent.isEmpty() ? "" : "/" + parent) + ":runQuery";
        JSONObject body = new JSONObject().put("structuredQuery", structuredQuery);
        Http.Response r = http.request("POST", url, "application/json", body.toString(), token());
        if (!r.ok()) throw new ApiException(r.code, r.body);
        return new JSONArray(r.body);
    }

    void commit(JSONArray writes) throws IOException, JSONException {
        String url = FIRESTORE + docs() + ":commit";
        JSONObject body = new JSONObject().put("writes", writes);
        Http.Response r = http.request("POST", url, "application/json", body.toString(), token());
        if (!r.ok()) throw new ApiException(r.code, r.body);
    }

    static String docName(String path) {
        return docs() + "/" + path;
    }

    /**
     * Base à utiliser, lue dans l'ANCIENNE base : config/base.database (« eu » après la migration).
     * null si le document est absent ou illisible (on garde la base en cours).
     */
    String targetDatabase() throws IOException, JSONException {
        String url = FIRESTORE + docs(DEFAULT_DATABASE) + "/config/base?mask.fieldPaths=database&mask.fieldPaths=bucket";
        Http.Response r = http.request("GET", url, null, null, token());
        if (r.code == 404) return DEFAULT_DATABASE;
        if (!r.ok()) return null;
        JSONObject f = new JSONObject(r.body).optJSONObject("fields");
        String b = f == null ? null : str(f, "bucket");
        if (b != null && !b.trim().isEmpty()) bucket = b.trim();
        String db = f == null ? null : str(f, "database");
        return db == null || db.trim().isEmpty() ? DEFAULT_DATABASE : db.trim();
    }

    // ---------- Valeurs Firestore ----------

    static JSONObject string(String s) throws JSONException {
        return new JSONObject().put("stringValue", s);
    }

    static String str(JSONObject fields, String name) {
        JSONObject v = fields.optJSONObject(name);
        return v == null ? null : v.optString("stringValue", null);
    }

    static long integer(JSONObject fields, String name) {
        JSONObject v = fields.optJSONObject(name);
        if (v == null) return 0;
        try {
            return Long.parseLong(v.optString("integerValue", "0"));
        } catch (NumberFormatException e) {
            return 0;
        }
    }

    /** Horodatage Firestore (RFC 3339) en millisecondes, 0 si absent. */
    static long timestamp(JSONObject fields, String name) {
        JSONObject v = fields.optJSONObject(name);
        if (v == null) return 0;
        return parseTimestamp(v.optString("timestampValue", null));
    }

    static long parseTimestamp(String ts) {
        if (ts == null || ts.length() < 19) return 0;
        try {
            java.util.Calendar c = java.util.Calendar.getInstance(java.util.TimeZone.getTimeZone("UTC"));
            c.clear();
            c.set(Integer.parseInt(ts.substring(0, 4)), Integer.parseInt(ts.substring(5, 7)) - 1,
                    Integer.parseInt(ts.substring(8, 10)), Integer.parseInt(ts.substring(11, 13)),
                    Integer.parseInt(ts.substring(14, 16)), Integer.parseInt(ts.substring(17, 19)));
            long ms = c.getTimeInMillis();
            if (ts.length() > 20 && ts.charAt(19) == '.') {
                String frac = (ts.substring(20).replaceAll("[^0-9].*$", "") + "000").substring(0, 3);
                ms += Integer.parseInt(frac);
            }
            return ms;
        } catch (RuntimeException e) {
            return 0;
        }
    }
}
