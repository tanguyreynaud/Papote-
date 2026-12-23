package fr.mapapote.famille;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.media.AudioAttributes;
import android.media.RingtoneManager;
import android.net.Uri;
import android.util.Log;

import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import androidx.core.app.Person;

import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.HashSet;
import java.util.Set;

import org.json.JSONObject;

/**
 * Sonnerie des appels de la tablette, comme un vrai appel de téléphone : notification d'appel
 * (Répondre / Refuser) qui sonne en boucle avec la sonnerie du téléphone et s'ouvre en plein
 * écran quand le téléphone est en veille ou verrouillé (écran {@link EcranAppel}).
 *
 * Le serveur (functions/appels.js) renvoie « appel » toutes les 12 s tant que la tablette sonne,
 * puis « fin » quand elle arrête : la sonnerie s'arrête alors toute seule.
 */
final class Appels {
    private Appels() {}

    static final String URL_APP = "https://app.mapapote.fr/";
    static final String CANAL_APPELS = "appels";
    static final String CANAL_INFOS = "infos";
    /**
     * SOS de la tablette (A47, 12/11) : canal à part, réglé en alarme (son d'alarme, vibration
     * rapide, catégorie alarme) pour passer « Ne pas déranger » tant que les alarmes y sont permises,
     * ce qui est le réglage d'Android par défaut.
     */
    static final String CANAL_SOS = "sos";
    /** Diffusé (dans l'app seulement) quand un appel ne sonne plus : l'écran d'appel se ferme. */
    static final String ACTION_FIN = "fr.mapapote.famille.FIN_APPEL";
    static final String EXTRA_CID = "cid";
    static final String EXTRA_NOM = "nom";
    static final String EXTRA_SOS = "sos";
    /** Préfixe que le serveur met devant le nom pour un appel SOS (functions/appels.js). */
    static final String PREFIXE_SOS = "SOS : ";
    static final long[] VIBRATION_SOS = {0, 300, 150, 300, 150, 300, 600};

    private static final int ID_APPEL = 1;
    private static final int ID_MANQUE = 2;
    private static final int ID_ALERTE = 3;
    private static final int ID_SOS = 4;
    /** Étiquette de l'alerte « a appuyé sur SOS » : une alerte ordinaire ne la remplace jamais. */
    static final String TAG_SOS = "sos";
    /** Au-delà, la tablette a raccroché depuis longtemps (elle abandonne au bout de 45 s). */
    private static final long DUREE_MAX_MS = 60_000;
    private static final String PREFS = "appels";
    private static final String TRAITES = "traites";
    private static final String REFUSES = "refuses";
    /** Fonction serveur refuserAppel (functions/appels.js). */
    private static final String URL_REFUS = "https://europe-west1-papote-famille.cloudfunctions.net/refuserAppel";

