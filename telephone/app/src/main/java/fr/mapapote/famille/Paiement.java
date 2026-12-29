package fr.mapapote.famille;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.ViewGroup;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.window.OnBackInvokedDispatcher;

import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowInsetsCompat;

/**
 * Paiement Stripe (abonnement, prélèvement, portail, « payer à la place de ») dans une fenêtre de l'appli
 * (relecture 24/12, A7). Ouvert dans Chrome, le retour de Stripe vers app.mapapote.fr restait dans Chrome, qui ne
 * connaît pas le compte de l'appli. Ici, dès que Stripe renvoie vers Papote, la fenêtre se ferme et rend l'adresse
 * à Ouverture, qui l'ouvre, connectée. « Fermer » (ou Retour) abandonne.
 */
public class Paiement extends Activity {
    static final String EXTRA_URL = "url";
    private WebView page;
    private boolean fini;

    /** Une page de paiement Stripe (https, stripe.com ou un de ses sous-domaines). */
    static boolean estPaiement(Uri u) {
        return u != null && estPaiement(u.getScheme(), u.getHost());
    }

    static boolean estPaiement(String schema, String hote) {
        if (!"https".equals(schema) || hote == null) return false;
        String h = hote.toLowerCase(java.util.Locale.ROOT);
        return h.equals("stripe.com") || h.endsWith(".stripe.com");
    }

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle etat) {
        super.onCreate(etat);
        Uri depart = Uri.parse(String.valueOf(getIntent().getStringExtra(EXTRA_URL)));
        if (!estPaiement(depart)) {
            finish();
            return;
        }
        LinearLayout racine = new LinearLayout(this);
        racine.setOrientation(LinearLayout.VERTICAL);
        racine.setBackgroundColor(Color.WHITE);

        LinearLayout barre = new LinearLayout(this);
        barre.setGravity(Gravity.CENTER_VERTICAL);
        int marge = dp(8);
        barre.setPadding(marge, marge, marge, marge);
        Button fermer = new Button(this, null, android.R.attr.borderlessButtonStyle);
        fermer.setText(R.string.paiement_fermer);
        fermer.setAllCaps(false);
        fermer.setTextSize(TypedValue.COMPLEX_UNIT_SP, 17);
        fermer.setOnClickListener(v -> terminer(null));
        TextView titre = new TextView(this);
        titre.setText(R.string.paiement_titre);
        titre.setTextSize(TypedValue.COMPLEX_UNIT_SP, 17);
        titre.setTextColor(Color.rgb(0x24, 0x21, 0x2f));
        barre.addView(fermer);
        barre.addView(titre);

        page = new WebView(this);
        WebSettings r = page.getSettings();
        r.setJavaScriptEnabled(true);
        r.setDomStorageEnabled(true);
        r.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        page.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest req) {
                return suivre(req.getUrl(), req.isForMainFrame());
            }
        });
        racine.addView(barre, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        racine.addView(page, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f));
        // Bord à bord (Android 15+) : la barre d'état et la barre du bas ne recouvrent ni « Fermer » ni le bouton payer.
        ViewCompat.setOnApplyWindowInsetsListener(racine, (v, insets) -> {
            Insets b = insets.getInsets(WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.ime());
            v.setPadding(b.left, b.top, b.right, b.bottom);
            return WindowInsetsCompat.CONSUMED;
        });
        setContentView(racine);
        if (Build.VERSION.SDK_INT >= 33) {
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(OnBackInvokedDispatcher.PRIORITY_DEFAULT, this::retour);
        }
        page.loadUrl(depart.toString());
    }

    /** Vrai si la page ne doit pas suivre ce lien elle-même. */
    boolean suivre(Uri u, boolean principal) {
        String schema = u.getScheme() == null ? "" : u.getScheme();
        // Retour de Stripe vers Papote : la fenêtre se ferme, l'appli ouvre cette adresse.
        if ("https".equals(schema) && Ouverture.HOTE.equals(u.getHost())) {
            if (principal) terminer(u);
            return true;
        }
        // Stripe, et la page de la banque (3-D Secure) : ici.
        if ("https".equals(schema)) return false;
        // Appli de la banque, mailto:, tel: : à Android.
        try {
            Intent i = "intent".equals(schema) ? Intent.parseUri(u.toString(), Intent.URI_INTENT_SCHEME) : new Intent(Intent.ACTION_VIEW, u);
            i.addCategory(Intent.CATEGORY_BROWSABLE);
            startActivity(i);
        } catch (Exception e) {
            // Aucune appli pour ce lien : rien.
        }
        return true;
    }

    private void retour() {
        if (page != null && page.canGoBack()) page.goBack();
        else terminer(null);
    }

    // Android 13+ : OnBackInvokedCallback posé dans onCreate ; ceci pour les versions d'avant (comme Ouverture).
    @SuppressLint("GestureBackNavigation")
    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        retour();
    }

    private void terminer(Uri retour) {
        if (fini) return;
        fini = true;
        if (retour != null) setResult(RESULT_OK, new Intent().setData(retour));
        else setResult(RESULT_CANCELED);
        finish();
    }

    @Override
    protected void onDestroy() {
        if (page != null) page.destroy();
        super.onDestroy();
    }

    private int dp(int v) {
        return Math.round(v * getResources().getDisplayMetrics().density);
    }
}
