package com.papote.tablette;

import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInstaller;
import android.content.pm.PackageManager;
import android.os.Build;
import android.util.Log;

import org.json.JSONObject;

import java.io.File;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.URL;
import java.security.MessageDigest;
import java.util.concurrent.atomic.AtomicBoolean;

import javax.net.ssl.HttpsURLConnection;

/**
 * Mise à jour à distance : la tablette regarde régulièrement si une nouvelle version de Papote
 * est publiée (installation/publier-mise-a-jour.ps1), la télécharge et l'installe sans rien
 * demander (mode kiosque, propriétaire de l'appareil).
 * Seuls les APK signés avec la même clé que Papote peuvent la remplacer (vérifié par Android).
 */
final class Updater {
    private static final String TAG = "Papote";
    private static final String FEED = "https://papote-maj.web.app/version.json";
    /** Tablettes de test (installées avec -Canal test) : elles reçoivent les nouvelles versions en premier. */
    private static final String FEED_TEST = "https://papote-maj.web.app/version-test.json";
    /**
     * Fichiers de version de secours, sur le domaine de Papote (DNS chez OVH, hors de Google) : si le projet Firebase
     * disparaît (compte Google perdu, projet supprimé), papote-maj.web.app disparaît avec lui et aucune tablette
     * ne pourrait plus recevoir la version qui pointe vers le nouveau projet : il faudrait passer chez chaque Mamie.
     * Tanguy fait alors pointer maj.mapapote.fr vers un autre hébergement (GitHub Pages, Cloudflare Pages…) et y
     * dépose version.json. Tant que l'adresse ne répond pas, rien ne change. Sûr : l'APK reste limité au dépôt
     * Papote (MajGarde) et Android exige la signature de Papote ; on prend la version la plus récente des deux.
     */
    private static final String FEED_SECOURS = "https://maj.mapapote.fr/version.json";
    private static final String FEED_SECOURS_TEST = "https://maj.mapapote.fr/version-test.json";

    private static int echecs;
    /** La dernière vérification a trouvé une version qui attend le Wi-Fi (MajGarde.simPermise) : nouveau coup d'œil dans 1 h. */
    private static volatile boolean attenteWifi;
    /** La dernière vérification a trouvé une version mais ne l'a pas installée : un appel ou un SOS était en cours. */
    private static volatile boolean reportee;

    /** Un appel, une sonnerie ou un SOS est-il en cours ? (demandé juste avant d'installer) */
    interface Occupation {
        boolean occupee();
    }

    /**
     * Attend que la tablette soit libre avant d'installer (l'installation ferme Papote : elle couperait
     * l'appel ou le SOS en cours). true dès qu'elle est libre ; false si elle est restée occupée jusqu'au bout.
     */
    static boolean attendreLibre(Occupation o, int tours, long pauseMs) {
        for (int i = 0; i < tours; i++) {
            if (o == null || !o.occupee()) return true;
            try {
                Thread.sleep(pauseMs);
            } catch (InterruptedException e) {
                return false;
            }
        }
        return o == null || !o.occupee();
    }

    /** Délai avant la prochaine vérification après un échec : 5 min si un appel l'a reportée, sinon de plus en plus long. */
    static long attenteMs() {
        return reportee ? 5 * 60_000L : MajGarde.attenteApresEchec(echecs);
    }

    /** Prochaine vérification après un succès : 1 h si une version attend le Wi-Fi (sans réseau tant qu'il n'est pas là), sinon 24 h. */
    static long prochaineMs() {
        return attenteWifi ? MajGarde.REGARD_WIFI_MS : 24 * 3600_000L;
    }

