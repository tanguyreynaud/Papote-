package com.papote.tablette;

import static org.junit.Assert.assertEquals;

import org.junit.Test;

/** Réponse aux SMS d'un proche (17/12) : la tablette ne les lit pas, le proche passe par l'appli. */
public class SmsRecuTest {

    @Test
    public void texteAvecLeNomDeLaFamille() {
        assertEquals("Ici la tablette Papote de Mamie Emma : elle ne lit pas les SMS. Pour lui écrire ou envoyer une photo, passez par l'appli Papote.",
                SmsRecu.texte("Mamie Emma"));
    }

    @Test
    public void texteSansNom() {
        assertEquals("Ici la tablette Papote : elle ne lit pas les SMS. Pour lui écrire ou envoyer une photo, passez par l'appli Papote.",
                SmsRecu.texte("  "));
        assertEquals(SmsRecu.texte(""), SmsRecu.texte(null));
    }

    @Test
    public void auPlusUneReponseParSemaine() {
        assertEquals(7L * 24 * 3600_000L, SmsRecu.UNE_SEMAINE_MS);
    }

    @Test
    public void smsDuCodeDeVerification() {
        assertEquals("Papote : votre code est 482 913. Il confirme votre numéro pour la tablette de Mamie Emma.",
                Sync.texteCodeTel("482913", "Mamie Emma"));
        assertEquals("Papote : votre code est 482 913. Il confirme votre numéro pour la tablette Papote.",
                Sync.texteCodeTel("482913", null));
    }
}
