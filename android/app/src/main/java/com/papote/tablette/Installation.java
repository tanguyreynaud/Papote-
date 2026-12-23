package com.papote.tablette;

import android.Manifest;
import android.app.Activity;
import android.app.admin.DevicePolicyManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.os.Build;
import android.os.Bundle;
import android.os.PersistableBundle;
import android.provider.Settings;
import android.telephony.TelephonyManager;
import android.util.DisplayMetrics;
import android.util.Log;

import org.json.JSONObject;

/**
 * Installation d'une tablette par QR code (Tanguy, 05/11) : sur une tablette neuve, 6 touchers sur l'écran
 * d'accueil, on scanne le QR de l'admin, Android télécharge Papote et en fait le propriétaire de l'appareil.
 * Remplace adb (installer-tablette.ps1) pour la préparation.
 *   GET_PROVISIONING_MODE   → appareil entièrement géré (ModeInstallation) ;
 *   ADMIN_POLICY_COMPLIANCE → ce que faisait le script : droits, réglages, applis inutiles (Conformite) ;
 *   puis, dès qu'internet est là, la tablette s'inscrit (callable inscrireTablette, jeton du QR à usage unique).
 * Le QR (admin) : PROVISIONING_ADMIN_EXTRAS_BUNDLE { papote_jeton, papote_canal }.
 */
final class Installation {
    private static final String TAG = "Papote";
    private static final String URL_INSCRIPTION = "https://europe-west1-papote-famille.cloudfunctions.net/inscrireTablette";

    // Mêmes applis que installation/economie-donnees.ps1 (absentes sur une autre tablette : ignorées).
    private static final String[] INUTILES = {
            "com.android.vending", "com.google.android.youtube", "com.google.android.apps.youtube.music",
            "com.google.android.keep", "com.google.android.apps.translate", "com.google.android.apps.fitness",
            "com.google.android.apps.adm", "com.google.android.apps.restore", "com.google.android.apps.safetyhub",
            "com.google.android.apps.turbo", "com.google.android.feedback", "com.google.android.gms.location.history",
            "com.google.ambient.streaming", "com.google.android.as", "com.google.android.as.oss",
            "com.google.android.federatedcompute", "com.google.android.ondevicepersonalization.services",
            "com.google.android.odad", "com.google.android.partnersetup",
            "com.google.android.printservice.recommendation", "com.google.android.apps.setupwizard.searchselector",
            "com.google.android.dialer", "com.google.android.apps.carrier.carrierwifi",
            "com.google.android.healthconnect.controller", "com.blackview.weather", "com.blackview.filetrans",
            "com.blackview.easytrans", "com.blackview.appsedge", "com.blackview.userfeedback",
            "com.blackview.apkupgrade", "com.blackview.call.recorder", "com.android.soundrecorder",
            // 17/12 (Tanguy, conso SIM) : applis Google sans usage chez Mamie.
            "com.google.android.apps.maps", "com.google.android.gm", "com.google.android.googlequicksearchbox", "com.google.android.apps.docs", "com.google.android.apps.photos", "com.google.android.apps.tachyon", "com.google.android.apps.meetings", "com.google.android.videos",
    };

    /** Applis Google ajoutées le 17/12 : cachées aussi sur les tablettes déjà installées (MainActivity, à chaque démarrage). */
    static final String[] INUTILES_17_12 = {
            "com.google.android.apps.maps", "com.google.android.gm", "com.google.android.googlequicksearchbox", "com.google.android.apps.docs", "com.google.android.apps.photos", "com.google.android.apps.tachyon", "com.google.android.apps.meetings", "com.google.android.videos",
    };

    /**
     * Applis du fabricant cachées par un morceau de leur nom (le nom exact change d'un modèle à l'autre), à chaque
     * démarrage de Papote, remises par removeDeviceOwner. Conso SIM :
     *   artorial : fonds d'écran et contenus Blackview, 4 à 10 Mo par jour sur T-003 (11-12/12) ;
     *   cplog    : journaux du modem 4G de la puce Unisoc (outil de diagnostic du fabricant), ≈ 0,35 Mo par jour sur
     *              T-003 (relevé des 20-22/12), sans usage chez Mamie (Tanguy, 23/12).
     */
    static final String[] A_CACHER_PAR_NOM = {"artorial", "cplog"};

