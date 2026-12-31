package com.papote.tablette;

import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.SharedPreferences;
import android.os.Handler;
import android.os.HandlerThread;
import android.util.Base64;
import android.telephony.TelephonyManager;
import android.util.Log;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashSet;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * Récupère régulièrement les envois de la famille et la météo, en arrière-plan.
 * Les photos sont enregistrées en fichiers pour ne pas faire transiter de gros textes vers la page.
 */
final class Sync {
    interface Listener {
        void onStatus(JSONObject status);
        void onPosts(JSONObject payload);
        void onWeather(JSONObject weather);
        /** Un nouvel envoi vient d'arriver (pas au premier chargement). */
        void onNewArrival();
        void onReminders(JSONObject payload);
        /** Photos de profil des membres et anniversaires. */
        void onFamily(JSONObject payload);
        /** Volume réglé depuis l'app famille (0-100), -1 si aucun réglage. */
        default void onVolume(int volume) { }
        /** Luminosité de jour changée depuis l'app famille : à appliquer tout de suite. */
        default void onLuminosite() { }
        /** La tablette n'est plus dans sa famille : la page oublie la famille des appels. */
        default void onFamilyLost() { }
        /** La base Firestore a changé (migration) : la page doit se recharger pour la suivre. */
        default void onDatabaseChanged(String database) { }
        /** Ordre « recharger » (tableau de bord) : la page se recharge, comme si l'écran était figé. */
        default void onRecharger() { }
        /** Ordre « simPin » : kiosque en pause, réglage du verrou de la carte SIM ouvert. */
        default void onSimPin() { }
        /**
         * Ordre « ecran » (Dépanner > « Voir l'écran de la tablette », responsables) : photo de ce que Papote affiche,
         * en JPEG léger. null si Papote n'est pas devant (autre écran ouvert) ou si la photo n'a pas pu être prise.
         */
        default byte[] onCaptureEcran() { return null; }
        /** Vrai pendant la veille de nuit (écran noir) : la photo ne montrerait que du noir. */
        default boolean enVeilleDeNuit() { return false; }
        /** Appel en cours ou qui sonne : l'ordre « ecran » est refusé. */
        default boolean ecranEnAppel() { return false; }
    }

    private static final String TAG = "PapoteSync";
    // Sans écoute en direct (page des appels en panne), la tablette interroge le serveur elle-même :
    // 2 min au plus serré (avant le 28/10 : 20 s, soit ≈ 780 Mo par mois sur la carte SIM).
    private static final long POLL_MS = 2 * 60_000;
    // Relecture complète de sécurité des 60 derniers envois, même si rien n'a changé dans la famille : une fois par jour
    // (Tanguy 23/12, forfait SIM ; 6 h avant, ≈ 6 Mo par mois de plus). Un envoi, un rappel, un proche ou une suppression
    // changent « rev » : relus au premier tour qui suit (réveil par le serveur, ou tour de 45 min si le réveil s'est
    // perdu), comme avant. Ne dépendent plus que d'elle : les changements sans « rev » (« vu », cœurs). Un fichier abandonné
    // après 3 ratés a une nouvelle chance toutes les 6 h (PARDON_MEDIA_MS).
    static final long FULL_REFRESH_MS = 24 * 3600_000L;
    // Quand la page reçoit les changements en direct, ce tour ne sert qu'au signal « en ligne » (heartbeat) :
    // 20 min, pour que le serveur voie la tablette au moins toutes les 45 min (alerte « ne répond plus »)
    // même si un tour manque.
    private static final long REALTIME_POLL_MS = 20 * 60_000;
    // Réveil par le serveur vérifié (Push.pret) : chaque changement réveille la tablette, le tour et le
    // signal « en ligne » passent à 45 min (Tanguy, 07/12, forfait SIM ≈ 7 Mo par mois de moins ; 30 min depuis le 28/10).
    // Le serveur et l'appli alertent à 1 h 40 sans signal (avant 1 h 10) : un tour manqué ne déclenche rien.
    // À PUBLIER APRÈS les fonctions et l'appli (functions/alertes.js, web/js/silence.js), sinon fausses alertes.
    private static final long PUSH_POLL_MS = 45 * 60_000;
    // La nuit (heures de veille de la famille, 23 h-5 h par défaut) : un tour toutes les 2 h seulement (Tanguy, 21/11 ;
    // 1 h avant, 28/10), et ni météo, ni rappels, ni proches relus. Les appels, les ordres et les envois réveillent
    // toujours la tablette par le push. Le serveur tolère 3 h de silence pendant la veille, et encore 30 min après le
    // réveil (functions/alertes.js), au lieu de 1 h 40 le jour.
    private static final long NIGHT_POLL_MS = 2 * 3600_000;
    // La météo n'affiche qu'aujourd'hui et demain : 2 h suffisent, et seulement si elle a changé (Meteo.forecast).
    /**
     * Météo lue 2 fois par jour (demande de Tanguy, 28/10) : au premier tour du matin et 12 h plus tard
     * (prévision du lendemain pour le soir). La réponse de MET Norway couvre 48 h heure par heure : entre
     * deux lectures, elle est simplement rejouée chaque heure pour que « maintenant » suive la journée.
     * Avant : toutes les 2 h ≈ 7 Mo/mois ; maintenant ≈ 1 Mo.
     */
    private static final long WEATHER_MS = 12 * 3600_000;
    private int derniereHeureMeteo = -1;
    private static final long REMINDERS_MS = 6 * 3600_000;
    private static final int MAX_POSTS = 60;
    /**
     * Envoi « Afficher dans son diaporama : Non » (garder: false, Tanguy 17/12) : montré une fois en grand, il ne doit
     * plus rester sur la tablette dès que Mamie l'a vu. La page ne le met déjà nulle part ailleurs ; ici, la tablette
     * l'oublie avec ses fichiers et ne le retélécharge jamais. 10 minutes après « vu » : jamais retiré pendant qu'il est
     * encore à l'écran (5 min au plus, 1 min après le visage). Il reste dans l'appli des proches. Jamais vu : gardé
     * (il revient une fois 1 h après, tablette.js).
     */
    static final long NON_GARDE_MS = 10 * 60_000L;

    /** Vrai pour un envoi non gardé vu depuis plus de NON_GARDE_MS : la tablette ne le garde plus. */
    static boolean nonGardeExpire(boolean garder, long seenAt, long maintenant) {
        return !garder && seenAt > 0 && maintenant - seenAt > NON_GARDE_MS;
    }
    // Tablettes déjà reliées avant le choix de la ville : la météo de Saint-Martin-de-Valamas, comme avant.
    private static final String LEGACY_CITY = "Saint-Martin-de-Valamas";
    private static final double LEGACY_LAT = 44.9372;
    private static final double LEGACY_LON = 4.3687;

    static final class Post {
        String id;
        String type;
        String text;
        String authorName;
        String authorUid;
        String imageUrl;
        String videoUrl;
        String createdAtRaw;
        long createdAt;
        long seenAt;
        long hearts;
        String imagePath;
        String audioPath;
        String videoPath;
        /** Voix Google du texte (functions/voix.js) : adresse en ligne, puis fichier local. */
        String voiceUrl;
        String voicePath;
        /** Annonce « Julie vous écrit : » (même voix), jouée avant le texte. */
        String announceUrl;
        String announcePath;
        /**
         * Copie légère de la photo (1 280 px, ap42, Tanguy 19/12) : prise à la place de imageUrl quand la tablette passe
         * par sa carte SIM. Absente pour une photo envoyée avant, ou déjà petite : la grande est prise, comme avant.
         */
        String legerUrl;
        /** Envoi de plusieurs photos : adresses et fichiers des photos 2 à 5 (copie légère, ou "" sans elle). */
        List<String> extraUrls = new ArrayList<>();
        List<String> extraLegers = new ArrayList<>();
        List<String> extraPaths = new ArrayList<>();
        long duration;
        long chunks;
        String mime;
        /** false = « juste pour dire bonjour » (14/12) : montré une fois, jamais gardé dans les photos de la tablette. */
        boolean garder = true;
        /** true = « Sans sonner » (17/12) : photos rangées dans le diaporama, sans carillon ni affichage en grand. */
        boolean diaporama;
        /** true = sorti des MAX_POSTS derniers envois, gardé pour l'accueil et le diaporama (Anciens.java, 29/12). */
        boolean ancien;
    }

    private final SharedPreferences prefs;
    private final Firebase firebase;
    private final Http http;
    private final File imageDir;
    private final Listener listener;
    private final HandlerThread thread = new HandlerThread("papote-sync");
    private final Handler handler;

    // Accès uniquement depuis le fil de synchronisation.
    private final Map<String, Post> posts = new LinkedHashMap<>();
    /** Téléchargements ratés par envoi (vocal, vidéo) : au-delà de MAX_ESSAIS_MEDIA, on n'insiste plus
     *  avant 6 h (PARDON_MEDIA_MS), le prochain envoi ou un redémarrage. Sinon un vocal dont le fichier n'existe plus
     *  coûterait deux requêtes à chaque tour, et une vidéo qui rate toujours serait reprise sur la SIM. */
    private final Map<String, Integer> essaisMedia = new HashMap<>();
    private static final int MAX_ESSAIS_MEDIA = 3;
    /** Fichiers abandonnés : nouvelle chance au plus tard toutes les 6 h, comme avant le passage de la relecture complète
     *  à 24 h (23/12). Rien n'est relu dans la base : une photo envoyée pendant 15 min de mauvais réseau ne doit pas
     *  attendre le lendemain. */
    static final long PARDON_MEDIA_MS = 6 * 3600_000L;
    private long dernierPardon;

    static boolean pardonner(boolean rates, long dernier, long now) {
        return rates && (now < dernier || now - dernier >= PARDON_MEDIA_MS);
    }
    private String familyName;
    /** « Bonjour Emma » dit par la voix Google (functions/voix.js, voixBonjour, 11/12) : adresse et texte écrits par le
     *  serveur sur la famille, fichier gardé sur la tablette. Sans fichier, la page le fait dire par la voix d'Android. */
    private volatile String bonjourUrl;
    private volatile String bonjourTexte;
    private String bonjourUrlLocal;
    private String bonjourPath;
    /** Phrase de l'essai du son (« Écouter » de l'app famille) dite par la voix Google (functions/voix.js, voixEssai,
     *  11/12 : plus de voix robotique) : même chemin que le Bonjour. Sans fichier, la voix d'Android la dit. */
    private volatile String essaiUrl;
    private volatile String essaiTexte;
    private volatile String essaiUrlLocal;
    private volatile File essaiFichier;
    private long essaiEssayeA;
    private String familyCode;
    private String textSize;
    /** Statut de l'abonnement (écrit par le serveur), vide si absent. */
    private String subscription = "";
    private long lastFullRefresh;
    private long lastRev = Long.MIN_VALUE; // marqueur de changement de la famille
    private volatile boolean realtime;
    private boolean loadedOnce;
    private long lastReminders;
    private String lastRemindersJson;
    private long lastFamilyExtras;
    // Anniversaire de la personne de la tablette (families/{fid}.naissance, donné dans l'appli, Tanguy 21/12) : null sans date.
    private JSONObject naissancePersonne;
    // Fiche de la famille pas encore lue depuis le démarrage : l'entrée « personne » déjà connue (cache) est gardée.
    private boolean naissanceLue;
    private String lastFamilyJson;
    private long lastWeather;
    private String lastPostsJson;
    private String lastStatusJson;
    private int photoLimit = 6;
    private final Context context;
    private boolean meteoReported;

    Sync(Context context, SharedPreferences prefs, Listener listener) {
        this.context = context.getApplicationContext();
        this.prefs = prefs;
        // Réveil du jumelage refusé par d'anciennes règles : nouvel essai à chaque démarrage.
        if (prefs.contains("pairingPushRefuse")) prefs.edit().remove("pairingPushRefuse").apply();
        this.firebase = new Firebase(context, prefs);
        AppCheck.setIdToken(firebase::token);
        this.http = new Http(context);
        this.imageDir = new File(context.getFilesDir(), "photos");
        this.listener = listener;
        imageDir.mkdirs();
        Firebase.setDatabase(prefs.getString("database", null));
        Firebase.setBucket(prefs.getString("bucket", null));
        if (prefs.getString("fid", null) != null && !Meteo.done(this.context)) {
            Meteo.save(this.context, LEGACY_CITY, LEGACY_LAT, LEGACY_LON);
        }
        thread.start();
        handler = new Handler(thread.getLooper());
    }

    void start() {
        poke();
        watchNetwork();
    }

    /**
     * Android prévient dès qu'internet revient (réseau « validé ») : la synchronisation repart
     * aussitôt et « Pas de connexion » disparaît, sans attendre le prochain tour.
     */
    private android.net.ConnectivityManager.NetworkCallback networkCallback;

    private void watchNetwork() {
        if (networkCallback != null || android.os.Build.VERSION.SDK_INT < 24) return;
        try {
            android.net.ConnectivityManager cm =
                    (android.net.ConnectivityManager) context.getSystemService(Context.CONNECTIVITY_SERVICE);
            networkCallback = new android.net.ConnectivityManager.NetworkCallback() {
                // Réseau sur lequel internet a déjà été vu : Android rappelle onCapabilitiesChanged à chaque
                // variation du débit de la 4G, et chaque rappel relançait un tour complet tant que le serveur
                // refusait (nuit du 02/12) : seul le vrai retour d'internet réveille.
                private android.net.Network valideSur;

                @Override
                public void onCapabilitiesChanged(android.net.Network network, android.net.NetworkCapabilities caps) {
                    boolean valide = caps.hasCapability(android.net.NetworkCapabilities.NET_CAPABILITY_VALIDATED);
                    boolean dejaVu = network.equals(valideSur);
                    if (valide) valideSur = network;
                    else if (dejaVu) valideSur = null;
                    if (retourDInternet(valide, dejaVu, "offline".equals(lastState))) poke();
                }

                @Override
                public void onLost(android.net.Network network) {
                    if (network.equals(valideSur)) valideSur = null;
                }
            };
            cm.registerDefaultNetworkCallback(networkCallback);
        } catch (Exception e) {
            networkCallback = null;
            Log.w(TAG, "Surveillance du réseau", e);
        }
    }

    /** Internet vient de revenir (pas déjà vu sur ce réseau) alors que le dernier tour a raté : on réessaie tout de suite. */
    static boolean retourDInternet(boolean valide, boolean dejaVuSurCeReseau, boolean horsLigne) {
        return valide && !dejaVuSurCeReseau && horsLigne;
    }

    /** Nouveau code tablette donné par ADB : on oublie la famille actuelle. */
    void reset() {
        handler.post(() -> {
            // Tablette encore sur un ancien compte anonyme : elle passe à son compte e-mail
            // et rejoint la famille avec le nouveau code.
            firebase.forgetAnonymous();
            boolean autreFamille = prefs.getString("fid", null) != null;
            prefs.edit().remove("fid").apply();
            posts.clear();
            dropCache();
            lastFullRefresh = 0;
            lastRev = Long.MIN_VALUE;
            lastPostsJson = null;
            File[] files = imageDir.listFiles();
            if (files != null) for (File f : files) f.delete();
            // Pas oublierFamille() : les numéros d'alerte (-Numeros) viennent d'arriver avec ce code.
            Telephone.garderNumeros(context, null);
            prefs.edit().remove(SmsEnvoi.A_REFAIRE).apply();
            Journal.effacer(context);
            // Nouveau code sur une tablette qui avait déjà une famille : rien d'elle ne suit, et la page repart à neuf
            // (sinon ses appels vidéo restaient dans l'ancienne famille). Tablette neuve : rien à oublier.
            if (autreFamille) {
                // Son jumelage aussi : le compte des appels s'en sert avant le code, il rentrait dans l'ancienne famille.
                prefs.edit().remove("pairing").remove("pairingExpires").remove("pairingFait").apply();
                oublierRestes();
                listener.onFamilyLost();
            }
        });
        start();
    }

    /** Renvoie à la page tout l'état connu (après un rechargement de la page). */
    void resend() {
        handler.post(() -> {
            if (lastStatusJson != null) {
                try { listener.onStatus(new JSONObject(lastStatusJson)); } catch (JSONException ignored) { }
            }
            restoreCache();
            lastPostsJson = null;
            // Jamais une liste vide avant la 1re lecture. Verrouillée : l'écran de verrou passe par là, même sans famille.
            if (loadedOnce || !posts.isEmpty() || perdue()) publishPosts();
            // Rappels, visages et proches connus : renvoyés tout de suite (sinon rien pendant 10 min
            // après un rechargement de la page), puis relus au prochain tour.
            try {
                if (lastRemindersJson != null) rappelsPourLaPage(new JSONObject(lastRemindersJson));
                if (lastFamilyJson != null) listener.onFamily(new JSONObject(lastFamilyJson));
            } catch (JSONException ignored) { }
            lastReminders = 0;
            lastFamilyExtras = 0;
            envoyerMeteoGardee();
            lastWeather = 0;
            refreshWeather();
        });
    }

    /** Dernière météo connue (moins de 6 h), envoyée tout de suite à la page avant la nouvelle lecture. */
    private void envoyerMeteoGardee() {
        String json = prefs.getString("meteoDerniere", null);
        long age = System.currentTimeMillis() - prefs.getLong("meteoDerniereA", 0);
        // Âge négatif : l'horloge n'est pas à l'heure (date d'usine, démarrage sans réseau) ; on ne sait
        // pas de quand date la météo gardée, on ne la montre pas (04/11).
        if (json == null || age < 0 || age > 6 * 3600_000L || !Meteo.hasCity(context)
                || System.currentTimeMillis() < Veille.HEURE_PLANCHER) return;
        try {
            JSONObject w = new JSONObject(json);
            listener.onWeather(w);
        } catch (JSONException ignored) { }
    }

    // ---------- Copie sur la tablette (redémarrage sans internet) ----------

    /**
     * Les derniers envois, rappels et proches sont gardés dans un fichier : une tablette redémarrée
     * sans internet affiche quand même ses photos et sonne pour ses rappels.
     */
    private File cacheFile() {
        return new File(context.getFilesDir(), "dernier-etat.json");
    }

    private boolean cacheRestored;

    private void restoreCache() {
        if (cacheRestored) return;
        cacheRestored = true;
        String fid = prefs.getString("fid", null);
        File f = cacheFile();
        if (fid == null || !f.exists() || loadedOnce) return;
        try {
            JSONObject c = new JSONObject(new String(java.nio.file.Files.readAllBytes(f.toPath()), "UTF-8"));
            if (!fid.equals(c.optString("fid"))) { dropCache(); return; }
            if (familyName == null) familyName = c.optString("familyName", null);
            if (familyCode == null) familyCode = c.optString("familyCode", null);
            if (textSize == null) textSize = c.optString("textSize", null);
            if (subscription.isEmpty()) subscription = c.optString("subscription", "");
            if (options.length() == 0 && c.optJSONObject("options") != null) options = c.getJSONObject("options");
            JSONArray arr = c.optJSONArray("posts");
            if (posts.isEmpty() && arr != null) {
                for (int i = 0; i < arr.length(); i++) {
                    Post p = postFromCache(arr.getJSONObject(i));
                    posts.put(p.id, p);
                }
            }
            if (lastRemindersJson == null && c.optJSONObject("reminders") != null) lastRemindersJson = c.getJSONObject("reminders").toString();
            if (lastFamilyJson == null && c.optJSONObject("family") != null) lastFamilyJson = c.getJSONObject("family").toString();
            if (lastFamilyJson != null && sosOrdre == null) sosOrdre = new JSONObject(lastFamilyJson).optJSONArray("sosOrdre");
            if (lastFamilyJson != null && reglagesAppel == null) reglagesAppel = new JSONObject(lastFamilyJson).optJSONObject("reglagesAppel");
            if (lastFamilyJson != null && sosPris == null) sosPris = new JSONObject(lastFamilyJson).optJSONObject("sosPris");
            restaurerPhotosGardees();
        } catch (Exception e) {
            Log.w(TAG, "Copie sur la tablette illisible", e);
            dropCache();
        }
    }

    private void saveCache() {
        String fid = prefs.getString("fid", null);
        if (fid == null) return;
        try {
            JSONArray arr = new JSONArray();
            for (Post p : posts.values()) arr.put(postToCache(p));
            JSONObject c = new JSONObject().put("fid", fid)
                    .put("familyName", familyName).put("familyCode", familyCode).put("textSize", textSize)
                    .put("subscription", subscription).put("options", options).put("posts", arr);
            if (lastRemindersJson != null) c.put("reminders", new JSONObject(lastRemindersJson));
            if (lastFamilyJson != null) c.put("family", new JSONObject(lastFamilyJson));
            File tmp = new File(context.getFilesDir(), "dernier-etat.json.tmp");
            java.nio.file.Files.write(tmp.toPath(), c.toString().getBytes("UTF-8"));
            if (!tmp.renameTo(cacheFile())) tmp.delete();
        } catch (Exception e) {
            Log.w(TAG, "Copie sur la tablette", e);
        }
    }

    /**
     * La tablette sort de sa famille (tablette revenue chez Papote, famille supprimée) : les photos, vidéos et
     * messages vocaux déjà téléchargés sont effacés du disque, et plus aucun numéro de l'ancienne famille ne peut
     * l'appeler (audit du départ, 11/11 : ils restaient jusqu'à la remise à zéro).
     */
    private void oublierFamille() {
        File[] files = imageDir.listFiles();
        if (files != null) for (File f : files) f.delete();
        Telephone.garderNumeros(context, null);
        // Numéros prévenus d'une coupure d'internet et SMS pas encore partis : ceux de l'ancienne famille aussi.
        prefs.edit().remove("alertNumbers").remove("smsAlerted").remove(SmsEnvoi.A_REFAIRE).apply();
        // Le journal part à la famille : la suivante ne doit pas y lire les prénoms de celle d'avant.
        Journal.effacer(context);
        oublierRestes();
    }

    /**
     * Le reste de l'ancienne famille : son nom (réponse aux SMS), sa ville et sa météo, ses proches déjà prévenus par
     * SMS, ses réponses en attente, et tout ce que Sync garde en mémoire jusqu'au prochain redémarrage. L'heure d'un appel
     * du 15 reste : le SAMU doit pouvoir rappeler dans l'heure.
     */
    private void oublierRestes() {
        android.content.SharedPreferences.Editor e = prefs.edit();
        for (String cle : prefs.getAll().keySet()) if (resteDeFamille(cle)) e.remove(cle);
        e.apply();
        Meteo.forget(context);
        new File(context.getFilesDir(), "dernier-etat.json.tmp").delete();
        essaisMedia.clear();
        familyName = null;
        familyCode = null;
        textSize = null;
        subscription = "";
        options = new JSONObject();
        sosOrdre = null;
        sosPris = null;
        reglagesAppel = null;
        createdBy = null;
        admins.clear();
        alerteNonVusDepuis = 0;
        bonjourUrl = null;
        bonjourTexte = null;
        bonjourUrlLocal = null;
        bonjourPath = null;
        essaiUrl = null;
        essaiTexte = null;
        essaiUrlLocal = null;
        essaiFichier = null; // rangé avec les photos, déjà effacé
        photoLimit = 6;
        loadedOnce = false; // la première lecture de la famille suivante n'est pas une arrivée de nouveaux envois
        lastRev = Long.MIN_VALUE;
        lastFullRefresh = 0;
        lastWifiReported = null;
        lastReminders = 0;
        lastFamilyExtras = 0;
        meteoReported = false;
    }

    /** Réglage gardé sur la tablette qui parle d'une famille précise, à effacer quand elle la quitte (oublierRestes). */
    static boolean resteDeFamille(String cle) {
        return cle.startsWith("smsReponse_") || cle.startsWith("essaisJour:") || RESTES.contains(cle);
    }

    private static final java.util.Set<String> RESTES = new java.util.HashSet<>(java.util.Arrays.asList("nomFamille",
            "tabletName", "meteoDerniere", "meteoDerniereA", "wifiReponse", "ordreRedemarrage", "ordreRedemarrageLe",
            "ordreRedemarrageTexte", "bonjourADire"));

    private void dropCache() {
        cacheFile().delete();
        aReprendre.clear();
        reprisSansPublier = 0;
        prefs.edit().remove("anciensControle").remove("anciensRepris").apply();
        photosGardees.clear();
        prefs.edit().remove("photosGardees").apply();
        prefs.edit().remove("ecrituresEnAttente").apply(); // écritures pour l'ancienne famille
        prefs.edit().remove("pushJetonEcrit").apply(); // le jeton push sera réécrit dans la nouvelle famille
        prefs.edit().remove("sortieCumul").remove("sortieDernier").remove("sortieDoutes").remove("sortieDepuis").apply();
        lastRemindersJson = null;
        lastFamilyJson = null;
        naissancePersonne = null; // celle de l'ancienne famille
        naissanceLue = false;
    }

    private static JSONObject postToCache(Post p) throws JSONException {
        return new JSONObject().put("id", p.id).put("type", p.type).put("text", p.text)
                .put("authorName", p.authorName).put("authorUid", p.authorUid)
                .put("imageUrl", p.imageUrl).put("legerUrl", p.legerUrl).put("videoUrl", p.videoUrl)
                .put("createdAtRaw", p.createdAtRaw).put("createdAt", p.createdAt)
                .put("seenAt", p.seenAt).put("hearts", p.hearts).put("garder", p.garder)
                .put("diaporama", p.diaporama).put("ancien", p.ancien)
                .put("imagePath", p.imagePath).put("audioPath", p.audioPath).put("videoPath", p.videoPath)
                .put("voiceUrl", p.voiceUrl).put("voicePath", p.voicePath)
                .put("announceUrl", p.announceUrl).put("announcePath", p.announcePath)
                .put("extraUrls", new JSONArray(p.extraUrls)).put("extraPaths", new JSONArray(p.extraPaths))
                .put("extraLegers", new JSONArray(p.extraLegers))
                .put("duration", p.duration).put("chunks", p.chunks).put("mime", p.mime);
    }

    private static Post postFromCache(JSONObject o) {
        Post p = new Post();
        p.id = o.optString("id");
        p.type = o.optString("type", null);
        p.text = o.optString("text", null);
        p.authorName = o.optString("authorName", null);
        p.authorUid = o.optString("authorUid", null);
        p.imageUrl = o.optString("imageUrl", null);
        p.legerUrl = o.optString("legerUrl", null);
        p.videoUrl = o.optString("videoUrl", null);
        p.createdAtRaw = o.optString("createdAtRaw", null);
        p.createdAt = o.optLong("createdAt");
        p.seenAt = o.optLong("seenAt");
        p.hearts = o.optLong("hearts");
        p.garder = o.optBoolean("garder", true);
        p.diaporama = o.optBoolean("diaporama", false);
        p.ancien = o.optBoolean("ancien", false);
        p.imagePath = o.optString("imagePath", null);
        p.audioPath = o.optString("audioPath", null);
        p.videoPath = o.optString("videoPath", null);
        p.voiceUrl = o.optString("voiceUrl", null);
        p.voicePath = o.optString("voicePath", null);
        p.announceUrl = o.optString("announceUrl", null);
        p.announcePath = o.optString("announcePath", null);
        JSONArray eu = o.optJSONArray("extraUrls");
        JSONArray ep = o.optJSONArray("extraPaths");
        for (int i = 0; eu != null && i < eu.length(); i++) p.extraUrls.add(eu.optString(i));
        for (int i = 0; ep != null && i < ep.length(); i++) p.extraPaths.add(ep.optString(i));
        JSONArray el = o.optJSONArray("extraLegers");
        for (int i = 0; el != null && i < el.length(); i++) p.extraLegers.add(el.optString(i, ""));
        p.duration = o.optLong("duration");
        p.chunks = o.optLong("chunks");
        p.mime = o.optString("mime", null);
        return p;
    }

    void stop() {
        // L'écran peut être refait (page arrêtée) : sans ceci, chaque ancienne synchronisation restait
        // prévenue par Android et relançait un fil arrêté.
        android.net.ConnectivityManager.NetworkCallback cb = networkCallback;
        networkCallback = null;
        if (cb != null) {
            try {
                ((android.net.ConnectivityManager) context.getSystemService(Context.CONNECTIVITY_SERVICE))
                        .unregisterNetworkCallback(cb);
            } catch (Exception ignored) { }
        }
        thread.quit();
        filSos.shutdown(); // un signal déjà demandé part quand même
    }

    private final Runnable loop = new Runnable() {
        @Override
        public void run() {
            final int reveilsVus;
            synchronized (verrouTour) { reveilsVus = reveils; }
            try {
                if (!cacheRestored) {
                    restoreCache();
                    if (!posts.isEmpty()) publishPosts();
                    envoyerMeteoGardee();
                    demarrerChezPapote();
                    try {
                        if (lastRemindersJson != null) rappelsPourLaPage(new JSONObject(lastRemindersJson));
                        if (lastFamilyJson != null) listener.onFamily(new JSONObject(lastFamilyJson));
                    } catch (JSONException ignored) { }
                }
                repondreRedemarrage();
                checkDatabase();
                // Installation par QR : inscription auprès du serveur (jeton du QR), tant qu'elle n'a pas réussi.
                String codeQr = Installation.inscrire(context, http);
                if (codeQr != null) {
                    codeQr = codeQr.toUpperCase().replaceAll("[^A-Z0-9]", "");
                    if (codeQr.length() == 8 && !codeQr.equals(prefs.getString("code", null))) {
                        prefs.edit().putString("code", codeQr).apply();
                        reset();
                    }
                }
                refreshWeather();
                reportWifi();
                syncPosts();
                syncReminders();
                syncFamilyExtras();
                ecrireJetonPush();
            } catch (Exception e) {
                Log.w(TAG, "Synchronisation", e);
            }
            // Pendant l'appairage, on regarde souvent si quelqu'un a tapé le code. Hors ligne, Android
            // prévient du retour d'internet (watchNetwork) ; un essai par minute reste en secours.
            boolean offline = "offline".equals(lastState);
            if (!offline) horsLigneDepuis = 0;
            else if (horsLigneDepuis == 0) horsLigneDepuis = android.os.SystemClock.elapsedRealtime();
            long delai = pairingActive() ? delaiJumelage(depuisJumelageVif(), jumelagePrevenu(), depuisCode(), avantNouveauCode())
                    : realtime ? (offline ? delaiHorsLigne(android.os.SystemClock.elapsedRealtime() - horsLigneDepuis) : nuit() ? Math.min(NIGHT_POLL_MS, msAvantLeJour()) : tourDuJour()) : tourSansPage();
            // Code en attente : renouvelé à l'heure dite (15 min), même quand la relecture n'est qu'un secours.
            if (pairingActive() && prefs.getString("pairing", null) != null) {
                long reste = avantNouveauCode();
                if (reste > 0) delai = Math.min(delai, reste + 1_000);
            }
            // Premier allumage : le serveur la dit arrivée en quelques secondes ; un message perdu ne la laisse pas attendre.
            if (!offline && "voyage".equals(ecranChezPapote()) && android.os.SystemClock.elapsedRealtime() < 10 * 60_000L) delai = Math.min(delai, 15_000);
            delai = delaiJumelageRate(delai, pairingActive() && jumelageRate);
            // Jamais au-delà de l'échéance du signal « en ligne » (batterie à jour toutes les 45 min).
            // Un seul prochain tour, jamais deux (nuit du 02/12) : un réveil arrivé pendant ce tour (push, retour
            // d'internet) avait déjà posé le sien, et celui-ci s'y ajoutait : deux relectures au lieu d'une
            // jusqu'au réveil suivant, donc le double de données sur la carte SIM.
            // Photo, vidéo ou vocal pas encore téléchargé (réseau faible) : pas d'attente de 30 minutes.
            if (realtime && !offline && !pairingActive()) {
                boolean attente = false;
                try { attente = mediaEnAttente(true); } catch (Exception ignored) { }
                delai = delaiAvecMedia(delai, attente);
            }
            if (!rappelsRates && !prochesRates) relectureRateeDepuis = 0;
            else if (relectureRateeDepuis == 0) relectureRateeDepuis = android.os.SystemClock.elapsedRealtime();
            delai = delaiRelectureRatee(delai, relectureRateeDepuis > 0 && !offline && !pairingActive(),
                    android.os.SystemClock.elapsedRealtime() - relectureRateeDepuis);
            synchronized (verrouTour) {
                handler.removeCallbacks(this);
                if (tourToutDeSuite(reveilsVus, reveils)) handler.post(this);
                else handler.postDelayed(this, Math.min(delai, avantSignal()));
            }
        }
    };

