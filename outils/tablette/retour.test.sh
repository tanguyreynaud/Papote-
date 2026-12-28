#!/usr/bin/env bash
# Essais du retour en arrière de la tablette (preparer-retour.sh puis verifier-version.sh) dans un faux dépôt, sans
# réseau : seuls curl (versions en ligne) et gh (API GitHub) sont remplacés. Lancer : outils/tablette/retour.test.sh
set -uo pipefail
ici="$(cd "$(dirname "$0")" && pwd)"
base=$(mktemp -d); trap 'rm -rf "$base"' EXIT
export GIT_CONFIG_GLOBAL="$base/gitconfig" GIT_CONFIG_NOSYSTEM=1
git config --global user.name Essai; git config --global user.email essai@exemple.invalid; git config --global init.defaultBranch main
mkdir "$base/bin"
cat > "$base/bin/curl" <<'S'
#!/usr/bin/env bash
[ -z "${EN_PANNE:-}" ] || exit 22
case "${!#}" in */version.json) echo "{\"versionCode\":$STABLE}";; */version-test.json) echo "{\"versionCode\":$TEST}";; esac
S
# gh : un artifact, dans le lancement 777 (celui en cours) ; aucun essai sur aucun commit.
cat > "$base/bin/gh" <<'S'
#!/usr/bin/env bash
filtre="${!#}"
case "$2" in
  */artifacts*) j='{"artifacts":[{"expired":false,"created_at":"2026-12-28T10:00:00Z","workflow_run":{"id":777}}]}';;
  */runs/777) j='{"id":777,"path":".github/workflows/revenir-tablette.yml","head_branch":"main","event":"workflow_dispatch","conclusion":null}';;
  *) j='{"workflow_runs":[]}'; [ "${3:-}" = --jq ] || { echo "$j"; exit; };;
esac
jq -r "$filtre" <<<"$j"
S
chmod +x "$base/bin/"*; export PATH="$base/bin:$PATH"
export GITHUB_REPOSITORY=x/y GITHUB_RUN_ID=777 GITHUB_RUN_ATTEMPT=1 GH_TOKEN=x CI_VERTE_PAS=0 CI_VERTE_MAX=0 STABLE=300 TEST=301

rates=0
ok() { echo "  ok  $1"; }
rate() { echo "  RATÉ $1"; rates=$((rates + 1)); }
doit() { local quoi="$1"; shift; if "$@" >"$base/journal" 2>&1; then ok "$quoi"; else rate "$quoi"; tail -5 "$base/journal"; fi; }
# refuse <motif> <commande…> : doit échouer avec ce message, sans nouvelle branche sur GitHub.
refuse() {
  local motif="$1" sortie avant; shift
  avant=$(git ls-remote --heads origin)
  if sortie=$("$@" 2>&1); then rate "aurait dû refuser : $motif"
  elif ! grep -qF "$motif" <<<"$sortie"; then rate "mauvais refus (attendu : $motif) : $sortie"
  elif [ "$avant" != "$(git ls-remote --heads origin)" ]; then rate "branche créée malgré le refus : $motif"
  else ok "refus : $motif"; fi
}
version() { printf 'android {\n    versionCode = %s\n    versionName = "%s"\n}\n' "$1" "$2" > android/app/build.gradle.kts; }
publiee() { git tag -a "$1" -m "Publication" -m "source: $(git rev-parse HEAD)"; }

git init -q --bare "$base/github.git"; git init -q "$base/depot"; cd "$base/depot"
git remote add origin "$base/github.git"
mkdir -p android/app installation maj .github/workflows; echo ancien > android/app/page.js; echo x > .github/workflows/a.yml
for f in canal-maj maj-commun publier-mise-a-jour promouvoir-mise-a-jour; do echo vieux > "installation/$f.ps1"; done; echo '{}' > maj/firebase.json
version 253 3.0.0; git add -A; git commit -qm 253; publiee tablette-v3.0.0-253
version 256 3.0.1; echo milieu > android/app/page.js; git commit -qam 256; publiee tablette-test-v3.0.1-256; publiee tablette-v3.0.1-256
version 257 3.0.2; git commit -qam 257; publiee tablette-test-v3.0.2-257
version 300 3.1.0; echo casse > android/app/page.js; echo neuf > installation/maj-commun.ps1; git commit -qam 300; publiee tablette-v3.1.0-300
publiee tablette-test-v3.1.1-305   # numéro pris, jamais annoncé
git push -q origin HEAD:refs/heads/main HEAD:refs/heads/claude/project-thread-cmnwxy --tags

