import XCTest
@testable import Papote

/// Adresses ouvertes par l'appli iPhone et pont avec la page (Liens.swift, Pont.swift).
final class LiensTests: XCTestCase {
    func testSeulsLesDomainesDePapoteSOuvrentDansLAppli() {
        XCTAssertTrue(Liens.dansAppli(URL(string: "https://app.mapapote.fr/?appel=c1")!))
        XCTAssertTrue(Liens.dansAppli(URL(string: "https://papote-famille.firebaseapp.com/__/auth/action?mode=signIn")!))
        XCTAssertFalse(Liens.dansAppli(URL(string: "http://app.mapapote.fr/")!))
        XCTAssertFalse(Liens.dansAppli(URL(string: "https://mapapote.fr/")!))
        XCTAssertFalse(Liens.dansAppli(URL(string: "https://app.mapapote.fr.pirate.com/")!))
        XCTAssertFalse(Liens.dansAppli(URL(string: "mailto:contact@mapapote.fr")!))
    }

    func testUneNotificationNOuvreQueDesPagesDePapote() {
        XCTAssertEqual(Liens.depuisNotification("/?rappeler=1&sos=1")?.absoluteString, "https://app.mapapote.fr/?rappeler=1&sos=1")
        XCTAssertNil(Liens.depuisNotification("//pirate.com/x"))
        XCTAssertNil(Liens.depuisNotification("https://pirate.com/"))
        XCTAssertNil(Liens.depuisNotification("javascript:alert(1)"))
        XCTAssertNil(Liens.depuisNotification("/\\pirate.com"))
        XCTAssertNil(Liens.depuisNotification(nil))
        XCTAssertNil(Liens.depuisNotification(42))
    }

    func testLienDEMail() {
        let lien = URL(string: "https://app.mapapote.fr/__/auth/action?mode=signIn&oobCode=x")!
        XCTAssertEqual(Liens.universel(lien), lien)
        XCTAssertNil(Liens.universel(URL(string: "https://mapapote.fr/cgv.html")!))
        XCTAssertNil(Liens.universel(nil))
    }

    func testIdentiteDuNavigateur() {
        XCTAssertEqual(Liens.nomPourAgent(versionIOS: "17.4.1", versionAppli: "1.0"), "Version/17.4 Mobile/15E148 Safari/604.1 PapoteiOS/1.0")
        XCTAssertEqual(Liens.nomPourAgent(versionIOS: "18", versionAppli: "1.2"), "Version/18.0 Mobile/15E148 Safari/604.1 PapoteiOS/1.2")
    }

    func testPontSansInjectionPossible() {
        let e = EtatPont(jeton: "</script><script>alert(1)</script>\u{2028}", notifs: "autorisees", version: "1.0")
        XCTAssertFalse(e.scriptDeDepart.contains("</script>"))
        XCTAssertFalse(e.scriptDeDepart.contains("\u{2028}"))
        XCTAssertTrue(e.scriptDeDepart.contains("navigator, 'standalone'"))
        XCTAssertTrue(e.scriptDeMiseAJour.contains("papote-ios"))
    }

    func testDemandesDeLaPage() {
        XCTAssertEqual(DemandePage(message: ["action": "notifications"]), .notifications)
        XCTAssertEqual(DemandePage(message: ["action": "reglages"]), .reglages)
        XCTAssertEqual(DemandePage(message: ["action": "camera"]), .camera)
        XCTAssertEqual(DemandePage(message: ["action": "contact", "nom": "Mamie Emma (Papote)", "tel": "+33612345678"]),
                       .contact(nom: "Mamie Emma (Papote)", tel: "+33612345678"))
        XCTAssertNil(DemandePage(message: ["action": "contact", "nom": "Mamie", "tel": "+33112345678"]))
        XCTAssertNil(DemandePage(message: ["action": "effacer"]))
        XCTAssertNil(DemandePage(message: "notifications"))
    }

    func testPaiementDansLAppli() {
        XCTAssertTrue(Liens.paiement(URL(string: "https://checkout.stripe.com/c/pay/cs_test_123")!))
        XCTAssertTrue(Liens.paiement(URL(string: "https://billing.stripe.com/p/session/abc")!))
        XCTAssertFalse(Liens.paiement(URL(string: "http://checkout.stripe.com/")!))
        XCTAssertFalse(Liens.paiement(URL(string: "https://faux-stripe.com/")!))
        XCTAssertFalse(Liens.paiement(URL(string: "https://stripe.com.exemple.fr/")!))
        XCTAssertFalse(Liens.paiement(URL(string: "https://app.mapapote.fr/?abonnement=ok")!))
    }

    func testAdressePasseeALaPage() {
        let t = Liens.texteJS("https://app.mapapote.fr/?famille=a&voir=agenda")!
        XCTAssertTrue(t.hasPrefix("\"") && t.hasSuffix("\"") && t.contains("famille=a&voir=agenda"))
        // Une adresse piégée reste une seule chaîne : relue comme JSON, on retrouve exactement le texte de départ.
        let piege = "x\"); alert(1); (\"\u{2028}"
        let relu = try? JSONSerialization.jsonObject(with: Data("[\(Liens.texteJS(piege)!)]".utf8)) as? [String]
        XCTAssertEqual(relu, [piege])
    }

    func testFichiersRemisAIOS() {
        XCTAssertTrue(Liens.aTelecharger(type: "text/vcard"))
        XCTAssertTrue(Liens.aTelecharger(type: "application/zip"))
        XCTAssertFalse(Liens.aTelecharger(type: "text/html"))
        XCTAssertFalse(Liens.aTelecharger(type: nil))
        XCTAssertEqual(Liens.nomDeFichier("3f2a-11", type: "text/vcard"), "3f2a-11.vcf")
        XCTAssertEqual(Liens.nomDeFichier("Mamie.vcf", type: "text/vcard"), "Mamie.vcf")
        XCTAssertEqual(Liens.nomDeFichier("Papote - Famille.zip", type: "application/zip"), "Papote - Famille.zip")
        XCTAssertFalse(Liens.nomDeFichier("../../etc", type: nil).contains("/"))
        XCTAssertEqual(Liens.nomDeFichier("", type: nil), "Papote")
    }
}
