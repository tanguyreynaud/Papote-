package com.papote.tablette;

/**
 * Sonneries choisies par un responsable dans l'app famille (Réglages > Son > Sonneries, Tanguy 23/11) :
 * families/{fid}.sonAppel et sonArrivee, rangés dans les préférences par Sync. Rien ne se règle sur la tablette.
 * Absent ou inconnu (famille d'avant, ou son pas encore connu de cette version) : le premier de la liste.
 * 14/12 (Tanguy) : « tablette » (affichée « Défaut ») n'est plus la sonnerie du système, qui dépendait de la marque :
 * c'est Ring_Synth_04 d'Android (Apache 2.0, android/LICENCES-SONS.md), rangée ici. Nouvelles « classique »
 * (synthèse Papote) et « titania » (Android). Carillon d'horloge retiré : une famille qui l'avait choisi entend Défaut.
 */
final class Sons {
    /** Appel qui arrive : la sonnerie d'origine de la tablette, puis les sons de Papote (res/raw). */
    static final String[] APPEL = {"tablette", "autrefois", "classique", "titania"};
    /** Photo, message ou rappel qui arrive : le ding-dong d'origine, puis les autres. */
    static final String[] ARRIVEE = {"dingdong", "cloche", "sonnette"};

    private Sons() { }

    /**
     * Cran de volume pour un réglage en %, arrondi au plus proche et jamais muet : sur 7 crans, 10 % donnait le cran 0,
     * une sonnerie que personne n'entendait (passe du 01/01/2027). Même règle que CallAudio pour la voix des appels.
     */
    static int cran(int max, int pourcent) {
        return Math.min(max, Math.max(1, Math.round(max * pourcent / 100f)));
    }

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

    /**
     * Son d'arrivée à jouer : toujours le ding-dong (Tanguy, 14/12 : le son des envois est figé, plus de choix dans
     * l'appli). Une famille qui avait choisi Cloche ou Sonnette revient au ding-dong.
     */
    static String arrivee(String son) {
        return ARRIVEE[0];
    }

    /** Fichier de res/raw de la sonnerie (la sonnerie du système ne sert plus qu'en secours, dans CallAudio). */
    static int fichierAppel(String son) {
        switch (appel(son)) {
            case "autrefois": return R.raw.sonnerie_autrefois;
            case "classique": return R.raw.sonnerie_classique;
            case "titania": return R.raw.sonnerie_titania;
            default: return R.raw.sonnerie_defaut;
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