    private long horsLigneDepuis;

    /** La dernière lecture du jumelage a raté (réseau) : l'écran dit « attend internet », nouvel essai dans la minute. */
    private boolean jumelageRate;

    static long delaiJumelageRate(long delai, boolean rate) {
        return rate ? Math.min(delai, JUMELAGE_SANS_CODE_MS) : delai;
    }

    /**
     * Serveur injoignable : un essai par minute pendant 10 minutes (box qui redémarre), puis toutes les 5 minutes.
     * Le vrai retour d'internet réveille de toute façon la tablette tout de suite (watchNetwork), et un push aussi.
     * Sans cela, un serveur qui refuse (panne, quota) alors que la carte SIM marche coûtait un tour complet par
     * minute tant que ça durait (nuit du 02/12).
     */
    static long delaiHorsLigne(long depuisMs) {
        return depuisMs >= 0 && depuisMs < 10 * 60_000L ? 60_000L : SecoursPush.TOUR_BRIDE_MS;
    }

    private final Object verrouTour = new Object();
    private int reveils;

    /** Un réveil (poke) est arrivé pendant le tour : le suivant part tout de suite, sinon après son délai. */
    static boolean tourToutDeSuite(int reveilsAuDebut, int reveilsALaFin) {
        return reveilsAuDebut != reveilsALaFin;
    }

    /**
     * Sur les tablettes récentes, la page écoute la famille en direct (Firebase web) :
     * on n'interroge alors plus le serveur que toutes les 10 minutes, et tout de suite à chaque changement.
     */
    void setRealtime(boolean on) {
        realtime = on;
    }

    void poke() {
        synchronized (verrouTour) {
            reveils++;
            handler.removeCallbacks(loop);
            handler.post(loop);
        }
    }

    // ---------- Famille ----------

    private String familyId() throws IOException, JSONException {
        String fid = prefs.getString("fid", null);
        if (fid != null) {
            firebase.ensureCallsAccount();
            return fid;
        }
        // Code tablette : créé dans l'app famille (Réglages > Installer une tablette).
        String code = prefs.getString("code", null);
        if (code == null) {
            // Pas de code donné à l'installation : c'est le client qui relie la tablette (écran Bienvenue).
            pairingStep();
            return null;
        }
        JSONObject invite = firebase.get("invites/" + code);
        if (invite == null) {
            status("setup", "Le code tablette « " + codeLisible(code) + " » est inconnu.");
            return null;
        }
        JSONObject inviteFields = invite.getJSONObject("fields");
        if (!"tablette".equals(Firebase.str(inviteFields, "kind"))) {
            status("setup", "Ce code d'installation n'est pas celui d'une tablette.");
            return null;
        }
        fid = Firebase.str(inviteFields, "fid");
        String uid = firebase.uid();
        boolean member;
        try {
            member = firebase.get("families/" + fid + "/members/" + uid) != null;
        } catch (Firebase.ApiException e) {
            if (e.code != 403) throw e;
            member = false;
        }
        if (!member) {
            // Code de remplacement à usage unique, 7 jours (audit 8, R2) : la tablette le prend dans la même
            // écriture que sa fiche, avec son compte des appels (qui entre ensuite avec le même code, appels.js).
            // Déjà pris par ce compte (réponse perdue) : la fiche seule. Pris par une autre tablette : refusé.
            String pris = Firebase.str(inviteFields, "usedBy");
            if (pris != null && !pris.isEmpty() && !pris.equals(uid)) {
                status("setup", "Le code tablette « " + codeLisible(code) + " » a déjà servi pour une autre tablette : demandez un nouveau code à Papote.");
                return null;
            }
            firebase.ensureCallsAccount();
            String calls = firebase.callsUid();
            if (calls == null) return null; // compte des appels pas encore créé (réseau) : au tour suivant
            JSONObject fields = new JSONObject()
                    .put("name", Firebase.string("Tablette"))
                    .put("role", Firebase.string("tablette"))
                    .put("code", Firebase.string(code))
                    .put("canCall", new JSONObject().put("booleanValue", true));
            JSONObject write = new JSONObject()
                    .put("update", new JSONObject()
                            .put("name", Firebase.docName("families/" + fid + "/members/" + uid))
                            .put("fields", fields))
                    .put("updateTransforms", new JSONArray().put(new JSONObject()
                            .put("fieldPath", "joinedAt").put("setToServerValue", "REQUEST_TIME")))
                    .put("currentDocument", new JSONObject().put("exists", false));
            JSONArray writes = new JSONArray().put(write);
            if (pris == null || pris.isEmpty()) {
                writes.put(new JSONObject()
                        .put("update", new JSONObject()
                                .put("name", Firebase.docName("invites/" + code))
                                .put("fields", new JSONObject()
                                        .put("usedBy", Firebase.string(uid))
                                        .put("callsUid", Firebase.string(calls))))
                        .put("updateMask", new JSONObject().put("fieldPaths", new JSONArray().put("usedBy").put("callsUid")))
                        .put("updateTransforms", new JSONArray().put(new JSONObject()
                                .put("fieldPath", "usedAt").put("setToServerValue", "REQUEST_TIME")))
                        .put("currentDocument", new JSONObject().put("exists", true)));
            }
            try {
                firebase.commit(writes);
            } catch (Firebase.ApiException e) {
                if (e.code != 403) throw e;
                status("setup", "Le code tablette « " + codeLisible(code) + " » a expiré ou a déjà servi : demandez un nouveau code à Papote.");
                return null;
            }
        }
        prefs.edit().putString("fid", fid).apply();
        return fid;
    }

    /**
     * La tablette a-t-elle vraiment été retirée de sa famille ? Seulement après 72 h de refus continu
     * (SortieFamille, décision de Tanguy du 12/11) : sa fiche refusée ou absente alors qu'une lecture témoin
     * (config/base, ouverte à tout compte connecté) répond. Sans réseau, ou si le serveur refuse tout, rien ne
     * compte. Pendant une installation, tout de suite. En attendant, la tablette garde sa famille, ses photos et
     * ses numéros, et réessaie au tour suivant.
     */
    private boolean familleVraimentPerdue(String fid) {
        int fiche = codeLecture("families/" + fid + "/members/" + firebase.uid(), "role");
        int temoin = fiche == 200 ? 200 : codeLecture("config/base", "database");
        SortieFamille.Constat constat = SortieFamille.constat(fiche, temoin);
        if (constat == SortieFamille.Constat.INCERTAIN && temoin != 0 && fiche != 0 && !refusNote) {
            refusNote = true;
            Journal.log(context, "Serveur : accès refusé partout (fiche " + fiche + ", témoin " + temoin
                    + "), la tablette garde sa famille et réessaie");
        }
        SortieFamille.Compteur c = compteurSortie();
        boolean premier = c.vide();
        c.noter(constat, System.currentTimeMillis());
        boolean refus = constat == SortieFamille.Constat.REFUS;
        if (SortieFamille.quitter(c, refus, prefs.getBoolean("installEnCours", false) || chezPapote())) {
            garderCompteurSortie(new SortieFamille.Compteur(0, 0));
            return true;
        }
        garderCompteurSortie(c);
        if (refus && premier) {
            Journal.log(context, "Fiche de la tablette introuvable : la tablette garde sa famille, 72 h de vérifications avant de la quitter");
        }
        return false;
    }

    private boolean refusNote;

    /** Compteur du refus continu, gardé dans les réglages de la tablette (il survit à un redémarrage). */
    private SortieFamille.Compteur compteurSortie() {
        return SortieFamille.Compteur.relire(cle -> prefs.getLong(cle, 0));
    }

    private void garderCompteurSortie(SortieFamille.Compteur c) {
        SharedPreferences.Editor e = prefs.edit().remove("sortieDoutes").remove("sortieDepuis"); // anciennes clés (A35)
        c.garder((cle, valeur) -> { if (valeur == null) e.remove(cle); else e.putLong(cle, valeur); });
        e.commit(); // écrit tout de suite : une coupure de courant ne remet pas le compteur en arrière
    }

    /** Une lecture a réussi : le compteur repart de zéro. */
    private void oublierDoutes() {
        if (prefs.contains("sortieCumul") || prefs.contains("sortieDernier")
                || prefs.contains("sortieDoutes") || prefs.contains("sortieDepuis")) {
            garderCompteurSortie(new SortieFamille.Compteur(0, 0));
        }
    }

    /** Pas de réseau (ou serveur en panne) : le temps qui passe ne compte pas comme un refus. */
    private void sortieIncertaine() {
        if (prefs.getLong("sortieDernier", 0) > 0) {
            SortieFamille.Compteur c = compteurSortie();
            c.incertain();
            garderCompteurSortie(c);
        }
    }

    /** Code HTTP d'une lecture : 200 lue, 404 absente, sinon le code du refus ; 0 sans réponse (réseau). */
    private int codeLecture(String path, String champ) {
        try {
            return firebase.get(path, champ) != null ? 200 : 404;
        } catch (Firebase.ApiException e) {
            return e.code;
        } catch (Exception e) {
            return 0;
        }
    }

    // ---------- Envois ----------

    private void syncPosts() throws IOException, JSONException {
        String fid;
        try {
            fid = familyId();
        } catch (IOException e) {
            sortieIncertaine();
            // Tablette pas encore reliée : l'écran d'attente reste (« La tablette attend internet… »). Avant, une
            // seule lecture ratée (4G faible) le remplaçait par un accueil vide, l'heure seule, jusqu'au tour
            // suivant : jusqu'à 15 minutes en sommeil (nuit du 02/12).
            if (pairingActive()) {
                jumelageRate = true;
                lastState = "offline";
                welcome(new JSONObject().put("step", "pair").put("sansInternet", true));
                return;
            }
            status("offline", null);
            return;
        }
        if (jumelageRate) {
            jumelageRate = false;
            lastState = "";
        }
        if (fid == null) return;

        long now = System.currentTimeMillis();
        final long revAvant = lastRev;
        boolean full = true;
        JSONArray result;
        try {
            // Une seule lecture : le marqueur « rev » ne bouge que si la famille a envoyé ou supprimé
            // quelque chose (ou modifié les rappels). Sinon, rien d'autre à lire.
            JSONObject family = firebase.get("families/" + fid, "name", "rev", "code", "textSize", "abonnement", "veille", "luminosite", "volume", "volumeSonnerie", "volumeAppel", "sonAppel", "sonArrivee", "meteoVille", "options", "installation", "createdBy", "admins", "forfaitSim", "sosOrdre", "sosPris", "reglagesAppel", "alerteNonVus", "voixBonjour", "voixEssai", "sansRaccrocher", "refuserAppel", "naissance", "chezPapote");
            long rev = 0;
            JSONObject ff = family == null ? null : family.optJSONObject("fields");
            if (ff != null) {
                oublierDoutes(); // la famille se lit : aucun doute sur la fiche de la tablette
                refusNote = false;
                familyName = Firebase.str(ff, "name");
                lireChezPapote(ff);
                naissancePersonne = naissance(ff.optJSONObject("naissance"));
                naissanceLue = true;
                // Pour la réponse aux SMS d'un proche (SmsRecu), qui tourne sans Sync.
                if (familyName != null && !familyName.equals(prefs.getString("nomFamille", null))) prefs.edit().putString("nomFamille", familyName).apply();
                JSONObject vb = ff.optJSONObject("voixBonjour");
                JSONObject vbf = vb == null || vb.optJSONObject("mapValue") == null ? null : vb.optJSONObject("mapValue").optJSONObject("fields");
                bonjourUrl = vbf == null ? null : Firebase.str(vbf, "url");
                bonjourTexte = vbf == null ? null : Firebase.str(vbf, "texte");
                JSONObject ve = ff.optJSONObject("voixEssai");
                JSONObject vef = ve == null || ve.optJSONObject("mapValue") == null ? null : ve.optJSONObject("mapValue").optJSONObject("fields");
                essaiUrl = vef == null ? null : Firebase.str(vef, "url");
                essaiTexte = vef == null ? null : Firebase.str(vef, "texte");
                alerteNonVusDepuis = alerteDepuis(ff.optJSONObject("alerteNonVus"));
                familyCode = Firebase.str(ff, "code");
                reglerForfait(ff.optJSONObject("forfaitSim"));
                textSize = Firebase.str(ff, "textSize");
                JSONObject ab = ff.optJSONObject("abonnement");
                JSONObject abf = ab == null || ab.optJSONObject("mapValue") == null ? null
                        : ab.getJSONObject("mapValue").optJSONObject("fields");
                String statut = abf == null ? "" : nz(Firebase.str(abf, "statut"));
                if (!statut.equals(subscription)) {
                    subscription = statut;
                    lastPostsJson = null; // la page doit l'apprendre tout de suite
                    publishPosts();
                }
                readVeille(ff);
                // Luminosité de jour choisie par un responsable (40 à 100 %) ; absente : celle de la tablette.
                if (Luminosite.save(context, Luminosite.borner(Firebase.integer(ff, "luminosite")))) {
                    Journal.log(context, "Luminosité de jour : " + (Luminosite.reglage(context) == 0
                            ? "celle de la tablette" : Luminosite.reglage(context) + " %"));
                    listener.onLuminosite();
                }
                readVolume(ff);
                readOptions(ff);
                readInstallation(ff);
                reglagesRecus(fid, ff);
                createdBy = Firebase.str(ff, "createdBy");
                // Responsables nommés dans l'app (families/{fid}.admins) : appelés en premier par le SOS.
                admins.clear();
                try {
                    JSONObject av = ff.optJSONObject("admins");
                    JSONArray vals = av == null || av.optJSONObject("arrayValue") == null ? null
                            : av.getJSONObject("arrayValue").optJSONArray("values");
                    for (int i = 0; vals != null && i < vals.length(); i++) admins.add(vals.getJSONObject(i).optString("stringValue"));
                } catch (Exception ignored) { }
                // Ordre d'appel du SOS choisi par un responsable (families/{fid}.sosOrdre, liste d'uid) ;
                // absent : ordre par défaut (responsables d'abord). Republié tout de suite à la page :
                // la relecture des proches (syncFamilyExtras) attend la nuit ou l'économie de forfait.
                JSONArray ordre = null;
                try {
                    JSONObject so = ff.optJSONObject("sosOrdre");
                    JSONObject sav = so == null ? null : so.optJSONObject("arrayValue");
                    if (sav != null) {
                        ordre = new JSONArray();
                        JSONArray vals = sav.optJSONArray("values");
                        for (int i = 0; vals != null && i < vals.length(); i++) {
                            String u = vals.getJSONObject(i).optString("stringValue", "");
                            if (!u.isEmpty()) ordre.put(u);
                        }
                    }
                } catch (Exception ignored) { ordre = null; }
                // Délais des appels de Mamie réglés à distance (families/{fid}.reglagesAppel), même chemin.
                JSONObject reglages = ReglagesAppel.lire(ff);
                // « Je m'en occupe » d'un proche pendant un SOS (families/{fid}.sosPris), même chemin.
                JSONObject pris = SosPris.lire(ff);
                if (!String.valueOf(ordre).equals(String.valueOf(sosOrdre)) || !String.valueOf(reglages).equals(String.valueOf(reglagesAppel))
                        || !String.valueOf(pris).equals(String.valueOf(sosPris))) {
                    sosOrdre = ordre;
                    reglagesAppel = reglages;
                    sosPris = pris;
                    republierSosOrdre();
                }
                if (Meteo.applyFamily(context, http, ff) || !meteoReported) {
                    lastWeather = 0; // nouvelle ville : la météo est relue tout de suite
                    reportMeteo(fid);
                    ecrireVilleFamille(fid); // choix de la tablette pas encore passé (sans internet)
                    meteoReported = true;
                }
                rev = Firebase.integer(ff, "rev");
            }
            if (rev == lastRev && now - lastFullRefresh < FULL_REFRESH_MS) {
                status("ok", null);
                flushPending();
                if (pardonner(!essaisMedia.isEmpty(), dernierPardon, now)) {
                    essaisMedia.clear();
                    dernierPardon = now;
                }
                telechargerVoixEssai(); // écrite par le serveur sans toucher « rev » : prise dès qu'elle est là
                // Une vidéo (ou un vocal) dont le téléchargement a raté au tour précédent (réseau, 4G) :
                // nouvel essai à chaque tour, sans attendre un nouvel envoi ni la relecture complète (24 h).
                // Vu le 28/10 : vidéo envoyée à 18h54, jamais montrée sur T-003.
                if (mediaEnAttente()) {
                    downloadMedia(fid);
                    downloadVideos(fid);
                    publishPosts();
                }
                heartbeat(fid, "lastOnline");
                return;
            }
            changements = lastRev == Long.MIN_VALUE ? 0 : rev - lastRev;
            lastRev = rev;
            // Réseau perdu ICI (entre la fiche de la famille et ses envois) : le changement n'est pas lu, le prochain tour
            // le relit. Avant (30/12), il comptait comme lu : la photo attendait un autre envoi, ou 6 h.
            boolean lu = false;
            try {
            runCommands(fid); // ordres envoyés depuis l'appli famille (wifi, redémarrage, état)
            lastReminders = 0; // les rappels ont peut-être changé aussi
            lastFamilyExtras = 0; // et les anniversaires
            result = firebase.runQuery("families/" + fid, postsQuery(true));
            lu = true;
            } finally {
                if (!lu && lastRev == rev) lastRev = revAvant;
            }
        } catch (Firebase.ApiException e) {
            // On n'oublie la famille que si la fiche de la tablette a vraiment disparu (famille
            // supprimée ou tablette retirée), jamais parce que le code famille a changé.
            // Tablette volée ou perdue : l'admin l'a sortie de la famille juste après son ordre. Il se lit encore.
            boolean refusee = e.code == 403 || e.code == 404;
            boolean coupee = refusee && ordresHorsFamille(fid);
            if (coupee || (refusee && familleVraimentPerdue(fid))) {
                // Installation annulée, ou fiche refusée 72 h de suite alors que le serveur répond : la tablette
                // revient d'elle-même sur l'écran d'attente, avec un nouveau code (l'ancien jumelage ne sert plus).
                prefs.edit().remove("fid").remove("pairing").remove("pairingExpires").remove("pairingFait")
                        .remove("installEnCours").remove("installPar").remove("installDepuis").apply();
                oublierChezPapote();
                posts.clear();
                dropCache();
                oublierFamille();
                Journal.log(context, coupee ? "Tablette coupée par Papote : verrouillée, famille effacée"
                        : "Plus dans la famille : retour à l'écran d'attente");
                subscription = "";
                lastPostsJson = null;
                lastStatusJson = null;
                lastRev = Long.MIN_VALUE;
                listener.onFamilyLost();
                poke();
                return;
            }
            if (e.code != 403 && e.code != 404) sortieIncertaine(); // serveur occupé ou en panne : rien ne compte
            status("offline", null);
            return;
        } catch (IOException e) {
            sortieIncertaine(); // pas de réseau : jamais compté comme un refus
            status("offline", null);
            return;
        }
        // Nouvelle tablette : « On prépare votre tablette… » jusqu'au premier envoi de la famille.
        if (prefs.getBoolean("installEnCours", false)) {
            for (int i = 0; i < result.length(); i++) {
                if (result.getJSONObject(i).optJSONObject("document") != null) { finInstallation(); break; }
            }
        }
        status("ok", null);
        flushPending();

        Set<String> seenIds = new HashSet<>();
        boolean newArrival = false;
        int lus = 0, nouveaux = 0;
        long plusVieuxLu = Long.MAX_VALUE;
        for (int i = 0; i < result.length(); i++) {
            JSONObject doc = result.getJSONObject(i).optJSONObject("document");
            if (doc == null) continue;
            Post p = parse(doc);
            lus++;
            if (p.createdAt > 0) plusVieuxLu = Math.min(plusVieuxLu, p.createdAt);
            if (p.seenAt == 0 && ChezPapote.auDiaporama(p.type, p.createdAt, prefs.getLong(ChezPapote.ARRIVEE, 0))) p.diaporama = true;
            Post old = posts.get(p.id);
            if (old != null) garderVu(p, old);
            // Non gardé, déjà vu : absent de seenIds, donc oublié avec ses fichiers au prochain tour complet (et
            // jamais retéléchargé).
            if (nonGardeExpire(p.garder, p.seenAt, now)) continue;
            seenIds.add(p.id);
            if (old == null) nouveaux++;
            // Un envoi récent effacé fait revenir un ancien dans la relecture : jamais en grand, il reste au diaporama.
            if (old != null && old.ancien) p.diaporama = true;
            if (old != null) {
                p.imagePath = old.imagePath;
                p.audioPath = old.audioPath;
                p.videoPath = old.videoPath;
                p.extraPaths = old.extraPaths;
                if (p.voiceUrl == null) p.voiceUrl = old.voiceUrl;
                if (p.voiceUrl != null && p.voiceUrl.equals(old.voiceUrl)) p.voicePath = old.voicePath;
                if (p.announceUrl == null) p.announceUrl = old.announceUrl;
                if (p.announceUrl != null && p.announceUrl.equals(old.announceUrl)) p.announcePath = old.announcePath;
            } else if (loadedOnce && p.seenAt == 0 && !"reply".equals(p.type) && !p.diaporama) {
                newArrival = true;
            }
            posts.put(p.id, p);
        }
        if (full) {
            lastFullRefresh = now;
            essaisMedia.clear(); // nouvelle chance pour les fichiers abandonnés
            dernierPardon = now;
            List<String> gone = new ArrayList<>();
            for (String id : posts.keySet()) if (!seenIds.contains(id)) gone.add(id);
            for (String id : gone) {
                Post p = posts.get(id);
                if (Anciens.vieilli(lus >= MAX_POSTS, plusVieuxLu, p.createdAt) && Anciens.concerne(p.type, p.garder)
                        && ("video".equals(p.type) ? p.videoPath != null : p.imagePath != null)) {
                    p.ancien = true;
                    p.diaporama = true; // pas vu : il ne revient plus en grand, mais il passe sur l'accueil
                    continue;
                }
                oublierEnvoi(id);
            }
            retirerEnTrop();
            // Autre chose qu'un nouvel envoi a changé : peut-être un ancien effacé par la famille.
            if (changements > nouveaux) controleVoulu = true;
            changements = 0;
        }
        loadedOnce = true;
        recupererJumelage(fid);
        // Chez Papote : le serveur apprend le démarrage AVANT les téléchargements (relecture du 24/12). Avant, une vidéo
        // envoyée pendant le voyage retardait l'arrivée de plusieurs minutes sur un réseau faible.
        if (chezPapote()) heartbeat(fid, "lastOnline");
        downloadMedia(fid);
        downloadVideos(fid);
        downloadVoices(fid);
        publishPosts();
        if (attendUneVoix()) {
            relecturesVoix = 0;
            handler.removeCallbacks(relireVoix);
            handler.postDelayed(relireVoix, 3_000);
        }
        heartbeat(fid, "lastOnline");
        if (newArrival && !paused() && !chezPapote()) listener.onNewArrival();
        programmerAnciens(5_000);
    }

    // ---------- Photos et vidéos plus anciennes (Anciens.java, Tanguy 29/12) ----------

    /** Changements de la famille depuis la relecture précédente (différence de « rev »). */
    private long changements;
    private boolean controleVoulu;
    /** Anciens à télécharger, du plus récent au plus vieux (Wi-Fi seulement). */
    private final List<Post> aReprendre = new ArrayList<>();
    private int reprisSansPublier;
    private static final int REPRISE_PAGE = 100;

    private final Runnable tourAnciens = () -> {
        try {
            entretenirAnciens();
        } catch (Exception e) {
            Log.w(TAG, "Anciens envois", e); // serveur ou réseau : rien n'est effacé, prochain tour
        }
    };

    private void programmerAnciens(long dans) {
        handler.removeCallbacks(tourAnciens);
        handler.postDelayed(tourAnciens, dans);
    }

    private void oublierEnvoi(String id) {
        posts.remove(id);
        if (prefs.contains("essaisJour:" + id)) prefs.edit().remove("essaisJour:" + id).apply(); // vidéo jamais arrivée
        File[] files = imageDir.listFiles();
        if (files == null) return;
        for (File f : files) {
            if (f.getName().startsWith(id + ".") || f.getName().startsWith(id + "_")) f.delete();
        }
    }

    private List<Post> photosEtVideos() {
        List<Post> l = new ArrayList<>();
        for (Post p : posts.values()) if (Anciens.concerne(p.type, p.garder)) l.add(p);
        Collections.sort(l, (a, b) -> Long.compare(b.createdAt, a.createdAt));
        return l;
    }

    private static List<Boolean> tiennent(List<Post> l) {
        boolean[] videos = new boolean[l.size()];
        for (int i = 0; i < videos.length; i++) videos[i] = "video".equals(l.get(i).type);
        return Anciens.tiennent(videos);
    }

    /** Au-delà des limites, ou presque plus de place : les plus anciens s'en vont (jamais un envoi récent). */
    private void retirerEnTrop() {
        List<Post> l = photosEtVideos();
        List<Boolean> tient = tiennent(l);
        for (int i = l.size() - 1; i >= 0; i--) {
            Post p = l.get(i);
            if (!p.ancien || (tient.get(i) && imageDir.getUsableSpace() >= Anciens.PLACE_MINI)) continue;
            oublierEnvoi(p.id);
        }
    }

    /**
     * Après chaque relecture, un petit pas à la fois sur le fil de synchronisation, pour ne jamais retarder un appel ou
     * un envoi : d'abord les anciens effacés par la famille, puis (Wi-Fi seulement) ce qui manque, 2 envois par pas.
     */
    private void entretenirAnciens() throws Exception {
        String fid = familyId();
        if (fid == null || !loadedOnce || paused()) return;
        if (AppelGsm.enCours() || MainActivity.occupee()) { programmerAnciens(5 * 60_000L); return; }
        boolean sim = Forfait.surSim(context);
        long now = System.currentTimeMillis();
        long depuis = now - prefs.getLong("anciensControle", 0);
        if (Anciens.controler(controleVoulu, sim, depuis)) {
            controlerAnciens(fid);
            controleVoulu = false;
            prefs.edit().putLong("anciensControle", now).apply();
        } else if (controleVoulu) {
            programmerAnciens((sim ? 30 : 10) * 60_000L - depuis + 1_000); // effacement possible : dès que permis
        }
        if (sim) { publierRepris(); return; }
        // Wi-Fi : d'abord les récents que la carte SIM faisait attendre (photosPermises), 5 par pas.
        int recentes = 0;
        for (Post p : posts.values()) if ("photo".equals(p.type) && !p.ancien) recentes++;
        if (photoLimit < recentes) {
            photoLimit += 5;
            downloadMedia(fid);
            publishPosts();
            programmerAnciens(5_000);
            return;
        }
        if (imageDir.getUsableSpace() < Anciens.PLACE_REPRISE) { publierRepris(); return; }
        if (aReprendre.isEmpty()) {
            long lu = now - prefs.getLong("anciensRepris", 0);
            if (lu >= 0 && lu < 24 * 3600_000L) return;
            listerAReprendre(fid);
        }
        for (int i = 0; i < 2 && !aReprendre.isEmpty(); i++) reprendre(aReprendre.remove(0));
        if (aReprendre.isEmpty()) {
            // Noté seulement à la fin : une reprise coupée (redémarrage) recommence où elle en était.
            prefs.edit().putLong("anciensRepris", now).apply();
            retirerEnTrop();
            publierRepris();
        } else {
            if (reprisSansPublier >= 20) publierRepris();
            programmerAnciens(5_000);
        }
    }

    private void publierRepris() {
        if (reprisSansPublier == 0) return;
        reprisSansPublier = 0;
        publishPosts();
    }

    private static JSONObject filtre(String champ, String op, JSONObject valeur) throws JSONException {
        return new JSONObject().put("fieldFilter", new JSONObject()
                .put("field", new JSONObject().put("fieldPath", champ)).put("op", op).put("value", valeur));
    }

    /** Photos et vidéos de la famille, des plus récentes aux plus anciennes (index type + createdAt). */
    static JSONObject anciensQuery(String[] champs, String op, String date, int limite) throws JSONException {
        JSONArray fields = new JSONArray();
        for (String c : champs) fields.put(new JSONObject().put("fieldPath", c));
        JSONArray types = new JSONArray().put(new JSONObject().put("stringValue", "photo"))
                .put(new JSONObject().put("stringValue", "video"));
        JSONArray filtres = new JSONArray()
                .put(filtre("type", "IN", new JSONObject().put("arrayValue", new JSONObject().put("values", types))))
                .put(filtre("createdAt", op, new JSONObject().put("timestampValue", date)));
        return new JSONObject()
                .put("select", new JSONObject().put("fields", fields))
                .put("from", new JSONArray().put(new JSONObject().put("collectionId", "posts")))
                .put("where", new JSONObject().put("compositeFilter", new JSONObject().put("op", "AND").put("filters", filtres)))
                .put("orderBy", new JSONArray().put(order("DESCENDING")))
                .put("limit", limite);
    }

    private JSONArray lireAnciens(String fid, JSONObject q) throws IOException, JSONException {
        JSONArray r = firebase.runQuery("families/" + fid, q);
        // Une réponse coupée en route ne doit rien effacer.
        if (r.length() == 0) throw new IOException("Réponse vide");
        for (int i = 0; i < r.length(); i++) if (r.getJSONObject(i).has("error")) throw new IOException("Réponse incomplète");
        return r;
    }

    /** Anciens effacés par la famille : effacés de la tablette aussi. Les noms seulement, pour ne pas peser sur la SIM. */
    private void controlerAnciens(String fid) throws IOException, JSONException {
        Post vieux = null;
        for (Post p : posts.values()) {
            if (p.ancien && p.createdAtRaw != null && (vieux == null || p.createdAt < vieux.createdAt)) vieux = p;
        }
        if (vieux == null) return;
        int limite = 2000; // l'appli garde 1 000 photos et 150 vidéos au plus
        JSONArray r = lireAnciens(fid, anciensQuery(new String[]{"__name__"}, "GREATER_THAN_OR_EQUAL", vieux.createdAtRaw, limite));
        if (r.length() >= limite) return;
        Set<String> la = new HashSet<>();
        for (int i = 0; i < r.length(); i++) {
            JSONObject doc = r.getJSONObject(i).optJSONObject("document");
            if (doc == null) continue;
            String nom = doc.getString("name");
            la.add(nom.substring(nom.lastIndexOf('/') + 1));
        }
        int effaces = 0;
        for (Post p : new ArrayList<>(posts.values())) {
            if (!p.ancien || la.contains(p.id)) continue;
            oublierEnvoi(p.id);
            effaces++;
        }
        if (effaces > 0) {
            Journal.log(context, effaces + " ancien(s) envoi(s) effacé(s) par la famille : retiré(s) de la tablette");
            publishPosts();
        }
    }

    /** Wi-Fi : les anciens que la tablette n'a pas (effacés avant le 29/12, tablette neuve ou remplacée). */
    private void listerAReprendre(String fid) throws IOException, JSONException {
        Post dernier = null;
        for (Post p : posts.values()) {
            if (!p.ancien && p.createdAtRaw != null && (dernier == null || p.createdAt < dernier.createdAt)) dernier = p;
        }
        if (dernier == null) return;
        String avant = dernier.createdAtRaw;
        List<Post> tous = photosEtVideos();
        Set<Post> manquants = new HashSet<>();
        for (int page = 0; page < 12; page++) {
            JSONArray r = lireAnciens(fid, anciensQuery(new String[]{"type", "text", "authorName", "authorUid", "createdAt",
                    "seenAt", "hearts", "duration", "mime", "imageUrl", "legerUrl", "videoUrl", "photos", "garder"},
                    "LESS_THAN", avant, REPRISE_PAGE));
            int lus = 0;
            for (int i = 0; i < r.length(); i++) {
                JSONObject doc = r.getJSONObject(i).optJSONObject("document");
                if (doc == null) continue;
                lus++;
                Post p = parse(doc);
                avant = p.createdAtRaw;
                if (posts.containsKey(p.id) || !Anciens.concerne(p.type, p.garder)) continue;
                if ("video".equals(p.type) ? p.videoUrl == null : p.imageUrl == null) continue; // tout premier format
                manquants.add(p);
                tous.add(p);
            }
            if (lus < REPRISE_PAGE || tous.size() >= Anciens.MAX_ENVOIS + Anciens.MAX_VIDEOS) break;
        }
        Collections.sort(tous, (a, b) -> Long.compare(b.createdAt, a.createdAt));
        List<Boolean> tient = tiennent(tous);
        for (int i = 0; i < tous.size(); i++) if (tient.get(i) && manquants.contains(tous.get(i))) aReprendre.add(tous.get(i));
        if (!aReprendre.isEmpty()) Journal.log(context, aReprendre.size() + " anciens envois à reprendre en Wi-Fi");
    }

