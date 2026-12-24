import UIKit
import WebKit
import AVFoundation
import Contacts
import ContactsUI
import Network

/// L'appli des proches (https://app.mapapote.fr) dans une vue web, plein écran, comme l'appli Android. Tout le
/// reste (écrans, connexion, envois, appels) vient de la page : une nouveauté du site arrive sans republier l'appli.
///
/// Ce que l'appli ajoute à la page :
/// - les vraies notifications d'iPhone (Notifications.swift, pont window.PapoteiOS) ;
/// - la caméra et le micro demandés par iOS lui-même, avec les textes de Papote (Info.plist) ;
/// - les liens des e-mails qui ouvrent l'appli (SceneDelegate) ;
/// - une taille de texte fixe : la vue web ne grossit pas le texte avec le réglage « Taille du texte » d'iOS
///   (comme la tablette et l'appli Android, setTextZoom(100)), et les textes de l'appli elle-même sont en points fixes ;
/// - les fichiers de la page (fiche contact, zip « Vos données », photo à garder) remis à iOS (Telechargements) ;
/// - un écran calme quand il n'y a pas de réseau au lancement (HorsLigneView), qui se rouvre seul.
final class PageViewController: UIViewController, WKNavigationDelegate, WKUIDelegate, WKScriptMessageHandler,
    CNContactViewControllerDelegate {
    private let depart: URL
    private var page: WKWebView!
    private let horsLigne = HorsLigneView()
    private let reseau = NWPathMonitor()
    private var dernierEchec: URL?
    private var dejaAffichee = false
    private lazy var telechargements = Telechargements(presentateur: self)

    init(depart: URL) {
        self.depart = depart
        super.init(nibName: nil, bundle: nil)
    }

    required init?(coder: NSCoder) { fatalError("pas de storyboard") }

    override func loadView() {
        let config = WKWebViewConfiguration()
        // Seuls les domaines de Papote (WKAppBoundDomains) : service worker (appli sans réseau) et pont permis.
        config.limitsNavigationsToAppBoundDomains = true
        config.allowsInlineMediaPlayback = true
        config.mediaTypesRequiringUserActionForPlayback = []
        config.websiteDataStore = .default()
        config.applicationNameForUserAgent = Liens.nomPourAgent(
            versionIOS: UIDevice.current.systemVersion,
            versionAppli: Notifications.shared.etat.version)

        let contenu = WKUserContentController()
        contenu.addUserScript(WKUserScript(source: Notifications.shared.etat.scriptDeDepart,
                                           injectionTime: .atDocumentStart, forMainFrameOnly: true))
        contenu.add(Pont(self), name: "papote")
        #if DEBUG
        // Essais (CI « Appli iPhone ») : les erreurs de la page et l'écran affiché vont dans le journal de l'appli.
        contenu.addUserScript(WKUserScript(source: Journal.script, injectionTime: .atDocumentStart, forMainFrameOnly: true))
        contenu.add(Journal(), name: "journal")
        #endif
        config.userContentController = contenu

        page = WKWebView(frame: .zero, configuration: config)
        page.navigationDelegate = self
        page.uiDelegate = self
        page.allowsBackForwardNavigationGestures = false  // « Retour » est dans la page, comme partout dans Papote
        page.allowsLinkPreview = false
        page.isOpaque = false
        page.backgroundColor = UIColor(named: "Fond")
        page.scrollView.backgroundColor = UIColor(named: "Fond")
        page.scrollView.contentInsetAdjustmentBehavior = .never  // la page gère les bords (viewport-fit=cover)
        page.scrollView.bounces = false
        #if DEBUG
        if #available(iOS 16.4, *) { page.isInspectable = true }
        #endif

        let racine = UIView()
        racine.backgroundColor = UIColor(named: "Fond")
        page.translatesAutoresizingMaskIntoConstraints = false
        horsLigne.translatesAutoresizingMaskIntoConstraints = false
        racine.addSubview(page)
        racine.addSubview(horsLigne)
        NSLayoutConstraint.activate([
            page.topAnchor.constraint(equalTo: racine.topAnchor),
            page.bottomAnchor.constraint(equalTo: racine.bottomAnchor),
            page.leadingAnchor.constraint(equalTo: racine.leadingAnchor),
            page.trailingAnchor.constraint(equalTo: racine.trailingAnchor),
            horsLigne.topAnchor.constraint(equalTo: racine.topAnchor),
            horsLigne.bottomAnchor.constraint(equalTo: racine.bottomAnchor),
            horsLigne.leadingAnchor.constraint(equalTo: racine.leadingAnchor),
            horsLigne.trailingAnchor.constraint(equalTo: racine.trailingAnchor),
        ])
        horsLigne.alpha = 0
        horsLigne.isHidden = true
        horsLigne.reessayer = { [weak self] in self?.recharger() }
        view = racine
    }

    override func viewDidLoad() {
        super.viewDidLoad()
        let centre = NotificationCenter.default
        centre.addObserver(self, selector: #selector(etatChange), name: .papoteEtatChange, object: nil)
        centre.addObserver(self, selector: #selector(ouvrirDemande(_:)), name: .papoteOuvrir, object: nil)
        // Réseau revenu pendant l'écran « Pas de connexion » : Papote s'ouvre toute seule.
        reseau.pathUpdateHandler = { [weak self] chemin in
            guard chemin.status == .satisfied else { return }
            DispatchQueue.main.async {
                guard let self = self, !self.horsLigne.isHidden else { return }
                self.recharger()
            }
        }
        reseau.start(queue: DispatchQueue(label: "papote.reseau"))
        page.load(URLRequest(url: depart))
    }

    deinit { reseau.cancel() }

    // MARK: Pont avec la page

    @objc private func etatChange() {
        page.evaluateJavaScript(Notifications.shared.etat.scriptDeMiseAJour, completionHandler: nil)
    }

    @objc private func ouvrirDemande(_ note: Notification) {
        guard let url = note.object as? URL, Liens.dansAppli(url) else { return }
        Notifications.shared.aOuvrir = nil
        // Relecture 24/12 (A8) : la page déjà affichée fait elle-même ce que dit la notification, sans se recharger
        // (un rechargement coupait l'appel vidéo ou l'envoi en cours). Elle répond non (connexion par lien, adresse
        // qu'elle ne connaît pas, ancienne page sans papoteOuvrir) : rechargement, comme avant.
        guard dejaAffichee, let texte = Liens.texteJS(url.absoluteString) else { page.load(URLRequest(url: url)); return }
        page.evaluateJavaScript("typeof window.papoteOuvrir === 'function' && window.papoteOuvrir(\(texte)) === true") { [weak self] r, _ in
            if (r as? Bool) != true { self?.page.load(URLRequest(url: url)) }
        }
    }

    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        // Seulement la page de Papote elle-même (pas un cadre intégré).
        guard message.frameInfo.isMainFrame, Liens.domainesAppli.contains(message.frameInfo.securityOrigin.host),
              let demande = DemandePage(message: message.body) else { return }
        switch demande {
        case .notifications: Notifications.shared.demander()
        case .reglages:
            if let url = URL(string: UIApplication.openSettingsURLString) { UIApplication.shared.open(url) }
        case .pret: etatChange()
        case .camera:
            Autorisations.demander([.video, .audio]) { [weak self] _ in self?.etatChange() }
        case let .contact(nom, tel):
            let c = CNMutableContact()
            c.givenName = nom
            c.phoneNumbers = [CNLabeledValue(label: CNLabelPhoneNumberMobile, value: CNPhoneNumber(stringValue: tel))]
            c.note = "Tablette Papote"
            let fiche = CNContactViewController(forNewContact: c)
            fiche.delegate = self
            present(UINavigationController(rootViewController: fiche), animated: true)
        }
    }

    /// « Enregistrer » (contact non nil) ou « Annuler » : la page le sait (évènement « papote-contact »).
    func contactViewController(_ viewController: CNContactViewController, didCompleteWith contact: CNContact?) {
        viewController.dismiss(animated: true)
        let ok = contact != nil ? "true" : "false"
        page.evaluateJavaScript("window.dispatchEvent(new CustomEvent('papote-contact',{detail:{ok:\(ok)}}))",
                                completionHandler: nil)
    }

    // MARK: Navigation

    func webView(_ webView: WKWebView, decidePolicyFor navigationAction: WKNavigationAction,
                 decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        guard let url = navigationAction.request.url else { decisionHandler(.cancel); return }
        // Lien avec « download » (zip « Vos données », photo à garder) : téléchargé puis remis à iOS (Telechargements).
        if navigationAction.shouldPerformDownload { decisionHandler(.download); return }
        if Liens.dansAppli(url) || Liens.interne(url) { decisionHandler(.allow); return }
        // Cadre intégré à la page (contrôle anti-robots de Firebase, reCAPTCHA de google.com) : il reste dans la page.
        if let cadre = navigationAction.targetFrame, !cadre.isMainFrame, url.scheme?.lowercased() == "https" {
            decisionHandler(.allow)
            return
        }
        // Paiement (Stripe) : fenêtre posée sur l'appli, qui rend la main au retour (A7, relecture 24/12).
        if Liens.paiement(url), navigationAction.targetFrame?.isMainFrame != false {
            decisionHandler(.cancel)
            ouvrirPaiement(url)
            return
        }
        // Tout le reste (site vitrine, mailto:, tel:, sms:) s'ouvre hors de l'appli, une fois touché.
        decisionHandler(.cancel)
        if navigationAction.navigationType == .linkActivated || navigationAction.targetFrame?.isMainFrame != false {
            UIApplication.shared.open(url)
        }
    }

    /// Réponse que la vue web ne sait pas afficher, ou fiche contact (« Enregistrer dans mes contacts » ouvre une
    /// vCard) : téléchargée puis remise à iOS au lieu d'une page blanche.
    func webView(_ webView: WKWebView, decidePolicyFor navigationResponse: WKNavigationResponse,
                 decisionHandler: @escaping (WKNavigationResponsePolicy) -> Void) {
        let type = navigationResponse.response.mimeType
        if navigationResponse.isForMainFrame && (Liens.aTelecharger(type: type) || !navigationResponse.canShowMIMEType) {
            decisionHandler(.download)
        } else {
            decisionHandler(.allow)
        }
    }

    func webView(_ webView: WKWebView, navigationAction: WKNavigationAction, didBecome download: WKDownload) {
        telechargements.suivre(download)
    }

    func webView(_ webView: WKWebView, navigationResponse: WKNavigationResponse, didBecome download: WKDownload) {
        telechargements.suivre(download)
    }

    /// target="_blank" ou window.open : une adresse de Papote reste dans l'appli, le reste part dans Safari.
    func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration,
                 for navigationAction: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        if let url = navigationAction.request.url {
            if Liens.dansAppli(url) { webView.load(URLRequest(url: url)) } else if Liens.paiement(url) { ouvrirPaiement(url) } else if !Liens.interne(url) { UIApplication.shared.open(url) }
        }
        return nil
    }

    /// La page de paiement, par-dessus l'appli ; au retour de Stripe, l'appli ouvre l'adresse de retour (« Merci »).
    private func ouvrirPaiement(_ url: URL) {
        guard presentedViewController == nil else { return }
        let paiement = PaiementViewController(url: url) { [weak self] retour in
            guard let self = self, let retour = retour else { return }
            self.page.load(URLRequest(url: retour))
        }
        let fenetre = UINavigationController(rootViewController: paiement)
        fenetre.modalPresentationStyle = .fullScreen
        present(fenetre, animated: true)
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        dejaAffichee = true
        cacherHorsLigne()
        #if DEBUG
        DispatchQueue.main.asyncAfter(deadline: .now() + 8) {
            webView.evaluateJavaScript(Journal.ecran) { r, _ in NSLog("[Papote page] écran : %@", String(describing: r ?? "?")) }
        }
        #endif
    }

    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        echec(error)
    }

    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
        echec(error)
    }

    /// Vue web arrêtée par iOS (mémoire) : on la relance au lieu de laisser un écran blanc.
    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        webView.reload()
    }

    private func echec(_ error: Error) {
        let e = error as NSError
        // Chargement remplacé par un autre (lien touché, redirection) : pas une panne.
        if e.domain == NSURLErrorDomain && e.code == NSURLErrorCancelled { return }
        if e.domain == "WebKitErrorDomain" && e.code == 102 { return }
        // Une page déjà affichée reste à l'écran (la page sait dire elle-même qu'il n'y a plus de réseau) ;
        // seul un lancement sans réseau, avant toute page, montre l'écran calme.
        if !dejaAffichee {
            dernierEchec = (e.userInfo[NSURLErrorFailingURLErrorKey] as? URL) ?? depart
            montrerHorsLigne()
        }
    }

    private func recharger() {
        let cible = dernierEchec ?? page.url ?? depart
        page.load(URLRequest(url: Liens.dansAppli(cible) ? cible : depart))
    }

    private func montrerHorsLigne() {
        guard horsLigne.isHidden else { return }
        horsLigne.isHidden = false
        UIView.animate(withDuration: 0.25) { self.horsLigne.alpha = 1 }
    }

    private func cacherHorsLigne() {
        dernierEchec = nil
        guard !horsLigne.isHidden else { return }
        UIView.animate(withDuration: 0.25, animations: { self.horsLigne.alpha = 0 }) { _ in self.horsLigne.isHidden = true }
    }

    // MARK: Caméra et micro

    /// La page demande la caméra ou le micro (appel, vidéo, message vocal) : iOS pose la question avec le texte de
    /// Papote, une seule fois ; ensuite la page reçoit oui ou non sans deuxième fenêtre de WebKit. Si c'est non, la
    /// page montre sa fenêtre « non autorisé » avec le chemin dans Réglages (web/js/autorisations.js).
    @available(iOS 15.0, *)
    func webView(_ webView: WKWebView, requestMediaCapturePermissionFor origin: WKSecurityOrigin,
                 initiatedByFrame frame: WKFrameInfo, type: WKMediaCaptureType,
                 decisionHandler: @escaping (WKPermissionDecision) -> Void) {
        guard Liens.domainesAppli.contains(origin.host) else { decisionHandler(.deny); return }
        let medias: [AVMediaType]
        switch type {
        case .camera: medias = [.video]
        case .microphone: medias = [.audio]
        default: medias = [.audio, .video]
        }
        Autorisations.demander(medias) { ok in decisionHandler(ok ? .grant : .deny) }
    }

    // MARK: Fenêtres JavaScript (secours : la page utilise ses propres fenêtres)

    func webView(_ webView: WKWebView, runJavaScriptAlertPanelWithMessage message: String,
                 initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping () -> Void) {
        let a = UIAlertController(title: nil, message: message, preferredStyle: .alert)
        a.addAction(UIAlertAction(title: "OK", style: .default) { _ in completionHandler() })
        present(a, animated: true)
    }

    func webView(_ webView: WKWebView, runJavaScriptConfirmPanelWithMessage message: String,
                 initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping (Bool) -> Void) {
        let a = UIAlertController(title: nil, message: message, preferredStyle: .alert)
        a.addAction(UIAlertAction(title: "Annuler", style: .cancel) { _ in completionHandler(false) })
        a.addAction(UIAlertAction(title: "OK", style: .default) { _ in completionHandler(true) })
        present(a, animated: true)
    }
}

