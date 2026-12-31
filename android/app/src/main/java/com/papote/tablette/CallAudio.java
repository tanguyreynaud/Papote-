package com.papote.tablette;

import android.content.Context;
import android.media.AudioManager;
import android.media.MediaPlayer;
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.Handler;
import android.os.Looper;
import android.os.PowerManager;
import android.util.Log;

/** Sonnerie d'appel entrant et son en haut-parleur pendant un appel vidéo. */
final class CallAudio {
    private static final String TAG = "Papote";

    private final Context context;
    private MediaPlayer ringer;
    private PowerManager.WakeLock wakeLock;
    // volatile : lus aussi hors du fil principal (une vidéo attend la fin de l'appel, l'écran n'est pas photographié).
    private volatile boolean inCall;
    private volatile boolean ringing;
    private final Handler handler = new Handler(Looper.getMainLooper());

    /** Sonnerie ou appel en cours (fil principal). */
    boolean busy() {
        return inCall || ringing;
    }

    /** Fin de l'appel vidéo (elapsedRealtime) : sa dernière image met un instant à quitter l'écran. */
    private volatile long finiA = -FIN_MS;
    private static final long FIN_MS = 2000;

    /** Appel en cours, qui sonne, ou fini depuis moins de 2 s : pas de photo de l'écran. */
    boolean aLEcran() {
        return busy() || android.os.SystemClock.elapsedRealtime() - finiA < FIN_MS;
    }

    CallAudio(Context context) {
        this.context = context.getApplicationContext();
    }