    /** Un ancien envoi, fichiers compris : il n'entre dans la liste qu'entier. Raté : la liste de demain le reprendra. */
    private void reprendre(Post p) {
        if (posts.containsKey(p.id)) return;
        try {
            File f = existing(p.id);
            if ("video".equals(p.type)) {
                if (f == null) f = downloadToFile(p.videoUrl, p.id, p.mime != null && p.mime.contains("webm") ? "webm" : "mp4");
                p.videoPath = LocalContent.mediaUrl(f.getName());
            } else {
                // La copie de 1 280 px suffit à l'écran (1 280 × 800) et prend 2,5 fois moins de place.
                if (f == null) f = telechargerPhoto(p.imageUrl, p.legerUrl, true, p.id);
                p.imagePath = LocalContent.mediaUrl(f.getName());
                for (int i = 0; i < p.extraUrls.size(); i++) {
                    String id = p.id + "_" + (i + 1);
                    f = new File(imageDir, id + ".jpg");
                    if (!f.exists()) f = telechargerPhoto(p.extraUrls.get(i), i < p.extraLegers.size() ? p.extraLegers.get(i) : null, true, id);
                    p.extraPaths.add(LocalContent.mediaUrl(f.getName()));
                }
            }
            p.ancien = true;
            p.diaporama = true; // jamais en grand, sans carillon
            posts.put(p.id, p);
            reprisSansPublier++;
        } catch (Exception e) {
            Log.w(TAG, "Ancien envoi " + p.id, e);
        }
    }

    private JSONObject postsQuery(boolean full) throws JSONException {
        JSONArray fields = new JSONArray();
        for (String f : new String[]{"type", "text", "authorName", "authorUid", "createdAt", "seenAt", "hearts", "duration", "chunks", "mime", "imageUrl", "legerUrl", "videoUrl", "photos", "voix", "garder", "diaporama"}) {
            fields.put(new JSONObject().put("fieldPath", f));
        }
        JSONObject q = new JSONObject()
                .put("select", new JSONObject().put("fields", fields))
                .put("from", new JSONArray().put(new JSONObject().put("collectionId", "posts")));
        String newest = newestCreatedAt();
        if (full || newest == null) {
            q.put("orderBy", new JSONArray().put(order("DESCENDING")));
            q.put("limit", MAX_POSTS);
        } else {
            // Entre deux rafraîchissements complets, on ne lit que les nouveaux envois (moins de lectures).
            q.put("where", new JSONObject().put("fieldFilter", new JSONObject()
                    .put("field", new JSONObject().put("fieldPath", "createdAt"))
                    .put("op", "GREATER_THAN")
                    .put("value", new JSONObject().put("timestampValue", newest))));
            q.put("orderBy", new JSONArray().put(order("ASCENDING")));
            q.put("limit", 20);
        }
        return q;
    }

    private static JSONObject order(String direction) throws JSONException {
        return new JSONObject()
                .put("field", new JSONObject().put("fieldPath", "createdAt"))
                .put("direction", direction);
    }

    private String newestCreatedAt() {
        Post newest = null;
        for (Post p : posts.values()) {
            if (p.createdAtRaw != null && (newest == null || p.createdAt > newest.createdAt)) newest = p;
        }
        return newest == null ? null : newest.createdAtRaw;
    }

    private static Post parse(JSONObject doc) {
        JSONObject f = doc.optJSONObject("fields");
        if (f == null) f = new JSONObject();
        Post p = new Post();
        String name = doc.optString("name");
        p.id = name.substring(name.lastIndexOf('/') + 1);
        p.type = Firebase.str(f, "type");
        p.text = Firebase.str(f, "text");
        p.authorName = Firebase.str(f, "authorName");
        p.authorUid = Firebase.str(f, "authorUid");
        p.imageUrl = Firebase.str(f, "imageUrl");
        p.legerUrl = Firebase.str(f, "legerUrl");
        p.videoUrl = Firebase.str(f, "videoUrl");
        // photos : [{ imageUrl, storagePath, thumb }, …], la 1re étant aussi dans imageUrl.
        JSONObject photosValue = f.optJSONObject("photos");
        JSONArray items = photosValue == null || photosValue.optJSONObject("arrayValue") == null ? null
                : photosValue.optJSONObject("arrayValue").optJSONArray("values");
        if (items != null) {
            for (int i = 1; i < items.length() && i < 5; i++) {
                JSONObject map = items.optJSONObject(i) == null ? null : items.optJSONObject(i).optJSONObject("mapValue");
                JSONObject mf = map == null ? null : map.optJSONObject("fields");
                String url = mf == null ? null : Firebase.str(mf, "imageUrl");
                if (url != null) {
                    p.extraUrls.add(url);
                    String leger = Firebase.str(mf, "legerUrl");
                    p.extraLegers.add(leger == null ? "" : leger);
                }
            }
        }
        JSONObject created = f.optJSONObject("createdAt");
        p.createdAtRaw = created == null ? null : created.optString("timestampValue", null);
        p.createdAt = Firebase.parseTimestamp(p.createdAtRaw);
        p.seenAt = Firebase.timestamp(f, "seenAt");
        p.hearts = Firebase.integer(f, "hearts");
        JSONObject garder = f.optJSONObject("garder");
        p.garder = garder == null || garder.optBoolean("booleanValue", true);
        JSONObject diaporama = f.optJSONObject("diaporama");
        p.diaporama = diaporama != null && diaporama.optBoolean("booleanValue", false);
        p.duration = Firebase.integer(f, "duration");
        p.chunks = Firebase.integer(f, "chunks");
        p.mime = Firebase.str(f, "mime");
        p.voiceUrl = voixUrl(f);
        p.announceUrl = voixChamp(f, "annonce");
        return p;
    }

    /** Adresse du son « voix » d'un document (map { url, texte, nom }), ou null. */
    private static String voixUrl(JSONObject f) {
        return voixChamp(f, "url");
    }

    private static String voixChamp(JSONObject f, String champ) {
        JSONObject v = f.optJSONObject("voix");
        JSONObject vf = v == null || v.optJSONObject("mapValue") == null ? null : v.optJSONObject("mapValue").optJSONObject("fields");
        return vf == null ? null : Firebase.str(vf, champ);
    }

    /**
     * Voix Google des textes (functions/voix.js) : le son arrive quelques secondes après l'envoi, donc
     * un envoi récent sans voix est relu (champ « voix » seul), puis le fichier est gardé sur la tablette.
     * Sans voix, la page lit le texte avec la voix d'Android.
     */
    /** Envoi qui reçoit une voix du serveur : un texte, ou une photo (sans mot : le mot par défaut). */
    private static boolean aUneVoix(Post p) {
        if ("reply".equals(p.type) || "video".equals(p.type) || "voice".equals(p.type)) return false;
        return "photo".equals(p.type) || (p.text != null && !p.text.trim().isEmpty());
    }

    /**
     * La voix est créée par le serveur une ou deux secondes après l'envoi, sans changer le marqueur
     * « rev » : rien ne relance la lecture avant 10 min. On la relit donc toutes les 3 s pendant
     * 45 s après l'arrivée d'un envoi qui l'attend (Tanguy, 26/10 : voix de secours sans le prénom).
     */
    private int relecturesVoix;
    private final Runnable relireVoix = new Runnable() {
        @Override
        public void run() {
            try {
                String fid = familyId();
                if (fid == null) return;
                downloadVoices(fid);
                publishPosts();
                if (attendUneVoix() && ++relecturesVoix < 15) handler.postDelayed(this, 3_000);
            } catch (Exception e) {
                Log.w(TAG, "Relecture des voix", e);
            }
        }
    };

    private boolean attendUneVoix() {
        long now = System.currentTimeMillis();
        for (Post p : posts.values()) {
            if (aUneVoix(p) && p.voiceUrl == null && now - p.createdAt < 3 * 60_000L) return true;
        }
        return false;
    }

    /**
     * Voix Google de la carte d'anniversaire (functions/voix.js, Tanguy 11/12 : la carte ne faisait aucun bruit) :
     * le petit fichier est gardé sur la tablette, une fois par adresse. Sans fichier (hors ligne, pas encore prêt),
     * la page lit la phrase avec la voix d'Android.
     */
    private String voixAnniversaire(JSONObject f) {
        String url = voixUrl(f);
        if (url == null || url.isEmpty()) return null;
        try {
            String id = "anniv_" + Integer.toHexString(url.hashCode());
            File file = new File(imageDir, id + ".mp3");
            if (!file.exists()) file = downloadToFile(url, id, "mp3");
            return LocalContent.mediaUrl(file.getName());
        } catch (Exception e) {
            Log.w(TAG, "Voix de l'anniversaire", e);
            return null;
        }
    }

    /**
     * Voix Google de l'essai du son : téléchargée une fois (20 Ko), retentée au plus toutes les 5 minutes si le
     * réseau manque, et de nouveau si le fichier a disparu (départ de la famille : photos/ est vidé).
     */
    private void telechargerVoixEssai() {
        String eu = essaiUrl;
        File f = essaiFichier;
        if (eu == null || (eu.equals(essaiUrlLocal) && f != null && f.exists())) return;
        long now = System.currentTimeMillis();
        if (essaiEssayeA != 0 && now - essaiEssayeA < 5 * 60_000L && now >= essaiEssayeA) return;
        essaiEssayeA = now;
        try {
            String id = "essai_" + Integer.toHexString(eu.hashCode());
            File file = new File(imageDir, id + ".mp3");
            if (!file.exists()) file = downloadToFile(eu, id, "mp3");
            essaiFichier = file;
            essaiUrlLocal = eu;
            essaiEssayeA = 0;
        } catch (Exception e) {
            Log.w(TAG, "Voix de l'essai du son", e);
        }
    }

    /** Fichier de la voix Google qui dit exactement ce texte d'essai du son, ou null (la voix d'Android le dit). */
    File voixEssai(String texte) {
        String eu = essaiUrl;
        File f = essaiFichier;
        if (eu == null || f == null || !eu.equals(essaiUrlLocal) || !EssaiSon.memeTexte(texte, essaiTexte) || !f.exists()) return null;
        return f;
    }

    private void downloadVoices(String fid) {
        telechargerVoixEssai();
        String bu = bonjourUrl;
        if (bu != null && !bu.equals(bonjourUrlLocal)) {
            try {
                String id = "bonjour_" + Integer.toHexString(bu.hashCode());
                File file = new File(imageDir, id + ".mp3");
                if (!file.exists()) file = downloadToFile(bu, id, "mp3");
                bonjourPath = LocalContent.mediaUrl(file.getName());
                bonjourUrlLocal = bu;
            } catch (Exception e) {
                Log.w(TAG, "Voix du Bonjour", e);
            }
        }
        long now = System.currentTimeMillis();
        int relus = 0;
        for (Post p : posts.values()) {
            if (!aUneVoix(p)) continue;
            if (p.voiceUrl == null && relus < 5 && now - p.createdAt < 10 * 60_000L) {
                relus++;
                try {
                    JSONObject doc = firebase.get("families/" + fid + "/posts/" + p.id, "voix");
                    if (doc != null && doc.optJSONObject("fields") != null) {
                        p.voiceUrl = voixUrl(doc.getJSONObject("fields"));
                        p.announceUrl = voixChamp(doc.getJSONObject("fields"), "annonce");
                    }
                } catch (Exception e) {
                    Log.w(TAG, "Voix " + p.id, e);
                }
            }
            if (p.announceUrl != null && p.announcePath == null) {
                try {
                    File file = new File(imageDir, p.id + "_annonce.mp3");
                    if (!file.exists()) file = downloadToFile(p.announceUrl, p.id + "_annonce", "mp3");
                    p.announcePath = LocalContent.mediaUrl(file.getName());
                } catch (Exception e) {
                    Log.w(TAG, "Annonce " + p.id, e);
                }
            }
            if (p.voiceUrl == null || p.voicePath != null) continue;
            try {
                File file = new File(imageDir, p.id + "_voix.mp3");
                if (!file.exists()) file = downloadToFile(p.voiceUrl, p.id + "_voix", "mp3");
                p.voicePath = LocalContent.mediaUrl(file.getName());
            } catch (Exception e) {
                Log.w(TAG, "Voix " + p.id, e);
            }
        }
    }

    /** Télécharge les photos et les messages vocaux en fichiers locaux. */
    private void downloadMedia(String fid) {
        // Photos : seulement les plus récentes (6 au départ, 5 de plus à chaque demande du diaporama).
        Set<String> allowed = photosPermises();
        // Sur la carte SIM : la copie légère des photos (1 280 px) quand l'envoi en a une (ap42).
        boolean sim = Forfait.surSim(context);
        for (Post p : posts.values()) {
            boolean photo = "photo".equals(p.type) && p.imagePath == null
                    && (existing(p.id) != null || (allowed.contains(p.id) && !abandonne(p))); // déjà sur la tablette : gratuit
            boolean voice = "voice".equals(p.type) && p.audioPath == null && !abandonne(p);
            if (!photo && !voice) continue;
            String field = photo ? "image" : "audio";
            File file = existing(p.id);
            if (file == null && photo && p.imageUrl != null) {
                // Nouveau format : la photo est sur Firebase Storage, adresse https publique.
                try {
                    file = telechargerPhoto(p.imageUrl, p.legerUrl, sim, p.id);
                } catch (Exception e) {
                    // La photo est sur le stockage, pas dans la base : pas de lecture de l'ancien format pour rien.
                    Log.w(TAG, "Photo " + p.id, e);
                    echecMedia(p);
                    if (!abandonne(p)) {
                        Journal.log(context, "Photo " + p.id + " : téléchargement raté (" + e.getMessage() + "), nouvel essai dans 5 min");
                    }
                    continue;
                }
            }
            if (file == null) {
                try {
                    String dataUrl = null;
                    JSONObject media = firebase.get("families/" + fid + "/posts/" + p.id + "/media/" + field);
                    if (media != null && media.optJSONObject("fields") != null) {
                        dataUrl = Firebase.str(media.getJSONObject("fields"), "data");
                    }
                    if (dataUrl == null) {
                        JSONObject doc = firebase.get("families/" + fid + "/posts/" + p.id, field);
                        if (doc == null || doc.optJSONObject("fields") == null) { echecMedia(p); continue; }
                        dataUrl = Firebase.str(doc.getJSONObject("fields"), field);
                    }
                    if (dataUrl == null) { echecMedia(p); continue; }
                    file = new File(imageDir, p.id + "." + extension(dataUrl));
                    byte[] bytes = Base64.decode(dataUrl.substring(dataUrl.indexOf(',') + 1), Base64.DEFAULT);
                    File tmp = new File(imageDir, p.id + ".tmp");
                    FileOutputStream out = new FileOutputStream(tmp);
                    try {
                        out.write(bytes);
                    } finally {
                        out.close();
                    }
                    if (!tmp.renameTo(file)) { echecMedia(p); continue; }
                } catch (Exception e) {
                    Log.w(TAG, "Média " + p.id, e);
                    echecMedia(p);
                    continue;
                }
            }
            essaisMedia.remove(p.id);
            if (photo) p.imagePath = LocalContent.mediaUrl(file.getName());
            else p.audioPath = LocalContent.mediaUrl(file.getName());
        }
        // Envoi de plusieurs photos : les suivantes, rangées en {id}_1.jpg, {id}_2.jpg…
        for (Post p : posts.values()) {
            if (!"photo".equals(p.type) || p.extraUrls.isEmpty() || p.imagePath == null) continue;
            if (p.extraPaths.size() == p.extraUrls.size() || abandonne(p)) continue;
            List<String> paths = new ArrayList<>();
            for (int i = 0; i < p.extraUrls.size(); i++) {
                File f = new File(imageDir, p.id + "_" + (i + 1) + ".jpg");
                if (!f.exists()) {
                    try {
                        String leger = i < p.extraLegers.size() ? p.extraLegers.get(i) : null;
                        f = telechargerPhoto(p.extraUrls.get(i), leger, sim, p.id + "_" + (i + 1));
                    } catch (Exception e) {
                        Log.w(TAG, "Photo " + p.id + " n°" + (i + 2), e);
                        echecMedia(p);
                        break;
                    }
                }
                paths.add(LocalContent.mediaUrl(f.getName()));
            }
            p.extraPaths = paths;
            if (paths.size() == p.extraUrls.size()) essaisMedia.remove(p.id);
        }
    }

    /** Les photos que la tablette télécharge : les plus récentes (6 au départ, 5 de plus à chaque demande du diaporama). */
    private Set<String> photosPermises() {
        List<Post> recentPhotos = new ArrayList<>();
        for (Post p : posts.values()) if ("photo".equals(p.type)) recentPhotos.add(p);
        Collections.sort(recentPhotos, (a, b) -> Long.compare(b.createdAt, a.createdAt));
        Set<String> allowed = new HashSet<>();
        for (int i = 0; i < Math.min(photoLimit, recentPhotos.size()); i++) allowed.add(recentPhotos.get(i).id);
        return allowed;
    }

    /** Un envoi reçu dont le fichier n'est pas encore sur la tablette (vidéo, vocal), hors abandons. */
    private boolean mediaEnAttente() {
        return mediaEnAttente(false);
    }

    /**
     * bientot : seulement ce qu'un nouvel essai dans 5 minutes peut vraiment faire avancer. Une vidéo retenue par le
     * forfait presque épuisé, ou qui a eu ses 3 essais du jour, attend sans faire tourner la tablette plus souvent.
     */
    private boolean mediaEnAttente(boolean bientot) {
        // Carte au ralenti (ap06, 21/12) : les vidéos ne sont plus retenues, le tour de 5 minutes continue de les faire avancer.
        if (bientot && Forfait.economie(context, Forfait.PALIER_SERRE) && Forfait.videosRetenues(context)) return false;
        // Vidéo retenue par le forfait (95 % ou enveloppe vidéo) : rien à faire avant le Wi-Fi ou le forfait suivant.
        boolean retenues = Forfait.videosRetenues(context);
        for (Post p : posts.values()) {
            if (abandonne(p)) continue;
            if ("video".equals(p.type) && p.videoPath == null && (p.chunks > 0 || p.videoUrl != null)
                    && !(retenues && existing(p.id) == null)
                    && !(bientot && p.videoUrl != null && !videoPermise(p.id))) return true;
            if ("voice".equals(p.type) && p.audioPath == null) return true;
        }
        // Une photo aussi (nuit du 02/12) : un téléchargement coupé (4G faible) n'était repris qu'au prochain envoi
        // de la famille ou à la relecture complète (24 h), et la photo n'est pas montrée tant qu'elle n'est pas là.
        Set<String> permises = null;
        for (Post p : posts.values()) {
            if (!"photo".equals(p.type) || p.imageUrl == null || abandonne(p)) continue;
            if (p.imagePath != null && p.extraPaths.size() == p.extraUrls.size()) continue;
            if (permises == null) permises = photosPermises();
            if (photoEnAttente(permises.contains(p.id), p.imagePath != null, p.extraPaths.size(), p.extraUrls.size())) return true;
        }
        return false;
    }

    /** Une photo récente pas encore entière sur la tablette (elle, ou une des suivantes du même envoi). */
    static boolean photoEnAttente(boolean permise, boolean premiereLa, int suivantesLa, int suivantes) {
        if (!permise) return false;
        return !premiereLa || suivantesLa < suivantes;
    }

    /** Un fichier attend encore : le tour suivant vient dans 5 minutes au plus (3 essais, puis la relecture complète). */
    static long delaiAvecMedia(long delai, boolean mediaEnAttente) {
        return mediaEnAttente ? Math.min(delai, SecoursPush.TOUR_BRIDE_MS) : delai;
    }

    private boolean abandonne(Post p) {
        Integer n = essaisMedia.get(p.id);
        return n != null && n >= MAX_ESSAIS_MEDIA;
    }

    private void echecMedia(Post p) {
        Integer n = essaisMedia.get(p.id);
        int apres = (n == null ? 0 : n) + 1;
        essaisMedia.put(p.id, apres);
        if (apres >= MAX_ESSAIS_MEDIA) {
            Journal.log(context, "Envoi " + p.id + " (" + p.type + ") : " + apres
                    + " téléchargements ratés, nouvel essai au prochain envoi, ou dans 6 h au plus");
        }
    }

    /** Vidéos : le base64 est découpé en posts/{id}/media/video0, video1… */
    private void downloadVideos(String fid) {
        if (!Forfait.videosRetenues(context)) { retenueAnnoncee = false; retenueADire = false; }
        // Jamais pendant un appel (Tanguy, 15/12) : la vidéo prendrait le peu de réseau de l'appel, surtout au ralenti.
        // Le tour suivant (5 minutes au plus, mediaEnAttente) la reprend là où elle en était. Au ralenti, une vidéo peut
        // prendre longtemps : 4 minutes au plus par tour (videoJusqua), pour que photos, messages et signal « en ligne »
        // ne l'attendent pas ; la suite au tour suivant.
        videoJusqua = android.os.SystemClock.elapsedRealtime() + VIDEO_TOUR_MS;
        for (Post p : posts.values()) {
            if (!"video".equals(p.type) || p.videoPath != null || abandonne(p)) continue;
            if (p.chunks <= 0 && p.videoUrl == null) continue;
            if (videoArret()) return;
            // Forfait SIM presque épuisé (95 %) ou enveloppe des vidéos du mois atteinte : la vidéo (3 à 30 Mo) attend le
            // Wi-Fi ou la recharge ; l'envoi n'est pas montré tant qu'elle n'est pas là (tablette.js), rien n'est perdu.
            if (existing(p.id) == null && Forfait.videosRetenues(context)) {
                // Première vidéo retenue : la famille ne l'apprend que par le signal « en ligne » (sim.videosRetenuesDepuis),
                // 45 min plus tard au pire ; d'ici là celui qui l'a envoyée lisait « Envoyé, pas vu » sans raison (remise
                // rejouée, 07/12). Le signal part donc à ce tour-ci, une seule fois par retenue (≈ 12 Ko).
                if (!retenueAnnoncee && !prefs.contains("videosRetenuesDepuis")) retenueADire = true;
                continue;
            }
            File file = existing(p.id);
            boolean neuve = file == null, parSim = neuve && Forfait.surSim(context);
            long transferes = 0;
            if (file == null && p.videoUrl != null && !videoPermise(p.id)) continue; // 3 essais aujourd'hui : demain
            if (file == null && p.videoUrl != null) {
                // Nouveau format : jusqu'à ~30 Mo, écrit directement dans un fichier.
                try {
                    file = downloadToFile(p.videoUrl, p.id, p.mime != null && p.mime.contains("webm") ? "webm" : "mp4");
                } catch (Reprise.Interrompu e) {
                    Journal.log(context, "Vidéo " + p.id + " : téléchargement mis en pause"
                            + (MainActivity.enAppel() ? " pendant l'appel" : " (connexion lente)") + ", la suite au tour suivant");
                    return;
                } catch (Exception e) {
                    Log.w(TAG, "Vidéo " + p.id, e);
                    echecMedia(p);
                    if (!abandonne(p)) {
                        Journal.log(context, "Vidéo " + p.id + " : téléchargement raté (" + e.getMessage() + "), nouvel essai au prochain tour");
                    }
                    continue;
                }
            }
            if (file == null && p.chunks > 0) {
                try {
                    StringBuilder b64 = new StringBuilder();
                    for (int i = 0; i < p.chunks; i++) {
                        if (MainActivity.enAppel()) return; // ancien format : on reprendra après l'appel
                        JSONObject part = firebase.get("families/" + fid + "/posts/" + p.id + "/media/video" + i);
                        if (part == null || part.optJSONObject("fields") == null) { b64 = null; break; }
                        b64.append(Firebase.str(part.getJSONObject("fields"), "data"));
                    }
                    if (b64 == null) { echecMedia(p); continue; }
                    transferes = b64.length();
                    byte[] bytes = Base64.decode(b64.toString(), Base64.DEFAULT);
                    String ext = p.mime != null && p.mime.contains("webm") ? "webm" : "mp4";
                    File tmp = new File(imageDir, p.id + ".tmp");
                    FileOutputStream out = new FileOutputStream(tmp);
                    try {
                        out.write(bytes);
                    } finally {
                        out.close();
                    }
                    file = new File(imageDir, p.id + "." + ext);
                    if (!tmp.renameTo(file)) { echecMedia(p); continue; }
                } catch (Exception e) {
                    Log.w(TAG, "Vidéo " + p.id, e);
                    echecMedia(p);
                    continue;
                }
            }
            if (file == null) continue;
            if (parSim) Forfait.noterVideoSim(context, transferes > 0 ? transferes : file.length()); // enveloppe vidéo
            essaisMedia.remove(p.id);
            p.videoPath = LocalContent.mediaUrl(file.getName());
        }
    }

    /** Temps donné aux vidéos à chaque tour de synchro (ap06, carte au ralenti). */
    static final long VIDEO_TOUR_MS = 4 * 60_000L;
    private volatile long videoJusqua = Long.MAX_VALUE;

    /** La vidéo en cours s'arrête : un appel commence, ou le temps du tour est passé (la suite au tour suivant). */
    private boolean videoArret() {
        return MainActivity.enAppel() || android.os.SystemClock.elapsedRealtime() > videoJusqua;
    }

    /** Télécharge une adresse https dans photos/{id}.{ext}, sans tout garder en mémoire. */
    // L'app envoie des vidéos d'environ 9 Mo au plus (60 s, 1,1 Mbit/s) : 30 Mo laisse de la marge sans
    // qu'un fichier glissé hors de l'app vide le forfait de 1 Go (audit du 11/11).
    private static final long MAX_PHOTO = 20L << 20, MAX_VIDEO = 30L << 20;

    /**
     * Adresse de la photo à télécharger (ap42, Tanguy 19/12) : sur la carte SIM, la copie légère en 1 280 px si l'envoi
     * en a une (l'écran fait 1 280 × 800 et Mamie ne zoome pas : la différence ne se voit pas, et elle pèse 2,5 fois
     * moins sur le forfait) ; en Wi-Fi, la photo en 2 048 px. Une photo reçue en léger n'est pas retéléchargée en Wi-Fi.
     */
    static String adressePhoto(String grande, String legere, boolean surSim) {
        return surSim && legere != null && !legere.isEmpty() ? legere : grande;
    }

    /**
     * Photo téléchargée (copie légère sur la SIM, voir adressePhoto). Copie légère introuvable ou refusée par le
     * serveur (effacée, relecture Fable du 19/12) : la grande tout de suite, plutôt qu'une photo jamais montrée. Une
     * coupure réseau, elle, attend le prochain essai comme avant.
     */
    private File telechargerPhoto(String grande, String legere, boolean sim, String id) throws Exception {
        String adresse = adressePhoto(grande, legere, sim);
        try {
            return downloadToFile(adresse, id, "jpg");
        } catch (IOException e) {
            if (adresse.equals(grande) || !copieIntrouvable(e.getMessage())) throw e;
            Journal.log(context, "Photo " + id + " : copie légère introuvable (" + e.getMessage() + "), photo en grand");
            return downloadToFile(grande, id, "jpg");
        }
    }

    /** Refus net du serveur pour un fichier (absent ou effacé), pas une coupure. */
    static boolean copieIntrouvable(String message) {
        return "HTTP 404".equals(message) || "HTTP 403".equals(message);
    }

    private File downloadToFile(String url, String id, String ext) throws Exception {
        // Seulement le stockage Firebase (audit du 23/10) : pas d'adresse quelconque glissée dans un envoi.
        java.net.URL u = new java.net.URL(url);
        if (!"https".equals(u.getProtocol()) || !"firebasestorage.googleapis.com".equalsIgnoreCase(u.getHost())) {
            throw new IOException("Adresse refusée : " + u.getHost());
        }
        long max = "jpg".equals(ext) ? MAX_PHOTO : MAX_VIDEO;
        // Vidéos (RM5, Tanguy 12/11) : au plus 3 essais par jour et par fichier, et chaque essai reprend
        // là où le précédent s'est arrêté (Reprise : Range, taille et empreinte vérifiées avant l'usage).
        boolean video = !"jpg".equals(ext) && !"mp3".equals(ext);
        String cle = "essaisJour:" + id;
        String essaisAvant = prefs.getString(cle, null);
        if (video) {
            if (!videoPermise(id)) throw new IOException("3 essais aujourd'hui, nouvel essai demain");
            prefs.edit().putString(cle, Reprise.noterEssai(essaisAvant, aujourdhui())).apply();
        }
        File cible = new File(imageDir, id + "." + ext);
        Reprise.Resultat r;
        try {
            // Une vidéo s'arrête si un appel commence (ap06) : la partie reçue reste, la suite après l'appel.
            r = Reprise.telecharger(url, cible, max, (adresse) -> {
                javax.net.ssl.HttpsURLConnection c = (javax.net.ssl.HttpsURLConnection) adresse.openConnection();
                c.setConnectTimeout(20_000);
                c.setReadTimeout(60_000);
                AppCheck.addHeader(context, c, url);
                return c;
            }, video ? this::videoArret : null);
        } catch (Reprise.Interrompu e) {
            // Pas un essai raté : l'essai du jour est rendu.
            SharedPreferences.Editor ed = prefs.edit();
            if (essaisAvant == null) ed.remove(cle); else ed.putString(cle, essaisAvant);
            ed.apply();
            throw e;
        }
        if (video) prefs.edit().remove(cle).apply();
        if (r.repris) Journal.log(context, "Envoi " + id + " : téléchargement repris là où il s'était arrêté");
        return r.fichier;
    }

    private static String aujourdhui() {
        return new java.text.SimpleDateFormat("yyyy-MM-dd", java.util.Locale.ROOT).format(new java.util.Date());
    }

    /** Encore un essai permis aujourd'hui pour cette vidéo (3 par jour, RM5) ? */
    private boolean videoPermise(String id) {
        return Reprise.essaiPermis(prefs.getString("essaisJour:" + id, null), aujourdhui());
    }

    private File existing(String id) {
        File[] files = imageDir.listFiles();
        if (files != null) {
            for (File f : files) {
                if (f.getName().startsWith(id + ".") && !f.getName().endsWith(".tmp")
                        && !f.getName().endsWith(".part") && !f.getName().endsWith(".part.info")) return f;
            }
        }
        return null;
    }

    private static String extension(String dataUrl) {
        if (dataUrl.startsWith("data:image")) return "jpg";
        if (dataUrl.startsWith("data:audio/mp4") || dataUrl.startsWith("data:audio/aac")) return "m4a";
        if (dataUrl.startsWith("data:audio/ogg")) return "ogg";
        if (dataUrl.startsWith("data:audio/mpeg") || dataUrl.startsWith("data:audio/mp3")) return "mp3";
        return "webm";
    }

    // ---------- Veille et réponses ----------

    private final java.util.Map<String, Long> lastHeartbeat = new java.util.HashMap<>();
    private static final long HEARTBEAT_MS = 20 * 60_000;

    /**
     * Page des appels muette (pas chargée, en panne) : avec le push, le serveur réveille quand même la
     * tablette, le tour normal suffit ; sans push, 5 min au lieu de 2 (2 min sans fin ≈ 130 Mo par mois
     * sur la carte SIM, et personne ne le voyait).
     */
    private long tourSansPage() {
        if (pairingActive()) return POLL_MS;
        return Push.pret(context) ? PUSH_POLL_MS : SecoursPush.TOUR_BRIDE_MS;
    }

    /** Écart entre deux tours (et deux signaux « en ligne ») le jour, page à l'écoute. */
    private long tourDuJour() {
        if (Push.pret(context)) return PUSH_POLL_MS;
        // Push en panne : écoute directe de la page (24 h au plus), puis secours bridé à 5 min (SecoursPush).
        return SecoursPush.bride(context) ? SecoursPush.TOUR_BRIDE_MS : REALTIME_POLL_MS;
    }

