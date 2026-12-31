package fr.mapapote.famille;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.provider.MediaStore;
import android.provider.Settings;
import android.view.ViewGroup;
import android.webkit.CookieManager;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.window.OnBackInvokedDispatcher;

import androidx.core.app.NotificationManagerCompat;
import androidx.core.content.FileProvider;
import androidx.core.content.IntentCompat;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowInsetsCompat;

import com.google.firebase.messaging.FirebaseMessaging;

import java.io.File;
import java.io.InputStream;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * Papote dans sa propre fenêtre (WebView), plus dans Chrome (choix de Tanguy, 23/12). Chrome gardait la main sur la
 * galerie (pas de limite à 5 photos), l'envoi (arrêté dès qu'on quittait l'appli) et les autorisations (fenêtres
 * « Chrome » qui perdaient les proches). Ici, c'est l'appli qui demande, choisit et garde l'envoi en vie.
 *
 * Plus d'écran natif au premier lancement : la page montre « Configurer votre téléphone » juste après la connexion
 * (web/js/configurer.js, Tanguy 23/12) et demande chaque autorisation par PapoteAndroid.demander. L'adresse reçoit ?natif=<jeton> : l'app famille range ce jeton avec le compte
 * (web/js/push.js), le serveur fait sonner ce téléphone par lui. La page reconnaît l'appli par son « referrer »
 * android-app://fr.mapapote.famille (comme dans Chrome) et par window.PapoteAndroid.
 *
 * Caméra et micro : demandés par la page au moment du geste (web/js/autorisations.js), l'appli pose seulement la
 * question d'Android. Galerie : sélecteur de photos d'Android limité au nombre qui reste (PapoteAndroid.limitePhotos).
 * Envoi en cours : la page le dit (PapoteAndroid.envoi), {@link EnvoiService} garde l'appli en vie et montre l'avancée.
 */
public class Ouverture extends Activity {
    static final String HOTE = "app.mapapote.fr";
    /** Hôtes qui restent dans la fenêtre Papote ; tout le reste s'ouvre dans le navigateur. */
    private static final List<String> HOTES = Arrays.asList(HOTE, "connexion.mapapote.fr", "papote-famille.firebaseapp.com");
    /** La page reconnaît l'appli Android à ce « referrer » (web/js/push.js, launchFromAndroidApp). */
    private static final String REFERRER = "android-app://fr.mapapote.famille/";

    private static final String PREFS = "ouverture";
    private static final String JETON = "jeton";
    /** Autorisation déjà demandée une fois : sans réponse possible d'Android ensuite, elle est « bloquée ». */
    private static final String DEMANDEE = "demandee.";
    /**
     * Paramètres que seule l'app donne à la page. Retirés de l'adresse reçue (lien
     * https://app.mapapote.fr/?natif=… ouvert par l'app) avant d'ajouter les siens : un lien ne doit
     * pas pouvoir donner à la page le jeton d'un autre téléphone.
     */
    private static final List<String> PARAMS_APP = Arrays.asList("natif", "notifs", "cle", "contacts", "contactFait");
    /** Sans réseau, le jeton peut ne jamais arriver : on ouvre quand même l'app. */
    private static final long ATTENTE_JETON_MS = 4000;

    private static final int DEMANDE_NOTIFS = 1;
    private static final int DEMANDE_PAGE_MEDIA = 4;
    private static final int CONTACT = 11;
    private static final int PAIEMENT = 12;
    private static final int DEMANDE_MEDIA = 2;
    private static final int DEMANDE_CAMERA_FICHIER = 3;
    private static final int CHOIX_FICHIERS = 10;

    /** Photos qu'il reste à choisir dans la galerie (la page le dit juste avant ; 5 par défaut). */
    static final int MAX_PHOTOS = 5;

