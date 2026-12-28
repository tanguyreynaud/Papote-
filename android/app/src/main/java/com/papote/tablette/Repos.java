package com.papote.tablette;

/**
 * Tablette allumée sans famille (Tanguy, 28/12 : « sinon on utilise la batterie pour rien ») : après une demi-heure à
 * chercher sa famille sur batterie, elle éteint son écran et s'endort. Un appui sur le bouton marche/arrêt, ou le
 * chargeur, la rallume, et elle cherche de nouveau une demi-heure.
 *
 * Android ne laisse aucune appli couper vraiment la tablette (seulement la redémarrer) : c'est l'écran, de loin le plus
 * gourmand, qui s'éteint, et la tablette dort. La vraie extinction de fin d'installation est faite par le câble
 * (installer-tablette.ps1).
 *
 * Les décisions sans Android, essayées par ReposTest. Le reste est dans MainActivity.
 */
final class Repos {
    /** Sans famille et sans un geste pendant ce temps, sur batterie. */
    static final long DELAI_MS = 30 * 60_000;
    /** L'écran le dit pendant ce temps avant de s'éteindre ; un toucher annule. */
    static final long ANNONCE_MS = 60_000;

    private Repos() { }

    /**
     * @param sansFamille   ni famille, ni entrée en cours (Sync.pairingActive). Une tablette de client est toujours reliée
     *                      avant l'envoi : elle n'est jamais concernée, même sans internet chez lui
     * @param branchee      sur le chargeur : la batterie ne baisse pas, elle attend tant qu'il faut
     * @param occupee       appel, SOS ou maintenance en cours
     * @param depuisGesteMs temps depuis le dernier geste, l'allumage ou le chargeur retiré (horloge depuis l'allumage)
     */
    static boolean faut(boolean sansFamille, boolean branchee, boolean occupee, long depuisGesteMs) {
        return sansFamille && !branchee && !occupee && depuisGesteMs >= DELAI_MS;
    }
}
