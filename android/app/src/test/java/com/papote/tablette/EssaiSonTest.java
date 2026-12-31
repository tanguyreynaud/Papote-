package com.papote.tablette;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertTrue;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import org.junit.Test;

/** Essais du son de l'app famille (« Écouter ») : un seul son à la fois, jamais deux qui se chevauchent. */
public class EssaiSonTest {

    /** Fausse tablette : compte les sons qui jouent, horloge à la main. */
    private static final class Tablette implements EssaiSon.Sortie {
        boolean sonne;
        boolean parle;
        boolean muette;
        final List<String> etats = new ArrayList<>();
        int maxEnMemeTemps;
        final List<String> journal = new ArrayList<>();
        final Map<Runnable, Long> minuteries = new LinkedHashMap<>();
        long maintenant;

        private void verifier() {
            maxEnMemeTemps = Math.max(maxEnMemeTemps, (sonne ? 1 : 0) + (parle ? 1 : 0));
        }
        @Override public void volume(String quoi, int pourcent) { journal.add("volume " + quoi + " " + pourcent); }
        @Override public boolean sonnerie(boolean on) {
            if (on && muette) return false;
            sonne = on; journal.add(on ? "sonne" : "sonnerie coupée"); verifier();
            return true;
        }
        @Override public void parler(String texte, String id) { parle = true; journal.add("dit " + texte); verifier(); }
        @Override public void taire() { if (parle) journal.add("voix coupée"); parle = false; }
        @Override public void plusTard(Runnable r, long ms) { minuteries.put(r, maintenant + ms); }
        @Override public void annuler(Runnable r) { minuteries.remove(r); }

        @Override public void etat(String id, String etat) { etats.add(id + " " + etat); }

        void avancer(long ms) {
            maintenant += ms;
            for (Map.Entry<Runnable, Long> e : new ArrayList<>(minuteries.entrySet())) {
                if (e.getValue() <= maintenant && minuteries.remove(e.getKey()) != null) e.getKey().run();
            }
        }
    }

    @Test
    public void unEssaiCoupeLeSonEnCours() {
        Tablette t = new Tablette();
        EssaiSon e = new EssaiSon(t);
        e.jouer("sonnerie", 70, "", "o");
        t.avancer(1_000);
        e.jouer("voix", 50, "Bonjour Mamie", "o");
        assertEquals("la sonnerie ne continue pas sous la voix", false, t.sonne);
        e.jouer("appel", 80, "Vous m'entendez bien ?", "o");
        e.jouer("sonnerie", 60, "", "o");
        assertEquals(false, t.parle);
        e.jouer("voix", 40, "", "o");
        assertEquals(false, t.sonne);
        assertEquals("jamais deux sons en même temps", 1, t.maxEnMemeTemps);
    }

    @Test
    public void lAncienneFinDeSonnerieNeCoupePasLaNouvelle() {
        Tablette t = new Tablette();
        EssaiSon e = new EssaiSon(t);
        e.jouer("sonnerie", 70, "", "o");
        t.avancer(2_000);
        e.jouer("sonnerie", 90, "", "o");
        t.avancer(4_500); // 6,5 s après le premier essai : sa fin ne compte plus
        assertTrue("la deuxième sonnerie joue encore", t.sonne);
        t.avancer(1_500);
        assertEquals("elle s'arrête 6 s après son début", false, t.sonne);
    }

    @Test
    public void laSonnerieDEssaiSArreteSeule() {
        Tablette t = new Tablette();
        new EssaiSon(t).jouer("sonnerie", 70, "", "o");
        t.avancer(EssaiSon.SONNERIE_MS - 1);
        assertTrue(t.sonne);
        t.avancer(1);
        assertEquals(false, t.sonne);
    }

    @Test
    public void unVraiAppelPendantLEssaiNEstPasCoupe() {
        Tablette t = new Tablette();
        EssaiSon e = new EssaiSon(t);
        e.jouer("sonnerie", 70, "", "o");
        e.appelReel(); // la page fait sonner pour un vrai appel : CallAudio garde la sonnerie qui joue
        t.avancer(10_000);
        assertTrue("la sonnerie du vrai appel continue", t.sonne);
    }

    @Test
    public void volumesEtPhrases() {
        Tablette t = new Tablette();
        EssaiSon e = new EssaiSon(t);
        e.jouer("appel", 5, "  ", "o");
        e.jouer("autre chose", 150, "Bonjour", "o");
        assertEquals(List.of("volume appel 10", "dit " + EssaiSon.PHRASE, "voix coupée", "volume voix 100", "dit Bonjour"), t.journal);
        assertEquals("sonnerie", EssaiSon.quoi("sonnerie"));
        assertEquals("appel", EssaiSon.quoi("appel"));
        assertEquals("voix", EssaiSon.quoi(null));
    }