    WebView page;
    private FrameLayout cadre;
    private boolean chargee;
    private boolean jetonAttendu;
    /** Étape suivante, au retour d'un écran de réglages ouvert par l'app. */
    private Runnable auRetour;
    private PermissionRequest enAttente;
    private ValueCallback<Uri[]> choixEnCours;
    private Uri photoPrise;
    private Intent choixApresCamera;
    private volatile int limitePhotos = MAX_PHOTOS;
    /** Partage reçu d'une autre appli (Galerie, WhatsApp…) : servi à la page par /__natif/partage/… */
    private final List<Uri> partage = new ArrayList<>();
    private String textePartage;
    /** Vidéos rendues légères par le téléphone (voir {@link VideoPrete}). */
    private VideoPrete videos;
    /** Photos et fichiers enregistrés dans le téléphone (voir {@link Rangement}). */
    private Rangement rangement;
    /** Dernière fois qu'Android a fermé le moteur de la page (manque de mémoire). */
    private static long moteurFermeLe;

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        Appels.creerCanaux(this);
        EnvoiService.creerCanal(this);
        Raccourci.verifier(this);
        cadre = new FrameLayout(this);
        cadre.setBackgroundColor(getColor(R.color.creme));
        setContentView(cadre);
        // Android 15+ dessine l'appli sous les barres du haut et du bas : la page s'arrête à leurs bords, et au-dessus
        // du clavier quand il est ouvert (la page voit sa hauteur changer, comme dans Chrome).
        ViewCompat.setOnApplyWindowInsetsListener(cadre, (v, encarts) -> {
            Insets barres = encarts.getInsets(WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout());
            Insets clavier = encarts.getInsets(WindowInsetsCompat.Type.ime());
            v.setPadding(barres.left, barres.top, barres.right, Math.max(barres.bottom, clavier.bottom));
            return WindowInsetsCompat.CONSUMED;
        });
        videos = new VideoPrete(this);
        rangement = new Rangement(this);
        page = new WebView(this);
        page.setBackgroundColor(getColor(R.color.creme));
        // L'envoi continue quand l'appli passe derrière : Android garde le moteur de la page prioritaire.
        page.setRendererPriorityPolicy(WebView.RENDERER_PRIORITY_IMPORTANT, false);
        cadre.addView(page, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        reglerPage();
        if (Build.VERSION.SDK_INT >= 33) {
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(OnBackInvokedDispatcher.PRIORITY_DEFAULT, this::retour);
        }
        Uri data = getIntent().getData();
        noterPartage(getIntent());
        // Ouverte depuis « Répondre » : la sonnerie a fait son travail ; pas de réglages par-dessus un appel.
        if (data != null && data.getQueryParameter("appel") != null) {
            Appels.arreter(this, data.getQueryParameter("appel"));
            recupererJeton();
            return;
        }
        recupererJeton();
    }

    @SuppressLint({"SetJavaScriptEnabled", "JavascriptInterface"})
    private void reglerPage() {
        WebSettings r = page.getSettings();
        r.setJavaScriptEnabled(true);
        r.setDomStorageEnabled(true);
        r.setDatabaseEnabled(true);
        r.setMediaPlaybackRequiresUserGesture(false);
        r.setAllowFileAccess(false);
        r.setAllowContentAccess(true);
        r.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        // Police du téléphone au maximum : la page garde sa taille, comme l'écran d'appel (setTextZoom, 04/12).
        r.setTextZoom(100);
        // « PapoteAndroid/x » : la page sait qu'elle est dans l'appli (textes des autorisations, pas de Google).
        r.setUserAgentString(r.getUserAgentString() + " PapoteAndroid/" + versionAppli());
        CookieManager.getInstance().setAcceptCookie(true);
        CookieManager.getInstance().setAcceptThirdPartyCookies(page, true);
        page.addJavascriptInterface(new Pont(), "PapoteAndroid");
        page.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest req) {
                return ouvrirAilleurs(req.getUrl());
            }

