package com.papote.tablette;

import android.Manifest;
import android.app.admin.DevicePolicyManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.telecom.TelecomManager;
import android.telephony.TelephonyManager;
import android.util.Log;

import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Appels par la carte SIM (chantier téléphone, 29/10/2026, décision de Tanguy : depuis la tablette,
 * Mamie appelle TOUJOURS par téléphone ; la visio ne part plus que depuis l'app du proche).
 *
 * Papote est l'application Téléphone de la tablette (rôle DIALER, donné par installer-tablette.ps1 et
 * repris au démarrage par le propriétaire de l'appareil) : c'est elle qui montre l'écran d'appel
 * ({@link AppelGsm}), sinon l'écran d'Android passerait par-dessus le kiosque.
 *
 * Numéros de la famille : members/{uid}.telephone, relus avec les visages (Sync) et gardés ici
 * (prefs « numerosFamille » : [{uid, name, tel, responsable}]). Un appel entrant d'un autre numéro, ou
 * masqué, est refusé en silence ({@link BlockCalls}).
 */
final class Telephone {
    private static final String TAG = "Papote";
    private static final String PREF = "numerosFamille";

    private Telephone() { }

    private static SharedPreferences prefs(Context c) {
        return c.getApplicationContext().getSharedPreferences("papote", Context.MODE_PRIVATE);
    }

    /** Chiffres significatifs d'un numéro : « 06 12 34 56 78 », « +33612345678 », « 0033… » → « 612345678 ». */
    static String normaliser(String numero) {
        if (numero == null) return "";
        String n = numero.replaceAll("[^0-9+]", "");
        if (n.startsWith("+")) n = n.substring(1);
        else if (n.startsWith("00")) n = n.substring(2);
        if (n.startsWith("33") && n.length() == 11) n = n.substring(2);
        else if (n.startsWith("33") && n.length() == 12 && n.charAt(2) == '0') n = n.substring(3); // « +33 06… », faute courante
        if (n.startsWith("0") && n.length() == 10) n = n.substring(1);
        return n;
    }

    static boolean memeNumero(String a, String b) {
        String na = normaliser(a), nb = normaliser(b);
        if (na.isEmpty() || nb.isEmpty()) return false;
        if (na.equals(nb)) return true;
        // Numéros étrangers ou formats inattendus : les 9 derniers chiffres suffisent.
        return na.length() >= 9 && nb.length() >= 9 && na.substring(na.length() - 9).equals(nb.substring(nb.length() - 9));
    }

    /**
     * Numéro tel qu'on le compose : « 0612345678 », seulement pour un portable français (06, 07, +33 6/7).
     * Tout autre numéro (étranger, fixe, numéro spécial) donne « » : jamais le moindre hors-forfait
     * (Tanguy, 29/10). Les appels et SMS vers les portables français sont dans le forfait.
     */
    static String composer(String numero) {
        String n = normaliser(numero);
        if (n.length() == 9 && (n.startsWith("6") || n.startsWith("7"))) return "0" + n;
        return "";
    }

    /** Le numéro est-il un portable français ? */
    static boolean portableFrancais(String numero) {
        return !composer(numero).isEmpty();
    }

    /**
     * Destinataires d'un SMS : seulement des portables français (06, 07), sans doublon, 30 au plus.
     * Numéro court, surtaxé, fixe ou étranger : écarté, jamais le moindre hors-forfait (audit du 11/11).
     */
    static java.util.List<String> destinatairesSms(String numeros) {
        java.util.List<String> liste = new java.util.ArrayList<>();
        if (numeros == null) return liste;
        for (String brut : numeros.split(",")) {
            String n = composer(brut);
            if (n.isEmpty() || liste.contains(n)) continue;
            liste.add(n);
            if (liste.size() >= 30) break;
        }
        return liste;
    }

    /**
     * Ordre des proches (Tanguy, 13/11 : deux proches avec le même numéro) : le responsable d'abord, puis
     * par uid, pour que l'appel affiche toujours le même nom, celui du responsable.
     */
    static int ordre(boolean respA, String uidA, boolean respB, String uidB) {
        if (respA != respB) return respA ? -1 : 1;
        return String.valueOf(uidA).compareTo(String.valueOf(uidB));
    }

    static JSONArray trier(JSONArray liste) {
        if (liste == null) return null;
        java.util.List<JSONObject> l = new java.util.ArrayList<>();
        for (int i = 0; i < liste.length(); i++) { JSONObject p = liste.optJSONObject(i); if (p != null) l.add(p); }
        java.util.Collections.sort(l, (a, b) -> ordre(a.optBoolean("responsable"), a.optString("uid"),
                b.optBoolean("responsable"), b.optString("uid")));
        JSONArray out = new JSONArray();
        for (JSONObject p : l) out.put(p);
        return out;
    }

    static void garderNumeros(Context c, JSONArray liste) {
        liste = trier(liste);
        String avant = prefs(c).getString(PREF, "[]");
        String apres = liste == null ? "[]" : liste.toString();
        if (apres.equals(avant)) return;
        prefs(c).edit().putString(PREF, apres).apply();
        Journal.log(c, "Numéros de la famille : " + (liste == null ? 0 : liste.length()));
    }

    static JSONArray numeros(Context c) {
        try {
            return new JSONArray(prefs(c).getString(PREF, "[]"));
        } catch (Exception e) {
            return new JSONArray();
        }
    }

    /** Le proche qui a ce numéro ({uid, name, tel, responsable}), ou null. */
    static JSONObject proche(Context c, String numero) {
        JSONArray liste = numeros(c);
        for (int i = 0; i < liste.length(); i++) {
            JSONObject p = liste.optJSONObject(i);
            if (p != null && memeNumero(p.optString("tel"), numero)) return p;
        }
        return null;
    }

    static boolean saitTelephoner(Context c) {
        PackageManager pm = c.getPackageManager();
        if (!pm.hasSystemFeature(PackageManager.FEATURE_TELEPHONY)) return false;
        TelephonyManager tm = (TelephonyManager) c.getSystemService(Context.TELEPHONY_SERVICE);
        return tm != null && tm.getSimState() == TelephonyManager.SIM_STATE_READY;
    }

    static boolean estAppliTelephone(Context c) {
        try {
            TelecomManager tel = (TelecomManager) c.getSystemService(Context.TELECOM_SERVICE);
            return tel != null && c.getPackageName().equals(tel.getDefaultDialerPackage());
        } catch (Exception e) {
            return false;
        }
    }

    /** La tablette peut téléphoner : carte SIM prête et Papote application Téléphone. */
    static boolean pret(Context c) {
        return saitTelephoner(c) && estAppliTelephone(c);
    }

    /**
     * Le réseau téléphonique est là (A47) : sinon le SOS part d'abord par internet, puis par la carte SIM
     * dès qu'il revient (tablette.js lit phoneReady toutes les 3 s). État inconnu (droit refusé, Android
     * qui ne répond pas) : on fait comme s'il était là, comme avant.
     */
    static boolean reseauVoix(Context c) {
        try {
            TelephonyManager tm = (TelephonyManager) c.getSystemService(Context.TELEPHONY_SERVICE);
            android.telephony.ServiceState s = tm == null ? null : tm.getServiceState();
            return voixPossible(s == null ? null : s.getState());
        } catch (Exception e) {
            return true;
        }
    }

    /** ServiceState.getState() : 0 en service ; 1 hors service, 2 urgences seulement, 3 radio coupée (mode avion). */
    static boolean voixPossible(Integer etat) {
        if (etat == null) return true;
        return etat != 1 && etat != 2 && etat != 3;
    }

    /**
     * Au démarrage, par le propriétaire de l'appareil : droits d'appel et rôle Téléphone (Android 14+ ;
     * avant, seulement par installer-tablette.ps1 : cmd role add-role-holder android.app.role.DIALER).
     */
    static void preparer(Context c) {
        try {
            DevicePolicyManager dpm = (DevicePolicyManager) c.getSystemService(Context.DEVICE_POLICY_SERVICE);
            if (dpm == null || !dpm.isDeviceOwnerApp(c.getPackageName())) return;
            ComponentName admin = new ComponentName(c, AdminReceiver.class);
            for (String p : new String[]{Manifest.permission.CALL_PHONE, Manifest.permission.READ_PHONE_STATE,
                    Manifest.permission.READ_PHONE_NUMBERS, Manifest.permission.SEND_SMS,
                Manifest.permission.RECEIVE_SMS}) {
                dpm.setPermissionGrantState(admin, c.getPackageName(), p, DevicePolicyManager.PERMISSION_GRANT_STATE_GRANTED);
            }
            if (Build.VERSION.SDK_INT >= 34 && saitTelephoner(c) && !estAppliTelephone(c)) {
                dpm.setDefaultDialerApplication(c.getPackageName());
                Journal.log(c, "Papote devient l'application Téléphone de la tablette");
            }
        } catch (Exception e) {
            Log.w(TAG, "Rôle Téléphone", e);
            Journal.log(c, "Rôle Téléphone impossible : " + e);
        }
    }

    /** Lance un appel par la carte SIM. false si l'appel ne peut pas partir (pas de SIM, pas le rôle). */
    static boolean appeler(Context c, String numero) {
        String n = composer(numero);
        if (n.isEmpty() || !pret(c)) return false;
        if (c.checkSelfPermission(Manifest.permission.CALL_PHONE) != PackageManager.PERMISSION_GRANTED) {
            Journal.log(c, "Appel téléphone impossible : droit d'appel absent");
            return false;
        }
        try {
            TelecomManager tel = (TelecomManager) c.getSystemService(Context.TELECOM_SERVICE);
            Bundle extras = new Bundle();
            extras.putBoolean(TelecomManager.EXTRA_START_CALL_WITH_SPEAKERPHONE, true);
            tel.placeCall(Uri.fromParts("tel", n, null), extras);
            Journal.log(c, "Appel téléphone vers " + masquer(n));
            return true;
        } catch (Exception e) {
            Log.w(TAG, "Appel téléphone", e);
            Journal.log(c, "Appel téléphone impossible : " + e);
            return false;
        }
    }

    /** Le SAMU. Seul numéro court que la tablette appelle (composer() n'accepte que les portables français). */
    static final String URGENCE = "15";

    /**
     * Appelle le 15 par la carte SIM. Papote, application Téléphone de la tablette, peut composer un numéro
     * d'urgence directement (une autre appli ouvrirait le clavier d'Android). Le réseau n'est pas demandé :
     * en « urgences seulement » ou forfait épuisé, l'appel d'urgence passe quand même.
     */
    static boolean appelerUrgence(Context c) {
        if (!pret(c)) return false;
        if (c.checkSelfPermission(Manifest.permission.CALL_PHONE) != PackageManager.PERMISSION_GRANTED) {
            Journal.log(c, "Appel du 15 impossible : droit d'appel absent");
            return false;
        }
        try {
            TelecomManager tel = (TelecomManager) c.getSystemService(Context.TELECOM_SERVICE);
            Bundle extras = new Bundle();
            extras.putBoolean(TelecomManager.EXTRA_START_CALL_WITH_SPEAKERPHONE, true);
            tel.placeCall(Uri.fromParts("tel", URGENCE, null), extras);
            prefs(c).edit().putLong(URGENCE_A, System.currentTimeMillis()).apply();
            Journal.log(c, "SOS : appel du 15");
            return true;
        } catch (Exception e) {
            Log.w(TAG, "Appel du 15", e);
            Journal.log(c, "Appel du 15 impossible : " + e);
            return false;
        }
    }

    /** Heure du dernier appel du 15 (prefs) : le SAMU peut rappeler, d'un numéro inconnu ou masqué. */
    static final String URGENCE_A = "urgenceA";
    static final long RAPPEL_URGENCE_MS = 60L * 60000L;

    /** Pour un essai par câble (MainActivity.handleIntent) : comme si Mamie venait d'appeler le 15. */
    static void essaiRappelUrgence(Context c) {
        prefs(c).edit().putLong(URGENCE_A, System.currentTimeMillis()).apply();
        Journal.log(c, "Essai : rappel du 15 permis pendant une heure (le 15 n'a pas été appelé)");
    }

    /** Dans l'heure qui suit un appel du 15, tout appel entrant passe (BlockCalls), masqué compris. */
    static boolean rappelUrgencePermis(Context c) {
        long a = prefs(c).getLong(URGENCE_A, 0);
        long ecart = System.currentTimeMillis() - a;
        return a > 0 && ecart >= 0 && ecart < RAPPEL_URGENCE_MS;
    }

    /** Numéro d'urgence (15, 112, ou ce qu'Android classe comme tel) : l'appel de Mamie vers le SAMU. */
    @SuppressWarnings("deprecation")
    static boolean estUrgence(Context c, String numero) {
        String n = numero == null ? "" : numero.replaceAll("[^0-9+]", "");
        if (n.equals(URGENCE) || n.equals("112")) return true;
        if (n.isEmpty() || Build.VERSION.SDK_INT < 29) return false;
        try {
            TelephonyManager tm = (TelephonyManager) c.getSystemService(Context.TELEPHONY_SERVICE);
            return tm != null && tm.isEmergencyNumber(n);
        } catch (Exception e) {
            return false;
        }
    }

    /** Dans le journal, seulement la fin du numéro. */
    static String masquer(String numero) {
        String n = numero == null ? "" : numero;
        return n.length() <= 4 ? "…" : "…" + n.substring(n.length() - 4);
    }

    /** Numéro de la carte SIM de la tablette (souvent vide : Android ne le lit pas sur toutes les cartes). */
    @SuppressWarnings("MissingPermission")
    static String numeroTablette(Context c) {
        try {
            TelephonyManager tm = (TelephonyManager) c.getSystemService(Context.TELEPHONY_SERVICE);
            if (tm == null || tm.getSimState() != TelephonyManager.SIM_STATE_READY) return "";
            String n = tm.getLine1Number();
            if (n == null || n.isEmpty()) {
                android.telephony.SubscriptionManager sm = (android.telephony.SubscriptionManager)
                        c.getSystemService(Context.TELEPHONY_SUBSCRIPTION_SERVICE);
                java.util.List<android.telephony.SubscriptionInfo> subs = sm == null ? null : sm.getActiveSubscriptionInfoList();
                if (subs != null && !subs.isEmpty()) {
                    n = Build.VERSION.SDK_INT >= 33 ? sm.getPhoneNumber(subs.get(0).getSubscriptionId()) : subs.get(0).getNumber();
                }
            }
            return n == null ? "" : composer(n).isEmpty() ? n.replaceAll("[^0-9+]", "") : composer(n);
        } catch (Exception e) {
            return "";
        }
    }
}
