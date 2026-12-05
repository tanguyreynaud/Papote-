import UIKit
import WebKit
import Contacts
import ContactsUI

/// Une vue web ne range aucun fichier : ce que la page télécharge est remis à iOS.
/// - fiche contact (.vcf, « Enregistrer dans mes contacts ») : la fiche Apple « Nouveau contact », comme dans Safari ;
/// - tout le reste (zip « Vos données », photo ou vidéo à garder) : la feuille de partage d'iOS (« Enregistrer
///   l'image », « Enregistrer dans Fichiers », AirDrop…). Le fichier temporaire est effacé ensuite.
final class Telechargements: NSObject, WKDownloadDelegate, CNContactViewControllerDelegate {
    private weak var presentateur: UIViewController?
    private var fichiers: [ObjectIdentifier: URL] = [:]

    init(presentateur: UIViewController) {
        self.presentateur = presentateur
    }

    func suivre(_ download: WKDownload) {
        download.delegate = self
    }

    func download(_ download: WKDownload, decideDestinationUsing response: URLResponse, suggestedFilename: String,
                  completionHandler: @escaping (URL?) -> Void) {
        let dossier = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString, isDirectory: true)
        do {
            try FileManager.default.createDirectory(at: dossier, withIntermediateDirectories: true)
        } catch {
            completionHandler(nil)
            return
        }
        let cible = dossier.appendingPathComponent(Liens.nomDeFichier(suggestedFilename, type: response.mimeType))
        fichiers[ObjectIdentifier(download)] = cible
        completionHandler(cible)
    }

    func downloadDidFinish(_ download: WKDownload) {
        guard let fichier = fichiers.removeValue(forKey: ObjectIdentifier(download)) else { return }
        DispatchQueue.main.async { self.remettre(fichier) }
    }

    func download(_ download: WKDownload, didFailWithError error: Error, resumeData: Data?) {
        if let fichier = fichiers.removeValue(forKey: ObjectIdentifier(download)) { effacer(fichier) }
        DispatchQueue.main.async {
            let a = UIAlertController(title: nil, message: "Le fichier n'a pas pu être préparé. Réessayez dans un instant.",
                                      preferredStyle: .alert)
            a.addAction(UIAlertAction(title: "OK", style: .default))
            self.presentateur?.present(a, animated: true)
        }
    }

    private func remettre(_ fichier: URL) {
        guard let presentateur = presentateur else { effacer(fichier); return }
        if fichier.pathExtension.lowercased() == "vcf",
           let donnees = try? Data(contentsOf: fichier),
           let contact = (try? CNContactVCardSerialization.contacts(with: donnees))?.first {
            effacer(fichier)
            let fiche = CNContactViewController(forNewContact: contact)
            fiche.delegate = self
            presentateur.present(UINavigationController(rootViewController: fiche), animated: true)
            return
        }
        let partage = UIActivityViewController(activityItems: [fichier], applicationActivities: nil)
        partage.popoverPresentationController?.sourceView = presentateur.view
        partage.popoverPresentationController?.sourceRect = CGRect(x: presentateur.view.bounds.midX,
                                                                   y: presentateur.view.bounds.midY, width: 0, height: 0)
        partage.completionWithItemsHandler = { [weak self] _, _, _, _ in self?.effacer(fichier) }
        presentateur.present(partage, animated: true)
    }

    func contactViewController(_ viewController: CNContactViewController, didCompleteWith contact: CNContact?) {
        viewController.dismiss(animated: true)
    }

    private func effacer(_ fichier: URL) {
        try? FileManager.default.removeItem(at: fichier.deletingLastPathComponent())
    }
}