    /**
     * La tablette est-elle sur un réseau sans compteur (Wi-Fi de la maison) ? false sur la carte SIM, sur le
     * partage de connexion d'un téléphone (Android le compte comme limité) ou sans réseau.
     */
    static boolean sansCompteur(Context context) {
        try {
            android.net.ConnectivityManager cm = (android.net.ConnectivityManager) context.getSystemService(Context.CONNECTIVITY_SERVICE);
            android.net.Network n = cm == null ? null : cm.getActiveNetwork();
            android.net.NetworkCapabilities caps = n == null ? null : cm.getNetworkCapabilities(n);
            // 11 = NetworkCapabilities.NET_CAPABILITY_NOT_METERED (écrit en chiffre : le faux Android des parcours de Mamie
            // ne connaît pas ce nom).
            return caps != null && caps.hasCapability(11);
        } catch (Exception e) {
            return false;
        }
    }
    /** Une seule vérification à la fois (une annonce peut arriver pendant un téléchargement). */
    private static final AtomicBoolean enCours = new AtomicBoolean(false);

    private Updater() { }

    /**
     * Où en est la mise à jour, en une phrase, gardée sur la tablette et remontée au serveur avec « en ligne »
     * (Sync, champ maj) : c'est ce que lit Tanguy quand une tablette n'a pas pris une version publiée.
     */
    static void noter(Context context, String etat) {
        try {
            String e = MajGarde.etat(etat);
            android.content.SharedPreferences prefs = context.getSharedPreferences("papote", Context.MODE_PRIVATE);
            if (e.equals(prefs.getString("majEtat", null))) return; // l'heure reste celle du premier constat
            prefs.edit().putString("majEtat", e).putLong("majEtatLe", System.currentTimeMillis()).apply();
        } catch (Exception ex) {
            Log.w(TAG, "État de la mise à jour", ex);
        }
    }

    /** À appeler hors du fil principal, seulement en mode kiosque. false : échec, à réessayer bientôt. */
    static boolean check(Context context) {
        // Ordre « maj » du tableau de bord, tâche de fond, secours : jamais pendant un appel ou un SOS non plus
        // (nuit du 02/12 : l'ordre « maj » installait tout de suite et coupait l'appel en cours).
        return check(context, MainActivity::occupee);
    }

    /** Même chose ; « occupation » retient l'installation tant qu'un appel ou un SOS est en cours. */
    static boolean check(Context context, Occupation occupation) {
        return check(context, occupation, 180, false);
    }

    /**
     * Papote plante dès l'ouverture (Secours, MajTache) : la version corrigée n'attend pas le Wi-Fi, elle passe tout de
     * suite par la carte SIM s'il le faut. Sans ça, une tablette sans box resterait jusqu'à 3 jours sur « Papote revient
     * dans un instant » (relecture du 17/12). Toujours jamais pendant un appel ou un SOS.
     */
    static boolean checkUrgent(Context context) {
        return check(context, MainActivity::occupee, 180, true);
    }

    /** tours : combien de fois 10 s l'installation attend la fin d'un appel (0 : elle n'attend pas, elle est reportée). */
    private static boolean check(Context context, Occupation occupation, int tours, boolean force) {
        if (!enCours.compareAndSet(false, true)) return true;
        try {
            reportee = false;
            attenteWifi = false;
            return verifier(context, occupation, tours, force);
        } finally {
            enCours.set(false);
        }
    }

