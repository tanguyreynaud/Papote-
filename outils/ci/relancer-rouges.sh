#!/usr/bin/env bash
# Relance seulement les tâches rouges d'une exécution « App famille » ou « Balayages app famille et admin », sur le
# DERNIER commit de sa branche (après un correctif), au lieu de toute la batterie (21/12, minutes GitHub).
# Usage : outils/ci/relancer-rouges.sh <numéro de l'exécution rouge> [branche, par défaut celle de l'exécution]
# L'exécution lancée est titrée « [partiel] » : elle ne rend jamais un commit « vert » pour le bouton « Publier ».
# Quand tout est vert en partiel, lancer une seule fois la batterie complète (Run workflow, « tout ») sur le dernier
# commit du lot, ou laisser le push sur le tronc la faire.
# Même commit, sans correctif (rouge passager) : préférer « Re-run failed jobs » (gh api -X POST
# repos/OWNER/REPO/actions/runs/ID/rerun-failed-jobs), qui garde le run complet.
set -euo pipefail
id="$1"
depot="${GITHUB_REPOSITORY:-tanguyreynaud/Papote-}"
run=$(gh api "repos/$depot/actions/runs/$id")
nom=$(jq -r .name <<<"$run")
branche="${2:-$(jq -r .head_branch <<<"$run")}"
rouges=$(gh api "repos/$depot/actions/runs/$id/jobs?filter=latest&per_page=100" \
  --jq '.jobs[] | select(.conclusion == "failure" or .conclusion == "cancelled" or .conclusion == "timed_out") | .name')
[ -n "$rouges" ] || { echo "Aucune tâche rouge dans l'exécution $id ($nom)."; exit 0; }
case "$nom" in
  "App famille")
    fichier=app-famille.yml
    # « app-famille (chromium, morceau 3/7) » → « chromium 3 » ; « app-famille (webkit, iPhone SE (3rd gen), morceau 6/7) » → « iphonese 6 »
    taches=$(sed -nE 's/^app-famille \((chromium|webkit, iPhone 15|webkit, iPhone SE \(3rd gen\)), morceau ([0-9]+)\/[0-9]+\)$/\1 \2/p' <<<"$rouges" \
      | sed -E 's/^webkit, iPhone 15/iphone15/; s/^webkit, iPhone SE \(3rd gen\)/iphonese/' | paste -sd, - | sed 's/,/, /g') ;;
  "Balayages app famille et admin")
    fichier=balayages.yml
    taches=$(sed -nE 's/^balayage \((.*)\)$/\1/p' <<<"$rouges" | paste -sd';' - | sed 's/;/ ; /g') ;;
  *) echo "Exécution $id : « $nom » n'a pas de relance ciblée (seulement App famille et Balayages app famille et admin)."; exit 1 ;;
esac
[ -n "$taches" ] || { echo "Tâches rouges non reconnues :"; echo "$rouges"; exit 1; }
echo "$nom sur $branche : relance de « $taches »"
gh api -X POST "repos/$depot/actions/workflows/$fichier/dispatches" -f ref="$branche" -f "inputs[taches]=$taches"
echo "Lancé : https://github.com/$depot/actions/workflows/$fichier?query=branch%3A${branche//\//%2F}"