    /**
     * Faut-il cacher cette appli ? Son nom contient un morceau de A_CACHER_PAR_NOM, et ce n'est pas Papote. Jamais une
     * appli « persistante » d'Android (téléphone, modem, système : ApplicationInfo.FLAG_PERSISTENT = 8), même si son
     * nom contenait le morceau : la cacher pourrait couper les appels ou la 4G.
     */
    static boolean aCacherParNom(String paquet, int flags, String papote) {
        if (paquet == null || paquet.equals(papote) || (flags & 8) != 0) return false;
        String p = paquet.toLowerCase(java.util.Locale.ROOT);
        for (String morceau : A_CACHER_PAR_NOM) if (p.contains(morceau)) return true;
        return false;
    }

    private Installation() { }

    private static SharedPreferences prefs(Context c) {
        return c.getApplicationContext().getSharedPreferences("papote", Context.MODE_PRIVATE);
    }

    /** ADMIN_POLICY_COMPLIANCE : réglages de la tablette neuve, comme installer-tablette.ps1. */
    static void conformite(Context c, Intent intent) {
        SharedPreferences.Editor e = prefs(c).edit();
        PersistableBundle extras = intent == null ? null
                : intent.getParcelableExtra(DevicePolicyManager.EXTRA_PROVISIONING_ADMIN_EXTRAS_BUNDLE);
        if (extras != null) {
            String jeton = extras.getString("papote_jeton");
            if (jeton != null && !jeton.isEmpty()) e.putString("installJeton", jeton);
            e.putString("canal", "test".equals(extras.getString("papote_canal")) ? "test" : "");
        }
        e.apply();
        DevicePolicyManager dpm = (DevicePolicyManager) c.getSystemService(Context.DEVICE_POLICY_SERVICE);
        if (dpm == null || !dpm.isDeviceOwnerApp(c.getPackageName())) {
            Journal.log(c, "Installation par QR : Papote n'est pas propriétaire de l'appareil");
            return;
        }
        ComponentName admin = new ComponentName(c, AdminReceiver.class);
        // Droits accordés d'office (comme « adb install -g ») : caméra et micro pour les appels, etc.
        for (String p : new String[]{Manifest.permission.CAMERA, Manifest.permission.RECORD_AUDIO,
                Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_BACKGROUND_LOCATION,
                Manifest.permission.READ_PHONE_STATE, Manifest.permission.CALL_PHONE,
                Manifest.permission.READ_PHONE_NUMBERS, Manifest.permission.SEND_SMS,
                Manifest.permission.RECEIVE_SMS}) {
            try {
                dpm.setPermissionGrantState(admin, c.getPackageName(), p, DevicePolicyManager.PERMISSION_GRANT_STATE_GRANTED);
            } catch (Exception ex) {
                Log.w(TAG, "Droit " + p, ex);
            }
        }
        // Écran allumé tant que la tablette est branchée, puis heure automatique (connexions sécurisées). Chacun à
        // part : depuis Android 11, AUTO_TIME passe par setAutoTimeEnabled (setGlobalSetting l'ignore ou refuse), et un
        // refus ne doit pas faire sauter l'autre réglage.
        try {
            dpm.setGlobalSetting(admin, Settings.Global.STAY_ON_WHILE_PLUGGED_IN, "7");
        } catch (Exception ex) {
            Log.w(TAG, "Écran allumé sur secteur", ex);
        }
        try {
            if (Build.VERSION.SDK_INT >= 30) dpm.setAutoTimeEnabled(admin, true);
            else dpm.setGlobalSetting(admin, Settings.Global.AUTO_TIME, "1");
        } catch (Exception ex) {
            Log.w(TAG, "Heure automatique", ex);
        }
        // Papote est l'écran d'accueil dès la fin de l'installation d'Android : sinon, au premier retour à l'accueil,
        // Android peut montrer le bureau de la tablette ou demander « quel écran d'accueil ? » (le choix imposé
        // n'était posé qu'au premier lancement de Papote, MainActivity.setupDeviceOwner).
        try {
            android.content.IntentFilter home = new android.content.IntentFilter(Intent.ACTION_MAIN);
            home.addCategory(Intent.CATEGORY_HOME);
            home.addCategory(Intent.CATEGORY_DEFAULT);
            dpm.addPersistentPreferredActivity(admin, home, new ComponentName(c.getPackageName(), MainActivity.class.getName()));
        } catch (Exception ex) {
            Log.w(TAG, "Écran d'accueil", ex);
        }
        // Applis inutiles (et enregistreurs) cachées : elles ne se lancent plus et ne consomment rien. Pendant
        // l'installation d'Android, on ne touche pas à celles dont elle se sert encore (restauration, choix du moteur
        // de recherche, partenaires) : elles sont cachées au premier lancement de Papote (applisApresInstallation).
        int cachees = cacher(dpm, admin, true);
        prefs(c).edit().putBoolean("applisACacher", true).apply();
        Telephone.preparer(c);
        JSONObject crit = criteres(c);
        prefs(c).edit().putString("installCriteres", crit.toString()).apply();
        Journal.log(c, "Installation par QR : réglages faits, " + cachees + " applis cachées, critères "
                + (crit.optBoolean("ok") ? "ok" : "NON : " + crit.optString("manque")));
    }