    /** Écart minimal entre deux signaux « en ligne » (batterie, carte SIM, version). */
    private long intervalleSignal() {
        return (nuit() ? NIGHT_POLL_MS : Push.pret(context) ? PUSH_POLL_MS : HEARTBEAT_MS) - 60_000;
    }

    /**
     * Temps jusqu'au prochain signal « en ligne » dû. Un tour avancé (réveil par le serveur, retour au
     * premier plan…) repousse le suivant de 30 min : s'il tombait juste avant l'échéance, le signal
     * était sauté et la batterie n'était envoyée qu'une fois par heure (T-003, 11/11 : 17 h 12 puis 18 h 11).
     */
    private long avantSignal() {
        Long last = lastHeartbeat.get("lastOnline");
        // Page figée : le signal est retenu exprès, pas de tour chaque minute pour rien.
        if (last == null || pageMorteNotee) return Long.MAX_VALUE;
        return Math.max(60_000, last + intervalleSignal() - System.currentTimeMillis() + 5_000);
    }

    /** Note sur la fiche de la tablette qu'elle est en ligne, ou que Mamie l'a touchée. */
    private void heartbeat(String fid, String field) {
        if ("lastOnline".equals(field)) journalUrgent(fid);
        long now = System.currentTimeMillis();
        Long last = lastHeartbeat.get(field);
        // « En ligne » à chaque tour (45 min le jour, 2 h la nuit) ; « vue » et « touchée » : voir ci-dessous.
        boolean enLigne = "lastOnline".equals(field);
        if (!enLigne) {
            // « Vue par la caméra » et « touchée » (07/12, forfait SIM) : chacun ouvrait une connexion sécurisée neuve
            // (~10 à 15 Ko), parfois toutes les quelques minutes. Maintenant : le premier de l'heure part tout de suite,
            // les suivants attendent le prochain « en ligne » (45 min au plus) et partent dans la même écriture, avec
            // leur vraie heure. Alerte « n'a pas vu vos envois » en cours : tout de suite, pour l'effacer chez la famille.
            long heure = heureSigne();
            if ("lastSeen".equals(field)) vueEnAttente = Math.max(vueEnAttente, heure);
            else toucheeEnAttente = Math.max(toucheeEnAttente, heure);
            if (fid == null || !signeTout(now, last, alerteNonVusDepuis > 0 && signeEnvoye <= alerteNonVusDepuis + 1000)) return;
        } else if (fid == null || !signalDu(now, last, intervalleSignal(), retenueADire)) {
            return;
        }
        // Page figée à l'écran (chien de garde) : pas de « en ligne », pour que l'alerte « ne répond
        // plus » prévienne la famille si le chien de garde n'arrive pas à la réparer.
        if (enLigne && !Gardien.pageVivante()) {
            if (!pageMorteNotee) Journal.urgent(context, "GARDE-FOU : la page ne répond plus, « en ligne » n'est plus envoyé");
            pageMorteNotee = true;
            return;
        }
        if (enLigne) pageMorteNotee = false;
        try {
            // La version de l'appli, pour le tableau de bord de la famille ; toutes les 10 min, avec la
            // batterie et la carte SIM dans la MÊME écriture : une seule notification de changement pour
            // les téléphones de la famille au lieu de trois (26/10).
            JSONObject fields = new JSONObject().put("appVersion", new JSONObject().put("stringValue", appVersion()));
            JSONArray mask = new JSONArray().put("appVersion");
            boolean avecMaj = false, avecColis = false;
            if (enLigne) {
                JSONObject battery = batteryValue();
                if (battery != null) { fields.put("battery", battery); mask.put("battery"); }
                JSONObject sim = simValue();
                if (sim != null) { fields.put("sim", sim); mask.put("sim"); }
                // Espace libre (mini lot 7, ap10) : l'admin prévient quand la tablette est presque pleine.
                JSONObject stockage = stockageValue();
                if (stockage != null) { fields.put("stockage", stockage); mask.put("stockage"); }
                // Fuseau horaire de la tablette : l'admin le voit (la veille et les rappels en dépendent).
                fields.put("fuseau", Firebase.string(java.util.TimeZone.getDefault().getID()));
                mask.put("fuseau");
                // Canal de versions, numéro installé et où en est la mise à jour (08/12) : le serveur prévient Tanguy
                // quand une tablette n'a pas pris la version publiée pour son canal, avec cette raison.
                if (!majRefuse(now)) {
                    JSONObject maj = majValue();
                    if (maj != null) { fields.put("maj", maj); mask.put("maj"); avecMaj = true; }
                }
                JSONObject colis = colisValue();
                if (colis != null) { fields.put("colis", colis); mask.put("colis"); avecColis = true; }
                // Signes de vie retenus depuis le dernier envoi : dans la même écriture, à leur vraie heure.
                if (vueEnAttente > 0) { fields.put("lastSeen", horodatage(vueEnAttente)); mask.put("lastSeen"); }
                if (toucheeEnAttente > 0) { fields.put("lastActive", horodatage(toucheeEnAttente)); mask.put("lastActive"); }
            }
            long vueEnvoyee = vueEnAttente, toucheeEnvoyee = toucheeEnAttente;
            try {
                firebase.commit(new JSONArray().put(memberWrite(fid, fields, mask, field)));
            } catch (Firebase.ApiException e) {
                // Règles en ligne qui ne connaissent pas encore « maj » : le même envoi repart sans lui (batterie,
                // carte SIM et signes de vie compris), et « maj » n'est plus tenté pendant 6 h.
                if (!avecMaj && !avecColis) throw e;
                majRefuseLe = now;
                fields.remove("maj");
                fields.remove("colis");
                firebase.commit(new JSONArray().put(memberWrite(fid, fields, sans(sans(mask, "maj"), "colis"), field)));
            }
            lastHeartbeat.put(field, now);
            if (enLigne && retenueADire) { retenueADire = false; retenueAnnoncee = true; }
            // Ce qui vient de partir n'est plus en attente (un signe arrivé entre-temps reste pour le prochain envoi).
            if (enLigne || "lastSeen".equals(field)) { if (vueEnAttente == vueEnvoyee) vueEnAttente = 0; }
            if (enLigne || "lastActive".equals(field)) { if (toucheeEnAttente == toucheeEnvoyee) toucheeEnAttente = 0; }
            if (!enLigne) signeEnvoye = Math.max(signeEnvoye, heureSigne() > 0 ? heureSigne() : now);
            else if (vueEnvoyee > 0 || toucheeEnvoyee > 0) signeEnvoye = Math.max(signeEnvoye, Math.max(vueEnvoyee, toucheeEnvoyee));
            if (enLigne) {
                if (vueEnvoyee > 0) lastHeartbeat.put("lastSeen", Math.max(nz(lastHeartbeat.get("lastSeen")), now));
                if (toucheeEnvoyee > 0) lastHeartbeat.put("lastActive", Math.max(nz(lastHeartbeat.get("lastActive")), now));
            }
        } catch (Firebase.ApiException e) {
            // Refusé (règles qui n'acceptent pas encore un champ) : au moins « en ligne » passe.
            Log.w(TAG, "Veille " + field, e);
            try {
                firebase.commit(new JSONArray().put(memberWrite(fid,
                        new JSONObject().put("appVersion", new JSONObject().put("stringValue", appVersion())),
                        new JSONArray().put("appVersion"), field)));
                lastHeartbeat.put(field, now);
                if (enLigne && retenueADire) { retenueADire = false; retenueAnnoncee = true; }
            } catch (Exception e2) {
                Log.w(TAG, "Veille " + field, e2);
            }
        } catch (Exception e) {
            Log.w(TAG, "Veille " + field, e);
        }
        if (enLigne) uploadJournal(fid, false);
        if (enLigne) releverConsoSim(fid);
    }

    /**
     * Relevé quotidien de la carte SIM (ConsoJour, 15/12) : au plus toutes les 6 h, juste après « en ligne » (connexion
     * déjà ouverte), jours complets manqués + aujourd'hui, dans families/{fid}/members/{uid}/consoSim/{jour}.
     * Écriture à part : un refus (règles pas encore publiées) ne touche jamais « en ligne », et met le relevé en pause 24 h.
     */
    private void releverConsoSim(String fid) {
        long now = System.currentTimeMillis();
        if (!ConsoJour.aFaire(context, now)) return;
        try {
            TelephonyManager tm = (TelephonyManager) context.getSystemService(Context.TELEPHONY_SERVICE);
            if (tm == null || tm.getSimState() != TelephonyManager.SIM_STATE_READY) return;
            JSONObject forfait = Forfait.etat(context);
            String dernier = ConsoJour.prefs(context).getString("jourComplet", null);
            JSONArray writes = new JSONArray();
            String dernierComplet = dernier;
            for (long[] j : ConsoJour.joursAEcrire(dernier, now)) {
                boolean complet = j[1] < now;
                JSONObject f = ConsoJour.releve(context, j[0], j[1], complet);
                if (f == null) return;
                String jour = ConsoJour.jour(j[0]);
                f.put("jour", Firebase.string(jour))
                        .put("cycleMo", ConsoJour.entier(forfait.optLong("consoMo", -1)))
                        .put("plafondMo", ConsoJour.entier(forfait.optLong("plafondMo", 0)))
                        .put("cycleDebut", Firebase.string(forfait.optString("cycleDebut")))
                        .put("majLe", horodatage(now));
                writes.put(new JSONObject().put("update", new JSONObject()
                        .put("name", Firebase.docName("families/" + fid + "/members/" + firebase.uid() + "/consoSim/" + jour))
                        .put("fields", f)));
                if (complet) dernierComplet = jour;
            }
            firebase.commit(writes);
            ConsoJour.noterEnvoi(context, now, dernierComplet);
        } catch (Firebase.ApiException e) {
            Log.w(TAG, "Relevé SIM refusé", e);
            ConsoJour.noterRefus(context, now);
        } catch (Exception e) {
            Log.w(TAG, "Relevé SIM", e);
        }
    }

    private boolean pageMorteNotee;

    /** Champ sim.videosRetenuesDepuis : début de la retenue des vidéos (Forfait.videosRetenues), ou null. */
    private JSONObject videosRetenuesDepuis() throws JSONException {
        if (!Forfait.videosRetenues(context)) {
            if (prefs.contains("videosRetenuesDepuis")) prefs.edit().remove("videosRetenuesDepuis").apply();
            return new JSONObject().put("nullValue", JSONObject.NULL);
        }
        long depuis = prefs.getLong("videosRetenuesDepuis", 0);
        if (depuis == 0) depuis = heureSigne() > 0 ? heureSigne() : System.currentTimeMillis();
        // Une vidéo du même envoi groupé (ou d'avant un passage en Wi-Fi), envoyée avant le début mais pas encore
        // téléchargée, est retenue aussi : le début recule jusqu'à elle, pour qu'elle ait son « Visible le … ».
        for (Post p : posts.values()) {
            if ("video".equals(p.type) && p.videoPath == null && (p.chunks > 0 || p.videoUrl != null)
                    && p.createdAt > 0 && p.createdAt < depuis && existing(p.id) == null) depuis = p.createdAt;
        }
        if (prefs.getLong("videosRetenuesDepuis", 0) != depuis) prefs.edit().putLong("videosRetenuesDepuis", depuis).apply();
        return horodatage(depuis);
    }

    /**
     * Une vidéo vient d'être retenue par le forfait et la famille ne le sait pas encore : le prochain signal « en ligne »
     * part sans attendre son échéance (retenueADire), une fois par retenue (retenueAnnoncee).
     */
    private boolean retenueADire, retenueAnnoncee;

    /** Le signal « en ligne » part-il à ce tour ? À l'échéance, ou tout de suite pour annoncer une vidéo retenue. (SyncSigneTest) */
    static boolean signalDu(long maintenant, Long dernier, long intervalle, boolean retenueADire) {
        return dernier == null || maintenant - dernier >= intervalle || retenueADire;
    }

    /** Écart minimal entre deux envois « à part » d'un signe de vie (vue par la caméra, tablette touchée). */
    static final long SIGNE_MS = 60 * 60_000L;
    /** Dernier « vue » / « touchée » pas encore envoyé (heure du serveur en ms), 0 si rien n'attend. */
    private long vueEnAttente, toucheeEnAttente;
    /**
     * families/{fid}.alerteNonVus.depuis (ms) : « n'a pas vu vos 3 derniers envois » est affiché chez la famille tant
     * qu'aucun signe de vie plus récent n'est arrivé. Tant que c'est le cas, un signe de vie part tout de suite.
     */
    private long alerteNonVusDepuis;
    /** Heure (serveur) du dernier signe de vie envoyé. */
    private long signeEnvoye;

    static long alerteDepuis(JSONObject champ) {
        try {
            JSONObject f = champ == null ? null : champ.optJSONObject("mapValue");
            f = f == null ? null : f.optJSONObject("fields");
            JSONObject d = f == null ? null : f.optJSONObject("depuis");
            String iso = d == null ? null : d.optString("timestampValue", null);
            if (iso == null) return 0;
            java.text.SimpleDateFormat p = new java.text.SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss", java.util.Locale.ROOT);
            p.setTimeZone(java.util.TimeZone.getTimeZone("UTC"));
            return p.parse(iso.substring(0, 19)).getTime();
        } catch (Exception e) {
            return 0;
        }
    }

    /** Un signe de vie part-il tout de suite ? (sans Android, testé dans SyncSigneTest) */
    static boolean signeTout(long maintenant, Long dernierEnvoi, boolean alerteEnCours) {
        return alerteEnCours || dernierEnvoi == null || maintenant - dernierEnvoi >= SIGNE_MS;
    }

    /** Heure d'un signe de vie : celle du serveur si on la connaît, sinon celle de la tablette si elle est sûre. */
    private static long heureSigne() {
        long serveur = Horloge.maintenantServeur();
        if (serveur > 0) return serveur;
        return Horloge.sure() ? System.currentTimeMillis() : 0;
    }

    /** Horodatage Firestore ; heure inconnue (0) : celle de l'envoi, faute de mieux. */
    private static JSONObject horodatage(long ms) throws JSONException {
        if (ms <= 0) ms = System.currentTimeMillis();
        java.text.SimpleDateFormat f = new java.text.SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", java.util.Locale.ROOT);
        f.setTimeZone(java.util.TimeZone.getTimeZone("UTC"));
        return new JSONObject().put("timestampValue", f.format(new java.util.Date(ms)));
    }

    private static long nz(Long v) {
        return v == null ? 0 : v;
    }

    /** Journal.urgent : envoi sur le fil de la synchronisation, sans attendre le prochain tour. */
    void incident() {
        handler.post(() -> journalUrgent(prefs.getString("fid", null)));
    }

    /** Un incident (Journal.urgent) : le journal part tout de suite, sans attendre 6 h. */
    private void journalUrgent(String fid) {
        if (fid == null || !prefs.getBoolean(Journal.URGENT, false)) return;
        prefs.edit().putBoolean(Journal.URGENT, false).apply();
        uploadJournal(fid, true);
    }

    /** Heure du dernier refus du champ « maj » par le serveur (0 : jamais) ; nouvel essai 6 h après. */
    private long majRefuseLe;

    private boolean majRefuse(long now) {
        return majRefuseLe > 0 && now - majRefuseLe < 6 * 3600_000L;
    }

    /** La liste de champs sans celui-ci. */
    static JSONArray sans(JSONArray mask, String champ) throws JSONException {
        JSONArray r = new JSONArray();
        for (int i = 0; i < mask.length(); i++) if (!champ.equals(mask.getString(i))) r.put(mask.getString(i));
        return r;
    }

    /** { canal, code, etat, etatLe } : canal de versions, numéro installé, où en est la mise à jour. null si illisible. */
    private JSONObject majValue() {
        try {
            long code = context.getPackageManager().getPackageInfo(context.getPackageName(), 0).getLongVersionCode();
            JSONObject f = majChamps(prefs.getString("canal", ""), code, prefs.getString("majEtat", null), prefs.getLong("majEtatLe", 0));
            return new JSONObject().put("mapValue", new JSONObject().put("fields", f));
        } catch (Exception e) {
            Log.w(TAG, "État de la mise à jour", e);
            return null;
        }
    }

    /** Les champs de « maj » au format Firestore (essayé sans tablette : SyncSigneTest). */
    static JSONObject majChamps(String reglageCanal, long code, String etat, long etatLe) throws JSONException {
        JSONObject f = new JSONObject()
                .put("canal", Firebase.string(MajGarde.canal(reglageCanal)))
                .put("code", new JSONObject().put("integerValue", String.valueOf(code)));
        if (etat != null && !etat.isEmpty()) {
            f.put("etat", Firebase.string(MajGarde.etat(etat)));
            if (etatLe > 0) f.put("etatLe", horodatage(etatLe));
        }
        return f;
    }

    /** Réglages de la famille que l'appli des proches change et que la tablette applique à la lecture. */
    static final String[] REGLAGES = {"luminosite", "volume", "volumeSonnerie", "volumeAppel", "sonAppel", "sonArrivee", "textSize", "veille", "options", "meteoVille", "reglagesAppel", "sansRaccrocher", "refuserAppel"};

    /** Les réglages tels que lus, en un texte : il change dès qu'un réglage change. */
    static String signatureReglages(JSONObject ff) {
        StringBuilder s = new StringBuilder();
        for (String k : REGLAGES) s.append(k).append('=').append(ff == null ? null : ff.opt(k)).append(';');
        return s.toString();
    }

    /**
     * « La tablette a pris le réglage » (Tanguy, 09/12 : le proche modifie et ne sait pas si c'est arrivé) : quand un
     * réglage de la famille a changé, la tablette l'écrit sur sa fiche (reglagesVus, heure du serveur) et l'appli
     * le dit au proche. Seulement au changement d'un réglage (pas à chaque envoi), et une fois à la première lecture
     * après la mise à jour : c'est à ce champ que l'appli reconnaît une tablette qui sait répondre.
     * Règles en ligne qui ne connaissent pas encore le champ : refusé, noté une fois, sans rien bloquer.
     */
    private void reglagesRecus(String fid, JSONObject ff) {
        String signature = signatureReglages(ff);
        String avant = prefs.getString("reglagesSignature", null);
        if (signature.equals(avant)) return;
        prefs.edit().putString("reglagesSignature", signature).apply();
        try {
            firebase.commit(new JSONArray().put(memberWrite(fid, new JSONObject(), new JSONArray(), "reglagesVus")));
        } catch (Exception e) {
            if (!reglagesVusRefuse) Journal.log(context, "Réglage pris, mais pas dit à l'appli des proches : " + e.getMessage());
            reglagesVusRefuse = true;
        }
    }
    private boolean reglagesVusRefuse;

    private JSONObject memberWrite(String fid, JSONObject fields, JSONArray mask, String horodatage) throws JSONException {
        JSONObject write = new JSONObject()
                .put("update", new JSONObject()
                        .put("name", Firebase.docName("families/" + fid + "/members/" + firebase.uid()))
                        .put("fields", fields))
                .put("updateMask", new JSONObject().put("fieldPaths", mask))
                .put("currentDocument", new JSONObject().put("exists", true));
        if (horodatage != null) {
            write.put("updateTransforms", new JSONArray().put(new JSONObject()
                    .put("fieldPath", horodatage).put("setToServerValue", "REQUEST_TIME")));
        }
        return write;
    }

    /**
     * Batterie et chargeur, pour que la famille soit prévenue si la tablette est débranchée.
     * Écrite seule quand le chargeur est branché ou débranché ; sinon avec « en ligne » (heartbeat).
     */
    private void reportBattery(String fid) {
        try {
            JSONObject battery = batteryValue();
            if (battery == null) return;
            firebase.commit(new JSONArray().put(memberWrite(fid, new JSONObject().put("battery", battery),
                    new JSONArray().put("battery"), null)));
        } catch (Exception e) {
            Log.w(TAG, "Batterie", e);
        }
    }

    // Place libre et totale de la mémoire interne, en Mo arrondis à 256 Mo près : la valeur ne change pas à chaque
    // photo, donc pas de notification de changement inutile pour les téléphones de la famille.
    private JSONObject stockageValue() {
        try {
            android.os.StatFs st = new android.os.StatFs(context.getFilesDir().getAbsolutePath());
            long libre = st.getAvailableBytes() / (1024L * 1024L);
            long total = st.getTotalBytes() / (1024L * 1024L);
            if (total <= 0) return null;
            libre = (libre / 256L) * 256L;
            return new JSONObject().put("mapValue", new JSONObject().put("fields", new JSONObject()
                    .put("libreMo", new JSONObject().put("integerValue", String.valueOf(libre)))
                    .put("totalMo", new JSONObject().put("integerValue", String.valueOf(total)))));
        } catch (Throwable e) {
            // Throwable et pas Exception : une mémoire illisible (UnsatisfiedLinkError sur le banc d'essai) ne doit
            // jamais faire échouer l'envoi de la fiche ; on n'envoie simplement pas l'espace libre.
            return null;
        }
    }

    /** Batterie et chargeur (champ « battery » de la fiche), ou null si illisible. */
    private JSONObject batteryValue() {
        try {
            android.os.BatteryManager bm =
                    (android.os.BatteryManager) context.getSystemService(Context.BATTERY_SERVICE);
            int level = bm.getIntProperty(android.os.BatteryManager.BATTERY_PROPERTY_CAPACITY);
            boolean charging = pluggedIn(context);
            // Débranchée depuis… : l'appli famille prévient (« débranchée depuis 20 min »).
            long since = prefs.getLong("unpluggedAt", 0);
            if (charging && since != 0) { prefs.edit().remove("unpluggedAt").apply(); since = 0; }
            if (!charging && since == 0) { since = System.currentTimeMillis(); prefs.edit().putLong("unpluggedAt", since).apply(); }
            java.text.SimpleDateFormat iso = new java.text.SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", java.util.Locale.US);
            iso.setTimeZone(java.util.TimeZone.getTimeZone("UTC"));
            JSONObject fields = new JSONObject()
                    .put("level", new JSONObject().put("integerValue", String.valueOf(Math.max(0, Math.min(100, level)))))
                    .put("charging", new JSONObject().put("booleanValue", charging))
                    .put("unpluggedAt", since == 0 ? new JSONObject().put("nullValue", JSONObject.NULL)
                            : new JSONObject().put("timestampValue", iso.format(new java.util.Date(since))))
                    .put("at", new JSONObject().put("timestampValue", iso.format(new java.util.Date())));
            // Santé de la batterie pour l'espace admin : état, température, cycles (Android 14+).
            Intent sticky = context.registerReceiver(null, new IntentFilter(Intent.ACTION_BATTERY_CHANGED));
            if (sticky != null) {
                fields.put("health", Firebase.string(healthName(
                        sticky.getIntExtra(android.os.BatteryManager.EXTRA_HEALTH, 0))));
                int t = sticky.getIntExtra(android.os.BatteryManager.EXTRA_TEMPERATURE, Integer.MIN_VALUE);
                if (t != Integer.MIN_VALUE) fields.put("temperature", new JSONObject().put("doubleValue", t / 10.0));
                int cycles = sticky.getIntExtra("android.os.extra.CYCLE_COUNT", -1);
                if (cycles >= 0) fields.put("cycles", new JSONObject().put("integerValue", String.valueOf(cycles)));
            }
            return new JSONObject().put("mapValue", new JSONObject().put("fields", fields));
        } catch (Exception e) {
            Log.w(TAG, "Batterie", e);
            return null;
        }
    }

    private static String healthName(int h) {
        switch (h) {
            case android.os.BatteryManager.BATTERY_HEALTH_GOOD: return "bonne";
            case android.os.BatteryManager.BATTERY_HEALTH_OVERHEAT: return "surchauffe";
            case android.os.BatteryManager.BATTERY_HEALTH_DEAD: return "morte";
            case android.os.BatteryManager.BATTERY_HEALTH_OVER_VOLTAGE: return "surtension";
            case android.os.BatteryManager.BATTERY_HEALTH_COLD: return "froide";
            case android.os.BatteryManager.BATTERY_HEALTH_UNSPECIFIED_FAILURE: return "panne";
            default: return "inconnue";
        }
    }

    /**
     * Wifi en cours sur la fiche de la tablette (members/{uid}.wifi = {ssid}, ou null sans wifi),
     * écrit à chaque changement de réseau : l'appli famille l'affiche dans « Wi-Fi de la tablette ».
     */
    private String lastWifiReported = null;

    private void reportWifi() {
        String fid = prefs.getString("fid", null);
        if (fid == null) return;
        try {
            String ssid = new JSONObject(wifi().status()).optString("wifi", "");
            if (ssid.equals(lastWifiReported)) return;
            JSONObject value = ssid.isEmpty() ? new JSONObject().put("nullValue", JSONObject.NULL)
                    : new JSONObject().put("mapValue", new JSONObject().put("fields",
                            new JSONObject().put("ssid", Firebase.string(ssid))));
            JSONObject write = new JSONObject()
                    .put("update", new JSONObject()
                            .put("name", Firebase.docName("families/" + fid + "/members/" + firebase.uid()))
                            .put("fields", new JSONObject().put("wifi", value)))
                    .put("updateMask", new JSONObject().put("fieldPaths", new JSONArray().put("wifi")))
                    .put("currentDocument", new JSONObject().put("exists", true));
            firebase.commit(new JSONArray().put(write));
            lastWifiReported = ssid;
        } catch (Exception e) {
            Log.w(TAG, "Wifi sur la fiche", e);
        }
    }

    // ---------- Base Firestore : bascule vers l'Europe ----------

    // La migration vers l'Europe est faite : au démarrage puis une fois par jour (avant le 28/10 : toutes les 5 min).
    private static final long DATABASE_CHECK_MS = 24 * 3600_000;
    private long lastDatabaseCheck;

    /**
     * Toutes les 5 minutes, la base à utiliser est relue dans l'ancienne base (config/base.database).
     * Si elle change (migration en Europe), la tablette repart sur la nouvelle base, sans réinstallation.
     */
    private void checkDatabase() {
        long now = System.currentTimeMillis();
        if (now - lastDatabaseCheck < DATABASE_CHECK_MS) return;
        if (prefs.getString("fid", null) == null && !pairingActive()) return;
        try {
            String target = firebase.targetDatabase();
            // Lecture ratée (pas encore d'internet sur une tablette neuve) : on réessaie au tour suivant,
            // pas dans 24 h ; sinon le premier code de jumelage partait dans l'ancienne base (audit 8, 11/11).
            if (target == null) return;
            lastDatabaseCheck = now;
            prefs.edit().putString("bucket", Firebase.bucket()).apply();
            if (target.equals(Firebase.database())) return;
            Journal.log(context, "Base Firestore : " + Firebase.database() + " -> " + target);
            prefs.edit().putString("database", target).remove("pairing").remove("pairingExpires").apply();
            Firebase.setDatabase(target);
            // Tout est relu dans la nouvelle base.
            lastRev = Long.MIN_VALUE;
            lastFullRefresh = 0;
            lastReminders = 0;
            lastFamilyExtras = 0;
            lastPostsJson = null;
            meteoReported = false;
            lastWifiReported = null;
            listener.onDatabaseChanged(target);
        } catch (Exception e) {
            Log.w(TAG, "Base Firestore", e);
        }
    }

    /** Branchée sur secteur (chargeur, USB ou sans fil). */
    static boolean pluggedIn(Context context) {
        android.content.Intent sticky = context.registerReceiver(null,
                new android.content.IntentFilter(android.content.Intent.ACTION_BATTERY_CHANGED));
        return sticky != null && sticky.getIntExtra(android.os.BatteryManager.EXTRA_PLUGGED, 0) != 0;
    }

    /** Chargeur branché ou débranché : la fiche de la tablette est mise à jour tout de suite. */
    void powerChanged(boolean plugged) {
        handler.post(() -> {
            if (plugged) prefs.edit().remove("unpluggedAt").apply();
            else prefs.edit().putLong("unpluggedAt", System.currentTimeMillis()).apply();
            String fid = prefs.getString("fid", null);
            if (fid != null) reportBattery(fid);
        });
    }

    private String appVersion() {
        try {
            return context.getPackageManager().getPackageInfo(context.getPackageName(), 0).versionName;
        } catch (Exception e) {
            return "";
        }
    }

    /** Retire la tablette de la famille (maintenance, avant désinstallation). */
    void leave() {
        // Oubliée tout de suite (jumelage compris) : la page, qui repart à neuf, ne doit pas y rentrer de nouveau.
        String fid = prefs.getString("fid", null);
        prefs.edit().remove("fid").remove("code").remove("pairing").remove("pairingExpires").remove("pairingFait").apply();
        handler.post(() -> {
            try {
                if (fid != null && firebase.uid() != null) {
                    JSONObject write = new JSONObject().put("delete",
                            Firebase.docName("families/" + fid + "/members/" + firebase.uid()));
                    firebase.commit(new JSONArray().put(write));
                }
            } catch (Exception e) {
                Log.w(TAG, "Départ de la famille", e);
            }
            oublierChezPapote();
            posts.clear();
            dropCache();
            oublierFamille();
            lastPostsJson = null;
            status("setup", "Tablette retirée de la famille.");
        });
    }

    /**
     * Remise sur l'écran Bienvenue : la tablette oublie sa famille, son nom, son wifi validé et ses
     * comptes, puis repart comme une tablette neuve (mode kiosque et réglages gardés).
     * Sa fiche dans l'ancienne famille n'est pas supprimée ici (nettoyage par le script d'administration).
     */
    void resetToWelcome() {
        handler.post(() -> {
            prefs.edit().remove("fid").remove("code").remove("pairing").remove("pairingExpires").remove("pairingFait")
                    .remove("tabletName").remove("wifiDone").apply();
            Meteo.forget(context);
            prefs.edit().remove("meteoDerniere").remove("meteoDerniereA").apply();
            firebase.forgetAll();
            posts.clear();
            dropCache();
            subscription = "";
            prefs.edit().remove("installEnCours").remove("installPar").remove("installDepuis").remove("bienvenueVue")
                    .remove("bonjourADire").apply();
            oublierChezPapote();
            lastPostsJson = null;
            lastStatusJson = null;
            lastRev = Long.MIN_VALUE;
            oublierFamille();
            Journal.log(context, "Remise sur l'écran Bienvenue");
            poke();
        });
    }

    String callsAccount() {
        return firebase.callsAccount();
    }

    /** Le diaporama arrive au bout des photos chargées : on en charge 5 de plus. */
    void morePhotos() {
        handler.post(() -> {
            String fid = prefs.getString("fid", null);
            if (fid == null) return;
            photoLimit += 5;
            downloadMedia(fid);
            publishPosts();
        });
    }

    void touched() {
        handler.post(() -> {
            // Écran d'installation en sommeil : un toucher relance la recherche rapide tout de suite.
            if (pairingActive()) {
                boolean dormait = jumelageEnSommeil(depuisJumelageVif());
                jumelageVif();
                if (dormait) poke();
                return;
            }
            heartbeat(prefs.getString("fid", null), "lastActive");
        });
    }

    /** Fil du seul signal de SOS (voir signalerSos). */
    private final java.util.concurrent.ExecutorService filSos = java.util.concurrent.Executors.newSingleThreadExecutor();

    /**
     * Où en est le SOS, sur la fiche de la tablette (members/{uid}.sos = { debut, fin, uid, nom }) : l'app
     * famille peut afficher « SOS en cours » avec « Je m'en occupe », puis comment il s'est terminé
     * (fin : repondu, arrete, pris ; vide tant qu'il court). Un refus (règles pas encore à jour, pas
     * d'internet) est seulement noté : le SOS, lui, passe par la carte SIM et n'attend rien d'ici.
     * Sur son propre fil (31/12) : la famille ne doit pas attendre la fin du téléchargement d'une vidéo. Un seul fil,
     * donc le début est toujours écrit avant la fin.
     */
    void signalerSos(long debut, String fin, String uid, String nom) {
        if (filSos.isShutdown()) return;
        filSos.execute(() -> {
            String fid = prefs.getString("fid", null);
            if (fid == null || debut <= 0) return;
            try {
                JSONObject champs = new JSONObject()
                        .put("debut", new JSONObject().put("integerValue", String.valueOf(debut)))
                        .put("fin", Firebase.string(fin == null ? "" : fin))
                        .put("uid", Firebase.string(uid == null ? "" : uid))
                        .put("nom", Firebase.string(nom == null ? "" : nom));
                JSONObject sos = new JSONObject().put("mapValue", new JSONObject().put("fields", champs));
                firebase.commit(new JSONArray().put(memberWrite(fid, new JSONObject().put("sos", sos),
                        new JSONArray().put("sos"), null)));
            } catch (Exception e) {
                Log.w(TAG, "SOS non signalé à la famille", e);
            }
        });
    }

