package com.papote.tablette;

import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

/** Quand la tablette quitte sa famille : ce qui parle d'elle s'efface, ce qui est à la tablette reste. */
public class ResteDeFamilleTest {
    @Test
    public void lAncienneFamilleSEfface() {
        for (String cle : new String[]{"nomFamille", "tabletName", "smsReponse_+33612345678", "essaisJour:abc", "meteoDerniere",
                "wifiReponse", "ordreRedemarrage", "ordreRedemarrageLe", "ordreRedemarrageTexte", "bonjourADire"}) {
            assertTrue(cle, Sync.resteDeFamille(cle));
        }
    }

    @Test
    public void laTabletteGardeSesReglagesEtSesComptes() {
        // Numéros et ville arrivent avec le code neuf (installation par câble) ; urgenceA : le SAMU peut rappeler.
        for (String cle : new String[]{"alertNumbers", "meteoAChercher", "code", "refStock", "appCheckKey", "canal", "email",
                "password", "callEmail", "callPassword", "callUid", "wifiDone", "kioskPaused", "launchersMasques",
                "urgenceA", "database", "bucket", "pushJeton", "installJeton", "majRefusee"}) {
            assertFalse(cle, Sync.resteDeFamille(cle));
        }
    }
}
