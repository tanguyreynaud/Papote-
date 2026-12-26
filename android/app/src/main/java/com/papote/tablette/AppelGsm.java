package com.papote.tablette;

import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.telecom.Call;
import android.telecom.CallAudioState;
import android.telecom.DisconnectCause;
import android.telecom.InCallService;
import android.telecom.VideoProfile;
import android.util.Log;

import org.json.JSONObject;

/**
 * L'appel téléphonique en cours (Papote = application Téléphone de la tablette, voir {@link Telephone}).
 * Android nous confie chaque appel de la carte SIM : on le dit à l'écran Papote (MainActivity → page :
 * Papote.onGsm({etat, sortant, numero, uid, name, cause})), qui sonne, montre la photo du proche et
 * laisse Mamie décrocher ou raccrocher avec un gros bouton. Jamais de décroché automatique.
 * Pendant l'appel, le son sort toujours par le haut-parleur.
 *
 * Un seul appel à la fois : un deuxième appel entrant pendant une conversation est refusé.
 */
public class AppelGsm extends InCallService {
    private static final String TAG = "Papote";

    interface Ecouteur { void onGsm(JSONObject etat); }

    private static Call courant;
    private static Ecouteur ecouteur;
    private static Object proprietaire;
    private static JSONObject dernierEtat;
    private static boolean sortant;
    private static boolean finPubliee; // « fin » une seule fois par appel (DISCONNECTED, puis onCallRemoved)

    /**
     * La page de cette activité reçoit les états GSM. Après une mise à jour ou une relance du
     * kiosque, Android garde un moment deux MainActivity : la plus récente écoute, et la
     * destruction de l'ancienne (oublier) ne doit pas lui retirer l'écoute.
     */
    static void ecouter(Object qui, Ecouteur e) {
        proprietaire = qui;
        ecouteur = e;
        if (e != null && dernierEtat != null) e.onGsm(dernierEtat);
    }

    /** Retire l'écoute, seulement si c'est encore celle de cette activité. */
    static void oublier(Object qui) {
        if (proprietaire != qui) return;
        proprietaire = null;
        ecouteur = null;
    }

    /** Pour les tests : un état reçu du téléphone. */
    static void simuler(JSONObject etat) {
        dernierEtat = etat;
        Ecouteur e = ecouteur;
        if (e != null) e.onGsm(etat);
    }

    static boolean enCours() {
        return courant != null;
    }

    /** L'appel en cours tel que la page peut le reprendre ; {} s'il n'y a plus d'appel. */
    static JSONObject etat() {
        return dernierEtat == null || courant == null ? new JSONObject() : dernierEtat;
    }

    /** L'appel en cours passe en 2G ou 3G (vu chez Mamie le 25/12 : CALL_NETWORK_TYPE = 15, HSPA+). */
    static boolean reseauLent() {
        Call c = courant;
        try {
            Call.Details d = c == null ? null : c.getDetails();
            android.os.Bundle b = d == null ? null : d.getExtras();
            return b != null && reseauLent(b.getInt(android.telecom.TelecomManager.EXTRA_CALL_NETWORK_TYPE, 0));
        } catch (Exception e) {
            return false;
        }
    }

    /** 0 : inconnu (délai court gardé) ; 4G, 5G et Wi-Fi : l'appel sonne vite ; le reste : 2G ou 3G. */
    static boolean reseauLent(int type) {
        return type != android.telephony.TelephonyManager.NETWORK_TYPE_UNKNOWN
                && type != android.telephony.TelephonyManager.NETWORK_TYPE_LTE
                && type != android.telephony.TelephonyManager.NETWORK_TYPE_IWLAN
                && type != android.telephony.TelephonyManager.NETWORK_TYPE_NR;
    }

    static boolean decrocher() {
        Call c = courant;
        if (c == null || c.getState() != Call.STATE_RINGING) return false;
        c.answer(VideoProfile.STATE_AUDIO_ONLY);
        return true;
    }

    static boolean raccrocher() {
        Call c = courant;
        if (c == null) return false;
        if (c.getState() == Call.STATE_RINGING) c.reject(false, null);
        else c.disconnect();
        verifierRaccroche(c, 1);
        return true;
    }

    // Garde-fou (Tanguy, T-003, 13/11 : « le son de mon téléphone sortait encore après avoir raccroché sur
    // la tablette », non reproduit, Android disait l'appel fini en 1 s) : 3 s après « Raccrocher », un appel
    // pas encore terminé est raccroché de nouveau, et c'est noté pour Papote. Chez Mamie, une ligne ne doit
    // jamais rester ouverte.
    static final long VERIF_RACCROCHE_MS = 3_000;
    static boolean encoreOuvert(int etat) {
        return etat != Call.STATE_DISCONNECTED && etat != Call.STATE_DISCONNECTING;
    }

