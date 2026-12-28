"""Projet de l'appli iPhone prêt à signer : équipe, certificat, profil et numéro de version écrits dans project.yml.

    python3 outils/ios/projet-signe.py ios/project.yml infos.json <numéro>

Dans le projet et non sur la ligne de xcodebuild : là, la signature vaudrait aussi pour les paquets (Firebase), qui la
refusent. Seulement sur la machine de GitHub, jamais gardé dans le dépôt.
"""
import json
import sys


def signer(texte, infos, numero):
    remplacements = [
        ('CURRENT_PROJECT_VERSION: "1"', f'CURRENT_PROJECT_VERSION: "{int(numero)}"'),
        ('aps-environment: development', 'aps-environment: production'),
        ('        PRODUCT_BUNDLE_IDENTIFIER: fr.mapapote.famille\n',
         '        PRODUCT_BUNDLE_IDENTIFIER: fr.mapapote.famille\n'
         '        CODE_SIGN_STYLE: Manual\n'
         '        CODE_SIGN_IDENTITY: "Apple Distribution"\n'
         f'        DEVELOPMENT_TEAM: "{infos["equipe"]}"\n'
         f'        PROVISIONING_PROFILE_SPECIFIER: "{infos["profilNom"]}"\n'),
    ]
    for avant, apres in remplacements:
        if texte.count(avant) != 1:
            raise SystemExit(f'ios/project.yml a changé : « {avant.strip()} » trouvé {texte.count(avant)} fois.')
        texte = texte.replace(avant, apres)
    if not infos.get('urgentes', True):
        # Droit pas encore coché chez Apple : le demander quand même ferait échouer la signature.
        lignes = [l for l in texte.splitlines(True) if 'com.apple.developer.usernotifications.time-sensitive' not in l]
        texte = ''.join(lignes)
    return texte


if __name__ == '__main__':
    chemin, infos, numero = sys.argv[1:4]
    with open(chemin, encoding='utf-8') as f:
        texte = f.read()
    with open(infos, encoding='utf-8') as f:
        texte = signer(texte, json.load(f), numero)
    with open(chemin, 'w', encoding='utf-8') as f:
        f.write(texte)