    /**
     * La sonnerie choisie par la famille dans l'appli (préférence sonAppel, Sons) ; « tablette » ou rien : la
     * sonnerie d'origine de la tablette, comme avant. L'essai du volume « Sonnerie » passe par ici aussi : Mamie
     * entend la vraie sonnerie, au vrai niveau. Faux : aucun son n'a pu être lancé. Choisir un son s'écoute sur le téléphone du proche (Tanguy, 09/12).
     */
    boolean ring(boolean on) {
        // Déjà en train de sonner : on ne relance pas (le réveil par notification et la relecture des
        // appels peuvent demander la sonnerie deux fois : elle repartait du début, « buguée au départ »).
        if (on && ringing && ringer != null) {
            try { if (ringer.isPlaying()) return true; } catch (IllegalStateException ignored) { }
        }
        stopRinging();
        ringing = on; // même si la sonnerie du téléphone ne se lance pas
        if (!on) return true;
        try {
            PowerManager pm = (PowerManager) context.getSystemService(Context.POWER_SERVICE);
            wakeLock = pm.newWakeLock(PowerManager.SCREEN_BRIGHT_WAKE_LOCK
                    | PowerManager.ACQUIRE_CAUSES_WAKEUP, "papote:appel");
            wakeLock.acquire(60_000);
        } catch (Exception e) {
            Log.w(TAG, "Réveil de l'écran", e);
        }
        String choisi = context.getSharedPreferences("papote", Context.MODE_PRIVATE).getString("sonAppel", null);
        int fichier = Sons.fichierAppel(choisi);
        if (fichier != 0 && jouer(Uri.parse("android.resource://" + context.getPackageName() + "/" + fichier))) return true;
        // Secours : la sonnerie du système, si le son de Papote ne se lance pas.
        if (jouer(RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE))) return true;
        stopRinging();
        return false;
    }

    /** La sonnerie en boucle, sur le flux de la sonnerie (volume « Sonnerie » de la famille). */
    @SuppressWarnings("deprecation")
    private boolean jouer(Uri uri) {
        try {
            ringer = new MediaPlayer();
            ringer.setDataSource(context, uri);
            ringer.setAudioStreamType(AudioManager.STREAM_RING);
            ringer.setLooping(true);
            ringer.prepare();
            ringer.start();
            return true;
        } catch (Exception e) {
            Log.w(TAG, "Sonnerie", e);
            if (ringer != null) {
                try { ringer.release(); } catch (Exception ignored) { }
                ringer = null;
            }
            return false;
        }
    }

    private void stopRinging() {
        if (ringer != null) {
            try { ringer.stop(); } catch (Exception ignored) { }
            ringer.release();
            ringer = null;
        }
        if (wakeLock != null && wakeLock.isHeld()) wakeLock.release();
        wakeLock = null;
    }

    /** Pendant l'appel : mode communication (annulation d'écho) et haut-parleur. */
    void inCall(boolean on) {
        if (inCall && !on) finiA = android.os.SystemClock.elapsedRealtime();
        inCall = on;
        AudioManager am = (AudioManager) context.getSystemService(Context.AUDIO_SERVICE);
        if (on) {
            am.setMode(AudioManager.MODE_IN_COMMUNICATION);
            am.setSpeakerphoneOn(true);
            volumeAppel(context);
            // Le passage sur le haut-parleur n'est pas immédiat : le volume est remis une fois la sortie changée
            // (journal du 02/12 : volume d'appel relevé à 1 au décroché).
            handler.postDelayed(() -> { if (inCall) volumeAppel(context); }, 1500);
        } else {
            handler.removeCallbacksAndMessages(null);
            // Toujours le mode normal à la fin : le navigateur passe parfois en « communication »
            // avant nous, et reprendre « le mode d'avant » laissait la tablette coincée en appel
            // (son des vidéos et de la radio faussé jusqu'au redémarrage).
            am.setMode(AudioManager.MODE_NORMAL);
            // Appel vidéo quitté pour prendre le SAMU qui rappelle : le téléphone garde le haut-parleur.
            if (!AppelGsm.enCours()) am.setSpeakerphoneOn(false);
        }
    }

    /**
     * Volume de la voix du proche réglé par la famille (volumeAppel, 100 par défaut), remis une fois
     * l'appel sur le haut-parleur : Android garde un volume d'appel par sortie, celui réglé hors appel
     * ne s'appliquait pas au haut-parleur (mesuré sur la Tab 60 Pro, 28/10).
     */
    static void volumeAppel(Context c) {
        try {
            int v = c.getApplicationContext().getSharedPreferences("papote", Context.MODE_PRIVATE).getInt("volumeAppel", 100);
            AudioManager am = (AudioManager) c.getSystemService(Context.AUDIO_SERVICE);
            int max = am.getStreamMaxVolume(AudioManager.STREAM_VOICE_CALL);
            int avant = am.getStreamVolume(AudioManager.STREAM_VOICE_CALL);
            // Arrondi au plus proche : sur 7 crans, 20 % donnait le cran 1 (à peine audible) au lieu du 2.
            int cran = Math.max(1, Math.round(max * v / 100f));
            am.setStreamVolume(AudioManager.STREAM_VOICE_CALL, cran, 0);
            Log.i(TAG, "Volume de l'appel : cran " + cran + " sur " + max + " (réglage " + v + " %, avant " + avant + ")");
        } catch (Exception e) {
            Log.w(TAG, "Volume de l'appel", e);
        }
    }

    /**
     * Page neuve (relancée par le chien de garde, ou après une panne du navigateur) : elle ne sait plus qu'un appel vidéo
     * sonnait ou était en cours. Avant (30/12), la sonnerie tournait sans fin et le son restait en mode « appel ». S'il
     * sonne encore, la page redemande la sonnerie.
     */
    void pageNeuve() {
        ring(false);
        if (!inCall) return;
        if (AppelGsm.enCours()) inCall = false; // le téléphone garde son mode
        else inCall(false);
    }

    void release() {
        if (inCall) pageNeuve(); // écran refait pendant un appel vidéo : le son ne reste pas en mode « appel »
        handler.removeCallbacksAndMessages(null);
        stopRinging();
    }
}
