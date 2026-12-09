package com.papote.tablette;

import android.content.Context;
import android.media.AudioManager;
import android.media.MediaPlayer;
import android.net.Uri;
import android.util.Log;

import java.io.File;

/**
 * Lecture des messages vocaux par Android plutôt que par la page : le son passe toujours,
 * même si la page est en veille ou si l'écran vient de se rallumer.
 */
final class VoicePlayer {
    interface Listener {
        void onVoiceEnded();
    }

    private final Context context;
    private final Listener listener;
    private MediaPlayer player;
    private final Renfort renfort = new Renfort();

    VoicePlayer(Context context, Listener listener) {
        this.context = context.getApplicationContext();
        this.listener = listener;
    }

    /** url : adresse locale d'un média (LocalContent.mediaUrl). */
    void play(String url) {
        stop();
        String name = Uri.parse(url).getLastPathSegment();
        // Fichier absent (effacé, adresse illisible) : la page est prévenue comme pour une fin de lecture, sinon elle
        // restait sur « Écoute… » sans bouton OK (journée de Mamie rejouée, 10/12), comme startVideo le fait déjà.
        if (name == null || name.contains("/") || name.contains("..")) { listener.onVoiceEnded(); return; }
        File file = new File(new File(context.getFilesDir(), "photos"), name);
        if (!file.exists()) { listener.onVoiceEnded(); return; }
        try {
            player = new MediaPlayer();
            player.setAudioStreamType(AudioManager.STREAM_MUSIC);
            player.setDataSource(file.getAbsolutePath());
            player.setOnCompletionListener(mp -> {
                stop();
                listener.onVoiceEnded();
            });
            player.prepare();
            renfort.sur(player);
            player.start();
        } catch (Exception e) {
            Log.w("Papote", "Lecture du vocal", e);
            stop();
            listener.onVoiceEnded();
        }
    }

    void stop() {
        renfort.arreter();
        if (player == null) return;
        try { player.stop(); } catch (Exception ignored) { }
        player.release();
        player = null;
    }
}