    /**
     * Ordre « maj » du tableau de bord : vérification tout de suite, avec une phrase pour l'administrateur.
     * Hors du fil principal. Une installation lancée suit son cours (Android relance Papote à la fin).
     */
    static String maintenant(Context context) {
        try {
            boolean test = "test".equals(context.getSharedPreferences("papote", Context.MODE_PRIVATE).getString("canal", ""));
            JSONObject feed = choisir(context, lireVersions(test));
            int latest = feed.getInt("versionCode");
            long current = currentVersion(context);
            String nom = feed.optString("versionName", String.valueOf(latest));
            if (latest <= current) {
                noter(context, "À jour : version " + latest + " du canal " + MajGarde.canal(test ? "test" : "") + " déjà installée");
                return MajGarde.dejaAJour(nom, test ? "test" : "");
            }
            // Appel ou SOS en cours : rien n'est téléchargé ni installé maintenant (l'installation ferme Papote), et
            // le fil de la synchronisation n'attend pas la fin de l'appel.
            if (MainActivity.occupee()) return "Impossible pour l'instant : un appel est en cours sur la tablette. Redemandez dans quelques minutes.";
            // Ordre de l'administrateur : téléchargée tout de suite, même sur la carte SIM (environ 8 Mo).
            boolean fait = check(context, MainActivity::occupee, 0, true);
            if (!fait && reportee) return "Impossible pour l'instant : un appel est en cours sur la tablette. Redemandez dans quelques minutes.";
            if (!fait) return "Impossible de mettre à jour pour l'instant (téléchargement raté), la tablette réessaiera toute seule.";
            return "Mise à jour vers la version " + nom + " lancée : Papote se relance toute seule dans une minute.";
        } catch (Exception e) {
            return "Impossible de vérifier la version : " + e.getMessage();
        }
    }

