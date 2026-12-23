package fr.mapapote.famille;

import android.content.Context;
import android.database.Cursor;
import android.media.MediaMetadataRetriever;
import android.net.Uri;
import android.os.Handler;
import android.os.Looper;
import android.provider.OpenableColumns;

import androidx.annotation.OptIn;
import androidx.media3.common.MediaItem;
import androidx.media3.common.MimeTypes;
import androidx.media3.common.util.UnstableApi;
import androidx.media3.effect.Presentation;
import androidx.media3.transformer.Composition;
import androidx.media3.transformer.DefaultEncoderFactory;
import androidx.media3.transformer.EditedMediaItem;
import androidx.media3.transformer.Effects;
import androidx.media3.transformer.ExportException;
import androidx.media3.transformer.ExportResult;
import androidx.media3.transformer.ProgressHolder;
import androidx.media3.transformer.Transformer;
import androidx.media3.transformer.VideoEncoderSettings;

import java.io.File;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

/**
 * Vidéo préparée par le téléphone (Tanguy, 23/12) : la page la réencodait en la rejouant (20 s pour 20 s de vidéo),
 * et tout s'arrêtait dès qu'on quittait Papote. Ici, l'encodeur d'Android la rend légère hors de l'écran, en général
 * plus vite que sa durée, et {@link EnvoiService} garde l'appli en vie pendant ce temps.
 *
 * Mêmes réglages que la page (web/js/video.js) : 960 px au plus grand côté, 30 s au plus, H.264 1,1 Mbit/s, AAC.
 * La page demande par nom et taille du fichier choisi (PapoteAndroid.preparerVideo), suit l'évènement
 * 'papote-video' {id, part} puis {id, fini} ou {id, erreur}, et lit le résultat à /__natif/video/<id>.
 */
@OptIn(markerClass = UnstableApi.class) // Transformer, Presentation : API de Media3 encore marquées « instables »
final class VideoPrete {
    static final int MAX_COTE = 960;
    static final int DEBIT_VIDEO = 1_100_000;

    interface Suivi {
        void avance(String id, float part);

        void fini(String id, boolean ok);
    }

    /** Fichiers choisis ou partagés récemment : la page n'a que leur nom et leur taille. */
    private final List<Uri> recents = Collections.synchronizedList(new ArrayList<>());
    private final Context ctx;
    private final Handler principal = new Handler(Looper.getMainLooper());
    private Transformer enCours;
    private String idEnCours;
    private File sortie;

    VideoPrete(Context ctx) {
        this.ctx = ctx.getApplicationContext();
    }

    void noter(List<Uri> uris) {
        for (Uri u : uris) {
            recents.remove(u);
            recents.add(0, u);
        }
        while (recents.size() > 20) recents.remove(recents.size() - 1);
    }

    /** Le fichier prêt, ou null. */
    File fichier(String id) {
        return id != null && id.equals(idEnCours) && enCours == null && sortie != null && sortie.exists() ? sortie : null;
    }

    boolean occupe() {
        return enCours != null;
    }

