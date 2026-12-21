package com.papote.tablette;

import android.content.Context;
import android.content.SharedPreferences;
import android.net.ConnectivityManager;
import android.net.NetworkCapabilities;
import android.util.Log;

import org.json.JSONObject;

import java.util.Calendar;
import java.util.TimeZone;

/**
 * Garde-fou du forfait de la carte SIM (28/10, demande de Tanguy : un forfait d'1 Go avec de la marge).
 * La tablette compte les Mo RÉELLEMENT passés par la carte SIM depuis le début du cycle de recharge
 * (compteur Android, le même que la page « Forfaits SIM » de l'admin) et se retient par paliers :
 *   niveau 0 : rien ne change ;
 *   niveau 1 (65 %, 60 % avant le 07/12) : la visio sur SIM passe en « Éco » (2,8 Mo la minute au lieu de 4,4, encore nette) ;
 *   niveau 2 (70 %) : visio réduite (≈ 1,6 Mo la minute) ;
 *   niveau 3 (80 %) : plus d'image dans les appels (le son seul) ;
 *   niveau 4 (95 %) : en plus, ni météo ni mise à jour sur SIM ; les vidéos, voir videosRetenues (au ralenti : elles passent).
 * Décision de Tanguy du 04/12 : au-dessus de 80 % plus d'appel vidéo, les 20 % qui restent sont gardés pour
 * les fonctions de base (photos, messages, rappels, appels sans image). Avant : 70, 88 et 95 % (29/10).
 * Le palier est relu chaque minute pendant un appel (appels.js, suivreRegime) : il s'applique en cours d'appel.
 * Sur le Wi-Fi, aucune limite, jamais. Les appels SOS passent toujours (en audio au pire).
 *
 * Réglage par la famille (families/{fid}.forfaitSim, écrit par l'admin) : { mo, jour | debut }.
 *   mo    : Mo du forfait (1000 par défaut ; 0 = pas de limite, carte illimitée ou formule Wi-Fi) ;
 *   jour  : jour du mois où le forfait repart (1 par défaut) ;
 *   debut : date « aaaa-mm-jj » d'une recharge, pour les pass de 30 jours (Lyca) : cycles de 30 jours.
 *   visio : { reception, envoi } en kbit/s, réglage d'essai de la visio sur SIM (outils/admin/visio-sim.bat) ;
 *           absent = réglage de la page (appels.js : 500 reçus, 120 envoyés). Jamais appliqué sur le Wi-Fi.
 *   finForfait : « reduit » (défaut : internet au ralenti une fois le forfait épuisé, sans coupure ni surcoût)
 *           ou « bloque » (internet coupé jusqu'au forfait suivant). Écrit par l'admin (gestion.js).
 */
final class Forfait {
    static final long DEFAUT_MO = 1000;
    static final int ECO = 65, MINI = 70, AUDIO = 80, SERRE = 95; // pour cent du forfait (1 Go, 200 Mo de vidéos : ≈ 1 h 30 à 350, puis Éco, réduite, son seul)
    static final int PALIER_SERRE = 4; // ni vidéo reçue, ni météo, ni mise à jour sur SIM
    static final long CYCLE_MS = 30L * 24 * 3600_000;
    private static final String TAG = "Papote";

    private Forfait() { }

    private static SharedPreferences prefs(Context c) {
        return c.getApplicationContext().getSharedPreferences("papote", Context.MODE_PRIVATE);
    }

    /** Réglage lu avec la fiche de la famille (mo ≤ 0 : pas de limite ; debut vide : jour du mois). */
    static void regler(Context c, long mo, int jour, String debut, String fin) {
        SharedPreferences pf = prefs(c);
        boolean bloque = "bloque".equals(fin);
        if (pf.getBoolean("forfaitBloque", false) != bloque) {
            pf.edit().putBoolean("forfaitBloque", bloque).apply();
            Journal.log(c, "Forfait SIM : " + (bloque ? "internet coupé" : "internet au ralenti") + " une fois le forfait épuisé");
        }
        regler(c, mo, jour, debut);
    }