    static void creerCanaux(Context ctx) {
        NotificationManager nm = ctx.getSystemService(NotificationManager.class);
        NotificationChannel appels = new NotificationChannel(CANAL_APPELS,
                ctx.getString(R.string.canal_appels), NotificationManager.IMPORTANCE_HIGH);
        appels.setDescription(ctx.getString(R.string.canal_appels_texte));
        appels.setSound(RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE),
                new AudioAttributes.Builder()
                        .setUsage(AudioAttributes.USAGE_NOTIFICATION_RINGTONE)
                        .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                        .build());
        appels.enableVibration(true);
        appels.setVibrationPattern(new long[] {0, 1000, 1000});
        appels.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
        nm.createNotificationChannel(appels);
        nm.createNotificationChannel(new NotificationChannel(CANAL_INFOS,
                ctx.getString(R.string.canal_infos), NotificationManager.IMPORTANCE_DEFAULT));
        NotificationChannel sos = new NotificationChannel(CANAL_SOS,
                ctx.getString(R.string.canal_sos), NotificationManager.IMPORTANCE_HIGH);
        sos.setDescription(ctx.getString(R.string.canal_sos_texte));
        Uri alarme = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM);
        sos.setSound(alarme != null ? alarme : RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE),
                new AudioAttributes.Builder()
                        .setUsage(AudioAttributes.USAGE_ALARM)
                        .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                        .build());
        sos.enableVibration(true);
        sos.setVibrationPattern(VIBRATION_SOS);
        sos.enableLights(true);
        sos.setLightColor(0xFFDC2626);
        // Pris en compte seulement si le proche a donné à Papote l'accès « Ne pas déranger » ;
        // sinon c'est la catégorie alarme qui fait passer la notification.
        sos.setBypassDnd(true);
        sos.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
        nm.createNotificationChannel(sos);
    }

    /**
     * Le message du serveur est-il un SOS ? Le champ « urgence » (A47, ajouté côté serveur par
     * Gestion) ou, pour les serveurs d'avant, le préfixe « SOS : » du nom (appel) ou du titre (alerte).
     */
    static boolean estSos(String urgence, String nom, String titre) {
        if ("sos".equalsIgnoreCase(urgence)) return true;
        if (nom != null && nom.startsWith(PREFIXE_SOS)) return true;
        return titre != null && titre.endsWith("a appuyé sur SOS");
    }

    /** Le nom sans « SOS : » devant. */
    static String sansSos(String nom) {
        if (nom == null) return null;
        return nom.startsWith(PREFIXE_SOS) ? nom.substring(PREFIXE_SOS.length()).trim() : nom;
    }

    /**
     * Android laisse-t-il l'app sonner ? Non si ses notifications sont refusées (Android 13+) ou
     * coupées, ou si le canal « Appels de la tablette » est désactivé : le message du serveur
     * arrive quand même (Sonnerie), mais rien ne s'affiche ni ne sonne.
     */
    static boolean peutSonner(Context ctx) {
        if (!NotificationManagerCompat.from(ctx).areNotificationsEnabled()) return false;
        NotificationChannel c = ctx.getSystemService(NotificationManager.class).getNotificationChannel(CANAL_APPELS);
        return c == null || c.getImportance() != NotificationManager.IMPORTANCE_NONE;
    }

    /** La tablette appelle : le téléphone sonne (une seule fois par appel, malgré les renvois). */
    static void sonner(Context ctx, String cid, String nom, String fid, String jeton) {
        sonner(ctx, cid, nom, fid, jeton, estSos(null, nom, null));
    }

    /**
     * Même chose ; pour un SOS, sonnerie d'alarme qui passe « Ne pas déranger » (canal SOS),
     * titre « SOS : Mamie vous appelle » en rouge, écran d'appel marqué SOS.
     */
    static void sonner(Context ctx, String cid, String nom, String fid, String jeton, boolean sos) {
        nom = sansSos(nom);
        if (nom == null || nom.isEmpty()) nom = "Mamie";
        if (dejaTraite(ctx, cid)) return;
        purger(ctx, cid);
        // Gardés pour « Refuser » : le serveur arrête l'appel pour la tablette sur ce jeton.
        if (fid != null && jeton != null) prefs(ctx).edit().putString("refus." + cid, fid + "/" + jeton).apply();
        // Gardée pour « Répondre » : l'écran d'appel s'ouvre sur cette famille (plusieurs possibles).
        if (fid != null) prefs(ctx).edit().putString("fid." + cid, fid).apply();
        creerCanaux(ctx);
        // Le style appel affiche le nom de l'appelant en titre : « SOS : Mamie » pour un SOS.
        Person appelant = new Person.Builder().setName(sos ? PREFIXE_SOS + nom : nom).setImportant(true).build();
        PendingIntent ecran = PendingIntent.getActivity(ctx, code(cid, 0),
                ecranAppel(ctx, cid, nom, null).putExtra(EXTRA_SOS, sos), PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        PendingIntent repondre = PendingIntent.getActivity(ctx, code(cid, 1),
                ecranAppel(ctx, cid, nom, EcranAppel.REPONDRE).putExtra(EXTRA_SOS, sos), PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        PendingIntent refuser = PendingIntent.getBroadcast(ctx, code(cid, 2),
                new Intent(ctx, Refus.class).putExtra(EXTRA_CID, cid),
                PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);

        NotificationCompat.Builder b = new NotificationCompat.Builder(ctx, sos ? CANAL_SOS : CANAL_APPELS)
                .setSmallIcon(R.drawable.ic_notif)
                .setContentTitle(ctx.getString(sos ? R.string.sos_appelle : R.string.vous_appelle, nom))
                .setContentText(sos ? ctx.getString(R.string.sos_appelle_texte, nom) : ctx.getString(R.string.appel_video))
                // Alarme pour un SOS : c'est ce qui passe « Ne pas déranger » sans réglage.
                .setCategory(sos ? NotificationCompat.CATEGORY_ALARM : NotificationCompat.CATEGORY_CALL)
                .setPriority(NotificationCompat.PRIORITY_MAX)
                .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
                .setOngoing(true)
                .setOnlyAlertOnce(true)
                .setTimeoutAfter(DUREE_MAX_MS)
                .setContentIntent(ecran)
                .setFullScreenIntent(ecran, true)
                .addPerson(appelant)
                .setStyle(NotificationCompat.CallStyle.forIncomingCall(appelant, refuser, repondre));
        if (sos) b.setColor(0xFFDC2626);
        Notification n = b.build();
        // Le style appel de la bibliothèque remet « appel » avant Android 12 : l'alarme d'abord.
        if (sos) n.category = Notification.CATEGORY_ALARM;
        // Sonne en boucle jusqu'à la réponse, au refus ou à la fin de l'appel.
        n.flags |= Notification.FLAG_INSISTENT;
        ctx.getSystemService(NotificationManager.class).notify(cid, ID_APPEL, n);
    }

    /** Famille de l'appel (reçue avec la sonnerie), ou null. */
    static String famille(Context ctx, String cid) {
        return prefs(ctx).getString("fid." + cid, null);
    }

    /** L'appel ne sonne plus (réponse, refus, la tablette a raccroché) : silence. */
    static void arreter(Context ctx, String cid) {
        if (cid == null) return;
        marquerTraite(ctx, cid);
        ctx.getSystemService(NotificationManager.class).cancel(cid, ID_APPEL);
        ctx.sendBroadcast(new Intent(ACTION_FIN).setPackage(ctx.getPackageName()).putExtra(EXTRA_CID, cid));
    }

    /**
     * « Refuser » : silence ici, et la tablette arrête de sonner tout de suite (« n'a pas pu
     * répondre »), comme le bouton Refuser de l'app famille. Appel réseau en arrière-plan.
     */
    static void refuser(Context ctx, String cid, Runnable fini) {
        arreter(ctx, cid);
        if (cid == null) {
            if (fini != null) fini.run();
            return;
        }
        marquer(ctx, REFUSES, cid);
        String cle = prefs(ctx).getString("refus." + cid, null);
        prefs(ctx).edit().remove("refus." + cid).apply();
        if (cle == null || cle.indexOf('/') < 0) {
            if (fini != null) fini.run();
            return;
        }
        String fid = cle.substring(0, cle.indexOf('/'));
        String jeton = cle.substring(cle.indexOf('/') + 1);
        new Thread(() -> {
            try {
                HttpURLConnection c = (HttpURLConnection) new URL(URL_REFUS).openConnection();
                c.setRequestMethod("POST");
                c.setConnectTimeout(8000);
                c.setReadTimeout(8000);
                c.setDoOutput(true);
                c.setRequestProperty("Content-Type", "application/json");
                byte[] corps = new JSONObject().put("fid", fid).put("cid", cid).put("jeton", jeton)
                        .toString().getBytes(StandardCharsets.UTF_8);
                try (OutputStream o = c.getOutputStream()) {
                    o.write(corps);
                }
                int code = c.getResponseCode();
                if (code >= 300) Log.w("Papote", "Refus de l'appel " + cid + " : réponse " + code);
                c.disconnect();
            } catch (Exception e) {
                Log.w("Papote", "Refus de l'appel " + cid + " impossible", e);
            } finally {
                if (fini != null) fini.run();
            }
        }).start();
    }

    /** Jeton de connexion de l'écran d'appel pour cet appel (functions/appels.js, envoyerConnexions). */
    static void memoriserConnexion(Context ctx, String cid, String connexion) {
        prefs(ctx).edit().putString("connexion." + cid, connexion).apply();
    }

    static String connexion(Context ctx, String cid) {
        String c = prefs(ctx).getString("connexion." + cid, null);
        prefs(ctx).edit().remove("connexion." + cid).apply();
        return c;
    }

    /** Personne n'a répondu : « Appel manqué », qui rappelle la tablette (pendant 24 h). */
    static void manque(Context ctx, String cid, String nom) {
        manque(ctx, cid, nom, null);
    }

    /**
     * Même chose ; fid (serveur depuis le 10/12) : « Rappeler » ouvre la famille de l'appel, pas la dernière ouverte
     * (un proche peut être dans deux familles).
     */
    static void manque(Context ctx, String cid, String nom, String fid) {
        arreter(ctx, cid);
        // Refusé ici : pas d'« Appel manqué » pour soi-même.
        if (contient(ctx, REFUSES, cid)) return;
        creerCanaux(ctx);
        Notification n = new NotificationCompat.Builder(ctx, CANAL_INFOS)
                .setSmallIcon(R.drawable.ic_notif)
                .setContentTitle(ctx.getString(R.string.appel_manque, nom))
                .setContentText(ctx.getString(R.string.appel_manque_texte))
                .setCategory(NotificationCompat.CATEGORY_MISSED_CALL)
                .setAutoCancel(true)
                .setTimeoutAfter(24 * 3600_000L)
                .setContentIntent(ouvrir(ctx, urlRappeler(fid), code(cid, 3)))
                .build();
        ctx.getSystemService(NotificationManager.class).notify(cid, ID_MANQUE, n);
    }

    /** Alerte sur la tablette (débranchée, silencieuse…). */
    static void alerte(Context ctx, String titre, String texte) {
        alerte(ctx, titre, texte, null, null, null);
    }

    /**
     * Alerte sur la tablette (débranchée, silencieuse…), ou SOS resté sans réponse (urgence « sos », ou « SOS »
     * devant le titre) : celle-ci passe par le canal SOS (alarme), en rouge, gardée jusqu'à ce que le proche la touche
     * (autre étiquette : une alerte ordinaire qui suit ne la remplace pas), et ouvre l'app famille sur la fenêtre
     * « Rappeler » (Tanguy, 20/11 : avant, on arrivait juste sur l'accueil).
     */
    static void alerte(Context ctx, String titre, String texte, String urgence, String fid, String quand) {
        alerte(ctx, titre, texte, urgence, fid, quand, null, null, null, null);
    }

    /** Message « alerte » du serveur tel quel (Sonnerie). */
    static void alerte(Context ctx, java.util.Map<String, String> d) {
        alerte(ctx, d.get("titre"), d.get("texte"), d.get("urgence"), d.get("fid"), d.get("quand"),
                d.get("groupe"), d.get("relance"), d.get("abonnement"), d.get("voir"),
                d.get("place"), d.get("post"), "1".equals(d.get("discret")));
    }

    static void alerte(Context ctx, String titre, String texte, String urgence, String fid, String quand,
                       String groupe, String relance, String abonnement, String voir) {
        alerte(ctx, titre, texte, urgence, fid, quand, groupe, relance, abonnement, voir, null, null, false);
    }

    /**
     * Passe notifications (10/12) : comme l'appli web (web/sw.js), une alerte ordinaire ouvre la bonne famille et le
     * bon écran (envoi d'une photo, abonnement, proches), et chaque sujet a sa place : « Le paiement a échoué » n'est
     * plus effacé par « La tablette est débranchée ». Avant, toutes ouvraient l'accueil de la dernière famille et
     * partageaient une seule place.
     */
    /*
     * 23/12 : place (l'envoi concerné) = une notification par envoi dans son groupe (« Mamie a vu… », réactions) ;
     * post = l'envoi à faire briller en ouvrant ; discret = sans son ni vibration (réactions des proches).
     */
    static void alerte(Context ctx, String titre, String texte, String urgence, String fid, String quand,
                       String groupe, String relance, String abonnement, String voir,
                       String place, String post, boolean discret) {
        creerCanaux(ctx);
        if (estSos(urgence, null, titre)) {
            NotificationCompat.Builder b = new NotificationCompat.Builder(ctx, CANAL_SOS)
                    .setSmallIcon(R.drawable.ic_notif)
                    .setContentTitle(titre == null || titre.isEmpty() ? "SOS" : titre)
                    .setContentText(texte == null ? "" : texte)
                    .setStyle(new NotificationCompat.BigTextStyle().bigText(texte == null ? "" : texte))
                    .setCategory(NotificationCompat.CATEGORY_ALARM)
                    .setPriority(NotificationCompat.PRIORITY_MAX)
                    .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
                    .setColor(0xFFDC2626)
                    .setAutoCancel(true)
                    .setContentIntent(ouvrir(ctx, urlRappelSos(fid, quand), 1));
            ctx.getSystemService(NotificationManager.class).notify(TAG_SOS, ID_SOS, b.build());
            return;
        }
        String url = urlAlerte(fid, relance, abonnement, voir, post);
        String tag = tagAlerte(groupe, relance, place);
        Notification n = new NotificationCompat.Builder(ctx, CANAL_INFOS)
                .setSmallIcon(R.drawable.ic_notif)
                .setContentTitle(titre == null || titre.isEmpty() ? "Papote" : titre)
                .setContentText(texte == null ? "" : texte)
                .setStyle(new NotificationCompat.BigTextStyle().bigText(texte == null ? "" : texte))
                .setAutoCancel(true)
                .setSilent(discret)
                .setOnlyAlertOnce(discret)
                .setContentIntent(ouvrir(ctx, url, 100 + Math.floorMod(tag.hashCode(), 1000)))
                .build();
        ctx.getSystemService(NotificationManager.class).notify(tag, ID_ALERTE, n);
    }

    private static final String ID_OK = "[A-Za-z0-9_-]{1,64}";

    /** Place d'une alerte ordinaire : une par sujet (functions/push.js, GROUPES), « alerte » pour tout le reste. */
    static String tagAlerte(String groupe, String relance) {
        return tagAlerte(groupe, relance, null);
    }

    /** « vu » et « reaction » (23/12) : leur propre groupe, et une place par envoi (place). */
    static String tagAlerte(String groupe, String relance, String place) {
        if ("photo".equals(relance)) return "relance-photo";
        // « anniversaire » (16/12) : « C'est l'anniversaire de … » ne remplace pas « La tablette est débranchée ».
        if ("alerte-nouvelles".equals(groupe) || "alerte-paiement".equals(groupe) || "alerte-forfait".equals(groupe)
                || "anniversaire".equals(groupe) || "vu".equals(groupe) || "reaction".equals(groupe)) {
            return place != null && place.matches(ID_OK) ? groupe + "-" + place : groupe;
        }
        return "alerte";
    }

    /** Adresse ouverte par une alerte ordinaire : mêmes règles que web/sw.js. fid et voir ne passent que bien formés. */
    static String urlAlerte(String fid, String relance, String abonnement, String voir) {
        return urlAlerte(fid, relance, abonnement, voir, null);
    }

    /** + post : l'envoi à faire briller (« Mamie a vu votre photo », réactions, 23/12). */
    static String urlAlerte(String fid, String relance, String abonnement, String voir, String post) {
        boolean famille = fid != null && fid.matches(ID_OK);
        if (!famille && !"1".equals(abonnement)) return URL_APP;
        Uri.Builder u = Uri.parse(URL_APP).buildUpon();
        if (famille) u.appendQueryParameter("famille", fid);
        if (famille && "photo".equals(relance)) u.appendQueryParameter("envoyer", "photo");
        else if ("1".equals(abonnement)) u.appendQueryParameter("abonnement", "1");
        else if (famille && voir != null && voir.matches("[a-z]{1,20}")) {
            u.appendQueryParameter("voir", voir);
            if (post != null && post.matches(ID_OK)) u.appendQueryParameter("post", post);
        }
        return u.build().toString();
    }

    /** « Rappeler » d'un appel manqué : /?famille=…&rappeler=1, ou /?rappeler=1 d'un serveur d'avant. */
    static String urlRappeler(String fid) {
        Uri.Builder u = Uri.parse(URL_APP).buildUpon();
        if (fid != null && fid.matches(ID_OK)) u.appendQueryParameter("famille", fid);
        return u.appendQueryParameter("rappeler", "1").build().toString();
    }

    /**
     * Adresse de l'app famille pour rappeler après un SOS : /?famille=…&rappeler=1&sos=1&quand=… (même « rappeler »
     * que l'appel manqué). fid et quand ne passent que bien formés ; l'heure de réception sinon.
     */
    static String urlRappelSos(String fid, String quand) {
        Uri.Builder u = Uri.parse(URL_APP).buildUpon();
        if (fid != null && fid.matches("[A-Za-z0-9_-]{1,64}")) u.appendQueryParameter("famille", fid);
        u.appendQueryParameter("rappeler", "1").appendQueryParameter("sos", "1");
        u.appendQueryParameter("quand", quand != null && quand.matches("\\d{1,15}") ? quand : String.valueOf(System.currentTimeMillis()));
        return u.build().toString();
    }

    static Intent ecranAppel(Context ctx, String cid, String nom, String action) {
        Intent i = new Intent(ctx, EcranAppel.class)
                .putExtra(EXTRA_CID, cid)
                .putExtra(EXTRA_NOM, nom)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        if (action != null) i.setAction(action);
        return i;
    }

    /** Ouvre l'app famille à cette adresse (Chrome plein écran, voir {@link Ouverture}). */
    static Intent ouvrirApp(Context ctx, String url) {
        return new Intent(Intent.ACTION_VIEW, Uri.parse(url), ctx, Ouverture.class)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
    }

    private static PendingIntent ouvrir(Context ctx, String url, int code) {
        return PendingIntent.getActivity(ctx, code, ouvrirApp(ctx, url),
                PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }

    private static int code(String cid, int bouton) {
        return cid.hashCode() * 4 + bouton;
    }

    // Appels déjà décrochés, refusés ou finis : les renvois du serveur ne doivent pas les refaire sonner.
    private static boolean dejaTraite(Context ctx, String cid) {
        return contient(ctx, TRAITES, cid);
    }

    private static void marquerTraite(Context ctx, String cid) {
        marquer(ctx, TRAITES, cid);
    }

    /**
     * Les clés gardées pour un appel (refus., fid., connexion.) des appels finis depuis : effacées à la
     * sonnerie suivante, pour ne pas garder des jetons d'appel sans fin (audit 11/11). Pas celles de
     * l'appel qui sonne, ni d'un autre qui sonnerait encore (pas dans TRAITES).
     */
    private static synchronized void purger(Context ctx, String cidActuel) {
        Set<String> finis = prefs(ctx).getStringSet(TRAITES, new HashSet<>());
        SharedPreferences.Editor e = prefs(ctx).edit();
        for (String k : prefs(ctx).getAll().keySet()) {
            int point = k.indexOf('.');
            if (point < 0) continue;
            String type = k.substring(0, point), cid = k.substring(point + 1);
            if (!type.equals("refus") && !type.equals("fid") && !type.equals("connexion")) continue;
            if (!cid.equals(cidActuel) && finis.contains(cid)) e.remove(k);
        }
        e.apply();
    }

    private static synchronized boolean contient(Context ctx, String liste, String cid) {
        return prefs(ctx).getStringSet(liste, new HashSet<>()).contains(cid);
    }

    private static synchronized void marquer(Context ctx, String liste, String cid) {
        Set<String> ids = new HashSet<>(prefs(ctx).getStringSet(liste, new HashSet<>()));
        if (ids.size() > 50) {
            if (TRAITES.equals(liste)) purger(ctx, cid); // avant d'oublier quels appels sont finis
            ids.clear();
        }
        ids.add(cid);
        prefs(ctx).edit().putStringSet(liste, ids).apply();
    }

    private static SharedPreferences prefs(Context ctx) {
        return ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }
}
