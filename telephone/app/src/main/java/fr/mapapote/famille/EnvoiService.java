package fr.mapapote.famille;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;

import androidx.core.app.NotificationCompat;
import androidx.core.app.ServiceCompat;

/**
 * Envoi de photos ou d'une vidéo qui continue quand on quitte l'appli ou que l'écran s'éteint (ligne st08, Tanguy
 * 18/12 : « 2 × 10 photos parties une par une »). Tant que la page dit qu'un envoi est en route, ce service tient
 * l'appli en vie (avancée dans le volet du téléphone) ; la page, qui n'est plus mise en pause (Ouverture.onPause),
 * finit l'envoi elle-même. Une fois parti : « Photos envoyées à Mamie », qui s'efface seule.
 *
 * Appli fermée de force (balayée des applis récentes) : l'envoi reprend à la prochaine ouverture, comme avant
 * (web/js/famille.js, envoyerGarde).
 */
public class EnvoiService extends Service {
    static final String CANAL = "envois";
    private static final int NOTIF = 4100;
    /** Sans nouvelle de la page pendant ce temps, l'appli n'est plus tenue en vie. */
    private static final long SANS_NOUVELLE_MS = 20 * 60_000;
    /** « Photos envoyées à Mamie » s'efface toute seule. */
    static final long FIN_VISIBLE_MS = 10_000;

    private static volatile boolean actif;
    private static Notification derniere;
    private final Handler minuterie = new Handler(Looper.getMainLooper());
    private final Runnable tropLong = this::arreter;

    static boolean enCours() {
        return actif;
    }

    static void creerCanal(Context ctx) {
        NotificationChannel c = new NotificationChannel(CANAL, ctx.getString(R.string.canal_envois), NotificationManager.IMPORTANCE_LOW);
        c.setDescription(ctx.getString(R.string.canal_envois_texte));
        c.setShowBadge(false);
        ctx.getSystemService(NotificationManager.class).createNotificationChannel(c);
    }

    /** Appelé par la page (Ouverture, PapoteAndroid.envoi), depuis n'importe quel fil. */
    static void suivre(Context ctx, String etat, int fait, int total, String titre, String texte) {
        Context app = ctx.getApplicationContext();
        NotificationManager nm = app.getSystemService(NotificationManager.class);
        String t = court(titre, 60);
        String x = court(texte, 120);
        switch (etat == null ? "" : etat) {
            case "envoi": {
                Notification n = base(app, t, x)
                        .setOngoing(true)
                        .setOnlyAlertOnce(true)
                        .setProgress(Math.max(total, 0), Math.max(0, Math.min(fait, total)), total <= 0)
                        .build();
                derniere = n;
                if (!actif) {
                    try {
                        app.startForegroundService(new Intent(app, EnvoiService.class));
                    } catch (RuntimeException e) {
                        // Android refuse (appli déjà derrière) : l'avancée reste visible, sans garantie de finir.
                        nm.notify(NOTIF, n);
                        return;
                    }
                }
                nm.notify(NOTIF, n);
                if (instance != null) instance.relancerMinuterie();
                break;
            }
            case "fini":
            case "attente": {
                arreterService(app);
                Notification n = base(app, t, x)
                        .setAutoCancel(true)
                        .setTimeoutAfter("fini".equals(etat) ? FIN_VISIBLE_MS : 0)
                        .build();
                nm.notify(NOTIF, n);
                break;
            }
            default:
                arreterService(app);
                nm.cancel(NOTIF);
        }
    }

    private static NotificationCompat.Builder base(Context ctx, String titre, String texte) {
        PendingIntent ouvrir = PendingIntent.getActivity(ctx, NOTIF,
                new Intent(ctx, Ouverture.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP),
                PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        return new NotificationCompat.Builder(ctx, CANAL)
                .setSmallIcon(R.drawable.ic_notif)
                .setColor(ctx.getColor(R.color.indigo))
                .setContentTitle(titre)
                .setContentText(texte)
                .setCategory(NotificationCompat.CATEGORY_PROGRESS)
                .setContentIntent(ouvrir)
                .setSilent(true);
    }

    private static String court(String s, int max) {
        if (s == null) return "";
        s = s.trim();
        return s.length() > max ? s.substring(0, max - 1) + "…" : s;
    }

    private static void arreterService(Context app) {
        if (actif) app.stopService(new Intent(app, EnvoiService.class));
        actif = false;
    }

    private static EnvoiService instance;

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        instance = this;
        Notification n = derniere != null ? derniere
                : base(this, getString(R.string.app_name), "").setOngoing(true).build();
        int type = Build.VERSION.SDK_INT >= 29 ? ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC : 0;
        try {
            ServiceCompat.startForeground(this, NOTIF, n, type);
            actif = true;
        } catch (RuntimeException e) {
            stopSelf();
            return START_NOT_STICKY;
        }
        relancerMinuterie();
        return START_NOT_STICKY;
    }

    private void relancerMinuterie() {
        minuterie.removeCallbacks(tropLong);
        minuterie.postDelayed(tropLong, SANS_NOUVELLE_MS);
    }

    private void arreter() {
        actif = false;
        getSystemService(NotificationManager.class).cancel(NOTIF);
        stopSelf();
    }

    // Android 15 : un service « synchronisation » a 6 h par jour ; au-delà il prévient, on s'arrête proprement.
    @Override
    public void onTimeout(int startId, int fgsType) {
        arreter();
    }

    @Override
    public void onDestroy() {
        minuterie.removeCallbacks(tropLong);
        actif = false;
        if (instance == this) instance = null;
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}