    /**
     * SOS jamais parti, dit à la famille au retour d'internet : members/{uid}.sosRetard = { debut (ms), sur (l'horloge
     * était juste), envoi (ms) }, lu par le serveur (functions/sos-retard.js). Champ à part de « sos » : renvoyé plus
     * tard, il n'écrase jamais un SOS en cours. Écrit sur la tablette AVANT de répondre à la page, qui l'oublie alors :
     * Papote arrêté juste après, ou réseau qui retombe, le signalement repart au tour suivant (flushPending), 7 jours au
     * plus (sans limite si l'horloge n'était pas juste : son âge ne veut rien dire). Faux tant que la tablette n'a pas de famille : la page redemandera.
     */
    boolean signalerSosRetard(long debut, boolean sur) {
        String fid = prefs.getString("fid", null);
        if (fid == null || debut <= 0) return false;
        try {
            String garde = new JSONObject().put("fid", fid).put("debut", debut).put("sur", sur)
                    .put("envoi", System.currentTimeMillis()).toString();
            if (!prefs.edit().putString("sosRetard", garde).commit()) return false;
        } catch (JSONException e) {
            return false;
        }
        handler.post(this::envoyerSosRetard);
        return true;
    }

    private static final long SOS_RETARD_GARDE_MS = 7 * 24 * 3600_000L;

    /** Le signalement gardé, s'il y en a un. Effacé une fois écrit, s'il est d'une autre famille ou trop vieux. */
    private void envoyerSosRetard() {
        String garde = prefs.getString("sosRetard", null);
        if (garde == null) return;
        try {
            JSONObject o = new JSONObject(garde);
            String fid = o.optString("fid");
            long envoi = o.optLong("envoi");
            boolean recent = !o.optBoolean("sur") || System.currentTimeMillis() - envoi < SOS_RETARD_GARDE_MS;
            if (fid.equals(prefs.getString("fid", null)) && recent) {
                firebase.commit(new JSONArray().put(memberWrite(fid, new JSONObject().put("sosRetard",
                        sosRetardValeur(o.optLong("debut"), o.optBoolean("sur"), envoi)), new JSONArray().put("sosRetard"), null)));
            }
        } catch (IOException e) {
            Log.w(TAG, "SOS en retard pas encore signalé à la famille", e);
            return; // gardé, refait au tour suivant (réseau, ou règles de la base pas encore à jour)
        } catch (JSONException e) {
            Log.w(TAG, "SOS en retard illisible", e);
        }
        // Un autre signalement arrivé pendant l'écriture n'est pas effacé.
        if (garde.equals(prefs.getString("sosRetard", null))) prefs.edit().remove("sosRetard").apply();
    }

    static JSONObject sosRetardValeur(long debut, boolean sur, long envoi) throws JSONException {
        return new JSONObject().put("mapValue", new JSONObject().put("fields", new JSONObject()
                .put("debut", new JSONObject().put("integerValue", String.valueOf(debut)))
                .put("sur", new JSONObject().put("booleanValue", sur))
                .put("envoi", new JSONObject().put("integerValue", String.valueOf(envoi)))));
    }

    /** Visage vu par la caméra : members/{uid}.lastSeen, pour l'alerte « pas vue ce matin ». */
    void seen() {
        handler.post(() -> heartbeat(prefs.getString("fid", null), "lastSeen"));
    }

    /** Réponse toute faite de Mamie, visible dans l'app famille. */
    void reply(final String postId, final String text) {
        handler.post(() -> {
            String fid = prefs.getString("fid", null);
            if (fid == null) return;
            try {
                String id = java.util.UUID.randomUUID().toString().replace("-", "").substring(0, 20);
                JSONObject fields = new JSONObject()
                        .put("type", Firebase.string("reply"))
                        .put("text", Firebase.string(text))
                        .put("image", new JSONObject().put("nullValue", JSONObject.NULL))
                        .put("replyTo", postId == null || postId.isEmpty()
                                ? new JSONObject().put("nullValue", JSONObject.NULL) : Firebase.string(postId))
                        .put("authorUid", Firebase.string(firebase.uid()))
                        .put("authorName", Firebase.string(familyName == null ? "Tablette" : familyName))
                        .put("seenAt", new JSONObject().put("nullValue", JSONObject.NULL))
                        .put("hearts", new JSONObject().put("integerValue", "0"));
                JSONObject write = new JSONObject()
                        .put("update", new JSONObject()
                                .put("name", Firebase.docName("families/" + fid + "/posts/" + id))
                                .put("fields", fields))
                        .put("updateTransforms", new JSONArray().put(new JSONObject()
                                .put("fieldPath", "createdAt").put("setToServerValue", "REQUEST_TIME")))
                        .put("currentDocument", new JSONObject().put("exists", false));
                commitOrKeep(write);
                if (postId != null && !postId.isEmpty()) markSeen(postId, false);
            } catch (Exception e) {
                Log.w(TAG, "Réponse", e);
            }
        });
    }

    private void publishPosts() {
        try {
            List<Post> list = new ArrayList<>(posts.values());
            Collections.sort(list, (a, b) -> Long.compare(b.createdAt, a.createdAt));
            JSONArray arr = new JSONArray();
            for (Post p : list) {
                if (chezPapote()) break; // chez Papote : rien à l'écran, donc jamais « vu » (le reste se charge en silence)
                if ("reply".equals(p.type)) continue; // les réponses de Mamie ne s'affichent que chez la famille
                arr.put(new JSONObject()
                        .put("id", p.id)
                        .put("type", p.type)
                        .put("text", p.text == null ? "" : p.text)
                        .put("authorName", p.authorName == null ? "" : p.authorName)
                        .put("authorUid", p.authorUid == null ? "" : p.authorUid)
                        .put("createdAt", p.createdAt)
                        .put("seen", p.seenAt > 0)
                        .put("garder", p.garder)
                        .put("diaporama", p.diaporama)
                        .put("hearts", p.hearts)
                        .put("image", p.imagePath == null ? JSONObject.NULL : p.imagePath)
                        .put("images", new JSONArray(p.extraPaths))
                        .put("audio", p.audioPath == null ? JSONObject.NULL : p.audioPath)
                        .put("video", p.videoPath == null ? JSONObject.NULL : p.videoPath)
                        .put("voice", p.voicePath == null ? JSONObject.NULL : p.voicePath)
                        .put("announce", p.announcePath == null ? JSONObject.NULL : p.announcePath)
                        .put("duration", p.duration));
            }
            JSONObject payload = new JSONObject().put("familyName", familyName == null ? "" : familyName)
                    .put("familyCode", familyCode == null ? "" : familyCode)
                    .put("textSize", textSize == null ? "" : textSize)
                    .put("subscription", subscription)
                    .put("options", options)
                    .put("veille", new JSONObject().put("active", Veille.active(context))
                            .put("de", Veille.from(context)).put("a", Veille.to(context)))
                    .put("perdue", prefs.getBoolean("perdue", false)) // tablette verrouillée à distance (ordre « verrouiller »)
                    .put("bonjourVoix", bonjourPath == null || bonjourTexte == null || bonjourUrlLocal == null || !bonjourUrlLocal.equals(bonjourUrl) ? JSONObject.NULL : bonjourPath)
                    .put("bonjourTexte", bonjourTexte == null ? JSONObject.NULL : bonjourTexte)
                    .put("posts", arr);
            String json = payload.toString();
            if (json.equals(lastPostsJson)) return;
            lastPostsJson = json;
            listener.onPosts(payload);
            saveCache();
        } catch (JSONException e) {
            Log.w(TAG, "publishPosts", e);
        }
    }

    /**
     * « Vu » et cœur donnés sans internet : les envois sont lus AVANT que ces écritures partent (flushPending), donc le
     * serveur les dit encore pas vus. Avant (31/12), la tablette l'oubliait jusqu'à la relecture suivante (6 h) et, si la
     * page se rechargeait entre-temps, la photo déjà vue revenait en grand. Rien ne remet un envoi à « pas vu ».
     */
    static void garderVu(Post lu, Post connu) {
        if (lu.seenAt == 0) lu.seenAt = connu.seenAt;
        lu.hearts = Math.max(lu.hearts, connu.hearts);
    }

    // ---------- Actions de la tablette ----------

    void markSeen(final String id, final boolean heart) {
        handler.post(() -> {
            Post p = posts.get(id);
            String fid = prefs.getString("fid", null);
            if (fid == null) return;
            if (p != null) {
                if (p.seenAt > 0 && !heart) return;
                if (heart && p.hearts > 0) return; // un seul cœur par envoi
                p.seenAt = System.currentTimeMillis();
                if (heart) p.hearts++;
                publishPosts();
            }
            try {
                JSONArray transforms = new JSONArray().put(new JSONObject()
                        .put("fieldPath", "seenAt").put("setToServerValue", "REQUEST_TIME"));
                if (heart) {
                    transforms.put(new JSONObject().put("fieldPath", "hearts")
                            .put("increment", new JSONObject().put("integerValue", "1")));
                }
                JSONObject write = new JSONObject()
                        .put("update", new JSONObject()
                                .put("name", Firebase.docName("families/" + fid + "/posts/" + id))
                                .put("fields", new JSONObject()))
                        .put("updateMask", new JSONObject().put("fieldPaths", new JSONArray()))
                        .put("updateTransforms", transforms)
                        .put("currentDocument", new JSONObject().put("exists", true));
                commitOrKeep(write);
            } catch (Exception e) {
                Log.w(TAG, "markSeen " + id, e);
            }
        });
    }

    // ---------- Écritures en attente (wifi coupé) ----------

    /**
     * « Vu », cœur, réponse, rappel fait ou regardé : sans internet, l'écriture est gardée (même après
     * un redémarrage) et renvoyée dès que la synchronisation repasse, au lieu d'être perdue
     * (la famille croyait que Mamie n'avait rien vu ni pris son médicament).
     */
    private static final int MAX_PENDING = 100;

    private void commitOrKeep(JSONObject write) throws JSONException {
        try {
            firebase.commit(new JSONArray().put(write));
        } catch (IOException e) {
            if (!retryable(e)) { Log.w(TAG, "Écriture refusée", e); return; }
            JSONArray pending = pending();
            if (pending.length() >= MAX_PENDING) pending.remove(0);
            pending.put(write);
            prefs.edit().putString("ecrituresEnAttente", pending.toString()).apply();
        }
    }

    /** Hors ligne, serveur occupé ou trop de demandes : on réessaiera. Refus net (envoi supprimé…) : non. */
    static boolean retryable(IOException e) {
        if (!(e instanceof Firebase.ApiException)) return true;
        int code = ((Firebase.ApiException) e).code;
        return code == 401 || code == 408 || code == 429 || code >= 500;
    }

    private JSONArray pending() {
        try {
            return new JSONArray(prefs.getString("ecrituresEnAttente", "[]"));
        } catch (JSONException e) {
            return new JSONArray();
        }
    }

    private void flushPending() {
        envoyerSosRetard();
        JSONArray pending = pending();
        if (pending.length() == 0) return;
        JSONArray rest = new JSONArray();
        for (int i = 0; i < pending.length(); i++) {
            JSONObject write = pending.optJSONObject(i);
            if (write == null) continue;
            if (rest.length() > 0) { rest.put(write); continue; } // un échec réseau : on garde la suite
            try {
                firebase.commit(new JSONArray().put(write));
            } catch (IOException e) {
                if (retryable(e)) rest.put(write);
            } catch (JSONException ignored) { }
        }
        prefs.edit().putString("ecrituresEnAttente", rest.toString()).apply();
        if (rest.length() < pending.length()) lastReminders = 0; // « c'est fait » relu par l'écran
    }

    // ---------- Rappels ----------

    /**
     * La nuit, la relecture périodique des rappels et des proches attend le matin (0 Mo sur la carte SIM). Mais pas un
     * changement que la famille vient de faire (derniereLecture remise à 0 dans syncPosts) : avec une veille qui commence
     * à 20 h, un médicament ajouté à 20 h 30 pour 21 h ne sonnait pas, et un rappel supprimé sonnait quand même (31/12).
     */
    static boolean attendreLeMatin(boolean nuit, boolean dejaConnus, long derniereLecture) {
        return nuit && dejaConnus && derniereLecture != 0;
    }

    /** Dernière lecture des rappels, ou des proches, ratée (réseau) ; et depuis quand (elapsedRealtime, 0 : pas ratée). */
    private boolean rappelsRates, prochesRates;
    private long relectureRateeDepuis;

    /**
     * Rappels ou proches pas lus alors que les envois, eux, l'ont été : nouvel essai dans la minute pendant 10 minutes, puis
     * toutes les 5 minutes pendant 2 heures. Avant (31/12), le tour suivant n'arrivait que 45 minutes plus tard (2 h la
     * nuit) : un rappel tout juste ajouté pouvait être manqué.
     */
    static long delaiRelectureRatee(long delai, boolean ratee, long depuisMs) {
        if (!ratee || depuisMs > 2 * 3600_000L) return delai;
        return Math.min(delai, delaiHorsLigne(depuisMs));
    }

    private void syncReminders() {
        String fid = prefs.getString("fid", null);
        long now = System.currentTimeMillis();
        if (fid == null || now - lastReminders < REMINDERS_MS) return;
        if (attendreLeMatin(nuit(), lastRemindersJson != null, lastReminders)) return;
        try {
            JSONArray docs = firebase.list("families/" + fid + "/reminders");
            JSONArray out = new JSONArray();
            for (int i = 0; i < docs.length(); i++) {
              // Un rappel mal formé (écrit par un autre outil que l'appli, ou abîmé) est laissé de côté : avant,
              // il arrêtait la lecture de TOUS les rappels de la famille, qui restaient figés (audit du 19/11).
              try {
                JSONObject doc = docs.getJSONObject(i);
                JSONObject f = doc.optJSONObject("fields");
                if (f == null) continue;
                String name = doc.optString("name");
                JSONArray days = new JSONArray();
                JSONObject daysValue = f.optJSONObject("days");
                JSONArray values = daysValue == null ? null
                        : daysValue.optJSONObject("arrayValue") == null ? null
                        : daysValue.getJSONObject("arrayValue").optJSONArray("values");
                if (values != null) {
                    for (int j = 0; j < values.length(); j++) {
                        JSONObject v = values.optJSONObject(j);
                        int jour = jourDeRappel(v == null ? null : v.optString("integerValue", ""));
                        if (jour >= 0) days.put(jour);
                    }
                }
                out.put(new JSONObject()
                        .put("id", name.substring(name.lastIndexOf('/') + 1))
                        .put("title", nz(Firebase.str(f, "title")))
                        .put("kind", nz(Firebase.str(f, "kind")))
                        .put("time", nz(Firebase.str(f, "time")))
                        .put("repeat", nz(Firebase.str(f, "repeat")))
                        .put("date", nz(Firebase.str(f, "date")))
                        .put("days", days)
                        .put("lastAck", nz(Firebase.str(f, "lastAck")))
                        // Réglés par la famille, facultatifs : annonce avant l'heure (minutes, absent = 15),
                        // dernier jour d'un rappel qui se répète, pause jusqu'à un jour inclus.
                        .put("avanceMin", f.has("avanceMin") ? f.getJSONObject("avanceMin").optInt("integerValue", 15) : 15)
                        .put("finLe", nz(Firebase.str(f, "finLe")))
                        .put("enPauseJusquau", nz(Firebase.str(f, "enPauseJusquau")))
                        // Voix Google du titre (functions/voix.js), jouée en ligne ; sinon voix d'Android.
                        .put("voice", nz(voixUrl(f))));
              } catch (Exception e) {
                Log.w(TAG, "Rappel illisible, laissé de côté", e);
              }
            }
            lastReminders = now;
            rappelsRates = false;
            JSONObject payload = new JSONObject().put("reminders", out);
            String json = payload.toString();
            if (json.equals(lastRemindersJson)) return;
            lastRemindersJson = json;
            rappelsPourLaPage(payload);
            saveCache();
        } catch (Exception e) {
            rappelsRates = true;
            Log.w(TAG, "Rappels", e);
        }
    }

    // ---------- Photos de profil et anniversaires ----------

    /**
     * « Qui voulez-vous appeler ? » et les visages du SOS : ceux mis en tête dans l'app (enTete), puis
     * le créateur de la famille, puis les autres proches par ordre alphabétique des prénoms (Tanguy, 27/10).
     */
    /** Créateur de la famille (families/{fid}.createdBy), lu avec la fiche de la famille à chaque tour. */
    private String createdBy;
    private final java.util.Set<String> admins = new java.util.HashSet<>();
    /** Ordre d'appel du SOS (families/{fid}.sosOrdre), null : ordre par défaut. */
    private JSONArray sosOrdre = null;
    /** Délais des appels (families/{fid}.reglagesAppel, voir ReglagesAppel), null : valeurs de la page. */
    private JSONObject reglagesAppel = null;
    /** « Je m'en occupe » d'un proche (families/{fid}.sosPris, voir SosPris), null : personne. */
    private JSONObject sosPris = null;

    /** La page reçoit le nouvel ordre du SOS sans attendre la relecture des proches. */
    private void republierSosOrdre() {
        if (lastFamilyJson == null) return;
        try {
            JSONObject p = new JSONObject(lastFamilyJson);
            p.put("sosOrdre", sosOrdre == null ? JSONObject.NULL : sosOrdre);
            p.put("reglagesAppel", reglagesAppel == null ? JSONObject.NULL : reglagesAppel);
            p.put("sosPris", sosPris == null ? JSONObject.NULL : sosPris);
            lastFamilyJson = p.toString();
            listener.onFamily(p);
            saveCache();
        } catch (JSONException e) {
            Log.w(TAG, "Ordre SOS", e);
        }
    }

    private JSONArray trierProches(String fid, JSONArray people) {
        String createur = createdBy;
        List<JSONObject> liste = new ArrayList<>();
        for (int i = 0; i < people.length(); i++) liste.add(people.optJSONObject(i));
        final String premier = createur;
        final java.text.Collator alpha = java.text.Collator.getInstance(java.util.Locale.FRENCH);
        alpha.setStrength(java.text.Collator.PRIMARY);
        Collections.sort(liste, (a, b) -> {
            // D'abord ceux mis en tête dans l'app, le plus ancien en premier.
            long ta = a.optLong("enTete"), tb = b.optLong("enTete");
            if ((ta > 0) != (tb > 0)) return ta > 0 ? -1 : 1;
            if (ta > 0 && ta != tb) return Long.compare(ta, tb);
            boolean pa = premier != null && premier.equals(a.optString("uid"));
            boolean pb = premier != null && premier.equals(b.optString("uid"));
            if (pa != pb) return pa ? -1 : 1;
            return alpha.compare(a.optString("name"), b.optString("name"));
        });
        JSONArray tries = new JSONArray();
        for (JSONObject o : liste) tries.put(o);
        return tries;
    }

    private void syncFamilyExtras() {
        String fid = prefs.getString("fid", null);
        long now = System.currentTimeMillis();
        if (fid == null || now - lastFamilyExtras < REMINDERS_MS) return;
        if (attendreLeMatin(nuit(), lastFamilyJson != null, lastFamilyExtras)) return;
        if (lastFamilyJson != null && Forfait.economie(context, Forfait.PALIER_SERRE)) return; // forfait SIM presque épuisé : visages gardés
        lastFamilyExtras = now;
        try {
            JSONObject faces = new JSONObject();
            // Les personnes de la famille (pas les tablettes), pour l'écran « Appeler ».
            // Les fiches sont listées SANS leur photo (80 à 140 Ko chacune) : une photo n'est relue que si
            // la fiche a changé depuis la dernière fois (updateTime), sinon celle gardée sur la tablette sert.
            // Avant (28/10) : tous les visages retéléchargés à chaque envoi de la famille, ≈ 1 Mo par tour.
            JSONArray people = new JSONArray();
            try {
                JSONArray members = firebase.list("families/" + fid + "/members", "name", "role", "enTete", "telephone", "status");
                JSONArray numeros = new JSONArray();
                for (int i = 0; i < members.length(); i++) {
                    JSONObject doc = members.getJSONObject(i);
                    JSONObject f = doc.optJSONObject("fields");
                    String uid = doc.optString("name").substring(doc.optString("name").lastIndexOf('/') + 1);
                    if (f != null && procheActif(Firebase.str(f, "role"), Firebase.str(f, "status"))) {
                        // enTete : mis en tête de liste dans l'app (horodatage serveur), sinon absent.
                        long enTete = Firebase.timestamp(f, "enTete");
                        // telephone : numéro du proche (app famille), pour les appels par la carte SIM.
                        // Seulement les portables français (06/07) : jamais d'appel ni de SMS hors forfait.
                        String tel = Telephone.composer(nz(Firebase.str(f, "telephone")));
                        boolean responsable = uid.equals(createdBy) || admins.contains(uid);
                        people.put(new JSONObject().put("uid", uid).put("name", nz(Firebase.str(f, "name")))
                                .put("enTete", enTete > 0 ? enTete : 0).put("tel", tel).put("responsable", responsable));
                        if (!tel.isEmpty()) {
                            numeros.put(new JSONObject().put("uid", uid).put("name", nz(Firebase.str(f, "name")))
                                    .put("tel", tel).put("responsable", responsable));
                        }
                    } else {
                        continue; // les tablettes n'ont pas de visage ; une demande en attente n'est ni montrée ni appelée
                    }
                    String face = photoGardee("members", "families/" + fid + "/members/" + uid, uid,
                            doc.optString("updateTime"), "face");
                    if (face != null && face.startsWith("data:image")) faces.put(uid, face);
                }
                Telephone.garderNumeros(context, numeros);
                prochesRates = false;
            } catch (Exception e) {
                // Lecture ratée (réseau faible, serveur occupé) : on garde les proches déjà connus et on
                // relit au tour suivant. Avant (audit réseau du 11/11), une liste VIDE partait à l'écran
                // et dans la copie gardée : plus personne dans « Appeler » ni pour le SOS pendant 6 h.
                Log.w(TAG, "Proches", e);
                lastFamilyExtras = 0;
                prochesRates = true;
                return;
            }
            JSONArray birthdays = new JSONArray();
            try {
                JSONArray docs = firebase.list("families/" + fid + "/birthdays", "name", "day", "month", "year", "voix");
                for (int i = 0; i < docs.length(); i++) {
                    JSONObject doc = docs.getJSONObject(i);
                    JSONObject f = doc.optJSONObject("fields");
                    if (f == null) continue;
                    String name = doc.optString("name");
                    String id = name.substring(name.lastIndexOf('/') + 1);
                    // Photo facultative de l'anniversaire, ajoutée dans l'app (data URL JPEG carrée, ~80 Ko),
                    // relue seulement si la fiche a changé.
                    String photo = photoGardee("birthdays", "families/" + fid + "/birthdays/" + id, id,
                            doc.optString("updateTime"), "photo");
                    String voixLocale = voixAnniversaire(f);
                    birthdays.put(new JSONObject()
                            .put("id", id)
                            .put("name", nz(Firebase.str(f, "name")))
                            .put("day", Firebase.integer(f, "day"))
                            .put("month", Firebase.integer(f, "month"))
                            .put("year", Firebase.integer(f, "year"))
                            .put("photo", photo != null && photo.startsWith("data:image/") ? photo : JSONObject.NULL)
                            .put("voix", voixLocale == null ? JSONObject.NULL : voixLocale)
                            .put("voixTexte", nz(voixChamp(f, "texte"))));
                }
            } catch (Exception e) {
                // Lecture ratée : les anniversaires déjà connus restent (même raison que les proches).
                Log.w(TAG, "Anniversaires", e);
                birthdays = anniversairesConnus();
            }
            // Son propre anniversaire : la page dit « Joyeux anniversaire ! » (soi), jamais « c'est l'anniversaire de Mamie ».
            try {
                JSONObject connue = null;
                for (int i = birthdays.length() - 1; i >= 0; i--) {
                    if ("personne".equals(birthdays.optJSONObject(i).optString("id"))) connue = (JSONObject) birthdays.remove(i);
                }
                if (!naissanceLue) {
                    JSONArray avant = anniversairesConnus();
                    for (int i = 0; connue == null && i < avant.length(); i++) {
                        if ("personne".equals(avant.optJSONObject(i).optString("id"))) connue = avant.optJSONObject(i);
                    }
                    if (connue != null) birthdays.put(connue);
                }
                else if (naissancePersonne != null) birthdays.put(new JSONObject(naissancePersonne.toString())
                        .put("id", "personne").put("name", nz(familyName)).put("soi", true)
                        .put("photo", JSONObject.NULL).put("voix", JSONObject.NULL).put("voixTexte", ""));
            } catch (JSONException e) {
                Log.w(TAG, "Anniversaire de la personne", e);
            }
            oublierPhotosDisparues(people, birthdays);
            people = trierProches(fid, people);
            JSONObject payload = new JSONObject().put("faces", faces).put("birthdays", birthdays).put("people", people)
                    .put("sosOrdre", sosOrdre == null ? JSONObject.NULL : sosOrdre)
                    .put("reglagesAppel", reglagesAppel == null ? JSONObject.NULL : reglagesAppel)
                    .put("sosPris", sosPris == null ? JSONObject.NULL : sosPris);
            String json = payload.toString();
            if (json.equals(lastFamilyJson)) return;
            lastFamilyJson = json;
            listener.onFamily(payload);
            saveCache();
        } catch (JSONException e) {
            Log.w(TAG, "Famille", e);
        }
    }

    /**
     * Date d'anniversaire de la personne (champ Firestore « naissance » = { day, month, year? }) : { day, month, year }
     * si le jour et le mois sont plausibles, sinon null. year vaut 0 sans année.
     */
    static JSONObject naissance(JSONObject v) {
        JSONObject f = v == null || v.optJSONObject("mapValue") == null ? null : v.optJSONObject("mapValue").optJSONObject("fields");
        if (f == null) return null;
        long jour = Firebase.integer(f, "day");
        long mois = Firebase.integer(f, "month");
        long annee = Firebase.integer(f, "year");
        if (jour < 1 || jour > 31 || mois < 1 || mois > 12) return null;
        try {
            return new JSONObject().put("day", jour).put("month", mois).put("year", annee >= 1900 && annee <= 2100 ? annee : 0);
        } catch (JSONException e) {
            return null;
        }
    }

    /** Les anniversaires du dernier envoi à la page (tableau vide si aucun). */
    private JSONArray anniversairesConnus() {
        try {
            JSONArray connus = lastFamilyJson == null ? null : new JSONObject(lastFamilyJson).optJSONArray("birthdays");
            return connus == null ? new JSONArray() : connus;
        } catch (JSONException e) {
            return new JSONArray();
        }
    }

    // ---------- Photos gardées (visages, anniversaires) ----------

    /**
     * Photos (data URL) des fiches, gardées en mémoire avec la date de modification (updateTime) de la fiche :
     * photos[genre][id] = { "at": updateTime, "photo": data URL ou "" si la fiche n'en a pas }.
     * Les dates sont aussi gardées sur la tablette (réglages) pour tenir après un redémarrage, les photos
     * elles-mêmes revenant de la copie « dernier-etat.json » (restaurerPhotosGardees).
     */
    private final Map<String, Map<String, String[]>> photosGardees = new java.util.HashMap<>();

    private Map<String, String[]> photos(String genre) {
        Map<String, String[]> m = photosGardees.get(genre);
        if (m == null) { m = new java.util.HashMap<>(); photosGardees.put(genre, m); }
        return m;
    }

    /** La photo d'une fiche : celle gardée si la fiche n'a pas changé, sinon relue (une seule lecture, le champ seul). */
    private String photoGardee(String genre, String path, String id, String updateTime, String champ) {
        Map<String, String[]> m = photos(genre);
        String[] known = m.get(id);
        if (known != null && updateTime != null && !updateTime.isEmpty() && updateTime.equals(known[0])) {
            return known[1].isEmpty() ? null : known[1];
        }
        try {
            JSONObject doc = firebase.get(path, champ);
            JSONObject f = doc == null ? null : doc.optJSONObject("fields");
            String photo = f == null ? null : Firebase.str(f, champ);
            if (photo == null || !photo.startsWith("data:image")) photo = "";
            // La date de la fiche au moment de la lecture, pas celle de la liste : si la fiche change entre
            // les deux, la liste suivante la relira.
            String at = doc == null ? "" : doc.optString("updateTime", updateTime);
            m.put(id, new String[]{ at, photo });
            savePhotoStamps();
            return photo.isEmpty() ? null : photo;
        } catch (Exception e) {
            Log.w(TAG, "Photo " + genre + " " + id, e);
            return known == null || known[1].isEmpty() ? null : known[1]; // au pire, l'ancienne
        }
    }

    /** Fiches disparues (proche retiré, anniversaire effacé) : leurs photos ne sont plus gardées. */
    private void oublierPhotosDisparues(JSONArray people, JSONArray birthdays) {
        Set<String> uids = new HashSet<>();
        for (int i = 0; i < people.length(); i++) uids.add(people.optJSONObject(i).optString("uid"));
        Set<String> ids = new HashSet<>();
        for (int i = 0; i < birthdays.length(); i++) ids.add(birthdays.optJSONObject(i).optString("id"));
        boolean changed = photos("members").keySet().retainAll(uids);
        changed |= photos("birthdays").keySet().retainAll(ids);
        if (changed) savePhotoStamps();
    }

    private void savePhotoStamps() {
        try {
            JSONObject all = new JSONObject();
            for (Map.Entry<String, Map<String, String[]>> g : photosGardees.entrySet()) {
                JSONObject m = new JSONObject();
                for (Map.Entry<String, String[]> e : g.getValue().entrySet()) m.put(e.getKey(), e.getValue()[0]);
                all.put(g.getKey(), m);
            }
            prefs.edit().putString("photosGardees", all.toString()).apply();
        } catch (JSONException ignored) { }
    }

    /**
     * Après un redémarrage : les dates viennent des réglages, les photos de la dernière copie envoyée à la
     * page (lastFamilyJson). Une fiche dont la photo manque sera relue.
     */
    private void restaurerPhotosGardees() {
        if (!photosGardees.isEmpty() || lastFamilyJson == null) return;
        try {
            JSONObject stamps = new JSONObject(prefs.getString("photosGardees", "{}"));
            JSONObject family = new JSONObject(lastFamilyJson);
            JSONObject faces = family.optJSONObject("faces");
            JSONObject m = stamps.optJSONObject("members");
            JSONArray people = family.optJSONArray("people");
            for (int i = 0; m != null && people != null && i < people.length(); i++) {
                String uid = people.getJSONObject(i).optString("uid");
                String at = m.optString(uid, "");
                if (at.isEmpty()) continue;
                photos("members").put(uid, new String[]{ at, faces == null ? "" : faces.optString(uid, "") });
            }
            JSONObject b = stamps.optJSONObject("birthdays");
            JSONArray birthdays = family.optJSONArray("birthdays");
            for (int i = 0; b != null && birthdays != null && i < birthdays.length(); i++) {
                JSONObject o = birthdays.getJSONObject(i);
                String at = b.optString(o.optString("id"), "");
                if (at.isEmpty()) continue;
                String photo = o.isNull("photo") ? "" : o.optString("photo", "");
                photos("birthdays").put(o.optString("id"), new String[]{ at, photo });
            }
        } catch (Exception e) {
            Log.w(TAG, "Photos gardées", e);
            photosGardees.clear();
        }
    }

    private static String nz(String s) {
        return s == null ? "" : s;
    }

