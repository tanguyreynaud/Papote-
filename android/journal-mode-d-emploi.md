# Journal du jour : écrire un mois

Un fichier de textes par mois (`app/src/main/assets/loisirs-journal-MM.js`, dessins propres au mois compris) et un fichier de sources par mois (`journal-sources-MM.md`). Ne toucher ni aux autres mois, ni à `loisirs-journal.js`, ni à `tablette.html`. La tablette ne lit que le mois en cours, et celui du lendemain la veille du 1er.

## Règles de Tanguy
- Six histoires par jour, deux pages chacune : femme, homme, ce jour-là, nature, culture, région.
- Vraiment intéressantes, pour quelqu'un né vers 1940 : beaucoup de choses vécues (cinéma, chansons, objets, télévision), des anecdotes concrètes.
- Femme et Homme du jour : nés ce jour-là, ou un exploit ce jour-là, et la première page le dit (« est née un 4 février, en 1913 »). Toujours dire qui est la personne et pourquoi elle est connue.
- Ce jour-là : seulement du très connu, avec la date complète en première page.
- Journal positif, jusque dans les mots : ni mort, ni maladie, ni guerre racontée pour elle-même, ni moquerie, ni reproche. Pas de politique. Rien d'infantilisant ni d'offensant. Aucune phrase inutile.
- Varier les pays, les époques, les métiers. Aucun sujet déjà pris un autre mois.

## Éviter les doublons entre les mois
Avant d'écrire, poser le plan du mois, jour par jour, dans le dossier partagé du projet : `nouvelles-24-12/sujets/MM.md`, et lire ceux des autres mois. Le premier qui a inscrit un sujet le garde.

## Vérifier
- Deux sites indépendants, vraiment lus, par histoire. Un détail qu'un seul site donne : on l'enlève, ou on écrit « on raconte que ». Deux sites en désaccord : on reste vague (« en juillet 1962 »).
- Attention aux dates russes d'avant 1918 : prendre la date de notre calendrier. Attention à ce qu'un pronom ou « l'un d'eux » désigne bien la bonne personne.
- Noter les deux sites dans `journal-sources-MM.md`.
- Aucune image protégée : dessins à nous, sans personnage de marque reconnaissable. Le dessin doit montrer ce dont parle le texte.

## Longueurs
- Titre : 26 lettres conseillées, 30 au plus. Texte : 225 lettres conseillées, 228 au plus, six lignes à l'écran. Apostrophes ’ seulement, ni guillemets droits ni chevrons.

## Outils et essais
Dans le dossier partagé du projet, `nouvelles-24-12/outil-journal/` : `ajoute.py` (écrit les jours dans le fichier du mois), `dessins.js` et `planches.py` (pour regarder), `pdf.py` (le mois à lire).
`rm -rf /tmp/cap; MOIS=02 CAPTURES=/tmp/cap node --test --test-name-pattern=journal tests/loisirs.test.js`, puis regarder tous les écrans.
