# Firebase (SDK web) rangé dans la tablette

Fichiers `firebase-*.js` du paquet npm `firebase@12.19.0` (les mêmes que ceux de www.gstatic.com/firebasejs/12.19.0/),
copiés tels quels sauf deux retouches : l'import de `firebase-app.js` pointe vers `./firebase-app.js` au lieu de
gstatic, et la ligne `sourceMappingURL` est retirée.

Pourquoi : avant le 09/12, la page les chargeait d'internet. Sans internet au démarrage (ou cache du navigateur vidé),
appels.js ne se chargeait pas du tout : ni appels vidéo, ni détection de visage.

Pour changer de version :

```
npm pack firebase@X.Y.Z && tar xzf firebase-X.Y.Z.tgz
for m in app app-check auth firestore functions; do
  sed -e 's#from"https://www.gstatic.com/firebasejs/X.Y.Z/firebase-app.js"#from"./firebase-app.js"#g' \
      -e '/^\/\/# sourceMappingURL=/d' package/firebase-$m.js > firebase-$m.js
done
```

Puis mettre la même version dans .github/workflows/tablette.yml et android/tests/LISEZMOI.md (paquet `firebase` des essais).
android/tests/externe.test.js vérifie qu'aucun de ces fichiers ne va chercher du code sur internet.