    private static boolean verifier(Context context, Occupation occupation, int tours, boolean force) {
        try {
            android.content.SharedPreferences p = context.getSharedPreferences("papote", Context.MODE_PRIVATE);
            boolean test = "test".equals(p.getString("canal", ""));
            // Mises à jour en Wi-Fi (Tanguy 15/12, forfait SIM) : une version déjà repérée qui attend le Wi-Fi
            // n'est même pas redemandée tant que la tablette est sur la carte SIM (aucun octet).
            boolean wifi = sansCompteur(context);
            long now = System.currentTimeMillis();
            String attente = p.getString(MajGarde.CLE_ATTENTE_WIFI, null);
            if (!force && !wifi && MajGarde.codeAttente(attente) > currentVersion(context)
                    && !MajGarde.simPermise(MajGarde.vueLe(attente), now)) {
                attenteWifi = true;
                return true;
            }
            JSONObject feed = choisir(context, lireVersions(test));
            int latest = feed.getInt("versionCode");
            long current = currentVersion(context);
            if (latest <= current) {
                p.edit().remove(MajGarde.CLE_ATTENTE_WIFI).apply();
                echecs = 0;
                noter(context, "À jour : version " + latest + " du canal " + MajGarde.canal(test ? "test" : "") + " déjà installée");
                return true;
            }
            Log.i(TAG, "Mise à jour " + current + " -> " + latest);
            // Notée une fois, pas à chaque nouvel essai d'un téléchargement qui rate.
            if (echecs == 0) Journal.log(context, "Mise à jour " + current + " -> " + latest);
            // L'APK est rangé sur GitHub (Firebase gratuit refuse les APK), la version sur Firebase.
            // Garde-fous (MajGarde) : seulement le dépôt Papote à un commit précis, taille plafonnée, et une
            // empreinte déjà refusée n'est plus retéléchargée (forfait SIM), même si version.json a été modifié.
            android.content.SharedPreferences prefs = context.getSharedPreferences("papote", Context.MODE_PRIVATE);
            String refus = MajGarde.refus(feed.optString("url", null), feed.optString("sha256", null),
                    prefs.getString("majRefusee", null));
            if (refus != null) {
                Log.w(TAG, "Mise à jour ignorée : " + refus);
                Journal.log(context, "Mise à jour ignorée : " + refus);
                noter(context, "Version " + latest + " ignorée : " + refus);
                echecs = 0;
                return true;
            }
            // Sur la carte SIM, une nouvelle version attend le Wi-Fi ; sans Wi-Fi pendant 3 jours, elle passe par la
            // carte SIM (une tablette sans box doit quand même recevoir les correctifs). Plusieurs publications
            // pendant l'attente ne coûtent qu'un téléchargement, la plus récente. L'ordre de l'admin passe toujours.
            String vue = MajGarde.noterVue(attente, latest, now);
            if (!vue.equals(attente)) p.edit().putString(MajGarde.CLE_ATTENTE_WIFI, vue).apply();
            if (!force && !wifi) {
                long vueLe = MajGarde.vueLe(vue);
                if (!MajGarde.simPermise(vueLe, now)) {
                    attenteWifi = true;
                    noter(context, "Version " + latest + " disponible : téléchargement en Wi-Fi, ou par la carte SIM le "
                            + new java.text.SimpleDateFormat("dd/MM", java.util.Locale.FRANCE).format(new java.util.Date(vueLe + MajGarde.SIM_APRES_MS))
                            + " sans Wi-Fi d'ici là");
                    return true;
                }
                if (echecs == 0) Journal.log(context, "Mise à jour par la carte SIM : pas de Wi-Fi depuis 3 jours");
            }
            // Au plus 3 essais par jour pour un même APK, et chaque essai reprend là où le précédent s'est arrêté
            // (RM5, Tanguy 12/11 : Range sur raw.githubusercontent.com, vérifié 206 ; empreinte SHA-256 ensuite).
            String sha = feed.getString("sha256");
            String jour = new java.text.SimpleDateFormat("yyyy-MM-dd", java.util.Locale.ROOT).format(new java.util.Date());
            if (!Reprise.essaiPermis(prefs.getString("majEssaisJour:" + sha, null), jour)) {
                Log.i(TAG, "Mise à jour : 3 essais aujourd'hui, nouvel essai demain");
                noter(context, "Version " + latest + " : 3 téléchargements ratés aujourd'hui, nouvel essai demain");
                return false;
            }
            prefs.edit().putString("majEssaisJour:" + sha, Reprise.noterEssai(prefs.getString("majEssaisJour:" + sha, null), jour)).apply();
            File fichier = new File(context.getFilesDir(), "maj-" + sha.substring(0, Math.min(16, sha.length())) + ".apk");
            byte[] apk;
            boolean repris;
            try {
                Reprise.Resultat r = Reprise.telecharger(feed.getString("url"), fichier, MajGarde.TAILLE_MAX, (u) -> {
                    HttpsURLConnection c = (HttpsURLConnection) u.openConnection();
                    c.setConnectTimeout(20_000);
                    c.setReadTimeout(60_000);
                    c.setUseCaches(false);
                    return c;
                });
                repris = r.repris;
                apk = java.nio.file.Files.readAllBytes(r.fichier.toPath());
                r.fichier.delete(); // gardé en mémoire pour l'installation, comme avant
                if (repris) Journal.log(context, "Mise à jour : téléchargement repris là où il s'était arrêté");
            } catch (Reprise.TropGros e) {
                // Pas de nouvel essai dans 10 min pour un fichier trop gros : il serait retéléchargé sans fin.
                prefs.edit().putString("majRefusee", feed.getString("sha256")).apply();
                Journal.log(context, "Mise à jour ignorée : " + e.getMessage());
                noter(context, "Version " + latest + " ignorée : fichier trop gros");
                echecs = 0;
                return true;
            }
            if (!sha256(apk).equalsIgnoreCase(sha) && repris) {
                // Fichier recollé abîmé : redemandé en entier au prochain essai, pas refusé pour de bon.
                Journal.log(context, "Mise à jour : fichier repris abîmé, redemandé en entier");
                noter(context, "Version " + latest + " : téléchargement abîmé, redemandé en entier");
                echecs++;
                return false;
            }
            if (!sha256(apk).equalsIgnoreCase(sha)) {
                prefs.edit().putString("majRefusee", feed.getString("sha256")).apply();
                Log.w(TAG, "Mise à jour ignorée : empreinte incorrecte");
                Journal.log(context, "Mise à jour ignorée : empreinte incorrecte");
                noter(context, "Version " + latest + " ignorée : le fichier téléchargé n'a pas la bonne empreinte");
                // Pas de nouvel essai : ce serait l'APK entier retéléchargé sans fin (forfait SIM). Une nouvelle
                // publication (autre empreinte) sera prise à la prochaine vérification ou annonce.
                echecs = 0;
                return true;
            }
            // Empreinte en cours d'installation : si Android refuse cet APK pour de bon (mauvaise signature…),
            // UpdateResult la range dans les refusées et elle n'est plus retéléchargée chaque jour.
            // Jamais pendant un appel, une sonnerie ou un SOS : l'installation ferme Papote. Le fichier déjà
            // téléchargé attend jusqu'à 30 min que la tablette soit libre ; au-delà, nouvel essai 5 min après.
            echecs = 0;
            if (!attendreLibre(occupation, tours, 10_000)) {
                reportee = true;
                Journal.log(context, "Mise à jour reportée : un appel ou un SOS est en cours");
                noter(context, "Version " + latest + " téléchargée, installation reportée : un appel ou un SOS est en cours");
                return false;
            }
            prefs.edit().putString("majEnCours", feed.getString("sha256")).remove("majEssaisJour:" + sha).apply();
            noter(context, "Version " + latest + " téléchargée, installation lancée");
            install(context, apk);
            return true;
        } catch (Exception e) {
            Log.w(TAG, "Vérification des mises à jour", e);
            noter(context, "Vérification ou téléchargement raté (" + (echecs + 1) + " d'affilée) : " + e);
            // Coupure passagère (wifi, DNS, téléchargement coupé) : nouvel essai 10 min après, puis de plus en
            // plus tard (MajGarde.attenteApresEchec). Le journal le signale au 3e échec d'affilée.
            echecs++;
            if (echecs == 3) Journal.log(context, "Mise à jour impossible après 3 essais : " + e);
            return false;
        }
    }

