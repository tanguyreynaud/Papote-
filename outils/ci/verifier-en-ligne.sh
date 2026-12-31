#!/usr/bin/env bash
# Juste après une publication : ce que les gens ouvrent répond-il, et est-ce bien la nouvelle version ?
# Lecture seule : aucune commande, aucun message, aucun compte.
#   outils/ci/verifier-en-ligne.sh <fonctions true|false> <appli true|false> [dossier web de l'appli] [dossier vitrine]
# Le 29/12, une publication verte avait laissé l'accueil et la page santé dans leur ancienne version.
set -uo pipefail

SITE=${SITE:-https://mapapote.fr}
APPLI=${APPLI:-https://app.mapapote.fr}
SERVEUR=${SERVEUR:-https://europe-west1-papote-famille.cloudfunctions.net}
ESSAIS=${ESSAIS:-4}; PAUSE=${PAUSE:-15}
fonctions=${1:-true}; appli=${2:-true}; web=${3:-}; vitrine=${4:-}
recu=$(mktemp); trap 'rm -f "$recu"' EXIT
rouge=0

# prendre <adresse> : la page dans $recu, plusieurs essais (la nouvelle version met quelques secondes à arriver partout)
prendre() { [ "$(curl -sSL -m 20 -o "$recu" -w '%{http_code}' "$1" 2>/dev/null)" = 200 ]; }
essayer() { # <nom> <adresse> <contrôle…>
  local nom=$1 adresse=$2 i; shift 2
  for ((i = 1; i <= ESSAIS; i++)); do
    if prendre "$adresse" && "$@"; then echo "ok      $nom"; return; fi
    [ "$i" = "$ESSAIS" ] || sleep "$PAUSE"
  done
  echo "::error::En ligne : $nom ne va pas ($adresse)"; rouge=1
}
contient() { grep -qi -- "$1" "$recu"; }
pareil() { cmp -s "$1" "$recu"; }

essayer "accueil du site" "$SITE/" contient papote
# La réponse « Merci » du lien de paiement des e-mails : une vraie fonction du serveur, appelée par l'adresse du site.
essayer "lien de paiement des e-mails" "$SITE/regler?fait=1" contient 'paiement est en cours'
if [ "$fonctions" = true ] && [ -n "$vitrine" ]; then
  for f in commande.html cgv.html resilier.html; do essayer "site : $f, version publiée" "$SITE/$f" pareil "$vitrine/$f"; done
else
  essayer "page de commande" "$SITE/commande.html" contient papote
fi

if [ "$appli" = true ]; then
  if [ -n "$web" ]; then
    # Les mêmes octets que ce qui vient d'être publié : ni ancienne version, ni fichier oublié.
    for f in version.json index.html sw.js js/famille.js css/famille.css admin.html js/admin.js; do
      essayer "appli : $f, version publiée" "$APPLI/$f" pareil "$web/$f"
    done
  else
    essayer "appli" "$APPLI/" contient papote
  fi
fi

if [ "$fonctions" = true ]; then
  # Une alerte déjà connue (tâche en retard…) fait répondre « en panne » : à lire, sans rendre la publication rouge.
  if prendre "$SERVEUR/sante" && contient '^ok'; then echo "ok      page santé du serveur"
  elif contient '^en panne'; then echo "::warning::Page santé : $(head -c 300 "$recu")"
  else echo "::error::En ligne : la page santé du serveur ne répond pas"; rouge=1; fi
fi
exit $rouge
