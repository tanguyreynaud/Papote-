package com.papote.tablette;

/**
 * Qui a le droit de donner un ordre d'atelier à la tablette (retirer le kiosque, quitter la famille, « Bienvenue »,
 * numéros, canal…) ? L'écran de Papote est aussi l'écran d'accueil : Android laisse toutes les applis l'ouvrir.
 * Seuls les scripts d'installation, par câble (« adb shell am start »), sont écoutés : débogage USB allumé, et
 * l'ouverture ne vient pas d'une autre appli. Sans Android : essayé par AtelierTest.
 */
final class Atelier {
    /** Les ordres reconnus par MainActivity.handleIntent (« usine » a son propre code, posé par câble). */
    static final String[] ORDRES = {"appCheckKey", "remove_owner", "unlock", "lock", "bienvenue", "leave", "canal",
            "essaiRappel15", "numeros", "ville", "ref", "code"};

    /** L'appli « Shell » d'Android, au nom de laquelle adb ouvre un écran. */
    private static final String SHELL = "com.android.shell";

    private Atelier() { }

    /**
     * debogage : débogage USB allumé. origineEcrite : l'ouverture porte une origine écrite à la main (une appli peut s'y
     * faire passer pour une autre, adb n'en met jamais). origine : l'appli qui a ouvert l'écran, dite par Android ;
     * null s'il ne la dit pas (adb selon la version d'Android).
     */
    static boolean permis(boolean debogage, boolean origineEcrite, String origine) {
        if (!debogage || origineEcrite) return false;
        return origine == null || origine.isEmpty() || SHELL.equals(origine);
    }
}