    // Applis dont l'installation d'Android (écrans de bienvenue) peut encore avoir besoin pendant ADMIN_POLICY_COMPLIANCE.
    private static final java.util.Set<String> PENDANT_INSTALLATION = new java.util.HashSet<>(java.util.Arrays.asList(
            "com.google.android.apps.restore", "com.google.android.partnersetup",
            "com.google.android.apps.setupwizard.searchselector"));

    /** Cache les applis inutiles ; pendantInstallation : sauf celles de l'installation d'Android. Renvoie le nombre caché. */
    private static int cacher(DevicePolicyManager dpm, ComponentName admin, boolean pendantInstallation) {
        int cachees = 0;
        for (String p : INUTILES) {
            if (pendantInstallation && PENDANT_INSTALLATION.contains(p)) continue;
            try {
                if (dpm.setApplicationHidden(admin, p, true)) cachees++;
            } catch (Exception ignored) { }
        }
        return cachees;
    }

    /**
     * Premier lancement de Papote après une installation par QR (MainActivity.setupDeviceOwner) : l'installation
     * d'Android est finie, les applis gardées pour elle sont cachées à leur tour. Une seule fois.
     */
    static void applisApresInstallation(Context c, DevicePolicyManager dpm, ComponentName admin) {
        if (!prefs(c).getBoolean("applisACacher", false)) return;
        int n = cacher(dpm, admin, false);
        prefs(c).edit().remove("applisACacher").apply();
        Journal.log(c, "Installation par QR : applis de l'installation d'Android cachées (" + n + ")");
    }

    /** Critères des tablettes vendues (installer-tablette.ps1) : 10", Android 13+, caméra, SIM sans code PIN. */
    static JSONObject criteres(Context c) {
        JSONObject j = new JSONObject();
        StringBuilder manque = new StringBuilder();
        try {
            DisplayMetrics m = c.getResources().getDisplayMetrics();
            double pouces = Math.hypot(m.widthPixels / (double) m.xdpi, m.heightPixels / (double) m.ydpi);
            boolean android13 = Build.VERSION.SDK_INT >= 33;
            boolean camera = c.getPackageManager().hasSystemFeature(PackageManager.FEATURE_CAMERA_FRONT);
            TelephonyManager tm = (TelephonyManager) c.getSystemService(Context.TELEPHONY_SERVICE);
            int sim = tm == null ? TelephonyManager.SIM_STATE_UNKNOWN : tm.getSimState();
            boolean pin = sim == TelephonyManager.SIM_STATE_PIN_REQUIRED || sim == TelephonyManager.SIM_STATE_PUK_REQUIRED;
            if (pouces < 9.5) manque.append("écran ").append(Math.round(pouces * 10) / 10.0).append("\" ; ");
            if (!android13) manque.append("Android ").append(Build.VERSION.RELEASE).append(" ; ");
            if (!camera) manque.append("pas de caméra avant ; ");
            if (pin) manque.append("carte SIM avec code PIN ; ");
            j.put("pouces", Math.round(pouces * 10) / 10.0).put("android13", android13).put("camera", camera)
                    .put("simPin", pin).put("ok", manque.length() == 0).put("manque", manque.toString());
        } catch (Exception e) {
            Log.w(TAG, "Critères", e);
        }
        return j;
    }

