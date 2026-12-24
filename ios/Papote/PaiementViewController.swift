import UIKit
import WebKit

/// Paiement Stripe dans une fenêtre posée sur l'appli (relecture 24/12, A7). Avant, il partait dans Safari, qui
/// ne connaît pas le compte : le retour de Stripe (app.mapapote.fr/?abonnement=ok…) tombait sur l'écran de
/// connexion. Ici, dès que Stripe renvoie vers une adresse de Papote, la fenêtre se ferme et l'appli ouvre cette
/// adresse, connectée. « Fermer » abandonne sans rien changer.
final class PaiementViewController: UIViewController, WKNavigationDelegate, WKUIDelegate {
    private let depart: URL
    private let retour: (URL?) -> Void
    private var fini = false
    private lazy var page: WKWebView = {
        let config = WKWebViewConfiguration()
        // Pas limitée aux domaines de l'appli : Stripe et la banque (3-D Secure) doivent pouvoir s'afficher.
        if #available(iOS 14.0, *) { config.limitsNavigationsToAppBoundDomains = false }
        let vue = WKWebView(frame: .zero, configuration: config)
        vue.navigationDelegate = self
        vue.uiDelegate = self
        return vue
    }()

    init(url: URL, retour: @escaping (URL?) -> Void) {
        depart = url
        self.retour = retour
        super.init(nibName: nil, bundle: nil)
    }

    required init?(coder: NSCoder) { nil }

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = .systemBackground
        title = "Paiement"
        navigationItem.leftBarButtonItem = UIBarButtonItem(title: "Fermer", style: .plain, target: self,
                                                           action: #selector(fermer))
        page.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(page)
        NSLayoutConstraint.activate([
            page.topAnchor.constraint(equalTo: view.safeAreaLayoutGuide.topAnchor),
            page.bottomAnchor.constraint(equalTo: view.bottomAnchor),
            page.leadingAnchor.constraint(equalTo: view.leadingAnchor),
            page.trailingAnchor.constraint(equalTo: view.trailingAnchor),
        ])
        page.load(URLRequest(url: depart))
    }

    @objc private func fermer() { terminer(nil) }

    private func terminer(_ url: URL?) {
        guard !fini else { return }
        fini = true
        page.stopLoading()
        dismiss(animated: true) { [retour] in retour(url) }
    }

    func webView(_ webView: WKWebView, decidePolicyFor navigationAction: WKNavigationAction,
                 decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        guard let url = navigationAction.request.url else { decisionHandler(.cancel); return }
        // Retour de Stripe vers Papote : la fenêtre se ferme, l'appli ouvre cette adresse.
        if Liens.dansAppli(url), navigationAction.targetFrame?.isMainFrame != false {
            decisionHandler(.cancel)
            terminer(url)
            return
        }
        let schema = url.scheme?.lowercased() ?? ""
        if ["https", "about", "blob", "data"].contains(schema) { decisionHandler(.allow); return }
        // Appli de la banque (validation du paiement), mailto:, tel: : laissés à iOS.
        decisionHandler(.cancel)
        UIApplication.shared.open(url)
    }

    /// target="_blank" (conditions de Stripe, banque) : ouvert dans la même fenêtre.
    func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration,
                 for navigationAction: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        if let url = navigationAction.request.url { webView.load(URLRequest(url: url)) }
        return nil
    }
}
