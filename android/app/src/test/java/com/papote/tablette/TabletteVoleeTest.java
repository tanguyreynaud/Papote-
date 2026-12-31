package com.papote.tablette;

import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import org.json.JSONObject;
import org.junit.Test;

/** « Tablette volée : tout couper » : l'ordre est lu alors que la tablette n'est déjà plus dans la famille. */
public class TabletteVoleeTest {
    private static JSONObject ordre(String type, String serie, Boolean revoquer) throws Exception {
        JSONObject f = new JSONObject().put("type", new JSONObject().put("stringValue", type))
                .put("serie", new JSONObject().put("stringValue", serie));
        if (revoquer != null) f.put("revoquer", new JSONObject().put("booleanValue", revoquer));
        return f;
    }

    @Test
    public void horsDeLaFamilleSeulsLesOrdresDeTablettePerdue() {
        for (String t : new String[]{"verrouiller", "deverrouiller", "usine"}) assertTrue(t, Sync.ordreHorsFamille(t));
        for (String t : new String[]{"wifi", "restart", "ecran", "canal", "maj", "bonjour", "status", ""}) assertFalse(t, Sync.ordreHorsFamille(t));
    }

    @Test
    public void toutCouperEffaceLaFamille() throws Exception {
        assertTrue(Sync.coupeTout(ordre("verrouiller", "BV123456", true), "BV123456"));
    }

    @Test
    public void rienNEstEffaceSansOrdreClairPourCetteTablette() throws Exception {
        assertFalse("verrouillage simple, réversible", Sync.coupeTout(ordre("verrouiller", "BV123456", null), "BV123456"));
        assertFalse(Sync.coupeTout(ordre("verrouiller", "BV123456", false), "BV123456"));
        assertFalse("autre tablette", Sync.coupeTout(ordre("verrouiller", "BV999999", true), "BV123456"));
        assertFalse("n° illisible", Sync.coupeTout(ordre("verrouiller", "", true), null));
        assertFalse(Sync.coupeTout(ordre("deverrouiller", "BV123456", true), "BV123456"));
    }
}
