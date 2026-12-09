package com.papote.tablette;

import android.annotation.SuppressLint;
import android.content.Context;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.telecom.TelecomManager;
import android.telephony.ServiceState;
import android.telephony.SubscriptionInfo;
import android.telephony.SubscriptionManager;
import android.telephony.TelephonyManager;
import android.util.Log;

import java.util.List;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;

/**
 * Pas de répondeur sur la ligne de la tablette (Tanguy, 19/11) : un proche qui appelle Mamie ne tombe jamais
 * sur une messagerie que personne n'écoutera. Le répondeur des opérateurs français (Orange/Sosh, SFR, Free,
 * Bouygues) est un renvoi d'appel « si pas de réponse / injoignable / occupé » vers la messagerie : le code
 * réseau standard ##002# (GSM 02.30, effacement de tous les renvois conditionnels) le coupe chez tous.
 *
 * Deux façons de l'envoyer, sans écran ni coût :
 *  1. TelephonyManager.sendUssdRequest : Android le traite comme un code de service (GsmMmiCode / ImsPhoneMmiCode)
 *     et rend la réponse du réseau (accepté / refusé). Mais cette API est faite pour l'USSD (*123#), pas pour les
 *     services supplémentaires (renvois ##…#, 3GPP TS 22.030) : quand la carte est inscrite en VoLTE, Android
 *     l'envoie par l'IMS (GsmCdmaPhone.handleUssdRequest : « IMS en service OU Ut actif »), donc par Ut/XCAP pour un
 *     renvoi. Orange/Sosh répond « refusé » à chaque essai (T-003, 05/12), sans doute pour cette raison.
 *  2. Si le réseau refuse (ou ne répond pas) : le code est « composé » comme sur le clavier d'un téléphone
 *     (TelecomManager.placeCall, tel:##002#, Papote est l'application Téléphone). Android le reconnaît comme code
 *     de service, sans appel ni communication, et ne passe par l'IMS que si Ut est actif (GsmCdmaPhone.dial) :
 *     sinon par le réseau classique, comme depuis le clavier de n'importe quel téléphone. La réponse n'est alors pas
 *     rendue à l'appli : Android l'affiche dans une fenêtre du système (« Transfert d'appel : effacement
 *     réussi », bouton OK), et le mode kiosque ne l'empêche PAS (vu sur T-003 le 09/12, à l'allumage, restée
 *     par-dessus Papote). Mamie ne doit jamais la voir, donc :
 *       - le code n'est composé QUE pendant « Installer la carte SIM » (ordre de l'admin, tablette chez Tanguy,
 *         qui touche OK), jamais tout seul chez Mamie ;
 *       - l'état « envoye » vaut « fait » pour cette carte : il n'est plus jamais renvoyé (avant : chaque jour,
 *         donc la fenêtre chaque jour).
 *  - pendant « Installer la carte SIM » (SimTest, ordre de l'admin) : résultat dans pairings/{code}.simTest.repondeur ;
 *  - ensuite, sur une tablette dont la carte n'a ni « ok » ni « envoye » : la voie sans fenêtre seule
 *    (sendUssdRequest), au plus une fois par jour, jamais pendant un appel.
 * Ce n'est pas le répondeur des proches : le SOS, qui appelle leurs portables, n'est pas touché.
 */
final class Repondeur {
    private static final String TAG = "Papote";
    static final String CODE = "##002#";
    /** Réponse du réseau attendue au plus ce temps par essai. */
    static final long ATTENTE_MS = 15_000;
    static final int ESSAIS = 2;
    static final long ENTRE_ESSAIS_MS = 5_000;
    /** Pas encore « ok » : nouvel essai au plus une fois par jour. */
    static final long REESSAI_MS = 24 * 3600_000L;
    /** Code interne : pas de réponse d'Android dans le délai. */
    static final int DELAI = -999;
    /** Code remis au réseau par le composeur : le réseau ne dit pas à l'appli s'il l'a accepté. */
    static final String ENVOYE = "envoye";
    /** Le faux appel du code (AppelGsm) est raccroché s'il traîne encore après ce temps. */
    static final long FIN_CODE_MS = 20_000;

