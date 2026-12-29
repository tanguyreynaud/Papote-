import Foundation
import UIKit
import UserNotifications
import FirebaseCore
import FirebaseMessaging

extension Notification.Name {
    /// L'état du pont a changé (jeton ou autorisation) : la page doit le savoir.
    static let papoteEtatChange = Notification.Name("papoteEtatChange")
    /// Une adresse de Papote est à ouvrir dans la page (notification touchée, lien d'un e-mail).
    static let papoteOuvrir = Notification.Name("papoteOuvrir")
}

/// Notifications de Papote : autorisation d'iOS, jeton Firebase (le serveur l'utilise pour faire sonner ce
/// téléphone, champ « ios » de la fiche, functions/push.js) et ouverture de la bonne page au toucher.
final class Notifications: NSObject, UNUserNotificationCenterDelegate, MessagingDelegate {
    static let shared = Notifications()

    private let defaults = UserDefaults.standard
    private(set) var firebasePret = false
    /// Adresse à ouvrir dès que la page existe (notification touchée pendant le lancement).
    var aOuvrir: URL?

    private(set) var jeton: String {
        get { defaults.string(forKey: "papote.jeton") ?? "" }
        set { defaults.set(newValue, forKey: "papote.jeton") }
    }
    private(set) var notifs: String {
        get { defaults.string(forKey: "papote.notifs") ?? "a-demander" }
        set { defaults.set(newValue, forKey: "papote.notifs") }
    }

    var etat: EtatPont {
        let version = Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? "1.0"
        return EtatPont(jeton: jeton, notifs: notifs, camera: Autorisations.etat([.video, .audio]), version: version)
    }

    func demarrer(_ application: UIApplication) {
        UNUserNotificationCenter.current().delegate = self
        // Sans GoogleService-Info.plist (CI, essais), l'appli marche, mais sans notifications.
        if Bundle.main.path(forResource: "GoogleService-Info", ofType: "plist") != nil {
            FirebaseApp.configure()
            Messaging.messaging().delegate = self
            firebasePret = true
        }
        relireAutorisation { autorisees in
            if autorisees { application.registerForRemoteNotifications() }
        }
    }

    /// Relit le réglage d'iOS (il a pu changer dans Réglages pendant que Papote était fermée).
    func relireAutorisation(_ fin: ((Bool) -> Void)? = nil) {
        UNUserNotificationCenter.current().getNotificationSettings { reglages in
            let valeur: String
            switch reglages.authorizationStatus {
            case .authorized, .provisional, .ephemeral: valeur = "autorisees"
            case .denied: valeur = "refusees"
            default: valeur = "a-demander"
            }
            DispatchQueue.main.async {
                self.mettreAJour(notifs: valeur)
                fin?(valeur == "autorisees")
            }
        }
    }

    /// Toucher « Recevoir les notifications » dans la page : la fenêtre d'iOS (une seule fois dans la vie de
    /// l'appli ; ensuite iOS ne la remontre plus, la page propose alors d'ouvrir les réglages).
    func demander() {
        UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound, .badge]) { ok, _ in
            DispatchQueue.main.async {
                if ok { UIApplication.shared.registerForRemoteNotifications() }
                self.relireAutorisation()
            }
        }
    }

    private func mettreAJour(jeton nouveauJeton: String? = nil, notifs nouvelles: String? = nil) {
        let avant = etat
        if let j = nouveauJeton { jeton = j }
        if let n = nouvelles { notifs = n }
        if etat != avant { NotificationCenter.default.post(name: .papoteEtatChange, object: nil) }
    }

    // MARK: MessagingDelegate

    func messaging(_ messaging: Messaging, didReceiveRegistrationToken fcmToken: String?) {
        DispatchQueue.main.async { self.mettreAJour(jeton: fcmToken ?? "") }
    }

    // MARK: UNUserNotificationCenterDelegate

    /// Papote ouverte : la page montre déjà l'appel qui arrive (avec sa sonnerie) ; les autres notifications
    /// s'affichent comme d'habitude.
    func userNotificationCenter(_ center: UNUserNotificationCenter, willPresent notification: UNNotification,
                                withCompletionHandler completionHandler: @escaping (UNNotificationPresentationOptions) -> Void) {
        let type = notification.request.content.userInfo["type"] as? String
        if type == "appel" && UIApplication.shared.applicationState == .active {
            completionHandler([])
        } else {
            completionHandler([.banner, .list, .sound])
        }
    }

    /// Notification touchée : la page qu'elle annonce (rappeler, SOS, envoyer une photo…).
    func userNotificationCenter(_ center: UNUserNotificationCenter, didReceive response: UNNotificationResponse,
                                withCompletionHandler completionHandler: @escaping () -> Void) {
        if let url = Liens.depuisNotification(response.notification.request.content.userInfo["lien"]) {
            ouvrir(url)
        }
        completionHandler()
    }

    /// Message discret « fin » (un autre proche a décroché, functions/appels.js) : la notification « X vous
    /// appelle » de cet appel disparaît. Même identifiant que son apns-collapse-id (« appel-<cid> ») ; recherche par
    /// le contenu en secours.
    func appelTermine(_ infos: [AnyHashable: Any], fin: @escaping () -> Void) {
        guard infos["type"] as? String == "fin", let cid = infos["cid"] as? String, !cid.isEmpty else { fin(); return }
        let centre = UNUserNotificationCenter.current()
        centre.removeDeliveredNotifications(withIdentifiers: ["appel-\(cid)"])
        centre.getDeliveredNotifications { livrees in
            let ids = livrees.filter {
                let i = $0.request.content.userInfo
                return i["type"] as? String == "appel" && i["cid"] as? String == cid
            }.map { $0.request.identifier }
            if !ids.isEmpty { centre.removeDeliveredNotifications(withIdentifiers: ids) }
            fin()
        }
    }

    func ouvrir(_ url: URL) {
        aOuvrir = url
        NotificationCenter.default.post(name: .papoteOuvrir, object: url)
    }
}

@main
final class AppDelegate: UIResponder, UIApplicationDelegate {
    func application(_ application: UIApplication,
                     didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]?) -> Bool {
        Notifications.shared.demarrer(application)
        return true
    }

    func application(_ application: UIApplication, didRegisterForRemoteNotificationsWithDeviceToken deviceToken: Data) {
        // Firebase reçoit le jeton d'Apple tout seul (FirebaseAppDelegateProxyEnabled) ; écrit aussi ici, sans risque.
        if Notifications.shared.firebasePret { Messaging.messaging().apnsToken = deviceToken }
    }

    func application(_ application: UIApplication, didReceiveRemoteNotification userInfo: [AnyHashable: Any],
                     fetchCompletionHandler completionHandler: @escaping (UIBackgroundFetchResult) -> Void) {
        Notifications.shared.appelTermine(userInfo) { completionHandler(.noData) }
    }

    func application(_ application: UIApplication, didFailToRegisterForRemoteNotificationsWithError error: Error) {
        // Simulateur, pas de réseau : rien à montrer, la page dira « pas encore reçu » tant qu'il n'y a pas de jeton.
    }

    func application(_ application: UIApplication, configurationForConnecting connectingSceneSession: UISceneSession,
                     options: UIScene.ConnectionOptions) -> UISceneConfiguration {
        UISceneConfiguration(name: "Default", sessionRole: connectingSceneSession.role)
    }
}
