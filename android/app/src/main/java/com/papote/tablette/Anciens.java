package com.papote.tablette;

import java.util.ArrayList;
import java.util.List;

/**
 * Les envois plus anciens que la dernière relecture (Sync.MAX_POSTS) : photos et vidéos gardées sur la tablette pour
 * l'accueil et le diaporama (Tanguy, 29/12). Avant, tout ce qui sortait des 60 derniers envois, messages compris, était
 * effacé. Les règles seulement, sans Android ; les lectures et les téléchargements sont dans Sync.java.
 */
final class Anciens {
    private Anciens() { }

    /** Photos et vidéos gardées en tout (récentes comprises), sans compter les messages. */
    static final int MAX_ENVOIS = 500;
    /** Dont vidéos : 9 Mo au plus pour une minute, donc moins de 500 Mo. */
    static final int MAX_VIDEOS = 50;
    /** Place laissée libre : rien d'ancien n'est repris en dessous de 2 Go, et les plus anciens partent en dessous de 1 Go. */
    static final long PLACE_REPRISE = 2L << 30, PLACE_MINI = 1L << 30;

    private static final long MINUTE = 60_000L, HEURE = 60 * MINUTE, JOUR = 24 * HEURE;

    /** Seulement une photo ou une vidéo que la famille laisse dans le diaporama. */
    static boolean concerne(String type, boolean garder) {
        return garder && ("photo".equals(type) || "video".equals(type));
    }

    /**
     * Un envoi absent de la relecture a-t-il seulement vieilli (true), ou a-t-il été effacé par la famille (false) ?
     * La relecture rend les plus récents : pleine, elle ne dit rien de ce qui est plus vieux que son dernier envoi ;
     * pas pleine, elle contient tout, et un absent est un effacé.
     */
    static boolean vieilli(boolean pleine, long plusVieuxLu, long createdAt) {
        return pleine && createdAt > 0 && createdAt < plusVieuxLu;
    }

    /**
     * Faut-il demander au serveur si des anciens ont été effacés (les noms seulement, quelques dizaines de Ko) ?
     * voulu : la famille a changé quelque chose qui n'est pas un nouvel envoi, donc peut-être un effacement.
     * Sinon une fois par jour en Wi-Fi, une fois par semaine sur la carte SIM. depuis négatif : horloge changée.
     */
    static boolean controler(boolean voulu, boolean sim, long depuis) {
        if (depuis < 0) return true;
        if (voulu) return depuis >= (sim ? 30 : 10) * MINUTE;
        return depuis >= (sim ? 7 * JOUR : JOUR);
    }

    /** Des plus récents aux plus anciens : lesquels tiennent dans les limites ? videos[i] : l'envoi i est une vidéo. */
    static List<Boolean> tiennent(boolean[] videos) {
        List<Boolean> oui = new ArrayList<>();
        int n = 0, v = 0;
        for (boolean video : videos) {
            boolean garde = n < MAX_ENVOIS && (!video || v < MAX_VIDEOS);
            if (garde) { n++; if (video) v++; }
            oui.add(garde);
        }
        return oui;
    }
}