    static final String PREF_ETAT = "repondeurEtat";   // "ok" ou la raison du dernier échec
    static final String PREF_ESSAI = "repondeurEssai"; // heure murale du dernier essai
    static final String PREF_CARTE = "repondeurCarte"; // ICCID de la carte coupée (nouvelle carte : à refaire)

    private static final AtomicBoolean enCours = new AtomicBoolean(false);
    private static volatile long derniereVerif;

    private Repondeur() { }

    static final class Resultat {
        boolean ok;
        int essais;
        String raison; // null si ok : refuse, indisponible, delai, sans-permission, sans-reseau, occupe, erreur, envoye
    }

    // ---------- Décisions (sans Android, testées dans RepondeurTest) ----------

    /** Raison d'un échec d'après le code rendu par Android (onReceiveUssdResponseFailed). */
    static String raison(int code) {
        if (code == DELAI) return "delai";
        if (code == TelephonyManager.USSD_ERROR_SERVICE_UNAVAIL) return "indisponible";
        if (code == TelephonyManager.USSD_RETURN_FAILURE) return "refuse";
        return "erreur";
    }

    /** Un échec qui ne changera pas en réessayant tout de suite (le réseau a répondu non, ou pas de droit). */
    static boolean definitif(String raison) {
        return "refuse".equals(raison) || "sans-permission".equals(raison);
    }

    /**
     * Après un échec de sendUssdRequest, faut-il composer le code (placeCall) ? Oui quand le réseau a dit non ou
     * n'a pas répondu par cette voie ; non sans droit d'appel, sans réseau, ou pendant un appel.
     */
    static boolean parLeComposeur(String raison) {
        return "refuse".equals(raison) || "indisponible".equals(raison) || "delai".equals(raison) || "erreur".equals(raison);
    }

    /**
     * Numéro d'un code de service (##002#, *#61#…) et pas d'un vrai numéro : AppelGsm ne le montre pas comme un
     * appel de Mamie. Un numéro de téléphone ne contient jamais « # ».
     */
    static boolean codeDeService(String numero) {
        return numero != null && numero.length() >= 3 && numero.endsWith("#")
                && (numero.startsWith("#") || numero.startsWith("*"));
    }

    /** Faut-il (re)couper le répondeur maintenant ? Carte coupée = celle d'aujourd'hui avec « ok ». */
    static boolean aFaire(String etat, String carteCoupee, String carte, long dernierEssai, long maintenant) {
        if ("ok".equals(etat)) {
            // Déjà coupé : seulement si une autre carte est dans la tablette (tout de suite).
            return carte != null && !carte.isEmpty() && !carte.equals(carteCoupee);
        }
        if (ENVOYE.equals(etat)) {
            // Code déjà composé pour cette carte : jamais renvoyé (chaque envoi ouvre une fenêtre du système).
            // Carte inconnue (état gardé d'une version d'avant) : c'est celle d'aujourd'hui.
            return carte != null && !carte.isEmpty() && carteCoupee != null && !carteCoupee.isEmpty()
                    && !carte.equals(carteCoupee);
        }
        return dernierEssai <= 0 || dernierEssai > maintenant || maintenant - dernierEssai >= REESSAI_MS;
    }

    // ---------- Sur la tablette ----------

    /**
     * Coupe le répondeur : jusqu'à 2 essais par sendUssdRequest (la réponse du réseau à chacun), puis, si le réseau
     * a refusé par cette voie, le code composé (« envoye »). Bloquant (jamais sur le fil principal) ; garde le
     * résultat pour les essais suivants et le note au journal.
     */
    static Resultat couper(Context c) {
        return couper(c, true);
    }

