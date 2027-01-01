package com.papote.tablette;

import android.Manifest;
import android.app.admin.DevicePolicyManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.pm.PackageManager;
import android.net.ConnectivityManager;
import android.net.Network;
import android.net.NetworkCapabilities;
import android.net.wifi.ScanResult;
import android.net.wifi.WifiConfiguration;
import android.net.wifi.WifiInfo;
import android.net.wifi.WifiManager;
import android.os.Build;
import android.telephony.TelephonyManager;
import android.util.Log;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * Wifi réglé depuis l'écran de la tablette (première installation chez le client, ou plus d'internet).
 * Papote étant propriétaire de l'appareil, elle peut ajouter un réseau sans passer par les réglages d'Android.
 */
final class Wifi {
    private static final String TAG = "Papote";
    private final Context context;
    private final ComponentName admin;

    Wifi(Context context, ComponentName admin) {
        this.context = context.getApplicationContext();
        this.admin = admin;
    }

    private WifiManager wm() {
        return (WifiManager) context.getSystemService(Context.WIFI_SERVICE);
    }

    /** La recherche des réseaux demande la localisation : on l'accorde et on l'allume (mode kiosque). */
    private void allowScan() {
        DevicePolicyManager dpm = (DevicePolicyManager) context.getSystemService(Context.DEVICE_POLICY_SERVICE);
        if (dpm == null || !dpm.isDeviceOwnerApp(context.getPackageName())) return;
        try {
            for (String p : new String[]{Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_BACKGROUND_LOCATION}) {
                if (context.checkSelfPermission(p) == PackageManager.PERMISSION_GRANTED) continue;
                dpm.setPermissionGrantState(admin, context.getPackageName(), p,
                        DevicePolicyManager.PERMISSION_GRANT_STATE_GRANTED);
            }
            if (Build.VERSION.SDK_INT >= 30) dpm.setLocationEnabled(admin, true);
        } catch (Exception e) {
            Log.w(TAG, "Localisation pour le wifi", e);
        }
    }

    /**
     * « Éteindre pour le colis » (Tanguy, 23/12) : tous les Wi-Fi enregistrés sont oubliés, pour que celui de Papote
     * (et son mot de passe) ne parte pas chez le client. Rallumée chez Papote (« Reprendre le colis »), une tablette
     * sans carte SIM redemande son Wi-Fi à l'écran de démarrage. → nombre de réseaux oubliés, -1 si Android refuse.
     *
     * @param gardes  ceux de la maison de Mamie (réparation : ChezPapote.wifiMaison), jamais oubliés
     */
    int oublierSauf(java.util.Set<String> gardes) {
        try {
            WifiManager wm = wm();
            // Celui où elle est connectée au moment d'être emballée est celui de l'atelier : jamais gardé.
            gardes = ChezPapote.wifiMaison(gardes, enWifi(), nomActuel(wm));
            List<WifiConfiguration> confs = wm.getConfiguredNetworks();
            if (confs == null) return 0;
            int n = 0;
            for (WifiConfiguration c : confs) if (!gardes.contains(nom(c.SSID)) && wm.removeNetwork(c.networkId)) n++;
            return n;
        } catch (Exception e) {
            Log.w(TAG, "Oubli des Wi-Fi pour le colis", e);
            return -1;
        }
    }

    private static String nom(String ssid) {
        return ssid == null || "<unknown ssid>".equals(ssid) ? "" : ssid.replace("\"", "");
    }

    @SuppressWarnings("deprecation")
    private static String nomActuel(WifiManager wm) {
        WifiInfo info = wm.getConnectionInfo();
        return info == null ? "" : nom(info.getSSID());
    }