    static void regler(Context c, long mo, int jour, String debut) {
        SharedPreferences p = prefs(c);
        long moAvant = p.getLong("forfaitMo", DEFAUT_MO);
        int jourAvant = p.getInt("forfaitJour", 1);
        String debutAvant = p.getString("forfaitDebut", "");
        if (debut == null) debut = "";
        if (jour < 1 || jour > 31) jour = 1; // 29 à 31 : le dernier du mois quand il n'existe pas (09/12)
        if (moAvant == mo && jourAvant == jour && debutAvant.equals(debut)) return;
        p.edit().putLong("forfaitMo", mo).putInt("forfaitJour", jour).putString("forfaitDebut", debut).apply();
        Journal.log(c, "Forfait SIM réglé : " + (mo <= 0 ? "sans limite" : mo + " Mo")
                + (debut.isEmpty() ? ", repart le " + jour + " du mois" : ", recharge du " + debut + " (30 jours)"));
    }

    /** Réglage d'essai de la visio sur SIM (0 = réglage normal de la page). */
    static void reglerVisio(Context c, int reception, int envoi) {
        SharedPreferences p = prefs(c);
        if (reception < 0) reception = 0;
        if (envoi < 0) envoi = 0;
        if (p.getInt("visioReception", 0) == reception && p.getInt("visioEnvoi", 0) == envoi) return;
        p.edit().putInt("visioReception", reception).putInt("visioEnvoi", envoi).apply();
        Journal.log(c, "Visio sur SIM : " + (reception <= 0 && envoi <= 0 ? "réglage normal"
                : "essai, reçu " + reception + " kbit/s, envoyé " + envoi + " kbit/s"));
    }

    static long plafondMo(Context c) {
        return prefs(c).getLong("forfaitMo", DEFAUT_MO);
    }

    /** Début du cycle en cours, en millisecondes. */
    static long debutCycleMs(Context c) {
        SharedPreferences p = prefs(c);
        return debutCycle(p.getInt("forfaitJour", 1), p.getString("forfaitDebut", ""), System.currentTimeMillis());
    }

    /** Dernier « jour » du mois à minuit (heure de Paris), ou dernier multiple de 30 jours depuis « debut ». */
    static long debutCycle(int jour, String debut, long now) {
        Calendar c = Calendar.getInstance(TimeZone.getTimeZone("Europe/Paris"));
        c.setTimeInMillis(now);
        c.set(Calendar.HOUR_OF_DAY, 0);
        c.set(Calendar.MINUTE, 0);
        c.set(Calendar.SECOND, 0);
        c.set(Calendar.MILLISECOND, 0);
        if (debut != null && debut.matches("\\d{4}-\\d{2}-\\d{2}")) {
            c.set(Integer.parseInt(debut.substring(0, 4)), Integer.parseInt(debut.substring(5, 7)) - 1, Integer.parseInt(debut.substring(8, 10)));
            long d = c.getTimeInMillis();
            if (d > now) return d - CYCLE_MS; // date dans le futur (horloge, faute de frappe) : cycle précédent
            return d + ((now - d) / CYCLE_MS) * CYCLE_MS;
        }
        // Forfait du 29, 30 ou 31 (09/12) : le dernier jour du mois quand ce jour n'existe pas (31 → 28 février, puis
        // 31 mars), comme l'opérateur. Avant : tout jour après le 28 était compté depuis le 1er.
        if (jour < 1 || jour > 31) jour = 1;
        c.set(Calendar.DAY_OF_MONTH, Math.min(jour, c.getActualMaximum(Calendar.DAY_OF_MONTH)));
        if (c.getTimeInMillis() > now) {
            c.set(Calendar.DAY_OF_MONTH, 1);
            c.add(Calendar.MONTH, -1);
            c.set(Calendar.DAY_OF_MONTH, Math.min(jour, c.getActualMaximum(Calendar.DAY_OF_MONTH)));
        }
        return c.getTimeInMillis();
    }