    /**
     * composeur : le code peut être composé si la voie sans fenêtre est refusée. Vrai seulement pendant
     * « Installer la carte SIM » (la fenêtre du système s'ouvre alors chez Tanguy, pas chez Mamie).
     */
    static Resultat couper(Context c, boolean composeur) {
        Resultat r = new Resultat();
        if (!enCours.compareAndSet(false, true)) {
            r.raison = "occupe";
            return r;
        }
        try {
            r = essayer(c, composeur);
            garder(c, r);
            Journal.log(c, r.ok ? "Répondeur de la carte SIM coupé (" + CODE + ", " + r.essais + " essai(s))"
                    : ENVOYE.equals(r.raison) ? "Répondeur de la carte SIM : " + CODE + " remis au réseau, réponse inconnue (" + r.essais + " essai(s))"
                    : "Répondeur de la carte SIM pas coupé (" + r.raison + ", " + r.essais + " essai(s))");
            return r;
        } finally {
            enCours.set(false);
        }
    }

    @SuppressLint("MissingPermission")
    private static Resultat essayer(Context c, boolean composeur) {
        Resultat r = new Resultat();
        if (c.checkSelfPermission(android.Manifest.permission.CALL_PHONE) != PackageManager.PERMISSION_GRANTED) {
            r.raison = "sans-permission";
            return r;
        }
        TelephonyManager tm = (TelephonyManager) c.getSystemService(Context.TELEPHONY_SERVICE);
        if (tm == null || tm.getSimState() != TelephonyManager.SIM_STATE_READY) {
            r.raison = "sans-reseau";
            return r;
        }
        Handler principal = new Handler(Looper.getMainLooper());
        for (int i = 0; i < ESSAIS; i++) {
            if (i > 0) android.os.SystemClock.sleep(ENTRE_ESSAIS_MS);
            if (AppelGsm.enCours()) { r.raison = "occupe"; break; }
            r.essais++;
            final int[] code = {DELAI};
            final boolean[] ok = {false};
            final CountDownLatch fini = new CountDownLatch(1);
            try {
                tm.sendUssdRequest(CODE, new TelephonyManager.UssdResponseCallback() {
                    @Override
                    public void onReceiveUssdResponse(TelephonyManager t, String requete, CharSequence reponse) {
                        ok[0] = true;
                        Log.i(TAG, "Répondeur : réponse du réseau « " + reponse + " »");
                        fini.countDown();
                    }

                    @Override
                    public void onReceiveUssdResponseFailed(TelephonyManager t, String requete, int echec) {
                        code[0] = echec;
                        fini.countDown();
                    }
                }, principal);
                fini.await(ATTENTE_MS, TimeUnit.MILLISECONDS);
            } catch (Exception e) {
                Log.w(TAG, "Répondeur", e);
                code[0] = Integer.MIN_VALUE;
            }
            if (ok[0]) {
                r.ok = true;
                r.raison = null;
                return r;
            }
            r.raison = raison(code[0]);
            if (definitif(r.raison)) break;
        }
        if (composeur && parLeComposeur(r.raison) && !AppelGsm.enCours()) composer(c, r);
        return r;
    }

    /**
     * Le code composé comme sur un clavier (voir l'en-tête) : Android l'envoie au réseau comme code de service,
     * sans appel. L'appli n'a pas la réponse du réseau : « envoye ». Une erreur d'Android garde la raison d'avant.
     */
    @SuppressLint("MissingPermission")
    private static void composer(Context c, Resultat r) {
        try {
            TelecomManager tel = (TelecomManager) c.getSystemService(Context.TELECOM_SERVICE);
            if (tel == null) return;
            r.essais++;
            tel.placeCall(Uri.fromParts("tel", CODE, null), new Bundle());
            Log.i(TAG, "Répondeur : " + CODE + " composé (refus par sendUssdRequest : " + r.raison + ")");
            Journal.log(c, "Répondeur : " + CODE + " refusé par la voie USSD (" + r.raison + "), composé comme sur un clavier");
            r.raison = ENVOYE;
        } catch (Exception e) {
            Log.w(TAG, "Répondeur : code non composé", e);
            Journal.log(c, "Répondeur : " + CODE + " non composé (" + e + ")");
        }
    }