    /**
     * Connectée en Wi-Fi ? Demandé au système et pas au numéro du réseau : localisation coupée, Android cache le nom ET ce
     * numéro (revérification du 24/12), et la tablette gardait alors le Wi-Fi de l'atelier.
     */
    private boolean enWifi() {
        ConnectivityManager cm = (ConnectivityManager) context.getSystemService(Context.CONNECTIVITY_SERVICE);
        for (Network n : cm.getAllNetworks()) {
            NetworkCapabilities caps = cm.getNetworkCapabilities(n);
            if (caps != null && caps.hasTransport(NetworkCapabilities.TRANSPORT_WIFI)) return true;
        }
        return false;
    }

    /** Les Wi-Fi de la maison de Mamie, notés quand la tablette arrive en réparation (ChezPapote.wifiMaison). */
    @SuppressWarnings({"deprecation", "MissingPermission"})
    java.util.Set<String> maison() {
        try {
            allowScan(); // sans la localisation, Android cache le nom du Wi-Fi
            WifiManager wm = wm();
            List<WifiConfiguration> confs = wm.getConfiguredNetworks();
            List<String> noms = new ArrayList<>();
            for (WifiConfiguration c : confs == null ? new ArrayList<WifiConfiguration>() : confs) noms.add(nom(c.SSID));
            // Localisation tout juste rallumée : le nom arrive un instant après.
            for (int i = 0; i < 10 && enWifi() && nomActuel(wm).isEmpty(); i++) Thread.sleep(200);
            return ChezPapote.wifiMaison(noms, enWifi(), nomActuel(wm));
        } catch (Exception e) {
            Log.w(TAG, "Wi-Fi de la maison", e);
            return new java.util.HashSet<>();
        }
    }

    /** Réseaux autour, du plus fort au plus faible : [{ssid, secure, level}]. */
    @SuppressWarnings("deprecation")
    String scan() {
        allowScan();
        JSONArray out = new JSONArray();
        try {
            WifiManager wm = wm();
            if (!wm.isWifiEnabled()) wm.setWifiEnabled(true);
            wm.startScan();
            // Première recherche (tablette neuve, wifi qui vient de s'allumer) : aucun résultat en
            // mémoire. On attend que la recherche se termine, jusqu'à 8 secondes.
            List<ScanResult> results = wm.getScanResults();
            for (int i = 0; i < 16 && (results == null || results.isEmpty()); i++) {
                try { Thread.sleep(500); } catch (InterruptedException e) { break; }
                if (i == 6) wm.startScan(); // le wifi venait peut-être de s'allumer : on relance
                results = wm.getScanResults();
            }
            Map<String, ScanResult> best = new HashMap<>();
            for (ScanResult r : results == null ? new ArrayList<ScanResult>() : results) {
                if (r.SSID == null || r.SSID.isEmpty()) continue;
                ScanResult old = best.get(r.SSID);
                if (old == null || r.level > old.level) best.put(r.SSID, r);
            }
            List<ScanResult> list = new ArrayList<>(best.values());
            Collections.sort(list, (a, b) -> Integer.compare(b.level, a.level));
            for (ScanResult r : list) {
                String caps = r.capabilities == null ? "" : r.capabilities;
                out.put(new JSONObject()
                        .put("ssid", r.SSID)
                        .put("secure", caps.contains("WPA") || caps.contains("WEP") || caps.contains("SAE"))
                        .put("level", WifiManager.calculateSignalLevel(r.level, 4))
                        // Pour l'appli famille (ordre « wifiScan ») : type de sécurité et signal de 0 à 4.
                        .put("security", caps.contains("SAE") && !caps.contains("PSK") ? "wpa3"
                                : caps.contains("WPA") || caps.contains("WEP") || caps.contains("SAE") ? "wpa2" : "open")
                        .put("signal", WifiManager.calculateSignalLevel(r.level, 5)));
            }
        } catch (Exception e) {
            Log.w(TAG, "Recherche des réseaux wifi", e);
        }
        return out.toString();
    }

