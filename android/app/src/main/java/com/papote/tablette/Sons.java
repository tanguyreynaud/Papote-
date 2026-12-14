package com.papote.tablette;

/**
 * Sonneries choisies par un responsable dans l'app famille (Réglages > Son > Sonneries, Tanguy 23/11) :
 * families/{fid}.sonAppel et sonArrivee, rangés dans les préférences par Sync. Rien ne se règle sur la tablette.
 * Absent ou inconnu (famille d'avant, ou son pas encore connu de cette version) : le premier de la liste.
 * 14/12 (Tanguy) : la sonnerie d'origine de la tablette (Blackview, impossible à écouter sur le téléphone) est
 * remplacée par « classique », un son de Papote ; « tablette », valeur d'avant, donne donc « classique ».
 * Nouvelle sonnerie « grave » (forte, 330 à 392 Hz) pour qui entend mal les aigus.
 */
final class Sons {
    /** Appel qui arrive : les sons de Papote (res/raw), Classique d'abord. */
    static final String[] APPEL = {"classique", "autrefois", "horloge", "grave"};
    /** Photo, message ou rappel qui arrive : le ding-dong d'origine, puis les autres. */
    static final String[] ARRIVEE = {"dingdong", "cloche", "sonnette"};

    private Sons() { }

    static boolean appelConnu(String son) {
        return dans(APPEL, son);
    }

    static boolean arriveeConnue(String son) {
        return dans(ARRIVEE, son);
    }

    /** Son de l'appel à jouer : celui donné s'il est connu, sinon Classique. */
    static String appel(String son) {
        return appelConnu(son) ? son : APPEL[0];
    }

    /**
     * Son d'arrivée à jouer : toujours le ding-dong (Tanguy, 14/12 : le son des envois est figé, plus de choix dans
     * l'appli). Une famille qui avait choisi Cloche ou Sonnette revient au ding-dong.
     */
    static String arrivee(String son) {
        return ARRIVEE[0];
    }

    /** Fichier de res/raw de la sonnerie (jamais 0 : la sonnerie de la tablette ne sert plus qu'en secours). */
    static int fichierAppel(String son) {
        switch (appel(son)) {
            case "autrefois": return R.raw.sonnerie_autrefois;
            case "horloge": return R.raw.sonnerie_horloge;
            case "grave": return R.raw.sonnerie_grave;
            default: return R.raw.sonnerie_classique;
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
