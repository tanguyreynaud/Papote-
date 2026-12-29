package com.papote.tablette;

/**
 * Tablette allumée sans famille (Tanguy, 28/12 : « sinon on utilise la batterie pour rien »). Elle cherche une minute,
 * puis propose « Recommencer » et « Éteindre » (bienvenue.js, 29/12). Sans un geste, sur batterie, son écran s'éteint
 * tout seul au bout de 5 min. Le bouton marche/arrêt ou le chargeur la rallume, et elle cherche de nouveau. Reliée à une
 * famille pendant ce temps, le serveur la réveille (Push, « jumelage »).
 *
 * Android ne laisse aucune appli couper vraiment la tablette (seulement la redémarrer) : c'est l'écran, de loin le plus
 * gourmand, qui s'éteint, et la tablette dort. La vraie extinction : le câble en fin d'installation
 * (installer-tablette.ps1), ou « Éteindre pour le colis ».
 *
 * Les décisions sans Android, essayées par ReposTest. Le reste est dans MainActivity.
 */
final class Repos {
    /** Sans famille et sans un geste pendant ce temps, sur batterie. */
    static final long DELAI_MS = 5 * 60_000;
    /** L'écran dit comment la rallumer pendant ce temps, avant de s'éteindre ; un toucher annule. */
    static final long ANNONCE_MS = 5_000;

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
