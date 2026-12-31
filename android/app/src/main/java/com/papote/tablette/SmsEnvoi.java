package com.papote.tablette;

import android.app.Activity;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Handler;
import android.os.Looper;
import android.telephony.SmsManager;
import android.util.Log;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicInteger;

/**
 * SMS envoyés par la carte SIM, avec l'accusé d'envoi d'Android (18/12, faille 11 : avant, « envoyé » voulait seulement
 * dire « confié au téléphone »). Le réseau dit si chaque morceau du SMS est parti. Passe par le réseau téléphonique :
 * on le sait même sans internet.
 *
 * Pas parti (décision Tanguy, 18/12) : les appels du SOS partent quand même (rien ici ne les retient) ; un nouvel essai
 * 10 s après ; puis un essai par minute pendant 30 minutes, ce qui le fait partir au retour du réseau. Chaque échec et
 * chaque envoi réussi vont au journal. La tablette ne dit « la famille a reçu votre SOS » qu'une fois le SMS parti.
 * On ne garde que « parti ou pas » : l'accusé « remis au téléphone » dépend trop de l'opérateur.
 */
public final class SmsEnvoi extends BroadcastReceiver {
    static final String ACTION = "com.papote.tablette.SMS_ENVOYE";
    static final long REESSAI_MS = 10_000;
    static final long REESSAIS_PENDANT_MS = 30 * 60_000L;
    static final String A_REFAIRE = "smsARefaire";

    /** Un SMS vers un numéro, découpé en morceaux par Android. */
    static final class Lot {
        final String id, numero, texte;
        final boolean sos;
        final long depuis;
        int essai, parts, ok, ko;
        Lot(String id, String numero, String texte, boolean sos, long depuis) {
            this.id = id; this.numero = numero; this.texte = texte; this.sos = sos; this.depuis = depuis;
        }
    }

    private static final Map<String, Lot> lots = new ConcurrentHashMap<>();
    private static final AtomicInteger suivant = new AtomicInteger((int) (System.currentTimeMillis() & 0xffff) * 100);
    /** SOS en cours : « attente » tant qu'aucun SMS n'a été pris par le réseau, puis « parti » ; « echec » si aucun. */
    private static volatile String etatSos = "";
    private static volatile int sosEnCours = 0;
    /** Dernier SOS : SMS à envoyer et SMS partis, pour le journal (« parti à 3 sur 5 »). */
    private static volatile int sosTotal = 0, sosPartis = 0;

    /** Bilan d'un lot quand tous ses morceaux ont répondu : « attente », « parti » ou « echec ». */
    static String bilan(int parts, int ok, int ko) {
        if (parts <= 0 || ok + ko < parts) return "attente";
        return ko == 0 ? "parti" : "echec";
    }

    /** Encore un essai par minute pour ce SMS (après celui des 10 s) ? */
    static boolean encoreAReessayer(long depuis, long maintenant) {
        return maintenant - depuis < REESSAIS_PENDANT_MS;
    }

    static String etatSos() {
        return etatSos;
    }

    /**
     * Confie les SMS au téléphone. true si au moins un a été confié (l'accusé arrive ensuite). sos : le SMS d'alerte
     * du SOS, dont l'état est lu par la page (etatSos).
     */
    static boolean envoyer(Context context, java.util.List<String> numeros, String texte, boolean sos) {
        Context app = context.getApplicationContext();
        if (sos) { etatSos = "attente"; sosEnCours = 0; sosTotal = numeros.size(); sosPartis = 0; }
        boolean confie = false;
        long now = System.currentTimeMillis();
        for (String numero : numeros) {
            Lot lot = new Lot(String.valueOf(suivant.incrementAndGet()), numero, texte, sos, now);
            if (sos) sosEnCours++;
            if (essayer(app, lot)) confie = true;
        }
        if (sos && !confie) etatSos = "echec";
        return confie;
    }