    /** Réseau qui vient de refuser le mot de passe tapé (""  : aucun), dit tout de suite à l'écran (25/12 : 32 s avant). */
    private volatile String refus = "";
    private volatile String demande = "";
    private volatile int demandeId = -1; // réseau essayé, tant qu'il n'a jamais marché
    private volatile boolean demandeOuverte; // sans mot de passe : n'a marché que s'il a donné internet
    private android.content.BroadcastReceiver ecouteRefus;

    private void ecouterRefus() {
        if (ecouteRefus != null) return;
        ecouteRefus = new android.content.BroadcastReceiver() {
            @Override
            public void onReceive(Context ctx, android.content.Intent intent) {
                if (intent.getIntExtra(WifiManager.EXTRA_SUPPLICANT_ERROR, -1) == WifiManager.ERROR_AUTHENTICATING) refus = demande;
            }
        };
        android.content.IntentFilter filtre = new android.content.IntentFilter(WifiManager.SUPPLICANT_STATE_CHANGED_ACTION);
        if (Build.VERSION.SDK_INT >= 33) context.registerReceiver(ecouteRefus, filtre, Context.RECEIVER_NOT_EXPORTED);
        else context.registerReceiver(ecouteRefus, filtre);
    }

    /** Se connecte au réseau donné (mot de passe vide : réseau ouvert). */
    @SuppressWarnings("deprecation")
    boolean connect(String ssid, String password) {
        // Réseau d'avant refusé (mot de passe faux, souvent celui du voisin) : oublié. Gardé, et plus fort que la box,
        // relancerConnexion le choisissait à chaque coupure et la tablette ne revenait jamais sur la box (1/01).
        // Pareil pour un Wi-Fi sans mot de passe qui n'a jamais donné internet (page à accepter) : la tablette y restait.
        int aOublier = !demande.equals(ssid) && (demandeOuverte || (!refus.isEmpty() && refus.equals(demande))) ? demandeId : -1;
        demandeId = -1;
        demandeOuverte = password == null || password.isEmpty();
        refus = "";
        demande = ssid;
        // Un réseau essayé avant, au signal plus fort, ne reprend pas la main pendant cette connexion (31/12).
        derniereRelance = android.os.SystemClock.elapsedRealtime();
        try {
            ecouterRefus();
            WifiManager wm = wm();
            if (!wm.isWifiEnabled()) wm.setWifiEnabled(true);
            if (aOublier >= 0) wm.removeNetwork(aOublier);
            WifiConfiguration c = new WifiConfiguration();
            c.SSID = "\"" + ssid + "\"";
            if (password == null || password.isEmpty()) {
                c.allowedKeyManagement.set(WifiConfiguration.KeyMgmt.NONE);
            } else {
                c.preSharedKey = "\"" + password + "\"";
            }
            int id = wm.addNetwork(c);
            if (id < 0) {
                Log.w(TAG, "Réseau wifi refusé : " + ssid);
                return false;
            }
            demandeId = id;
            wm.disconnect();
            boolean ok = wm.enableNetwork(id, true);
            wm.reconnect();
            return ok;
        } catch (Exception e) {
            Log.w(TAG, "Connexion wifi", e);
            return false;
        }
    }