    /** Mamie a confirmé un rappel : on note la date et l'heure (heure de la tablette). */
    void ackReminder(final String id, final String when) {
        handler.post(() -> {
            String fid = prefs.getString("fid", null);
            if (fid == null) return;
            try {
                JSONObject write = new JSONObject()
                        .put("update", new JSONObject()
                                .put("name", Firebase.docName("families/" + fid + "/reminders/" + id))
                                .put("fields", new JSONObject().put("lastAck", Firebase.string(when))))
                        .put("updateMask", new JSONObject().put("fieldPaths", new JSONArray().put("lastAck")))
                        .put("currentDocument", new JSONObject().put("exists", true));
                commitOrKeep(write);
                lastReminders = 0; // relire pour que la famille et l'écran soient à jour
            } catch (Exception e) {
                Log.w(TAG, "ackReminder " + id, e);
            }
        });
    }

    /** Mamie a regardé le rappel (visage vu par la caméra) : « vu » pour la famille, sans dire « c'est fait ». */
    void seenReminder(final String id, final String when) {
        handler.post(() -> {
            String fid = prefs.getString("fid", null);
            if (fid == null) return;
            try {
                JSONObject write = new JSONObject()
                        .put("update", new JSONObject()
                                .put("name", Firebase.docName("families/" + fid + "/reminders/" + id))
                                .put("fields", new JSONObject().put("lastSeen", Firebase.string(when))))
                        .put("updateMask", new JSONObject().put("fieldPaths", new JSONArray().put("lastSeen")))
                        .put("currentDocument", new JSONObject().put("exists", true));
                commitOrKeep(write);
            } catch (Exception e) {
                Log.w(TAG, "seenReminder " + id, e);
            }
        });
    }

    // ---------- Météo ----------

    private void refreshWeather() {
        resolvePendingCity();
        long now = System.currentTimeMillis();
        boolean aLire = now - lastWeather >= WEATHER_MS
                && !(nuit() && lastWeather > 0) // la nuit, la météo attend le matin (sauf si jamais lue)
                && !(lastWeather > 0 && Forfait.economie(context, Forfait.PALIER_SERRE)); // forfait SIM presque épuisé : celle gardée suffit
        if (!aLire) { rejouerMeteo(now); return; }
        try {
            if (!Meteo.hasCity(context)) return; // pas encore de ville : pas de météo
            JSONObject weather = Meteo.forecast(http, Meteo.lat(context), Meteo.lon(context));
            lastWeather = now;
            if (weather == null) {
                // Inchangée depuis la dernière lecture (réponse 304, presque vide) : celle gardée reste bonne.
                prefs.edit().putLong("meteoDerniereA", now).apply();
                return;
            }
            // Gardée pour le prochain démarrage : l'accueil s'affiche d'un coup, météo comprise.
            prefs.edit().putString("meteoDerniere", weather.toString()).putLong("meteoDerniereA", now).apply();
            derniereHeureMeteo = heureLocale(now);
            listener.onWeather(weather);
        } catch (Exception e) {
            Log.w(TAG, "Météo", e);
        }
    }

    /** Entre deux lectures : la prévision gardée est rejouée à chaque nouvelle heure (sans réseau). */
    private void rejouerMeteo(long now) {
        int heure = heureLocale(now);
        if (heure == derniereHeureMeteo) return;
        JSONObject weather = Meteo.rejouer();
        if (weather == null) {
            // Réponse gardée trop ancienne (plus d'heure proche) : relecture au prochain tour.
            if (Meteo.lastBody != null) lastWeather = 0;
            return;
        }
        derniereHeureMeteo = heure;
        prefs.edit().putString("meteoDerniere", weather.toString()).apply();
        listener.onWeather(weather);
    }

    private static int heureLocale(long ms) {
        java.util.Calendar c = java.util.Calendar.getInstance(java.util.TimeZone.getTimeZone("Europe/Paris"));
        c.setTimeInMillis(ms);
        return c.get(java.util.Calendar.HOUR_OF_DAY);
    }

    // ---------- Ordres de l'appli famille : families/{fid}/commands ----------

    private Wifi wifi;

    private Wifi wifi() {
        if (wifi == null) wifi = new Wifi(context, new android.content.ComponentName(context, AdminReceiver.class));
        return wifi;
    }

    private void runCommands(String fid) throws IOException {
        repondreWifiEnAttente(2);
        IOException reseauPerdu = null;
        try {
            JSONObject q = new JSONObject()
                    .put("from", new JSONArray().put(new JSONObject().put("collectionId", "commands")))
                    .put("where", new JSONObject().put("compositeFilter", new JSONObject()
                            .put("op", "AND")
                            .put("filters", new JSONArray()
                                    .put(eq("target", firebase.uid()))
                                    .put(eq("state", "pending")))))
                    // 30 (5 avant le 29/12) : les essais du son écrits aussi pour ce compte, et que personne ne lit ici,
                    // remplissaient la liste, et « Redémarrer » ou « Vérifier » n'étaient plus vus.
                    .put("limit", 30);
            JSONArray rows;
            try {
                rows = firebase.runQuery("families/" + fid, q);
            } catch (Firebase.ApiException e) {
                throw new IllegalStateException(e); // refusé par le serveur : noté dessous, ne bloque jamais les envois
            } catch (IOException e) {
                reseauPerdu = e; // tout est relu au prochain tour (syncPosts), l'ordre n'est pas oublié
                rows = new JSONArray();
            }
            for (int i = 0; i < rows.length(); i++) {
                JSONObject doc = rows.getJSONObject(i).optJSONObject("document");
                if (doc != null) runCommand(doc);
            }
        } catch (Exception e) {
            Log.w(TAG, "Ordres de la famille", e);
        }
        if (reseauPerdu != null) throw reseauPerdu; // rien n'a été exécuté
    }

    /** Les seuls ordres suivis hors de la famille : ceux d'une tablette perdue ou volée (ils nomment son n° de série). */
    static boolean ordreHorsFamille(String type) {
        return "verrouiller".equals(type) || "deverrouiller".equals(type) || "usine".equals(type);
    }

    /**
     * « Tablette volée : tout couper » et « Colis perdu » écrivent l'ordre, puis sortent aussitôt la tablette de la
     * famille : sa lecture est refusée, et l'ordre n'était jamais lu (31/12). Les règles le laissent lire à la tablette
     * visée, membre ou non. Vrai : verrouillée pour de bon (revoquer), photos et numéros sont à effacer tout de suite.
     */
    private boolean ordresHorsFamille(String fid) {
        boolean coupee = false;
        try {
            JSONObject q = new JSONObject()
                    .put("from", new JSONArray().put(new JSONObject().put("collectionId", "commands")))
                    .put("where", new JSONObject().put("compositeFilter", new JSONObject()
                            .put("op", "AND")
                            .put("filters", new JSONArray()
                                    .put(eq("target", firebase.uid()))
                                    .put(eq("state", "pending")))))
                    .put("limit", 20);
            JSONArray rows = firebase.runQuery("families/" + fid, q);
            for (int i = 0; i < rows.length(); i++) {
                JSONObject doc = rows.getJSONObject(i).optJSONObject("document");
                JSONObject f = doc == null ? null : doc.optJSONObject("fields");
                if (f == null || !ordreHorsFamille(nz(Firebase.str(f, "type")))) continue;
                runCommand(doc);
                if (coupeTout(f, serialNumber())) coupee = true;
            }
        } catch (Exception e) {
            Log.w(TAG, "Ordres hors de la famille", e); // pas de réseau, ou refusé : relu au prochain tour
        }
        return coupee;
    }

    /** L'ordre de « tout couper » verrouille bien cette tablette-ci (l'ordre « usine » efface déjà tout). */
    static boolean coupeTout(JSONObject f, String serie) {
        JSONObject r = f.optJSONObject("revoquer");
        String visee = nz(Firebase.str(f, "serie"));
        return r != null && r.optBoolean("booleanValue") && "verrouiller".equals(Firebase.str(f, "type"))
                && !visee.isEmpty() && visee.equals(serie);
    }

    private static JSONObject eq(String field, String value) throws JSONException {
        return new JSONObject().put("fieldFilter", new JSONObject()
                .put("field", new JSONObject().put("fieldPath", field))
                .put("op", "EQUAL")
                .put("value", new JSONObject().put("stringValue", value)));
    }

    /** Photo de l'écran : 300 Ko au plus (≈ 400 000 caractères une fois écrite, la limite des règles). */
    static final int ECRAN_MAX_OCTETS = 290_000;

    private void runCommand(JSONObject doc) throws IOException, JSONException {
        JSONObject f = doc.getJSONObject("fields");
        String type = nz(Firebase.str(f, "type"));
        boolean ok = true;
        String result;
        boolean reboot = false;
        boolean usine = false;
        if ("wifi".equals(type)) {
            changerWifi(doc, f);
            return;
        } else if ("camera".equals(type) || "son".equals(type)) {
            // « Vérifier la caméra » et l'essai du son : c'est la page qui les exécute et qui répond (appels.js), elle
            // seule a la caméra et le détecteur de visage. Sans ceci, Android répondait « Ordre inconnu. » à sa place
            // quand il lisait l'ordre le premier.
            return;
        } else if ("wifiScan".equals(type)) {
            // Réseaux autour de la tablette, pour que la famille choisisse le wifi à distance.
            JSONArray nets = new JSONArray(wifi().scan());
            JSONArray list = new JSONArray();
            for (int i = 0; i < nets.length() && i < 40; i++) {
                JSONObject n = nets.getJSONObject(i);
                list.put(new JSONObject().put("mapValue", new JSONObject().put("fields", new JSONObject()
                        .put("ssid", Firebase.string(n.optString("ssid")))
                        .put("security", Firebase.string(n.optString("security", n.optBoolean("secure") ? "wpa2" : "open")))
                        .put("signal", new JSONObject().put("integerValue", String.valueOf(n.optInt("signal", n.optInt("level"))))))));
            }
            ok = list.length() > 0;
            if (ok) {
                JSONObject write = new JSONObject()
                        .put("update", new JSONObject()
                                .put("name", doc.getString("name"))
                                .put("fields", new JSONObject()
                                        .put("state", Firebase.string("done"))
                                        .put("reseaux", new JSONObject().put("arrayValue", new JSONObject().put("values", list)))))
                        .put("updateMask", new JSONObject().put("fieldPaths", new JSONArray().put("state").put("reseaux")))
                        .put("updateTransforms", new JSONArray().put(new JSONObject()
                                .put("fieldPath", "doneAt").put("setToServerValue", "REQUEST_TIME")));
                firebase.commit(new JSONArray().put(write));
                Journal.log(context, "Ordre wifiScan : " + list.length() + " réseaux");
                return;
            }
            result = "Aucun réseau wifi trouvé autour de la tablette.";
        } else if ("restart".equals(type)) {
            // Une demande restée en attente (tablette éteinte ou hors ligne) ne redémarre plus la tablette des jours
            // plus tard, au rallumage (Tanguy, 09/12 : demande du 06/12 exécutée en rallumant la T-003).
            if (redemarrageTropVieux(Firebase.timestamp(f, "createdAt"), heureSigne())) {
                ok = false;
                result = "Demande de redémarrage trop ancienne : la tablette ne redémarre pas. Redemandez-le si besoin.";
            } else {
                result = "La tablette redémarre…";
                reboot = true;
            }
        } else if ("ecran".equals(type)) {
            // « Voir l'écran de la tablette » (Tanguy, 14/12) : comprendre « ça marche pas ».
            // L'image va dans l'ordre lui-même (≈ 100 Ko), que l'appli efface dès qu'elle l'a montrée : rien n'est gardé.
            if (listener.enVeilleDeNuit()) {
                ok = false;
                result = "veille";
            } else if (listener.ecranEnAppel()) {
                // Jamais l'image d'une conversation : l'appli dit qu'un appel est en cours.
                ok = false;
                result = "appel";
            } else {
                byte[] jpeg = listener.onCaptureEcran();
                if ((jpeg == null || jpeg.length == 0) && listener.ecranEnAppel()) {
                    ok = false;
                    result = "appel";
                } else if (jpeg == null || jpeg.length == 0 || jpeg.length > ECRAN_MAX_OCTETS) {
                    ok = false;
                    result = "pas-devant";
                } else {
                    String image = "data:image/jpeg;base64," + android.util.Base64.encodeToString(jpeg, android.util.Base64.NO_WRAP);
                    JSONObject write = new JSONObject()
                            .put("update", new JSONObject()
                                    .put("name", doc.getString("name"))
                                    .put("fields", new JSONObject()
                                            .put("state", Firebase.string("done"))
                                            .put("result", Firebase.string("ok"))
                                            .put("image", Firebase.string(image))))
                            .put("updateMask", new JSONObject().put("fieldPaths", new JSONArray().put("state").put("result").put("image")))
                            .put("updateTransforms", new JSONArray().put(new JSONObject()
                                    .put("fieldPath", "doneAt").put("setToServerValue", "REQUEST_TIME")));
                    firebase.commit(new JSONArray().put(write));
                    Journal.log(context, "Ordre ecran : " + (jpeg.length / 1024) + " Ko");
                    return;
                }
            }
        } else if ("status".equals(type)) {
            result = statusText();
            uploadJournal(prefs.getString("fid", null), true);
        } else if ("maj".equals(type)) {
            // Tableau de bord : vérification de la version tout de suite (sinon, à l'annonce ou 1×/jour).
            result = Updater.maintenant(context);
            ok = !result.startsWith("Impossible");
        } else if ("bonjour".equals(type)) {
            // « Redire Bonjour » (admin, 10/12) : remise en main propre d'une tablette entrée dans sa famille avant que
            // « Bonjour » existe (T-003, APK 239). Comme « Redémarrer » : une demande restée en attente (tablette éteinte)
            // ne s'affiche pas des heures plus tard ; la page le montre au prochain « ok », jamais par-dessus un appel.
            if (prefs.getString("fid", null) == null) {
                ok = false;
                result = "La tablette n'est dans aucune famille : rien à dire.";
            } else if (redemarrageTropVieux(Firebase.timestamp(f, "createdAt"), heureSigne())) {
                ok = false;
                result = "Demande trop ancienne : « Bonjour » n'est pas affiché. Redemandez-le si besoin.";
            } else {
                prefs.edit().putBoolean("bonjourADire", true).apply();
                lastStatusJson = null; // le « ok » suivant repart vers la page, qui lit alors bonjourADire
                status("ok", null);
                result = "« Bonjour » s'affiche sur la tablette (6 secondes).";
            }
        } else if ("recharger".equals(type)) {
            // Écran figé ou page cassée : la page se recharge sans redémarrer la tablette.
            result = "L'écran de Papote se recharge.";
            listener.onRecharger();
        } else if ("canal".equals(type)) {
            String canal = "test".equals(nz(Firebase.str(f, "canal"))) ? "test" : "";
            prefs.edit().putString("canal", canal).apply();
            result = canal.isEmpty() ? "Canal des versions : normal (comme chez les clients)." : "Canal des versions : test (nouvelles versions en premier).";
            Journal.log(context, "Ordre canal : " + MajGarde.canal(canal));
            // La version de ce canal est cherchée tout de suite (sinon : à la prochaine annonce ou le lendemain).
            String suite = Updater.maintenant(context);
            result += " " + suite;
            ok = !suite.startsWith("Impossible");
        } else if ("verrouiller".equals(type) || "deverrouiller".equals(type)) {
            // Tablette perdue ou volée (inspection 5, 3/11) : écran « Cette tablette est verrouillée », plus rien ne répond,
            // les photos et données de la famille restent intactes sur le serveur. Réversible (« deverrouiller »).
            // Même garde-fou que la remise à zéro : l'ordre doit nommer cette tablette par son n° de série.
            boolean verrouiller = "verrouiller".equals(type);
            String serie = nz(Firebase.str(f, "serie"));
            if (!serie.isEmpty() && serie.equals(serialNumber())) {
                prefs.edit().putBoolean("perdue", verrouiller).apply();
                result = verrouiller ? "La tablette est verrouillée : écran « tablette verrouillée », plus rien ne répond jusqu'au déverrouillage."
                        : "La tablette est déverrouillée : Papote revient à l'écran.";
                resend();
            } else {
                ok = false;
                result = (verrouiller ? "Verrouillage" : "Déverrouillage") + " refusé : le n° de série de l'ordre ne correspond pas à cette tablette.";
            }
        } else if ("usine".equals(type)) {
            // Remise à zéro à distance (tablette revenue ou perdue) : seulement si l'ordre nomme bien cette
            // tablette par son n° de série, pour qu'une erreur de fiche n'efface jamais la tablette de Mamie.
            String serie = nz(Firebase.str(f, "serie"));
            if (!serie.isEmpty() && serie.equals(serialNumber())) {
                result = "La tablette est remise à zéro (réglages d'usine).";
                usine = true;
            } else {
                ok = false;
                result = "Remise à zéro refusée : le n° de série de l'ordre ne correspond pas à cette tablette.";
            }
        } else {
            ok = false;
            result = "Ordre inconnu.";
        }
        // Résultat, et le mot de passe du wifi effacé dans la même écriture.
        // Redémarrage : l'ordre reste « running », le premier tour après le redémarrage écrit le résultat
        // (repondreRedemarrage), pour que la famille ou le tableau de bord voie que Papote est bien revenue.
        if (reboot) {
            prefs.edit().putString("ordreRedemarrage", doc.getString("name"))
                    .putLong("ordreRedemarrageLe", System.currentTimeMillis()).apply();
        }
        JSONObject write = new JSONObject()
                .put("update", new JSONObject()
                        .put("name", doc.getString("name"))
                        .put("fields", new JSONObject()
                                .put("state", Firebase.string(reboot ? "running" : ok ? "done" : "failed"))
                                .put("result", Firebase.string(result))))
                .put("updateMask", new JSONObject().put("fieldPaths",
                        new JSONArray().put("state").put("result").put("password")))
                .put("updateTransforms", new JSONArray().put(new JSONObject()
                        .put("fieldPath", "doneAt").put("setToServerValue", "REQUEST_TIME")));
        try {
            firebase.commit(new JSONArray().put(write));
        } catch (IOException e) {
            // « En cours » pas écrit (réseau coupé à l'instant) : la tablette ne redémarre pas, l'ordre sera repris au
            // tour suivant. Sans ceci, le tour suivant répondait « La tablette a redémarré » sans qu'elle l'ait fait.
            if (reboot) oublierOrdreRedemarrage();
            throw e;
        }
        Journal.log(context, "Ordre " + type + " : " + result);
        if (reboot || usine) {
            final boolean effacer = usine;
            final String ordre = doc.getString("name");
            handler.postDelayed(() -> {
                try {
                    android.app.admin.DevicePolicyManager dpm = (android.app.admin.DevicePolicyManager)
                            context.getSystemService(Context.DEVICE_POLICY_SERVICE);
                    if (effacer) {
                        // Le verrou « pas de remise à zéro par les Paramètres » (17/12) est levé juste avant : la remise
                        // à zéro demandée par Papote ne doit jamais buter dessus, quel que soit le fabricant.
                        try {
                            dpm.clearUserRestriction(new android.content.ComponentName(context, AdminReceiver.class),
                                    android.os.UserManager.DISALLOW_FACTORY_RESET);
                        } catch (Exception e) {
                            Log.w(TAG, "Verrou de remise à zéro", e);
                        }
                        effacerTablette(dpm);
                    } else dpm.reboot(new android.content.ComponentName(context, AdminReceiver.class));
                } catch (Exception e) {
                    Log.w(TAG, effacer ? "Remise à zéro" : "Redémarrage", e);
                    oublierOrdreRedemarrage();
                    // Android a refusé : la famille le lit, au lieu d'un ordre « en cours » pour toujours.
                    echecOrdre(ordre, effacer ? "La remise à zéro n'a pas marché." : "Le redémarrage n'a pas marché. Réessayez dans un instant.");
                }
            }, 3000);
        }
    }

    private void echecOrdre(String name, String result) {
        try {
            JSONObject write = new JSONObject()
                    .put("update", new JSONObject().put("name", name).put("fields", new JSONObject()
                            .put("state", Firebase.string("failed"))
                            .put("result", Firebase.string(result))))
                    .put("updateMask", new JSONObject().put("fieldPaths", new JSONArray().put("state").put("result")))
                    .put("currentDocument", new JSONObject().put("exists", true));
            firebase.commit(new JSONArray().put(write));
            Journal.log(context, "Ordre : " + result);
        } catch (Exception e) {
            Log.w(TAG, "Réponse de l'ordre", e);
        }
    }

    // ---------- Changer le wifi depuis l'appli (A36, RM6, Tanguy 12/11) ----------

    /**
     * Ordre « wifi » : le mot de passe est lu dans commands/{id}/secret/wifi (lisible de la seule tablette visée,
     * expiré au bout d'une heure : firestore.rules) puis effacé ; un ancien ordre le porte encore dans le champ
     * password, effacé aussi. L'ordre passe « running » AVANT tout changement (jamais rejoué), puis la tablette
     * essaie le nouveau réseau sans oublier l'ancien (Wifi.changer) et répond un vrai résultat (issue).
     */
    private void changerWifi(JSONObject doc, JSONObject f) throws IOException, JSONException {
        String name = doc.getString("name");
        String chemin = name.substring(name.indexOf("/documents/") + "/documents/".length());
        String ssid = nz(Firebase.str(f, "ssid"));
        String password = nz(Firebase.str(f, "password"));
        boolean secret = false;
        try {
            JSONObject s = firebase.get(chemin + "/secret/wifi", "password");
            JSONObject sf = s == null ? null : s.optJSONObject("fields");
            if (sf != null) {
                password = nz(Firebase.str(sf, "password"));
                secret = true;
            }
        } catch (Firebase.ApiException e) {
            // Règles d'avant (pas de « secret ») ou secret expiré : le champ de l'ordre, s'il y en a un.
            Log.w(TAG, "Mot de passe du wifi", e);
        }
        JSONArray ecritures = new JSONArray().put(new JSONObject()
                .put("update", new JSONObject().put("name", name).put("fields", new JSONObject()
                        .put("state", Firebase.string("running"))
                        .put("result", Firebase.string("La tablette essaie « " + ssid + " »…"))))
                .put("updateMask", new JSONObject().put("fieldPaths", new JSONArray().put("state").put("result").put("password"))));
        if (secret) ecritures.put(new JSONObject().put("delete", Firebase.docName(chemin + "/secret/wifi")));
        firebase.commit(ecritures); // sans réponse : rien n'est changé, l'ordre sera repris au tour suivant
        String[] ancien = {""};
        WifiChangement.Issue issue = ssid.isEmpty() ? WifiChangement.Issue.INTROUVABLE : wifi().changer(ssid, password, ancien);
        password = null;
        String texte = WifiChangement.texte(issue, ssid, ancien[0], wifi().mobileValide());
        Journal.log(context, "Ordre wifi : " + texte);
        JSONObject reponse = new JSONObject().put("name", name)
                .put("state", WifiChangement.reussi(issue) ? "done" : "failed").put("result", texte).put("issue", issue.code);
        prefs.edit().putString("wifiReponse", reponse.toString()).commit();
        repondreWifiEnAttente(6); // le réseau vient peut-être de changer : jusqu'à une minute
        reportWifi(); // la fiche montre tout de suite le réseau en cours
    }

    /** Réponse de l'ordre wifi pas encore écrite (le réseau venait de changer) : réessayée ici, puis à chaque tour. */
    private void repondreWifiEnAttente(int essais) {
        String j = prefs.getString("wifiReponse", null);
        if (j == null) return;
        for (int essai = 0; essai < essais; essai++) {
            try {
                JSONObject r = new JSONObject(j);
                JSONObject fields = new JSONObject().put("state", Firebase.string(r.getString("state")))
                        .put("result", Firebase.string(r.getString("result")));
                JSONArray masque = new JSONArray().put("state").put("result");
                if (essai % 2 == 0) { fields.put("issue", Firebase.string(r.getString("issue"))); masque.put("issue"); }
                JSONObject write = new JSONObject()
                        .put("update", new JSONObject().put("name", r.getString("name")).put("fields", fields))
                        .put("updateMask", new JSONObject().put("fieldPaths", masque))
                        .put("currentDocument", new JSONObject().put("exists", true))
                        .put("updateTransforms", new JSONArray().put(new JSONObject()
                                .put("fieldPath", "doneAt").put("setToServerValue", "REQUEST_TIME")));
                firebase.commit(new JSONArray().put(write));
                prefs.edit().remove("wifiReponse").apply();
                return;
            } catch (Firebase.ApiException e) {
                // 404 : l'ordre a été supprimé (la famille a fermé la fenêtre) ; 400 : rien à faire de plus.
                if (e.code == 404 || e.code == 400) { prefs.edit().remove("wifiReponse").apply(); return; }
                // 403 avec « issue » : règles d'avant ; l'essai suivant l'écrit sans.
            } catch (Exception e) {
                Log.w(TAG, "Réponse de l'ordre wifi", e);
            }
            if (essai + 1 < essais) {
                try { Thread.sleep(essai % 2 == 0 ? 1_000 : 10_000); } catch (InterruptedException e) { return; }
            }
        }
    }

    /**
     * Premier tour après un redémarrage demandé (ordre « restart ») : l'ordre passe « done » avec le temps
     * mis par Papote pour revenir et si elle est bien verrouillée (kiosque). Sans redémarrage demandé : rien.
     */
    private void repondreRedemarrage() {
        String name = prefs.getString("ordreRedemarrage", null);
        if (name == null) return;
        long demande = prefs.getLong("ordreRedemarrageLe", 0);
        // Un ordre trop vieux (tablette restée éteinte des heures) n'intéresse plus personne.
        if (!redemarrageARepondre(demande, System.currentTimeMillis())) { oublierOrdreRedemarrage(); return; }
        // Le texte est fait une fois, au premier tour : la réponse peut partir plus tard (pas d'internet au
        // démarrage, box plus lente que la tablette), le temps de retour reste le vrai.
        String result = prefs.getString("ordreRedemarrageTexte", null);
        if (result == null) {
            boolean verrouillee = false;
            try {
                android.app.ActivityManager am = (android.app.ActivityManager) context.getSystemService(Context.ACTIVITY_SERVICE);
                verrouillee = am.getLockTaskModeState() != android.app.ActivityManager.LOCK_TASK_MODE_NONE;
            } catch (Exception ignored) { }
            result = texteRedemarrage(android.os.SystemClock.elapsedRealtime(), verrouillee);
            prefs.edit().putString("ordreRedemarrageTexte", result).apply();
        }
        try {
            JSONObject write = new JSONObject()
                    .put("update", new JSONObject()
                            .put("name", name)
                            .put("fields", new JSONObject()
                                    .put("state", Firebase.string("done"))
                                    .put("result", Firebase.string(result))))
                    .put("updateMask", new JSONObject().put("fieldPaths", new JSONArray().put("state").put("result")))
                    .put("updateTransforms", new JSONArray().put(new JSONObject()
                            .put("fieldPath", "doneAt").put("setToServerValue", "REQUEST_TIME")));
            firebase.commit(new JSONArray().put(write));
            oublierOrdreRedemarrage();
            Journal.log(context, "Ordre restart : " + result);
        } catch (Firebase.ApiException | JSONException e) {
            // L'ordre a pu être effacé entre-temps (résultat déjà lu) : rien de grave.
            oublierOrdreRedemarrage();
            Log.w(TAG, "Réponse au redémarrage", e);
        } catch (Exception e) {
            // Pas d'internet juste après le redémarrage (nuit du 02/12) : l'ordre restait « en cours » pour
            // toujours dans l'app. Il est gardé, la réponse repart au prochain tour.
            Log.w(TAG, "Réponse au redémarrage remise au prochain tour", e);
        }
    }

    private void oublierOrdreRedemarrage() {
        prefs.edit().remove("ordreRedemarrage").remove("ordreRedemarrageLe").remove("ordreRedemarrageTexte").apply();
    }

    /** Âge au-delà duquel une demande de redémarrage n'est plus exécutée (l'admin attend la réponse 4 min). */
    static final long REDEMARRAGE_AGE_MAX_MS = 10 * 60_000L;

    /**
     * Demande de redémarrage trop vieille pour être exécutée : faite il y a plus de 10 minutes, d'après l'heure du
     * serveur (ou celle de la tablette si elle est sûre). Date de la demande ou heure inconnue : exécutée comme avant.
     */
    static boolean redemarrageTropVieux(long demandeMs, long maintenantMs) {
        if (demandeMs <= 0 || maintenantMs <= 0) return false;
        return maintenantMs - demandeMs > REDEMARRAGE_AGE_MAX_MS;
    }

    /** L'ordre de redémarrage attend encore sa réponse : pas plus de 6 h après la demande (horloge reculée : non plus). */
    static boolean redemarrageARepondre(long demande, long maintenant) {
        if (demande <= 0) return true;
        return maintenant >= demande - 3600_000L && maintenant - demande <= 6 * 3600_000L;
    }

    /** Phrase du résultat après redémarrage : ms depuis le démarrage d'Android, kiosque actif ou non. */
    static String texteRedemarrage(long depuisDemarrageMs, boolean verrouillee) {
        long s = Math.max(1, Math.round(depuisDemarrageMs / 1000.0));
        return "La tablette a redémarré : Papote est revenue en " + s + " s"
                + (verrouillee ? ", verrouillée sur Papote." : ", mais SANS le mode kiosque (à vérifier).");
    }

    /** État de la tablette en une phrase, pour l'appli famille. */
    private String statusText() {
        StringBuilder sb = new StringBuilder();
        try {
            JSONObject w = new JSONObject(wifi().status());
            sb.append(w.optString("wifi").isEmpty() ? "Pas de wifi" : "Wifi « " + w.optString("wifi") + " »");
            sb.append(w.optBoolean("internet") ? ", internet OK" : ", pas d'internet");
            if (w.optBoolean("sim")) {
                sb.append(", carte SIM présente");
                // Réseau mobile et meilleure antenne entendue (Antennes), pour juger la couverture chez Mamie.
                JSONObject info = SimInfo.read(context);
                if (info != null && !info.optString("service").isEmpty()) {
                    sb.append(" (réseau ").append(info.optString("service"));
                    JSONArray ant = info.optJSONArray("antennes");
                    JSONObject a0 = ant == null ? null : ant.optJSONObject(0);
                    if (a0 != null) {
                        sb.append(", ").append(a0.optString("nom").isEmpty() ? a0.optString("reseau") : a0.optString("nom"))
                                .append(' ').append(a0.optString("type"));
                        if (a0.optInt("bande", -1) > 0) sb.append(" bande ").append(a0.optInt("bande"));
                        sb.append(' ').append(a0.optInt("dbm")).append(" dBm");
                    }
                    sb.append(')');
                }
            }
            android.os.BatteryManager bm =
                    (android.os.BatteryManager) context.getSystemService(Context.BATTERY_SERVICE);
            sb.append(". Batterie ").append(bm.getIntProperty(android.os.BatteryManager.BATTERY_PROPERTY_CAPACITY))
                    .append(" %").append(bm.isCharging() ? " (en charge)" : "");
            sb.append(". Version ").append(appVersion())
                    .append(", canal ").append("test".equals(prefs.getString("canal", "")) ? "test" : "normal").append('.');
        } catch (Exception e) {
            sb.append("État indisponible.");
        }
        return sb.toString();
    }

