import UIKit

/// Lancement sans réseau (et rien encore en mémoire) : un écran calme aux couleurs de Papote, une ligne en gras
/// puis le texte, et « Réessayer ». Papote se rouvre seule quand le réseau revient (PageViewController).
/// Tailles de texte en points fixes : le réglage « Taille du texte » d'iOS ne déforme pas l'écran.
final class HorsLigneView: UIView {
    var reessayer: (() -> Void)?
    private let bouton = UIButton(type: .system)

    override init(frame: CGRect) {
        super.init(frame: frame)
        backgroundColor = UIColor(named: "Fond")

        let titre = UILabel()
        titre.text = "Pas de connexion pour l'instant"
        titre.font = .systemFont(ofSize: 20, weight: .bold)
        titre.textColor = .label
        titre.textAlignment = .center
        titre.numberOfLines = 0
        titre.adjustsFontForContentSizeCategory = false

        let texte = UILabel()
        texte.text = "Papote s'ouvrira toute seule dès que le réseau revient."
        texte.font = .systemFont(ofSize: 17)
        texte.textColor = .label
        texte.textAlignment = .center
        texte.numberOfLines = 0
        texte.adjustsFontForContentSizeCategory = false

        bouton.setTitle("Réessayer", for: .normal)
        bouton.titleLabel?.font = .systemFont(ofSize: 17, weight: .semibold)
        bouton.setTitleColor(.white, for: .normal)
        bouton.backgroundColor = UIColor(red: 0x4F / 255, green: 0x46 / 255, blue: 0xE5 / 255, alpha: 1)
        bouton.layer.cornerRadius = 12
        bouton.contentEdgeInsets = UIEdgeInsets(top: 12, left: 28, bottom: 12, right: 28)
        bouton.addTarget(self, action: #selector(touche), for: .touchUpInside)

        let pile = UIStackView(arrangedSubviews: [titre, texte, bouton])
        pile.axis = .vertical
        pile.alignment = .center
        pile.spacing = 14
        pile.setCustomSpacing(28, after: texte)
        pile.translatesAutoresizingMaskIntoConstraints = false
        addSubview(pile)
        NSLayoutConstraint.activate([
            pile.centerYAnchor.constraint(equalTo: centerYAnchor),
            pile.leadingAnchor.constraint(equalTo: layoutMarginsGuide.leadingAnchor, constant: 16),
            pile.trailingAnchor.constraint(equalTo: layoutMarginsGuide.trailingAnchor, constant: -16),
        ])
    }

    required init?(coder: NSCoder) { fatalError("pas de storyboard") }

    /// Pendant le nouvel essai, le bouton s'efface (jamais de bouton visible pendant un chargement), puis revient
    /// doucement si le réseau n'est toujours pas là.
    @objc private func touche() {
        bouton.isEnabled = false
        UIView.animate(withDuration: 0.2) { self.bouton.alpha = 0 }
        reessayer?()
        DispatchQueue.main.asyncAfter(deadline: .now() + 3) {
            self.bouton.isEnabled = true
            UIView.animate(withDuration: 0.3) { self.bouton.alpha = 1 }
        }
    }
}
