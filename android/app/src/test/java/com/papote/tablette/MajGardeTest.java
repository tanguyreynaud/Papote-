package com.papote.tablette;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNotNull;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

/** Garde-fous de la mise à jour (MajGarde), sans tablette (gradlew test). */
public class MajGardeTest {
    private static final String COMMIT = "0123456789abcdef0123456789abcdef01234567";
    private static final String BONNE = "https://raw.githubusercontent.com/tanguyreynaud/Papote-/" + COMMIT + "/installation/Papote.apk";
    private static final String SHA = "ab12ab12ab12ab12ab12ab12ab12ab12ab12ab12ab12ab12ab12ab12ab12ab12";

    @Test
    public void adresseEcriteParMajCommunAcceptee() {
        assertNull(MajGarde.refus(BONNE, SHA, null));
        assertNull(MajGarde.refus(BONNE.replace("Papote.apk", "Papote-test.apk"), SHA.toUpperCase(), ""));
        assertNull(MajGarde.refus("https://maj.mapapote.fr/Papote-221.apk", SHA, null));
    }

    @Test
    public void autresAdressesRefusees() {
        assertNotNull(MajGarde.refus("https://exemple.com/Papote.apk", SHA, null));
        assertNotNull(MajGarde.refus("http://raw.githubusercontent.com/tanguyreynaud/Papote-/" + COMMIT + "/installation/Papote.apk", SHA, null));
        // Autre dépôt (fork d'un attaquant), branche au lieu d'un commit, autre fichier, suffixe ajouté
        assertNotNull(MajGarde.refus(BONNE.replace("tanguyreynaud", "attaquant"), SHA, null));
        assertNotNull(MajGarde.refus(BONNE.replace(COMMIT, "main"), SHA, null));
        assertNotNull(MajGarde.refus(BONNE.replace("Papote.apk", "Gros.bin"), SHA, null));
        assertNotNull(MajGarde.refus(BONNE + "?x=1", SHA, null));
        assertNotNull(MajGarde.refus("https://raw.githubusercontent.com.attaquant.fr/tanguyreynaud/Papote-/" + COMMIT + "/installation/Papote.apk", SHA, null));
        assertNotNull(MajGarde.refus(null, SHA, null));
        assertNotNull(MajGarde.refus("https://maj.mapapote.fr.attaquant.fr/Papote.apk", SHA, null));
        assertNotNull(MajGarde.refus("https://maj.mapapote.fr/../x/Papote.apk", SHA, null));
        assertNotNull(MajGarde.refus("https://autre.mapapote.fr/Papote.apk", SHA, null));
    }

    @Test
    public void empreinteAbsenteOuDejaRefusee() {
        assertNotNull(MajGarde.refus(BONNE, "", null));
        assertNotNull(MajGarde.refus(BONNE, "zz", null));
        assertTrue(MajGarde.refus(BONNE, SHA, SHA.toUpperCase()).contains("déjà refusée"));
    }

    @Test
    public void plafondDeTaille() {
        // ~4 Mo aujourd'hui : de la marge, mais pas de quoi vider un forfait prépayé.
        assertEquals(30L * 1024 * 1024, MajGarde.TAILLE_MAX);
    }

    @Test
    public void laPlusRecenteAcceptableEstChoisie() {
        // Cas normal : les deux adresses sont bonnes, la plus récente gagne.
        assertEquals(1, MajGarde.choisir(new int[]{230, 231}, new boolean[]{true, true}));
        // Une adresse détournée annonce un numéro énorme mais refusé : la vraie version reste prise.
        assertEquals(0, MajGarde.choisir(new int[]{231, 999999}, new boolean[]{true, false}));
        assertEquals(1, MajGarde.choisir(new int[]{999999, 231}, new boolean[]{false, true}));
        // Tout est refusé : la plus récente, que la vérification ignorera en le notant.
        assertEquals(1, MajGarde.choisir(new int[]{231, 999999}, new boolean[]{false, false}));
        assertEquals(0, MajGarde.choisir(new int[]{230}, new boolean[]{true}));
    }