    /**
     * Inscription auprès du serveur avec le jeton du QR (à chaque tour de synchronisation tant qu'elle n'a
     * pas réussi : sans réseau, elle réessaie). Le jeton n'est effacé qu'après un succès.
     * Renvoie le code tablette donné par le serveur s'il y en a un (sinon null).
     */
    static String inscrire(Context c, Http http) {
        SharedPreferences p = prefs(c);
        String jeton = p.getString("installJeton", null);
        if (jeton == null || jeton.isEmpty()) return null;
        try {
            JSONObject crit = new JSONObject(p.getString("installCriteres", "{}"));
            JSONObject sim = SimInfo.read(c);
            JSONObject data = new JSONObject()
                    .put("jeton", jeton)
                    .put("serie", Sync.serialNumber() == null ? "" : Sync.serialNumber())
                    .put("iccid", sim == null ? "" : sim.optString("iccid"))
                    .put("modele", Build.MODEL)
                    .put("android", Build.VERSION.RELEASE)
                    .put("criteresOk", crit.optBoolean("ok", false))
                    .put("criteres", crit);
            Http.Response r = http.request("POST", URL_INSCRIPTION, "application/json",
                    new JSONObject().put("data", data).toString(), null);
            JSONObject body = r.body == null || r.body.isEmpty() ? new JSONObject() : new JSONObject(r.body);
            if (r.code != 200 || body.has("error")) {
                JSONObject err = body.optJSONObject("error");
                String msg = err == null ? "HTTP " + r.code : err.optString("message", "HTTP " + r.code);
                Journal.log(c, "Inscription de la tablette refusée : " + msg);
                // Jeton refusé (expiré, déjà utilisé) : inutile d'insister à chaque tour.
                if (r.code == 400 || r.code == 403 || r.code == 404) p.edit().remove("installJeton").apply();
                return null;
            }
            p.edit().remove("installJeton").apply();
            JSONObject res = body.optJSONObject("result");
            // Clé App Check propre à la tablette (avant : envoyée par adb, étape 8 du script d'installation).
            String cle = res == null ? "" : res.optString("appCheckKey", "");
            if (cle.matches("[A-Za-z0-9_-]{20,100}")) AppCheck.saveKey(c, cle);
            // Numéro T-… du stock : montré par l'appui de 5 s sur l'heure (identité de la tablette).
            String ref = refValide(res == null ? null : res.optString("ref", null));
            if (ref != null) p.edit().putString("refStock", ref).apply();
            String code = res == null ? "" : res.optString("code", "");
            Journal.log(c, "Tablette inscrite (installation par QR)" + (code.isEmpty() ? "" : ", code reçu"));
            return code.isEmpty() ? null : code;
        } catch (Exception e) {
            Log.w(TAG, "Inscription de la tablette", e);
            return null;
        }
    }

    /** Numéro T-… du stock (« T-003 ») normalisé, ou null s'il n'en a pas la forme. */
    static String refValide(String ref) {
        if (ref == null) return null;
        String r = ref.trim().toUpperCase().replace(" ", "");
        if (r.matches("T\\d{1,5}")) r = "T-" + r.substring(1);
        return r.matches("T-\\d{1,5}") ? r : null;
    }

    /** android.app.action.GET_PROVISIONING_MODE : Papote gère toute la tablette. */
    public static final class ModeInstallation extends Activity {
        @Override
        protected void onCreate(Bundle savedInstanceState) {
            super.onCreate(savedInstanceState);
            Intent r = new Intent();
            r.putExtra(DevicePolicyManager.EXTRA_PROVISIONING_MODE, DevicePolicyManager.PROVISIONING_MODE_FULLY_MANAGED_DEVICE);
            setResult(RESULT_OK, r);
            finish();
        }
    }

    /** android.app.action.ADMIN_POLICY_COMPLIANCE : réglages, puis on rend la main à l'installation d'Android. */
    public static final class Conformite extends Activity {
        @Override
        protected void onCreate(Bundle savedInstanceState) {
            super.onCreate(savedInstanceState);
            try {
                conformite(this, getIntent());
            } catch (Exception e) {
                Log.w(TAG, "Installation par QR", e);
            }
            setResult(RESULT_OK);
            finish();
        }
    }
}
