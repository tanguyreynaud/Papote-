package com.papote.tablette;

import static org.junit.Assert.assertEquals;

import java.util.ArrayList;
import java.util.List;
import org.json.JSONObject;
import org.junit.Test;

/**
 * Deux MainActivity coexistent un instant après une mise à jour ou une relance du kiosque :
 * l'ancienne est détruite APRÈS la création de la nouvelle. Sa destruction ne doit pas couper
 * les états GSM de la nouvelle (bug du 29/10 : « Appel vers Tanguy… » restait affiché).
 */
public class AppelGsmTest {

    // Sous JUnit, org.json est la version vide d'Android (put ne garde rien) : on compare les objets
    // eux-mêmes, pas leur contenu.
    private static final JSONObject APPEL = new JSONObject(), EN_LIGNE = new JSONObject(),
            FIN = new JSONObject(), SONNE = new JSONObject();

    @Test
    public void laDestructionDeLAncienneActiviteNeCoupePasLaNouvelle() {
        Object ancienne = new Object(), nouvelle = new Object();
        List<JSONObject> recuAncienne = new ArrayList<>(), recuNouvelle = new ArrayList<>();
        AppelGsm.ecouter(ancienne, (s) -> recuAncienne.add(s));
        AppelGsm.simuler(APPEL);
        // Nouvelle activité créée : elle prend l'écoute et reçoit tout de suite l'état en cours.
        AppelGsm.ecouter(nouvelle, (s) -> recuNouvelle.add(s));
        assertEquals(List.of(APPEL), recuNouvelle);
        // L'ancienne est détruite après coup : sans effet sur la nouvelle.
        AppelGsm.oublier(ancienne);
        AppelGsm.simuler(EN_LIGNE);
        AppelGsm.simuler(FIN);
        assertEquals(List.of(APPEL, EN_LIGNE, FIN), recuNouvelle);
        assertEquals(List.of(APPEL), recuAncienne);
        // La nouvelle détruite à son tour : plus personne n'écoute.
        AppelGsm.oublier(nouvelle);
        AppelGsm.simuler(SONNE);
        assertEquals(3, recuNouvelle.size());
        AppelGsm.ecouter(null, null);
    }

    // T-003, 13/11 : une ligne ne doit jamais rester ouverte après « Raccrocher ».
    @Test
    public void unAppelQuiNEstNiFiniNiEnTrainDeFinirEstEncoreOuvert() {
        org.junit.Assert.assertTrue(AppelGsm.encoreOuvert(android.telecom.Call.STATE_ACTIVE));
        org.junit.Assert.assertTrue(AppelGsm.encoreOuvert(android.telecom.Call.STATE_HOLDING));
        org.junit.Assert.assertTrue(AppelGsm.encoreOuvert(android.telecom.Call.STATE_RINGING));
        org.junit.Assert.assertFalse(AppelGsm.encoreOuvert(android.telecom.Call.STATE_DISCONNECTING));
        org.junit.Assert.assertFalse(AppelGsm.encoreOuvert(android.telecom.Call.STATE_DISCONNECTED));
    }

    // T-003, 13/11 : raccroché puis rappel aussitôt, le « fin » tardif de l'ancien appel fermait l'écran du nouveau.
    @Test
    public void seulLAppelLePlusRecentMetLEcranAJour() {
        Object ancien = new Object(), nouveau = new Object();
        org.junit.Assert.assertTrue(AppelGsm.estLAppelSuivi(nouveau, nouveau));
        org.junit.Assert.assertFalse("ancien appel remplacé : ignoré", AppelGsm.estLAppelSuivi(ancien, nouveau));
        org.junit.Assert.assertFalse("plus d'appel suivi : ignoré", AppelGsm.estLAppelSuivi(ancien, null));
    }

    // Mamie, 25 et 26/12 : en 3G l'appel met une quinzaine de secondes à sonner, le délai sans réponse est allongé.
    @Test
    public void lAppelEn2GOu3GEstLent() {
        org.junit.Assert.assertTrue("HSPA+, vu chez Mamie", AppelGsm.reseauLent(15));
        org.junit.Assert.assertTrue("UMTS", AppelGsm.reseauLent(3));
        org.junit.Assert.assertFalse("inconnu : délai court gardé", AppelGsm.reseauLent(0));
        org.junit.Assert.assertFalse("4G", AppelGsm.reseauLent(13));
        org.junit.Assert.assertFalse("Wi-Fi", AppelGsm.reseauLent(18));
        org.junit.Assert.assertFalse("5G", AppelGsm.reseauLent(20));
    }

    // Tanguy, 25/12 : après un appel du 15, le SAMU qui rappelle pendant une conversation entendait « occupé ».
    @Test
    public void leRappelDuSamuPasseSeulementQuandIlFaut() {
        int enLigne = android.telecom.Call.STATE_ACTIVE, enAttente = android.telecom.Call.STATE_HOLDING;
        assertEquals("un autre appel : refusé, comme avant", AppelGsm.REFUSER, AppelGsm.arbitrer(enLigne, false, false));
        assertEquals("Mamie parle à un proche : il sonne par-dessus", AppelGsm.ATTENDRE, AppelGsm.arbitrer(enLigne, false, true));
        assertEquals(AppelGsm.ATTENDRE, AppelGsm.arbitrer(enAttente, false, true));
        assertEquals("un proche sonne encore : le SAMU prend sa place", AppelGsm.REMPLACER,
                AppelGsm.arbitrer(android.telecom.Call.STATE_RINGING, false, true));
        assertEquals(AppelGsm.REMPLACER, AppelGsm.arbitrer(android.telecom.Call.STATE_DIALING, false, true));
        assertEquals("déjà avec le 15 ou le SAMU : jamais dérangé", AppelGsm.REFUSER, AppelGsm.arbitrer(enLigne, true, true));
    }

    // Tanguy, 13/11 et 26/12 : un proche qui rappelle pendant un SOS entendait « occupé ».
    @Test
    public void unProcheQuiRappellePendantUnSosPasse() {
        long limite = AppelGsm.SOS_REPONDU_MS;
        org.junit.Assert.assertTrue("ça sonne chez un autre proche", AppelGsm.procheAttendu(true, true, false, false, 0));
        org.junit.Assert.assertTrue("en ligne depuis peu : peut-être un répondeur", AppelGsm.procheAttendu(true, true, false, true, limite - 1));
        org.junit.Assert.assertFalse("en ligne depuis 2 min 15 : un proche a vraiment répondu", AppelGsm.procheAttendu(true, true, false, true, limite));
        org.junit.Assert.assertFalse("pas de SOS : occupé, comme avant", AppelGsm.procheAttendu(false, true, false, false, 0));
        org.junit.Assert.assertFalse("Mamie a décroché un proche : occupé", AppelGsm.procheAttendu(true, false, false, true, 0));
        org.junit.Assert.assertFalse("avec le 15 : jamais dérangée", AppelGsm.procheAttendu(true, true, true, false, 0));
    }
}
