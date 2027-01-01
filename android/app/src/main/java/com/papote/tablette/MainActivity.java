package com.papote.tablette;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.ActivityManager;
import android.app.admin.DevicePolicyManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.UserManager;
import android.os.PowerManager;
import android.os.SystemClock;
import android.media.AudioManager;
import android.media.Ringtone;
import android.media.RingtoneManager;
import android.net.Uri;
import android.provider.Settings;
import android.util.Log;
import android.view.Gravity;
import android.view.KeyEvent;
import android.view.MotionEvent;
import android.view.View;
import android.view.WindowManager;
import android.Manifest;
import android.content.pm.PackageManager;
import android.widget.FrameLayout;
import android.widget.VideoView;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceResponse;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Écran Papote en plein écran. L'interface est une page locale (assets/tablette.html) ;
 * les données (Firebase, météo) sont récupérées par {@link Sync} en Java.
 * Prévu pour des tablettes récentes (Android 9 et plus) en mode kiosque (propriétaire de l'appareil).
 *
 * Commandes de maintenance par ADB (voir README.md) :
 *   --es code ABCD2345     relie la tablette à une famille (code tablette, créé dans l'app famille)
 *   --ez unlock true       sort du mode kiosque jusqu'au prochain « lock »
 *   --ez lock true         revient en mode kiosque
 *   --ez remove_owner true retire le mode kiosque définitivement (avant désinstallation)
 */
public class MainActivity extends Activity implements Sync.Listener {
    private static final String TAG = "Papote";

    private WebView web;
    private SharedPreferences prefs;
    private Sync sync;
    /** L'activité à l'écran (la tablette n'en a qu'une), pour les réveils du serveur (Push). */
    private static volatile MainActivity courante;
    /** Fin (SystemClock.elapsedRealtime) de la pause levée par un SOS : appels et rappels de la famille passent. */
    private static volatile long sosJusqua = 0;
    private static final long SOS_LEVEE_MS = 30 * 60_000L;
    private CallAudio callAudio;
    /** Luminosité le soir (0 à 1) ; vrai pendant les heures du soir. */
    private boolean dimmed;
    private VoicePlayer voicePlayer;
    private VideoView videoView;
    /** Carillon d'arrivée en cours (null quand il a fini). */
    private volatile android.media.MediaPlayer carillon;
    /** Dernier « fenêtre ouverte » dit par la page (0 = aucune), et dernier carillon d'un envoi. */
    private volatile long fenetreVueA;
    private volatile long dernierCarillon;
    /** Envois arrivés ensemble (quelques secondes, avant que le premier s'affiche) : un seul carillon.
     * Sinon seul l'écran en cours compte (Tanguy, 29/10 : pas de pause de 90 s). */
    private static final long CARILLON_UNE_FOIS_MS = 10_000;
    private Wifi wifi;
    private SmsAlert smsAlert;
    private final Handler handler = new Handler(Looper.getMainLooper());
    /** Cet écran s'est fermé tout de suite pour laisser la place à l'écran de secours. */
    private boolean secours;

    /** L'écran principal est-il ouvert ? (tâche de mise à jour de fond) */
    static boolean ouverte() {
        return courante != null;
    }

    @SuppressLint({"SetJavaScriptEnabled", "AddJavascriptInterface"})
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        prefs = getSharedPreferences("papote", MODE_PRIVATE);
        MajTache.planifier(getApplicationContext());
        // Mode secours (audit du 11/11) : après 3 démarrages ratés d'affilée, rien de l'écran habituel n'est
        // chargé ; un écran tout simple cherche une mise à jour, puis Papote est réessayée.
        if (Secours.auDemarrage(prefs)) {
            secours = true;
            try {
                startActivity(new Intent(this, Secours.Ecran.class));
            } catch (Exception e) {
                Log.w(TAG, "Écran de secours", e);
            }
            finish();
            return;
        }
        courante = this;
        Journal.catchCrashes(this);
        Journal.log(this, "Démarrage de Papote " + appVersionName());

        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON
                | WindowManager.LayoutParams.FLAG_FULLSCREEN
                | WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED
                | WindowManager.LayoutParams.FLAG_DISMISS_KEYGUARD
                | WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON);
        // Papote relancée la nuit (mise à jour à distance publiée le soir, page refaite…) : l'écran s'allumait à la
        // luminosité du système, logo sur fond crème, le temps que la page démarre (journée de Mamie rejouée, 2e passe,
        // 10/12). Il reste au plus bas ; la page redit la veille (setSleep) dès ses réglages lus. Si elle ne la redit pas
        // en 20 s (veille finie entre-temps, réglage changé), la luminosité normale revient.
        if (Veille.isNight(this)) {
            WindowManager.LayoutParams lp = getWindow().getAttributes();
            lp.screenBrightness = 0.01f;
            getWindow().setAttributes(lp);
            handler.postDelayed(luminositeDuDemarrage, 20_000);
        }

        // Inspection de la page depuis Chrome (chrome://inspect), seulement pour les versions de test.
        // Aussi sur les tablettes du canal « test » (T-003…), jamais chez un client : inspection de la page par
        // le câble, pour trouver ce qui fait tourner le processeur (pics à 140 % le 17/11).
        boolean canalTest = "test".equals(getSharedPreferences("papote", MODE_PRIVATE).getString("canal", ""));
        if ((getApplicationInfo().flags & android.content.pm.ApplicationInfo.FLAG_DEBUGGABLE) != 0 || canalTest) {
            WebView.setWebContentsDebuggingEnabled(true);
        }
        web = new WebView(this);
        web.setBackgroundColor(Color.parseColor("#FCF7EE"));
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false); // tout passe par appassets.androidplatform.net (audit du 23/10)
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setTextZoom(100);
        s.setSupportZoom(false);
        s.setBuiltInZoomControls(false);
        web.setLongClickable(false);
        web.setOnLongClickListener(v -> true);
        web.setHapticFeedbackEnabled(false);
        // Pas de barre de défilement d'Android ni de lueur de bord : une fine barre blanche apparaissait
        // parfois tout à droite de l'accueil, même en thème sombre (Tanguy, T-003, 11/11).
        web.setVerticalScrollBarEnabled(false);
        web.setHorizontalScrollBarEnabled(false);
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        web.addJavascriptInterface(new Bridge(), "PapoteAndroid");
        web.setWebViewClient(new WebViewClient() {
            @SuppressWarnings("deprecation")
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, String url) {
                return true; // aucun lien ne fait sortir de l'écran Papote
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                return true;
            }

            @SuppressWarnings("deprecation")
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, String url) {
                return LocalContent.intercept(MainActivity.this, Uri.parse(url));
            }

            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                return LocalContent.intercept(MainActivity.this, request.getUrl());
            }

            // Le moteur de la page s'est arrêté (manque de mémoire sur une petite tablette) : sans ceci,
            // Android ferme Papote. On note l'incident et on refait l'écran (la page repart, état renvoyé).
            @Override
            public boolean onRenderProcessGone(WebView view, android.webkit.RenderProcessGoneDetail detail) {
                Journal.urgent(MainActivity.this, "Page arrêtée par Android (" + (detail.didCrash() ? "plantage" : "mémoire") + ") : écran refait");
                if (view == web) {
                    if (web.getParent() != null) ((android.view.ViewGroup) web.getParent()).removeView(web);
                    web.destroy();
                    web = null;
                }
                handler.post(MainActivity.this::recreate);
                return true;
            }
        });
        // Page qui ne répond plus du tout (boucle, moteur coincé) pendant 30 s : son moteur est arrêté,
        // et onRenderProcessGone refait l'écran (Android 10+ ; avant, le chien de garde la recharge).
        if (android.os.Build.VERSION.SDK_INT >= 29) {
            web.setWebViewRenderProcessClient(new android.webkit.WebViewRenderProcessClient() {
                private long muetteDepuis;

                @Override
                public void onRenderProcessUnresponsive(WebView view, android.webkit.WebViewRenderProcess process) {
                    long t = SystemClock.uptimeMillis();
                    if (muetteDepuis == 0) { muetteDepuis = t; return; }
                    if (t - muetteDepuis < 30_000 || process == null || kioskPaused()) return;
                    muetteDepuis = 0;
                    Journal.urgent(MainActivity.this, "GARDE-FOU : la page ne répond plus depuis 30 s, moteur relancé");
                    process.terminate();
                }

                @Override
                public void onRenderProcessResponsive(WebView view, android.webkit.WebViewRenderProcess process) {
                    muetteDepuis = 0;
                }
            });
        }
        web.setWebChromeClient(new WebChromeClient() {
            // Messages et erreurs de la page dans logcat (adb logcat -s PapoteJS).
            @Override
            public boolean onConsoleMessage(android.webkit.ConsoleMessage m) {
                Log.i("PapoteJS", m.message() + " @" + m.sourceId() + ":" + m.lineNumber());
                return true;
            }

            // Caméra et micro pour les appels vidéo, uniquement pour l'écran Papote.
            @Override
            public void onPermissionRequest(PermissionRequest request) {
                if (LocalContent.HOST.equals(request.getOrigin().getHost())) {
                    request.grant(request.getResources());
                } else {
                    request.deny();
                }
            }
        });
        // La page, et par-dessus un lecteur vidéo natif plein écran.
        FrameLayout root = new FrameLayout(this);
        racine = root;
        root.addView(web, new FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.MATCH_PARENT));
        videoView = new VideoView(this);
        videoView.setVisibility(View.GONE);
        FrameLayout.LayoutParams vlp = new FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.MATCH_PARENT);
        vlp.gravity = Gravity.CENTER;
        root.setBackgroundColor(Color.BLACK);
        root.addView(videoView, vlp);
        videoView.setOnPreparedListener(renfortVideo::sur);
        videoView.setOnCompletionListener(mp -> endVideo());
        videoView.setOnErrorListener((mp, what, extra) -> {
            Log.w(TAG, "Lecture vidéo impossible " + what + "/" + extra);
            endVideo();
            return true;
        });
        // Toucher la vidéo l'arrête.
        videoView.setOnTouchListener((v, e) -> {
            if (e.getAction() == MotionEvent.ACTION_UP) endVideo();
            return true;
        });
        setContentView(root);
        // Papote est en plein écran : la page ne rétrécit pas quand le clavier s'ouvre. On lui dit la part de l'écran
        // qu'il couvre, pour centrer le mot de passe du Wi-Fi dans ce qui reste (29/12).
        if (Build.VERSION.SDK_INT >= 30) root.setOnApplyWindowInsetsListener((v, insets) -> {
            int bas = insets.isVisible(android.view.WindowInsets.Type.ime()) ? insets.getInsets(android.view.WindowInsets.Type.ime()).bottom : 0;
            int pourCent = v.getHeight() > 0 ? Math.min(70, Math.round(100f * bas / v.getHeight())) : 0;
            if (web != null) web.evaluateJavascript("window.PapoteBienvenue && PapoteBienvenue.clavier(" + pourCent + ")", null);
            return v.onApplyWindowInsets(insets);
        });
        callAudio = new CallAudio(this);
        voicePlayer = new VoicePlayer(this, () -> callPage("onVoiceEnded", new JSONObject()));
        if ((checkSelfPermission(Manifest.permission.CAMERA) != PackageManager.PERMISSION_GRANTED
                || checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED)) {
            requestPermissions(new String[]{Manifest.permission.CAMERA, Manifest.permission.RECORD_AUDIO}, 1);
        }

        sync = new Sync(this, prefs, this);
        // Papote arrêtée ou écran refait pendant le réglage du code de la carte SIM : le kiosque (et le chien de
        // garde) restaient en pause pour toujours. Le réglage est repris : fini au retour à l'écran, 10 min au plus.
        if (prefs.getBoolean("simPinOuvert", false)) {
            simPinOuvert = true;
            handler.postDelayed(finSimPin, SIM_PIN_MAX_MS);
        }
        prepareTts();
        wifi = new Wifi(this, admin());
        smsAlert = new SmsAlert(this, prefs, wifi);
        // Écran refait (page arrêtée, Android manque de mémoire) : l'ordre d'ouverture a déjà été suivi, jamais deux fois.
        if (savedInstanceState == null) handleIntent(getIntent());
        ordreSuivi();
        setupDeviceOwner();
        setVolumes();
        registerReceiver(screenOff, new IntentFilter(Intent.ACTION_SCREEN_OFF));
        IntentFilter power = new IntentFilter(Intent.ACTION_POWER_CONNECTED);
        power.addAction(Intent.ACTION_POWER_DISCONNECTED);
        registerReceiver(powerChange, power);
        registerReceiver(arretTablette, new IntentFilter(Intent.ACTION_SHUTDOWN));
        registerReceiver(ecranRallume, new IntentFilter(Intent.ACTION_SCREEN_ON));
        handler.postDelayed(daytimeWatch, 60_000);
        Gardien.nouvellePage();
        web.loadUrl(LocalContent.PAGE);
        sync.start();
        Gardien.demarrer(this, GARDIEN_PAGE);
        Updater.cleanup(this);
        handler.postDelayed(updateCheck, 60_000);
        handler.postDelayed(() -> Secours.demarrageReussi(prefs), Secours.TENU_MS);
        Push.demarrer(this);
        new Thread(() -> AppCheck.current(getApplicationContext()), "papote-appcheck").start();
        // Appels de la carte SIM : la page sonne et décroche (AppelGsm).
        AppelGsm.ecouter(this, (etat) -> {
            // Sauf le SAMU qui rappelle (rappel) : la page lève la pause ou le verrou le temps de cet appel.
            if ((enPause() || (sync != null && sync.perdue())) && "sonne".equals(etat.optString("etat")) && !etat.optBoolean("rappel")) {
                AppelGsm.raccrocher(); // Papote en pause (abonnement) ou tablette verrouillée : pas d'appel (« occupé »)
                return;
            }
            if (enPause() && "refuse".equals(etat.optString("etat"))) return;
            callPage("onGsm", etat);
        });
    }

    /**
     * Une nouvelle version de Papote est-elle publiée ? Au démarrage, dès que la publication est
     * annoncée (config/version, écouté par la page : pont checkUpdate), et une fois par jour en secours.
     * En cas d'échec (wifi pas encore prêt au démarrage…), nouvel essai 10 min après.
     */
    private final Runnable updateCheck = new Runnable() {
        @Override
        public void run() {
            handler.removeCallbacks(this);
            if (!isDeviceOwner()) {
                Journal.log(MainActivity.this, "Mise à jour : Papote n'est pas propriétaire de l'appareil");
                Updater.noter(MainActivity.this, "Mise à jour impossible : Papote n'est pas propriétaire de l'appareil (réinstaller par câble)");
                handler.postDelayed(this, 24 * 3600_000L);
                return;
            }
            // Jamais pendant un appel, une sonnerie ou un SOS : l'installation ferme Papote (audit réseau du 11/11).
            if (occupeePourMaj()) {
                handler.postDelayed(this, 5 * 60_000L);
                return;
            }
            new Thread(() -> {
                // Forfait SIM presque épuisé (palier 3) : les 3 Mo de l'appli attendent le Wi-Fi ou la recharge.
                if (Forfait.economie(getApplicationContext(), Forfait.PALIER_SERRE)) {
                    Updater.noter(getApplicationContext(), "Mise à jour en attente : forfait SIM presque épuisé, elle attend le Wi-Fi ou le nouveau mois");
                    handler.postDelayed(this, 6 * 3600_000L);
                    return;
                }
                boolean ok = Updater.check(getApplicationContext(), MainActivity.this::occupeePourMaj);
                handler.postDelayed(this, ok ? Updater.prochaineMs() : Updater.attenteMs());
            }, "papote-maj").start();
        }
    };

    /** Appel vidéo ou téléphone en cours ou qui sonne (sans le SOS) : une vidéo reçue attend la fin (Sync, ap06). */
    static boolean enAppel() {
        MainActivity a = courante;
        CallAudio audio = a == null ? null : a.callAudio;
        return (audio != null && audio.busy()) || AppelGsm.enCours();
    }

    /** Pour Charge : ni fenêtre de relance ni redémarrage pendant un appel (vidéo ou téléphone) ou un SOS. */
    static boolean occupee() {
        MainActivity a = courante;
        return a != null && a.occupeePourMaj();
    }

    /** Appel vidéo ou téléphone en cours ou qui sonne, ou SOS lancé depuis moins de 30 min : pas d'installation. */
    private boolean occupeePourMaj() {
        CallAudio audio = callAudio;
        return (audio != null && audio.busy()) || AppelGsm.enCours() || SystemClock.elapsedRealtime() < sosJusqua;
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        handleIntent(intent);
        ordreSuivi();
    }

    /** L'ordre reçu par câble est suivi une seule fois : l'écran refait plus tard ne doit pas requitter la famille. */
    private void ordreSuivi() {
        setIntent(new Intent(Intent.ACTION_MAIN));
    }

    /** Débogage USB allumé (l'activité est ouverte aux autres applis, un essai ne doit pas se lancer tout seul). */
    private boolean adbBranche() {
        return Settings.Global.getInt(getContentResolver(), Settings.Global.ADB_ENABLED, 0) == 1;
    }

    /** false : ordre d'atelier venu d'ailleurs que d'un câble, à ignorer (rien n'est fait, une ligne au journal). */
    private boolean ordreAtelierPermis(Intent intent) {
        String recu = null;
        for (String o : Atelier.ORDRES) if (intent.hasExtra(o)) { recu = o; break; }
        if (recu == null) return true;
        boolean ecrite = intent.hasExtra(Intent.EXTRA_REFERRER) || intent.hasExtra(Intent.EXTRA_REFERRER_NAME);
        android.net.Uri origine = ecrite ? null : getReferrer();
        String appli = origine == null ? null : origine.getHost();
        if (Atelier.permis(adbBranche(), ecrite, appli)) return true;
        Journal.log(this, "Ordre d'atelier « " + recu + " » ignoré : pas venu par câble" + (appli == null ? "" : " (" + appli + ")"));
        return false;
    }

    private void handleIntent(Intent intent) {
        if (intent == null) return;
        // Remise à l'état usine (installation/remettre-a-zero.ps1), pour rendre la tablette au fournisseur.
        // Le script écrit un code dans les réglages d'Android (settings global papote_usine, possible
        // seulement par câble) et envoie le même code : rien d'autre ne peut déclencher l'effacement.
        // (Ancienne façon, gardée : le n° de série, mais Android ne le donne pas toujours à l'appli.)
        String usine = intent.getStringExtra("usine");
        if (usine != null) {
            String jeton = Settings.Global.getString(getContentResolver(), "papote_usine");
            String serie = Sync.serialNumber();
            boolean autorise = usine.length() >= 8 && (usine.equals(jeton) || usine.equals(serie));
            if (!isDeviceOwner()) {
                Journal.log(this, "Remise à l'état usine refusée : Papote n'est pas en mode kiosque");
            } else if (!autorise) {
                Journal.log(this, "Remise à l'état usine refusée : code différent");
            } else {
                Journal.log(this, "Remise à l'état usine demandée");
                try {
                    if (sync != null) sync.leave();
                } catch (Exception ignored) { }
                handler.postDelayed(() -> {
                    try {
                        Sync.effacerTablette(dpm());
                    } catch (Throwable e) {
                        Journal.log(this, "Remise à l'état usine impossible : " + e);
                        Log.w(TAG, "Remise à l'état usine", e);
                    }
                }, 4000);
            }
            return;
        }
        // Tout ce qui suit ne vient que des scripts d'installation, par câble (Atelier).
        if (!ordreAtelierPermis(intent)) return;
        // Clé App Check de la tablette, posée par installer-tablette.ps1 (jamais écrite ailleurs).
        String appCheckKey = intent.getStringExtra("appCheckKey");
        if (appCheckKey != null && appCheckKey.matches("[A-Za-z0-9_-]{20,100}")) {
            AppCheck.saveKey(this, appCheckKey);
            Journal.log(this, "Clé App Check enregistrée");
        }
        if (intent.getBooleanExtra("remove_owner", false)) {
            setKioskPaused(true);
            removeDeviceOwner();
        }
        if (intent.getBooleanExtra("unlock", false)) setKioskPaused(true);
        if (intent.getBooleanExtra("lock", false)) setKioskPaused(false);
        // Remise sur l'écran Bienvenue (test du parcours client) : quitte la famille, sans rien effacer d'autre.
        if (intent.getBooleanExtra("bienvenue", false) && sync != null) {
            sync.resetToWelcome();
            JSONObject bienvenue = new JSONObject();
            try { bienvenue.put("bienvenue", true); } catch (org.json.JSONException ignored) { }
            callPage("onLeave", bienvenue);
            // La page repart de zéro (appels compris) : plus rien de l'ancienne famille en mémoire.
            handler.postDelayed(() -> {
                android.webkit.WebStorage.getInstance().deleteAllData();
                if (web != null) web.reload();
            }, 1500);
            return;
        }
        if (intent.getBooleanExtra("leave", false) && sync != null) {
            sync.leave();
            callPage("onLeave", new JSONObject());
            return;
        }
        String canal = intent.getStringExtra("canal");
        if (canal != null) prefs.edit().putString("canal", "test".equals(canal) ? "test" : "").apply();
        // Essai sans composer le 15 (par câble, débogage USB allumé) : pendant une heure, comme après un
        // appel du 15, un numéro inconnu sonne. adb shell am start -n com.papote.tablette/.MainActivity --ez essaiRappel15 true
        if (intent.getBooleanExtra("essaiRappel15", false) && adbBranche()) Telephone.essaiRappelUrgence(this);
        String numbers = intent.getStringExtra("numeros");
        if (numbers != null) prefs.edit().putString("alertNumbers", numbers.replaceAll("[^0-9+,]", "")).apply();
        String ville = intent.getStringExtra("ville");
        // Cherchée par la synchronisation dès qu'internet est là (script d'installation : -Ville).
        if (ville != null && !ville.trim().isEmpty()) prefs.edit().putString("meteoAChercher", ville.trim()).apply();
        // Numéro T-… du stock (script d'installation, ou la RC pour une tablette déjà installée).
        String refStock = Installation.refValide(intent.getStringExtra("ref"));
        if (refStock != null) prefs.edit().putString("refStock", refStock).apply();
        String code = intent.getStringExtra("code");
        if (code != null) {
            code = code.toUpperCase().replaceAll("[^A-Z0-9]", "");
            if (code.length() == 8 && !code.equals(prefs.getString("code", null))) {
                prefs.edit().putString("code", code).apply();
                if (sync != null) sync.reset();
            }
        }
    }

    // ---------- Lien avec la page ----------

    private final class Bridge {
        @JavascriptInterface
        public void ready() {
            sync.resend();
            handler.post(callAudio::pageNeuve);
            // Page neuve (rechargée en pleine vidéo, par le chien de garde ou un ordre) : elle ne sait plus
            // rien de la vidéo, qui restait par-dessus une page masquée. On range tout.
            handler.post(() -> {
                if (videoView == null || videoView.getVisibility() != View.VISIBLE) return;
                renfortVideo.arreter();
                videoView.stopPlayback();
                videoView.setVisibility(View.GONE);
                if (web != null) web.setVisibility(View.VISIBLE);
            });
        }

        @JavascriptInterface
        public void markSeen(String id) {
            sync.markSeen(id, false);
        }

        @JavascriptInterface
        public void sendHeart(String id) {
            sync.markSeen(id, true);
        }

        @JavascriptInterface
        public void reply(String postId, String text) {
            sync.reply(postId, text);
        }

        @JavascriptInterface
        public void playVoice(String url) {
            handler.post(() -> voicePlayer.play(url));
        }

        @JavascriptInterface
        public void playVideo(String url) {
            handler.post(() -> startVideo(url));
        }

        /** Vidéo posée à un endroit de la page (x, y, largeur, hauteur en px CSS) ; plein : la page est masquée. */
        @JavascriptInterface
        public void playVideoAt(String url, float x, float y, float w, float h, boolean plein) {
            handler.post(() -> startVideo(url, new float[]{x, y, w, h}, plein));
        }

        @JavascriptInterface
        public void stopVideo() {
            handler.post(() -> {
                renfortVideo.arreter();
                videoView.stopPlayback();
                videoView.setVisibility(View.GONE);
                if (web != null) web.setVisibility(View.VISIBLE);
            });
        }

        /** QR code (image PNG en data URL) du lien d'invitation de la famille. */
        @JavascriptInterface
        public String qrCode(String text) {
            try {
                com.google.zxing.common.BitMatrix m = new com.google.zxing.qrcode.QRCodeWriter()
                        .encode(text, com.google.zxing.BarcodeFormat.QR_CODE, 480, 480);
                int w = m.getWidth(), h = m.getHeight();
                int[] pixels = new int[w * h];
                for (int y = 0; y < h; y++) {
                    for (int x = 0; x < w; x++) pixels[y * w + x] = m.get(x, y) ? Color.BLACK : Color.WHITE;
                }
                android.graphics.Bitmap bmp = android.graphics.Bitmap.createBitmap(pixels, w, h,
                        android.graphics.Bitmap.Config.ARGB_8888);
                java.io.ByteArrayOutputStream out = new java.io.ByteArrayOutputStream();
                bmp.compress(android.graphics.Bitmap.CompressFormat.PNG, 100, out);
                return "data:image/png;base64," + android.util.Base64.encodeToString(out.toByteArray(),
                        android.util.Base64.NO_WRAP);
            } catch (Exception e) {
                Log.w(TAG, "QR code", e);
                return "";
            }
        }

        /** La nuit : écran noir et luminosité au minimum ; le jour : luminosité normale. */
        @JavascriptInterface
        public void setSleep(boolean asleep) {
            veilleDite = true;
            Journal.log(MainActivity.this, asleep ? "Veille de nuit : écran noir" : "Fin de la veille de nuit");
            handler.post(() -> {
                WindowManager.LayoutParams lp = getWindow().getAttributes();
                int reglage = Luminosite.reglage(MainActivity.this);
                float brightness = asleep ? 0.01f : dimmed ? Luminosite.soir(reglage) : Luminosite.jour(reglage);
                lp.screenBrightness = brightness;
                getWindow().setAttributes(lp);
            });
        }

        /** Le soir (couleurs du soir) : écran moins lumineux ; le reste du temps, réglage normal. */
        @JavascriptInterface
        public void setDim(boolean on) {
            handler.post(() -> {
                dimmed = on;
                WindowManager.LayoutParams lp = getWindow().getAttributes();
                if (lp.screenBrightness >= 0 && lp.screenBrightness < 0.05f) return; // veille de nuit en cours
                int reglage = Luminosite.reglage(MainActivity.this);
                lp.screenBrightness = Luminosite.voulue(reglage, on, apercuLuminosite);
                getWindow().setAttributes(lp);
            });
        }

        @JavascriptInterface
        public void stopVoice() {
            handler.post(() -> voicePlayer.stop());
        }

        /** La page écoute la famille en direct (Firebase web). */
        @JavascriptInterface
        public void realtime(boolean on) {
            sync.setRealtime(on);
        }

        /** Quelque chose a changé dans la famille : synchroniser tout de suite. */
        @JavascriptInterface
        public void changed() {
            sync.poke();
        }

        @JavascriptInterface
        public void morePhotos() {
            sync.morePhotos();
        }

        @JavascriptInterface
        public void touched() {
            sync.touched();
        }

        /** Un visage est vu devant la tablette. */
        @JavascriptInterface
        public void seen() {
            sync.seen();
        }

        @JavascriptInterface
        public void ackReminder(String id, String when) {
            sync.ackReminder(id, when);
        }

        @JavascriptInterface
        public void seenReminder(String id, String when) {
            sync.seenReminder(id, when);
        }

        /** Son de notification et écran allumé (rappel à l'heure). */
        @JavascriptInterface
        public void alert() {
            // La nuit, un rappel sonne quand même, plus doucement (Tanguy, 26/10) ; un envoi, lui, attend le matin.
            // Un rappel sonne même si une fenêtre est ouverte : c'est l'heure (médicament, rendez-vous).
            float volume = Veille.isNight(MainActivity.this) ? 0.35f : 1f;
            handler.post(() -> sonner(volume));
        }

        /** La page redit chaque seconde si une fenêtre (envoi, rappel, appel…) est ouverte. */
        @JavascriptInterface
        public void fenetre(boolean ouverte) {
            fenetreVueA = ouverte ? SystemClock.elapsedRealtime() : 0;
        }

        /** Visage vu : le carillon (joué 5 fois) s'arrête tout de suite. */
        @JavascriptInterface
        public void carillonStop() {
            handler.post(MainActivity.this::stopCarillon);
        }

        /**
         * Un envoi pas vu revient une fois en grand, 1 heure après (Tanguy, 16/12) : le même carillon et l'écran
         * allumé qu'à son arrivée (rien la nuit, pendant un appel ou sous une fenêtre ouverte).
         */
        @JavascriptInterface
        public void carillonRetour() {
            onNewArrival();
        }

        /** Le carillon d'arrivée sonne-t-il encore ? La page attend la fin avant de parler. */
        @JavascriptInterface
        public boolean carillonEnCours() {
            return MainActivity.this.carillonEnCours();
        }

        @JavascriptInterface
        public String getCode() {
            return prefs.getString("code", null);
        }

        /**
         * Identité montrée par l'appui de 5 s sur l'heure : numéro T-… du stock (donné par le serveur à
         * l'installation par QR, ou par le script d'installation), n° de série Android et version, en JSON.
         */
        @JavascriptInterface
        public String identite() {
            try {
                String serie = Sync.serialNumber();
                return new JSONObject()
                        .put("ref", prefs.getString("refStock", ""))
                        .put("serie", serie == null ? "" : serie)
                        .put("version", appVersionName())
                        // Pas encore chez sa famille : le cadre propose « Éteindre pour le colis ».
                        .put("famille", !extinctionPermise())
                        .toString();
            } catch (Exception e) {
                return "{}";
            }
        }

        /** « Éteindre pour le colis » (cadre d'identité) : { ok, batterie, raison?, minutes? } en JSON. */
        @JavascriptInterface
        public String eteindrePourColis() {
            return ouvrirExtinction();
        }

        /** « Annuler » sous les consignes : le menu du bouton marche/arrêt est retiré tout de suite. */
        @JavascriptInterface
        public void annulerExtinction() {
            handler.post(() -> fermerExtinction("annulée"));
        }

        /** Compte e-mail et mot de passe réservé aux appels vidéo (appels.js), en JSON. */
        @JavascriptInterface
        public String callsAccount() {
            return sync.callsAccount();
        }

        // ---------- Écran Bienvenue (première installation chez le client) ----------

        /** Ville de la météo (écran Bienvenue) : communes trouvées pour ce nom. */
        @JavascriptInterface
        public String meteoSearch(String query) {
            return sync.searchMeteo(query);
        }

        @JavascriptInterface
        public void meteoChoose(String name, double lat, double lon) {
            if (name != null && !name.trim().isEmpty()) sync.setMeteo(name.trim(), lat, lon);
        }

        /** Ville en cours, choisie par elle ou par la famille ("" sans ville). */
        @JavascriptInterface
        public String meteoVille() {
            return Meteo.hasCity(getApplicationContext()) ? Meteo.name(getApplicationContext()) : "";
        }

        /** Écran Météo de « Loisirs » : les communes d'un code postal, rendues par Papote.onVilles sans arrêter la page. */
        @JavascriptInterface
        public void meteoChercher(String code, int n) {
            new Thread(() -> {
                JSONObject r = new JSONObject();
                try {
                    r.put("n", n);
                    JSONArray villes = sync.villesDuCode(code);
                    if (villes != null) r.put("villes", villes); // absent : internet n'a pas répondu
                } catch (JSONException ignored) { }
                callPage("onVilles", r);
            }, "papote-villes").start();
        }

        @JavascriptInterface
        public void meteoSkip() {
            sync.setMeteo(null, 0, 0);
        }

        @JavascriptInterface
        public String wifiScan() {
            return wifi.scan();
        }

        @JavascriptInterface
        public boolean wifiConnect(String ssid, String password) {
            return wifi.connect(ssid, password);
        }

        /** Branchée sur secteur (chargeur, USB ou sans fil) : sinon la page demande de la brancher. */
        /** Base Firestore à utiliser par la page (appels) : « (default) » ou « eu » après la migration. */
        /** Lecture à voix haute d'un message (option « lecture »), en français. */
        @JavascriptInterface
        public void speak(String text) {
            handler.post(() -> { ttsPendingGuide = false; speakNow(text); });
        }

        /** Phrase du guide d'installation : dite même si le moteur de voix finit de démarrer. */
        @JavascriptInterface
        public void speakGuide(String text) {
            handler.post(() -> { ttsPendingGuide = true; speakNow(text); });
        }

        @JavascriptInterface
        public void stopSpeaking() {
            // Seulement une vraie lecture : la page arrête la voix à chaque nouvel écran, ce qui
            // coupait aussi le préchargement (et la voix se chargeait au premier « Écouter »).
            // La phrase du guide d'installation en attente du moteur (démarrage) n'est pas annulée.
            handler.post(() -> { if (!ttsPendingGuide) ttsPending = null; if (tts != null && lectureEnCours) tts.stop(); });
        }

        /** Jeton App Check pour appels.js : {token, expireTimeMillis}, ou "" sans clé ni jeton. */
        /** Nouvelle version annoncée (config/version) : vérification tout de suite. */
        @JavascriptInterface
        public void checkUpdate() {
            handler.post(() -> {
                handler.removeCallbacks(updateCheck);
                handler.postDelayed(updateCheck, 5_000 + (long) (Math.random() * 60_000));
            });
        }

        @JavascriptInterface
        public boolean hasAppCheckKey() {
            return AppCheck.hasKey(getApplicationContext());
        }

        /** Jeton gardé, sans appel réseau : la page n'attend jamais le serveur ici (elle se figeait, 19/11). */
        @JavascriptInterface
        public String appCheckToken() {
            JSONObject t = AppCheck.enCache();
            return t == null ? "" : t.toString();
        }

        /**
         * La page veut un jeton neuf (Firebase le renouvelle dès la moitié de sa durée) : cherché sur un fil à
         * part, puis Papote.onAppCheck prévient la page, qui relit appCheckToken.
         */
        @JavascriptInterface
        public void appCheckRenouveler() {
            AppCheck.renouveler(getApplicationContext(), () -> callPage("onAppCheck", new JSONObject()));
        }

        @JavascriptInterface
        public String firestoreDatabase() {
            return Firebase.database();
        }

        @JavascriptInterface
        public boolean isCharging() {
            return Sync.pluggedIn(MainActivity.this);
        }

        /** Niveau de la batterie en % (0-100), -1 si illisible : la page dit « Batterie presque vide » sous 20 %. */
        @JavascriptInterface
        public int niveauBatterie() {
            try {
                android.os.BatteryManager bm = (android.os.BatteryManager) getSystemService(BATTERY_SERVICE);
                int n = bm == null ? -1 : bm.getIntProperty(android.os.BatteryManager.BATTERY_PROPERTY_CAPACITY);
                return n < 0 || n > 100 ? -1 : n;
            } catch (Exception e) {
                return -1;
            }
        }

        @JavascriptInterface
        public String wifiStatus() {
            return wifi.status();
        }

        /** Garde-fou du forfait SIM (Forfait) : {plafondMo, consoMo, niveau, sim, cycleDebut}. */
        /** Le serveur réveille la tablette (Push) : la page n'a plus besoin d'écoute ouverte. */
        @JavascriptInterface
        public boolean pushReady() {
            return Push.pret(MainActivity.this);
        }

        /** « push », « direct » (écoutes ouvertes, 24 h au plus) ou « bride » (écoutes fermées) : voir SecoursPush. */
        @JavascriptInterface
        public String modeReseau() {
            return SecoursPush.mode(MainActivity.this);
        }

        /** Écart « heure du serveur − heure de la tablette » en ms ; vide tant qu'aucun serveur n'a répondu (Horloge). */
        @JavascriptInterface
        public String ecartHeure() {
            Long e = Horloge.ecart();
            return e == null ? "" : String.valueOf(e);
        }

        @JavascriptInterface
        public String simBudget() {
            return Forfait.etat(MainActivity.this).toString();
        }

        /** Code PIN de la famille (donné à l'installation) pour régler le wifi plus tard. */
        /** Pouls de la page pour le chien de garde (toutes les 20 s). */
        @JavascriptInterface
        public void pouls() {
            Gardien.pouls();
        }

        /** Garde-fou de la page (écran bloqué refermé, rechargement de la semaine), noté dans le journal. */
        @JavascriptInterface
        public void gardeFou(String message, boolean urgent) {
            if (urgent) Journal.urgent(MainActivity.this, message);
            else Journal.log(MainActivity.this, message);
        }

        /** Erreurs de la page, notées dans le journal. */
        @JavascriptInterface
        public void logError(String message) {
            Journal.log(MainActivity.this, "Erreur page : " + message);
        }

        /** Appel raccroché par la page (sans réponse, messagerie directe) : noté pour régler les délais à distance. */
        @JavascriptInterface
        public void logAppel(String message) {
            Journal.log(MainActivity.this, String.valueOf(message));
        }

        /** SOS parti ou terminé (tablette.js, sosSignaler) : écrit sur la fiche de la tablette pour l'app famille. */
        @JavascriptInterface
        public void sosSignaler(String json) {
            try {
                JSONObject o = new JSONObject(json);
                if (sync != null) sync.signalerSos(o.optLong("debut", 0), o.optString("fin", ""), o.optString("uid", ""), o.optString("nom", ""));
            } catch (JSONException ignored) { }
        }


        @JavascriptInterface
        public void wifiDone() {
            sync.wifiDone();
        }

        /** « Recommencer » (écran « Aucune famille trouvée ») : une minute de recherche, avec un code neuf. */
        @JavascriptInterface
        public void chercherFamille() {
            sync.chercherEncore();
        }

        /** « Éteindre » (même écran) : aucune appli ne peut arrêter Android, c'est l'écran qui s'éteint. */
        @JavascriptInterface
        public void eteindreEcran() {
            handler.post(() -> debutRepos("bouton Éteindre"));
        }

        /** « Retour » : écran d'installation précédent. */
        @JavascriptInterface
        public void welcomeBack(boolean toStart) {
            sync.welcomeBack(toStart);
        }

        /** « Bonjour Emma » à montrer : la tablette vient d'entrer dans sa famille (une fois). */
        @JavascriptInterface
        public boolean bonjourADire() {
            return sync.bonjourADire();
        }

        @JavascriptInterface
        public void bonjourDit() {
            sync.bonjourDit();
        }

        /** Ancien bouton « Commencer » (retiré le 09/12). */
        @JavascriptInterface
        public void welcomeSeen() {
            sync.welcomeSeen();
        }

        /**
         * Test du son demandé par le téléphone du proche (commande « son », lue par appels.js) :
         * « sonnerie » = 6 s de la sonnerie d'appel, « voix » ou « appel » = une phrase, au volume demandé
         * (10-100). Chaque essai coupe le son de l'essai d'avant (EssaiSon).
         * id : l'ordre du téléphone ; la page reçoit onEssaiSon { id, etat } au vrai début et à la vraie fin du son.
         */
        @JavascriptInterface
        public void testSon(String quoi, int volume, String texte, String id) {
            handler.post(() -> playSoundTest(quoi, volume, texte, id));
        }

        /** « Arrêter » sur le téléphone du proche : cet essai se tait, la tablette reprend ses volumes. */
        @JavascriptInterface
        public void arreterSon(String id) {
            handler.post(() -> { if (essai.arreter(id)) reprendreVolumes(0); });
        }

        /** Code d'appairage en cours (pour l'inscription du compte des appels), ou null. */
        @JavascriptInterface
        public String getPairing() {
            return sync.pairingCode();
        }

        @JavascriptInterface
        public void ring(boolean on) {
            // Papote en pause (abonnement) : pas de sonnerie.
            if (on && enPause()) return;
            // Un vrai appel pendant un essai de la sonnerie : la fin programmée de l'essai ne le coupe pas.
            // « Plus de sonnerie » alors qu'aucun appel ne sonne : l'essai va jusqu'au bout.
            handler.post(() -> {
                if (on) essai.appelReel();
                else if (essai.sonne()) return;
                callAudio.ring(on);
            });
        }

        // ----- Redémarrage à la main (volume bas tenu 10 s) -----

        /** La page affiche la fenêtre « Redémarrer la tablette ? » : pas de fenêtre de secours. */
        @JavascriptInterface
        public void redemarrageAffiche() {
            redemarrageAffichePage = true;
        }

        /** Oui dans la fenêtre de la page : true si la tablette va redémarrer. */
        @JavascriptInterface
        public boolean redemarrer() {
            java.util.concurrent.FutureTask<Boolean> t = new java.util.concurrent.FutureTask<>(MainActivity.this::redemarrerOui);
            handler.post(t);
            try {
                return t.get(3, java.util.concurrent.TimeUnit.SECONDS);
            } catch (Exception e) {
                return false;
            }
        }

        /** Non, 1 min sans réponse, ou un appel arrive : la fenêtre de la page s'est fermée. */
        @JavascriptInterface
        public void redemarrageNon(String pourquoi) {
            String p = pourquoi == null ? "Non" : pourquoi.length() > 60 ? pourquoi.substring(0, 60) : pourquoi;
            handler.post(() -> fermerRedemarrage(p));
        }

        /** SOS en cours dans la page (dit seulement quand ça change) : pas de redémarrage. */
        @JavascriptInterface
        public void sosEnCours(boolean oui) {
            sosPage = oui;
            AppelGsm.sosPage = oui; // un proche qui rappelle passe
        }

        @JavascriptInterface
        public void inCall(boolean on) {
            handler.post(() -> callAudio.inCall(on));
        }

        // ----- Appels par la carte SIM (Telephone, AppelGsm) -----

        /** La tablette peut téléphoner (carte SIM prête, Papote application Téléphone, réseau téléphonique là). */
        @JavascriptInterface
        public boolean phoneReady() {
            return Telephone.pret(MainActivity.this) && Telephone.reseauVoix(MainActivity.this);
        }

        /** Appelle ce numéro par la carte SIM ; la suite arrive par Papote.onGsm. false : l'appel n'est pas parti. */
        @JavascriptInterface
        public boolean phoneCall(String numero) {
            if (enPause() || AppelGsm.enCours()) return false;
            return Telephone.appeler(MainActivity.this, numero);
        }

        /**
         * Le 15, depuis l'écran « Personne n'a répondu » du SOS (ap16, Tanguy 18/12). Pas de numéro venu de la page :
         * le seul numéro court que la tablette compose. Passe même en pause d'abonnement ou tablette perdue.
         */
        @JavascriptInterface
        public boolean phoneEmergency() {
            if (AppelGsm.enCours()) return false;
            return Telephone.appelerUrgence(MainActivity.this);
        }

        /** Mamie a appuyé sur SOS : la pause de l'abonnement est levée 30 min (jamais si la tablette est verrouillée). */
        @JavascriptInterface
        public void sosDemarre() {
            if (prefs.getBoolean("perdue", false)) return;
            sosJusqua = SystemClock.elapsedRealtime() + SOS_LEVEE_MS;
            Journal.log(MainActivity.this, "SOS : pause de l'abonnement levée 30 min");
        }

        @JavascriptInterface
        public boolean phoneAnswer() {
            return AppelGsm.decrocher();
        }

        @JavascriptInterface
        public boolean phoneHangup() {
            return AppelGsm.raccrocher();
        }

        /** L'appel en cours passe en 2G ou 3G : il met bien plus longtemps à sonner chez le proche. */
        @JavascriptInterface
        public boolean phoneSlowNetwork() {
            return AppelGsm.reseauLent();
        }

        /** État de l'appel téléphonique en cours ({} s'il n'y en a pas), pour une page qui vient de se recharger. */
        @JavascriptInterface
        public String phoneState() {
            return AppelGsm.etat().toString();
        }

        /** Numéros de la famille connus de la tablette : [{uid, name, tel, responsable}]. */
        @JavascriptInterface
        public String phoneNumbers() {
            return Telephone.numeros(MainActivity.this).toString();
        }

        /** SMS du SOS aux numéros donnés (séparés par des virgules). true = confié au téléphone, pas encore parti. */
        @JavascriptInterface
        public boolean sendSms(String numeros, String texte) {
            return smsVers(numeros, texte, false);
        }

        /** SMS d'alerte du SOS : son accusé d'envoi est suivi (smsSosEtat), 18/12. */
        @JavascriptInterface
        public boolean sendSmsSos(String numeros, String texte) {
            return smsVers(numeros, texte, true);
        }

        /** SMS d'alerte du SOS : « attente », « parti » (pris par le réseau) ou « echec ». */
        @JavascriptInterface
        public String smsSosEtat() {
            return SmsEnvoi.etatSos();
        }

        private boolean smsVers(String numeros, String texte, boolean sos) {
            if (numeros == null || numeros.trim().isEmpty() || texte == null || texte.isEmpty()) return false;
            if (!wifi.hasSim()) return false;
            String n = numeros.replaceAll("[^0-9+,]", "");
            String t = texte.length() > 300 ? texte.substring(0, 300) : texte;
            return SmsAlert.envoyer(MainActivity.this, n, t, sos);
        }
    }

    /** Réveil par le serveur (Push.onMessageReceived) ou nouveau jeton à écrire. */
    static void surPush(String type, String id) {
        MainActivity a = courante;
        if (a == null) return;
        a.handler.post(() -> {
            if (a.sync == null) return;
            switch (type) {
                case "famille":
                case "jeton":
                    a.sync.poke();
                    break;
                case "jumelage":
                    a.sync.jumelageReveil(id);
                    break;
                case "version":
                    a.handler.removeCallbacks(a.updateCheck);
                    a.handler.postDelayed(a.updateCheck, 5_000 + (long) (Math.random() * 60_000));
                    break;
                default: // appel, ordre : la page relit
                    // Un ordre peut viser la synchronisation (redémarrer, état, mise à jour… depuis l'app
                    // famille ou le tableau de bord) : elle relit tout de suite, sans attendre son tour.
                    if ("ordre".equals(type)) a.sync.poke();
                    try {
                        a.callPage("onPush", new JSONObject().put("type", type).put("id", id == null ? JSONObject.NULL : id));
                    } catch (JSONException ignored) { }
            }
        });
    }

    /** Papote en pause (abonnement), sauf dans les 30 min qui suivent un SOS. */
    private boolean enPause() {
        return sync != null && sync.paused() && SystemClock.elapsedRealtime() >= sosJusqua;
    }

    private void callPage(final String function, final JSONObject payload) {
        // JSON est du JavaScript valide, sauf les séparateurs de ligne Unicode.
        final String json = payload.toString().replace("\u2028", "\\u2028").replace("\u2029", "\\u2029");
        handler.post(() -> {
            if (web == null) return;
            String js = "window.Papote && Papote." + function + "(" + json + ")";
            web.evaluateJavascript(js, null);
        });
    }

    @Override public void onStatus(JSONObject status) { callPage("onStatus", status); }
    @Override public void onPosts(JSONObject payload) { callPage("onPosts", payload); }
    @Override public void onWeather(JSONObject weather) { callPage("onWeather", weather); }

    private void startVideo(String url) {
        startVideo(url, null, true);
    }

    private void startVideo(String url, float[] place, boolean plein) {
        String name = Uri.parse(url).getLastPathSegment();
        if (name == null || name.contains("..")) return;
        java.io.File file = new java.io.File(new java.io.File(getFilesDir(), "photos"), name);
        if (!file.exists()) {
            endVideo();
            return;
        }
        FrameLayout.LayoutParams lp;
        if (place != null && place[2] > 0 && place[3] > 0) {
            // Vidéo en hauteur : dans son cadre, à côté du mot. En largeur : toute la hauteur de l'écran,
            // les côtés qui dépassent sont coupés (la page donne la place exacte).
            float d = getResources().getDisplayMetrics().density;
            lp = new FrameLayout.LayoutParams(Math.round(place[2] * d), Math.round(place[3] * d));
            lp.gravity = Gravity.TOP | Gravity.LEFT;
            lp.leftMargin = Math.round(place[0] * d);
            lp.topMargin = Math.round(place[1] * d);
        } else {
            lp = new FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT);
            lp.gravity = Gravity.CENTER;
        }
        videoView.setLayoutParams(lp);
        // Plein écran : rien derrière la vidéo, la page est masquée, fond crème des écrans.
        ((View) videoView.getParent()).setBackgroundColor(0xFFFCF7EE);
        if (plein && web != null) web.setVisibility(View.INVISIBLE);
        videoView.setVisibility(View.VISIBLE);
        videoView.setVideoPath(file.getAbsolutePath());
        videoView.start();
    }

    private final Renfort renfortVideo = new Renfort();
    private final Renfort renfortCarillon = new Renfort();

    private void endVideo() {
        renfortVideo.arreter();
        videoView.stopPlayback();
        videoView.setVisibility(View.GONE);
        if (web != null) web.setVisibility(View.VISIBLE);
        callPage("onVoiceEnded", new JSONObject());
    }
    @Override public void onReminders(JSONObject payload) { callPage("onReminders", payload); }
    @Override public void onFamily(JSONObject payload) { callPage("onFamily", payload); }
    @Override public void onVolume(int volume) {
        handler.post(() -> { if (!essaiSon) setVolumes(); }); // pendant un essai du son, il garde son niveau
    }
    // Luminosité changée dans l'appli (Tanguy, 09/12 : « ça met combien de temps ? ») : appliquée dès que la
    // tablette la lit (quelques secondes après « Enregistrer »), plus au tour de la minute. Le soir l'écran est
    // tenu à 55 % au plus : un réglage plus fort ne se voyait pas du tout avant le lendemain. Le nouveau réglage
    // de jour est donc montré 30 s, puis l'écran reprend sa douceur du soir. Jamais pendant l'écran noir de la nuit.
    private boolean apercuLuminosite;

    /** La page a dit veille ou pas veille (setSleep) depuis le démarrage. */
    private volatile boolean veilleDite;

    /** Relancée la nuit, écran mis au plus bas : la page n'a rien dit en 20 s, la luminosité normale revient. */
    private final Runnable luminositeDuDemarrage = () -> {
        if (veilleDite) return;
        WindowManager.LayoutParams lp = getWindow().getAttributes();
        lp.screenBrightness = Luminosite.voulue(Luminosite.reglage(MainActivity.this), dimmed, apercuLuminosite);
        getWindow().setAttributes(lp);
    };
    private final Runnable finApercuLuminosite = () -> { apercuLuminosite = false; appliquerLuminosite(); };

    @Override public void onLuminosite() {
        handler.post(() -> {
            handler.removeCallbacks(finApercuLuminosite);
            apercuLuminosite = dimmed;
            if (dimmed) handler.postDelayed(finApercuLuminosite, Luminosite.APERCU_MS);
            appliquerLuminosite();
        });
    }

    /** Luminosité voulue maintenant (jour, soir, aperçu d'un nouveau réglage) ; la veille de nuit garde l'écran noir. */
    private void appliquerLuminosite() {
        try {
            WindowManager.LayoutParams lp = getWindow().getAttributes();
            if (lp.screenBrightness >= 0 && lp.screenBrightness < 0.05f) return; // veille de nuit en cours
            float voulue = Luminosite.voulue(Luminosite.reglage(this), dimmed, apercuLuminosite);
            if (Math.abs(lp.screenBrightness - voulue) > 0.005f) {
                lp.screenBrightness = voulue;
                getWindow().setAttributes(lp);
            }
        } catch (Exception e) {
            Log.w(TAG, "Luminosité", e);
        }
    }

    /** Veille de nuit en cours : luminosité au plus bas (setSleep). */
    @Override public boolean enVeilleDeNuit() {
        float b = getWindow().getAttributes().screenBrightness;
        return b >= 0 && b < 0.05f;
    }

    /** Appel (vidéo, téléphone, SOS) en cours ou qui sonne : l'écran n'est pas photographié. */
    @Override public boolean ecranEnAppel() {
        CallAudio audio = callAudio;
        return (audio != null && audio.aLEcran()) || AppelGsm.enCours();
    }

    /**
     * Ordre « ecran » : photo de la fenêtre de Papote (PixelCopy : ce qui est vraiment à l'écran, vidéos
     * comprises, jamais pendant un appel), réduite à 960 px de large au plus et en JPEG léger (≈ 60 à 120 Ko : carte SIM de 1 Go).
     * Appelé hors du fil principal ; attend la photo 5 s au plus. null si Papote n'est pas devant, ou si un appel
     * commence pendant la photo (regardé avant et après : jamais l'image de Mamie ni d'un proche en vidéo).
     */
    @Override public byte[] onCaptureEcran() {
        if (!aLEcran || ecranEnAppel()) return null;
        final android.view.View vue = getWindow().getDecorView();
        final int w = vue.getWidth(), h = vue.getHeight();
        if (w <= 0 || h <= 0) return null;
        final android.graphics.Bitmap plein = android.graphics.Bitmap.createBitmap(w, h, android.graphics.Bitmap.Config.ARGB_8888);
        final java.util.concurrent.CountDownLatch fini = new java.util.concurrent.CountDownLatch(1);
        final boolean[] reussi = { false };
        handler.post(() -> {
            if (ecranEnAppel()) { fini.countDown(); return; }
            try {
                android.view.PixelCopy.request(getWindow(), plein, (code) -> {
                    reussi[0] = code == android.view.PixelCopy.SUCCESS && !ecranEnAppel();
                    fini.countDown();
                }, handler);
            } catch (Exception e) {
                Log.w(TAG, "Photo de l'écran", e);
                fini.countDown();
            }
        });
        try {
            if (!fini.await(5, java.util.concurrent.TimeUnit.SECONDS) || !reussi[0]) return null;
            byte[] jpeg = jpegLeger(plein, 960, 55);
            // Écran très chargé (photo en grand) : plus petit, pour rester léger.
            return jpeg.length <= 160_000 ? jpeg : jpegLeger(plein, 720, 40);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            return null;
        } finally {
            plein.recycle();
        }
    }

    private static byte[] jpegLeger(android.graphics.Bitmap plein, int largeurMax, int qualite) {
        int w = plein.getWidth(), h = plein.getHeight();
        float k = Math.min(1f, largeurMax / (float) Math.max(w, h));
        android.graphics.Bitmap petit = k < 1f
                ? android.graphics.Bitmap.createScaledBitmap(plein, Math.round(w * k), Math.round(h * k), true) : plein;
        java.io.ByteArrayOutputStream out = new java.io.ByteArrayOutputStream();
        petit.compress(android.graphics.Bitmap.CompressFormat.JPEG, qualite, out);
        if (petit != plein) petit.recycle();
        return out.toByteArray();
    }

    @Override public void onFamilyLost() { callPage("onFamilyLost", new JSONObject()); }

    /** Ordre « recharger » (tableau de bord) : la page repart de zéro, sans redémarrer la tablette. */
    @Override public void onRecharger() {
        handler.post(() -> { if (web != null) web.reload(); });
    }

    // « Installer la carte SIM » : ordre simPin (Papote ne peut pas retirer le code lui-même : réservé au
    // système). Kiosque en pause et réglage du verrou de la carte ouvert ; dès que Papote revient devant,
    // ou au bout de 10 min, le kiosque revient et la carte est essayée (simTest « -apres-pin »).
    private static final long SIM_PIN_MAX_MS = 10 * 60_000;
    private boolean simPinOuvert;
    private final Runnable finSimPin = () -> terminerSimPin();

    @Override public void onSimPin() {
        handler.post(() -> {
            simPinOuvert = true;
            prefs.edit().putBoolean("simPinOuvert", true).apply();
            setKioskPaused(true);
            handler.removeCallbacks(finSimPin);
            handler.postDelayed(finSimPin, SIM_PIN_MAX_MS);
            Intent i = new Intent().setClassName("com.android.settings", "com.android.settings.Settings$IccLockSettingsActivity")
                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            try {
                startActivity(i);
            } catch (Exception e) {
                // Pas cet écran sur cette tablette : les réglages de sécurité, d'où on y arrive.
                try {
                    startActivity(new Intent(Settings.ACTION_SECURITY_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
                } catch (Exception e2) {
                    Log.w(TAG, "Réglage du code de la carte SIM", e2);
                    terminerSimPin();
                }
            }
        });
    }

    private void terminerSimPin() {
        if (!simPinOuvert) return;
        simPinOuvert = false;
        prefs.edit().remove("simPinOuvert").apply();
        handler.removeCallbacks(finSimPin);
        setKioskPaused(false);
        if (sync != null) sync.apresSimPin();
    }

    /** Migration de la base : la page (appels compris) repart sur la nouvelle base. */
    @Override public void onDatabaseChanged(String database) {
        handler.post(() -> { if (web != null) web.reload(); });
    }

    /** Nouvel envoi : on allume l'écran et on joue le son de notification de la tablette. */
    @SuppressWarnings("deprecation")
    @Override
    public void onNewArrival() {
        // Pendant la veille (21h-6h30 sauf réglage de la famille), pas de sonnerie ni d'écran
        // allumé : l'envoi attend le matin.
        if (Veille.isNight(this)) return;
        handler.post(() -> {
            long now = SystemClock.elapsedRealtime();
            // Une fenêtre est déjà ouverte (envoi affiché, rappel…) : pas de carillon par-dessus,
            // l'envoi attend son tour dans la file (Tanguy, 29/10). Plusieurs envois arrivés ensemble :
            // un seul carillon, pas un par envoi.
            boolean fenetre = fenetreVueA != 0 && now - fenetreVueA < 3_000;
            boolean dejaSonne = carillonEnCours() || (dernierCarillon != 0 && now - dernierCarillon < CARILLON_UNE_FOIS_MS);
            if (fenetre || dejaSonne) {
                Log.i(TAG, "Nouvel envoi sans carillon (" + (fenetre ? "fenêtre ouverte" : "déjà sonné") + ")");
                return;
            }
            if (callAudio.busy()) return;
            dernierCarillon = now;
            sonner(1f);
        });
    }

    private boolean carillonEnCours() {
        android.media.MediaPlayer mp = carillon;
        try {
            return mp != null && mp.isPlaying();
        } catch (IllegalStateException e) {
            return false;
        }
    }

    /** Écran allumé et carillon de Papote, à ce volume (1 = volume des médias réglé par la famille). */
    private void sonner(float volume) {
        {
            // Pendant un appel : ni carillon (la famille l'entendrait dans l'appel) ni réveil, l'envoi
            // s'affiche à la fin de l'appel.
            if (callAudio.busy()) return;
            try {
                PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
                PowerManager.WakeLock wl = pm.newWakeLock(PowerManager.SCREEN_BRIGHT_WAKE_LOCK
                        | PowerManager.ACQUIRE_CAUSES_WAKEUP, "papote:nouveau");
                wl.acquire(15_000);
            } catch (Exception e) {
                Log.w(TAG, "Réveil de l'écran", e);
            }
            jouerArrivee(volume);
        }
    }

    /**
     * Carillon de Papote au volume des médias réglé par la famille : le petit son de notification de la tablette
     * s'entendait à peine (Tanguy, 26/10). Le son choisi par la famille dans l'appli (sonArrivee, Sons) ; ding-dong
     * (res/raw/arrivee.wav) par défaut. Les sons s'écoutent sur le téléphone du proche, jamais ici (Tanguy, 09/12).
     */
    @SuppressWarnings("deprecation")
    private void jouerArrivee(float volume) {
        {
            try {
                String choisi = prefs.getString("sonArrivee", null);
                android.media.MediaPlayer mp = android.media.MediaPlayer.create(this, Sons.fichierArrivee(choisi),
                        new android.media.AudioAttributes.Builder()
                                .setUsage(android.media.AudioAttributes.USAGE_MEDIA)
                                .setContentType(android.media.AudioAttributes.CONTENT_TYPE_SONIFICATION).build(), 0);
                if (mp != null) {
                    stopCarillon(); // deux envois de suite : un seul carillon à la fois
                    carillon = mp;
                    mp.setOnCompletionListener(m -> { if (carillon == m) carillon = null; m.release(); });
                    mp.setVolume(volume, volume);
                    renfortCarillon.sur(mp);
                    mp.start();
                } else {
                    Ringtone r = RingtoneManager.getRingtone(this, RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION));
                    if (r != null) r.play();
                }
            } catch (Exception e) {
                Log.w(TAG, "Son d'arrivée", e);
            }
        }
    }

    private void stopCarillon() {
        android.media.MediaPlayer mp = carillon;
        carillon = null;
        if (mp == null) return;
        try { mp.stop(); } catch (IllegalStateException e) { /* déjà fini */ }
        mp.release();
    }

    // ---------- Mode kiosque ----------

    private String appVersionName() {
        try {
            return getPackageManager().getPackageInfo(getPackageName(), 0).versionName;
        } catch (Exception e) {
            return "?";
        }
    }

    private static final String[] RESTRICTIONS = {
            UserManager.DISALLOW_SAFE_BOOT,
            // 17/12 : aucun compte (Google ou autre) ajouté après l'installation : Android rattacherait le numéro de
            // la carte SIM à ce compte (un appel vidéo vers la tablette a fait sonner l'installateur, T-003).
            UserManager.DISALLOW_MODIFY_ACCOUNTS,
            // Remise à zéro par les Paramètres bloquée (celle de l'admin, wipeDevice de Papote, reste possible ;
            // celle des boutons au démarrage ne peut être bloquée par aucune appli).
            UserManager.DISALLOW_FACTORY_RESET,
            // 18/12 (faille 9, oui de Tanguy) : ni appairage Bluetooth (fenêtre d'un inconnu à côté) ni accès aux fichiers
            // depuis un PC. Le câble charge toujours, et le débogage USB (scripts de Tanguy) est un réglage à part.
            // Bluetooth à rouvrir le jour d'un bracelet SOS.
            UserManager.DISALLOW_BLUETOOTH,
            UserManager.DISALLOW_CONFIG_BLUETOOTH,
            UserManager.DISALLOW_USB_FILE_TRANSFER,
    };

    // ---------- Son et écran : ni réglables ni éteignables par erreur ----------

    /**
     * Volume fort pour la sonnerie et les messages vocaux, ou celui réglé depuis l'app famille
     * (médias, et appels vidéo un peu moins forts que les médias à cause de l'écho).
     */
    private void setVolumes() {
        AudioManager am = (AudioManager) getSystemService(Context.AUDIO_SERVICE);
        int family = prefs.getInt("volume", -1);
        int media = family < 0 ? 85 : family;
        // Appels (visio et téléphone) au maximum par défaut (Tanguy, 28/10 : la voix du proche restait plus
        // faible que la sonnerie) ; réglables depuis l'app famille (barre « Appels », 29/10).
        int call = prefs.getInt("volumeAppel", 100);
        int[][] levels = {
                {AudioManager.STREAM_MUSIC, media}, {AudioManager.STREAM_RING, prefs.getInt("volumeSonnerie", 100)},
                {AudioManager.STREAM_NOTIFICATION, 90}, {AudioManager.STREAM_VOICE_CALL, Math.min(100, call)},
                {AudioManager.STREAM_ALARM, 100},
        };
        for (int[] l : levels) {
            try {
                am.setStreamVolume(l[0], Sons.cran(am.getStreamMaxVolume(l[0]), l[1]), 0);
            } catch (Exception e) {
                Log.w(TAG, "Volume " + l[0], e);
            }
        }
    }

    /**
     * Les boutons de volume ne font rien : le son reste au bon niveau. Volume bas tenu 10 s : fenêtre
     * « Redémarrer la tablette ? » (Redemarrage, Tanguy 18/11) ; le volume ne bouge pas pendant l'appui.
     */
    @Override
    public boolean dispatchKeyEvent(KeyEvent event) {
        int code = event.getKeyCode();
        if (code == KeyEvent.KEYCODE_VOLUME_UP || code == KeyEvent.KEYCODE_VOLUME_DOWN
                || code == KeyEvent.KEYCODE_VOLUME_MUTE) {
            if (kioskPaused()) return false;
            if (code == KeyEvent.KEYCODE_VOLUME_DOWN) {
                // Android répète « appuyé » tant que le doigt reste : seul le premier lance le compte.
                if (event.getAction() == KeyEvent.ACTION_DOWN && event.getRepeatCount() == 0) {
                    handler.removeCallbacks(appuiLongVolume);
                    handler.postDelayed(appuiLongVolume, Redemarrage.APPUI_MS);
                } else if (event.getAction() == KeyEvent.ACTION_UP) {
                    handler.removeCallbacks(appuiLongVolume);
                }
            }
            return true;
        }
        return super.dispatchKeyEvent(event);
    }

    // ---------- Redémarrage à la main (volume bas tenu 10 s, Redemarrage) ----------

    private FrameLayout racine;
    /** Ouverture de la fenêtre (uptime), 0 : fermée. */
    private volatile long redemarrageDemandeA;
    private volatile boolean redemarrageAffichePage;
    private volatile boolean sosPage;
    private View redemarrageSecours;

    private final Runnable appuiLongVolume = this::ouvrirRedemarrage;

    private void ouvrirRedemarrage() {
        if (redemarrageDemandeA != 0) return; // déjà ouverte
        long maintenant = SystemClock.uptimeMillis();
        String refus = Redemarrage.refus(kioskPaused(), callAudio != null && callAudio.busy(), AppelGsm.enCours(),
                sosPage, Gardien.pageVivante());
        if (refus != null) {
            Journal.log(this, "GARDE-FOU : volume bas tenu 10 s, pas de fenêtre de redémarrage (" + refus + ")");
            return;
        }
        redemarrageDemandeA = maintenant;
        redemarrageAffichePage = false;
        Journal.log(this, "GARDE-FOU : volume bas tenu 10 s, fenêtre « " + Redemarrage.TITRE + " »");
        callPage("demanderRedemarrage", new JSONObject());
        handler.postDelayed(redemarrageSecoursSiPageMuette, Redemarrage.ACCUSE_MS);
        handler.postDelayed(redemarrageSansReponse, Redemarrage.REPONSE_MS);
    }

    /** La page n'a pas affiché la fenêtre (figée) : la même, dessinée par Android. */
    private final Runnable redemarrageSecoursSiPageMuette = () -> {
        if (redemarrageDemandeA == 0 || redemarrageAffichePage || racine == null || redemarrageSecours != null) return;
        Journal.log(this, "GARDE-FOU : la page n'affiche pas la fenêtre de redémarrage, fenêtre de secours");
        redemarrageSecours = Redemarrage.fenetre(this, new Redemarrage.Choix() {
            @Override public boolean oui() { return redemarrerOui(); }
            @Override public void non() { fermerRedemarrage("Non"); }
        });
        racine.addView(redemarrageSecours, new FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.MATCH_PARENT));
    };

    /** 1 min sans réponse : tout se ferme (la page ferme aussi la sienne d'elle-même). */
    private final Runnable redemarrageSansReponse = () -> {
        if (redemarrageDemandeA == 0) return;
        callPage("fermerRedemarrage", new JSONObject());
        fermerRedemarrage("sans réponse");
    };

    private void fermerRedemarrage(String pourquoi) {
        if (redemarrageDemandeA == 0) return;
        redemarrageDemandeA = 0;
        handler.removeCallbacks(redemarrageSecoursSiPageMuette);
        handler.removeCallbacks(redemarrageSansReponse);
        if (redemarrageSecours != null && racine != null) racine.removeView(redemarrageSecours);
        redemarrageSecours = null;
        Journal.log(this, "GARDE-FOU : pas de redémarrage (" + pourquoi + ")");
    }

    /** Oui : la tablette redémarre (jamais d'extinction). false : pas lancé (fenêtre périmée, appel, refus d'Android). */
    private boolean redemarrerOui() {
        long maintenant = SystemClock.uptimeMillis();
        if (!Redemarrage.ouiValable(redemarrageDemandeA, maintenant)) return false;
        String refus = Redemarrage.refus(false, callAudio != null && callAudio.busy(), AppelGsm.enCours(), sosPage, Gardien.pageVivante());
        if (refus != null) {
            Journal.log(this, "GARDE-FOU : redémarrage demandé mais refusé (" + refus + ")");
            return false;
        }
        redemarrageDemandeA = 0;
        handler.removeCallbacks(redemarrageSecoursSiPageMuette);
        handler.removeCallbacks(redemarrageSansReponse);
        Journal.urgent(this, "GARDE-FOU : redémarrage demandé sur la tablette (volume bas 10 s, puis Oui)");
        handler.postDelayed(() -> {
            try {
                dpm().reboot(admin());
            } catch (Exception e) {
                Journal.urgent(this, "GARDE-FOU : redémarrage impossible (" + e + ")");
                callPage("redemarrageImpossible", new JSONObject());
                if (redemarrageSecours != null && racine != null) {
                    View v = redemarrageSecours;
                    handler.postDelayed(() -> { if (racine != null) racine.removeView(v); }, 4_000);
                    redemarrageSecours = null;
                }
            }
        }, Redemarrage.AVANT_REDEMARRAGE_MS);
        return true;
    }

    /**
     * Android ne laisse aucune appli bloquer le bouton marche/arrêt : un appui éteint l'écran.
     * En journée, on le rallume dans la foulée (on ne voit qu'un bref noir).
     * La nuit (21h-6h30 par défaut), on le laisse éteint.
     */
    // ---------- Test du son (installation et Réglages de l'app famille) ----------

    // Après un essai, la tablette reprend les volumes enregistrés : un essai suivi d'« Annuler » dans
    // l'app laissait la sonnerie ou les médias au niveau essayé jusqu'au prochain démarrage.
    private boolean essaiSon;
    // Repris à la vraie fin du son (29/12 ; avant, 12 s après la demande : une phrase dite tard changeait de niveau en route).
    private final Runnable volumesEnregistres = () -> { essaiSon = false; setVolumes(); };

    private void reprendreVolumes(long dans) {
        handler.removeCallbacks(volumesEnregistres);
        handler.postDelayed(volumesEnregistres, dans);
    }

    // Un seul son à la fois : chaque essai coupe le précédent (EssaiSon, Tanguy 19/11).
    private final EssaiSon essai = new EssaiSon(new EssaiSon.Sortie() {
        @Override public void volume(String quoi, int pourcent) {
            AudioManager am = (AudioManager) getSystemService(Context.AUDIO_SERVICE);
            // « voix » et « appel » : une phrase dite par la voix de la tablette (flux des médias), au niveau
            // de la barre choisie ; « sonnerie » : le flux de la sonnerie.
            int flux = "sonnerie".equals(quoi) ? AudioManager.STREAM_RING : AudioManager.STREAM_MUSIC;
            am.setStreamVolume(flux, Sons.cran(am.getStreamMaxVolume(flux), pourcent), 0);
        }
        @Override public boolean sonnerie(boolean on) { return callAudio.ring(on); }
        @Override public void parler(String texte, String id) {
            // Voix Google (fichier préparé par le serveur, gardé par Sync) si elle dit exactement cette phrase ;
            // sinon, ou fichier illisible : la voix d'Android (hors ligne, tablette pas encore synchronisée).
            java.io.File voix = sync == null ? null : sync.voixEssai(texte);
            if (voix != null && jouerVoixEssai(voix, texte, id)) return;
            ttsPendingGuide = false;
            speakNow(texte, VOIX_ESSAI + id);
        }
        @Override public void taire() {
            stopVoixEssai();
            if (!ttsPendingGuide) ttsPending = null;
            if (tts != null && lectureEnCours) tts.stop();
        }
        @Override public void plusTard(Runnable r, long ms) { handler.postDelayed(r, ms); }
        @Override public void annuler(Runnable r) { handler.removeCallbacks(r); }
        @Override public void etat(String id, String etat) {
            // Un vrai appel sonne tout de suite à son niveau ; sinon un souffle, le temps que les derniers sons sortent.
            if (EssaiSon.APPEL.equals(etat)) reprendreVolumes(0);
            else if (EssaiSon.FIN.equals(etat) || EssaiSon.ECHEC.equals(etat)) reprendreVolumes(400);
            try {
                callPage("onEssaiSon", new JSONObject().put("id", id).put("etat", etat));
            } catch (Exception ignored) { }
        }
    });
    /** Phrase de l'essai du son dite par la voix d'Android : son nom chez le moteur de voix, suivi de l'ordre. */
    private static final String VOIX_ESSAI = "essai:";

    /** Le moteur de voix (autre fil) a commencé ou fini la phrase d'un essai. */
    private void voixDEssai(String nom, boolean debut, boolean ok) {
        if (nom == null || !nom.startsWith(VOIX_ESSAI)) return;
        String id = nom.substring(VOIX_ESSAI.length());
        handler.post(() -> { if (debut) essai.voixCommence(id); else essai.voixFinie(id, ok); });
    }

    /** Phrase de l'essai du son dite par la voix Google (fichier local), sur le flux des médias comme la voix d'Android. */
    private android.media.MediaPlayer voixEssai;

    private boolean jouerVoixEssai(java.io.File fichier, String texte, String id) {
        stopVoixEssai();
        android.media.MediaPlayer mp = new android.media.MediaPlayer();
        try {
            mp.setAudioAttributes(new android.media.AudioAttributes.Builder()
                    .setUsage(android.media.AudioAttributes.USAGE_MEDIA)
                    .setContentType(android.media.AudioAttributes.CONTENT_TYPE_SPEECH).build());
            mp.setDataSource(fichier.getAbsolutePath());
            mp.setOnCompletionListener(m -> { boolean courant = voixEssai == m; if (courant) voixEssai = null; m.release(); if (courant) essai.voixFinie(id, true); });
            // Fichier abîmé en cours de lecture : la phrase est dite par la voix d'Android (si c'est toujours cet essai).
            mp.setOnErrorListener((m, quoi, extra) -> {
                boolean courant = voixEssai == m;
                if (courant) voixEssai = null;
                m.release();
                if (courant) { ttsPendingGuide = false; speakNow(texte, VOIX_ESSAI + id); }
                return true;
            });
            mp.prepare();
            voixEssai = mp;
            mp.start();
            essai.voixCommence(id);
            return true;
        } catch (Exception e) {
            Log.w(TAG, "Voix de l'essai du son", e);
            if (voixEssai == mp) voixEssai = null;
            try { mp.release(); } catch (Exception ignored) { }
            return false;
        }
    }

    private void stopVoixEssai() {
        android.media.MediaPlayer mp = voixEssai;
        voixEssai = null;
        if (mp == null) return;
        try { mp.stop(); } catch (IllegalStateException e) { /* déjà finie */ }
        mp.release();
    }

    private void playSoundTest(String quoi, int volume, String texte, String id) {
        essaiSon = true;
        reprendreVolumes(40_000); // au plus tard ; d'habitude à la fin du son
        try {
            essai.jouer(quoi, volume, texte, id);
        } catch (Exception e) {
            Log.w(TAG, "Test du son", e);
            essai.voixFinie(id, false);
        }
    }

    // ---------- Lecture à voix haute ----------

    private android.speech.tts.TextToSpeech tts;
    private static boolean prechauffeFait;
    private boolean ttsReady;
    private boolean ttsFailed;
    private long ttsEchecLe;      // dernier démarrage raté du moteur de voix (elapsedRealtime)
    private boolean ttsRelance;   // phrase refusée par le moteur : il est refait une fois pour elle
    private static final long TTS_REESSAI_MS = 60_000;
    private String ttsPending;
    private String ttsPendingNom = "papote";
    private boolean ttsPendingGuide;
    private volatile boolean lectureEnCours;

    /**
     * Moteur de voix préparé dès le démarrage : la première lecture part tout de suite (sinon plusieurs
     * secondes d'attente). Une seule voix française installée, nommée, pour le préchargement et la lecture.
     * La page est tenue au courant : « speaking » au début, « done » à la fin (bouton « Écouter »).
     */
    private void prepareTts() {
        if (tts != null) return;
        tts = new android.speech.tts.TextToSpeech(getApplicationContext(), status -> {
            ttsReady = status == android.speech.tts.TextToSpeech.SUCCESS;
            if (!ttsReady) {
                ttsFailed = true;
                ttsEchecLe = SystemClock.elapsedRealtime();
                Journal.log(this, "Lecture à voix haute indisponible");
                if (ttsPending != null) { ttsPending = null; voixDEssai(ttsPendingNom, false, false); speechState("done"); }
                return;
            }
            tts.setLanguage(java.util.Locale.FRANCE);
            // Une voix nommée, toujours la même : sinon le moteur Google en prend une pour le
            // préchargement et une autre pour la lecture, qui se charge encore au premier « Écouter ».
            try {
                android.speech.tts.Voice choisie = null;
                for (android.speech.tts.Voice v : tts.getVoices()) {
                    if (!"fr".equals(v.getLocale().getLanguage()) || !"FR".equals(v.getLocale().getCountry())
                            || v.isNetworkConnectionRequired()
                            || v.getFeatures().contains(android.speech.tts.TextToSpeech.Engine.KEY_FEATURE_NOT_INSTALLED)) continue;
                    // vlf : la voix française par défaut du moteur. Au démarrage, le moteur charge d'abord
                    // son modèle commun (cfe, ~6 s sur la Vucatimes), puis la voix (~5 s) : ~12 s en tout.
                    if (choisie == null || v.getName().contains("vlf")) choisie = v;
                }
                if (choisie != null) { tts.setVoice(choisie); Journal.log(this, "Voix : " + choisie.getName()); }
            } catch (Exception e) {
                Log.w(TAG, "Voix française", e);
            }
            tts.setSpeechRate(0.85f); // un peu plus lent, plus facile à suivre
            tts.setOnUtteranceProgressListener(new android.speech.tts.UtteranceProgressListener() {
                @Override public void onStart(String id) { if (!"prechauffage".equals(id)) speechState("speaking"); voixDEssai(id, true, true); }
                @Override public void onDone(String id) { if (!"prechauffage".equals(id)) { lectureEnCours = false; speechState("done"); } voixDEssai(id, false, true); }
                @Override public void onError(String id) { if (!"prechauffage".equals(id)) { lectureEnCours = false; speechState("done"); } voixDEssai(id, false, false); }
                @Override public void onStop(String id, boolean interrupted) { if (!"prechauffage".equals(id)) { lectureEnCours = false; speechState("done"); } voixDEssai(id, false, true); }
            });
            if (ttsPending != null) { String t = ttsPending; ttsPending = null; ttsPendingGuide = false; speakNow(t, ttsPendingNom); }
            else if (!prechauffeFait) {
                // Une seule fois par démarrage de l'app : l'écran peut être recréé (langue, mise à jour)
                // et le « bonjour » tout bas s'entendait deux fois (Tab 60 Pro, 23/10).
                prechauffeFait = true;
                // Le moteur ne charge sa voix (6 à 10 s sur la Vucatimes) qu'à la première phrase dite.
                // Une phrase dite tout bas, par le même chemin que la lecture, la charge d'avance
                // (à volume 0 ou écrite dans un fichier, le moteur charge une autre voix).
                android.os.Bundle bas = new android.os.Bundle();
                bas.putFloat(android.speech.tts.TextToSpeech.Engine.KEY_PARAM_VOLUME, 0.001f); // inaudible, mais prononcée (0,01 s'entendait sur la Tab 60 Pro)
                // Une simple ponctuation : la voix se charge sans qu'aucun mot soit prononcé.
                tts.speak("…", android.speech.tts.TextToSpeech.QUEUE_ADD, bas, "prechauffage");
            }
        });
    }

    private void speechState(String state) {
        try {
            callPage("onSpeech", new JSONObject().put("state", state));
        } catch (Exception ignored) { }
    }

    private void speakNow(String text) { speakNow(text, "papote"); }

    /** nom : « papote », ou VOIX_ESSAI suivi de l'ordre pour un essai du son (voixDEssai). */
    private void speakNow(String text, String nom) {
        text = Emojis.sans(text); // affichés à l'écran, jamais lus
        // Un démarrage raté (moteur de voix en pleine mise à jour) n'est pas définitif : nouvel essai une minute après.
        // Avant le 01/01/2027, plus rien n'était lu à voix haute jusqu'à la relance de Papote.
        if (ttsFailed && SystemClock.elapsedRealtime() - ttsEchecLe >= TTS_REESSAI_MS) refaireTts();
        if (text == null || text.trim().isEmpty() || ttsFailed) { voixDEssai(nom, false, false); speechState("done"); return; }
        if (tts == null || !ttsReady) { ttsPending = text; ttsPendingNom = nom; prepareTts(); return; }
        ttsPendingGuide = false;
        lectureEnCours = true;
        if (tts.speak(text, android.speech.tts.TextToSpeech.QUEUE_FLUSH, null, nom) == android.speech.tts.TextToSpeech.SUCCESS) {
            ttsRelance = false;
            return;
        }
        // Phrase refusée : Android a coupé le moteur de voix (mise à jour, mémoire). Il est refait une fois, et la phrase
        // redite ; encore refusée, la page le sait (« Un instant… » s'arrête), et la prochaine lecture réessaiera.
        lectureEnCours = false;
        refaireTts();
        if (!ttsRelance) { ttsRelance = true; ttsPending = text; ttsPendingNom = nom; prepareTts(); return; }
        ttsRelance = false;
        voixDEssai(nom, false, false);
        speechState("done");
    }

    /** Oublie le moteur de voix : le prochain prepareTts en démarre un neuf. */
    private void refaireTts() {
        if (tts != null) { try { tts.shutdown(); } catch (Exception ignored) { } }
        tts = null;
        ttsReady = false;
        ttsFailed = false;
    }

    /** Chargeur branché ou débranché : la famille est prévenue tout de suite (fiche de la tablette). */
    private final android.content.BroadcastReceiver powerChange = new android.content.BroadcastReceiver() {
        @Override
        public void onReceive(Context context, Intent intent) {
            boolean plugged = Intent.ACTION_POWER_CONNECTED.equals(intent.getAction());
            Journal.log(MainActivity.this, plugged ? "Chargeur branché" : "Chargeur débranché");
            if (sync != null) sync.powerChanged(plugged);
            finRepos(true); // branchée ou débranchée : quelqu'un est là, elle se rallume et cherche
            // Le bandeau « Tablette débranchée » de l'accueil suit tout de suite (avant : au tour suivant, jusqu'à 15 s).
            try { callPage("onPower", new JSONObject().put("plugged", plugged)); } catch (Exception e) { /* le tour de 15 s s'en charge */ }
        }
    };

    private final android.content.BroadcastReceiver screenOff = new android.content.BroadcastReceiver() {
        @SuppressWarnings("deprecation")
        @Override
        public void onReceive(Context context, Intent intent) {
            Journal.log(MainActivity.this, "Écran éteint (bouton marche/arrêt ou système)");
            if (enRepos || kioskPaused()) return;
            resterEveillee(true);
            if (Veille.isNight(MainActivity.this)) return;
            handler.post(() -> {
                try {
                    PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
                    if (pm.isInteractive()) return;
                    PowerManager.WakeLock wl = pm.newWakeLock(PowerManager.SCREEN_BRIGHT_WAKE_LOCK
                            | PowerManager.ACQUIRE_CAUSES_WAKEUP, "papote:rallumer");
                    wl.acquire(5_000);
                } catch (Exception e) {
                    Log.w(TAG, "Rallumer l'écran", e);
                }
            });
        }
    };

    /**
     * Écran éteint au bouton la nuit (Mamie croit éteindre la tablette) : le processeur reste éveillé, sinon Android
     * l'endort et toutes nos minuteries s'arrêtent, le rallumage du matin et l'heure d'un médicament compris (30/12).
     * D'habitude l'écran reste allumé en noir toute la nuit : cela consomme moins, pas plus. Rendu dès que l'écran revient.
     */
    private PowerManager.WakeLock eveil;
    private void resterEveillee(boolean oui) {
        try {
            if (eveil != null && eveil.isHeld()) eveil.release();
            eveil = null;
            if (!oui) return;
            PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
            eveil = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "papote:nuit");
            eveil.acquire(16 * 3600_000L);
        } catch (Exception e) {
            Log.w(TAG, "Rester éveillée", e);
        }
    }

    // ---------- Sans famille, l'écran s'éteint (Tanguy, 28 et 29/12) : Repos.java ----------
    private volatile boolean enRepos;
    private volatile long dernierGeste = SystemClock.elapsedRealtime();
    private long reposDepuis;
    private String delaiEcran; // réglage d'Android remis à la fin du repos

    /** Bouton marche/arrêt pendant le repos : l'écran reste allumé et la recherche de la famille repart. */
    private final android.content.BroadcastReceiver ecranRallume = new android.content.BroadcastReceiver() {
        @Override public void onReceive(Context context, Intent intent) {
            resterEveillee(false);
            finRepos(true);
        }
    };

    /** « Éteindre » (écran « Aucune famille trouvée »), ou personne n'a rien touché : la page passe au noir, puis Android éteint l'écran. */
    private void debutRepos(String pourquoi) {
        if (enRepos || sync == null || !sync.pairingActive()) return;
        enRepos = true;
        reposDepuis = SystemClock.elapsedRealtime();
        Journal.log(this, "Aucune famille trouvée : écran éteint (" + pourquoi + ")");
        annoncerRepos(true);
        handler.postDelayed(eteindreEcran, Repos.ANNONCE_MS);
    }

    private final Runnable eteindreEcran = () -> {
        if (!enRepos) return;
        WindowManager.LayoutParams lp = getWindow().getAttributes();
        lp.screenBrightness = 0.01f;
        getWindow().setAttributes(lp);
        // Sans ce drapeau, Android éteint l'écran tout seul (10 s au plus court), et la tablette dort. Sur le chargeur, il
        // reste allumé (STAY_ON_WHILE_PLUGGED_IN) : page noire, au plus sombre, comme la nuit.
        delaiEcran(true);
        getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
    };

    private void delaiEcran(boolean court) {
        try {
            if (!isDeviceOwner()) return;
            if (court && delaiEcran == null) {
                delaiEcran = Settings.System.getString(getContentResolver(), Settings.System.SCREEN_OFF_TIMEOUT);
                dpm().setSystemSetting(admin(), Settings.System.SCREEN_OFF_TIMEOUT, "10000");
            } else if (!court && delaiEcran != null) {
                dpm().setSystemSetting(admin(), Settings.System.SCREEN_OFF_TIMEOUT, delaiEcran);
                delaiEcran = null;
            }
        } catch (Exception e) {
            Log.w(TAG, "Délai de l'écran", e);
        }
    }

    /** Vu chaque minute : vrai pendant le repos (personne ne rallume l'écran). */
    private boolean repos() {
        if (enRepos && (sync == null || !sync.pairingActive() || occupee())) finRepos(false);
        else if (aLEcran && sync != null && Repos.faut(sync.pairingActive(), branchee(), occupee(), SystemClock.elapsedRealtime() - dernierGeste)) {
            debutRepos("personne n'a touché l'écran");
        }
        return enRepos;
    }

    /** @param chercher un geste sur la tablette : la recherche de la famille repart du début */
    private void finRepos(boolean chercher) {
        dernierGeste = SystemClock.elapsedRealtime();
        if (!enRepos) return;
        enRepos = false;
        handler.removeCallbacks(eteindreEcran);
        delaiEcran(false);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        WindowManager.LayoutParams lp = getWindow().getAttributes();
        lp.screenBrightness = Veille.isNight(this) ? 0.01f : Luminosite.voulue(Luminosite.reglage(this), dimmed, apercuLuminosite);
        getWindow().setAttributes(lp);
        annoncerRepos(false);
        if (chercher && sync != null) sync.chercherEncore();
    }

    /** Sa famille est trouvée, ou l'admin a besoin d'elle (carte SIM) : l'écran se rallume tout de suite (Sync). */
    @SuppressWarnings("deprecation")
    static void finirRepos() {
        MainActivity a = courante;
        if (a == null || !a.enRepos) return;
        a.handler.post(() -> {
            if (!a.enRepos) return;
            a.finRepos(false);
            try {
                PowerManager pm = (PowerManager) a.getSystemService(Context.POWER_SERVICE);
                pm.newWakeLock(PowerManager.SCREEN_BRIGHT_WAKE_LOCK | PowerManager.ACQUIRE_CAUSES_WAKEUP, "papote:famille").acquire(10_000);
            } catch (Exception e) {
                Log.w(TAG, "Rallumer l'écran", e);
            }
        });
    }

    private void annoncerRepos(boolean on) {
        try { callPage("repos", new JSONObject().put("on", on)); } catch (Exception e) { Log.w(TAG, "Repos", e); }
    }

    @Override
    public boolean dispatchTouchEvent(android.view.MotionEvent event) {
        // Écran encore allumé, page noire : un toucher la rallume. Pas le 2e toucher d'un double appui sur « Éteindre ».
        if (!enRepos || SystemClock.elapsedRealtime() - reposDepuis > 1_500) finRepos(true);
        return super.dispatchTouchEvent(event);
    }

    /** Chien de garde : la page de l'activité à l'écran (elle change si l'écran est refait). */
    private static final Gardien.Page GARDIEN_PAGE = new Gardien.Page() {
        @Override public void recharger() {
            MainActivity a = courante;
            if (a == null || a.web == null) return;
            Gardien.nouvellePage();
            a.web.reload();
        }

        @Override public boolean maintenance() {
            if (android.os.Debug.isDebuggerConnected()) return true;
            MainActivity a = courante;
            return a != null && a.kioskPaused();
        }
    };

    /** Journal.urgent : le journal part à la famille sans attendre. */
    static void incident() {
        MainActivity a = courante;
        if (a != null && a.sync != null) a.sync.incident();
    }

    private volatile boolean aLEcran;

    private boolean kioskPaused() {
        return prefs.getBoolean("kioskPaused", false);
    }

    private void setKioskPaused(boolean paused) {
        prefs.edit().putBoolean("kioskPaused", paused).apply();
        if (paused) {
            try { stopLockTask(); } catch (Exception e) { Log.w(TAG, "stopLockTask", e); }
        } else {
            enterKiosk();
        }
    }

    // ---------- Éteindre pour le colis (Tanguy, 06/12) ----------
    // En kiosque, le bouton marche/arrêt n'ouvre aucun menu : la tablette voyageait allumée dans le carton et
    // arrivait vide. Dernière étape de « Préparer l'envoi » : dans le cadre d'identité (appui de 5 s sur le logo),
    // « Éteindre pour le colis » rend le menu du bouton marche/arrêt pour 10 minutes, une seule fois : au
    // rallumage (chez le client), setupDeviceOwner le retire, le kiosque est revenu seul. Refusé sous 50 % de
    // batterie (la tablette est chargée entre 60 et 70 %) et pour une tablette déjà chez sa famille (Mamie
    // ne peut jamais l'ouvrir, même par hasard).
    static final int EXTINCTION_BATTERIE_MIN = ExtinctionColis.BATTERIE_MIN;
    static final long EXTINCTION_MS = ExtinctionColis.DUREE_MS;
    static final long EXTINCTION_VEILLE_MS = ExtinctionColis.VEILLE_MS;
    // Relecture du 07/12 : la fenêtre est surveillée toutes les 5 s (plus seulement à la 10e minute) : elle se ferme
    // dès que la tablette entre dans une famille (« Colis déposé » cliqué alors qu'elle est encore allumée), et
    // l'heure de la tablette qui saute (remise à l'heure par le réseau) ne peut plus la garder ouverte.
    private final Runnable veilleExtinction = new Runnable() {
        @Override
        public void run() {
            handler.removeCallbacks(this);
            if (prefs.getLong("extinctionJusqua", 0) == 0) return;
            if (!extinctionPermise()) {
                fermerExtinction("tablette entrée dans une famille");
            } else if (!extinctionValable()) {
                fermerExtinction("10 minutes passées");
            } else {
                handler.postDelayed(this, EXTINCTION_VEILLE_MS);
            }
        }
    };

    /** Extinction ou redémarrage en cours : le menu est retiré AVANT l'arrêt, sans attendre le rallumage. */
    private final android.content.BroadcastReceiver arretTablette = new android.content.BroadcastReceiver() {
        @Override
        public void onReceive(Context context, Intent intent) {
            // Vraie extinction pour le colis : le Wi-Fi de Papote ne part pas chez le client (Tanguy, 23/12).
            boolean colis = ExtinctionColis.oublierWifi(extinctionPermise(), extinctionValable());
            // Pour le serveur (Sync.colisValue) ; écrit tout de suite, la tablette s'éteint. « Bonjour » vu à l'atelier
            // (tablette redémarrée pendant la préparation) sera redit chez le client.
            if (colis) prefs.edit().remove(ChezPapote.BONJOUR).putLong(ChezPapote.ETEINTE, Horloge.maintenantServeur() > 0 ? Horloge.maintenantServeur() : System.currentTimeMillis()).commit();
            if (colis && wifi != null) {
                int n = wifi.oublierSauf(prefs.getStringSet(ChezPapote.WIFI_MAISON, new java.util.HashSet<>()));
                Journal.log(MainActivity.this, "Éteindre pour le colis : " + (n < 0 ? "Wi-Fi pas oubliés (Android refuse)" : n + " Wi-Fi oubliés"));
            }
            fermerExtinction("la tablette s'éteint");
        }
    };

    private int bootCount() {
        try {
            return Settings.Global.getInt(getContentResolver(), Settings.Global.BOOT_COUNT, -1);
        } catch (Exception e) {
            return -1;
        }
    }

    private int batteriePourcent() {
        try {
            android.os.BatteryManager bm = (android.os.BatteryManager) getSystemService(Context.BATTERY_SERVICE);
            int n = bm == null ? -1 : bm.getIntProperty(android.os.BatteryManager.BATTERY_PROPERTY_CAPACITY);
            if (n >= 0 && n <= 100) return n;
            Intent b = registerReceiver(null, new IntentFilter(Intent.ACTION_BATTERY_CHANGED));
            int niveau = b == null ? -1 : b.getIntExtra(android.os.BatteryManager.EXTRA_LEVEL, -1);
            int echelle = b == null ? -1 : b.getIntExtra(android.os.BatteryManager.EXTRA_SCALE, -1);
            return niveau >= 0 && echelle > 0 ? Math.round(niveau * 100f / echelle) : -1;
        } catch (Exception e) {
            return -1;
        }
    }

    /** Sur le secteur ou en USB : les consignes demandent alors de débrancher avant d'éteindre. */
    private boolean branchee() {
        try {
            Intent b = registerReceiver(null, new IntentFilter(Intent.ACTION_BATTERY_CHANGED));
            return b != null && b.getIntExtra(android.os.BatteryManager.EXTRA_PLUGGED, 0) != 0;
        } catch (Exception e) {
            return false;
        }
    }

    /** Pas encore chez la personne : sans famille, ou reliée mais encore chez Papote (23/12). */
    private boolean extinctionPermise() {
        return ChezPapote.extinctionPermise(prefs.getString("fid", null) != null, prefs.getString(ChezPapote.MOTIF, null));
    }

    private boolean extinctionValable() {
        return ExtinctionColis.valable(prefs.getLong("extinctionJusqua", 0), System.currentTimeMillis(),
                prefs.getLong("extinctionOuverteA", -1), SystemClock.elapsedRealtime(),
                prefs.getInt("extinctionBoot", -2), bootCount());
    }

    private void oublierExtinction() {
        prefs.edit().remove("extinctionJusqua").remove("extinctionBoot").remove("extinctionOuverteA").apply();
    }

    /** Fenêtre « Éteindre pour le colis » encore ouverte (écran refait entre-temps) ; jamais pour une tablette reliée. */
    private boolean extinctionOuverte() {
        if (prefs.getLong("extinctionJusqua", 0) == 0) return false;
        boolean ouverte = extinctionPermise() && extinctionValable();
        if (!ouverte) {
            oublierExtinction();
        } else {
            handler.removeCallbacks(veilleExtinction);
            handler.postDelayed(veilleExtinction, EXTINCTION_VEILLE_MS);
        }
        return ouverte;
    }

    private String ouvrirExtinction() {
        JSONObject r = new JSONObject();
        try {
            int batterie = batteriePourcent();
            r.put("batterie", batterie);
            if (!extinctionPermise()) return r.put("ok", false).put("raison", "famille").toString();
            // Batterie illisible : refusé aussi (jamais un colis qui risque d'arriver vide).
            if (batterie < EXTINCTION_BATTERIE_MIN) {
                Journal.log(this, "Éteindre pour le colis : refusé, batterie à " + batterie + " %");
                return r.put("ok", false).put("raison", "batterie").put("minimum", EXTINCTION_BATTERIE_MIN).toString();
            }
            // Le menu est rendu ici même (plus en différé) : si Android refuse, la tablette ne dit pas « Prête ».
            if (isDeviceOwner()) {
                dpm().setLockTaskFeatures(admin(), DevicePolicyManager.LOCK_TASK_FEATURE_GLOBAL_ACTIONS);
            }
            prefs.edit().putLong("extinctionJusqua", System.currentTimeMillis() + EXTINCTION_MS)
                    .putLong("extinctionOuverteA", SystemClock.elapsedRealtime())
                    .putInt("extinctionBoot", bootCount()).apply();
            handler.post(() -> {
                handler.removeCallbacks(veilleExtinction);
                handler.postDelayed(veilleExtinction, EXTINCTION_VEILLE_MS);
            });
            Journal.log(this, "Éteindre pour le colis : menu du bouton marche/arrêt ouvert 10 min, batterie à " + batterie + " %");
            return r.put("ok", true).put("minutes", EXTINCTION_MS / 60_000).put("branchee", branchee()).toString();
        } catch (Exception e) {
            Log.w(TAG, "Éteindre pour le colis", e);
            // Menu peut-être rendu avant l'erreur : il est retiré, rien ne reste ouvert sans consignes à l'écran.
            try {
                if (isDeviceOwner()) dpm().setLockTaskFeatures(admin(), DevicePolicyManager.LOCK_TASK_FEATURE_NONE);
            } catch (Exception ignored) { }
            oublierExtinction();
            return "{\"ok\":false,\"raison\":\"erreur\"}";
        }
    }

    private void fermerExtinction(String pourquoi) {
        handler.removeCallbacks(veilleExtinction);
        if (prefs.getLong("extinctionJusqua", 0) == 0) return;
        oublierExtinction();
        if (isDeviceOwner()) {
            try {
                dpm().setLockTaskFeatures(admin(), DevicePolicyManager.LOCK_TASK_FEATURE_NONE);
            } catch (Exception e) {
                Log.w(TAG, "Fin de « Éteindre pour le colis »", e);
            }
        }
        Journal.log(this, "Éteindre pour le colis : menu du bouton marche/arrêt retiré (" + pourquoi + ")");
        // Les consignes ne restent pas à l'écran sans le menu (tablette entrée dans une famille entre-temps).
        callPage("extinctionFinie", new JSONObject());
    }

    private ComponentName admin() {
        return new ComponentName(this, AdminReceiver.class);
    }

    private DevicePolicyManager dpm() {
        return (DevicePolicyManager) getSystemService(Context.DEVICE_POLICY_SERVICE);
    }

    private boolean isDeviceOwner() {
        return dpm().isDeviceOwnerApp(getPackageName());
    }

    // Tablette en français : menus d'Android et clavier AZERTY. Possible seulement si l'installateur
    // a accordé CHANGE_CONFIGURATION et WRITE_SETTINGS ; sinon rien ne change.
    private void setFrench() {
        if (getResources().getConfiguration().getLocales().get(0).getLanguage().equals("fr")) return;
        if (checkSelfPermission("android.permission.CHANGE_CONFIGURATION") != PackageManager.PERMISSION_GRANTED) {
            Log.i(TAG, "Langue : permission CHANGE_CONFIGURATION absente");
            return;
        }
        try {
            Class.forName("com.android.internal.app.LocalePicker")
                    .getMethod("updateLocales", android.os.LocaleList.class)
                    .invoke(null, new android.os.LocaleList(java.util.Locale.FRANCE));
            Log.i(TAG, "Langue : tablette passée en français");
        } catch (Throwable e) {
            Log.w(TAG, "Langue : passage en français impossible", e);
        }
    }

    private void setupDeviceOwner() {
        setFrench();
        if (!isDeviceOwner()) return;
        DevicePolicyManager dpm = dpm();
        ComponentName admin = admin();
        try {
            // « Papote Charge » : sa fenêtre invisible doit pouvoir s'ouvrir une seconde en mode kiosque (voir Charge.java).
            dpm.setLockTaskPackages(admin, new String[]{getPackageName(), Charge.MINI_APPLI});
            // Pas de menu « Éteindre / Redémarrer » sur le bouton marche/arrêt, sauf pendant les 10 min ouvertes par
            // « Éteindre pour le colis » (écran refait entre-temps : la fenêtre reste ouverte, pas au redémarrage).
            dpm.setLockTaskFeatures(admin, extinctionOuverte()
                    ? DevicePolicyManager.LOCK_TASK_FEATURE_GLOBAL_ACTIONS : DevicePolicyManager.LOCK_TASK_FEATURE_NONE);
            for (String r : RESTRICTIONS) dpm.addUserRestriction(admin, r);
            // Appels par la carte SIM (chantier téléphone 29/10) : Mamie appelle ses proches par la ligne.
            // Avant, les appels sortants étaient interdits (DISALLOW_OUTGOING_CALLS) : levé sur les tablettes déjà installées.
            dpm.clearUserRestriction(admin, UserManager.DISALLOW_OUTGOING_CALLS);
            Telephone.preparer(this);
            // Les SMS servent aux alertes de Papote : plus bloqués (l'appli Messages reste désactivée,
            // rien ne s'affiche). Envoi autorisé d'office.
            dpm.clearUserRestriction(admin, UserManager.DISALLOW_SMS);
            dpm.setPermissionGrantState(admin, getPackageName(), Manifest.permission.SEND_SMS,
                    DevicePolicyManager.PERMISSION_GRANT_STATE_GRANTED);
            dpm.setPermissionGrantState(admin, getPackageName(), Manifest.permission.RECEIVE_SMS,
                    DevicePolicyManager.PERMISSION_GRANT_STATE_GRANTED);
            IntentFilter home = new IntentFilter(Intent.ACTION_MAIN);
            home.addCategory(Intent.CATEGORY_HOME);
            home.addCategory(Intent.CATEGORY_DEFAULT);
            dpm.addPersistentPreferredActivity(admin, home,
                    new ComponentName(getPackageName(), MainActivity.class.getName()));
            hideOtherLaunchers(dpm, admin);
            Installation.applisApresInstallation(this, dpm, admin);
            dpm.setKeyguardDisabled(admin, true);
            dpm.setStatusBarDisabled(admin, true);
            // Fuseau horaire : toujours Europe/Paris (Papote n'est vendu qu'en France). Sinon la veille de
            // 21 h à 6 h 30, les rappels et l'horloge suivent le fuseau deviné par Android, parfois faux sans
            // carte SIM (inspection 5, 3/11). L'heure elle-même reste automatique (réseau).
            try {
                if (android.os.Build.VERSION.SDK_INT >= 30) dpm.setAutoTimeZoneEnabled(admin, false);
                if (!"Europe/Paris".equals(java.util.TimeZone.getDefault().getID())) {
                    boolean ok = dpm.setTimeZone(admin, "Europe/Paris");
                    Log.i(TAG, "Fuseau horaire mis à Europe/Paris : " + ok);
                }
            } catch (Throwable e) {
                Log.w(TAG, "Fuseau horaire", e);
            }
            // Luminosité automatique en journée, si la tablette a un capteur de lumière.
            android.hardware.SensorManager sm = (android.hardware.SensorManager) getSystemService(SENSOR_SERVICE);
            if (sm != null && sm.getDefaultSensor(android.hardware.Sensor.TYPE_LIGHT) != null) {
                dpm.setSystemSetting(admin, Settings.System.SCREEN_BRIGHTNESS_MODE,
                        String.valueOf(Settings.System.SCREEN_BRIGHTNESS_MODE_AUTOMATIC));
            }
            // Écran toujours allumé quand la tablette est branchée (secteur, USB ou sans fil).
            dpm.setGlobalSetting(admin, Settings.Global.STAY_ON_WHILE_PLUGGED_IN, "7");
        } catch (Exception e) {
            Log.w(TAG, "Configuration du kiosque incomplète", e);
        }
    }

    /**
     * Les autres écrans d'accueil sont masqués : la Blackview Tab 60 Pro démarre sur son propre bureau
     * malgré l'accueil imposé et bloque le lancement de Papote au démarrage (1 à 2 min de bureau).
     * Masqué ne veut pas dire effacé : retirer-papote les remet (removeDeviceOwner).
     */
    private void hideOtherLaunchers(DevicePolicyManager dpm, ComponentName admin) {
        Intent home = new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME);
        java.util.Set<String> hidden = new java.util.HashSet<>(prefs.getStringSet("launchersMasques", new java.util.HashSet<>()));
        for (android.content.pm.ResolveInfo ri : getPackageManager().queryIntentActivities(home, PackageManager.MATCH_ALL)) {
            String pkg = ri.activityInfo.packageName;
            // com.android.settings sert d'accueil de secours à Android : on n'y touche pas.
            if (pkg.equals(getPackageName()) || pkg.equals("com.android.settings")) continue;
            try {
                if (dpm.setApplicationHidden(admin, pkg, true)) {
                    hidden.add(pkg);
                    Journal.log(this, "Écran d'accueil masqué : " + pkg);
                }
            } catch (Exception e) {
                Log.w(TAG, "Masquage de " + pkg, e);
            }
        }
        // Conso SIM (Tanguy 15/12, chaque Mo compte) : applis du fabricant sans usage chez Mamie, trouvées par un
        // morceau de leur nom (Installation.A_CACHER_PAR_NOM : « artorial » de Blackview, « cplog » journaux du modem
        // Unisoc, 23/12). Masquées comme les autres écrans d'accueil (remises par removeDeviceOwner), quel que soit
        // leur nom exact ; jamais une appli persistante d'Android (téléphone, modem).
        for (android.content.pm.ApplicationInfo ai : getPackageManager().getInstalledApplications(0)) {
            if (!Installation.aCacherParNom(ai.packageName, ai.flags, getPackageName())) continue;
            try {
                if (dpm.setApplicationHidden(admin, ai.packageName, true)) {
                    hidden.add(ai.packageName);
                    Journal.log(this, "Appli du fabricant masquée (carte SIM) : " + ai.packageName);
                }
            } catch (Exception e) {
                Log.w(TAG, "Masquage de " + ai.packageName, e);
            }
        }
        // Applis Google sans usage chez Mamie (17/12, conso SIM) : cachées aussi sur les tablettes déjà installées
        // (la liste de l'installation ne repasse pas sur elles). Remises par removeDeviceOwner.
        for (String pkg : Installation.INUTILES_17_12) {
            try {
                if (dpm.setApplicationHidden(admin, pkg, true)) {
                    hidden.add(pkg);
                    Journal.log(this, "Appli Google masquée (carte SIM) : " + pkg);
                }
            } catch (Exception e) {
                Log.w(TAG, "Masquage de " + pkg, e);
            }
        }
        // Sauvegarde Google des applis : rien à sauvegarder sur la tablette (tout est chez Papote), et elle peut
        // passer par la carte SIM. Coupée ; removeDeviceOwner la laisse coupée (rien à remettre).
        try { dpm.setBackupServiceEnabled(admin, false); } catch (Exception e) { Log.w(TAG, "Sauvegarde Google", e); }
        // Enregistreur d'appels de Blackview : son bouton « magnéto » s'affichait par-dessus Papote à chaque
        // appel téléphone (Tanguy, T-003, 13/11). Masqué de la même façon, remis par removeDeviceOwner.
        for (String pkg : new String[]{"com.blackview.call.recorder"}) {
            try {
                if (dpm.setApplicationHidden(admin, pkg, true)) {
                    hidden.add(pkg);
                    Journal.log(this, "Enregistreur d'appels masqué : " + pkg);
                }
            } catch (Exception e) {
                Log.w(TAG, "Masquage de " + pkg, e);
            }
        }
        prefs.edit().putStringSet("launchersMasques", hidden).apply();
    }

    private void removeDeviceOwner() {
        if (!isDeviceOwner()) return;
        DevicePolicyManager dpm = dpm();
        ComponentName admin = admin();
        for (String pkg : prefs.getStringSet("launchersMasques", new java.util.HashSet<>())) {
            try { dpm.setApplicationHidden(admin, pkg, false); } catch (Exception e) { Log.w(TAG, "Démasquage de " + pkg, e); }
        }
        prefs.edit().remove("launchersMasques").apply();
        try {
            dpm.clearPackagePersistentPreferredActivities(admin, getPackageName());
            for (String r : RESTRICTIONS) dpm.clearUserRestriction(admin, r);
            dpm.setLockTaskFeatures(admin, DevicePolicyManager.LOCK_TASK_FEATURE_GLOBAL_ACTIONS);
            dpm.setKeyguardDisabled(admin, false);
            dpm.setStatusBarDisabled(admin, false);
            dpm.setLockTaskPackages(admin, new String[0]);
        } catch (Exception e) {
            Log.w(TAG, "Nettoyage du kiosque", e);
        }
        dpm.clearDeviceOwnerApp(getPackageName());
    }

    private void enterKiosk() {
        if (kioskPaused() || !isDeviceOwner()) return;
        // Propriétaire de l'appareil devenu pendant que l'app tournait : le kiosque n'était pas configuré.
        if (!dpm().isLockTaskPermitted(getPackageName())) setupDeviceOwner();
        if (!dpm().isLockTaskPermitted(getPackageName())) return;
        ActivityManager am = (ActivityManager) getSystemService(Context.ACTIVITY_SERVICE);
        if (am.getLockTaskModeState() == ActivityManager.LOCK_TASK_MODE_NONE) {
            try { startLockTask(); } catch (Exception e) { Log.w(TAG, "startLockTask", e); }
        }
    }

    @SuppressWarnings("deprecation")
    private void hideSystemBars() {
        getWindow().getDecorView().setSystemUiVisibility(
                View.SYSTEM_UI_FLAG_IMMERSIVE
                        | View.SYSTEM_UI_FLAG_FULLSCREEN
                        | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                        | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                        | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                        | View.SYSTEM_UI_FLAG_LAYOUT_STABLE);
        if (Build.VERSION.SDK_INT >= 30) {
            android.view.WindowInsetsController c = getWindow().getInsetsController();
            if (c != null) {
                // Pas de barre « passagère » : avec la barre d'état désactivée, Android ne la retire
                // jamais (bande grise en haut). Un glissement l'affiche pour de bon, et rehideBars
                // la masque quelques secondes plus tard.
                c.setSystemBarsBehavior(android.view.WindowInsetsController.BEHAVIOR_SHOW_BARS_BY_SWIPE);
                c.hide(android.view.WindowInsets.Type.statusBars() | android.view.WindowInsets.Type.navigationBars());
            }
        }
    }

    /**
     * La barre du haut peut rester affichée après un glissement depuis le bord :
     * on la masque de nouveau dès qu'elle apparaît, puis toutes les 3 secondes par sécurité.
     */
    private final Runnable rehideBars = new Runnable() {
        @Override
        public void run() {
            hideSystemBars();
            handler.postDelayed(this, 3000);
        }
    };

    /**
     * Chaque minute : en journée (7h-23h), l'écran doit être allumé, à luminosité normale.
     * Rallume l'écran le matin s'il s'est éteint dans la nuit (bouton, coupure), et rétablit
     * la luminosité si la page n'a pas pu le faire elle-même.
     */
    private static final java.util.concurrent.ExecutorService smsFil =
            java.util.concurrent.Executors.newSingleThreadExecutor(r -> {
                Thread t = new Thread(r, "papote-sms");
                t.setDaemon(true);
                return t;
            });

    private final Runnable daytimeWatch = new Runnable() {
        @SuppressWarnings("deprecation")
        @Override
        public void run() {
            handler.postDelayed(this, 60_000);
            final SmsAlert alert = smsAlert;
            if (alert != null) smsFil.execute(alert::check); // un seul fil réutilisé, pas un nouveau par minute
            if (kioskPaused()) return;
            // Mode kiosque perdu (écran de contrôle, mise à jour…) : sans lui, le bouton marche/arrêt
            // rouvre le menu « Éteindre / Redémarrer ». Remis tout de suite, de jour comme de nuit.
            if (aLEcran && isDeviceOwner()) {
                ActivityManager am = (ActivityManager) getSystemService(Context.ACTIVITY_SERVICE);
                if (am.getLockTaskModeState() == ActivityManager.LOCK_TASK_MODE_NONE) {
                    Journal.log(MainActivity.this, "Mode kiosque retrouvé éteint : remis");
                    enterKiosk();
                }
            }
            if (repos()) return;
            if (Veille.isNight(MainActivity.this)) return;
            try {
                PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
                if (!pm.isInteractive()) {
                    Log.i(TAG, "Journée : on rallume l'écran");
                    Journal.log(MainActivity.this, "Journée : écran trouvé éteint, rallumé");
                    PowerManager.WakeLock wl = pm.newWakeLock(PowerManager.SCREEN_BRIGHT_WAKE_LOCK
                            | PowerManager.ACQUIRE_CAUSES_WAKEUP, "papote:matin");
                    wl.acquire(10_000);
                }
                WindowManager.LayoutParams lp = getWindow().getAttributes();
                // Luminosité réglée par la famille : appliquée ici aussi, un changement prend donc une minute au plus.
                int reglage = Luminosite.reglage(MainActivity.this);
                float voulue = Luminosite.voulue(reglage, dimmed, apercuLuminosite);
                if (Math.abs(lp.screenBrightness - voulue) > 0.005f) {
                    lp.screenBrightness = voulue;
                    getWindow().setAttributes(lp);
                }
            } catch (Exception e) {
                Log.w(TAG, "Réveil du matin", e);
            }
        }
    };

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) hideSystemBars();
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (web != null) web.onResume();
        aLEcran = true;
        Gardien.aLEcran(true);
        handler.removeCallbacks(rehideBars);
        handler.post(rehideBars);
        if (simPinOuvert) terminerSimPin(); // retour du réglage du code de la carte SIM
        enterKiosk();
    }

    @Override
    protected void onPause() {
        aLEcran = false;
        handler.removeCallbacks(appuiLongVolume); // la touche relâchée ailleurs n'arrive jamais ici
        Gardien.aLEcran(false);
        if (web != null) web.onPause();
        handler.removeCallbacks(rehideBars);
        super.onPause();
    }

    @Override
    protected void onDestroy() {
        if (courante == this) courante = null;
        if (secours) { // écran jamais construit : rien à défaire
            super.onDestroy();
            return;
        }
        AppelGsm.oublier(this);
        stopVoixEssai();
        if (tts != null) { try { tts.shutdown(); } catch (Exception ignored) { } }
        try { unregisterReceiver(screenOff); } catch (Exception ignored) { }
        try { unregisterReceiver(ecranRallume); } catch (Exception ignored) { }
        resterEveillee(false);
        handler.removeCallbacks(eteindreEcran);
        delaiEcran(false);
        try { unregisterReceiver(powerChange); } catch (Exception ignored) { }
        try { unregisterReceiver(arretTablette); } catch (Exception ignored) { }
        callAudio.release();
        voicePlayer.stop();
        stopCarillon();
        sync.stop();
        handler.removeCallbacksAndMessages(null);
        if (web != null) web.destroy();
        web = null;
        super.onDestroy();
    }

    @SuppressWarnings("deprecation")
    @Override
    public void onBackPressed() {
        // Le bouton retour ne fait rien : l'accueil est toujours accessible dans la page.
    }
}