    /** Les fichiers de version qui répondent (adresse habituelle, adresse de secours) ; erreur si aucun ne répond. */
    private static java.util.List<JSONObject> lireVersions(boolean test) throws Exception {
        java.util.List<JSONObject> lus = new java.util.ArrayList<>();
        Exception derniere = null;
        for (String url : test ? new String[]{FEED_TEST, FEED_SECOURS_TEST} : new String[]{FEED, FEED_SECOURS}) {
            try {
                JSONObject f = new JSONObject(new String(download(url), "UTF-8"));
                f.getInt("versionCode");
                lus.add(f);
            } catch (Exception e) {
                derniere = e;
            }
        }
        if (lus.isEmpty()) throw derniere != null ? derniere : new IOException("aucun fichier de version");
        return lus;
    }

    /**
     * La version la plus récente parmi celles qui sont acceptables (MajGarde) : si l'une des deux adresses
     * annonce une version refusée (adresse inattendue, APK déjà refusé), l'autre reste utilisable et les
     * vraies mises à jour continuent (audit du 11/11, T-B). Si toutes sont refusées : la plus récente,
     * que verifier() ignorera en le notant au journal.
     */
    private static JSONObject choisir(Context context, java.util.List<JSONObject> lus) throws Exception {
        String dejaRefusee = context.getSharedPreferences("papote", Context.MODE_PRIVATE).getString("majRefusee", null);
        int[] codes = new int[lus.size()];
        boolean[] acceptables = new boolean[lus.size()];
        for (int i = 0; i < lus.size(); i++) {
            JSONObject f = lus.get(i);
            codes[i] = f.getInt("versionCode");
            acceptables[i] = MajGarde.refus(f.optString("url", null), f.optString("sha256", null), dejaRefusee) == null;
        }
        return lus.get(MajGarde.choisir(codes, acceptables));
    }

    private static long currentVersion(Context context) throws PackageManager.NameNotFoundException {
        return context.getPackageManager().getPackageInfo(context.getPackageName(), 0).getLongVersionCode();
    }

