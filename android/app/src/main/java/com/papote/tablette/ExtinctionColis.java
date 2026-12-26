package com.papote.tablette;

/**
 * « Éteindre pour le colis » (Tanguy, 06/12 ; relu le 07/12) : les décisions sans Android, essayées par
 * ExtinctionColisTest. Le reste (menu du bouton marche/arrêt, batterie) est dans MainActivity.
 */
final class ExtinctionColis {
    /** Sous ce niveau de batterie, la tablette refuse (« Branchez-la d'abord »). */
    static final int BATTERIE_MIN = 50;
    /** Durée pendant laquelle le bouton marche/arrêt retrouve son menu. */
    static final long DUREE_MS = 10 * 60_000;
    /** La fenêtre est revue à ce rythme : elle se ferme dès que la tablette entre dans une famille. */
    static final long VEILLE_MS = 5_000;

    private ExtinctionColis() { }

    /**
     * Fenêtre encore valable : même démarrage de la tablette, et moins de 10 min d'après l'horloge de la tablette
     * ET d'après le temps écoulé depuis l'allumage (qui ne saute jamais). Toute valeur incohérente (heure reculée
     * ou avancée par le réseau, fenêtre de plus de 10 min, tablette rallumée) la ferme : dans le doute, pas de menu.
     *
     * @param jusqua     fin notée à l'ouverture (horloge de la tablette, ms) ; 0 : pas de fenêtre
     * @param maintenant horloge de la tablette (ms)
     * @param ouverteA   temps écoulé depuis l'allumage, noté à l'ouverture (ms)
     * @param ecoule     temps écoulé depuis l'allumage (ms)
     * @param bootNote   numéro du démarrage noté à l'ouverture
     * @param boot       numéro du démarrage en cours
     */
    static boolean valable(long jusqua, long maintenant, long ouverteA, long ecoule, int bootNote, int boot) {
        if (jusqua <= 0 || bootNote != boot) return false;
        if (maintenant >= jusqua || jusqua - maintenant > DUREE_MS) return false;
        return ouverteA >= 0 && ecoule >= ouverteA && ecoule - ouverteA < DUREE_MS;
    }

    /**
     * Wi-Fi enregistrés oubliés au moment où la tablette s'éteint pour le colis (Tanguy, 23/12 : le Wi-Fi de Papote,
     * mot de passe compris, ne part pas chez le client). Seulement une vraie extinction pendant la fenêtre ouverte, sur
     * une tablette pas encore chez sa famille (ChezPapote.extinctionPermise) : « Annuler », un refus (batterie) ou 10 min passées ne touchent à rien.
     *
     * @param sansFamille  la tablette n'est pas chez sa famille
     * @param fenetre      la fenêtre « Éteindre pour le colis » est encore valable (valable)
     */
    static boolean oublierWifi(boolean sansFamille, boolean fenetre) {
        return sansFamille && fenetre;
    }
}
