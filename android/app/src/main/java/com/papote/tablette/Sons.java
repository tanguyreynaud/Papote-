package com.papote.tablette;

/**
 * Sonneries choisies par un responsable dans l'app famille (Réglages > Son > Sonneries, Tanguy 23/11) :
 * families/{fid}.sonAppel et sonArrivee, rangés dans les préférences par Sync. Rien ne se règle sur la tablette.
 * Absent ou inconnu (famille d'avant, ou son pas encore connu de cette version) : le son d'avant.
 */
final class Sons {
    /** Appel qui arrive : la sonnerie d'origine de la tablette, puis les sons de Papote (res/raw). */
    static final String[] APPEL = {"tablette", "autrefois", "horloge"};
    /** Photo, message ou rappel qui arrive : le ding-dong d'origine, puis les autres. */
    static final String[] ARRIVEE = {"dingdong", "cloche", "sonnette"};

    private Sons() { }

    static boolean appelConnu(String son) {
        return dans(APPEL, son);
    }

    static boolean arriveeConnue(String son) {
        return dans(ARRIVEE, son);
    }

    /** Son de l'appel à jouer : celui donné s'il est connu, sinon la sonnerie de la tablette. */
    static String appel(String son) {
        return appelConnu(son) ? son : APPEL[0];
    }

    /** Son d'arrivée à jouer : celui donné s'il est connu, sinon le ding-dong. */
    static String arrivee(String son) {
        return arriveeConnue(son) ? son : ARRIVEE[0];
    }

    /** Fichier de res/raw de la sonnerie, ou 0 pour celle de la tablette. */
    static int fichierAppel(String son) {
        switch (appel(son)) {
            case "autrefois": return R.raw.sonnerie_autrefois;
            case "horloge": return R.raw.sonnerie_horloge;
            default: return 0;
        }
    }

    /** Fichier de res/raw du son d'arrivée. */
    static int fichierArrivee(String son) {
        switch (arrivee(son)) {
            case "cloche": return R.raw.arrivee_cloche;
            case "sonnette": return R.raw.arrivee_sonnette;
            default: return R.raw.arrivee;
        }
    }

    private static boolean dans(String[] liste, String son) {
        if (son == null) return false;
        for (String s : liste) if (s.equals(son)) return true;
        return false;
    }
}
