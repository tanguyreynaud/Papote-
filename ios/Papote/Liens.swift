import Foundation

/// Adresses que l'appli iPhone ouvre elle-même, et celles qu'elle laisse à Safari. Sans dépendance à UIKit :
/// testé par PapoteTests/LiensTests.swift.
enum Liens {
    /// L'appli des proches : tout le reste de Papote est cette page web, comme sur Android.
    static let accueil = URL(string: "https://app.mapapote.fr/")!

    /// Domaines qui s'ouvrent dans l'appli (même liste que WKAppBoundDomains dans Info.plist). Le second sert à la
    /// connexion par lien de Firebase quand la page n'est pas sur app.mapapote.fr.
    static let domainesAppli: Set<String> = ["app.mapapote.fr", "papote-famille.firebaseapp.com"]

    /// Cette adresse s'ouvre-t-elle dans l'appli ? Seulement en https, seulement sur un domaine de Papote.
    static func dansAppli(_ url: URL) -> Bool {
        guard url.scheme?.lowercased() == "https", let hote = url.host?.lowercased() else { return false }
        return domainesAppli.contains(hote)
    }

    /// Adresses internes de la page (pièces jointes, vidéos en mémoire) : jamais envoyées à Safari.
    static func interne(_ url: URL) -> Bool {
        ["about", "blob", "data"].contains(url.scheme?.lowercased() ?? "")
    }

    /// Lien porté par une notification (champ « lien » envoyé par le serveur, functions/push.js) : un chemin de
    /// app.mapapote.fr comme « /?appel=… ». Tout le reste est ignoré : une notification n'ouvre jamais un autre site.
    static func depuisNotification(_ lien: Any?) -> URL? {
        guard let lien = lien as? String, lien.hasPrefix("/"), !lien.hasPrefix("//"), !lien.contains("\\") else { return nil }
        guard let url = URL(string: lien, relativeTo: accueil)?.absoluteURL, url.host == accueil.host else { return nil }
        return url
    }

    /// Lien touché dans un e-mail (lien universel d'iOS, apple-app-site-association sur app.mapapote.fr).
    static func universel(_ url: URL?) -> URL? {
        guard let url = url, url.scheme?.lowercased() == "https", url.host?.lowercased() == accueil.host else { return nil }
        return url
    }

    /// Fin de l'identité du navigateur : la page croit parler à Safari sur iPhone (mêmes marches à suivre, même
    /// lecture vidéo), et « PapoteiOS » lui dit qu'elle est dans l'appli.
    static func nomPourAgent(versionIOS: String, versionAppli: String) -> String {
        let morceaux = versionIOS.split(separator: ".")
        let majeure = morceaux.first.map(String.init) ?? "17"
        let mineure = morceaux.count > 1 ? String(morceaux[1]) : "0"
        return "Version/\(majeure).\(mineure) Mobile/15E148 Safari/604.1 PapoteiOS/\(versionAppli)"
    }
}
