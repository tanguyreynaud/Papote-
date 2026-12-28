#!/usr/bin/env bash
# Première étape de « Publier la tablette » (.github/workflows/publier-tablette.yml) : quel commit a été compilé, dans
# quel lancement de « APK tablette », et ses essais sont-ils verts ?
# Entrées (environnement) : CANAL (test|toutes), VERSION, BRANCHE, MALGRE_ROUGE, GH_TOKEN, GITHUB_REPOSITORY, GITHUB_OUTPUT.
set -euo pipefail
ici="$(cd "$(dirname "$0")" && pwd)"
refus() { echo "::error::$1 Rien n'a été publié."; exit 1; }

[[ "$CANAL" =~ ^(test|toutes)$ ]] || refus "Canal inconnu."
[[ "$VERSION" =~ ^[1-9][0-9]{0,8}$ ]] || refus "Numéro de version invalide (attendu : versionCode, par exemple 258)."
[[ "$BRANCHE" =~ ^claude/[A-Za-z0-9._/-]+$ ]] || refus "Branche invalide."
if [ "$CANAL" = toutes ] && [ -n "$MALGRE_ROUGE" ]; then refus "« Malgré des essais rouges » n'existe que pour les tablettes de test."; fi

if [ "$CANAL" = test ]; then
  git fetch -q origin "$BRANCHE"
  commit=$(git rev-parse FETCH_HEAD)
  gradle=$(git show "$commit:android/app/build.gradle.kts")
  code=$(sed -n 's/.*versionCode = \([0-9]*\).*/\1/p' <<<"$gradle" | head -1)
  nom=$(sed -n 's/.*versionName = "\([^"]*\)".*/\1/p' <<<"$gradle" | head -1)
  [ "$code" = "$VERSION" ] || refus "La branche porte la version $nom ($code), pas $VERSION."
  artifact="papote-tablette-$nom-$code"
  # Le plus récent artifact de ce nom qui vient bien de « APK tablette », lancé depuis main et réussi. Son commit est
  # comparé ensuite par Get-ApkGitHub (info.json) à celui de la branche.
  lancement=""
  for id in $(gh api "repos/$GITHUB_REPOSITORY/actions/artifacts?name=$artifact&per_page=100" \
      --jq '[.artifacts[] | select(.expired | not)] | sort_by(.created_at) | reverse | .[].workflow_run.id'); do
    if gh api "repos/$GITHUB_REPOSITORY/actions/runs/$id" \
        --jq 'select(.path == ".github/workflows/apk-tablette.yml" and .head_branch == "main" and .event == "workflow_dispatch" and .conclusion == "success") | .id' | grep -q .; then
      lancement=$id; break
    fi
  done
  [ -n "$lancement" ] || refus "Pas d'APK $artifact : lancer d'abord « APK tablette » sur $BRANCHE."
  { echo "lancement=$lancement"; echo "artifact=$artifact"; } >> "$GITHUB_OUTPUT"
else
  # Version déjà en test : le commit compilé est noté dans son étiquette (« source: »).
  git fetch -q origin 'refs/tags/tablette-*:refs/tags/tablette-*' --force
  etiquettes=$(git tag -l "tablette-test-v*-$VERSION")
  [ "$(grep -c . <<<"$etiquettes")" = 1 ] || refus "La version $VERSION n'a pas été publiée en test (étiquette tablette-test-v…-$VERSION)."
  commit=$(git for-each-ref --format='%(contents)' "refs/tags/$etiquettes" | sed -n 's/^source: \([0-9a-f]\{40\}\)[[:space:]]*$/\1/p' | head -1)
  [ -n "$commit" ] || refus "L'étiquette $etiquettes ne dit pas quel code a été compilé."
fi
echo "commit=$commit" >> "$GITHUB_OUTPUT"

# Essais : aucun rouge (ci-verte.sh), ET la batterie complète « Tablette » a bien tourné sur ce commit (un commit où
# seul un petit contrôle a tourné ne compte pas comme essayé).
verts=oui
"$ici/../publier/ci-verte.sh" "$commit" tablette || verts=non
if [ "$verts" = oui ]; then
  complets=$(gh api "repos/$GITHUB_REPOSITORY/actions/runs?head_sha=$commit&per_page=100" \
    --jq '[.workflow_runs[] | select(.path == ".github/workflows/tablette.yml" and .conclusion == "success")
      | select(((.display_title // "") | startswith("[partiel]")) | not)] | length')
  [ "$complets" -gt 0 ] || { echo "La batterie complète « Tablette » n'a pas tourné sur $commit."; verts=non; }
fi
if [ "$verts" = non ]; then
  [ -n "$MALGRE_ROUGE" ] || refus "Les essais de la version $VERSION ne sont pas tous verts."
  echo "::warning::Essais pas tous verts, publié pour les tablettes de test malgré tout : ${MALGRE_ROUGE//[$'\r\n']/ }"
fi
echo "Version $VERSION ($CANAL), code compilé ${commit:0:8}, essais verts : $verts." | tee -a "${GITHUB_STEP_SUMMARY:-/dev/null}"