# retour <version> [atelier vide] [canal]
retour() { : > "$base/sortie"; CANAL="${3:-toutes}" VERSION="$1" ATELIER_VIDE="${2:-false}" GITHUB_OUTPUT="$base/sortie" "$ici/preparer-retour.sh"; }
verifier() { : > "$base/sortie2"; CANAL="$1" VERSION="$2" BRANCHE="$3" MALGRE_ROUGE='' GITHUB_OUTPUT="$base/sortie2" "$ici/verifier-version.sh"; }

refuse 'Numéro de version invalide' retour '1;ls'
refuse "n'a jamais été publiée pour toutes" retour 257
refuse "n'a jamais été publiée pour toutes" retour 999
refuse "n'est pas plus ancienne" retour 300
refuse "n'est pas plus ancienne" env STABLE=300 TEST=300 bash -c "CANAL=test VERSION=300 GITHUB_OUTPUT=/dev/null '$ici/preparer-retour.sh'"
refuse 'ne connaît pas « chez Papote »' retour 253
EN_PANNE=1 refuse 'Impossible de lire version.json' retour 256

doit 'retour à la 256' retour 256
b=$(sed -n 's/^branche=//p' "$base/sortie"); v=$(sed -n 's/^version=//p' "$base/sortie")
[ "$v" = 306 ] && ok 'numéro au-dessus de tout ce qui est étiqueté (306)' || rate "numéro : $v"
git fetch -q origin "$b"; c=$(git rev-parse FETCH_HEAD)
[ "$(git show "$c:android/app/page.js")" = milieu ] && ok 'code de la 256' || rate 'code de la 256'
[ "$(git show "$c:installation/maj-commun.ps1")" = neuf ] && ok "scripts de publication d'aujourd'hui" || rate 'scripts'
git show "$c:android/app/build.gradle.kts" | grep -q '"3.0.1-retour"' && ok 'nom -retour' || rate 'nom'
doit 'publication en test acceptée sans rejouer les essais' verifier test 306 "$b"
grep -qx "commit=$c" "$base/sortie2" && grep -qx lancement=777 "$base/sortie2" && ok 'bon commit, bon APK' || rate 'commit ou APK'
git tag -a tablette-test-v3.0.1-retour-306 -m "Publication" -m "source: $c" "$c"; git push -q origin --tags
doit 'puis toutes les tablettes' verifier toutes 306 "$b"
doit 'retour à la 253 avec la case cochée' retour 253 true
[ "$(sed -n 's/^version=//p' "$base/sortie")" = 307 ] && ok 'numéro suivant (307)' || rate 'numéro suivant'

doit 'version ratée seulement en test : ces tablettes reviennent à celle de toutes' env GITHUB_RUN_ATTEMPT=2 bash -c "CANAL=test VERSION=300 GITHUB_OUTPUT=/dev/null '$ici/preparer-retour.sh'"

# Un « retour » qui change autre chose, ou qui ne part pas du bon code, ne passe jamais.
faux() { git push -q -f origin "HEAD:refs/heads/claude/faux"; }
git checkout -q -B faux "$c"; echo piege > android/app/page.js; git add -A; git commit -q --amend --no-edit; faux
refuse 'change autre chose que le numéro de version' verifier test 306 claude/faux
git checkout -q -B faux "$c"; echo '// piege' >> android/app/build.gradle.kts; git add -A; git commit -q --amend --no-edit; faux
refuse 'change autre chose que le numéro dans build.gradle.kts' verifier test 306 claude/faux
git checkout -q -B faux "$c"; git commit -q --allow-empty -m x -m 'retour-de: tablette-v3.0.1-256'; faux
refuse 'ne part pas du code' verifier test 306 claude/faux
git checkout -q -B faux "$c"; git commit -q --allow-empty -m 'ordinaire'; faux
refuse 'ne sont pas tous verts' verifier test 306 claude/faux

echo; [ "$rates" = 0 ] && echo 'Tout est vert.' || { echo "$rates essai(s) raté(s)."; exit 1; }