    /**
     * Changement de wifi demandé par la famille (A36, Tanguy 12/11) : la tablette ne quitte son réseau que si le
     * nouveau donne internet, sinon elle y revient ; aucun réseau déjà enregistré n'est oublié (WifiChangement).
     * Bloquant (60 s au plus, + 30 s pour revenir) : appelé hors du fil de l'écran. ancien[0] reçoit le réseau
     * d'avant.
     */
    @SuppressWarnings({"deprecation", "MissingPermission"})
    WifiChangement.Issue changer(String ssid, String password, String[] ancien) {
        WifiManager wm = wm();
        if (!wm.isWifiEnabled()) wm.setWifiEnabled(true);
        WifiInfo info = wm.getConnectionInfo();
        String avant = info == null || info.getSSID() == null ? "" : info.getSSID().replace("\"", "");
        if ("<unknown ssid>".equals(avant)) avant = "";
        int ancienId = info == null ? -1 : info.getNetworkId();
        ancien[0] = avant;
        if (ssid.equals(avant) && wifiValide()) return WifiChangement.Issue.DEJA;
        // Réseau absent de la recherche : rien n'est touché.
        boolean vu = false;
        try {
            JSONArray nets = new JSONArray(scan());
            for (int i = 0; i < nets.length() && !vu; i++) vu = ssid.equals(nets.getJSONObject(i).optString("ssid"));
        } catch (Exception e) {
            Log.w(TAG, "Recherche avant changement de wifi", e);
        }
        if (!vu) return WifiChangement.Issue.INTROUVABLE;
        java.util.Set<Integer> enregistres = new java.util.HashSet<>();
        List<WifiConfiguration> confs = wm.getConfiguredNetworks();
        if (confs != null) for (WifiConfiguration c : confs) enregistres.add(c.networkId);
        WifiConfiguration c = new WifiConfiguration();
        c.SSID = "\"" + ssid + "\"";
        if (password == null || password.isEmpty()) c.allowedKeyManagement.set(WifiConfiguration.KeyMgmt.NONE);
        else c.preSharedKey = "\"" + password + "\"";
        int id = wm.addNetwork(c);
        if (id < 0) return WifiChangement.Issue.ECHEC;
        if (enregistres.contains(id)) {
            // Même nom qu'un réseau déjà enregistré : Android remplace son mot de passe (à voir sur T-003).
            Journal.log(context, "Wifi : « " + ssid + " » était déjà enregistré, son mot de passe est remplacé");
        }
        final java.util.concurrent.atomic.AtomicBoolean auth = new java.util.concurrent.atomic.AtomicBoolean();
        android.content.BroadcastReceiver recepteur = new android.content.BroadcastReceiver() {
            @Override
            public void onReceive(Context ctx, android.content.Intent intent) {
                if (intent.getIntExtra(WifiManager.EXTRA_SUPPLICANT_ERROR, -1) == WifiManager.ERROR_AUTHENTICATING) auth.set(true);
            }
        };
        android.content.IntentFilter filtre = new android.content.IntentFilter(WifiManager.SUPPLICANT_STATE_CHANGED_ACTION);
        if (Build.VERSION.SDK_INT >= 33) context.registerReceiver(recepteur, filtre, Context.RECEIVER_NOT_EXPORTED);
        else context.registerReceiver(recepteur, filtre);
        boolean associe = false;
        boolean internet = false;
        try {
            // Pas de disconnect() : Android passe au nouveau réseau ; l'ancien reste enregistré.
            wm.enableNetwork(id, true);
            wm.reconnect();
            long fin = android.os.SystemClock.elapsedRealtime() + WifiChangement.ATTENTE_MS;
            while (android.os.SystemClock.elapsedRealtime() < fin && !auth.get()) {
                try { Thread.sleep(1000); } catch (InterruptedException e) { break; }
                WifiInfo i = wm.getConnectionInfo();
                String maintenant = i == null || i.getSSID() == null ? "" : i.getSSID().replace("\"", "");
                if (ssid.equals(maintenant)) {
                    associe = true;
                    if (wifiValide()) { internet = true; break; }
                }
            }
        } finally {
            try { context.unregisterReceiver(recepteur); } catch (Exception ignored) { }
        }
        // enableNetwork(id, true) peut mettre les autres réseaux de côté : ils redeviennent tous utilisables.
        for (int x : enregistres) wm.enableNetwork(x, false);
        if (internet) return WifiChangement.Issue.CONNECTEE;
        if (WifiChangement.retirerApresEchec(id, enregistres)) wm.removeNetwork(id); // seulement le réseau essayé
        else wm.enableNetwork(id, false);
        if (ancienId >= 0) {
            wm.enableNetwork(ancienId, true);
            wm.reconnect();
            long fin = android.os.SystemClock.elapsedRealtime() + WifiChangement.RETOUR_MS;
            while (android.os.SystemClock.elapsedRealtime() < fin && !wifiValide()) {
                try { Thread.sleep(1000); } catch (InterruptedException e) { break; }
            }
            for (int x : enregistres) wm.enableNetwork(x, false);
        }
        return WifiChangement.issue(true, auth.get(), associe, false);
    }

