package com.papote.tablette;

import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

/** « Éteindre pour le colis » : le menu du bouton marche/arrêt ne reste jamais ouvert plus de 10 min, ni après un rallumage. */
public class ExtinctionColisTest {
    private static final long T0 = 1_796_630_400_000L; // heure de la tablette à l'ouverture
    private static final long JUSQUA = T0 + ExtinctionColis.DUREE_MS;
    private static final long ALLUMEE = 3_600_000L; // allumée depuis 1 h à l'ouverture

    @Test
    public void ouvertePendantDixMinutes() {
        assertTrue(ExtinctionColis.valable(JUSQUA, T0, ALLUMEE, ALLUMEE, 7, 7));
        assertTrue(ExtinctionColis.valable(JUSQUA, T0 + 9 * 60_000, ALLUMEE, ALLUMEE + 9 * 60_000, 7, 7));
        assertFalse(ExtinctionColis.valable(JUSQUA, T0 + 10 * 60_000, ALLUMEE, ALLUMEE + 10 * 60_000, 7, 7));
    }

    @Test
    public void pasDeFenetre() {
        assertFalse(ExtinctionColis.valable(0, T0, ALLUMEE, ALLUMEE, 7, 7));
    }

    @Test
    public void fermeeApresUnRallumage() {
        // Rallumée 2 min après : le numéro de démarrage a changé.
        assertFalse(ExtinctionColis.valable(JUSQUA, T0 + 120_000, ALLUMEE, 30_000, 7, 8));
        // Numéro de démarrage illisible les deux fois (-1) : le temps depuis l'allumage est reparti de zéro.
        assertFalse(ExtinctionColis.valable(JUSQUA, T0 + 120_000, ALLUMEE, 30_000, -1, -1));
    }

    @Test
    public void heureDeLaTabletteQuiSaute() {
        // Remise à l'heure par le réseau, 3 jours en arrière : sans garde, le menu restait ouvert 3 jours.
        assertFalse(ExtinctionColis.valable(JUSQUA, T0 - 3 * 86_400_000L, ALLUMEE, ALLUMEE + 60_000, 7, 7));
        // Heure avancée : fermée.
        assertFalse(ExtinctionColis.valable(JUSQUA, T0 + 86_400_000L, ALLUMEE, ALLUMEE + 60_000, 7, 7));
        // Heure reculée de 5 min seulement : c'est le temps écoulé depuis l'allumage qui ferme à 10 min.
        assertTrue(ExtinctionColis.valable(JUSQUA, T0 - 300_000 + 9 * 60_000, ALLUMEE, ALLUMEE + 9 * 60_000, 7, 7));
        assertFalse(ExtinctionColis.valable(JUSQUA, T0 - 300_000 + 11 * 60_000, ALLUMEE, ALLUMEE + 11 * 60_000, 7, 7));
    }

    @Test
    public void ouvertureJamaisNotee() {
        // Fenêtre ouverte par la version d'avant (pas de temps écoulé noté) : fermée.
        assertFalse(ExtinctionColis.valable(JUSQUA, T0 + 1000, -1, ALLUMEE, 7, 7));
    }

    @Test
    public void wifiOublieSeulementALaVraieExtinction() {
        assertTrue(ExtinctionColis.oublierWifi(true, true));
        // Annulée, refusée ou 10 min passées : plus de fenêtre, le Wi-Fi reste.
        assertFalse(ExtinctionColis.oublierWifi(true, false));
        // Déjà dans sa famille (chez le client) : on ne touche jamais à son Wi-Fi.
        assertFalse(ExtinctionColis.oublierWifi(false, true));
    }
}