    /** Carte SIM (page « Forfaits SIM ») : sim = {iccid, operateur, reseau, signal, dataMoisMo, vuLe}, ou null. */
    private JSONObject simValue() {
        try {
            JSONObject info = SimInfo.read(context);
            JSONObject forfait = Forfait.etat(context);
            JSONObject value;
            String bloquee = Wifi.simBloquee(context);
            if (info == null && !bloquee.isEmpty()) {
                // Carte présente mais bloquée par un code : l'admin et la famille doivent le savoir
                // (T-003, 13/11 : rien ne le signalait, la fiche disait « pas de carte SIM »).
                value = new JSONObject().put("mapValue", new JSONObject().put("fields", new JSONObject()
                        .put("bloquee", Firebase.string(bloquee))
                        .put("service", Firebase.string("code " + bloquee))
                        .put("vuLe", new JSONObject().put("timestampValue", isoNow()))));
            } else if (info == null) {
                value = new JSONObject().put("nullValue", JSONObject.NULL);
            } else {
                JSONObject fields = new JSONObject()
                        .put("iccid", Firebase.string(info.optString("iccid")))
                        .put("operateur", Firebase.string(info.optString("operateur")))
                        .put("reseau", Firebase.string(info.optString("reseau")))
                        .put("signal", new JSONObject().put("integerValue", String.valueOf(info.optInt("signal", -1))))
                        .put("dataMoisMo", new JSONObject().put("integerValue", String.valueOf(info.optLong("dataMoisMo", -1))))
                        .put("numero", Firebase.string(info.optString("numero")))
                        // Réseau mobile chez Mamie (Antennes) : l'admin prévient si l'opérateur de la SIM
                        // n'a aucune antenne ou si le signal est faible.
                        .put("simReseau", Firebase.string(info.optString("simReseau")))
                        .put("service", Firebase.string(info.optString("service")))
                        .put("antennes", Antennes.enFirestore(info.optJSONArray("antennes")))
                        // Garde-fou du forfait (Forfait) : conso depuis la recharge, plafond et palier, pour que
                        // l'app famille prévienne (« forfait à 80 % », « appels sans image »).
                        .put("dataCycleMo", new JSONObject().put("integerValue", String.valueOf(forfait.optLong("consoMo", -1))))
                        .put("plafondMo", new JSONObject().put("integerValue", String.valueOf(forfait.optLong("plafondMo", 0))))
                        .put("niveau", new JSONObject().put("integerValue", String.valueOf(forfait.optInt("niveau", 0))))
                        // Mode du réveil pour l'admin : « push » (normal), « direct » (secours, 24 h au plus), « bride ».
                        .put("push", Firebase.string(SecoursPush.mode(context)))
                        .put("pushDirectMin", new JSONObject().put("integerValue", String.valueOf(SecoursPush.directMs(context) / 60_000)))
                        .put("cycleDebut", Firebase.string(forfait.optString("cycleDebut")))
                        // Depuis quand les vidéos attendent (forfait à 95 % ET carte SIM réellement utilisée), ou null :
                        // l'appli famille n'annonce « visible le … » que pour les vidéos envoyées après (07/12) ; retenue à 95 % ou
                        // quand l'enveloppe des vidéos du mois est atteinte (Forfait.videosRetenues).
                        .put("videosRetenuesDepuis", videosRetenuesDepuis())
                        // Heure de la tablette (réglée automatiquement) : un horodatage serveur ne peut pas
                        // viser un champ à l'intérieur de « sim » écrit dans la même requête.
                        .put("vuLe", new JSONObject().put("timestampValue", isoNow()));
                value = new JSONObject().put("mapValue", new JSONObject().put("fields", fields));
            }
            return value;
        } catch (Exception e) {
            Log.w(TAG, "Carte SIM", e);
            return null;
        }
    }

    /**
     * Jeton push de la tablette (Push) écrit une fois dans families/{fid}/members/{uid}/private/push
     * = { tablette: [jeton] } : le serveur (functions/reveil.js) s'en sert pour la réveiller.
     */
    private void ecrireJetonPush() {
        String fid = prefs.getString("fid", null);
        if (fid == null) return;
        String jeton = Push.jetonAEcrire(context);
        boolean controle = jeton == null && Push.controleDu(context);
        if (jeton == null && !controle) return;
        try {
            // pingDemande : le serveur (reveilPing) renvoie un { type: 'ping' } ; sans lui, pas de réveil.
            JSONObject fields = new JSONObject().put("pingDemande", new JSONObject().put("timestampValue", isoNow()));
            JSONArray mask = new JSONArray().put("pingDemande");
            if (jeton != null) {
                fields.put("tablette", new JSONObject().put("arrayValue",
                        new JSONObject().put("values", new JSONArray().put(Firebase.string(jeton)))));
                mask.put("tablette");
            }
            JSONObject write = new JSONObject()
                    .put("update", new JSONObject()
                            .put("name", Firebase.docName("families/" + fid + "/members/" + firebase.uid() + "/private/push"))
                            .put("fields", fields))
                    .put("updateMask", new JSONObject().put("fieldPaths", mask));
            // Heure de la demande prise avant l'écriture : le ping du serveur arrive parfois avant la
            // réponse de Firestore, et passait alors pour « plus ancien que la demande » (28/10).
            long demande = System.currentTimeMillis();
            firebase.commit(new JSONArray().put(write));
            if (jeton != null) {
                Push.jetonEcrit(context, jeton, demande);
                Journal.log(context, "Push : jeton écrit dans la famille, en attente du ping du serveur");
            } else {
                Push.controleDemande(context, demande);
            }
        } catch (Exception e) {
            Log.w(TAG, "Push : jeton", e);
        }
    }

    /** families/{fid}.forfaitSim = { mo, jour, jourReel | debut, visio } (admin). Absent : 1 000 Mo, repart le 1er du mois. */
    private void reglerForfait(JSONObject map) {
        try {
            JSONObject f = map == null || map.optJSONObject("mapValue") == null ? null
                    : map.getJSONObject("mapValue").optJSONObject("fields");
            long mo = Forfait.DEFAUT_MO;
            int jour = 1;
            String debut = "";
            int reception = 0, envoi = 0;
            if (f != null) {
                // visio : { reception, envoi } en kbit/s, essai de qualité sur SIM (visio-sim.bat)
                JSONObject v = f.optJSONObject("visio");
                JSONObject vf = v == null || v.optJSONObject("mapValue") == null ? null : v.getJSONObject("mapValue").optJSONObject("fields");
                if (vf != null) {
                    if (vf.has("reception")) reception = Integer.parseInt(vf.getJSONObject("reception").optString("integerValue", "0"));
                    if (vf.has("envoi")) envoi = Integer.parseInt(vf.getJSONObject("envoi").optString("integerValue", "0"));
                }
                if (f.has("mo")) mo = Long.parseLong(f.getJSONObject("mo").optString("integerValue", String.valueOf(Forfait.DEFAUT_MO)));
                if (f.has("jour")) jour = Integer.parseInt(f.getJSONObject("jour").optString("integerValue", "1"));
                // Vrai jour quand il dépasse le 28 (09/12) : « jour » reste borné à 28 pour les tablettes d'avant.
                if (f.has("jourReel")) jour = Integer.parseInt(f.getJSONObject("jourReel").optString("integerValue", String.valueOf(jour)));
                if (f.has("debut")) {
                    JSONObject d = f.getJSONObject("debut");
                    debut = d.has("timestampValue") ? d.optString("timestampValue").substring(0, 10) : d.optString("stringValue", "");
                }
            }
            // finForfait : « bloque » (internet coupé au bout du forfait) ou « reduit » (au ralenti, défaut).
            String fin = f != null && f.has("finForfait") ? f.getJSONObject("finForfait").optString("stringValue", "reduit") : "reduit";
            Forfait.regler(context, mo, jour, debut, fin);
            Forfait.reglerVisio(context, reception, envoi);
        } catch (Exception e) {
            Log.w(TAG, "Forfait de la famille", e);
        }
    }

    private static String isoNow() {
        java.text.SimpleDateFormat iso = new java.text.SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss'Z'", java.util.Locale.US);
        iso.setTimeZone(java.util.TimeZone.getTimeZone("UTC"));
        return iso.format(new java.util.Date());
    }

    private long lastJournalUpload;
    private String lastJournalSent;

    private static final long JOURNAL_MS = 6 * 3600_000;
    /** Dernière ligne du journal déjà envoyée, gardée après un redémarrage (pas de renvoi des 200 lignes). */
    private static final String JOURNAL_DERNIER = "journalDernier";

    /**
     * Journal envoyé au plus toutes les 6 h et s'il a changé (ou tout de suite pour un incident ou l'ordre « état »).
     * Seulement les lignes nouvelles depuis le dernier envoi (Tanguy, 21/11 : avant, les 200 dernières à chaque fois,
     * ≈ 25 Ko sur la carte SIM) : ajoutées à la liste « ajouts » de la fiche ; le serveur (functions/journal-tablette.js)
     * les range à la suite de « lines » et ne garde que les 300 dernières. Serveur pas encore à jour (écriture
     * refusée par les règles) : l'ancien envoi des 200 dernières lignes, comme avant.
     */
    private void uploadJournal(String fid, boolean now) {
        long t = System.currentTimeMillis();
        if (fid == null || (!now && t - lastJournalUpload < JOURNAL_MS)) return;
        String lines = Journal.tail(context, 200);
        if (!now && lines.equals(lastJournalSent)) return;
        String ajout = Journal.nouvelles(lines, prefs.getString(JOURNAL_DERNIER, null));
        if (ajout.isEmpty()) {
            lastJournalUpload = t;
            lastJournalSent = lines;
            return;
        }
        String chemin = Firebase.docName("families/" + fid + "/logs/" + firebase.uid());
        try {
            try {
                JSONObject write = new JSONObject()
                        .put("update", new JSONObject()
                                .put("name", chemin)
                                .put("fields", new JSONObject().put("version", Firebase.string(appVersion()))))
                        .put("updateMask", new JSONObject().put("fieldPaths", new JSONArray().put("version")))
                        .put("updateTransforms", new JSONArray()
                                .put(new JSONObject().put("fieldPath", "updatedAt").put("setToServerValue", "REQUEST_TIME"))
                                .put(new JSONObject().put("fieldPath", "ajouts").put("appendMissingElements",
                                        new JSONObject().put("values", new JSONArray().put(Firebase.string(ajout))))));
                firebase.commit(new JSONArray().put(write));
            } catch (Firebase.ApiException e) {
                if (e.code != 403) throw e;
                JSONObject write = new JSONObject()
                        .put("update", new JSONObject()
                                .put("name", chemin)
                                .put("fields", new JSONObject()
                                        .put("lines", Firebase.string(lines))
                                        .put("version", Firebase.string(appVersion()))))
                        .put("updateTransforms", new JSONArray().put(new JSONObject()
                                .put("fieldPath", "updatedAt").put("setToServerValue", "REQUEST_TIME")));
                firebase.commit(new JSONArray().put(write));
            }
            lastJournalUpload = t;
            lastJournalSent = lines;
            prefs.edit().putString(JOURNAL_DERNIER, Journal.derniere(lines)).apply();
        } catch (Exception e) {
            Log.w(TAG, "Envoi du journal", e);
        }
    }

    /**
     * Options de la tablette réglées par la famille (families/{fid}.options) :
     * lecture (bouton « Écouter »),
     * sos (bouton « SOS famille »), jeux { paires, mots }. Absentes : tout est désactivé.
     * Sauf lecture, meteo et rappelsAccueil (voix haute, météo et prochain rappel de l'accueil) : actifs sauf si false.
     * raccrocher : false = plus de bouton « Raccrocher » sur la tablette (families/{fid}.sansRaccrocher, réglé dans l'admin, 13/12).
     * refuser : true = bouton « Refuser » quand un appel sonne (families/{fid}.refuserAppel, 31/12).
     * dureeAffichage : minutes d'affichage d'un envoi ou d'un rappel pas vu (1 à 5, 5 sans réglage : Tanguy, 27/11).
     * diaporama : "lent" ou "rapide", vitesse des photos de l'accueil et du diaporama (absent : normal, 21/12).
     */
    private JSONObject options = new JSONObject();

    private void readOptions(JSONObject ff) {
        JSONObject out = new JSONObject();
        try {
            JSONObject v = ff.optJSONObject("options");
            JSONObject f = v == null || v.optJSONObject("mapValue") == null ? null
                    : v.optJSONObject("mapValue").optJSONObject("fields");
            if (f != null) {
                // Lecture à voix haute : activée sauf si la famille l'a enlevée (choix de Tanguy).
                out.put("lecture", !f.has("lecture") || bool(f, "lecture"));
                out.put("sos", bool(f, "sos"));
                // « Appeler le 15 » après un SOS sans réponse : affiché sauf si la famille l'a enlevé (Tanguy, 28/12).
                out.put("quinze", !f.has("quinze") || bool(f, "quinze"));
                out.put("meteo", !f.has("meteo") || bool(f, "meteo"));
                out.put("rappelsAccueil", !f.has("rappelsAccueil") || bool(f, "rappelsAccueil"));
                // Durée d'affichage d'un envoi ou d'un rappel pas encore vu, caméra allumée : 1 à 5 minutes, 3 sans réglage.
                out.put("dureeAffichage", dureeAffichage(f.optJSONObject("dureeAffichage")));
                // La radio a été retirée le 07/12 (Tanguy) : options.radio, s'il reste en base, n'est plus lu.
                // Jeux (07/12) : options.jeux = { paires, mots }, chacun allumé par la famille. Absents : aucun jeu.
                // Le solitaire a été retiré le 09/12 (Tanguy) : options.jeux.solitaire, s'il reste en base, n'est plus lu.
                JSONObject j = f.optJSONObject("jeux");
                JSONObject jf = j == null || j.optJSONObject("mapValue") == null ? null
                        : j.optJSONObject("mapValue").optJSONObject("fields");
                if (jf != null) {
                    JSONObject jeux = new JSONObject();
                    for (String nom : new String[] {"paires", "mots"}) {
                        if (bool(jf, nom)) jeux.put(nom, true);
                    }
                    if (jeux.length() > 0) out.put("jeux", jeux);
                }
                // Accueil « Proches à appeler » (14/12) : options.accueil = "visages", choisi par la famille. Absent ou
                // autre chose : l'accueil habituel (l'heure en grand).
                JSONObject acc = f.optJSONObject("accueil");
                if (acc != null && "visages".equals(acc.optString("stringValue"))) out.put("accueil", "visages");
                // Vitesse des photos (ap74, 21/12) : options.diaporama = "lent" ou "rapide", choisi par la famille. Absent ou
                // autre chose : le rythme normal. La page en tire la photo de l'accueil et le diaporama.
                JSONObject diapo = f.optJSONObject("diaporama");
                String vitesse = vitesseDiaporama(diapo == null ? null : diapo.optString("stringValue", null));
                if (vitesse != null) out.put("diaporama", vitesse);
            }
            // « Raccrocher » enlevé depuis l'admin (Tanguy, 13/12) : families/{fid}.sansRaccrocher = true, un champ à
            // part que seule l'admin écrit (la famille réécrit « options » en entier, il s'y perdrait). La page le
            // reçoit avec les options : raccrocher = false. Absent ou faux : rien ne change.
            if (bool(ff, "sansRaccrocher")) out.put("raccrocher", false);
            // « Refuser » un appel qui sonne (Tanguy, 31/12) : families/{fid}.refuserAppel = true, mis par un responsable
            // (guide « à l'aise ? » ou Réglages). Absent ou faux : seulement « Décrocher ».
            if (bool(ff, "refuserAppel")) out.put("refuser", true);
        } catch (JSONException e) {
            Log.w(TAG, "Options", e);
        }
        if (out.toString().equals(options.toString())) return;
        options = out;
        lastPostsJson = null;
        publishPosts();
    }

    /** options.diaporama : "lent" ou "rapide" gardés tels quels ; absent ou autre chose : null (rythme normal). */
    static String vitesseDiaporama(String valeur) {
        return "lent".equals(valeur) || "rapide".equals(valeur) ? valeur : null;
    }

    /** options.dureeAffichage (nombre Firestore, en minutes) ramené entre 1 et 5 ; absent ou illisible : 5. */
    static int dureeAffichage(JSONObject valeur) {
        double m = 5;
        if (valeur != null) {
            if (valeur.has("integerValue")) m = valeur.optDouble("integerValue", 5);
            else if (valeur.has("doubleValue")) m = valeur.optDouble("doubleValue", 5);
        }
        return dureeAffichageMin(m);
    }

    /** Minutes d'affichage entre 1 et 5 (arrondies) ; pas un nombre : 5. */
    static int dureeAffichageMin(double m) {
        if (Double.isNaN(m)) return 5;
        return (int) Math.max(1, Math.min(5, Math.round(m)));
    }

    private static boolean bool(JSONObject fields, String key) {
        JSONObject v = fields.optJSONObject(key);
        return v != null && v.optBoolean("booleanValue", false);
    }

    /** Volume réglé par la famille (families/{fid}.volume, 0-100) ; absent = volume actuel. */
    private void readVolume(JSONObject ff) {
        // Jamais sous 10 % : la tablette doit toujours s'entendre.
        int volume = ff.has("volume") ? (int) Math.max(10, Math.min(100, Firebase.integer(ff, "volume"))) : -1;
        if (volume != prefs.getInt("volume", -1)) prefs.edit().putInt("volume", volume).apply();
        // Voix du proche pendant les appels (visio et téléphone), absent = au plus fort.
        int appel = ff.has("volumeAppel") ? (int) Math.max(10, Math.min(100, Firebase.integer(ff, "volumeAppel"))) : 100;
        if (appel != prefs.getInt("volumeAppel", 100)) prefs.edit().putInt("volumeAppel", appel).apply();
        // Sonneries choisies dans l'app famille (Tanguy, 23/11) : lues au prochain appel ou envoi. Absent = le son d'avant.
        String sonAppel = Sons.appel(Firebase.str(ff, "sonAppel"));
        if (!sonAppel.equals(prefs.getString("sonAppel", Sons.APPEL[0]))) prefs.edit().putString("sonAppel", sonAppel).apply();
        String sonArrivee = Sons.arrivee(Firebase.str(ff, "sonArrivee"));
        if (!sonArrivee.equals(prefs.getString("sonArrivee", Sons.ARRIVEE[0]))) prefs.edit().putString("sonArrivee", sonArrivee).apply();
        // Réappliqué à chaque lecture, même inchangé : un volume baissé autrement (adb, Android) restait
        // bas alors que l'app affichait 100 % (Tanguy, 29/10).
        listener.onVolume(volume);
    }

    /**
     * Entrée dans la famille : la tablette quitte « On prépare votre tablette… » à la première photo, ou quand
     * la famille est prête (installation.etape == 'fini', d'office pour une famille préparée), même sans photo.
     * Volume de la sonnerie choisi au test du son.
     */
    private void readInstallation(JSONObject ff) {
        if (prefs.getBoolean("installEnCours", false)) {
            JSONObject in = ff.optJSONObject("installation");
            JSONObject inf = in == null || in.optJSONObject("mapValue") == null ? null
                    : in.optJSONObject("mapValue").optJSONObject("fields");
            String etape = inf == null ? "" : nz(Firebase.str(inf, "etape"));
            if ("fini".equals(etape)) finInstallation();
            else {
                if (!etape.equals(prefs.getString("installEtape", ""))) {
                    prefs.edit().putString("installEtape", etape).apply();
                    try { welcome(installScreen()); } catch (JSONException e) { Log.w(TAG, "Étape d'installation", e); }
                }
            }
        }
        int sonnerie = ff.has("volumeSonnerie") ? (int) Math.max(10, Math.min(100, Firebase.integer(ff, "volumeSonnerie"))) : 100;
        if (sonnerie != prefs.getInt("volumeSonnerie", 100)) {
            prefs.edit().putInt("volumeSonnerie", sonnerie).apply();
            listener.onVolume(prefs.getInt("volume", -1));
        }
    }

    /**
     * Famille rejointe, réglages pas encore finis : l'écran d'attente « On prépare votre tablette… »
     * (rien à scanner ni à toucher : seul Papote relie une tablette, décision de Tanguy du 12/11).
     */
    private JSONObject installScreen() throws JSONException {
        return new JSONObject().put("step", "prepare").put("etape", prefs.getString("installEtape", ""));
    }

    private void finInstallation() {
        // Le code reste connu du compte des appels (pairingFait) : s'il n'a pas encore rejoint la famille
        // (il attendait un ancien code), il peut encore le faire avec celui-ci (règles : 1 h après expiration).
        String code = prefs.getString("pairing", null);
        SharedPreferences.Editor e = prefs.edit().remove("installEnCours").remove("installPar").remove("installDepuis").remove("installEtape")
                .remove("pairing").remove("pairingExpires");
        if (code != null) e.putString("pairingFait", code);
        e.apply();
        Journal.log(context, "Installation terminée");
        lastStatusJson = null; // l'écran passe tout de suite à l'accueil
    }

    /** Heures de veille réglées par la famille ({active, de, deMin, a, aMin}) ; absent = 21h-6h30. */
    private void readVeille(JSONObject ff) {
        JSONObject v = ff.optJSONObject("veille");
        JSONObject vf = v == null || v.optJSONObject("mapValue") == null ? null
                : v.optJSONObject("mapValue").optJSONObject("fields");
        boolean before = Veille.active(context);
        int beforeFrom = Veille.from(context), beforeTo = Veille.to(context);
        if (vf == null) {
            Veille.save(context, null, 0, 0);
        } else {
            JSONObject act = vf.optJSONObject("active");
            boolean active = act == null || act.optBoolean("booleanValue", true);
            // Comme le serveur (veilleSure) : champ absent ou mal formé, valeur par défaut, champ par champ.
            int from = vf.has("de") ? Veille.lire(Firebase.integer(vf, "de"), vf.has("deMin") ? Firebase.integer(vf, "deMin") : 0) : -1;
            int to = vf.has("a") ? Veille.lire(Firebase.integer(vf, "a"), vf.has("aMin") ? Firebase.integer(vf, "aMin") : 0) : -1;
            if (from < 0) from = Veille.DEFAULT_FROM;
            if (to < 0) to = Veille.DEFAULT_TO;
            Veille.save(context, active, from, to);
        }
        if (before != Veille.active(context) || beforeFrom != Veille.from(context) || beforeTo != Veille.to(context)) {
            lastPostsJson = null; // la page doit l'apprendre tout de suite
            publishPosts();
        }
    }

    /** Heures de veille de la famille (réglage gardé sur la tablette). */
    private boolean nuit() {
        return Veille.isNight(context);
    }

    /** Temps jusqu'à la fin de la veille, pour que le premier tour du matin ne tarde pas (météo, rappels). */
    private long msAvantLeJour() {
        java.util.Calendar c = java.util.Calendar.getInstance();
        long now = c.getTimeInMillis();
        c.set(java.util.Calendar.HOUR_OF_DAY, Veille.to(context) / 60);
        c.set(java.util.Calendar.MINUTE, Veille.to(context) % 60);
        c.set(java.util.Calendar.SECOND, 30);
        c.set(java.util.Calendar.MILLISECOND, 0);
        if (c.getTimeInMillis() <= now) c.add(java.util.Calendar.DAY_OF_YEAR, 1);
        return Math.max(60_000, c.getTimeInMillis() - now);
    }

    /**
     * Un proche de la liste « Appeler » et du SOS (appels, SMS) : pas une tablette, et un membre accepté
     * (status absent ou « active », comme appels.js et les fonctions) : jamais une demande en attente (« pending »).
     */
    /** Jour de la semaine d'un rappel (0 dimanche … 6 samedi) lu dans la base, -1 si ce n'en est pas un. */
    static int jourDeRappel(String valeur) {
        try {
            int j = Integer.parseInt(valeur == null ? "" : valeur.trim());
            return j >= 0 && j <= 6 ? j : -1;
        } catch (NumberFormatException e) {
            return -1;
        }
    }

    static boolean procheActif(String role, String status) {
        return !"tablette".equals(role) && (status == null || "active".equals(status));
    }

    /** Abonnement suspendu, résilié ou absent côté serveur : Papote est en pause. */
    /** Tablette verrouillée à distance (ordre « verrouiller ») : plus d'appel entrant par la carte SIM. */
    boolean perdue() {
        return prefs.getBoolean("perdue", false);
    }

    boolean paused() {
        return "suspendu".equals(subscription) || "resilie".equals(subscription) || "aucun".equals(subscription);
    }

    // ---------- Écran Bienvenue : nom, wifi, puis appairage avec la famille ----------

    private static final long PAIRING_MS = 15 * 60_000;
    private static final String CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

    /**
     * Tablette pas encore reliée (écran « On prépare votre tablette… ») : recherche rapide pendant 10 min après
     * un geste (allumage, « Commencer », écran touché, ordre de l'admin), puis SOMMEIL (Tanguy, 20/11) : plus
     * aucune relecture ; elle n'écrit qu'un nouveau code tous les quarts d'heure (toutes les heures après 24 h
     * sans geste) et regarde 30 s si le serveur la prend. Le serveur ne fait entrer une tablette dans sa famille
     * qu'au moment où elle écrit un code (famille-preparee.js jumeler) : entre deux codes, il n'y a rien à
     * surveiller. Réveils : écran touché, réveil du serveur (push), retour d'internet.
     * Avant : 15 s sans fin (≈ 15 Mo par jour de carte SIM), puis 2 min (nuit du 19/11). En sommeil : ≈ 1 Mo
     * par jour, 0,3 Mo après 24 h.
     */
    static final long JUMELAGE_VIF_MS = 10 * 60_000;
    static final long JUMELAGE_TOUR_VIF_MS = 4_000;
    /** Le serveur prévient la tablette (push « jumelage ») : pendant la recherche rapide, la relecture n'est qu'un secours. */
    static final long JUMELAGE_SECOURS_VIF_MS = 60_000;
    /** En sommeil, juste après l'écriture d'un code : 30 s de guet, une lecture toutes les 10 s. */
    static final long JUMELAGE_GUET_MS = 30_000;
    static final long JUMELAGE_TOUR_GUET_MS = 10_000;
    /** En sommeil sans code (pas d'internet, écriture refusée) : un essai par minute (Android prévient aussi du retour d'internet). */
    static final long JUMELAGE_SANS_CODE_MS = 60_000;
    /** Un nouveau code : tous les quarts d'heure, toutes les heures après 24 h sans geste. */
    static final long JUMELAGE_SOMMEIL_LONG_APRES_MS = 24 * 3600_000L;
    static final long JUMELAGE_CODE_LENT_MS = 60 * 60_000;

    /** Dernière activité de l'installation (démarrage, écran touché, ordre reçu), horloge depuis l'allumage. */
    private volatile long jumelageVifDepuis = android.os.SystemClock.elapsedRealtime();

    static boolean jumelageEnSommeil(long depuisActiviteMs) {
        return !(depuisActiviteMs >= 0 && depuisActiviteMs < JUMELAGE_VIF_MS);
    }

    /** Durée de vie d'un code avant d'en écrire un nouveau (le serveur, lui, le dit expiré au bout de 15 min). */
    static long intervalleCode(long depuisActiviteMs) {
        return depuisActiviteMs >= JUMELAGE_SOMMEIL_LONG_APRES_MS ? JUMELAGE_CODE_LENT_MS : PAIRING_MS;
    }

    /**
     * Écart avant la prochaine lecture du jumelage.
     *   depuisActiviteMs   temps depuis le dernier geste (horloge depuis l'allumage ; négatif = incohérent, sommeil)
     *   prevenue           le serveur a déjà réveillé la tablette pour ce code (ses réveils arrivent)
     *   depuisCodeMs       âge du code affiché, ou -1 sans code
     *   avantNouveauMs     temps avant d'écrire le code suivant
     */
    static long delaiJumelage(long depuisActiviteMs, boolean prevenue, long depuisCodeMs, long avantNouveauMs) {
        if (!jumelageEnSommeil(depuisActiviteMs)) return prevenue ? JUMELAGE_SECOURS_VIF_MS : JUMELAGE_TOUR_VIF_MS;
        if (depuisCodeMs < 0) return JUMELAGE_SANS_CODE_MS;
        if (depuisCodeMs < JUMELAGE_GUET_MS && !prevenue) return JUMELAGE_TOUR_GUET_MS;
        return Math.max(1_000, avantNouveauMs + 1_000);
    }

    private long depuisJumelageVif() {
        return android.os.SystemClock.elapsedRealtime() - jumelageVifDepuis;
    }

    /** Âge du code affiché (horloge murale, comme son échéance), ou -1 sans code. */
    private long depuisCode() {
        if (prefs.getString("pairing", null) == null) return -1;
        long age = System.currentTimeMillis() - (prefs.getLong("pairingExpires", 0) - PAIRING_MS);
        return age < 0 ? 0 : age; // horloge revenue en arrière : on le croit tout neuf, pas « sans code »
    }

    /** Temps avant d'écrire le code suivant (négatif : il est dû). */
    private long avantNouveauCode() {
        long cree = prefs.getLong("pairingExpires", 0) - PAIRING_MS;
        return cree + intervalleCode(depuisJumelageVif()) - System.currentTimeMillis();
    }

    /**
     * Le serveur cherche la famille quand la tablette écrit un code : l'ancien ne dit rien de plus. Un code neuf à chaque
     * allumage et à chaque « Recommencer » (Tanguy, 29/12) ; avant, T-004 rallumée gardait son code un quart d'heure.
     */
    private volatile boolean codeNeuf = true;

    /** « Recommencer », ou écran rallumé après une recherche sans résultat. */
    void chercherEncore() {
        handler.post(() -> {
            if (!pairingActive()) return;
            codeNeuf = true;
            jumelageVif();
            poke();
        });
    }

    private void jumelageVif() {
        jumelageVifDepuis = android.os.SystemClock.elapsedRealtime();
    }

    /** Le serveur a déjà réveillé la tablette pour le code affiché : ses réveils arrivent. */
    private boolean jumelagePrevenu() {
        String code = prefs.getString("pairing", null);
        return code != null && code.equals(prefs.getString("pairingPushVu", null));
    }

    /**
     * Réveil « jumelage » du serveur (Push) : le code de la tablette a changé (famille prête, ordre de l'admin),
     * ou vient d'être créé (premier réveil, qui prouve que les réveils arrivent). Relecture tout de suite.
     */
    void jumelageReveil(String code) {
        handler.post(() -> {
            if (!pairingActive()) return;
            String mien = prefs.getString("pairing", null);
            if (mien != null && mien.equals(code)) prefs.edit().putString("pairingPushVu", mien).apply();
            poke();
        });
    }

    boolean pairingActive() {
        return prefs.getString("fid", null) == null && prefs.getString("code", null) == null;
    }

    void wifiDone() {
        handler.post(() -> {
            prefs.edit().putBoolean("wifiDone", true).apply();
            jumelageVif();
            poke();
        });
    }

    // ---------- Ville de la météo ----------

    /** Communes trouvées pour ce nom (écran Bienvenue) : [{nom, detail, lat, lon}]. */
    String searchMeteo(String query) {
        return Meteo.search(http, query).toString();
    }

    /** Communes d'un code postal (écran Météo de « Loisirs ») ; null si internet n'a pas répondu. */
    JSONArray villesDuCode(String code) {
        return Meteo.villesDuCode(http, code);
    }

    /**
     * Ville choisie par elle, écrite comme réglage de la famille (families/{fid}.meteoVille) : l'appli des proches
     * montre alors la même, et un proche peut toujours la changer. Refusé tant que la règle « la tablette écrit sa
     * ville » n'est pas en ligne : sa ville reste bonne ici, on réessaiera au prochain démarrage.
     */
    private void ecrireVilleFamille(String fid) {
        if (!Meteo.hasCity(context) || !Meteo.resteAEcrire(context)) return;
        String nom = Meteo.name(context);
        double lat = Meteo.lat(context);
        double lon = Meteo.lon(context);
        try {
            JSONObject ville = new JSONObject().put("mapValue", new JSONObject().put("fields", new JSONObject()
                    .put("nom", Firebase.string(nom))
                    .put("lat", new JSONObject().put("doubleValue", lat))
                    .put("lon", new JSONObject().put("doubleValue", lon))));
            firebase.commit(new JSONArray().put(new JSONObject()
                    .put("update", new JSONObject()
                            .put("name", Firebase.docName("families/" + fid))
                            .put("fields", new JSONObject().put("meteoVille", ville)))
                    .put("updateMask", new JSONObject().put("fieldPaths", new JSONArray().put("meteoVille")))
                    .put("currentDocument", new JSONObject().put("exists", true))));
            Meteo.familleVue(context, Meteo.signature(nom, lat, lon));
        } catch (Exception e) {
            Log.w(TAG, "Ville de la météo pour la famille", e);
        }
    }

    /** Ville choisie sur la tablette ; null = étape passée (pas de météo tant que la famille n'en choisit pas). */
    void setMeteo(String name, double lat, double lon) {
        handler.post(() -> {
            if (name == null) Meteo.skip(context);
            else if (Meteo.save(context, name, lat, lon)) {
                lastWeather = 0;
                refreshWeather();
                String fid = prefs.getString("fid", null);
                if (fid != null) {
                    reportMeteo(fid);
                    Meteo.aEcrire(context);
                    ecrireVilleFamille(fid);
                }
            }
            poke();
        });
    }