    /** Mo passés par la carte SIM depuis le début du cycle (-1 si inconnu). */
    static long consoMo(Context c) {
        return SimInfo.dataDepuisMb(c, debutCycleMs(c));
    }

    /** Palier atteint : 0 (rien), 1 (visio Éco), 2 (visio réduite), 3 (appels sans image), 4 (en plus : textes et photos seulement). */
    static int niveau(long plafondMo, long consoMo) {
        if (plafondMo <= 0 || consoMo < 0) return 0;
        long pourCent = consoMo * 100 / plafondMo;
        if (pourCent >= SERRE) return 4;
        if (pourCent >= AUDIO) return 3;
        if (pourCent >= MINI) return 2;
        if (pourCent >= ECO) return 1;
        return 0;
    }

    static int niveau(Context c) {
        return niveau(plafondMo(c), consoMo(c));
    }

    /** La tablette passe en ce moment par la carte SIM (et non le Wi-Fi). */
    static boolean surSim(Context c) {
        try {
            ConnectivityManager cm = (ConnectivityManager) c.getSystemService(Context.CONNECTIVITY_SERVICE);
            NetworkCapabilities active = cm == null ? null : cm.getNetworkCapabilities(cm.getActiveNetwork());
            return active != null && active.hasTransport(NetworkCapabilities.TRANSPORT_CELLULAR);
        } catch (Exception e) {
            return false;
        }
    }

    /** Vrai si la tablette est sur la SIM ET a atteint ce palier : ce qui coûte doit attendre. */
    static boolean economie(Context c, int palier) {
        return surSim(c) && niveau(c) >= palier;
    }

    /**
     * Enveloppe des vidéos reçues sur la SIM (Tanguy, 07/12 : « s'il envoie 200 vidéos il n'y a plus d'appel »).
     * Au-delà de 20 % du forfait en vidéos reçues sur la SIM dans le cycle (200 Mo pour 1 Go, ≈ 23 vidéos d'une
     * minute), les nouvelles vidéos attendent, comme à 95 %. Les photos restent libres. Aucun compteur montré à la famille.
     *
     * Carte à débit réduit (Tanguy, 15/12 et 17/12, ap06) : une fois le forfait épuisé, l'opérateur ne coupe pas, il
     * ralentit. Les vidéos ne sont donc plus reportées au mois suivant : elles continuent d'arriver, plus lentement,
     * jamais pendant un appel (Sync.downloadVideos). RESERVE_APPELS dit si l'enveloppe et les 95 % les retiennent encore
     * jusqu'à l'épuisement du forfait (réserve pour les appels) ou plus du tout. Carte « bloque » : rien ne change,
     * elles attendent le forfait suivant ou le Wi-Fi.
     */
    static final int ENVELOPPE_VIDEO = 20; // pour cent du forfait
    static final boolean RESERVE_APPELS = false; // choix de Tanguy (21/12)

    static long enveloppeVideoOctets(long plafondMo) {
        return plafondMo <= 0 ? Long.MAX_VALUE : plafondMo * 1_000_000L * ENVELOPPE_VIDEO / 100;
    }

    /** Octets de vidéos reçues sur la SIM dans le cycle en cours (remis à zéro quand le cycle repart). */
    static long videosSimOctets(Context c) {
        SharedPreferences p = prefs(c);
        return p.getLong("videoSimCycle", 0) == debutCycleMs(c) ? p.getLong("videoSimOctets", 0) : 0;
    }

    /** Une vidéo vient d'arriver par la SIM (SIM lue avant le téléchargement) : octets transférés. */
    static void noterVideoSim(Context c, long octets) {
        if (octets <= 0) return;
        long avant = videosSimOctets(c), apres = avant + octets, plafond = plafondMo(c);
        prefs(c).edit().putLong("videoSimCycle", debutCycleMs(c)).putLong("videoSimOctets", apres).apply();
        if (avant < enveloppeVideoOctets(plafond) && apres >= enveloppeVideoOctets(plafond)) {
            Journal.log(c, "Forfait SIM : " + apres / 1_000_000 + " Mo de vidéos reçues sur la SIM ce mois-ci"
                    + (videosRetenues(c) ? ", les suivantes attendront" : ", les suivantes arrivent quand même"));
        }
    }