    /** Voix Google (Tanguy, 11/12) : le fichier du serveur ne sert que s'il dit exactement la phrase demandée. */
    @Test
    public void leFichierDeLaVoixGoogleNeSertQuePourSaPhrase() {
        assertTrue(EssaiSon.memeTexte(EssaiSon.PHRASE, "Bonjour, vous m'entendez bien ?"));
        assertTrue("espaces autour", EssaiSon.memeTexte(" " + EssaiSon.PHRASE + " ", EssaiSon.PHRASE));
        assertEquals("un autre texte : la voix d'Android", false, EssaiSon.memeTexte("Bonjour Mamie", EssaiSon.PHRASE));
        assertEquals("pas de fichier", false, EssaiSon.memeTexte(EssaiSon.PHRASE, null));
        assertEquals(false, EssaiSon.memeTexte(null, EssaiSon.PHRASE));
        assertEquals(false, EssaiSon.memeTexte("", ""));
    }

    /** Sans texte donné par l'app, c'est la phrase que le serveur prépare (functions/voix.js, TEXTE_ESSAI) qui est dite. */
    @Test
    public void sansTexteLaPhraseDuServeurEstDite() {
        Tablette t = new Tablette();
        EssaiSon e = new EssaiSon(t);
        e.jouer("appel", 80, "", "o");
        e.jouer("voix", 80, null, "o");
        assertEquals("dit Bonjour, vous m'entendez bien ?", t.journal.get(t.journal.size() - 1));
        assertEquals(2, java.util.Collections.frequency(t.journal, "dit " + EssaiSon.PHRASE));
    }

    /** Le téléphone suit la tablette (Tanguy, 29/12) : le vrai début, puis la vraie fin. */
    @Test
    public void ditQuandLeSonCommenceEtFinit() {
        Tablette t = new Tablette();
        EssaiSon e = new EssaiSon(t);
        e.jouer("sonnerie", 70, "", "a");
        assertEquals(List.of("a debut"), t.etats);
        t.avancer(EssaiSon.SONNERIE_MS);
        assertEquals(List.of("a debut", "a fin"), t.etats);
        t.etats.clear();
        e.jouer("voix", 70, "", "b");
        assertEquals("la voix se prépare : rien n'est encore dit", List.of(), t.etats);
        e.voixCommence("b");
        e.voixFinie("b", true);
        e.voixFinie("b", true);
        e.jouer("voix", 70, "", "c");
        e.voixFinie("c", false);
        t.muette = true;
        e.jouer("sonnerie", 70, "", "d");
        t.avancer(20_000);
        assertEquals(List.of("b debut", "b fin", "c echec", "d echec"), t.etats);
    }

    /** « Arrêter » sur le téléphone : le son se tait, sans plus rien raconter. */
    @Test
    public void arreterCoupeSeulementSonEssai() {
        Tablette t = new Tablette();
        EssaiSon e = new EssaiSon(t);
        e.jouer("sonnerie", 70, "", "a");
        assertEquals("un autre essai, déjà fini : rien", false, e.arreter("vieux"));
        assertTrue(t.sonne);
        assertTrue(e.arreter("a"));
        assertEquals(false, t.sonne);
        e.jouer("appel", 70, "", "b");
        e.voixCommence("b");
        assertTrue(e.arreter("b"));
        e.voixFinie("b", true); // le moteur de voix dit après coup qu'il s'est tu
        t.avancer(20_000);
        assertEquals(false, t.parle);
        assertEquals(List.of("a debut", "b debut"), t.etats);
    }

    @Test
    public void unAppelOuUnAutreEssaiPrendLaPlace() {
        Tablette t = new Tablette();
        EssaiSon e = new EssaiSon(t);
        e.jouer("sonnerie", 70, "", "a");
        e.jouer("voix", 70, "", "b");
        e.voixCommence("b");
        e.voixFinie("a", true); // en retard : ne compte plus
        assertEquals(false, e.sonne());
        e.appelReel();
        assertEquals("la phrase se tait quand un appel sonne", false, t.parle);
        assertEquals(List.of("a debut", "a remplace", "b debut", "b appel"), t.etats);
        e.appelReel(); // sans essai : rien
        assertEquals(4, t.etats.size());
    }
}
