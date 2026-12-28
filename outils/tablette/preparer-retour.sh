#!/usr/bin/env bash
# Première étape de « Revenir en arrière (tablette) » (.github/workflows/revenir-tablette.yml). Android refuse un numéro
# de version plus petit : revenir en arrière, c'est republier le code d'une version qui marchait avec un numéro plus
# grand que tout ce qui existe (même règle que installation/revenir-en-arriere.ps1).
# Crée une branche à part, un seul commit au-dessus du code d'origine : le numéro, et les scripts de publication
# d'aujourd'hui. Rien d'autre ne change, et verifier-version.sh le contrôle de nouveau avant chaque publication.
# Entrées (environnement) : VERSION (numéro à retrouver), CANAL (test|toutes), ATELIER_VIDE (true|false), GITHUB_RUN_ID,
# GITHUB_RUN_ATTEMPT, GITHUB_OUTPUT.
set -euo pipefail
refus() { echo "::error::$1 Rien n'a été changé." >&2; exit 1; }
SCRIPTS=claude/project-thread-cmnwxy
MAJ=https://papote-maj.web.app

[[ "$VERSION" =~ ^[1-9][0-9]{0,8}$ ]] || refus "Numéro de version invalide (attendu : versionCode, par exemple 253)."
[[ "$CANAL" =~ ^(test|toutes)$ ]] || refus "Canal inconnu."

# Seulement une version que toutes les tablettes ont déjà eue : c'est elle qui « marchait ».
git fetch -q origin 'refs/tags/tablette-*:refs/tags/tablette-*' --force
etiquette=$(git tag -l "tablette-v*-$VERSION")
[ "$(grep -c . <<<"$etiquette")" = 1 ] || refus "La version $VERSION n'a jamais été publiée pour toutes les tablettes (étiquette tablette-v…-$VERSION)."
source=$(git for-each-ref --format='%(contents)' "refs/tags/$etiquette" | sed -n 's/^source: \([0-9a-f]\{40\}\)[[:space:]]*$/\1/p' | head -1)
[ -n "$source" ] || refus "L'étiquette $etiquette ne dit pas quel code a été compilé."
git cat-file -e "$source^{commit}" 2>/dev/null || git fetch -q origin "$source" || refus "Le code de $etiquette ($source) est introuvable."

# Avant la 255, une tablette en préparation ou en réparation, reliée à sa famille, se croirait chez Mamie.
if [ "$VERSION" -lt 255 ] && [ "${ATELIER_VIDE:-false}" != true ]; then
  refus "La version $VERSION ne connaît pas « chez Papote » (255) : regarder dans l'admin qu'aucune commande ni réparation n'est en cours, puis relancer en cochant la case."
fi

en_ligne() {
  local n
  n=$(curl -fsS --retry 3 -H 'Cache-Control: no-cache' "$MAJ/$1" | jq -er '.versionCode | numbers') || refus "Impossible de lire $1 en ligne."
  echo "$n"
}
stable=$(en_ligne version.json); test=$(en_ligne version-test.json)
actuelle=$stable; [ "$CANAL" = toutes ] || actuelle=$test
[ "$VERSION" -lt "$actuelle" ] || refus "Rien à faire : la version en ligne pour ces tablettes est la $actuelle, la $VERSION n'est pas plus ancienne."

plus_haut=$(git ls-remote --tags origin 'refs/tags/tablette-*' | sed -n 's#.*refs/tags/tablette-.*-\([0-9]\{1,9\}\)\(\^{}\)\{0,1\}$#\1#p' | sort -n | tail -1)
nouveau=$(printf '%s\n' "$stable" "$test" "$plus_haut" | sort -n | tail -1); nouveau=$((nouveau + 1))

GRADLE=android/app/build.gradle.kts
dossier=$(mktemp -d); trap 'rm -rf "$dossier"' EXIT
git show "$source:$GRADLE" > "$dossier/avant"
[ "$(grep -c 'versionCode = [0-9]' "$dossier/avant")" = 1 ] && [ "$(grep -c 'versionName = "[^"]*"' "$dossier/avant")" = 1 ] \
  || refus "Numéro ou nom de version introuvable (ou en double) dans le code de $etiquette."
code=$(sed -n 's/.*versionCode = \([0-9]*\).*/\1/p' "$dossier/avant")
nom=$(sed -n 's/.*versionName = "\([^"]*\)".*/\1/p' "$dossier/avant")
[ "$code" = "$VERSION" ] || refus "Le code noté pour $etiquette porte la version $code, pas $VERSION."
nouveau_nom="${nom%-retour}-retour"
sed -e "s/versionCode = [0-9]*/versionCode = $nouveau/" -e "s/versionName = \"[^\"]*\"/versionName = \"$nouveau_nom\"/" "$dossier/avant" > "$dossier/apres"

git fetch -q origin "$SCRIPTS"
scripts=$(git rev-parse FETCH_HEAD)
export GIT_INDEX_FILE="$dossier/index"
git read-tree "$source"
git update-index --cacheinfo "100644,$(git hash-object -w --no-filters "$dossier/apres"),$GRADLE"
for f in installation/canal-maj.ps1 installation/maj-commun.ps1 installation/publier-mise-a-jour.ps1 installation/promouvoir-mise-a-jour.ps1 maj/firebase.json; do
  git update-index --add --cacheinfo "100644,$(git rev-parse "$scripts:$f"),$f"
done
arbre=$(git write-tree)
unset GIT_INDEX_FILE
commit=$(git commit-tree "$arbre" -p "$source" -m "Tablette : retour au code de la $nom ($VERSION), numéro $nouveau" -m "retour-de: $etiquette")
branche="claude/retour-tablette-$nouveau-${GITHUB_RUN_ID:-0}-${GITHUB_RUN_ATTEMPT:-1}"
git push -q origin "$commit:refs/heads/$branche"

{ echo "branche=$branche"; echo "version=$nouveau"; } >> "$GITHUB_OUTPUT"
echo "Retour au code de $etiquette (${source:0:8}) sous le numéro $nouveau_nom ($nouveau). En ligne : toutes $stable, test $test." | tee -a "${GITHUB_STEP_SUMMARY:-/dev/null}"