/// Le gestionnaire de messages garde une référence forte : ce petit intermédiaire évite que la page ne soit
/// jamais libérée.
private final class Pont: NSObject, WKScriptMessageHandler {
    weak var cible: WKScriptMessageHandler?
    init(_ cible: WKScriptMessageHandler) { self.cible = cible }
    func userContentController(_ c: WKUserContentController, didReceive message: WKScriptMessage) {
        cible?.userContentController(c, didReceive: message)
    }
}

/// Autorisations caméra et micro d'iOS, demandées dans l'ordre, une à une.
enum Autorisations {
    /// « autorisees » si tout est permis, « refusees » si iOS ne demandera plus (réglages), sinon « a-demander ».
    static func etat(_ medias: [AVMediaType]) -> String {
        let statuts = medias.map { AVCaptureDevice.authorizationStatus(for: $0) }
        if statuts.allSatisfy({ $0 == .authorized }) { return "autorisees" }
        if statuts.contains(where: { $0 == .denied || $0 == .restricted }) { return "refusees" }
        return "a-demander"
    }

    static func demander(_ medias: [AVMediaType], fin: @escaping (Bool) -> Void) {
        guard let premier = medias.first else { fin(true); return }
        let reste = Array(medias.dropFirst())
        switch AVCaptureDevice.authorizationStatus(for: premier) {
        case .authorized:
            demander(reste, fin: fin)
        case .notDetermined:
            AVCaptureDevice.requestAccess(for: premier) { ok in
                DispatchQueue.main.async { ok ? demander(reste, fin: fin) : fin(false) }
            }
        default:
            fin(false)
        }
    }
}