    @Test
    public void seulsLesRefusDefinitifsSontMemorises() {
        assertTrue(MajGarde.refusDefinitif(4));  // fichier invalide
        assertTrue(MajGarde.refusDefinitif(5));  // conflit : autre signature
        assertTrue(MajGarde.refusDefinitif(7));  // incompatible
        org.junit.Assert.assertFalse(MajGarde.refusDefinitif(0));  // réussite
        org.junit.Assert.assertFalse(MajGarde.refusDefinitif(1));  // échec sans précision
        org.junit.Assert.assertFalse(MajGarde.refusDefinitif(3));  // interrompue
        org.junit.Assert.assertFalse(MajGarde.refusDefinitif(6));  // place manquante
        org.junit.Assert.assertFalse(MajGarde.refusDefinitif(-1)); // confirmation demandée
    }

    // ---------- Audit réseau du 11/11 ----------

    @Test
    public void lesEssaisSEspacentQuandLeTelechargementRate() {
        assertEquals(10 * 60_000L, MajGarde.attenteApresEchec(0));
        assertEquals(10 * 60_000L, MajGarde.attenteApresEchec(1));
        assertEquals(30 * 60_000L, MajGarde.attenteApresEchec(2));
        assertEquals(2 * 3600_000L, MajGarde.attenteApresEchec(3));
        assertEquals(6 * 3600_000L, MajGarde.attenteApresEchec(4));
        assertEquals(24 * 3600_000L, MajGarde.attenteApresEchec(5));
        assertEquals(24 * 3600_000L, MajGarde.attenteApresEchec(500));
        // Un téléchargement qui rate toujours : pas plus de 5 essais le premier jour, puis un par jour
        // (avant : 144 par jour, l'APK entier à chaque fois sur la carte SIM).
        long temps = 0;
        int essais = 0;
        for (int echecs = 1; temps < 24 * 3600_000L; echecs++) { essais++; temps += MajGarde.attenteApresEchec(echecs); }
        assertTrue("essais le premier jour : " + essais, essais <= 5);
    }

    @Test
    public void troisInstallationsRateesEtLApkNEstPlusRepris() {
        org.junit.Assert.assertFalse(MajGarde.abandonner(1));
        org.junit.Assert.assertFalse(MajGarde.abandonner(2));
        assertTrue(MajGarde.abandonner(3));
        assertEquals(0, MajGarde.essaisPour(null, SHA));
        assertEquals(0, MajGarde.essaisPour("", SHA));
        assertEquals(2, MajGarde.essaisPour(SHA + ":2", SHA));
        assertEquals(2, MajGarde.essaisPour(SHA.toUpperCase() + ":2", SHA));
        assertEquals(0, MajGarde.essaisPour("autre:2", SHA)); // nouvelle publication : on repart de zéro
        assertEquals(0, MajGarde.essaisPour(SHA + ":x", SHA));
        assertEquals(0, MajGarde.essaisPour(SHA + ":-4", SHA));
    }

    @Test
    public void pasDInstallationPendantUnAppel() {
        // Libre : on installe tout de suite, sans attendre.
        assertTrue(Updater.attendreLibre(() -> false, 180, 0));
        assertTrue(Updater.attendreLibre(null, 180, 0));
        // L'appel se termine au 3e regard : on installe à ce moment-là.
        final int[] regards = {0};
        assertTrue(Updater.attendreLibre(() -> ++regards[0] < 3, 180, 0));
        assertEquals(3, regards[0]);
        // Toujours occupée (long appel, SOS) : on n'installe pas, la vérification reviendra.
        org.junit.Assert.assertFalse(Updater.attendreLibre(() -> true, 5, 0));
    }

