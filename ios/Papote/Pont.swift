import Foundation

/// Ce que l'appli dit à la page (window.PapoteiOS) et ce que la page peut lui demander
/// (window.webkit.messageHandlers.papote.postMessage({ action })). Côté page : web/js/push.js et web/js/appli-ios.js.
///
/// - jeton  : jeton Firebase de ce téléphone (notifications), vide tant qu'il n'est pas connu ;
/// - notifs : « autorisees », « refusees » ou « a-demander » (réglage des notifications de Papote dans iOS) ;
/// - camera : pareil pour l'appareil photo ET le micro ensemble (page « Configurer votre téléphone »).
///
/// Le pont n'existe que sur les domaines de Papote (WKAppBoundDomains) : une autre page ne le voit pas.
struct EtatPont: Equatable {
    var jeton: String
    var notifs: String
    var camera: String = "a-demander"
    var version: String

    /// Script posé avant tout autre script de la page. navigator.standalone vrai : la page se sait installée
    /// (pas d'encart « Installer Papote », connexion par code à 6 chiffres comme l'appli de l'écran d'accueil).
    var scriptDeDepart: String {
        """
        (function () {
          window.PapoteiOS = \(json);
          try { Object.defineProperty(navigator, 'standalone', { get: function () { return true; }, configurable: true }); } catch (e) {}
        })();
        """
    }

    /// Script qui met la page à jour quand le jeton ou l'autorisation change ; la page écoute « papote-ios ».
    var scriptDeMiseAJour: String {
        """
        (function () {
          var e = \(json);
          window.PapoteiOS = Object.assign(window.PapoteiOS || {}, e);
          window.dispatchEvent(new CustomEvent('papote-ios', { detail: e }));
        })();
        """
    }

    var json: String {
        let dict = ["jeton": jeton, "notifs": notifs, "camera": camera, "version": version]
        guard let data = try? JSONSerialization.data(withJSONObject: dict, options: [.sortedKeys]),
              let texte = String(data: data, encoding: .utf8) else { return "{}" }
        // JSON sûr dans un <script> : « </ » ou les séparateurs de ligne Unicode ne peuvent pas casser le code.
        return texte.replacingOccurrences(of: "</", with: "<\\/")
            .replacingOccurrences(of: "\u{2028}", with: "\\u2028")
            .replacingOccurrences(of: "\u{2029}", with: "\\u2029")
    }
}

/// Demandes de la page à l'appli.
enum DemandePage: Equatable {
    case notifications   // « Recevoir les notifications » : la fenêtre d'iOS, puis le jeton
    case reglages        // « Ouvrir les réglages » : la page de Papote dans Réglages (caméra, micro, notifications)
    case pret            // la page vient de démarrer : l'appli lui redonne l'état à jour
    case camera          // « Autoriser » l'appareil photo et le micro : les fenêtres d'iOS, l'une après l'autre
    case contact(nom: String, tel: String)  // « Enregistrer » le numéro de la tablette : fiche « Nouveau contact »

    init?(message: Any) {
        guard let dict = message as? [String: Any], let action = dict["action"] as? String else { return nil }
        switch action {
        case "notifications": self = .notifications
        case "reglages": self = .reglages
        case "pret": self = .pret
        case "camera": self = .camera
        case "contact":
            // Seulement un portable français (+33 6/7) et un nom d'une ligne : une page ne peut pas faire enregistrer
            // n'importe quoi.
            guard let nom = (dict["nom"] as? String)?.trimmingCharacters(in: .whitespacesAndNewlines),
                  !nom.isEmpty, nom.count <= 60, !nom.contains("\n"),
                  let tel = dict["tel"] as? String,
                  tel.range(of: "^\\+33[67][0-9]{8}$", options: .regularExpression) != nil else { return nil }
            self = .contact(nom: nom, tel: tel)
        default: return nil
        }
    }
}