            @Override
            public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest req) {
                WebResourceResponse video = servirVideo(req.getUrl());
                return video != null ? video : servirPartage(req.getUrl());
            }

            // Android ferme le moteur de la page quand la mémoire manque (appareil photo ouvert, vieux téléphone). Sans
            // réponse ici, c'est toute l'appli qui s'arrête : elle se rouvre, la page reprend ce qu'elle avait gardé.
            @Override
            public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail detail) {
                long maintenant = SystemClock.elapsedRealtime();
                boolean deuxFois = moteurFermeLe > 0 && maintenant - moteurFermeLe < 10_000;
                moteurFermeLe = maintenant;
                cadre.removeView(v);
                v.destroy();
                page = new WebView(Ouverture.this); // vide, le temps que l'écran se ferme (onPause, onDestroy s'en servent)
                if (deuxFois) finish(); else recreate();
                return true;
            }

            @Override
            public void onPageFinished(WebView v, String url) {
                if (!partage.isEmpty()) donnerPartage();
            }

            @Override
            public void onReceivedError(WebView v, WebResourceRequest req, WebResourceError err) {
                // La page elle-même ne se charge pas (réseau coupé, Wi-Fi sans internet) et aucune copie hors ligne
                // ne répond : écran Papote qui attend le réseau, plutôt que la page d'erreur d'Android.
                if (req.isForMainFrame() && !HorsLigne.connecte(Ouverture.this)) {
                    startActivity(new Intent(Ouverture.this, HorsLigne.class).setData(getIntent().getData()));
                    finish();
                }
            }
        });
        page.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onPermissionRequest(PermissionRequest demande) {
                runOnUiThread(() -> autoriser(demande));
            }

            @Override
            public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> retour, FileChooserParams params) {
                return choisirFichiers(retour, params);
            }
        });
        page.setDownloadListener((url, ua, disposition, type, taille) -> {
            // Téléchargement d'un vrai fichier en ligne (pas un blob: de la page) : le navigateur s'en charge.
            if (url != null && url.startsWith("https://")) ouvrirAilleurs(Uri.parse(url));
        });
    }

    // onRestart et non onResume : la fermeture d'une demande d'autorisation relance aussi onResume.
    @Override
    protected void onRestart() {
        super.onRestart();
        if (auRetour != null && !isFinishing()) {
            Runnable suite = auRetour;
            auRetour = null;
            suite.run();
        }
    }

    private void recupererJeton() {
        if (jetonAttendu) return;
        jetonAttendu = true;
        Handler principal = new Handler(Looper.getMainLooper());
        principal.postDelayed(this::charger, ATTENTE_JETON_MS);
        try {
            FirebaseMessaging.getInstance().getToken().addOnCompleteListener(t -> {
                if (t.isSuccessful() && t.getResult() != null) memoriserJeton(this, t.getResult());
                principal.post(this::charger);
            });
        } catch (IllegalStateException e) {
            // Firebase absent (essais) : la page s'ouvre sans jeton.
            principal.post(this::charger);
        }
    }

    private void charger() {
        if (chargee || isFinishing()) return;
        chargee = true;
        // Sans réseau : écran Papote qui attend le réseau (la page peut aussi répondre hors ligne une fois visitée).
        if (!HorsLigne.connecte(this) && !prefs(this).getBoolean("dejaOuverte", false)) {
            startActivity(new Intent(this, HorsLigne.class).setData(getIntent().getData()));
            finish();
            return;
        }
        prefs(this).edit().putBoolean("dejaOuverte", true).apply();
        ouvrir(getIntent());
    }

    private void ouvrir(Intent intent) {
        Map<String, String> entetes = new HashMap<>();
        entetes.put("Referer", REFERRER);
        page.loadUrl(adresse(intent).toString(), entetes);
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        noterPartage(intent);
        Uri data = intent.getData();
        if (data != null && data.getQueryParameter("appel") != null) Appels.arreter(this, data.getQueryParameter("appel"));
        if (!chargee) return;
        // Partage seul (Galerie → Papote) : la page déjà ouverte le reçoit, sans tout recharger.
        if (data == null && !partage.isEmpty()) {
            donnerPartage();
            return;
        }
        // Notification ou lien touché, page déjà affichée (relecture 24/12, A8) : la page fait elle-même ce qu'il dit,
        // sans se recharger (un rechargement coupait l'appel ou l'envoi en cours). Elle répond non (connexion par lien,
        // adresse qu'elle ne connaît pas, ancienne page) : rechargement, comme avant.
        if (data != null && "https".equals(data.getScheme()) && HOTE.equals(data.getHost())
                && intent.getStringExtra(Contact.EXTRA_FAIT) == null) {
            String texte = org.json.JSONObject.quote(data.toString());
            page.evaluateJavascript("typeof window.papoteOuvrir === 'function' && window.papoteOuvrir(" + texte + ") === true",
                    r -> { if (!"true".equals(r)) ouvrir(intent); });
            return;
        }
        // Retour d'un réglage : la page est rouverte à cette adresse, avec ses paramètres.
        ouvrir(intent);
    }

    /** L'adresse à ouvrir : celle reçue (lien, notification) ou l'accueil, plus les paramètres de l'appli. */
    Uri adresse(Intent intent) {
        Uri recue = intent.getData();
        if (recue == null || !"https".equals(recue.getScheme()) || !HOTE.equals(recue.getHost())) {
            recue = Uri.parse(getString(R.string.url_app));
        }
        Uri.Builder url = sansParamsApp(recue);
        String jeton = prefs(this).getString(JETON, null);
        if (jeton != null) url.appendQueryParameter("natif", jeton);
        // Notifications bloquées : le téléphone ne sonnera pas. L'app famille le dit (carte rouge
        // vers ReglageNotifs) et ne compte plus ce jeton comme un téléphone prévenu.
        if (!Appels.peutSonner(this)) url.appendQueryParameter("notifs", "0");
        // L'app famille peut demander « Voulez-vous quitter Papote ? » puis fermer l'app (Quitter).
        url.appendQueryParameter("quitter", "1");
        // Clé de ce téléphone : la page la remet dans ses liens papote://appel et papote://quitter (Lien).
        url.appendQueryParameter("cle", Lien.cle(this));
        // L'app sait ouvrir « Créer un contact » d'Android (Contact, papote://contact).
        url.appendQueryParameter("contacts", "1");
        String fait = intent.getStringExtra(Contact.EXTRA_FAIT);
        if (fait != null && fait.matches("0[67][0-9]{8}")) url.appendQueryParameter("contactFait", fait);
        // Android 11+ met en pause une app pas ouverte depuis quelques mois : elle ne recevrait plus les appels.
        if (Build.VERSION.SDK_INT >= 30 && !getPackageManager().isAutoRevokeWhitelisted()) {
            url.appendQueryParameter("pause", "1");
        }
        return url.build();
    }

    /** L'adresse reçue, sans les paramètres que seule l'app donne (PARAMS_APP), les autres gardés. */
    static Uri.Builder sansParamsApp(Uri recue) {
        Uri.Builder url = recue.buildUpon().clearQuery();
        for (String nom : recue.getQueryParameterNames()) {
            if (PARAMS_APP.contains(nom)) continue;
            for (String valeur : recue.getQueryParameters(nom)) url.appendQueryParameter(nom, valeur);
        }
        return url;
    }

    // ---------- Liens ----------

    /**
     * Vrai si le lien quitte la fenêtre Papote : papote://… (écrans de l'appli), site extérieur (aide, paiement),
     * téléphone, e-mail, SMS. Les pages de Papote restent ici.
     */
    boolean ouvrirAilleurs(Uri u) {
        String schema = u.getScheme() == null ? "" : u.getScheme();
        if ("https".equals(schema) && HOTES.contains(u.getHost())) return false;
        if ("blob".equals(schema) || "data".equals(schema) || "about".equals(schema)) return false;
        // Paiement (Stripe) : fenêtre de l'appli qui rend la main au retour (relecture 24/12, A7).
        if (Paiement.estPaiement(u)) {
            startActivityForResult(new Intent(this, Paiement.class).putExtra(Paiement.EXTRA_URL, u.toString()), PAIEMENT);
            return true;
        }
        if ("papote".equals(schema) && "reglages-appli".equals(u.getHost())) {
            ouvrirReglagesAppli();
            return true;
        }
        Intent i;
        try {
            i = "intent".equals(schema) ? Intent.parseUri(u.toString(), Intent.URI_INTENT_SCHEME) : new Intent(Intent.ACTION_VIEW, u);
        } catch (Exception e) {
            return true;
        }
        // papote:// : seulement nos propres écrans (Contact, Quitter, AppelEnCours…).
        if ("papote".equals(schema)) i.setPackage(getPackageName());
        i.addCategory(Intent.CATEGORY_BROWSABLE);
        try {
            startActivity(i);
        } catch (ActivityNotFoundException e) {
            // Aucune appli pour ce lien : rien.
        }
        return true;
    }

    /** « Ouvrir les réglages de Papote » : la page Android de l'appli (Autorisations, Notifications). */
    void ouvrirReglagesAppli() {
        try {
            startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + getPackageName())));
        } catch (Exception e) {
            // rien
        }
    }

    // ---------- Retour ----------

    private void retour() {
        // La page gère son historique (fenêtres, « Voulez-vous quitter Papote ? ») comme dans Chrome.
        if (page.canGoBack()) page.goBack();
        else moveTaskToBack(true);
    }

    @SuppressLint("GestureBackNavigation")
    @Override
    public void onBackPressed() {
        retour();
    }

    // ---------- Caméra et micro (appel, Filmer) ----------

    private void autoriser(PermissionRequest demande) {
        List<String> manque = new ArrayList<>();
        for (String res : demande.getResources()) {
            String perm = permissionDe(res);
            if (perm != null && checkSelfPermission(perm) != PackageManager.PERMISSION_GRANTED) manque.add(perm);
        }
        if (AppelEnCours.bluetoothAManquer(this, demande)) manque.add(Manifest.permission.BLUETOOTH_CONNECT);
        if (manque.isEmpty()) {
            demande.grant(demande.getResources());
            return;
        }
        if (enAttente != null) enAttente.deny();
        enAttente = demande;
        requestPermissions(manque.toArray(new String[0]), DEMANDE_MEDIA);
    }

    private static String permissionDe(String res) {
        return PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(res) ? Manifest.permission.RECORD_AUDIO
                : PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(res) ? Manifest.permission.CAMERA : null;
    }

    @Override
    public void onRequestPermissionsResult(int code, String[] perms, int[] resultats) {
        super.onRequestPermissionsResult(code, perms, resultats);
        if (code == DEMANDE_NOTIFS) {
            direEtat("notifications");
        } else if (code == DEMANDE_PAGE_MEDIA) {
            direEtat("camera");
        } else if (code == DEMANDE_MEDIA && enAttente != null) {
            PermissionRequest demande = enAttente;
            enAttente = null;
            List<String> ok = new ArrayList<>();
            for (String res : demande.getResources()) {
                String perm = permissionDe(res);
                if (perm == null || checkSelfPermission(perm) == PackageManager.PERMISSION_GRANTED) ok.add(res);
            }
            if (ok.size() < demande.getResources().length) {
                // La page reçoit un refus et affiche sa fenêtre (web/js/autorisations.js). Android ne montrera plus
                // sa question : la page propose « Ouvrir les réglages de Papote » (papote://reglages-appli).
                signalerRefus(perms);
            }
            if (ok.isEmpty()) demande.deny();
            else demande.grant(ok.toArray(new String[0]));
        } else if (code == DEMANDE_CAMERA_FICHIER) {
            Intent suite = choixApresCamera;
            choixApresCamera = null;
            if (suite != null && checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) {
                lancerChoix(suite);
            } else {
                signalerRefus(new String[] {Manifest.permission.CAMERA});
                rendreFichiers(null);
            }
        }
    }

    /** Dit à la page ce qu'Android refuse, et si sa question peut encore revenir (sinon : réglages). */
    private void signalerRefus(String[] perms) {
        StringBuilder bloques = new StringBuilder();
        for (String p : perms) {
            if (checkSelfPermission(p) == PackageManager.PERMISSION_GRANTED) continue;
            String nom = Manifest.permission.CAMERA.equals(p) ? "camera" : Manifest.permission.RECORD_AUDIO.equals(p) ? "micro" : null;
            if (nom == null) continue;
            boolean definitif = !shouldShowRequestPermissionRationale(p);
            bloques.append(bloques.length() > 0 ? "," : "").append('"').append(nom).append("\":").append(definitif);
        }
        if (bloques.length() == 0) return;
        page.evaluateJavascript("window.dispatchEvent(new CustomEvent('papote-android-refus',{detail:{" + bloques + "}}))", null);
    }

    // ---------- Galerie, appareil photo, caméra ----------

    private boolean choisirFichiers(ValueCallback<Uri[]> retour, WebChromeClient.FileChooserParams params) {
        if (choixEnCours != null) choixEnCours.onReceiveValue(null);
        choixEnCours = retour;
        String accepte = String.join(",", params.getAcceptTypes()).toLowerCase(java.util.Locale.ROOT);
        boolean video = accepte.contains("video") && !accepte.contains("image");
        boolean image = accepte.contains("image") && !accepte.contains("video");
        boolean plusieurs = params.getMode() == WebChromeClient.FileChooserParams.MODE_OPEN_MULTIPLE;
        Intent choix;
        if (params.isCaptureEnabled() && (image || video)) {
            // « Prendre une photo », « Filmer » : l'appareil photo du téléphone, résultat écrit dans notre dossier.
            choix = new Intent(video ? MediaStore.ACTION_VIDEO_CAPTURE : MediaStore.ACTION_IMAGE_CAPTURE);
            try {
                File dossier = new File(getCacheDir(), "prises");
                if (!dossier.isDirectory() && !dossier.mkdirs()) throw new IllegalStateException();
                File f = new File(dossier, "papote-" + System.currentTimeMillis() + (video ? ".mp4" : ".jpg"));
                photoPrise = FileProvider.getUriForFile(this, getPackageName() + ".fichiers", f);
                choix.putExtra(MediaStore.EXTRA_OUTPUT, photoPrise);
                choix.addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION | Intent.FLAG_GRANT_READ_URI_PERMISSION);
                choix.setClipData(ClipData.newRawUri("", photoPrise));
            } catch (Exception e) {
                photoPrise = null;
            }
            // L'appli déclare la caméra : Android exige l'autorisation même pour l'appareil photo du téléphone.
            if (checkSelfPermission(Manifest.permission.CAMERA) != PackageManager.PERMISSION_GRANTED) {
                choixApresCamera = choix;
                requestPermissions(new String[] {Manifest.permission.CAMERA}, DEMANDE_CAMERA_FICHIER);
                return true;
            }
        } else if ((image || video) && Build.VERSION.SDK_INT >= 33) {
            // Sélecteur de photos d'Android (13+) : il bloque lui-même au nombre qui reste (5 photos par envoi en tout).
            photoPrise = null;
            choix = new Intent(MediaStore.ACTION_PICK_IMAGES).setType(video ? "video/*" : "image/*");
            if (plusieurs) {
                int max = Math.max(1, Math.min(limitePhotos, MediaStore.getPickImagesMaxLimit()));
                if (max > 1) choix.putExtra(MediaStore.EXTRA_PICK_IMAGES_MAX, max);
            }
        } else {
            photoPrise = null;
            choix = params.createIntent();
            if (plusieurs) choix.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
        }
        lancerChoix(choix);
        return true;
    }

    private void lancerChoix(Intent choix) {
        try {
            startActivityForResult(choix, CHOIX_FICHIERS);
        } catch (ActivityNotFoundException e) {
            rendreFichiers(null);
        }
    }

    @Override
    protected void onActivityResult(int code, int resultat, Intent data) {
        super.onActivityResult(code, resultat, data);
        if (code == CONTACT) {
            direContact(resultat == RESULT_OK);
            return;
        }
        // Retour de Stripe (« Merci, c'est réglé ») : la page de Papote s'ouvre à cette adresse, connectée.
        if (code == PAIEMENT) {
            if (resultat == RESULT_OK && data != null && data.getData() != null) ouvrir(new Intent(Intent.ACTION_VIEW, data.getData()));
            return;
        }
        if (code != CHOIX_FICHIERS) return;
        if (resultat != RESULT_OK) {
            rendreFichiers(null);
            return;
        }
        List<Uri> choisis = new ArrayList<>();
        if (data != null && data.getClipData() != null) {
            for (int i = 0; i < data.getClipData().getItemCount(); i++) choisis.add(data.getClipData().getItemAt(i).getUri());
        } else if (data != null && data.getData() != null) {
            choisis.add(data.getData());
        } else if (photoPrise != null) {
            choisis.add(photoPrise);
        }
        // Ancien téléphone sans sélecteur limité : on ne garde que le nombre permis (la page le dit aussi).
        if (choisis.size() > limitePhotos && choisis.size() > 1) choisis = new ArrayList<>(choisis.subList(0, limitePhotos));
        videos.noter(choisis);
        rendreFichiers(choisis.isEmpty() ? null : choisis.toArray(new Uri[0]));
    }

    private void rendreFichiers(Uri[] fichiers) {
        limitePhotos = MAX_PHOTOS;
        if (choixEnCours != null) choixEnCours.onReceiveValue(fichiers);
        choixEnCours = null;
    }

    // ---------- Partage depuis une autre appli ----------

    private void noterPartage(Intent intent) {
        String action = intent.getAction();
        if (!Intent.ACTION_SEND.equals(action) && !Intent.ACTION_SEND_MULTIPLE.equals(action)) return;
        partage.clear();
        textePartage = intent.getStringExtra(Intent.EXTRA_TEXT);
        if (Intent.ACTION_SEND_MULTIPLE.equals(action)) {
            ArrayList<Uri> liste = IntentCompat.getParcelableArrayListExtra(intent, Intent.EXTRA_STREAM, Uri.class);
            if (liste != null) partage.addAll(liste);
        } else {
            Uri u = IntentCompat.getParcelableExtra(intent, Intent.EXTRA_STREAM, Uri.class);
            if (u != null) partage.add(u);
        }
        videos.noter(partage);
        // Le lien de la page reste l'accueil : le partage arrive par donnerPartage.
        intent.setData(null);
    }

    /**
     * Même chemin que dans Chrome : les fichiers vont dans le cache « papote-partage » de la page (comme le fait
     * web/sw.js pour un partage reçu par le navigateur), puis l'app s'ouvre avec ?partage=1 et les met dans
     * « Envoyer à la tablette ». La page les lit à /__natif/partage/<n>, servis ici depuis le téléphone.
     */
    private void donnerPartage() {
        int n = partage.size();
        String texte = textePartage == null ? "" : textePartage.replace("\\", "\\\\").replace("'", "\\'").replace("\n", " ");
        page.evaluateJavascript("(async()=>{try{await caches.delete('papote-partage');const c=await caches.open('papote-partage');"
                + "for(let i=0;i<" + n + ";i++){const r=await fetch('/__natif/partage/'+i);if(!r.ok)continue;const b=await r.blob();"
                + "await c.put('/partage/'+i,new Response(b,{headers:{'Content-Type':b.type,'X-Name':r.headers.get('X-Name')||('partage-'+i)}}));}"
                + "await c.put('/partage/meta',new Response(JSON.stringify({count:" + n + ",text:'" + texte + "'})));"
                + "location.replace('/?partage=1');}catch(e){console.error('partage',e);}})()", null);
    }

    private WebResourceResponse servirVideo(Uri u) {
        if (!HOTE.equals(u.getHost()) || u.getPath() == null || !u.getPath().startsWith("/__natif/video/")) return null;
        File f = videos.fichier(u.getLastPathSegment());
        try {
            if (f == null) throw new java.io.FileNotFoundException();
            Map<String, String> entetes = new HashMap<>();
            entetes.put("Cache-Control", "no-store");
            return new WebResourceResponse("video/mp4", null, 200, "OK", entetes, new java.io.FileInputStream(f));
        } catch (Exception e) {
            return new WebResourceResponse("text/plain", "utf-8", 404, "Introuvable", null, null);
        }
    }

    private WebResourceResponse servirPartage(Uri u) {
        if (!HOTE.equals(u.getHost()) || u.getPath() == null || !u.getPath().startsWith("/__natif/partage/")) return null;
        try {
            int i = Integer.parseInt(u.getLastPathSegment());
            Uri fichier = partage.get(i);
            String type = getContentResolver().getType(fichier);
            InputStream flux = getContentResolver().openInputStream(fichier);
            Map<String, String> entetes = new HashMap<>();
            entetes.put("X-Name", Uri.encode(fichier.getLastPathSegment() == null ? "partage-" + i : fichier.getLastPathSegment()));
            entetes.put("Cache-Control", "no-store");
            if (i == partage.size() - 1) new Handler(Looper.getMainLooper()).postDelayed(partage::clear, 30_000);
            return new WebResourceResponse(type == null ? "application/octet-stream" : type, null, 200, "OK", entetes, flux);
        } catch (Exception e) {
            return new WebResourceResponse("text/plain", "utf-8", 404, "Introuvable", null, null);
        }
    }

    // ---------- Vie de l'appli ----------

    @Override
    protected void onPause() {
        super.onPause();
        // Un envoi en cours continue (EnvoiService garde l'appli en vie) : la page n'est pas mise en pause.
        if (!EnvoiService.enCours()) page.onPause();
        CookieManager.getInstance().flush();
    }

    @Override
    protected void onResume() {
        super.onResume();
        page.onResume();
    }

    @Override
    protected void onDestroy() {
        if (choixEnCours != null) choixEnCours.onReceiveValue(null);
        if (enAttente != null) enAttente.deny();
        page.destroy();
        super.onDestroy();
    }

    private String versionAppli() {
        try {
            return getPackageManager().getPackageInfo(getPackageName(), 0).versionName;
        } catch (Exception e) {
            return "?";
        }
    }

    /** Appelé par la page (window.PapoteAndroid). */
    private class Pont {
        /** Juste avant d'ouvrir la galerie : photos qu'il reste à choisir pour cet envoi (1 à 5). */
        @JavascriptInterface
        public void limitePhotos(int reste) {
            limitePhotos = Math.max(1, Math.min(MAX_PHOTOS, reste));
        }

        /**
         * Avancée d'un envoi, textes écrits par la page (« Envoi à Mamie », « 2 photos sur 5 envoyées ») :
         * etat 'envoi' (barre fait/total) | 'fini' | 'attente' (réseau perdu) | 'aucun' (annulé, effacé).
         * Garde l'appli en vie tant qu'un envoi est en route, même appli quittée ou écran éteint.
         */
        @JavascriptInterface
        public void envoi(String etat, int fait, int total, String titre, String texte) {
            EnvoiService.suivre(Ouverture.this, etat, fait, total, titre, texte);
        }

        /** « Ouvrir les réglages de Papote » (autorisations refusées pour de bon). */
        @JavascriptInterface
        public void reglages() {
            runOnUiThread(Ouverture.this::ouvrirReglagesAppli);
        }

        /** Ce que l'appli sait faire, pour la page. */
        @JavascriptInterface
        public String version() {
            return versionAppli();
        }

        /**
         * 'autorise' | 'a-demander' (la question d'Android peut s'afficher) | 'bloque' (refusée pour de bon : seuls
         * les réglages de Papote) pour 'notifications', 'camera' (appareil photo ET micro), 'micro'.
         */
        @JavascriptInterface
        public String autorisation(String quoi) {
            return etat(quoi);
        }

        /**
         * « Autoriser » de la page « Configurer votre téléphone » : la question d'Android, tout de suite. La réponse
         * revient par l'évènement 'papote-autorisation' {quoi, etat}. Déjà bloquée : la page ouvre sa fenêtre
         * « Ouvrir les réglages de Papote » sans appeler ceci.
         */
        @JavascriptInterface
        public void demander(String quoi) {
            runOnUiThread(() -> demanderPourPage(quoi));
        }

        /**
         * « Enregistrer » le numéro de la tablette : « Créer un contact » d'Android, rempli, sans aucune autorisation
         * sur les contacts. L'évènement 'papote-contact' {ok} dit si la fiche a été enregistrée.
         */
        @JavascriptInterface
        public void contact(String nom, String tel) {
            runOnUiThread(() -> creerContact(nom, tel));
        }

        /**
         * Vidéo choisie (nom et taille du fichier vus par la page) rendue légère par le téléphone, même appli quittée.
         * Renvoie un identifiant, ou "" si l'appli ne connaît pas ce fichier (la page la prépare alors elle-même).
         */
        @JavascriptInterface
        public String preparerVideo(String nom, double taille, int maxSecondes, String pour) {
            final String[] id = {""};
            java.util.concurrent.CountDownLatch fait = new java.util.concurrent.CountDownLatch(1);
            runOnUiThread(() -> {
                try {
                    id[0] = videos.preparer(nom, (long) taille, Math.max(1, Math.min(60, maxSecondes)), suiviVideo(pour));
                } finally {
                    fait.countDown();
                }
            });
            try {
                fait.await(5, java.util.concurrent.TimeUnit.SECONDS);
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
            }
            return id[0];
        }

        /** La croix de la feuille d'envoi : la préparation s'arrête. */
        @JavascriptInterface
        public void annulerVideo() {
            runOnUiThread(() -> {
                videos.annuler();
                EnvoiService.suivre(Ouverture.this, "aucun", 0, 0, "", "");
            });
        }

        /**
         * « Enregistrer » et « Tout télécharger » : le fichier arrive par morceaux (base64), {@link Rangement} le met
         * dans la galerie ou les Téléchargements. Faux : la page dit calmement que ça n'a pas marché.
         */
        @JavascriptInterface
        public boolean enregistrer(String id, String nom, String type, String morceau, boolean dernier) {
            return rangement.morceau(id, nom, type, morceau, dernier);
        }
    }

    private VideoPrete.Suivi suiviVideo(String pour) {
        String titre = pour == null || pour.isEmpty() ? getString(R.string.video_titre) : getString(R.string.video_titre_pour, pour);
        return new VideoPrete.Suivi() {
            @Override
            public void avance(String id, float part) {
                int pct = Math.round(part * 100);
                EnvoiService.suivre(Ouverture.this, "envoi", pct, 100, titre, getString(R.string.video_texte));
                page.evaluateJavascript("window.dispatchEvent(new CustomEvent('papote-video',{detail:{id:'" + id
                        + "',part:" + part + "}}))", null);
            }

            @Override
            public void fini(String id, boolean ok) {
                EnvoiService.suivre(Ouverture.this, "aucun", 0, 0, "", "");
                page.evaluateJavascript("window.dispatchEvent(new CustomEvent('papote-video',{detail:{id:'" + id + "',"
                        + (ok ? "fini" : "erreur") + ":true}}))", null);
            }
        };
    }

    // ---------- Autorisations demandées par la page (« Configurer votre téléphone ») ----------

    private static String[] permissions(String quoi) {
        if ("notifications".equals(quoi)) {
            return Build.VERSION.SDK_INT >= 33 ? new String[] {Manifest.permission.POST_NOTIFICATIONS} : new String[0];
        }
        if ("camera".equals(quoi)) return new String[] {Manifest.permission.CAMERA, Manifest.permission.RECORD_AUDIO};
        if ("micro".equals(quoi)) return new String[] {Manifest.permission.RECORD_AUDIO};
        return null;
    }

    String etat(String quoi) {
        String[] perms = permissions(quoi);
        if (perms == null) return "";
        if ("notifications".equals(quoi) && !NotificationManagerCompat.from(this).areNotificationsEnabled()
                && perms.length == 0) {
            return "bloque"; // Android 12 et avant : coupées dans les réglages, aucune question possible.
        }
        boolean manque = false;
        boolean bloque = false;
        for (String p : perms) {
            if (checkSelfPermission(p) == PackageManager.PERMISSION_GRANTED) continue;
            manque = true;
            if (prefs(this).getBoolean(DEMANDEE + p, false) && !shouldShowRequestPermissionRationale(p)) bloque = true;
        }
        if (!manque && "notifications".equals(quoi) && !NotificationManagerCompat.from(this).areNotificationsEnabled()) {
            return "bloque"; // Autorisées, mais coupées à la main dans les réglages.
        }
        return !manque ? "autorise" : bloque ? "bloque" : "a-demander";
    }

    private void demanderPourPage(String quoi) {
        String[] perms = permissions(quoi);
        if (perms == null) return;
        List<String> manque = new ArrayList<>();
        SharedPreferences.Editor e = prefs(this).edit();
        for (String p : perms) {
            if (checkSelfPermission(p) == PackageManager.PERMISSION_GRANTED) continue;
            manque.add(p);
            e.putBoolean(DEMANDEE + p, true);
        }
        e.apply();
        if (manque.isEmpty()) {
            direEtat(quoi);
            return;
        }
        requestPermissions(manque.toArray(new String[0]), "notifications".equals(quoi) ? DEMANDE_NOTIFS : DEMANDE_PAGE_MEDIA);
    }

    private void direEtat(String quoi) {
        String js = "window.dispatchEvent(new CustomEvent('papote-autorisation',{detail:{quoi:'" + quoi + "',etat:'"
                + etat(quoi) + "'}}))";
        page.evaluateJavascript(js, null);
    }

    private void creerContact(String nom, String tel) {
        String intl = Contact.international(tel);
        String propre = Contact.nom(nom);
        if (intl == null || propre == null) {
            direContact(false);
            return;
        }
        try {
            startActivityForResult(Contact.creer(propre, intl), CONTACT);
        } catch (ActivityNotFoundException | SecurityException ex) {
            direContact(false);
        }
    }

    private void direContact(boolean ok) {
        page.evaluateJavascript("window.dispatchEvent(new CustomEvent('papote-contact',{detail:{ok:" + ok + "}}))", null);
    }

    static void memoriserJeton(Context ctx, String jeton) {
        prefs(ctx).edit().putString(JETON, jeton).apply();
    }

    private static SharedPreferences prefs(Context ctx) {
        return ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }
}