    /** Ville donnée par le script d'installation (-Ville) : la première commune trouvée, dès qu'internet est là. */
    private void resolvePendingCity() {
        String name = prefs.getString("meteoAChercher", null);
        if (name == null) return;
        JSONArray found = Meteo.search(http, name);
        JSONObject first = found.optJSONObject(0);
        if (first == null) return; // pas d'internet ou nom inconnu : on réessaiera
        prefs.edit().remove("meteoAChercher").apply();
        Meteo.save(context, first.optString("nom"), first.optDouble("lat"), first.optDouble("lon"));
        lastWeather = 0;
    }

    /**
     * Ville en cours écrite sur la fiche de la tablette (members/{uid}.meteoVille), pour que l'appli
     * famille l'affiche. Écrit à part : refusé sans gravité si les règles ne l'acceptent pas encore.
     */
    private void reportMeteo(String fid) {
        if (!Meteo.hasCity(context)) return;
        try {
            JSONObject ville = new JSONObject().put("mapValue", new JSONObject().put("fields", new JSONObject()
                    .put("nom", Firebase.string(Meteo.name(context)))
                    .put("lat", new JSONObject().put("doubleValue", Meteo.lat(context)))
                    .put("lon", new JSONObject().put("doubleValue", Meteo.lon(context)))));
            JSONObject write = new JSONObject()
                    .put("update", new JSONObject()
                            .put("name", Firebase.docName("families/" + fid + "/members/" + firebase.uid()))
                            .put("fields", new JSONObject().put("meteoVille", ville)))
                    .put("updateMask", new JSONObject().put("fieldPaths", new JSONArray().put("meteoVille")))
                    .put("currentDocument", new JSONObject().put("exists", true));
            firebase.commit(new JSONArray().put(write));
        } catch (Exception e) {
            Log.w(TAG, "Ville de la météo sur la fiche", e);
        }
    }

    /**
     * Code de jumelage gardé pour toujours (pairingFait) : le compte des appels s'en sert pour entrer
     * dans la famille, même longtemps après (règles du 26/10). Perdu (installation interrompue, comme
     * T-003 le 26/10 : plus d'appels) : on le relit sur la fiche de la tablette, une fois par démarrage.
     */
    private boolean jumelageVerifie;
    private void recupererJumelage(String fid) {
        if (jumelageVerifie || pairingCode() != null) return;
        jumelageVerifie = true;
        try {
            JSONObject doc = firebase.get("families/" + fid + "/members/" + firebase.uid(), "pairing");
            JSONObject f = doc == null ? null : doc.optJSONObject("fields");
            String code = f == null ? null : Firebase.str(f, "pairing");
            if (code != null && !code.isEmpty()) {
                prefs.edit().putString("pairingFait", code).apply();
                Journal.log(context, "Code de jumelage retrouvé pour le compte des appels");
            }
        } catch (Exception e) {
            jumelageVerifie = false;
            Log.w(TAG, "Code de jumelage", e);
        }
    }

    /** Code écrit comme partout ailleurs : avec un tiret après 4 caractères (K7PM-2Q). */
    static String codeLisible(String code) {
        if (code == null || code.length() <= 4 || code.indexOf('-') >= 0) return code;
        return code.substring(0, 4) + "-" + code.substring(4);
    }

    String pairingCode() {
        String code = prefs.getString("pairing", null);
        return code != null ? code : prefs.getString("pairingFait", null);
    }

    private void welcome(JSONObject s) {
        try {
            s.put("state", "welcome");
            String json = s.toString();
            if (json.equals(lastStatusJson)) return;
            lastStatusJson = json;
            listener.onStatus(s);
        } catch (JSONException ignored) { }
    }

    /**
     * Remise à l'état usine. Depuis Android 14, wipeData(0) est refusé à l'appli propriétaire de l'appareil
     * (« User 0 is a system user and cannot be removed ») : il faut wipeDevice(0). wipeData(0) reste en dessous.
     */
    @SuppressWarnings("deprecation")
    static void effacerTablette(android.app.admin.DevicePolicyManager dpm) {
        if (android.os.Build.VERSION.SDK_INT >= 34) dpm.wipeDevice(0);
        else dpm.wipeData(0);
    }

    /** N° de série Android (le même que « adb shell getprop ro.serialno »), ou null s'il est illisible. */
    @SuppressWarnings({"deprecation", "MissingPermission"})
    static String serialNumber() {
        String s = null;
        try {
            s = android.os.Build.getSerial(); // permis à l'appli propriétaire de l'appareil
        } catch (Exception e) {
            Log.w(TAG, "N° de série", e);
        }
        if (s == null || s.isEmpty() || android.os.Build.UNKNOWN.equals(s)) s = android.os.Build.SERIAL;
        return s == null || s.isEmpty() || android.os.Build.UNKNOWN.equals(s) ? null : s;
    }

    /**
     * Écrans de la tablette avant la famille : Bienvenue, Internet (sauté avec une carte SIM), puis l'écran
     * d'attente « On prépare votre tablette… / La tablette retrouve sa famille ». Seul Papote relie une tablette
     * (décision de Tanguy du 12/11, le serveur refuse tout scan d'un client) : le code de jumelage reste interne,
     * le serveur le reconnaît (n° de série, famille préparée) et le confirme lui-même. Rien à scanner, rien à lire
     * à voix haute.
     *   waiting    code écrit sur le serveur, renouvelé toutes les 15 min tant qu'il n'est pas confirmé
     *   confirmed  la famille est prête : la tablette y entre sans rien demander
     *   autre      (reserved, claimed : plus jamais écrits par le serveur) même écran d'attente
     */
    private void pairingStep() throws IOException, JSONException {
        // Plus d'écran « Bienvenue / Commencer » (Tanguy, 09/12) : chez le client, rien à toucher jusqu'à l'accueil.
        if (!prefs.getBoolean("wifiDone", false)) { welcome(new JSONObject().put("step", "wifi")); return; }
        String name = prefs.getString("tabletName", "Tablette");
        firebase.token();
        firebase.ensureCallsAccount();
        String code = prefs.getString("pairing", null);
        JSONObject f = null;
        if (code != null) {
            JSONObject doc = firebase.get("pairings/" + code);
            f = doc == null ? null : doc.optJSONObject("fields");
            ordreSim(code, f);
        }
        String state = f == null ? "gone" : Firebase.str(f, "status");
        // Un code que personne n'a pris expire ; un code réservé, jamais.
        // En sommeil après 24 h sans geste, un code par heure seulement (intervalleCode).
        if ("waiting".equals(state) && (codeNeuf || avantNouveauCode() < 0)) state = "gone";
        if ("waiting".equals(state) || "reserved".equals(state) || "claimed".equals(state)) {
            welcome(new JSONObject().put("step", "pair").put("code", code));
        } else if ("confirmed".equals(state) && Firebase.str(f, "fid") != null) {
            String famille = nz(Firebase.str(f, "familyName"));
            JSONObject ici = f.optJSONObject("chezPapote");
            boolean chez = ici != null && ici.optBoolean("booleanValue", false);
            if (!joinFamily(code, Firebase.str(f, "fid"), famille.isEmpty() ? name : famille)) {
                // Jumelage confirmé pendant que la tablette s'éteignait (coupure juste après la confirmation),
                // rallumée plus de 24 h après : les règles refusent pour toujours d'entrer avec ce code. Sans
                // ceci, elle restait sur « On prépare votre tablette… » et réessayait toutes les 15 s sans fin.
                // Un nouveau code est écrit : le serveur la remet dans la famille de sa commande (jumeler).
                if (entreeExpiree(dernierRefusEntree, Firebase.timestamp(f, "expiresAt"), Horloge.maintenantServeur())) {
                    Journal.log(context, "Jumelage confirmé trop ancien (entrée refusée) : nouveau code");
                    prefs.edit().remove("pairing").remove("pairingExpires").apply();
                    jumelageVif();
                }
            } else {
                MainActivity.finirRepos(); // écran éteint faute de famille : il se rallume
                // Entrée pendant la préparation du colis : « Bonjour » attend l'allumage chez le client.
                if (chez) {
                    entrerChezPapote("preparation");
                    if (!famille.isEmpty()) familyName = famille;
                    prefs.edit().putString("pairingFait", code).remove("pairing").remove("pairingExpires").apply();
                    Journal.log(context, "Tablette reliée à « " + famille + " », chez Papote");
                    status("ok", null);
                    poke();
                    return;
                }
                long reservedAt = Firebase.timestamp(f, "reservedAt");
                prefs.edit().putBoolean("installEnCours", true)
                        .putString("installPar", nz(Firebase.str(f, "claimedName")))
                        .putLong("installDepuis", reservedAt > 0 ? reservedAt : System.currentTimeMillis())
                        // « Bonjour Emma » : dit une fois, à l'arrivée sur l'accueil (bienvenue.js).
                        .putBoolean("bonjourADire", true)
                        // Entrée directe, sans passer par « chez Papote » : la même arrivée propre.
                        .putLong(ChezPapote.ARRIVEE, heureSigne() > 0 ? heureSigne() : System.currentTimeMillis()).apply();
                Journal.log(context, "Tablette reliée à « " + famille + " »");
                welcome(installScreen());
                poke();
            }
        } else {
            // Annulé, refusé, expiré ou disparu : un nouveau code tout de suite.
            prefs.edit().remove("pairing").remove("pairingExpires").apply();
            // Jamais de code avant d'avoir lu config/base : il doit être créé dans la bonne base.
            if (lastDatabaseCheck == 0) checkDatabase();
            code = lastDatabaseCheck == 0 ? null : newPairing(name);
            if (code != null) codeNeuf = false;
            // Pas de code (pas encore d'internet) : le même écran d'attente, qui le dit sans alarmer.
            if (code == null) welcome(new JSONObject().put("step", "pair").put("sansInternet", true));
            else welcome(new JSONObject().put("step", "pair").put("code", code));
        }
    }

    /**
     * « Retour » sur les écrans d'installation : du code au wifi, du wifi à Bienvenue (demande de Tanguy :
     * pouvoir revenir en arrière sans stress). Pas pendant qu'un proche installe (code réservé).
     */
    void welcomeBack(boolean toStart) {
        handler.post(() -> {
            // toStart : wifi sauté (carte SIM), le code revient directement à Bienvenue.
            if (toStart) prefs.edit().remove("wifiDone").remove("bienvenueVue").apply();
            else if (prefs.getBoolean("wifiDone", false)) prefs.edit().remove("wifiDone").apply();
            else prefs.edit().remove("bienvenueVue").apply();
            jumelageVif();
            poke();
        });
    }

    // ---------- Chez Papote (ChezPapote.java) ----------

    private boolean chezPapote() {
        return prefs.getString(ChezPapote.MOTIF, null) != null;
    }

    private int numeroDemarrage() {
        try {
            return android.provider.Settings.Global.getInt(context.getContentResolver(), android.provider.Settings.Global.BOOT_COUNT, -1);
        } catch (Exception e) {
            return -1;
        }
    }

    private String ecranChezPapote() {
        return ChezPapote.ecran(prefs.getString(ChezPapote.MOTIF, null), prefs.getInt(ChezPapote.DEMARRAGE, -2), numeroDemarrage());
    }

    private void entrerChezPapote(String motif) {
        prefs.edit().putString(ChezPapote.MOTIF, motif).putInt(ChezPapote.DEMARRAGE, numeroDemarrage())
                .remove(ChezPapote.ETEINTE).remove(ChezPapote.BONJOUR).remove(ChezPapote.ARRIVEE).remove("bonjourADire")
                .putStringSet(ChezPapote.WIFI_MAISON, "reparation".equals(motif) ? wifi().maison() : new HashSet<>()).apply();
        lastStatusJson = null;
        lastPostsJson = null;
    }

    private void oublierChezPapote() {
        prefs.edit().remove(ChezPapote.MOTIF).remove(ChezPapote.DEMARRAGE).remove(ChezPapote.ETEINTE)
                .remove(ChezPapote.BONJOUR).remove(ChezPapote.ARRIVEE).remove(ChezPapote.WIFI_MAISON).apply();
    }

    /** Papote démarre : si la tablette a été rallumée depuis l'atelier, « Bonjour » tout de suite, même sans internet. */
    private void demarrerChezPapote() {
        String ecran = ecranChezPapote();
        if (ecran == null) return;
        if ("voyage".equals(ecran) && !prefs.getBoolean(ChezPapote.BONJOUR, false)) prefs.edit().putBoolean("bonjourADire", true).apply();
        status("ok", null);
    }

    /** Le statut lu sur la famille : elle y entre (réparation), ou le serveur vient de voir son premier allumage. */
    private void lireChezPapote(JSONObject ff) {
        String code = prefs.getString("pairingFait", prefs.getString("pairing", null));
        String motif = ChezPapote.motif(ff, code, firebase.uid());
        if (motif != null) {
            if (!chezPapote()) {
                entrerChezPapote(motif);
                Journal.log(context, "Chez Papote (" + motif + ") : rien ne sonne et rien ne s'affiche");
                listener.onRecharger(); // photos et rappels déjà à l'écran : partis
            } else if (!motif.equals(prefs.getString(ChezPapote.MOTIF, null))) {
                prefs.edit().putString(ChezPapote.MOTIF, motif).apply();
            }
            return;
        }
        if (!chezPapote()) return;
        boolean dit = prefs.getBoolean(ChezPapote.BONJOUR, false);
        long maintenant = heureSigne() > 0 ? heureSigne() : System.currentTimeMillis();
        oublierChezPapote();
        // Même arrivée propre au retour d'une réparation (Tanguy, 29/12 ; avant : derniers envois en grand).
        prefs.edit().putLong(ChezPapote.ARRIVEE, maintenant).putBoolean("bonjourADire", !dit).apply();
        envoisDAvant(maintenant);
        lastPostsJson = null;
        lastStatusJson = null;
        lastRemindersJson = null;
        lastReminders = 0;
        lastRev = Long.MIN_VALUE; // tout relu dans ce même tour
        Journal.log(context, "Arrivée chez sa famille");
    }

    /** Chez Papote, aucun rappel ne sonne ni ne s'affiche. */
    private void rappelsPourLaPage(JSONObject payload) {
        if (!chezPapote()) listener.onReminders(payload);
    }

    /** members/{uid}.colis : dernier démarrage et dernier « Éteindre pour le colis », pour que le serveur voie l'arrivée. */
    private JSONObject colisValue() throws JSONException {
        if (!chezPapote()) return null;
        long maintenant = heureSigne() > 0 ? heureSigne() : System.currentTimeMillis();
        long demarre = ChezPapote.demarreLe(maintenant, android.os.SystemClock.elapsedRealtime());
        JSONObject f = new JSONObject();
        if (demarre > 0) f.put("demarreLe", horodatage(demarre));
        long eteinte = prefs.getLong(ChezPapote.ETEINTE, 0);
        if (eteinte > 0) f.put("eteinteLe", horodatage(eteinte));
        return new JSONObject().put("mapValue", new JSONObject().put("fields", f));
    }

    /** La tablette vient d'entrer dans sa famille et n'a pas encore dit « Bonjour ». */
    boolean bonjourADire() {
        return prefs.getBoolean("bonjourADire", false) && prefs.getString("fid", null) != null;
    }

    /** « Bonjour » vu jusqu'au bout : plus jamais redit (jusqu'à une prochaine entrée dans une famille). */
    void bonjourDit() {
        prefs.edit().remove("bonjourADire").putBoolean(ChezPapote.BONJOUR, true).apply();
        handler.post(() -> {
            long avant = prefs.getLong(ChezPapote.ARRIVEE, 0);
            long apres = ChezPapote.arriveeApresBonjour(avant, heureSigne() > 0 ? heureSigne() : System.currentTimeMillis());
            if (apres == avant) return;
            prefs.edit().putLong(ChezPapote.ARRIVEE, apres).apply();
            envoisDAvant(apres);
            publishPosts();
        });
    }

    /** Photos et vidéos d'avant l'arrivée : dans le diaporama, jamais en grand. */
    private void envoisDAvant(long arrivee) {
        for (Post p : posts.values()) if (p.seenAt == 0 && ChezPapote.auDiaporama(p.type, p.createdAt, arrivee)) p.diaporama = true;
    }

    /** Ancien bouton « Commencer » (retiré le 09/12), gardé pour une page d'avant la mise à jour. */
    void welcomeSeen() {
        handler.post(() -> {
            prefs.edit().putBoolean("bienvenueVue", true).apply();
            jumelageVif();
            poke();
        });
    }

    // ---------- « Installer la carte SIM » (admin, préparation de l'envoi, 13/11) ----------
    // Le serveur pose pairings/{code}.ordre = {id, type: simTest | simPin} ; la tablette, qui relit son
    // pairing dès que le serveur la réveille (push « jumelage ») ou, sans réveil, toutes les 4 s, l'exécute une fois par id et répond dans pairings/{code}.simTest.

    private void ordreSim(String code, JSONObject f) {
        try {
            JSONObject o = f == null ? null : f.optJSONObject("ordre");
            JSONObject of = o == null || o.optJSONObject("mapValue") == null ? null : o.getJSONObject("mapValue").optJSONObject("fields");
            String id = of == null ? null : Firebase.str(of, "id");
            String type = of == null ? null : Firebase.str(of, "type");
            // Facultatif : un SMS et un appel d'essai vers le numéro saisi dans l'admin (Gestion, 17/11).
            JSONObject appel = null;
            JSONObject av = of == null ? null : of.optJSONObject("appel");
            JSONObject af = av == null || av.optJSONObject("mapValue") == null ? null : av.getJSONObject("mapValue").optJSONObject("fields");
            if (af != null && Firebase.str(af, "numero") != null) {
                long sec = af.has("secondes") ? Firebase.integer(af, "secondes") : 20;
                appel = new JSONObject().put("numero", Firebase.str(af, "numero"))
                        .put("secondes", Math.max(5, Math.min(60, sec))).put("texte", nz(Firebase.str(af, "texte")));
            }
            if (id == null || id.isEmpty() || id.equals(prefs.getString("simOrdreFait", ""))) return;
            prefs.edit().putString("simOrdreFait", id).apply();
            jumelageVif(); // quelqu'un prépare la tablette depuis l'admin : réponses rapides
            MainActivity.finirRepos();
            Journal.log(context, "Installer la carte SIM : ordre " + type + " (" + id + ")");
            if ("simPin".equals(type)) {
                prefs.edit().putString("simPinOrdre", id).putString("simPinCode", code)
                        .putString("simPinAppel", appel == null ? null : appel.toString())
                        .putLong("simPinDepuis", System.currentTimeMillis()).apply();
                listener.onSimPin();
            } else if ("simTest".equals(type)) {
                ecrireSimTest(code, id, appel);
            }
        } catch (Exception e) {
            Log.w(TAG, "Ordre carte SIM", e);
        }
    }

    /** Retour de l'écran du code PIN (Papote de nouveau devant, ou 10 min passées) : essai de la carte. */
    void apresSimPin() {
        handler.post(() -> {
            String id = prefs.getString("simPinOrdre", null);
            String code = prefs.getString("simPinCode", null);
            if (id == null || code == null) return;
            JSONObject appel = null;
            try { String a = prefs.getString("simPinAppel", null); if (a != null) appel = new JSONObject(a); } catch (JSONException ignored) { }
            prefs.edit().remove("simPinOrdre").remove("simPinCode").remove("simPinDepuis").remove("simPinAppel").apply();
            ecrireSimTest(code, id + "-apres-pin", appel);
        });
    }

    private void ecrireSimTest(String code, String id, JSONObject appel) {
        try {
            SimTest.Resultat r = SimTest.mesurer(context);
            // Carte bonne et données qui passent : SMS puis appel d'essai, résultat écrit une seule fois à la fin.
            SimTest.Sms sms = null;
            SimTest.Appel ap = null;
            if (appel != null && "ok".equals(r.etat)) {
                sms = SimTest.envoyerSms(context, appel.optString("numero"), appel.optString("texte"));
                ap = SimTest.appeler(context, appel.optString("numero"), appel.optLong("secondes", 20));
            }
            JSONObject nul = new JSONObject().put("nullValue", JSONObject.NULL);
            JSONObject donnees = new JSONObject().put("mapValue", new JSONObject().put("fields", new JSONObject()
                    .put("ok", new JSONObject().put("booleanValue", r.donneesOk))
                    .put("ms", new JSONObject().put("integerValue", String.valueOf(r.donneesMs)))));
            JSONObject fields = new JSONObject()
                    .put("id", Firebase.string(id))
                    .put("iccid", r.iccid == null || r.iccid.isEmpty() ? nul : Firebase.string(r.iccid))
                    .put("mcc", Firebase.string(r.mcc == null ? "" : r.mcc))
                    .put("mnc", Firebase.string(r.mnc == null ? "" : r.mnc))
                    .put("operateur", r.operateur == null || r.operateur.isEmpty() ? nul : Firebase.string(r.operateur))
                    .put("etat", Firebase.string(r.etat))
                    .put("inscrite", new JSONObject().put("booleanValue", r.inscrite))
                    .put("itinerance", new JSONObject().put("booleanValue", r.itinerance))
                    .put("donnees", donnees);
            if (sms != null) {
                fields.put("sms", new JSONObject().put("mapValue", new JSONObject().put("fields", new JSONObject()
                        .put("ok", new JSONObject().put("booleanValue", sms.ok))
                        .put("code", new JSONObject().put("integerValue", String.valueOf(sms.code)))
                        .put("ms", new JSONObject().put("integerValue", String.valueOf(sms.ms))))));
            }
            if (ap != null) {
                JSONObject af = new JSONObject()
                        .put("ok", new JSONObject().put("booleanValue", ap.ok))
                        .put("secondes", new JSONObject().put("integerValue", String.valueOf(ap.secondes)));
                if (ap.raison != null) af.put("raison", Firebase.string(ap.raison));
                fields.put("appel", new JSONObject().put("mapValue", new JSONObject().put("fields", af)));
            }
            JSONObject write = new JSONObject()
                    .put("update", new JSONObject()
                            .put("name", Firebase.docName("pairings/" + code))
                            .put("fields", new JSONObject().put("simTest", new JSONObject().put("mapValue",
                                    new JSONObject().put("fields", fields)))))
                    .put("updateMask", new JSONObject().put("fieldPaths", new JSONArray().put("simTest")))
                    // « le » : heure du serveur (règle : simTest.le == request.time).
                    .put("updateTransforms", new JSONArray().put(new JSONObject()
                            .put("fieldPath", "simTest.le").put("setToServerValue", "REQUEST_TIME")))
                    .put("currentDocument", new JSONObject().put("exists", true));
            firebase.commit(new JSONArray().put(write));
            Journal.log(context, "Installer la carte SIM : essai " + r.etat + " (" + id + ")");
            // Carte inscrite au réseau français : le répondeur de la ligne est coupé (##002#, Tanguy 19/11), après le
            // résultat du test (l'admin n'attend pas) et après l'appel d'essai (rien pendant un appel).
            if (r.inscrite && !r.itinerance && "208".equals(r.mcc)) ecrireRepondeur(code, Repondeur.couper(context));
        } catch (Exception e) {
            Log.w(TAG, "Essai de la carte SIM", e);
            Journal.log(context, "Installer la carte SIM : essai pas envoyé (" + e.getMessage() + ")");
        }
    }

    /**
     * Le répondeur, écrit à part (simTest.repondeur) : des règles pas encore à jour refusent seulement cette
     * écriture, jamais le résultat du test de la carte écrit juste avant.
     */
    private void ecrireRepondeur(String code, Repondeur.Resultat rep) {
        try {
            JSONObject rf = new JSONObject()
                    .put("ok", new JSONObject().put("booleanValue", rep.ok))
                    .put("essais", new JSONObject().put("integerValue", String.valueOf(rep.essais)));
            if (rep.raison != null) rf.put("raison", Firebase.string(rep.raison));
            JSONObject write = new JSONObject()
                    .put("update", new JSONObject()
                            .put("name", Firebase.docName("pairings/" + code))
                            .put("fields", new JSONObject().put("simTest", new JSONObject().put("mapValue",
                                    new JSONObject().put("fields", new JSONObject().put("repondeur",
                                            new JSONObject().put("mapValue", new JSONObject().put("fields", rf))))))))
                    .put("updateMask", new JSONObject().put("fieldPaths", new JSONArray().put("simTest.repondeur")))
                    .put("updateTransforms", new JSONArray().put(new JSONObject()
                            .put("fieldPath", "simTest.le").put("setToServerValue", "REQUEST_TIME")))
                    .put("currentDocument", new JSONObject().put("exists", true));
            firebase.commit(new JSONArray().put(write));
        } catch (Exception e) {
            Log.w(TAG, "Répondeur de la carte SIM", e);
            Journal.log(context, "Installer la carte SIM : état du répondeur pas envoyé (" + e.getMessage() + ")");
        }
    }

    private static JSONObject ecritureJumelage(String code, JSONObject fields) throws JSONException {
        return new JSONObject()
                .put("update", new JSONObject()
                        .put("name", Firebase.docName("pairings/" + code))
                        .put("fields", fields))
                .put("updateTransforms", new JSONArray().put(new JSONObject()
                        .put("fieldPath", "createdAt").put("setToServerValue", "REQUEST_TIME")))
                .put("currentDocument", new JSONObject().put("exists", false));
    }

    private String newPairing(String name) {
        java.security.SecureRandom rnd = new java.security.SecureRandom();
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < 8; i++) sb.append(CODE_ALPHABET.charAt(rnd.nextInt(CODE_ALPHABET.length())));
        String code = sb.toString();
        long expires = System.currentTimeMillis() + PAIRING_MS;
        try {
            java.text.SimpleDateFormat iso = new java.text.SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss'Z'", java.util.Locale.US);
            iso.setTimeZone(java.util.TimeZone.getTimeZone("UTC"));
            JSONObject fields = new JSONObject()
                    .put("tabletUid", Firebase.string(firebase.uid()))
                    .put("name", Firebase.string(name))
                    .put("status", Firebase.string("waiting"))
                    .put("expiresAt", new JSONObject().put("timestampValue", iso.format(new java.util.Date(expiresServeur(expires)))));
            if (firebase.callsUid() != null) fields.put("callsUid", Firebase.string(firebase.callsUid()));
            // N° de série : le serveur reconnaît la tablette préparée et relie sa commande à la famille.
            String serie = serialNumber();
            if (serie != null) fields.put("serie", Firebase.string(serie));
            // Jeton de réveil : le serveur prévient la tablette quand son code change, au lieu qu'elle le relise
            // sans arrêt. Règles pas encore à jour (champ refusé) : le même code sans le jeton, comme avant.
            String jeton = prefs.getBoolean("pairingPushRefuse", false) ? null : Push.jeton(context);
            if (jeton != null) fields.put("push", Firebase.string(jeton));
            // Numéro de version (24/12) : « Relier à la famille » refuse une tablette qui ne connaît pas « chez Papote ».
            // Règles pas encore à jour (champ refusé) : le même code sans lui.
            long version = Push.versionInstallee(context);
            if (version > 0) fields.put("version", new JSONObject().put("integerValue", String.valueOf(version)));
            try {
                try {
                    firebase.commit(new JSONArray().put(ecritureJumelage(code, fields)));
                } catch (Firebase.ApiException e) {
                    if (version <= 0 || e.code != 403) throw e;
                    fields.remove("version");
                    firebase.commit(new JSONArray().put(ecritureJumelage(code, fields)));
                }
            } catch (Firebase.ApiException e) {
                if (jeton == null || e.code != 403) throw e;
                fields.remove("push");
                firebase.commit(new JSONArray().put(ecritureJumelage(code, fields)));
                // Réussi sans le jeton : c'est bien lui que les règles refusent. On ne réessaie qu'au prochain démarrage.
                prefs.edit().putBoolean("pairingPushRefuse", true).apply();
                Journal.log(context, "Jumelage : le serveur ne connaît pas encore le réveil, relecture comme avant");
            }
            prefs.edit().putString("pairing", code).putLong("pairingExpires", expires).apply();
            return code;
        } catch (Exception e) {
            Log.w(TAG, "Code d'appairage", e);
            return null;
        }
    }

    /**
     * expiresAt écrit sur le serveur : compté depuis l'heure du serveur quand elle est connue. Une tablette dont
     * l'horloge avance (batterie vide, date d'usine) écrivait une échéance que les règles refusent (« au plus 20 min
     * après l'heure du serveur ») : pas de code, « La tablette attend internet » jusqu'à ce qu'Android remette l'heure.
     */
    private static long expiresServeur(long expiresTablette) {
        long serveur = Horloge.maintenantServeur();
        return serveur > 0 ? serveur + PAIRING_MS : expiresTablette;
    }

    /** Code HTTP du dernier refus de joinFamily (0 : pas de refus du serveur). */
    private int dernierRefusEntree;

    /**
     * Les règles (firestore.rules, members) n'acceptent l'entrée avec un code confirmé que jusqu'à 24 h après son
     * expiresAt. Vrai seulement si le serveur a refusé (403) ET que l'heure d'un serveur (pas celle de la tablette)
     * dépasse ce délai : un refus d'une autre cause (App Check, règles en panne) ne jette jamais le code.
     */
    static boolean entreeExpiree(int refus, long expiresAt, long heureServeurMs) {
        return refus == 403 && expiresAt > 0 && heureServeurMs > 0 && heureServeurMs > expiresAt + 24 * 3600_000L;
    }

    /** La tablette entre dans la famille (sa fiche membre, avec le code de jumelage comme preuve). */
    private boolean joinFamily(String code, String fid, String memberName) {
        try {
            JSONObject fields = new JSONObject()
                    .put("name", Firebase.string(memberName))
                    .put("role", Firebase.string("tablette"))
                    .put("pairing", Firebase.string(code))
                    .put("canCall", new JSONObject().put("booleanValue", true));
            JSONObject member = new JSONObject()
                    .put("update", new JSONObject()
                            .put("name", Firebase.docName("families/" + fid + "/members/" + firebase.uid()))
                            .put("fields", fields))
                    .put("updateTransforms", new JSONArray().put(new JSONObject()
                            .put("fieldPath", "joinedAt").put("setToServerValue", "REQUEST_TIME")))
                    .put("currentDocument", new JSONObject().put("exists", false));
            dernierRefusEntree = 0;
            firebase.commit(new JSONArray().put(member));
            prefs.edit().putString("fid", fid).apply();
            return true;
        } catch (Firebase.ApiException e) {
            dernierRefusEntree = e.code;
            // Fiche déjà écrite (réponse perdue la fois d'avant) : la tablette est bien dans la famille.
            if (e.code == 409) {
                prefs.edit().putString("fid", fid).apply();
                return true;
            }
            Log.w(TAG, "Entrée dans la famille", e);
            return false;
        } catch (Exception e) {
            Log.w(TAG, "Entrée dans la famille", e);
            return false;
        }
    }

    private String lastState = "";

    /**
     * Pendant « On prépare votre tablette… » (famille rejointe, réglages en cours), l'écran d'attente reste, que le
     * tour ait réussi ou qu'il ait raté faute de réseau : avant, une lecture ratée montrait un accueil vide, et
     * l'état « hors ligne » restait retenu après le retour du réseau (un tour par minute pour rien, nuit du 02/12).
     */
    static boolean ecranInstallationGarde(String state, boolean installEnCours) {
        return installEnCours && ("ok".equals(state) || "offline".equals(state));
    }

    private void status(String state, String message) {
        if (!state.equals(lastState)) {
            Journal.log(context, "Synchronisation : " + state + (message == null ? "" : " (" + message + ")"));
            lastState = state;
        }
        String ecran = ecranChezPapote();
        if (ecran != null && ("ok".equals(state) || "offline".equals(state))) {
            try {
                welcome(new JSONObject().put("step", ecran).put("nom", nz(familyName)).put("ref", prefs.getString("refStock", ""))
                        .put("motif", nz(prefs.getString(ChezPapote.MOTIF, null))).put("sansInternet", "voyage".equals(ecran) && "offline".equals(state)));
            } catch (JSONException ignored) { }
            return;
        }
        if (ecranInstallationGarde(state, prefs.getBoolean("installEnCours", false))) {
            // Famille rejointe, mais le proche finit les réglages : on garde « On prépare… ».
            try {
                welcome(installScreen());
            } catch (JSONException ignored) { }
            return;
        }
        try {
            JSONObject s = new JSONObject().put("state", state);
            if (message != null) s.put("message", message);
            String json = s.toString();
            if (json.equals(lastStatusJson)) return;
            lastStatusJson = json;
            listener.onStatus(s);
        } catch (JSONException ignored) { }
    }
}