    /** Lance la préparation ; "" si ce fichier n'est pas connu ici (la page prépare alors elle-même). */
    String preparer(String nom, long taille, int maxSecondes, Suivi suivi) {
        Uri source = trouver(nom, taille);
        if (source == null) return "";
        annuler();
        String id = Long.toString(System.currentTimeMillis(), 36);
        File dossier = new File(ctx.getCacheDir(), "videos");
        //noinspection ResultOfMethodCallIgnored
        dossier.mkdirs();
        File[] vieux = dossier.listFiles();
        if (vieux != null) for (File f : vieux) //noinspection ResultOfMethodCallIgnored
            f.delete();
        sortie = new File(dossier, id + ".mp4");
        idEnCours = id;

        MediaItem item = new MediaItem.Builder()
                .setUri(source)
                .setClippingConfiguration(new MediaItem.ClippingConfiguration.Builder()
                        .setEndPositionMs(maxSecondes * 1000L).build())
                .build();
        int[] taillePlus = tailleSortie(source);
        EditedMediaItem.Builder edite = new EditedMediaItem.Builder(item);
        if (taillePlus != null) {
            edite.setEffects(new Effects(Collections.emptyList(), Collections.singletonList(
                    Presentation.createForWidthAndHeight(taillePlus[0], taillePlus[1], Presentation.LAYOUT_SCALE_TO_FIT))));
        }
        Transformer t = new Transformer.Builder(ctx)
                .setVideoMimeType(MimeTypes.VIDEO_H264)
                .setAudioMimeType(MimeTypes.AUDIO_AAC)
                .setEncoderFactory(new DefaultEncoderFactory.Builder(ctx)
                        .setRequestedVideoEncoderSettings(new VideoEncoderSettings.Builder().setBitrate(DEBIT_VIDEO).build())
                        .build())
                .addListener(new Transformer.Listener() {
                    @Override
                    public void onCompleted(Composition composition, ExportResult resultat) {
                        if (!id.equals(idEnCours)) return;
                        enCours = null;
                        suivi.fini(id, true);
                    }

                    @Override
                    public void onError(Composition composition, ExportResult resultat, ExportException erreur) {
                        if (!id.equals(idEnCours)) return;
                        enCours = null;
                        idEnCours = null;
                        suivi.fini(id, false);
                    }
                })
                .build();
        enCours = t;
        t.start(edite.build(), sortie.getAbsolutePath());
        suivre(t, id, suivi);
        return id;
    }

    void annuler() {
        if (enCours != null) enCours.cancel();
        enCours = null;
        idEnCours = null;
    }

    private void suivre(Transformer t, String id, Suivi suivi) {
        principal.postDelayed(() -> {
            if (enCours != t) return;
            ProgressHolder p = new ProgressHolder();
            if (t.getProgress(p) == Transformer.PROGRESS_STATE_AVAILABLE) suivi.avance(id, p.progress / 100f);
            suivre(t, id, suivi);
        }, 400);
    }

    private Uri trouver(String nom, long taille) {
        synchronized (recents) {
            for (Uri u : recents) {
                try (Cursor c = ctx.getContentResolver().query(u,
                        new String[] {OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE}, null, null, null)) {
                    if (c == null || !c.moveToFirst()) continue;
                    String n = c.getString(0);
                    long s = c.isNull(1) ? -1 : c.getLong(1);
                    boolean memeNom = nom != null && (nom.equals(n) || nom.equals(u.getLastPathSegment()));
                    if (memeNom && (s < 0 || s == taille)) return u;
                } catch (Exception e) {
                    // Fichier qui n'est plus lisible : on passe au suivant.
                }
            }
        }
        return null;
    }

    /** Largeur et hauteur à l'écran (rotation comprise), plus grand côté ramené à 960 ; null si déjà assez petite. */
    private int[] tailleSortie(Uri source) {
        MediaMetadataRetriever m = new MediaMetadataRetriever();
        try {
            m.setDataSource(ctx, source);
            int l = Integer.parseInt(m.extractMetadata(MediaMetadataRetriever.METADATA_KEY_VIDEO_WIDTH));
            int h = Integer.parseInt(m.extractMetadata(MediaMetadataRetriever.METADATA_KEY_VIDEO_HEIGHT));
            String r = m.extractMetadata(MediaMetadataRetriever.METADATA_KEY_VIDEO_ROTATION);
            if ("90".equals(r) || "270".equals(r)) {
                int x = l;
                l = h;
                h = x;
            }
            return taille(l, h);
        } catch (Exception e) {
            return null;
        } finally {
            try {
                m.release();
            } catch (Exception e) {
                // rien
            }
        }
    }

    /** Plus grand côté à 960 au plus, côtés pairs (exigé par l'encodeur) ; null si rien à réduire. */
    static int[] taille(int largeur, int hauteur) {
        int grand = Math.max(largeur, hauteur);
        if (largeur <= 0 || hauteur <= 0 || grand <= MAX_COTE) return null;
        float echelle = (float) MAX_COTE / grand;
        return new int[] {Math.round(largeur * echelle / 2) * 2, Math.round(hauteur * echelle / 2) * 2};
    }
}
