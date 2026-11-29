// Écarts que la passe « fenêtres claires » voit mais qu'on garde, avec la raison.
// Un écart est accepté quand son type correspond et que son détail (ou sa scène) contient le mot donné.
// Tout ajout ici est un choix de Tanguy ou un cas que la mesure ne sait pas distinguer.
module.exports = [
  // Appli famille : choix de Tanguy en attente (29/11), gardés tels quels d'ici là.
  { partie: 'famille', type: 'case-directe', contient: 'Lecture à voix haute', raison: 'interrupteur de réglage, effet immédiat voulu' },
  { partie: 'famille', type: 'case-directe', contient: 'Afficher le prochain rappel', raison: 'interrupteur de réglage, effet immédiat voulu' },
  { partie: 'famille', type: 'case-directe', contient: 'Notifications', raison: 'autorisation du téléphone, pas un enregistrement' },
  { partie: 'famille', type: 'case-directe', contient: 'Petits rappels', raison: 'interrupteur de réglage, effet immédiat voulu' },
  { partie: 'famille', type: 'mur-gris', contient: 'Affichage d\'une photo', raison: 'libellé + liste + une note de 2 lignes, pas un mur' },
  // Admin
  { partie: 'admin', type: 'case-directe', contient: 'TVA (', raison: 'change seulement la vue (avec ou sans TVA), n\'enregistre rien' },
  { partie: 'admin', type: 'case-directe', scene: 'Clients', raison: 'accord e-mails : interrupteur voulu par Tanguy (29/11), il ne bascule qu\'après la fenêtre de confirmation' },
  { partie: 'admin', type: 'montants', scene: 'Bilan', raison: 'tuiles de chiffres, pas une colonne de montants' },
  { partie: 'admin', type: 'mur-gris', contient: 'Installée par QR', raison: 'données de la tablette, pas une explication' },
  { partie: 'admin', type: 'mur-gris', contient: ' · ', scene: 'Validation', raison: 'données d\'une ligne de coût (quand, sur quoi)' },
  { partie: 'admin', type: 'mur-gris', contient: 'autoentrepreneur', raison: 'page URSSAF remplacée par la version SASU (fil Gestion)' },
  { partie: 'admin', type: 'ligne-deborde', scene: 'URSSAF', raison: 'page URSSAF remplacée par la version SASU (fil Gestion)' },
  { partie: 'admin', type: 'ligne-deborde', contient: 'URSSAF', raison: 'page URSSAF remplacée par la version SASU (fil Gestion)' },
];