    static boolean enveloppeVideoAtteinte(long plafondMo, long videosOctets) {
        return videosOctets >= enveloppeVideoOctets(plafondMo);
    }

    /** Carte à internet coupé au bout du forfait (finForfait « bloque »), et non au ralenti. */
    static boolean bloque(Context c) {
        return prefs(c).getBoolean("forfaitBloque", false);
    }

    /** Forfait du cycle entièrement utilisé (carte à débit réduit : la SIM est au ralenti). */
    static boolean epuise(long plafondMo, long consoMo) {
        return plafondMo > 0 && consoMo >= plafondMo;
    }

    /**
     * Les nouvelles vidéos attendent-elles ? Jamais sur le Wi-Fi. Carte coupée au bout du forfait : à 95 % ou enveloppe
     * atteinte. Carte au ralenti : jamais (RESERVE_APPELS faux), ou seulement tant que le forfait n'est pas épuisé.
     */
    static boolean videosRetenues(boolean surSim, boolean bloque, boolean reserve, int niveau, boolean enveloppe, boolean epuise) {
        if (!surSim) return false;
        boolean seuil = niveau >= PALIER_SERRE || enveloppe;
        if (bloque) return seuil;
        return reserve && seuil && !epuise;
    }

    static boolean videosRetenues(Context c) {
        if (!surSim(c)) return false;
        long plafond = plafondMo(c), conso = consoMo(c);
        return videosRetenues(true, bloque(c), RESERVE_APPELS, niveau(plafond, conso),
                enveloppeVideoAtteinte(plafond, videosSimOctets(c)), epuise(plafond, conso));
    }

    /** Carte au ralenti (forfait épuisé, sur la SIM) : les vidéos arrivent, mais lentement. */
    static boolean auRalenti(Context c) {
        return surSim(c) && !bloque(c) && epuise(plafondMo(c), consoMo(c));
    }

    /** État pour la page (pont simBudget) et la famille : {plafondMo, consoMo, niveau, sim, cycleDebut}. */
    static JSONObject etat(Context c) {
        JSONObject j = new JSONObject();
        try {
            long plafond = plafondMo(c);
            long conso = consoMo(c);
            int niveau = niveau(plafond, conso);
            Calendar d = Calendar.getInstance(TimeZone.getTimeZone("Europe/Paris"));
            d.setTimeInMillis(debutCycleMs(c));
            j.put("plafondMo", plafond).put("consoMo", conso).put("niveau", niveau).put("sim", surSim(c))
                    .put("cycleDebut", String.format(java.util.Locale.US, "%04d-%02d-%02d",
                            d.get(Calendar.YEAR), d.get(Calendar.MONTH) + 1, d.get(Calendar.DAY_OF_MONTH)));
            SharedPreferences pv = prefs(c);
            int reception = pv.getInt("visioReception", 0), envoi = pv.getInt("visioEnvoi", 0);
            if (reception > 0 || envoi > 0) j.put("visio", new JSONObject().put("reception", reception).put("envoi", envoi));
            // Changement de palier noté une fois dans le journal (visible dans l'admin).
            SharedPreferences p = prefs(c);
            if (p.getInt("forfaitNiveau", 0) != niveau) {
                p.edit().putInt("forfaitNiveau", niveau).apply();
                Journal.log(c, "Forfait SIM : " + conso + " Mo sur " + plafond + ", palier " + niveau
                        + (niveau == 0 ? " (normal)" : niveau == 1 ? " (visio Éco)" : niveau == 2 ? " (visio réduite)" : niveau == 3 ? " (appels sans image)" : " (appels sans image, ni vidéo, ni météo, ni mise à jour)"));
            }
        } catch (Exception e) {
            Log.w(TAG, "Forfait", e);
        }
        return j;
    }
}