    private static void install(Context context, byte[] apk) throws IOException {
        PackageInstaller installer = context.getPackageManager().getPackageInstaller();
        PackageInstaller.SessionParams params =
                new PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL);
        params.setAppPackageName(context.getPackageName());
        int id = installer.createSession(params);
        PackageInstaller.Session session = installer.openSession(id);
        try {
            OutputStream out = session.openWrite("papote", 0, apk.length);
            try {
                out.write(apk);
                session.fsync(out);
            } finally {
                out.close();
            }
            int flags = PendingIntent.FLAG_UPDATE_CURRENT;
            if (Build.VERSION.SDK_INT >= 31) flags |= PendingIntent.FLAG_MUTABLE;
            Intent done = new Intent("com.papote.tablette.MISE_A_JOUR").setClass(context, UpdateResult.class);
            PendingIntent pi = PendingIntent.getBroadcast(context, id, done, flags);
            session.commit(pi.getIntentSender());
        } finally {
            session.close();
        }
        // Une fois installée, Android relance Papote (BootReceiver, MY_PACKAGE_REPLACED).
    }

    /** Fichier plus gros que permis (MajGarde.TAILLE_MAX) : refusé pour de bon, pas réessayé. */
    static final class TropGros extends IOException {
        TropGros(String message) { super(message); }
    }

    private static byte[] download(String url) throws IOException {
        return download(url, 1024 * 1024);
    }

    /** Téléchargement plafonné : refusé si le serveur annonce plus, interrompu s'il envoie plus. */
    private static byte[] download(String url, long max) throws IOException {
        HttpsURLConnection c = (HttpsURLConnection) new URL(url).openConnection();
        c.setConnectTimeout(20_000);
        c.setReadTimeout(60_000);
        c.setUseCaches(false);
        try {
            if (c.getResponseCode() != 200) throw new IOException("HTTP " + c.getResponseCode() + " " + url);
            if (c.getContentLengthLong() > max) throw new TropGros("Fichier trop gros (" + c.getContentLengthLong() + " octets) " + url);
            InputStream in = c.getInputStream();
            try {
                java.io.ByteArrayOutputStream out = new java.io.ByteArrayOutputStream();
                byte[] buf = new byte[32 * 1024];
                int n;
                while ((n = in.read(buf)) > 0) {
                    out.write(buf, 0, n);
                    if (out.size() > max) throw new TropGros("Fichier trop gros (plus de " + max + " octets) " + url);
                }
                return out.toByteArray();
            } finally {
                in.close();
            }
        } finally {
            c.disconnect();
        }
    }

    private static String sha256(byte[] data) throws Exception {
        byte[] d = MessageDigest.getInstance("SHA-256").digest(data);
        StringBuilder sb = new StringBuilder();
        for (byte b : d) sb.append(String.format("%02x", b));
        return sb.toString();
    }

    /** Supprime le fichier laissé par l'ancienne méthode d'installation (Android 4.4). */
    static void cleanup(Context context) {
        new File(context.getFilesDir(), "mise-a-jour.apk").delete();
        // Téléchargements commencés puis dépassés par une version plus récente : ils restaient pour toujours
        // (jusqu'à 30 Mo chacun). Un fichier pas touché depuis 7 jours ne sera plus repris.
        try {
            File[] restes = context.getFilesDir().listFiles();
            long now = System.currentTimeMillis();
            if (restes != null) for (File f : restes) {
                if (resteDeMaj(f.getName(), f.lastModified(), now)) f.delete();
            }
        } catch (Exception e) {
            Log.w(TAG, "Ménage des mises à jour", e);
        }
    }

    /** Un morceau de mise à jour (maj-….apk, ou son fichier de reprise) laissé depuis plus de 7 jours. */
    static boolean resteDeMaj(String nom, long modifieLe, long maintenant) {
        if (nom == null || !nom.startsWith("maj-") || !nom.contains(".apk")) return false;
        return modifieLe > 0 && maintenant - modifieLe > 7 * 24 * 3600_000L;
    }
}