    private static void verifierRaccroche(Call c, int essai) {
        new android.os.Handler(android.os.Looper.getMainLooper()).postDelayed(() -> {
            try {
                if (!encoreOuvert(c.getState())) return;
                Log.w(TAG, "Appel toujours ouvert " + VERIF_RACCROCHE_MS / 1000 + " s après Raccrocher (essai " + essai + ")");
                if (instance != null) Journal.urgent(instance, "GARDE-FOU : appel téléphone toujours ouvert après « Raccrocher », raccroché de nouveau (" + essai + ")");
                c.disconnect();
                if (essai < 3) verifierRaccroche(c, essai + 1);
            } catch (Exception e) {
                Log.w(TAG, "Vérification du raccroché", e);
            }
        }, VERIF_RACCROCHE_MS);
    }

    private static AppelGsm instance;

    @Override
    public void onCreate() {
        super.onCreate();
        instance = this;
    }

    @Override
    public void onDestroy() {
        if (instance == this) instance = null;
        super.onDestroy();
    }

    private final Call.Callback callback = new Call.Callback() {
        @Override
        public void onStateChanged(Call call, int state) {
            // Un appel déjà remplacé (raccroché puis rappel aussitôt, Tanguy 13/11) ne parle plus à l'écran :
            // son « fin » tardif fermait l'écran du nouvel appel, qui continuait en fond.
            noterDiag(call, "état " + state);
            if (!estLAppelSuivi(call, courant)) return;
            if (state == Call.STATE_ACTIVE) hautParleur();
            publier(call);
        }

        // Essai (fil SOS, 13/11) : le réseau dit-il « appel renvoyé » (messagerie) ? Journal seulement.
        @Override
        public void onConnectionEvent(Call call, String event, android.os.Bundle extras) {
            noterDiag(call, "événement " + event + " " + texte(extras));
        }
    };

    /** Diagnostic des appels (journal seulement, aucun changement de comportement). */
    private void noterDiag(Call call, String quoi) {
        try {
            Call.Details d = call.getDetails();
            String ext = d == null ? "" : texte(d.getExtras()) + " intent=" + texte(d.getIntentExtras());
            Journal.log(this, "DIAG appel " + System.currentTimeMillis() + " " + quoi + " " + ext);
        } catch (Exception e) {
            Log.w(TAG, "Diagnostic d'appel", e);
        }
    }

    private static String texte(android.os.Bundle b) {
        if (b == null) return "{}";
        StringBuilder sb = new StringBuilder("{");
        for (String k : b.keySet()) {
            Object v = b.get(k);
            if (k.toLowerCase().contains("number") || k.toLowerCase().contains("handle")) v = "…";
            sb.append(k).append('=').append(v).append(", ");
        }
        return sb.append('}').toString();
    }

    /** Seul l'appel suivi (le plus récent) met l'écran à jour. */
    static boolean estLAppelSuivi(Object appel, Object suivi) {
        return appel != null && appel == suivi;
    }

