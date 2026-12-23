package fr.mapapote.famille;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.PackageManager;
import android.media.AudioDeviceInfo;
import android.media.AudioManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.WebResourceError;
import android.widget.FrameLayout;
import android.widget.TextView;
import android.webkit.CookieManager;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.window.OnBackInvokedDispatcher;

import androidx.core.content.ContextCompat;

import java.util.ArrayList;
import java.util.List;

/**
 * L'appel lui-même, dans l'app : la page d'appel de l'app famille (app.mapapote.fr) dans une
 * WebView à nous, et non dans Chrome. Avec le service {@link AppelService} (notification
 * « Appel en cours » dans la barre, comme WhatsApp), Android laisse le micro et la caméra
 * allumés quand on passe à une autre app : dans Chrome, il coupait le micro.
 *
 * La page se connecte au compte du proche avec le jeton reçu du serveur (#connexion=…, voir
 * functions/appels.js) et prévient l'app par window.PapoteNatif : etat(etat, nom, video), fin().
 * L'app raccroche par window.papoteRaccrocher().
 *
 * Pendant que la page se charge (2 à 4 s : c'est toute l'app famille), un écran d'appel natif
 * identique à celui de la page est affiché dès le toucher (layout appel_attente) ; il s'efface au
 * premier état envoyé par la page, qui affiche alors le même écran. Jamais l'écran « Papote » qui charge.
 */
public class AppelEnCours extends Activity {
    static final String ACTION_RACCROCHER = "fr.mapapote.famille.RACCROCHER";
    private static final String EXTRA_URL = "url";
    private static final String HOTE = "app.mapapote.fr";
    private static final int DEMANDE_MICRO = 7;
    /** Page toujours pas prête : on la montre telle quelle (erreur, pas de réseau…). */
    static final long ATTENTE_MAX_MS = 20_000;

    private WebView page;
    private PermissionRequest enAttente;
    private boolean fini;
    private View attente;
    private final Handler minuterie = new Handler(Looper.getMainLooper());
    private final Runnable attenteTropLongue = this::montrerPage;

    private final BroadcastReceiver raccrocher = new BroadcastReceiver() {
        @Override
        public void onReceive(Context ctx, Intent intent) {
            page.evaluateJavascript("window.papoteRaccrocher && window.papoteRaccrocher()", null);
        }
    };

    /** Répondre à la tablette : la page décroche toute seule (?appel=…). */
    static Intent pourRepondre(Context ctx, String cid) {
        String fid = Appels.famille(ctx, cid);
        String chemin = "/?appel=" + Uri.encode(cid) + (fid != null ? "&famille=" + Uri.encode(fid) : "");
        return pour(ctx, chemin, Appels.connexion(ctx, cid));
    }

