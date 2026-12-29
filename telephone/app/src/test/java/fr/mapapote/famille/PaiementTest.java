package fr.mapapote.famille;

import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

/** Les pages de paiement ouvertes dans la fenêtre de l'appli (relecture 24/12, A7). */
public class PaiementTest {
    @Test
    public void stripeSeulementEnHttps() {
        assertTrue(Paiement.estPaiement("https", "checkout.stripe.com"));
        assertTrue(Paiement.estPaiement("https", "billing.stripe.com"));
        assertTrue(Paiement.estPaiement("https", "Checkout.Stripe.com"));
        assertFalse(Paiement.estPaiement("http", "checkout.stripe.com"));
        assertFalse(Paiement.estPaiement("https", "faux-stripe.com"));
        assertFalse(Paiement.estPaiement("https", "stripe.com.exemple.fr"));
        assertFalse(Paiement.estPaiement("https", "app.mapapote.fr"));
        assertFalse(Paiement.estPaiement("https", null));
    }
}
