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
 * Un seul appel à la fois : un deuxième appel entrant pendant une conversation est refusé. Une exception
 * (Tanguy, 25/12) : dans l'heure qui suit un appel du 15, un numéro qui n'est pas celui d'un proche est
 * sans doute le SAMU qui rappelle. Il sonne par-dessus la conversation ({@link #attente}) ; « Décrocher »
 * prend cet appel puis raccroche l'autre ; pas décroché, la conversation continue.
 * Deuxième exception (Tanguy, 13/11, codée le 26/12) : pendant un SOS, un proche qui rappelle passe. Si la tablette
 * est en train d'appeler quelqu'un d'autre, elle raccroche pour lui laisser la ligne ({@link #laisserLaPlace}) ;
 * si quelqu'un (ou un répondeur) a décroché depuis moins de 2 min 15, il sonne par-dessus comme le SAMU.
 */
public class AppelGsm extends InCallService {
    private static final String TAG = "Papote";

    interface Ecouteur { void onGsm(JSONObject etat); }

    private static volatile Call courant; // lu aussi par le fil de synchro (MainActivity.enAppel)
    private static Ecouteur ecouteur;
    private static Object proprietaire;
    private static JSONObject dernierEtat;
    private static boolean sortant;
    private static boolean finPubliee; // « fin » une seule fois par appel (DISCONNECTED, puis onCallRemoved)
    private static boolean rappel;     // l'appel suivi est sans doute le SAMU qui rappelle
    private static Call attente;       // le SAMU rappelle pendant la conversation « courant »
    private static boolean attenteRappel;   // l'appel en attente est sans doute le SAMU (sinon : un proche, pendant un SOS)
    private static boolean attenteDemandee; // « Décrocher » touché pour l'appel en attente

    // ---------- Un appel arrive alors qu'un autre existe déjà (sans Android, testé dans AppelGsmTest) ----------
    static final int REFUSER = 0, ATTENDRE = 1, REMPLACER = 2;

    /**
     * etatCourant : l'appel déjà là ; courantSecours : c'est le 15, ou le SAMU qui a rappelé (jamais dérangé) ;
     * nouveauRappel : le nouvel appel est sans doute le SAMU. Conversation : il sonne par-dessus. Appel qui sonne
     * encore, dans un sens ou dans l'autre : le SAMU prend sa place.
     */
    static int arbitrer(int etatCourant, boolean courantSecours, boolean nouveauRappel) {
        if (!nouveauRappel || courantSecours) return REFUSER;
        return etatCourant == Call.STATE_ACTIVE || etatCourant == Call.STATE_HOLDING ? ATTENDRE : REMPLACER;
    }

    // ---------- Un proche rappelle pendant un SOS ----------
    /** La page fait un SOS (dit par MainActivity.sosEnCours). */
    static volatile boolean sosPage;
    /** Même durée que SOS_REPONDU_MS (tablette.js) : en ligne depuis plus longtemps, un proche a vraiment répondu. */
    static final long SOS_REPONDU_MS = 135_000;
    /** Android ne laisse que 5 s pour répondre à un appel entrant (CallScreeningService). */
    static final long LAISSER_PLACE_MS = 3_000;

    /** Ce proche passe-t-il malgré l'appel déjà là ? Seulement pendant un SOS, et jamais par-dessus le 15. */
    static boolean procheAttendu(boolean sos, boolean appelSortant, boolean urgence, boolean enLigne, long depuisMs) {
        return sos && appelSortant && !urgence && (!enLigne || depuisMs < SOS_REPONDU_MS);
    }

    private static boolean procheAttendu(Context c, Call suivi) {
        if (suivi == null || rappel || attente != null) return false;
        int etat = suivi.getState();
        boolean enLigne = etat == Call.STATE_ACTIVE || etat == Call.STATE_HOLDING;
        Call.Details d = suivi.getDetails();
        long debut = d == null ? 0 : d.getConnectTimeMillis();
        return procheAttendu(sosPage, sortant, Telephone.estUrgence(c.getApplicationContext(), numero(suivi)), enLigne,
                enLigne && debut > 0 ? System.currentTimeMillis() - debut : 0);
    }

    /**
     * Un proche rappelle pendant que le SOS compose le numéro d'un autre. Android refuse de lui-même un appel qui
     * arrive pendant qu'on en compose un : la tablette raccroche donc le sien AVANT de laisser entrer ce proche
     * (BlockCalls, avant la sonnerie). suite : toujours appelée, une fois la ligne libre, 3 s au plus.
     */
    static void laisserLaPlace(Context c, JSONObject proche, Runnable suite) {
        Call avant = courant;
        boolean compose = avant != null && encoreOuvert(avant.getState())
                && avant.getState() != Call.STATE_ACTIVE && avant.getState() != Call.STATE_HOLDING
                && avant.getState() != Call.STATE_RINGING;
        if (!compose || !procheAttendu(c, avant)) { suite.run(); return; }
        Journal.log(c, "SOS : un proche rappelle, l'appel qui partait est raccroché pour le laisser entrer");
        Ecouteur e = ecouteur;
        // La page d'abord : elle n'appelle plus le proche suivant à la fin de cet appel.
        try {
            if (e != null) e.onGsm(new JSONObject().put("etat", "place").put("uid", proche.optString("uid")).put("name", proche.optString("name")));
        } catch (Exception ex) {
            Log.w(TAG, "Proche qui rappelle", ex);
        }
        try { avant.disconnect(); } catch (Exception ignored) { }
        attendreLigne(avant, suite, System.currentTimeMillis() + LAISSER_PLACE_MS);
    }

    private static void attendreLigne(Call avant, Runnable suite, long limite) {
        if (avant.getState() == Call.STATE_DISCONNECTED || System.currentTimeMillis() >= limite) { suite.run(); return; }
        new android.os.Handler(android.os.Looper.getMainLooper()).postDelayed(() -> attendreLigne(avant, suite, limite), 100);
    }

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
        Call a = attente;
        if (a != null) {
            if (a.getState() != Call.STATE_RINGING) return false;
            attenteDemandee = true;
            // Android met la conversation en attente et prend l'appel ; elle est raccrochée une fois le SAMU en
            // ligne (prendreAttente), jamais avant : si l'appel ne se prend pas, Mamie n'a rien perdu.
            a.answer(VideoProfile.STATE_AUDIO_ONLY);
            verifierPrise(a);
            return true;
        }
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

    /** Le réseau n'a pas pu mettre la conversation en attente : on la raccroche, l'appel du SAMU se prend à sa fin. */
    static final long VERIF_PRISE_MS = 3_000;
    private static void verifierPrise(Call a) {
        new android.os.Handler(android.os.Looper.getMainLooper()).postDelayed(() -> {
            try {
                Call c = courant;
                if (attente != a || a.getState() != Call.STATE_RINGING || c == null) return;
                if (instance != null) Journal.log(instance, "Appel par-dessus : conversation raccrochée pour pouvoir le prendre");
                c.disconnect();
            } catch (Exception e) {
                Log.w(TAG, "Prise du rappel du 15", e);
            }
        }, VERIF_PRISE_MS);
    }

    private static AppelGsm instance;

    @Override
    public void onCreate() {
        super.onCreate();
        instance = this;
    }

    @Override
    public void onDestroy() {
        if (instance == this) {
            instance = null;
            // Android ne nous relie plus : il n'y a plus d'appel. Un « appel en cours » oublié ici refusait ensuite tous
            // les appels et le SOS par téléphone, jusqu'au redémarrage. La page s'en aperçoit seule (phoneState).
            if (courant != null) Journal.log(this, "Appel téléphone : fin jamais dite par Android, oublié");
            courant = null;
            attente = null;
            dernierEtat = null; // sinon rejoué à l'écran suivant comme un appel en cours (ecouter)
        }
        super.onDestroy();
    }

    private int reseauNote; // dernier réseau d'appel écrit au journal
    private final Call.Callback callback = new Call.Callback() {
        @Override
        public void onStateChanged(Call call, int state) {
            // Un appel déjà remplacé (raccroché puis rappel aussitôt, Tanguy 13/11) ne parle plus à l'écran :
            // son « fin » tardif fermait l'écran du nouvel appel, qui continuait en fond.
            noterDiag(call, "état " + state);
            if (estLAppelSuivi(call, attente)) {
                if (state == Call.STATE_ACTIVE) prendreAttente();
                else if (!encoreOuvert(state)) finAttente();
                return;
            }
            if (!estLAppelSuivi(call, courant)) return;
            if (state == Call.STATE_ACTIVE) hautParleur();
            if (attente != null) {
                // Le SAMU sonne par-dessus : l'écran ne parle que de lui, sauf si la conversation se termine.
                if (!encoreOuvert(state)) finSousAttente(call);
                return;
            }
            publier(call);
        }

        // Essai (fil SOS, 13/11) : le réseau dit-il « appel renvoyé » (messagerie) ? Journal seulement.
        @Override
        public void onConnectionEvent(Call call, String event, android.os.Bundle extras) {
            noterDiag(call, "événement " + event + " " + texte(extras));
        }

        // Essai T-004 (26/12) : quand le réseau de l'appel (4G ou 3G) est connu, et donc quand la 3G est prise.
        @Override
        public void onDetailsChanged(Call call, Call.Details details) {
            android.os.Bundle b = details == null ? null : details.getExtras();
            int type = b == null ? 0 : b.getInt(android.telecom.TelecomManager.EXTRA_CALL_NETWORK_TYPE, 0);
            if (type == 0 || type == reseauNote) return;
            reseauNote = type;
            noterDiag(call, "réseau de l'appel " + type);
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
        boolean nouveauRappel = call.getState() == Call.STATE_RINGING && rappelDuSamu(numero(call));
        boolean procheSos = !nouveauRappel && call.getState() == Call.STATE_RINGING && courant != null && courant != call
                && Telephone.proche(getApplicationContext(), numero(call)) != null && procheAttendu(this, courant);
        if (courant != null && courant != call) {
            boolean secours = rappel || attente != null || (sortant && Telephone.estUrgence(getApplicationContext(), numero(courant)));
            int choix = arbitrer(courant.getState(), secours, nouveauRappel || procheSos);
            if (choix == ATTENDRE) {
                Journal.log(this, (procheSos ? "SOS : un proche rappelle" : "Rappel possible du 15") + " pendant un appel : il sonne par-dessus");
                attente = call;
                attenteRappel = nouveauRappel;
                attenteDemandee = false;
                call.registerCallback(callback);
                publier(call);
                return;
            }
            if (choix == REMPLACER) {
                Journal.log(this, (procheSos ? "SOS : un proche rappelle" : "Rappel possible du 15") + " : il prend la place de l'appel qui sonnait");
                Call avant = courant;
                courant = null;
                try { avant.unregisterCallback(callback); } catch (Exception ignored) { }
                try { if (avant.getState() == Call.STATE_RINGING) avant.reject(false, null); else avant.disconnect(); } catch (Exception ignored) { }
            }
        }
        if (courant != null && courant != call) {
            // Déjà en ligne : le deuxième appel est refusé (l'appelant entend « occupé »).
            Journal.log(this, "Appel téléphone pendant un appel : refusé");
            if (call.getState() == Call.STATE_RINGING) direRefuse(numero(call));
            try { if (call.getState() == Call.STATE_RINGING) call.reject(false, null); else call.disconnect(); } catch (Exception ignored) { }
            return;
        }
        courant = call;
        finPubliee = false;
        reseauNote = 0;
        sortant = call.getState() != Call.STATE_RINGING;
        rappel = nouveauRappel;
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

    /**
     * Un proche vient d'être refusé parce que Mamie est déjà en ligne : la page garde « Julie a essayé de vous appeler »
     * (30/12). Avant, seul le journal le savait. L'écran de l'appel en cours ne change pas (dernierEtat non plus).
     */
    private void direRefuse(String numero) {
        try {
            JSONObject proche = Telephone.proche(getApplicationContext(), numero);
            Ecouteur e = ecouteur;
            if (proche == null || e == null) return;
            e.onGsm(new JSONObject().put("etat", "refuse").put("sortant", false).put("numero", numero)
                    .put("uid", proche.optString("uid")).put("name", proche.optString("name")));
        } catch (Exception ex) {
            Log.w(TAG, "Appel refusé", ex);
        }
    }

    /** Dans l'heure après un appel du 15, un numéro inconnu ou masqué : sans doute le SAMU. */
    private boolean rappelDuSamu(String numero) {
        return Telephone.rappelUrgencePermis(this) && Telephone.proche(getApplicationContext(), numero) == null;
    }

    /** L'appel en attente devient l'appel suivi. */
    private Call suivreAttente() {
        Call avant = courant;
        courant = attente;
        attente = null;
        attenteDemandee = false;
        sortant = false;
        rappel = attenteRappel;
        finPubliee = false;
        return avant;
    }

    /** Mamie est en ligne avec le SAMU : la conversation d'avant est raccrochée. */
    private void prendreAttente() {
        Call avant = suivreAttente();
        if (avant != null) {
            try { avant.unregisterCallback(callback); } catch (Exception ignored) { }
            try { if (encoreOuvert(avant.getState())) avant.disconnect(); } catch (Exception ignored) { }
            verifierRaccroche(avant, 1);
        }
        Journal.log(this, (rappel ? "Rappel possible du 15" : "SOS : le proche qui rappelle est") + " décroché, l'appel d'avant est raccroché");
        hautParleur();
        publier(courant);
    }

    /** Le SAMU a raccroché avant que Mamie décroche : sa conversation continue. */
    private void finAttente() {
        Call a = attente;
        if (a == null) return;
        boolean avantFin = finPubliee;
        finPubliee = false;
        publier(a);
        finPubliee = avantFin;
        attente = null;
        attenteDemandee = false;
        Call c = courant;
        if (c == null) return;
        // Conversation restée « en attente » (Android l'y avait mise pour prendre l'autre) : on la reprend.
        try { if (c.getState() == Call.STATE_HOLDING) c.unhold(); } catch (Exception ignored) { }
        hautParleur();
        publier(c);
    }

    /** La conversation se termine pendant que le SAMU sonne : il devient l'appel suivi, et sonne toujours. */
    private void finSousAttente(Call fini) {
        boolean demande = attenteDemandee;
        publier(fini); // « fin » (dessous) : la page le note, sans changer d'écran
        try { fini.unregisterCallback(callback); } catch (Exception ignored) { }
        suivreAttente();
        publier(courant);
        // « Décrocher » déjà touché : l'appel se prend dès que la ligne est libre.
        Call c = courant;
        if (demande) new android.os.Handler(android.os.Looper.getMainLooper()).postDelayed(() -> {
            if (courant == c) decrocher();
        }, 700);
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
        if (call == attente) { finAttente(); return; }
        if (call != courant) return;
        if (attente != null) { finSousAttente(call); return; }
        courant = null;
        rappel = false;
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
            boolean enPlus = call == attente;                 // le SAMU sonne par-dessus la conversation
            boolean dessous = attente != null && !enPlus;     // la conversation, sous cette sonnerie
            boolean versDehors = !enPlus && sortant;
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
            etat.put("etat", nom).put("sortant", versDehors).put("numero", numero);
            if (enPlus) etat.put("enPlus", true);
            if (dessous) etat.put("dessous", true);
            if (enPlus ? attenteRappel : rappel && !dessous) etat.put("rappel", true);
            // Appel du 15 : la page le reconnaît même après une relance (jamais raccroché tout seul).
            if (versDehors && Telephone.estUrgence(getApplicationContext(), numero)) etat.put("urgence", true);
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
                Journal.log(this, "Appel téléphone " + (versDehors ? "vers " : "de ") + Telephone.masquer(numero) + " : " + cause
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