    static Intent pour(Context ctx, String chemin, String connexion) {
        String url = "https://" + HOTE + chemin + (connexion != null ? "#connexion=" + Uri.encode(connexion) : "");
        return new Intent(ctx, AppelEnCours.class)
                .putExtra(EXTRA_URL, url)
                .putExtra(Lien.EXTRA_CLE, Lien.cle(ctx))
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
    }

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        page = new WebView(this);
        page.setBackgroundColor(getColor(R.color.creme));
        FrameLayout cadre = new FrameLayout(this);
        cadre.addView(page, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        attente = getLayoutInflater().inflate(R.layout.appel_attente, cadre, false);
        cadre.addView(attente);
        setContentView(cadre);
        attente.findViewById(R.id.attente_raccrocher).setOnClickListener(b -> {
            // Rien n'est encore lancé côté page : on ferme. Si elle a déjà démarré, elle raccroche.
            page.evaluateJavascript("window.papoteRaccrocher && window.papoteRaccrocher()", null);
            terminer();
        });
        WebSettings r = page.getSettings();
        r.setJavaScriptEnabled(true);
        r.setDomStorageEnabled(true);
        r.setMediaPlaybackRequiresUserGesture(false);
        // Police du téléphone au maximum : une WebView grossit le texte de la page (jusqu'à ×2), pas Chrome.
        // L'écran d'appel garde sa taille, comme le reste de l'app et comme la tablette : sinon
        // « Raccrocher » et « Vidéo » sortaient de l'écran.
        r.setTextZoom(100);
        r.setUserAgentString(r.getUserAgentString() + " PapoteNatif");
        CookieManager.getInstance().setAcceptCookie(true);
        page.addJavascriptInterface(new Pont(), "PapoteNatif");
        page.setWebViewClient(new WebViewClient() {
            // Liens vers un autre site (aide, paiement…) : dans le navigateur, pas dans l'appel.
            @Override
            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest req) {
                Uri u = req.getUrl();
                // Hôtes exacts : « nimportequoifirebaseapp.com » ne doit pas rester ici avec le pont PapoteNatif.
                if (HOTE.equals(u.getHost()) || "papote-famille.firebaseapp.com".equals(u.getHost())) return false;
                try {
                    startActivity(new Intent(Intent.ACTION_VIEW, u));
                } catch (Exception e) {
                    // aucune app pour ce lien
                }
                return true;
            }

            @Override
            public void onReceivedError(WebView v, WebResourceRequest req, WebResourceError err) {
                // La page elle-même ne se charge pas : on montre son écran (« Pas d'internet »…).
                if (req.isForMainFrame()) montrerPage();
            }
        });
        page.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onPermissionRequest(PermissionRequest demande) {
                runOnUiThread(() -> autoriser(demande));
            }
        });
        ContextCompat.registerReceiver(this, raccrocher, new IntentFilter(ACTION_RACCROCHER),
                ContextCompat.RECEIVER_NOT_EXPORTED);
        // Retour : l'appel continue, on revient simplement à l'écran précédent.
        if (Build.VERSION.SDK_INT >= 33) {
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(
                    OnBackInvokedDispatcher.PRIORITY_DEFAULT, () -> moveTaskToBack(true));
        }
        charger(getIntent());
    }

    // Android 12 et moins seulement : à partir d'Android 13, le geste retour passe par le
    // OnBackInvokedCallback posé dans onCreate (lint ne voit pas ce choix par écran).
    @SuppressLint("GestureBackNavigation")
    @Override
    public void onBackPressed() {
        moveTaskToBack(true);
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        // Touché sur la notification « Appel en cours » : on revient à l'appel, sans recharger.
        // Un lien sans la clé ne touche pas à l'appel en cours (ni rechargé, ni raccroché).
        if (adresse(intent) != null) {
            setIntent(intent);
            charger(intent);
        }
    }

    private void charger(Intent intent) {
        String url = adresse(intent);
        if (url == null) {
            finish();
            return;
        }
        fini = false;
        montrerAttente();
        page.loadUrl(url);
    }

    /** L'adresse de la page d'appel à ouvrir, ou null si l'intent n'en donne pas une valable. */
    private String adresse(Intent intent) {
        // Activité ouvrable par lien (donc par n'importe quelle page) : seuls nos propres lancements
        // (extra) et les liens de l'app famille portent la clé de ce téléphone (Lien, audit A2).
        // Sans elle : rien, ni connexion à un compte, ni appel lancé tout seul.
        String url = Lien.valide(this, intent.getStringExtra(Lien.EXTRA_CLE)) ? intent.getStringExtra(EXTRA_URL) : null;
        // Lancé depuis l'app famille (bouton d'appel) : papote://appel?u=/chemin&connexion=jeton&cle=…
        Uri lien = intent.getData();
        if (url == null && lien != null && "papote".equals(lien.getScheme()) && "appel".equals(lien.getHost())
                && Lien.valide(this, lien)) {
            String chemin = lien.getQueryParameter("u");
            if (chemin != null && chemin.startsWith("/") && !chemin.startsWith("//")) {
                url = pour(this, chemin, lien.getQueryParameter("connexion")).getStringExtra(EXTRA_URL);
            }
        }
        Uri u = url != null ? Uri.parse(url) : null;
        return u != null && "https".equals(u.getScheme()) && HOTE.equals(u.getHost()) ? url : null;
    }

    // La page demande le micro (et la caméra en vidéo) : autorisation Android d'abord si besoin.
    private void autoriser(PermissionRequest demande) {
        List<String> manque = new ArrayList<>();
        for (String res : demande.getResources()) {
            String perm = PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(res) ? Manifest.permission.RECORD_AUDIO
                    : PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(res) ? Manifest.permission.CAMERA : null;
            if (perm != null && checkSelfPermission(perm) != PackageManager.PERMISSION_GRANTED) manque.add(perm);
        }
        // Écouteurs ou casque Bluetooth branchés : sans BLUETOOTH_CONNECT (Android 12+), le son de
        // l'appel reste dans le téléphone. Demandé seulement à ce moment-là, jamais sans écouteurs.
        if (bluetoothAManquer(this, demande)) manque.add(Manifest.permission.BLUETOOTH_CONNECT);
        if (manque.isEmpty()) {
            demande.grant(demande.getResources());
            return;
        }
        if (enAttente != null) enAttente.deny();
        enAttente = demande;
        requestPermissions(manque.toArray(new String[0]), DEMANDE_MICRO);
    }

    /** La page veut le micro, des écouteurs Bluetooth sont là, et l'autorisation manque encore. */
    static boolean bluetoothAManquer(Context ctx, PermissionRequest demande) {
        if (Build.VERSION.SDK_INT < 31) return false;
        if (ctx.checkSelfPermission(Manifest.permission.BLUETOOTH_CONNECT) == PackageManager.PERMISSION_GRANTED) return false;
        boolean micro = false;
        for (String res : demande.getResources()) if (PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(res)) micro = true;
        return micro && ecouteursBluetooth(ctx);
    }

    /** Une sortie son Bluetooth est connectée (lisible sans autorisation). */
    static boolean ecouteursBluetooth(Context ctx) {
        AudioManager audio = ctx.getSystemService(AudioManager.class);
        if (audio == null) return false;
        for (AudioDeviceInfo d : audio.getDevices(AudioManager.GET_DEVICES_OUTPUTS)) {
            int t = d.getType();
            if (t == AudioDeviceInfo.TYPE_BLUETOOTH_SCO || t == AudioDeviceInfo.TYPE_BLUETOOTH_A2DP
                    || (Build.VERSION.SDK_INT >= 31 && (t == AudioDeviceInfo.TYPE_BLE_HEADSET || t == AudioDeviceInfo.TYPE_BLE_SPEAKER))) {
                return true;
            }
        }
        return false;
    }

    @Override
    public void onRequestPermissionsResult(int code, String[] perms, int[] resultats) {
        super.onRequestPermissionsResult(code, perms, resultats);
        if (code != DEMANDE_MICRO || enAttente == null) return;
        PermissionRequest demande = enAttente;
        enAttente = null;
        List<String> ok = new ArrayList<>();
        for (String res : demande.getResources()) {
            String perm = PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(res) ? Manifest.permission.RECORD_AUDIO
                    : PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(res) ? Manifest.permission.CAMERA : null;
            if (perm == null || checkSelfPermission(perm) == PackageManager.PERMISSION_GRANTED) ok.add(res);
        }
        if (ok.isEmpty()) demande.deny();
        else demande.grant(ok.toArray(new String[0]));
    }

    /** Écran d'appel natif par-dessus la page qui se charge, avec le nom déjà connu. */
    private void montrerAttente() {
        String nom = Raccourci.nomConnu(this);
        if (nom == null || nom.trim().isEmpty()) nom = getString(R.string.raccourci_defaut);
        ((TextView) attente.findViewById(R.id.attente_nom)).setText(nom);
        ((TextView) attente.findViewById(R.id.attente_initiale)).setText(nom.trim().substring(0, 1).toUpperCase());
        attente.animate().cancel();
        attente.setAlpha(1f);
        attente.setVisibility(View.VISIBLE);
        minuterie.removeCallbacks(attenteTropLongue);
        minuterie.postDelayed(attenteTropLongue, ATTENTE_MAX_MS);
    }

    /** La page a pris le relais (même écran) : l'écran natif s'efface en douceur. */
    private void montrerPage() {
        minuterie.removeCallbacks(attenteTropLongue);
        if (attente.getVisibility() != View.VISIBLE) return;
        attente.animate().alpha(0f).setDuration(150).withEndAction(() -> attente.setVisibility(View.GONE)).start();
    }

    /** Pour les tests : l'écran natif est-il encore affiché ? */
    boolean attenteVisible() {
        return attente.getVisibility() == View.VISIBLE;
    }

    private void terminer() {
        if (fini) return;
        fini = true;
        AppelService.arreter(this);
        finishAndRemoveTask();
    }

    @Override
    protected void onDestroy() {
        minuterie.removeCallbacks(attenteTropLongue);
        unregisterReceiver(raccrocher);
        AppelService.arreter(this);
        page.destroy();
        super.onDestroy();
    }

    /** Appelé par la page (window.PapoteNatif). */
    private class Pont {
        /** etat : 'connexion' | 'sonne' | 'en_cours' ; nom : la personne en face ; video : caméra allumée. */
        @JavascriptInterface
        public void etat(String etat, String nom, boolean video) {
            runOnUiThread(() -> {
                montrerPage();
                if (nom != null && !nom.trim().isEmpty()) Raccourci.nommer(AppelEnCours.this, nom);
                if (!fini) AppelService.montrer(AppelEnCours.this, etat, nom, video);
            });
        }

        /** L'appel est fini (ou l'écran d'appel quitté) : la notification disparaît, l'écran se ferme. */
        @JavascriptInterface
        public void fin() {
            runOnUiThread(AppelEnCours.this::terminer);
        }
    }
}
