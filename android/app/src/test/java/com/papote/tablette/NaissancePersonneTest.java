package com.papote.tablette;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNull;

import org.json.JSONObject;
import org.junit.Test;

/**
 * Anniversaire de la personne de la tablette (families/{fid}.naissance, Tanguy 21/12) : lu tel que Firestore le donne,
 * gardé seulement si le jour et le mois sont plausibles. La carte « Joyeux anniversaire ! » est couverte par
 * android/tests/anniversaire-soi.test.js.
 */
public class NaissancePersonneTest {
    private static JSONObject champ(String json) throws Exception {
        return new JSONObject("{\"mapValue\":{\"fields\":" + json + "}}");
    }

    @Test
    public void dateComplete() throws Exception {
        JSONObject n = Sync.naissance(champ("{\"day\":{\"integerValue\":\"3\"},\"month\":{\"integerValue\":\"5\"},\"year\":{\"integerValue\":\"1941\"}}"));
        assertEquals(3, n.getInt("day"));
        assertEquals(5, n.getInt("month"));
        assertEquals(1941, n.getInt("year"));
    }

    @Test
    public void sansAnnee() throws Exception {
        JSONObject n = Sync.naissance(champ("{\"day\":{\"integerValue\":\"29\"},\"month\":{\"integerValue\":\"2\"}}"));
        assertEquals(0, n.getInt("year"));
    }

    @Test
    public void absentOuFaux() throws Exception {
        assertNull(Sync.naissance(null));
        assertNull(Sync.naissance(new JSONObject("{\"nullValue\":null}")));
        assertNull(Sync.naissance(champ("{\"day\":{\"integerValue\":\"0\"},\"month\":{\"integerValue\":\"5\"}}")));
        assertNull(Sync.naissance(champ("{\"day\":{\"integerValue\":\"3\"},\"month\":{\"integerValue\":\"13\"}}")));
    }
}