    @SuppressWarnings("deprecation")
    private static boolean essayer(Context app, Lot lot) {
        lot.essai++;
        lot.ok = 0;
        lot.ko = 0;
        try {
            SmsManager sms = SmsManager.getDefault();
            ArrayList<String> morceaux = sms.divideMessage(lot.texte);
            lot.parts = morceaux.size();
            ArrayList<PendingIntent> accuses = new ArrayList<>();
            for (int i = 0; i < morceaux.size(); i++) {
                Intent in = new Intent(app, SmsEnvoi.class).setAction(ACTION).putExtra("lot", lot.id); // explicite : le récepteur n'a pas de filtre
                accuses.add(PendingIntent.getBroadcast(app, suivant.incrementAndGet(), in,
                        PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_ONE_SHOT));
            }
            lots.put(lot.id, lot);
            sms.sendMultipartTextMessage(lot.numero, null, morceaux, accuses, null);
            return true;
        } catch (Exception e) {
            Log.w("Papote", "SMS vers " + Telephone.masquer(lot.numero), e);
            lots.remove(lot.id);
            fini(app, lot, false, "refusé par le téléphone");
            return false;
        }
    }

    @Override
    public void onReceive(Context context, Intent intent) {
        Lot lot = lots.get(String.valueOf(intent.getStringExtra("lot")));
        if (lot == null) return;
        String b;
        synchronized (lot) {
            if (getResultCode() == Activity.RESULT_OK) lot.ok++; else lot.ko++;
            b = bilan(lot.parts, lot.ok, lot.ko);
        }
        if ("attente".equals(b)) return;
        lots.remove(lot.id);
        fini(context.getApplicationContext(), lot, "parti".equals(b), "code " + getResultCode());
    }

    private static void fini(Context app, Lot lot, boolean parti, String raison) {
        String quoi = lot.sos ? "SMS de SOS" : "SMS";
        if (parti) {
            Journal.log(app, quoi + " parti vers " + Telephone.masquer(lot.numero) + (lot.essai > 1 ? " (essai " + lot.essai + ")" : ""));
            // Un seul SMS parti suffit pour « La famille a reçu votre SOS » (Tanguy, 18/12) ; les autres sont retentés.
            if (lot.sos) {
                etatSos = "parti";
                sosPartis++;
                Journal.log(app, "SMS de SOS : parti à " + sosPartis + " sur " + sosTotal);
            }
            return;
        }
        Journal.log(app, quoi + " pas parti vers " + Telephone.masquer(lot.numero) + " (" + raison + ", essai " + lot.essai + ")");
        if (lot.sos && --sosEnCours <= 0 && !"parti".equals(etatSos)) etatSos = "echec";
        if (lot.essai == 1) {
            if (lot.sos) sosEnCours++;
            new Handler(Looper.getMainLooper()).postDelayed(() -> essayer(app, lot), REESSAI_MS); // un échec y est noté
        } else if (encoreAReessayer(lot.depuis, System.currentTimeMillis())) {
            garder(app, lot);
        } else {
            Journal.log(app, quoi + " abandonné vers " + Telephone.masquer(lot.numero) + " : pas parti en 30 minutes");
        }
    }

    // SMS à refaire chaque minute (au retour du réseau) : gardés dans les préférences, au cas où l'appli redémarre.
    private static synchronized void garder(Context app, Lot lot) {
        SharedPreferences p = app.getSharedPreferences("papote", Context.MODE_PRIVATE);
        try {
            JSONArray a = new JSONArray(p.getString(A_REFAIRE, "[]"));
            a.put(new JSONObject().put("numero", lot.numero).put("texte", lot.texte).put("sos", lot.sos)
                    .put("depuis", lot.depuis).put("essai", lot.essai));
            p.edit().putString(A_REFAIRE, a.toString()).apply();
        } catch (Exception ignored) { }
    }

    /** Chaque minute (SmsAlert.check) : refait les SMS pas encore partis. */
    static synchronized void reessayer(Context context) {
        Context app = context.getApplicationContext();
        SharedPreferences p = app.getSharedPreferences("papote", Context.MODE_PRIVATE);
        String garde = p.getString(A_REFAIRE, "[]");
        if ("[]".equals(garde)) return;
        p.edit().putString(A_REFAIRE, "[]").apply();
        try {
            JSONArray a = new JSONArray(garde);
            for (int i = 0; i < a.length(); i++) {
                JSONObject o = a.getJSONObject(i);
                Lot lot = new Lot(String.valueOf(suivant.incrementAndGet()), o.getString("numero"), o.getString("texte"),
                        o.optBoolean("sos"), o.optLong("depuis"));
                lot.essai = o.optInt("essai", 2);
                if (lot.sos) sosEnCours++;
                essayer(app, lot);
            }
        } catch (Exception ignored) { }
    }
}