    /** 08/12 : T-003 n'était plus sur le canal test et rien ne le disait. Le canal est toujours nommé et remonté. */
    @Test
    public void canalToujoursNomme() {
        assertEquals("test", MajGarde.canal("test"));
        assertEquals("stable", MajGarde.canal(""));
        assertEquals("stable", MajGarde.canal(null));
        assertEquals("stable", MajGarde.canal("stable"));
        assertEquals("Déjà à jour (version 2.99.132, canal normal).", MajGarde.dejaAJour("2.99.132", ""));
        assertEquals("Déjà à jour (version 2.99.133, canal test).", MajGarde.dejaAJour("2.99.133", "test"));
    }

    @Test
    public void etatRemonteCourtEtSurUneLigne() {
        assertEquals("", MajGarde.etat(null));
        assertEquals("Installation refusée par Android (5) : signature", MajGarde.etat("Installation refusée par Android (5) :\n signature  "));
        StringBuilder longue = new StringBuilder();
        for (int i = 0; i < 400; i++) longue.append('x');
        assertEquals(MajGarde.ETAT_MAX, MajGarde.etat(longue.toString()).length());
    }

    @Test
    public void champsRemontesAuServeur() throws Exception {
        org.json.JSONObject f = Sync.majChamps("", 240, "À jour", 1_800_000_000_000L);
        assertEquals("stable", f.getJSONObject("canal").getString("stringValue"));
        assertEquals("240", f.getJSONObject("code").getString("integerValue"));
        assertEquals("À jour", f.getJSONObject("etat").getString("stringValue"));
        assertTrue(f.getJSONObject("etatLe").getString("timestampValue").startsWith("2027-01-15T"));
        org.json.JSONObject sansEtat = Sync.majChamps("test", 241, null, 0);
        assertEquals("test", sansEtat.getJSONObject("canal").getString("stringValue"));
        assertTrue(!sansEtat.has("etat") && !sansEtat.has("etatLe"));
        org.json.JSONArray m = Sync.sans(new org.json.JSONArray().put("appVersion").put("maj").put("sim"), "maj");
        assertEquals("[\"appVersion\",\"sim\"]", m.toString());
    }

    // ---------- Mises à jour en Wi-Fi (15/12) ----------

    private static final long JOUR = 24 * 3600_000L;

    @Test
    public void versionAttendLeWifiTroisJoursPuisPasseParLaSim() {
        long t0 = 1_800_000_000_000L;
        String a = MajGarde.noterVue(null, 250, t0);
        assertEquals(250, MajGarde.codeAttente(a));
        assertEquals(t0, MajGarde.vueLe(a));
        assertTrue(!MajGarde.simPermise(MajGarde.vueLe(a), t0 + 2 * JOUR));
        assertTrue(MajGarde.simPermise(MajGarde.vueLe(a), t0 + 3 * JOUR));
    }

    @Test
    public void nouvellePublicationNeRepoussePasLesTroisJours() {
        long t0 = 1_800_000_000_000L;
        String a = MajGarde.noterVue(null, 250, t0);
        assertEquals(a, MajGarde.noterVue(a, 250, t0 + JOUR));
        String b = MajGarde.noterVue(a, 251, t0 + 2 * JOUR);
        assertEquals(251, MajGarde.codeAttente(b));
        assertEquals(t0, MajGarde.vueLe(b));
        // Retour en arrière (numéro plus petit) ou réglage abîmé : l'attente repart.
        assertEquals(t0 + JOUR, MajGarde.vueLe(MajGarde.noterVue(b, 249, t0 + JOUR)));
        assertEquals(t0 + JOUR, MajGarde.vueLe(MajGarde.noterVue("n'importe quoi", 250, t0 + JOUR)));
        // Horloge revenue en arrière (date dans le futur) : l'attente repart aussi, jamais bloquée.
        assertEquals(t0, MajGarde.vueLe(MajGarde.noterVue("250:" + (t0 + 9 * JOUR), 250, t0)));
    }

    @Test
    public void reglageIllisibleNePermetPasLaSim() {
        assertEquals(-1, MajGarde.codeAttente(null));
        assertEquals(0, MajGarde.vueLe("250"));
        assertTrue(!MajGarde.simPermise(0, 1_800_000_000_000L));
    }
}