#if DEBUG
/// Journal des essais : erreurs JavaScript de la page et écran visible, écrits dans le journal d'iOS.
private final class Journal: NSObject, WKScriptMessageHandler {
    static let script = """
    (function () {
      var envoyer = function (t) { try { window.webkit.messageHandlers.journal.postMessage(String(t).slice(0, 500)); } catch (e) {} };
      window.addEventListener('error', function (e) { envoyer('erreur : ' + e.message + ' (' + e.filename + ':' + e.lineno + ')'); });
      window.addEventListener('unhandledrejection', function (e) { envoyer('promesse : ' + (e.reason && (e.reason.message || e.reason))); });
      var ce = console.error; console.error = function () { envoyer('console : ' + Array.prototype.join.call(arguments, ' ')); ce.apply(console, arguments); };
      var cw = console.warn; console.warn = function () { envoyer('avertissement : ' + Array.prototype.join.call(arguments, ' ')); cw.apply(console, arguments); };
    })();
    """
    static let ecran = """
    (function () {
      var v = Array.prototype.filter.call(document.querySelectorAll('[id^=view-]'), function (e) { return !e.hidden && e.offsetParent !== null; }).map(function (e) { return e.id; });
      return JSON.stringify({ vues: v, google: !!(document.getElementById('btn-google') && document.getElementById('btn-google').offsetParent), standalone: navigator.standalone === true, pont: !!window.PapoteiOS, sw: !!(navigator.serviceWorker && navigator.serviceWorker.controller), ua: navigator.userAgent });
    })();
    """
    func userContentController(_ c: WKUserContentController, didReceive message: WKScriptMessage) {
        NSLog("[Papote page] %@", String(describing: message.body))
    }
}
#endif
