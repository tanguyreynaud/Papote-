# Banc IA (21/12)

Pose au vrai modèle tout ce qui appelle l'IA dans Papote, avec le vrai code de `functions/` : chat d'aide
(`questions-chat.js`, `conversations-chat.js`, `images-chat.js` + fausses fiches `fiches.js`), assistant de l'admin
(`questions-admin.js` sur `etat-admin.md`, fiche tirée de `outils/ia-admin/donnees-essai.js`), lecture des factures
(`factures/` + `attendus.json`). Un juge (Opus) note chaque réponse du chat et de l'admin.

- Lancer : changer `lancer.json` (`tag`, `etapes` parmi essai, chat, admin, factures, juger ; `plafond` en dollars ;
  au choix `categories`, `ids`, `max`) et pousser sur la branche du fil : le workflow « Banc IA » tourne sur GitHub
  avec le secret `BANC_ANTHROPIC` et range tout sur `claude/project-thread-dricmg-resultats/<tag>/`.
- Sans clé ni coût : `BANC_FAUX=1 BANC_RESULTATS=/tmp/res node outils/banc-ia/banc.js`.