    /** Un wifi avec internet validé par Android ? */
    private boolean wifiValide() {
        ConnectivityManager cm = (ConnectivityManager) context.getSystemService(Context.CONNECTIVITY_SERVICE);
        for (Network n : cm.getAllNetworks()) {
            NetworkCapabilities caps = cm.getNetworkCapabilities(n);
            if (caps != null && caps.hasTransport(NetworkCapabilities.TRANSPORT_WIFI)
                    && caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED)) return true;
        }
        return false;
    }

    /** Données mobiles avec internet ? */
    boolean mobileValide() {
        ConnectivityManager cm = (ConnectivityManager) context.getSystemService(Context.CONNECTIVITY_SERVICE);
        for (Network n : cm.getAllNetworks()) {
            NetworkCapabilities caps = cm.getNetworkCapabilities(n);
            if (caps != null && caps.hasTransport(NetworkCapabilities.TRANSPORT_CELLULAR)
                    && caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED)) return true;
        }
        return false;
    }

    /** {wifi: nom du réseau ou "", internet, mobile: données mobiles disponibles, via: wifi|mobile|autre|aucun} */
    @SuppressWarnings("deprecation")
    String status() {
        JSONObject j = new JSONObject();
        try {
            WifiInfo info = wm().getConnectionInfo();
            String ssid = info == null || info.getSSID() == null ? "" : info.getSSID().replace("\"", "");
            if ("<unknown ssid>".equals(ssid)) ssid = "";
            j.put("wifi", ssid).put("refus", refus);
            // Déjà reliée à ce réseau : son mot de passe est bon, un refus passager plus tard ne le fait pas oublier (connect).
            if (demandeId >= 0 && !ssid.isEmpty() && ssid.equals(demande) && info.getSupplicantState() == android.net.wifi.SupplicantState.COMPLETED
                    && (!demandeOuverte || wifiValide())) demandeId = -1;
            // Qualité du Wi-Fi (0 à 3), dite une fois connectée (29/12).
            if (!ssid.isEmpty()) j.put("niveau", WifiManager.calculateSignalLevel(info.getRssi(), 4));
            boolean internet = false;
            boolean mobile = false;
            ConnectivityManager cm = (ConnectivityManager) context.getSystemService(Context.CONNECTIVITY_SERVICE);
            for (Network n : cm.getAllNetworks()) {
                NetworkCapabilities caps = cm.getNetworkCapabilities(n);
                if (caps == null || !caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED)) continue;
                internet = true;
                if (caps.hasTransport(NetworkCapabilities.TRANSPORT_CELLULAR)) mobile = true;
            }
            // Réseau réellement utilisé : un wifi connecté mais sans internet laisse passer la carte SIM.
            String via = "aucun";
            NetworkCapabilities active = cm.getNetworkCapabilities(cm.getActiveNetwork());
            if (active != null) {
                if (active.hasTransport(NetworkCapabilities.TRANSPORT_CELLULAR)) via = "mobile";
                else if (active.hasTransport(NetworkCapabilities.TRANSPORT_WIFI)) via = "wifi";
                else via = "autre";
            }
            j.put("internet", internet).put("mobile", mobile).put("sim", hasSim()).put("simAbsente", simAbsente()).put("via", via)
                    .put("simBloquee", simBloquee(context))
                    // Niveau du réseau mobile (0 à 4, -1 inconnu), pour « Je cherche le réseau… » (09/12).
                    .put("signal", SimInfo.niveau(context));
            if (ssid.isEmpty()) relancerConnexion();
        } catch (Exception e) {
            Log.w(TAG, "État du réseau", e);
        }
        return j.toString();
    }

    // Android ne se connecte tout seul qu'au-dessus d'environ -73 dBm (« Networks filtered out due to
    // low signal strength ») : une box à -76 dBm, qui marche très bien, était abandonnée après un
    // redémarrage (T-003, 04/11). Papote, propriétaire de l'appareil, force la connexion à un réseau
    // déjà enregistré qui est visible, au plus une fois toutes les 2 minutes.
    private static final int SIGNAL_MIN_DBM = -85;
    private static final long RELANCE_MS = 2 * 60_000;
    private static volatile long derniereRelance; // commun à l'écran et à la synchronisation

    @SuppressWarnings({"deprecation", "MissingPermission"})
    private void relancerConnexion() {
        long now = android.os.SystemClock.elapsedRealtime();
        if (derniereRelance != 0 && now - derniereRelance < RELANCE_MS) return;
        derniereRelance = now;
        try {
            WifiManager wm = wm();
            if (!wm.isWifiEnabled()) return;
            allowScan();
            List<WifiConfiguration> enregistres = wm.getConfiguredNetworks();
            List<ScanResult> vus = wm.getScanResults();
            if (enregistres == null || enregistres.isEmpty() || vus == null) return;
            WifiConfiguration meilleur = null;
            int meilleurNiveau = Integer.MIN_VALUE;
            for (WifiConfiguration c : enregistres) {
                String nom = c.SSID == null ? "" : c.SSID.replace("\"", "");
                for (ScanResult r : vus) {
                    if (nom.equals(r.SSID) && r.level >= SIGNAL_MIN_DBM && r.level > meilleurNiveau) {
                        meilleur = c;
                        meilleurNiveau = r.level;
                    }
                }
            }
            if (meilleur == null) return;
            boolean ok = wm.enableNetwork(meilleur.networkId, true);
            wm.reconnect();
            Journal.log(context, "Wifi : connexion relancée vers " + meilleur.SSID.replace("\"", "") + " (" + meilleurNiveau
                    + " dBm)" + (ok ? "" : ", refusée par Android"));
        } catch (Exception e) {
            Log.w(TAG, "Relance du wifi", e);
        }
    }

    boolean hasSim() {
        TelephonyManager tm = (TelephonyManager) context.getSystemService(Context.TELEPHONY_SERVICE);
        return tm != null && tm.getSimState() == TelephonyManager.SIM_STATE_READY;
    }

    /**
     * Android dit qu'il n'y a pas de carte : tablette sur box (bienvenue.js, 25/12). Pas l'inverse de hasSim : au
     * démarrage, une carte présente reste « pas prête » plusieurs secondes.
     */
    private boolean simAbsente() {
        TelephonyManager tm = (TelephonyManager) context.getSystemService(Context.TELEPHONY_SERVICE);
        return tm != null && tm.getSimState() == TelephonyManager.SIM_STATE_ABSENT;
    }

    /**
     * Carte SIM bloquée par un code (PIN, PUK) ou verrouillée par un opérateur : en kiosque, Android ne
     * montre pas la demande et la tablette reste sans réseau mobile sans rien dire (T-003, 13/11).
     * « pin », « puk », « verrouillee », ou "" quand la carte est prête ou absente.
     */
    static String simBloquee(Context context) {
        TelephonyManager tm = (TelephonyManager) context.getSystemService(Context.TELEPHONY_SERVICE);
        if (tm == null) return "";
        switch (tm.getSimState()) {
            case TelephonyManager.SIM_STATE_PIN_REQUIRED: return "pin";
            case TelephonyManager.SIM_STATE_PUK_REQUIRED: return "puk";
            case TelephonyManager.SIM_STATE_NETWORK_LOCKED: return "verrouillee";
            default: return "";
        }
    }
}
