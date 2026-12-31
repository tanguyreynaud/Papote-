package fr.mapapote.famille;

import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Context;
import android.media.MediaScannerConnection;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;
import android.util.Log;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;

/**
 * « Enregistrer » une photo ou une vidéo, et « Tout télécharger » : la page donne le fichier par morceaux
 * (web/js/appli-android.js, enregistrerDansTelephone), il est rangé là où le téléphone le montre. Une WebView ne sait
 * pas télécharger un « blob: » : sans ceci, rien n'arrivait (30/12).
 * Aucune autorisation demandée : Photos et Vidéos dans l'album « Papote » de la galerie, le reste dans Téléchargements.
 */
final class Rangement {
    private static final String DOSSIER = "Papote";

    private final Context contexte;
    private String enCours = "";
    private File brouillon;

    Rangement(Context contexte) {
        this.contexte = contexte.getApplicationContext();
    }

    /** Un morceau de plus. Vrai : reçu (et rangé, si c'est le dernier). Faux : la page dit que ça n'a pas marché. */
    synchronized boolean morceau(String id, String nom, String type, String base64, boolean dernier) {
        if (id == null || id.isEmpty() || base64 == null) return false;
        try {
            if (!id.equals(enCours)) {
                oublier();
                enCours = id;
                brouillon = File.createTempFile("rangement", ".tmp", contexte.getCacheDir());
            }
            try (OutputStream s = new FileOutputStream(brouillon, true)) {
                s.write(Base64.decode(base64, Base64.DEFAULT));
            }
            if (!dernier) return true;
            ranger(nomPropre(nom), type == null || type.isEmpty() ? "application/octet-stream" : type);
            oublier();
            return true;
        } catch (IOException | RuntimeException e) {
            Log.w("Papote", "Fichier pas rangé", e);
            oublier();
            return false;
        }
    }

    private void oublier() {
        if (brouillon != null && !brouillon.delete()) brouillon.deleteOnExit();
        brouillon = null;
        enCours = "";
    }

    /** Jamais de chemin dans le nom. */
    private static String nomPropre(String nom) {
        String n = nom == null ? "" : nom.replaceAll("[\\\\/:*?\"<>|\\p{Cntrl}]", " ").trim();
        while (n.startsWith(".")) n = n.substring(1);
        return n.isEmpty() ? "Papote" : n.length() > 100 ? n.substring(n.length() - 100) : n;
    }

    private void ranger(String nom, String type) throws IOException {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) {
            rangerAvantAndroid10(nom, type);
            return;
        }
        Uri ou;
        String dossier;
        if (type.startsWith("image/")) {
            ou = MediaStore.Images.Media.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY);
            dossier = Environment.DIRECTORY_PICTURES;
        } else if (type.startsWith("video/")) {
            ou = MediaStore.Video.Media.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY);
            dossier = Environment.DIRECTORY_MOVIES;
        } else {
            ou = MediaStore.Downloads.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY);
            dossier = Environment.DIRECTORY_DOWNLOADS;
        }
        ContentResolver r = contexte.getContentResolver();
        ContentValues v = new ContentValues();
        v.put(MediaStore.MediaColumns.DISPLAY_NAME, nom);
        v.put(MediaStore.MediaColumns.MIME_TYPE, type);
        v.put(MediaStore.MediaColumns.RELATIVE_PATH, dossier + "/" + DOSSIER);
        v.put(MediaStore.MediaColumns.IS_PENDING, 1);
        Uri fiche = r.insert(ou, v);
        if (fiche == null) throw new IOException("MediaStore : pas de fiche");
        try {
            try (OutputStream s = r.openOutputStream(fiche)) {
                if (s == null) throw new IOException("MediaStore : pas de fichier");
                copier(s);
            }
            ContentValues fini = new ContentValues();
            fini.put(MediaStore.MediaColumns.IS_PENDING, 0);
            r.update(fiche, fini, null, null);
        } catch (IOException | RuntimeException e) {
            r.delete(fiche, null, null);
            throw e;
        }
    }

    /** Android 9 : le dossier « média » de l'appli, visible dans la galerie, sans autorisation de stockage. */
    @SuppressWarnings("deprecation")
    private void rangerAvantAndroid10(String nom, String type) throws IOException {
        File[] medias = contexte.getExternalMediaDirs();
        if (medias.length == 0 || medias[0] == null) throw new IOException("Pas de stockage");
        File dossier = new File(medias[0], DOSSIER);
        if (!dossier.isDirectory() && !dossier.mkdirs()) throw new IOException("Dossier pas créé");
        File f = new File(dossier, nom);
        int point = nom.lastIndexOf('.');
        for (int n = 2; f.exists(); n++) {
            f = new File(dossier, point > 0 ? nom.substring(0, point) + " (" + n + ")" + nom.substring(point) : nom + " (" + n + ")");
        }
        try (OutputStream s = new FileOutputStream(f)) {
            copier(s);
        } catch (IOException e) {
            if (!f.delete()) f.deleteOnExit();
            throw e;
        }
        MediaScannerConnection.scanFile(contexte, new String[] {f.getPath()}, new String[] {type}, null);
    }

    private void copier(OutputStream s) throws IOException {
        byte[] tampon = new byte[64 * 1024];
        try (InputStream e = new FileInputStream(brouillon)) {
            for (int n = e.read(tampon); n > 0; n = e.read(tampon)) s.write(tampon, 0, n);
        }
    }
}
