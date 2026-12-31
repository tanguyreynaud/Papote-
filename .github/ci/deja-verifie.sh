#!/usr/bin/env bash
# Ce commit a-t-il déjà passé TOUTE cette vérification, avec les mêmes entrées extérieures ? (21/12, minutes GitHub)
# Usage : .github/ci/deja-verifie.sh <fichier du workflow> <empreinte> [commit, par défaut celui du push]
# Écrit « oui » ou « non » sur la sortie. « oui » seulement si une exécution TERMINÉE EN VERT de ce même workflow, sur ce
# même commit, complète (titre sans « [partiel] »), porte la même empreinte (fonctions ou outil testés avec : étape
# « Empreinte … » de sa tâche « portee », ou celle nommée par TACHE). Cas type : un lot vérifié en entier puis avancé tel quel sur l'admin.
# Au moindre doute (API muette, empreinte différente ou absente) : « non », la batterie complète tourne.
set -uo pipefail
wf="$1"; empreinte="$2"; commit="${3:-$GITHUB_SHA}"
non() { echo "Pas de vérification complète réutilisable : ${1}." >&2; echo non; exit 0; }
[[ "$empreinte" =~ ^[0-9a-f]{16,}$ ]] || non "empreinte illisible"
runs=$(gh api "repos/${GITHUB_REPOSITORY}/actions/workflows/${wf}/runs?head_sha=${commit}&status=success&per_page=50" \
  --jq ".workflow_runs[] | select(.id != ${GITHUB_RUN_ID}) | select(.conclusion == \"success\") | select((.display_title // \"\") | startswith(\"[partiel]\") | not) | .id" 2>/dev/null) \
  || non "API GitHub muette"
[ -n "$runs" ] || non "aucune exécution complète et verte sur ce commit"
for id in $runs; do
  etapes=$(gh api "repos/${GITHUB_REPOSITORY}/actions/runs/${id}/jobs?filter=latest&per_page=100" \
    --jq ".jobs[] | select(.name == \"${TACHE:-portee}\" and .conclusion == \"success\") | .steps[] | select(.conclusion == \"success\") | .name" 2>/dev/null) || continue
  if grep -qxF "Empreinte ${empreinte}" <<<"$etapes"; then
    lien="https://github.com/${GITHUB_REPOSITORY}/actions/runs/${id}"
    echo "Déjà vérifié en entier, mêmes entrées : ${lien}" >&2
    echo "Déjà vérifié en entier par ${lien} (même commit, mêmes fonctions et outils) : batterie pas rejouée." >> "${GITHUB_STEP_SUMMARY:-/dev/null}"
    echo oui; exit 0
  fi
done
non "aucune exécution verte avec la même empreinte"