    @Override
    public void onCallAdded(Call call) {
        super.onCallAdded(call);
        noterDiag(call, "ajouté, état " + call.getState());
        if (call.getState() != Call.STATE_RINGING && Repondeur.codeDeService(numero(call))) {
            // ##002# composé par Repondeur : un code de service remis au réseau, pas un appel de Mamie. Rien à
            // l'écran, jamais « déjà en ligne » pour un vrai appel ; Android le termine aussitôt (DIALED_MMI).
            suivreCode(call);
            return;
        }
        if (courant != null && courant != call && !encoreOuvert(courant.getState())) {
            // L'appel d'avant se termine encore (raccroché juste avant de rappeler) : ce n'est pas « déjà
            // en ligne ». On le lâche, le nouvel appel devient l'appel suivi.
            try { courant.unregisterCallback(callback); } catch (Exception ignored) { }
            courant = null;
        }
        if (courant != null && courant != call) {
            // Déjà en ligne : le deuxième appel est refusé (l'appelant entend « occupé »).
            Journal.log(this, "Appel téléphone pendant un appel : refusé");
            try { if (call.getState() == Call.STATE_RINGING) call.reject(false, null); else call.disconnect(); } catch (Exception ignored) { }
            return;
        }
        courant = call;
        finPubliee = false;
        sortant = call.getState() != Call.STATE_RINGING;
        call.registerCallback(callback);
        hautParleur();
        // L'écran Papote revient devant (il y est déjà en kiosque, mais pas après « unlock »).
        try {
            Intent i = new Intent(this, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
            startActivity(i);
        } catch (Exception e) {
            Log.w(TAG, "Écran d'appel", e);
        }
        publier(call);
    }

    private static String numero(Call call) {
        try {
            Call.Details d = call.getDetails();
            Uri handle = d == null ? null : d.getHandle();
            return handle == null ? "" : handle.getSchemeSpecificPart();
        } catch (Exception e) {
            return "";
        }
    }

    /** Faux appel d'un code de service : sa fin au journal (cause d'Android), raccroché s'il traîne. */
    private void suivreCode(Call call) {
        final String code = numero(call);
        call.registerCallback(new Call.Callback() {
            @Override
            public void onStateChanged(Call c, int state) {
                if (state != Call.STATE_DISCONNECTED) return;
                Call.Details d = c.getDetails();
                DisconnectCause dc = d == null ? null : d.getDisconnectCause();
                Journal.log(AppelGsm.this, "Code de service " + code + " terminé par Android"
                        + (dc == null ? "" : " (" + dc.getCode() + (dc.getReason() == null ? "" : ", " + dc.getReason()) + ")"));
                try { c.unregisterCallback(this); } catch (Exception ignored) { }
            }
        });
        new android.os.Handler(android.os.Looper.getMainLooper()).postDelayed(() -> {
            try {
                if (encoreOuvert(call.getState())) {
                    Journal.log(this, "Code de service " + code + " encore ouvert : raccroché");
                    call.disconnect();
                }
            } catch (Exception e) {
                Log.w(TAG, "Code de service", e);
            }
        }, Repondeur.FIN_CODE_MS);
    }

    @Override
    public void onCallRemoved(Call call) {
        super.onCallRemoved(call);
        try { call.unregisterCallback(callback); } catch (Exception ignored) { }
        if (call != courant) return;
        call.unregisterCallback(callback);
        courant = null;
        publier(call);
        dernierEtat = null;
    }

    @Override
    public void onCallAudioStateChanged(CallAudioState audioState) {
        super.onCallAudioStateChanged(audioState);
        if (courant != null && audioState.getRoute() != CallAudioState.ROUTE_SPEAKER
                && (audioState.getSupportedRouteMask() & CallAudioState.ROUTE_SPEAKER) != 0) {
            hautParleur();
        } else if (courant != null) {
            CallAudio.volumeAppel(this); // sur le haut-parleur : au volume réglé par la famille
        }
    }

    private void hautParleur() {
        try { setAudioRoute(CallAudioState.ROUTE_SPEAKER); } catch (Exception e) { Log.w(TAG, "Haut-parleur", e); }
    }

    private void publier(Call call) {
        JSONObject etat = new JSONObject();
        try {
            Call.Details d = call.getDetails();
            Uri handle = d == null ? null : d.getHandle();
            String numero = handle == null ? "" : handle.getSchemeSpecificPart();
            int state = call.getState();
            String nom;
            switch (state) {
                case Call.STATE_RINGING: nom = "sonne"; break;         // un proche appelle
                case Call.STATE_DIALING:
                case Call.STATE_CONNECTING:
                case Call.STATE_NEW:
                case Call.STATE_SELECT_PHONE_ACCOUNT: nom = "appel"; break; // Mamie appelle, ça sonne chez le proche
                case Call.STATE_ACTIVE: nom = "enLigne"; break;
                case Call.STATE_HOLDING: nom = "enLigne"; break;
                case Call.STATE_DISCONNECTED:
                case Call.STATE_DISCONNECTING: nom = "fin"; break;
                default: nom = "appel";
            }
            if ("fin".equals(nom)) {
                if (finPubliee) return;
                finPubliee = true;
            }
            etat.put("etat", nom).put("sortant", sortant).put("numero", numero);
            // Appel du 15 : la page le reconnaît même après une relance (jamais raccroché tout seul).
            if (sortant && Telephone.estUrgence(getApplicationContext(), numero)) etat.put("urgence", true);
            JSONObject proche = Telephone.proche(getApplicationContext(), numero);
            if (proche != null) etat.put("uid", proche.optString("uid")).put("name", proche.optString("name"));
            if (nom.equals("fin")) {
                DisconnectCause dc = d == null ? null : d.getDisconnectCause();
                int code = dc == null ? DisconnectCause.UNKNOWN : dc.getCode();
                String cause;
                switch (code) {
                    case DisconnectCause.BUSY: cause = "occupe"; break;
                    case DisconnectCause.MISSED: cause = "manque"; break;
                    case DisconnectCause.REJECTED: cause = "refuse"; break;
                    case DisconnectCause.ERROR:
                    case DisconnectCause.RESTRICTED:
                    case DisconnectCause.CANCELED: cause = "erreur"; break;
                    case DisconnectCause.REMOTE: cause = "raccroche"; break;
                    case DisconnectCause.LOCAL: cause = "raccroche"; break;
                    default: cause = "fin";
                }
                etat.put("cause", cause);
                Journal.log(this, "Appel téléphone " + (sortant ? "vers " : "de ") + Telephone.masquer(numero) + " : " + cause
                        + (dc != null && dc.getReason() != null ? " (" + dc.getReason() + ")" : ""));
            } else if (state == Call.STATE_RINGING) {
                Journal.log(this, "Appel téléphone de " + (proche != null ? proche.optString("name") : Telephone.masquer(numero)));
            }
        } catch (Exception e) {
            Log.w(TAG, "État de l'appel", e);
        }
        dernierEtat = etat;
        Ecouteur e = ecouteur;
        if (e != null) e.onGsm(etat);
    }

    /** Pour les tests : l'appel en cours, s'il y en a un. */
    static Call appelEnCours() {
        return courant;
    }

    static Context contexte(InCallService s) {
        return s.getApplicationContext();
    }
}