    private static void garder(Context c, Resultat r) {
        SharedPreferences p = c.getSharedPreferences("papote", Context.MODE_PRIVATE);
        SharedPreferences.Editor e = p.edit()
                .putString(PREF_ETAT, r.ok ? "ok" : r.raison == null ? "erreur" : r.raison)
                .putLong(PREF_ESSAI, System.currentTimeMillis());
        if (r.ok || ENVOYE.equals(r.raison)) e.putString(PREF_CARTE, carte(c));
        e.apply();
    }

    /**
     * Toutes les minutes (Gardien, chien de garde) : une tablette dont le répondeur n'est pas encore coupé
     * essaie, sur un fil à part, au plus une fois par jour, carte inscrite au réseau et sans appel en cours.
     */
    @SuppressLint("MissingPermission")
    static void peutEtre(Context c, boolean maintenance) {
        long maintenant = android.os.SystemClock.uptimeMillis();
        if (maintenant - derniereVerif < 60_000 && derniereVerif != 0) return; // une fois par minute suffit
        derniereVerif = maintenant;
        // Ni pendant un appel, ni pendant un SOS (entre deux appels du SOS, le code occuperait la ligne 15 s).
        if (maintenance || enCours.get() || AppelGsm.enCours() || MainActivity.occupee()) return;
        SharedPreferences p = c.getSharedPreferences("papote", Context.MODE_PRIVATE);
        try {
            TelephonyManager tm = (TelephonyManager) c.getSystemService(Context.TELEPHONY_SERVICE);
            if (tm == null || tm.getSimState() != TelephonyManager.SIM_STATE_READY) return;
            ServiceState ss = tm.getServiceState();
            if (ss == null || ss.getState() != ServiceState.STATE_IN_SERVICE) return;
            // Réseau étranger (zone frontalière) : rien n'est envoyé, comme pour « Installer la carte SIM ».
            if (ss.getRoaming()) return;
        } catch (Exception e) {
            return;
        }
        String etat = p.getString(PREF_ETAT, "");
        String carte = carte(c);
        // « envoye » gardé d'une version d'avant, sans carte notée : c'est la carte d'aujourd'hui.
        if (ENVOYE.equals(etat) && p.getString(PREF_CARTE, "").isEmpty() && !carte.isEmpty()) {
            p.edit().putString(PREF_CARTE, carte).apply();
        }
        if (!aFaire(etat, p.getString(PREF_CARTE, ""), carte,
                p.getLong(PREF_ESSAI, 0), System.currentTimeMillis())) return;
        // Noté avant le fil : pas deux départs si la vérification suivante arrive avant la fin.
        p.edit().putLong(PREF_ESSAI, System.currentTimeMillis()).apply();
        // Tout seul : jamais le code composé (sa fenêtre du système resterait devant Mamie).
        Thread t = new Thread(() -> couper(c, false), "papote-repondeur");
        t.setDaemon(true);
        t.start();
    }

    /** ICCID de la carte (vide si illisible). */
    @SuppressLint("MissingPermission")
    static String carte(Context c) {
        try {
            SubscriptionManager sm = (SubscriptionManager) c.getSystemService(Context.TELEPHONY_SUBSCRIPTION_SERVICE);
            List<SubscriptionInfo> subs = sm == null ? null : sm.getActiveSubscriptionInfoList();
            String id = subs == null || subs.isEmpty() ? null : subs.get(0).getIccId();
            return id == null ? "" : id;
        } catch (Exception e) {
            return "";
        }
    }
}
