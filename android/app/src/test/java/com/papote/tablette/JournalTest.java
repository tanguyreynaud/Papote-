package com.papote.tablette;

import static org.junit.Assert.assertEquals;

import org.junit.Test;

/** Journal envoyé par morceaux (Tanguy, 21/11) : seulement les lignes venues après la dernière envoyée. */
public class JournalTest {
    @Test
    public void seulementLesLignesNouvelles() {
        assertEquals("c\nd", Journal.nouvelles("a\nb\nc\nd", "b"));
    }

    @Test
    public void rienDeNeuf() {
        assertEquals("", Journal.nouvelles("a\nb", "b"));
        assertEquals("", Journal.nouvelles("", "b"));
    }

    @Test
    public void premiereFoisOuLigneDisparueToutPart() {
        assertEquals("a\nb", Journal.nouvelles("a\nb", null));
        assertEquals("a\nb", Journal.nouvelles("a\nb", "z"));
    }

    @Test
    public void laDerniereOccurrenceCompte() {
        assertEquals("x", Journal.nouvelles("b\nc\nb\nx", "b"));
    }

    @Test
    public void derniereLigne() {
        assertEquals("c", Journal.derniere("a\nb\nc"));
        assertEquals("a", Journal.derniere("a"));
        assertEquals("", Journal.derniere(""));
    }

    @Test
    public void jamaisUnNumeroEntier() {
        assertEquals("SMS parti vers …5678", Journal.sansNumeros("SMS parti vers 0612345678"));
        assertEquals("tel:…5678, …5678 et …5678", Journal.sansNumeros("tel:+33612345678, 06 12 34 56 78 et 06.12.34.56.78"));
        assertEquals("a …5678\nb …4321", Journal.sansNumeros("a 0033612345678\nb 0487654321"));
    }

    @Test
    public void leResteDuJournalNeChangePas() {
        for (String l : new String[]{"31/12 09:30:05  DIAG appel 1798704005123 réseau de l'appel 13", "Appel du 15",
                "Mise à jour 2.99.154 (261)", "ICCID 8933012345678901234", "Ordre ecran : 96 Ko", "02/01 08:15:10  40 60 80"}) {
            assertEquals(l, Journal.sansNumeros(l));
        }
    }
}
