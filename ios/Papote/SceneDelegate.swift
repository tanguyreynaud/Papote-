import UIKit

/// Une seule fenêtre : la page de Papote. Les liens des e-mails (liens universels) et les notifications touchées
/// y ouvrent la bonne adresse.
final class SceneDelegate: UIResponder, UIWindowSceneDelegate {
    var window: UIWindow?

    func scene(_ scene: UIScene, willConnectTo session: UISceneSession, options connectionOptions: UIScene.ConnectionOptions) {
        guard let windowScene = scene as? UIWindowScene else { return }
        // Lancée par un lien d'e-mail : la page démarre directement dessus.
        let lien = connectionOptions.userActivities.first(where: { $0.activityType == NSUserActivityTypeBrowsingWeb })?.webpageURL
        let depart = Liens.universel(lien) ?? Notifications.shared.aOuvrir ?? Liens.accueil
        Notifications.shared.aOuvrir = nil
        let fenetre = UIWindow(windowScene: windowScene)
        fenetre.rootViewController = PageViewController(depart: depart)
        fenetre.makeKeyAndVisible()
        window = fenetre
    }

    /// Lien d'e-mail touché pendant que Papote tourne déjà.
    func scene(_ scene: UIScene, continue userActivity: NSUserActivity) {
        guard userActivity.activityType == NSUserActivityTypeBrowsingWeb,
              let url = Liens.universel(userActivity.webpageURL) else { return }
        Notifications.shared.ouvrir(url)
    }

    /// Retour dans Papote : les notifications ont pu être autorisées ou coupées dans Réglages entre-temps.
    func sceneWillEnterForeground(_ scene: UIScene) {
        Notifications.shared.relireAutorisation()
    }
}
